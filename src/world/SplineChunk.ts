import * as THREE from 'three';
import { CONFIG } from '../config';
import { TextureGenerator } from './Textures';
import { highwaySign, type Sign } from './HighwaySigns';
import { isSharedSurface } from './Surface';
import { TerrainUtils } from './TerrainUtils';
import { createVegetation, type Vegetation } from './Vegetation';
import { RoadsideBusiness } from './RoadsideBusiness';
import {
  applyRoadsidePlotHeight,
  getDistanceFromPlotCore,
  RoadSide,
  RoadsideBusinessSite,
  RoadsideBusinessType
} from './RoadsidePlot';

const TERRAIN_ROWS_PER_STEP = 16;

// Shared by every chunk. Only instance buffers and rail ribbons are chunk-owned.
const studMatAmber = new THREE.MeshStandardMaterial({
  color: 0xffcc00,
  emissive: 0xff9900,
  emissiveIntensity: 0.4,
  roughness: 0.3,
  metalness: 0.8
});
const studMatRed = new THREE.MeshStandardMaterial({
  color: 0xff3333,
  emissive: 0xcc1111,
  emissiveIntensity: 0.3,
  roughness: 0.3
});
const studMatWhite = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  emissive: 0xcccccc,
  emissiveIntensity: 0.3,
  roughness: 0.3
});

const studGeo = new THREE.BoxGeometry(0.12, 0.03, 0.22);
const railMat = new THREE.MeshStandardMaterial({
  map: TextureGenerator.createGuardrailTexture(),
  side: THREE.DoubleSide,
  roughness: 0.45,
  metalness: 0.8
});
const postMat = new THREE.MeshStandardMaterial({
  color: 0x6e757d,
  roughness: 0.6,
  metalness: 0.7
});

const reflectorGeo = new THREE.BoxGeometry(0.035, 0.12, 0.16);
const postGeo = new THREE.BoxGeometry(0.12, 0.85, 0.12);

export interface RoadSample {
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  binormal: THREE.Vector3;
  normal: THREE.Vector3;
  elevation: number;
  banking: number;     // Superelevation in radians
  curvature: number;   // Curvature kappa
}

export class SplineChunk {
  public chunkIndex: number;
  public group: THREE.Group;
  public curve: THREE.CatmullRomCurve3;
  public samples: RoadSample[] = [];
  public readonly roadBounds = new THREE.Box3();
  public length: number;
  public startPoint: THREE.Vector3;
  public endPoint: THREE.Vector3;
  public startTangent: THREE.Vector3;
  public endTangent: THREE.Vector3;
  public roadsideBusinessSite: RoadsideBusinessSite | null = null;

  private roadMesh!: THREE.Mesh;
  private leftShoulderMesh!: THREE.Mesh;
  private rightShoulderMesh!: THREE.Mesh;
  public vegetation!: Vegetation;
  private propsGroup: THREE.Group = new THREE.Group();

  constructor(
    chunkIndex: number,
    controlPoints: THREE.Vector3[],
    noise2D: (x: number, y: number) => number,
    roadMaterial: THREE.Material,
    shoulderMaterial: THREE.Material
  ) {
    this.chunkIndex = chunkIndex;
    this.group = new THREE.Group();
    this.length = CONFIG.road.chunkLength;

    // 1. Build curve with 10 padded control points (C1/C2 continuous across all chunk boundaries)
    this.curve = new THREE.CatmullRomCurve3(controlPoints, false, 'centripetal', 0.5);

    // 2. Pre-sample spline strictly between CP_0 (u = 2/9) and CP_5 (u = 7/9)
    this.sampleSpline();

    this.startPoint = this.samples[0].point.clone();
    this.endPoint = this.samples[this.samples.length - 1].point.clone();
    this.startTangent = this.samples[0].tangent.clone();
    this.endTangent = this.samples[this.samples.length - 1].tangent.clone();
    this.roadsideBusinessSite = this.selectRoadsideBusinessSite(noise2D);

    // 3. Build engineered geometries
    this.buildRoadMesh(roadMaterial, noise2D);
    this.buildShoulderMesh(shoulderMaterial, noise2D);
  }

  private sampleSpline(): void {
    const steps = CONFIG.road.segmentCount;
    this.samples = [];
    const worldUp = new THREE.Vector3(0, 1, 0);

    // With 10 control points (indices 0..9, 9 curve segments):
    // CP_0 is at index 2 (u = 2/9), CP_5 is at index 7 (u = 7/9)
    const uStart = 2.0 / 9.0;
    const uEnd = 7.0 / 9.0;
    const uSpan = uEnd - uStart; // 5/9

    for (let i = 0; i <= steps; i++) {
      const alpha = i / steps;
      const u = uStart + alpha * uSpan;

      const point = this.curve.getPoint(u);
      this.roadBounds.expandByPoint(point);
      const tangent = this.curve.getTangent(u).normalize();

      // Instantaneous curvature kappa evaluated symmetrically
      const dt = 0.005;
      const uPrev = u - dt;
      const uNext = u + dt;
      const tanPrev = this.curve.getTangent(uPrev).normalize();
      const tanNext = this.curve.getTangent(uNext).normalize();

      // Cross product gives turning direction and magnitude
      const turnCross = new THREE.Vector3().crossVectors(tanPrev, tanNext);
      const curvature = turnCross.y / (dt * 2.0);

      // Banking angle: tilt road into corner (up to ~4.5 degrees)
      const banking = THREE.MathUtils.clamp(-curvature * 2.4, -0.075, 0.075);

      // Unbanked horizontal binormal pointing right (+X) and normal pointing UP (+Y)
      const baseBinormal = new THREE.Vector3().crossVectors(worldUp, tangent).normalize();
      const baseNormal = new THREE.Vector3().crossVectors(tangent, baseBinormal).normalize();

      // Banked binormal and normal vectors
      const cosB = Math.cos(banking);
      const sinB = Math.sin(banking);

      const binormal = baseBinormal.clone().multiplyScalar(cosB).addScaledVector(baseNormal, sinB).normalize();
      const normal = baseNormal.clone().multiplyScalar(cosB).addScaledVector(baseBinormal, -sinB).normalize();

      this.samples.push({
        point,
        tangent,
        binormal,
        normal,
        elevation: point.y,
        banking,
        curvature
      });
    }
  }

  /**
   * Builds high-fidelity 3D asphalt road mesh with camber crown (+0.06m) and edge bevel drops (-0.04m).
   */
  private buildRoadMesh(roadMat: THREE.Material, noise2D: (x: number, z: number) => number): void {
    const steps = this.samples.length;
    const halfWidth = CONFIG.road.width * 0.5;

    // Cross-section offsets (lateral offset factor, height offset, u-coord)
    // 7 cross-section profile vertices per step for smooth parabolic camber and crisp bevels
    const profile = [
      { offset: -halfWidth,           heightOffset: -0.04, u: 0.00 }, // Left edge bevel bottom
      { offset: -halfWidth + 0.08,    heightOffset:  0.00, u: 0.04 }, // Left edge solid line
      { offset: -halfWidth * 0.5,     heightOffset:  0.045, u: 0.28 }, // Left wheel track
      { offset: 0.0,                  heightOffset:  0.06, u: 0.50 }, // Center crown
      { offset:  halfWidth * 0.5,     heightOffset:  0.045, u: 0.72 }, // Right wheel track
      { offset:  halfWidth - 0.08,    heightOffset:  0.00, u: 0.96 }, // Right edge solid line
      { offset:  halfWidth,           heightOffset: -0.04, u: 1.00 }  // Right edge bevel bottom
    ];

    const numCols = profile.length;
    const colors: number[] = [];
    const roadGeo = new THREE.BufferGeometry();
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i < steps; i++) {
      const s = this.samples[i];
      const p = s.point;
      const b = s.binormal;
      const n = s.normal;

      // Two 3 m stripes and two 3 m gaps per tile. Share the end UV with the next chunk.
      const vProgress = (this.chunkIndex + i / (steps - 1)) * CONFIG.road.chunkLength / 12;

      for (let c = 0; c < numCols; c++) {
        const prof = profile[c];
        const vPos = p.clone()
          .addScaledVector(b, prof.offset)
          .addScaledVector(n, prof.heightOffset);

        positions.push(vPos.x, vPos.y, vPos.z);
        normals.push(n.x, n.y, n.z);
        uvs.push(prof.u, vProgress);
        // Vary the paving independently of the repeating paint and aggregate maps.
        const shade = 0.92 + 0.17 * noise2D(vPos.x * 0.056, vPos.z * 0.056);
        const dust = Math.abs(prof.offset) > halfWidth - 0.1 ? 0.18 + noise2D(vPos.x, vPos.z) * 0.12 : 0;
        colors.push(shade + dust, shade, shade - dust);
      }

      if (i < steps - 1) {
        const row = i * numCols;
        const nextRow = (i + 1) * numCols;
        for (let c = 0; c < numCols - 1; c++) {
          const a = row + c;
          const b_idx = nextRow + c;
          const d = row + c + 1;
          const c_idx = nextRow + c + 1;

          indices.push(a, b_idx, c_idx);
          indices.push(a, c_idx, d);
        }
      }
    }

    roadGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    roadGeo.setIndex(indices);
    roadGeo.computeVertexNormals();

    this.roadMesh = new THREE.Mesh(roadGeo, roadMat);
    this.roadMesh.receiveShadow = true;
    this.group.add(this.roadMesh);

    // Build retro-reflective road studs (Cat's eyes) along center line and edges
    this.buildRoadStuds();
  }

  /**
   * Adds glowing retro-reflective road studs (Amber on center line, Red on left, White on right).
   */
  private buildRoadStuds(): void {
    const halfWidth = CONFIG.road.width * 0.5 - 0.12;
    const spacing = 5;
    const count = Math.ceil((this.samples.length - 4) / spacing);
    const center = new THREE.InstancedMesh(studGeo, studMatAmber, count);
    const left = new THREE.InstancedMesh(studGeo, studMatRed, count);
    const right = new THREE.InstancedMesh(studGeo, studMatWhite, count);
    const matrix = new THREE.Matrix4();
    const origin = new THREE.Vector3();
    const position = new THREE.Vector3();

    for (let i = 0; i < count; i++) {
      const s = this.samples[2 + i * spacing];
      matrix.lookAt(s.tangent, origin, s.normal);
      position.copy(s.point).addScaledVector(s.normal, 0.065);
      center.setMatrixAt(i, matrix.setPosition(position));
      position.copy(s.point).addScaledVector(s.normal, 0.015).addScaledVector(s.binormal, -halfWidth);
      left.setMatrixAt(i, matrix.setPosition(position));
      position.addScaledVector(s.binormal, 2 * halfWidth);
      right.setMatrixAt(i, matrix.setPosition(position));
    }
    this.group.add(center, left, right);
  }

  /**
   * Builds multi-stage roadside shoulder meshes (hard compacted gravel + soft red moorum verge).
   */
  private buildShoulderMesh(shoulderMat: THREE.Material, noise2D: (x: number, z: number) => number): void {
    const steps = this.samples.length;
    const halfWidth = CONFIG.road.width * 0.5;
    const shoulderW = CONFIG.road.shoulderWidth;

    // Compact grey gravel at the pavement fades into exposed red earth.
    const leftColors: number[] = [];
    const rightColors: number[] = [];
    const gravel = new THREE.Color(0.62, 1.25, 1.95);
    const earth = new THREE.Color(0.95, 0.82, 0.72);
    const tint = new THREE.Color();
    const shadeShoulder = (colors: number[], point: THREE.Vector3, distance: number) => {
      const patch = noise2D(point.x * 0.14, point.z * 0.14);
      const mix = THREE.MathUtils.smoothstep(distance + patch * 0.42, 0, 1);
      tint.lerpColors(gravel, earth, mix).multiplyScalar(0.93 + 0.28 * patch);
      colors.push(tint.r, tint.g, tint.b);
    };

    // Left shoulder geometry
    const leftGeo = new THREE.BufferGeometry();
    const leftPositions: number[] = [];
    const leftNormals: number[] = [];
    const leftUvs: number[] = [];
    const leftIndices: number[] = [];

    // Right shoulder geometry
    const rightGeo = new THREE.BufferGeometry();
    const rightPositions: number[] = [];
    const rightNormals: number[] = [];
    const rightUvs: number[] = [];
    const rightIndices: number[] = [];

    // 3 cross-section points per shoulder (road bevel bottom -> mid gravel -> outer dirt slope)
    for (let i = 0; i < steps; i++) {
      const s = this.samples[i];
      const p = s.point;
      const b = s.binormal;
      const n = s.normal;
      const vProgress = (this.chunkIndex + i / (steps - 1)) * CONFIG.road.chunkLength / 6;

      // Left Shoulder Vertices (Inner -> Mid -> Outer)
      const l0 = p.clone().addScaledVector(b, -halfWidth).addScaledVector(n, -0.04);
      const l1 = p.clone().addScaledVector(b, -(halfWidth + shoulderW * 0.45)).addScaledVector(n, -0.07);
      const l2 = p.clone().addScaledVector(b, -(halfWidth + shoulderW)).addScaledVector(n, -0.14);

      shadeShoulder(leftColors, l2, 1);
      shadeShoulder(leftColors, l1, 0.5);
      shadeShoulder(leftColors, l0, 0);
      leftPositions.push(l2.x, l2.y, l2.z, l1.x, l1.y, l1.z, l0.x, l0.y, l0.z);
      leftNormals.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
      leftUvs.push(0.0, vProgress, 0.5, vProgress, 1.0, vProgress);

      // Right Shoulder Vertices (Inner -> Mid -> Outer)
      const r0 = p.clone().addScaledVector(b, halfWidth).addScaledVector(n, -0.04);
      const r1 = p.clone().addScaledVector(b, halfWidth + shoulderW * 0.45).addScaledVector(n, -0.07);
      const r2 = p.clone().addScaledVector(b, halfWidth + shoulderW).addScaledVector(n, -0.14);

      shadeShoulder(rightColors, r0, 0);
      shadeShoulder(rightColors, r1, 0.5);
      shadeShoulder(rightColors, r2, 1);
      rightPositions.push(r0.x, r0.y, r0.z, r1.x, r1.y, r1.z, r2.x, r2.y, r2.z);
      rightNormals.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
      rightUvs.push(0.0, vProgress, 0.5, vProgress, 1.0, vProgress);

      if (i < steps - 1) {
        const row = i * 3;
        const nextRow = (i + 1) * 3;

        // Left quads (2 quad columns)
        for (let c = 0; c < 2; c++) {
          const a = row + c;
          const b_idx = nextRow + c;
          const d = row + c + 1;
          const c_idx = nextRow + c + 1;
          leftIndices.push(a, b_idx, c_idx, a, c_idx, d);
        }

        // Right quads (2 quad columns)
        for (let c = 0; c < 2; c++) {
          const a = row + c;
          const b_idx = nextRow + c;
          const d = row + c + 1;
          const c_idx = nextRow + c + 1;
          rightIndices.push(a, b_idx, c_idx, a, c_idx, d);
        }
      }
    }

    leftGeo.setAttribute('color', new THREE.Float32BufferAttribute(leftColors, 3));
    leftGeo.setAttribute('position', new THREE.Float32BufferAttribute(leftPositions, 3));
    leftGeo.setAttribute('normal', new THREE.Float32BufferAttribute(leftNormals, 3));
    leftGeo.setAttribute('uv', new THREE.Float32BufferAttribute(leftUvs, 2));
    leftGeo.setIndex(leftIndices);
    leftGeo.computeVertexNormals();

    this.leftShoulderMesh = new THREE.Mesh(leftGeo, shoulderMat);
    this.leftShoulderMesh.receiveShadow = true;
    this.group.add(this.leftShoulderMesh);

    rightGeo.setAttribute('color', new THREE.Float32BufferAttribute(rightColors, 3));
    rightGeo.setAttribute('position', new THREE.Float32BufferAttribute(rightPositions, 3));
    rightGeo.setAttribute('normal', new THREE.Float32BufferAttribute(rightNormals, 3));
    rightGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rightUvs, 2));
    rightGeo.setIndex(rightIndices);
    rightGeo.computeVertexNormals();

    this.rightShoulderMesh = new THREE.Mesh(rightGeo, shoulderMat);
    this.rightShoulderMesh.receiveShadow = true;
    this.group.add(this.rightShoulderMesh);
  }

  /**
   * Builds a high-resolution landscape mesh with 4-octave FBM noise,
   * engineered cut-and-fill slopes, and multi-biome vertex colors.
   */
  public *buildScenery(noise2D: (x: number, y: number) => number, terrainMat: THREE.Material): Generator<void> {
    const samples = this.getTerrainSamples();
    const edge = CONFIG.road.width / 2 + CONFIG.road.shoulderWidth;
    const distances = [edge + CONFIG.road.drainWidth * 0.5, edge + CONFIG.road.drainWidth];
    // Identical boundary columns even on chunks with roadside plots.
    for (let i = 0; i <= 48; i++) distances.push(edge + 312 * Math.pow(i / 48, 1.85));
    for (const plot of [CONFIG.roadside.dhaba, CONFIG.roadside.chai]) {
      const center = edge + plot.setback;
      const half = plot.plotDepth / 2;
      distances.push(center - half, center, center + half, center + half + plot.gradingTransition);
    }
    const offsets = [...new Set(distances)].sort((a, b) => a - b);
    const width = offsets.length;
    const vertexCount = 2 * samples.length * width;
    const positions = new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3);
    const colors = new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3);
    const uvs = new THREE.BufferAttribute(new Float32Array(vertexCount * 2), 2);
    const IndexArray = vertexCount > 65535 ? Uint32Array : Uint16Array;
    const indices = new IndexArray(2 * (samples.length - 1) * (width - 1) * 6);
    const point = new THREE.Vector3();
    let vertex = 0;
    let index = 0;
    let rows = 0;

    for (const side of [-1, 1]) {
      for (const sample of samples) {
        for (let i = 0; i < width; i++) {
          const distance = offsets[i];
          point.copy(sample.point).addScaledVector(sample.binormal, side * distance);
          if (i === 0) point.addScaledVector(sample.normal, -0.14);
          point.y = this.getPreparedTerrainHeight(point, sample, side * distance, noise2D);
          const { x, y, z } = point;
          const patch = noise2D(x * 0.042, z * 0.042);
          const shade = noise2D(x * 0.013, z * 0.013);
          const verge = 1 - THREE.MathUtils.smoothstep(distance, edge, edge + 6);
          const channel = TerrainUtils.drainageProfile(distance - edge);
          const a = vertex++;
          const light = (0.96 + patch * 0.21 + shade * 0.22) * (1 - 0.44 * channel);
          colors.setXYZ(a, verge + patch * 0.42, 0.44 + shade * 0.5, light);
          uvs.setXY(a, x / 4, z / 4);
          positions.setXYZ(a, x, y, z);
          if (sample === samples[0] || i === 0) continue;
          const b = a - width;
          indices[index++] = b - 1;
          indices[index++] = side > 0 ? a - 1 : a;
          indices[index++] = side > 0 ? a : a - 1;
          indices[index++] = b - 1;
          indices[index++] = side > 0 ? a : b;
          indices[index++] = side > 0 ? b : a;
        }
        if (++rows % TERRAIN_ROWS_PER_STEP === 0) yield;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', positions);
    geo.setAttribute('color', colors);
    geo.setAttribute('uv', uvs);
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = true;
    this.group.add(terrain);
    yield;
    this.vegetation = yield* createVegetation(this.chunkIndex, geo, offsets, samples.length, this.roadsideBusinessSite);
    this.group.add(this.vegetation.group);
    yield;
    this.buildProps(noise2D);
    this.group.add(this.propsGroup);
  }

  private getTerrainSamples(): RoadSample[] {
    const site = this.roadsideBusinessSite;
    if (!site) return this.samples;

    const samplesWithProgress = this.samples.map((sample, index) => ({
      progress: index,
      sample
    }));
    const halfPlotWidth = site.plotWidth * 0.5;
    const boundaryOffsets = [
      -halfPlotWidth - site.gradingTransition,
      -halfPlotWidth,
      halfPlotWidth,
      halfPlotWidth + site.gradingTransition
    ];

    for (const boundaryOffset of boundaryOffsets) {
      for (let index = 0; index < this.samples.length - 1; index++) {
        const start = this.samples[index];
        const end = this.samples[index + 1];
        const startOffset = start.point.clone().sub(site.center).dot(site.localX);
        const endOffset = end.point.clone().sub(site.center).dot(site.localX);
        if ((boundaryOffset - startOffset) * (boundaryOffset - endOffset) > 0) continue;

        const offsetSpan = endOffset - startOffset;
        if (Math.abs(offsetSpan) < 0.0001) break;
        const ratio = THREE.MathUtils.clamp(
          (boundaryOffset - startOffset) / offsetSpan,
          0,
          1
        );
        if (ratio > 0.001 && ratio < 0.999) {
          samplesWithProgress.push({
            progress: index + ratio,
            sample: this.interpolateRoadSample(start, end, ratio)
          });
        }
        break;
      }
    }

    samplesWithProgress.sort((a, b) => a.progress - b.progress);
    return samplesWithProgress
      .filter((entry, index) => (
        index === 0 || Math.abs(entry.progress - samplesWithProgress[index - 1].progress) > 0.0001
      ))
      .map((entry) => entry.sample);
  }

  private interpolateRoadSample(start: RoadSample, end: RoadSample, ratio: number): RoadSample {
    const point = start.point.clone().lerp(end.point, ratio);
    return {
      point,
      tangent: start.tangent.clone().lerp(end.tangent, ratio).normalize(),
      binormal: start.binormal.clone().lerp(end.binormal, ratio).normalize(),
      normal: start.normal.clone().lerp(end.normal, ratio).normalize(),
      elevation: point.y,
      banking: THREE.MathUtils.lerp(start.banking, end.banking, ratio),
      curvature: THREE.MathUtils.lerp(start.curvature, end.curvature, ratio)
    };
  }

  private getPreparedTerrainHeight(
    point: THREE.Vector3,
    roadSample: RoadSample,
    distanceFromCenter: number,
    noise2D: (x: number, y: number) => number
  ): number {
    const naturalHeight = TerrainUtils.getEngineeredHeight(
      point.x,
      point.z,
      roadSample.point,
      distanceFromCenter,
      noise2D,
      roadSample.binormal,
      roadSample.normal
    );
    return applyRoadsidePlotHeight(
      naturalHeight,
      point.x,
      point.z,
      this.roadsideBusinessSite
    );
  }

  /**
   * Places highway infrastructure (W-beam guardrails, signs, milestones) and authentic Indian flora.
   */
  private buildProps(noise2D: (x: number, z: number) => number): void {
    const edge = CONFIG.road.width / 2 + CONFIG.road.shoulderWidth;
    const start = this.chunkIndex * this.length;
    const site = this.roadsideBusinessSite;
    const sampleAt = (fraction: number) => {
      const index = fraction * (this.samples.length - 1);
      const first = Math.floor(index);
      return this.interpolateRoadSample(this.samples[first], this.samples[first+1], index-first);
    };
    const occupied: { fraction: number; side: number }[] = [];
    const place = (kind: Sign, fraction: number, side = 1) => {
      // Preserve kilometre locations and reserve a clear approach to large boards.
      const nearby = occupied.some(p => p.side === side && Math.abs(fraction - p.fraction) * this.length < 19);
      if (nearby) {
        if (kind.startsWith('chevron')) return;
        fraction += fraction > .5 ? -.105 : .105;
      }
      const sample = sampleAt(fraction);
      const wide = kind === 'directions';
      let offset = (edge + CONFIG.road.drainWidth + (wide ? 1 : 0.32)) * side;
      const point = sample.point.clone().addScaledVector(sample.binormal, offset);
      if (site && getDistanceFromPlotCore(site, point.x, point.z) < (wide ? 4 : 2)) {
        if (kind.startsWith('chevron')) return;
        offset *= -1;
        point.copy(sample.point).addScaledVector(sample.binormal, offset);
      }
      occupied.push({ fraction, side: Math.sign(offset) });
      point.y = this.getPreparedTerrainHeight(point, sample, offset, noise2D);
      const sign = highwaySign(kind, start + fraction*this.length);
      sign.position.copy(point);
      // Artwork is on the local +Z face. Keep the posts plumb on banked roads.
      sign.rotation.y = Math.atan2(-sample.tangent.x, -sample.tangent.z);
      this.propsGroup.add(sign);
    };

    // One stone per kilometre, including when a chunk is regenerated in reverse.
    const first = Math.ceil((start - 82) / 1000) * 1000 + 82;
    for (let m = first; m < start + this.length; m += 1000) {
      place('milestone', (m - start) / this.length);
    }
    const phase = THREE.MathUtils.euclideanModulo(this.chunkIndex, 8);
    if (phase === 0) place('directions', .68);
    if (phase === 1 || phase === 5) place('speed', .82);
    if (phase === 2) place('ghat', .76);

    // A positive turn about Y heads toward +X, the driver's left in this world.
    const entry = sampleAt(.26);
    const exit = sampleAt(.73);
    const turn = Math.atan2(new THREE.Vector3().crossVectors(entry.tangent, exit.tangent).y,
      entry.tangent.dot(exit.tangent));
    if (Math.abs(turn) > .068) {
      const left = turn > 0;
      const tight = Math.abs(turn) > Math.PI / 2;
      place(left ? (tight ? 'hairpin-left' : 'left') : (tight ? 'hairpin-right' : 'right'), .12);
      if (Math.abs(turn) > .13) {
        for (const t of [.36, .49, .62]) {
          place(left ? 'chevron-left' : 'chevron-right', t, left ? -1 : 1);
        }
      }
    } else if (exit.point.y - entry.point.y < -this.length*.017) {
      place('descent', .14);
    } else if (phase === 3 || phase === 6) {
      const cut = exit.point.clone().addScaledVector(exit.binormal, edge+15);
      const rise = this.getPreparedTerrainHeight(cut,exit,edge+15,noise2D) - exit.point.y;
      if (rise > 7) place('rocks', .19);
      else if (CONFIG.road.width < 7) place('narrow', .19);
    }
    this.buildGuardrails();
    this.buildRoadsideBusiness(site);
  }

  private selectRoadsideBusinessSite(
    noise2D: (x: number, y: number) => number
  ): RoadsideBusinessSite | null {
    const businessTypes: RoadsideBusinessType[] = ['dhaba', 'chai'];
    const type = businessTypes.find((candidate) => {
      const businessConfig = CONFIG.roadside[candidate];
      const chunkPhase = (
        (this.chunkIndex % businessConfig.chunkInterval) + businessConfig.chunkInterval
      ) % businessConfig.chunkInterval;
      return chunkPhase === businessConfig.chunkPhase;
    });

    if (!type) return null;

    const businessConfig = CONFIG.roadside[type];
    const sampleIndex = Math.floor(this.samples.length * businessConfig.sampleFraction);
    const sample = this.samples[sampleIndex];

    // Prefer the inside of a bend to avoid guardrails; alternate sides on straights.
    const side: RoadSide = Math.abs(sample.curvature) > CONFIG.roadside.curveSideThreshold
      ? (sample.curvature > 0 ? 1 : -1)
      : (this.chunkIndex % 2 === 0 ? -1 : 1);
    const shoulderEdge = CONFIG.road.width * 0.5 + CONFIG.road.shoulderWidth;
    const lateralDistance = shoulderEdge + businessConfig.setback;
    const businessPosition = sample.point.clone().addScaledVector(
      sample.binormal,
      side * lateralDistance
    );
    businessPosition.y = TerrainUtils.getEngineeredHeight(
      businessPosition.x,
      businessPosition.z,
      sample.point,
      side * lateralDistance,
      noise2D,
      sample.binormal,
      sample.normal
    );

    const towardRoad = sample.binormal.clone().multiplyScalar(-side);
    towardRoad.y = 0;
    towardRoad.normalize();
    const worldUp = new THREE.Vector3(0, 1, 0);
    const localX = new THREE.Vector3().crossVectors(worldUp, towardRoad).normalize();
    const localY = new THREE.Vector3().crossVectors(towardRoad, localX).normalize();
    const orientation = new THREE.Matrix4().makeBasis(localX, localY, towardRoad);

    return {
      type,
      side,
      center: businessPosition,
      orientation: new THREE.Quaternion().setFromRotationMatrix(orientation),
      localX,
      roadDirection: towardRoad,
      plateauElevation: businessPosition.y,
      plotWidth: businessConfig.plotWidth,
      plotDepth: businessConfig.plotDepth,
      gradingTransition: businessConfig.gradingTransition
    };
  }

  private buildRoadsideBusiness(site: RoadsideBusinessSite | null): void {
    if (!site) return;

    const business = RoadsideBusiness.create(site.type, this.chunkIndex);
    business.position.copy(site.center);
    business.quaternion.copy(site.orientation);
    this.propsGroup.add(business);
  }

  /**
   * Generates continuous galvanized steel W-beam guardrails with reflective tabs on outer curves.
   */
  private buildGuardrails(): void {
    const halfRoad = CONFIG.road.width * 0.5 + CONFIG.road.shoulderWidth - 0.15;
    // Identify sections with notable curve or embankment
    let inGuardrail = false;
    let guardrailStart = 0;
    let guardrailSide = 1;

    for (let i = 0; i < this.samples.length; i++) {
      const s = this.samples[i];
      const needsRail = Math.abs(s.curvature) > 0.0065;
      const side = s.curvature > 0 ? -1 : 1; // Outer side of curve

      if (needsRail && !inGuardrail) {
        inGuardrail = true;
        guardrailStart = Math.max(0, i - 2);
        guardrailSide = side;
      } else if (!needsRail && inGuardrail && (i - guardrailStart > 8)) {
        inGuardrail = false;
        this.generateRailRibbon(guardrailStart, i, guardrailSide, halfRoad);
      }
    }

    if (inGuardrail) {
      this.generateRailRibbon(guardrailStart, this.samples.length - 1, guardrailSide, halfRoad);
    }
  }

  private generateRailRibbon(
    startIdx: number,
    endIdx: number,
    side: number,
    lateralDist: number
  ): void {
    const count = endIdx - startIdx + 1;
    if (count < 2) return;

    const geo = new THREE.BufferGeometry();
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const posts = new THREE.InstancedMesh(postGeo, postMat, Math.ceil(count / 3));
    const reflectors = new THREE.InstancedMesh(reflectorGeo, side < 0 ? studMatRed : studMatAmber, posts.count);
    const matrix = new THREE.Matrix4();
    const railElevation = 0.55;
    // Depth of the two ridges measured toward traffic, from the post face.
    const profile = [0, 0.075, 0.075, 0.012, 0.075, 0.075, 0];
    const stride = profile.length;
    const vertex = new THREE.Vector3();
    for (let j = 0; j < count; j++) {
      const s = this.samples[startIdx + j];
      const b = s.binormal;
      const n = s.normal;
      const base = s.point.clone().addScaledVector(b, side * lateralDist).addScaledVector(n, -0.14);
      const globalSample = this.chunkIndex * (this.samples.length - 1) + startIdx + j;
      for (let k = 0; k < stride; k++) {
        const v = k / (stride - 1);
        vertex.copy(base).addScaledVector(n, railElevation + (v - 0.5) * 0.35)
          .addScaledVector(b, -side * (0.06 + profile[k]));
        positions.push(vertex.x, vertex.y, vertex.z);
        uvs.push(globalSample / 4, v);
        if (j > 0 && k > 0) {
          const a = j * stride + k;
          indices.push(a - stride - 1, a - 1, a, a - stride - 1, a, a - stride);
        }
      }
      if (j % 3 === 0) {
        matrix.makeBasis(b, n, s.tangent);
        vertex.copy(base).addScaledVector(n, 0.29);
        posts.setMatrixAt(j / 3, matrix.setPosition(vertex));
        vertex.copy(base).addScaledVector(n, railElevation).addScaledVector(b, -side * 0.15);
        reflectors.setMatrixAt(j / 3, matrix.setPosition(vertex));
      }
    }

    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);

    geo.computeVertexNormals();
    const railMesh = new THREE.Mesh(geo, railMat);
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    posts.castShadow = true;
    this.group.add(railMesh, posts, reflectors);
  }

  public dispose(): void {
    const disposedMaterials = new Set<THREE.Material>();
    const disposedTextures = new Set<THREE.Texture>();

    this.group.traverse((obj) => {
      if (obj instanceof THREE.InstancedMesh) {
        // Instances share geometry and materials across chunks.
        obj.dispose();
      } else if (obj instanceof THREE.Mesh && !obj.userData.sharedRoadsideModel) {
        obj.geometry.dispose();
      }
    });

    // Only the materials in propsGroup are owned by this chunk.
    this.propsGroup.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || obj.userData.sharedRoadsideModel) return;
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const material of materials) {
        if (disposedMaterials.has(material)) continue;
        disposedMaterials.add(material);

        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture && !isSharedSurface(value) && !disposedTextures.has(value)) {
            disposedTextures.add(value);
            value.dispose();
          }
        }
        material.dispose();
      }
    });
  }
}
