import * as THREE from 'three';
import { CONFIG } from '../config';
import { TextureGenerator } from './Textures';
import { highwaySign, type Sign } from './HighwaySigns';
import { isSharedSurface, ROADWAY_LAYER } from './Surface';
import { laneCenter, shoulderEdge, type RoadProfile } from './RoadProfile';
import { branchAt, MAIN, neighbour, type Neighbour, type Stop } from './RoadLayout';
import type { RoadSource, TerrainNoise } from './RoadSource';
import { cityBlocks, createCheckpoint, createCrossing, medianBarrier, roadBoards, tunnel } from './CorridorModels';
import { TerrainUtils } from './TerrainUtils';
import { createVegetation, type Vegetation } from './Vegetation';
import { RoadsideBusiness } from './RoadsideBusiness';
import { createTollPlaza } from './RoadStopModels';
import { stopObstacles } from './RoadObstacles';
import type { Box } from '../vehicle/Collision';
import {
  applyRoadsidePlotHeight,
  getDistanceFromPlotCore,
  RoadSide,
  RoadsideBusinessSite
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

const studGeo = new THREE.CylinderGeometry(0.065, 0.105, 0.036, 8).scale(0.82, 1, 1);
const arrowPaint = new THREE.MeshStandardMaterial({
  color: 0xe7e5da, roughness: 0.74, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1
});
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

const bayMat = new THREE.MeshStandardMaterial({ color: 0xffc21a, roughness: 0.8, side: THREE.DoubleSide });

const reflectorGeo = new THREE.BoxGeometry(0.055, 0.11, 0.19).rotateY(Math.PI / 4);
const postGeo = new THREE.BoxGeometry(0.12, 0.85, 0.12);

export interface RoadSample {
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  binormal: THREE.Vector3;
  normal: THREE.Vector3;
  elevation: number;
  meters: number;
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
  public readonly obstacles: Box[];

  private roadMesh!: THREE.Mesh;
  private leftShoulderMesh!: THREE.Mesh;
  private rightShoulderMesh!: THREE.Mesh;
  public vegetation!: Vegetation;
  private propsGroup: THREE.Group = new THREE.Group();
  /** Halfway along. Widths elsewhere come from the source. */
  private readonly profile: RoadProfile;
  private readonly stop: Stop | null;

  constructor(
    chunkIndex: number,
    controlPoints: THREE.Vector3[],
    private readonly source: RoadSource,
    public readonly road: number,
    roadMaterial: THREE.Material,
    shoulderMaterial: THREE.Material
  ) {
    const { noise2D } = source;
    this.chunkIndex = chunkIndex;
    this.group = new THREE.Group();
    this.length = CONFIG.road.chunkLength;
    this.profile = source.profileAt((chunkIndex + 0.5) * this.length, road);
    this.stop = source.stopOn(chunkIndex, road);
    this.obstacles = stopObstacles(this.stop, this.profile);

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

  private neighbourAt(meters: number): Neighbour | null {
    return neighbour(this.source, meters, this.road);
  }

  private profileAt(sample: RoadSample): RoadProfile {
    return this.source.profileAt(sample.meters, this.road);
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

    // Smoothed heading change at control points 2 to 7, identical for both chunks sharing one.
    const { points } = this.curve;
    const heading = points.slice(1).map((p, i) => Math.atan2(p.x - points[i].x, p.z - points[i].z));
    const turn = (i: number) => Math.atan2(Math.sin(heading[i] - heading[i - 1]), Math.cos(heading[i] - heading[i - 1]));
    const turns: number[] = [];
    for (let i = 2; i <= 7; i++) turns[i] = turn(i - 1) * 0.25 + turn(i) * 0.5 + turn(i + 1) * 0.25;

    for (let i = 0; i <= steps; i++) {
      const alpha = i / steps;
      const u = uStart + alpha * uSpan;

      const point = this.curve.getPoint(u);
      this.roadBounds.expandByPoint(point);
      const tangent = this.curve.getTangent(u).normalize();

      // Ease between control points. A Catmull-Rom curve's own curvature jumps at each one,
      // which used to kink the road edges and guardrails.
      const knot = Math.min(6, Math.floor(u * 9 + 1e-6));
      const curvature = THREE.MathUtils.lerp(
        turns[knot], turns[knot + 1], THREE.MathUtils.smoothstep(u * 9 - knot, 0, 1)
      ) * 9;

      // Banking angle: tilt road into corner (up to ~4.3 degrees)
      const banking = THREE.MathUtils.clamp(-curvature * 0.07, -0.075, 0.075);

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
        meters: (this.chunkIndex + alpha) * this.length,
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
    // Seven points across give a smooth camber and crisp edges.
    const crossSection = (width: number) => {
      const half = width / 2;
      return [
        { offset: -half, heightOffset: -0.04, u: 0 },
        { offset: -half + 0.08, heightOffset: 0, u: 0.08 / width },
        { offset: -half * 0.5, heightOffset: 0.045, u: 0.25 },
        { offset: 0, heightOffset: 0.06, u: 0.5 },
        { offset: half * 0.5, heightOffset: 0.045, u: 0.75 },
        { offset: half - 0.08, heightOffset: 0, u: 1 - 0.08 / width },
        { offset: half, heightOffset: -0.04, u: 1 }
      ];
    };
    const covered: boolean[] = [];
    const numCols = 7;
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
      const profile = crossSection(this.profileAt(s).width);
      const other = this.road === MAIN ? null : this.neighbourAt(s.meters);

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
        // The main road's own surface serves the start of a branch.
        covered.push(!!other && Math.abs(prof.offset - other.lateral) < other.profile.width / 2 - 0.2);
        // Vary the paving independently of the repeating paint and aggregate maps.
        const shade = 0.92 + 0.17 * noise2D(vPos.x * 0.056, vPos.z * 0.056);
        colors.push(shade, shade, shade);
      }

      if (i < steps - 1) {
        const row = i * numCols;
        const nextRow = (i + 1) * numCols;
        for (let c = 0; c < numCols - 1; c++) {
          const a = row + c;
          const b_idx = nextRow + c;
          const d = row + c + 1;
          const c_idx = nextRow + c + 1;
          if (covered[a] && covered[b_idx] && covered[d] && covered[c_idx]) continue;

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
    this.roadMesh.layers.set(ROADWAY_LAYER);
    this.group.add(this.roadMesh);

    // Build retro-reflective road studs (Cat's eyes) along center line and edges
    this.buildRoadStuds();
  }

  /**
   * Adds glowing retro-reflective road studs (Amber on center line, Red on left, White on right).
   */
  private buildRoadStuds(): void {
    const spacing = 5;
    const count = Math.ceil((this.samples.length - 4) / spacing);
    const center = new THREE.InstancedMesh(studGeo, studMatAmber, count * 2);
    let markers = 0;
    const left = new THREE.InstancedMesh(studGeo, studMatRed, count);
    const right = new THREE.InstancedMesh(studGeo, studMatWhite, count);
    const matrix = new THREE.Matrix4();
    const origin = new THREE.Vector3();
    const position = new THREE.Vector3();

    for (let i = 0; i < count; i++) {
      const s = this.samples[2 + i * spacing];
      const profile = this.profileAt(s);
      const halfWidth = profile.width * 0.5 - 0.68;
      // Trace both yellow lines on divided roads and hide studs on overlapping branches.
      const shared = this.road !== MAIN && !!this.neighbourAt(s.meters) && this.neighbourAt(s.meters)!.lateral > -12;
      const sunk = shared ? 1 : 0;
      matrix.lookAt(s.tangent, origin, s.normal);
      const inset = profile.median * 0.4;
      position.copy(s.point).addScaledVector(s.normal, 0.065 - sunk).addScaledVector(s.binormal, -inset);
      center.setMatrixAt(markers++, matrix.setPosition(position));
      if (inset) {
        position.addScaledVector(s.binormal, 2 * inset);
        center.setMatrixAt(markers++, matrix.setPosition(position));
      }
      position.copy(s.point).addScaledVector(s.normal, 0.015 - sunk).addScaledVector(s.binormal, -halfWidth);
      left.setMatrixAt(i, matrix.setPosition(position));
      position.addScaledVector(s.binormal, 2 * halfWidth);
      right.setMatrixAt(i, matrix.setPosition(position));
    }
    center.count = markers;
    this.group.add(center, left, right);
  }

  /**
   * Builds multi-stage roadside shoulder meshes (hard compacted gravel + soft red moorum verge).
   */
  private buildShoulderMesh(shoulderMat: THREE.Material, noise2D: (x: number, z: number) => number): void {
    const steps = this.samples.length;

    // Compact grey gravel at the pavement fades into dusty earth.
    const leftColors: number[] = [];
    const rightColors: number[] = [];
    const gravel = new THREE.Color(0.72, 0.79, 0.88);
    const earth = new THREE.Color(0.97, 0.58, 0.36);
    const tint = new THREE.Color();
    const shadeShoulder = (colors: number[], point: THREE.Vector3, distance: number) => {
      const patch = noise2D(point.x * 0.14, point.z * 0.14);
      const mix = THREE.MathUtils.smoothstep(distance + patch * 0.42, 0, 1);
      const rut = distance === 0.5 ? 0.19 + 0.09 * patch : 0;
      tint.lerpColors(gravel, earth, mix).multiplyScalar(1 + 0.24 * patch - rut);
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

      const profile = this.profileAt(s);
      const halfWidth = profile.width / 2;
      const shoulderW = profile.shoulderWidth;

      // Left Shoulder Vertices (Inner -> Mid -> Outer)
      const l0 = p.clone().addScaledVector(b, -halfWidth).addScaledVector(n, -0.04);
      const l1 = p.clone().addScaledVector(b, -(halfWidth + shoulderW * 0.45)).addScaledVector(n, -0.07);
      const l2 = p.clone().addScaledVector(b, -(halfWidth + shoulderW)).addScaledVector(n, -0.14);

      shadeShoulder(leftColors, l2, 1);
      shadeShoulder(leftColors, l1, 0.5);
      shadeShoulder(leftColors, l0, 0);
      leftPositions.push(l2.x, l2.y, l2.z, l1.x, l1.y, l1.z, l0.x, l0.y, l0.z);
      leftNormals.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
      // World coordinates share the gravel tile with the sand on the asphalt edge.
      for (const v of [l2, l1, l0]) leftUvs.push(v.x / 2.4, v.z / 2.4);

      // Right Shoulder Vertices (Inner -> Mid -> Outer)
      const r0 = p.clone().addScaledVector(b, halfWidth).addScaledVector(n, -0.04);
      const r1 = p.clone().addScaledVector(b, halfWidth + shoulderW * 0.45).addScaledVector(n, -0.07);
      const r2 = p.clone().addScaledVector(b, halfWidth + shoulderW).addScaledVector(n, -0.14);

      shadeShoulder(rightColors, r0, 0);
      shadeShoulder(rightColors, r1, 0.5);
      shadeShoulder(rightColors, r2, 1);
      rightPositions.push(r0.x, r0.y, r0.z, r1.x, r1.y, r1.z, r2.x, r2.y, r2.z);
      rightNormals.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
      for (const v of [r0, r1, r2]) rightUvs.push(v.x / 2.4, v.z / 2.4);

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
    this.leftShoulderMesh.layers.set(ROADWAY_LAYER);
    this.group.add(this.leftShoulderMesh);

    rightGeo.setAttribute('color', new THREE.Float32BufferAttribute(rightColors, 3));
    rightGeo.setAttribute('position', new THREE.Float32BufferAttribute(rightPositions, 3));
    rightGeo.setAttribute('normal', new THREE.Float32BufferAttribute(rightNormals, 3));
    rightGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rightUvs, 2));
    rightGeo.setIndex(rightIndices);
    rightGeo.computeVertexNormals();

    this.rightShoulderMesh = new THREE.Mesh(rightGeo, shoulderMat);
    this.rightShoulderMesh.receiveShadow = true;
    this.rightShoulderMesh.layers.set(ROADWAY_LAYER);
    this.group.add(this.rightShoulderMesh);
  }

  /**
   * Builds a high-resolution landscape mesh with 4-octave FBM noise,
   * engineered cut-and-fill slopes, and multi-biome vertex colors.
   */
  public *buildScenery(noise2D: TerrainNoise, terrainMat: THREE.Material): Generator<void> {
    const samples = this.getTerrainSamples();
    const edge = shoulderEdge(this.profile);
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
    const theirs = new Uint8Array(vertexCount);

    for (const side of [-1, 1]) {
      for (const sample of samples) {
        const profile = this.profileAt(sample);
        const other = this.neighbourAt(sample.meters);
        const widening = shoulderEdge(profile) - edge;
        for (let i = 0; i < width; i++) {
          const distance = offsets[i] + widening;
          point.copy(sample.point).addScaledVector(sample.binormal, side * distance);
          if (i === 0) point.addScaledVector(sample.normal, -0.14);
          point.y = this.getPreparedTerrainHeight(point, sample, side * distance, noise2D, profile, other);
          const { x, y, z } = point;
          const patch = noise2D(x * 0.042, z * 0.042);
          const shade = noise2D(x * 0.013, z * 0.013);
          const own = distance - edge - widening;
          const past = other ? Math.min(own, TerrainUtils.pastEdge(side * distance - other.lateral, other.profile)) : own;
          const verge = 1 - THREE.MathUtils.smoothstep(past, 0, 6);
          const channel = TerrainUtils.drainageProfile(past);
          const a = vertex++;
          if (other?.weight === 1 && past < own) theirs[a] = 1;
          const light = (0.96 + patch * 0.21 + shade * 0.22) * (1 - 0.44 * channel);
          colors.setXYZ(a, verge + patch * 0.42, 0.44 + shade * 0.5, light);
          uvs.setXY(a, x / 4, z / 4);
          positions.setXYZ(a, x, y, z);
          if (sample === samples[0] || i === 0) continue;
          const b = a - width;
          // The other road draws the ground on its own side of a junction.
          if (theirs[a] && theirs[a - 1] && theirs[b] && theirs[b - 1]) continue;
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
    geo.setIndex(new THREE.BufferAttribute(indices.slice(0, index), 1));
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = true;
    this.group.add(terrain);
    yield;
    this.vegetation = yield* createVegetation(
      this.chunkIndex + this.road * 1000, geo, offsets, samples.length, this.roadsideBusinessSite,
      (row, lateral) => this.isWild(samples[row], lateral)
    );
    this.group.add(this.vegetation.group);
    yield;
    this.buildProps(noise2D);
    this.group.add(this.propsGroup);
  }

  /** Whether plants may grow at a point beside the road. */
  private isWild(sample: RoadSample, lateral: number): boolean {
    const setting = this.source.setting(this.chunkIndex, this.road);
    if (setting === 'city' && Math.abs(lateral) < 60) return Math.abs(lateral) < 21;
    if (setting === 'tunnel' && Math.abs(lateral) < 24) return false;
    const other = this.neighbourAt(sample.meters);
    if (!other) return true;
    const theirs = TerrainUtils.pastEdge(lateral - other.lateral, other.profile);
    return theirs > 3 && theirs > TerrainUtils.pastEdge(lateral, this.profileAt(sample));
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
      meters: THREE.MathUtils.lerp(start.meters, end.meters, ratio),
      banking: THREE.MathUtils.lerp(start.banking, end.banking, ratio),
      curvature: THREE.MathUtils.lerp(start.curvature, end.curvature, ratio)
    };
  }

  private getPreparedTerrainHeight(
    point: THREE.Vector3,
    roadSample: RoadSample,
    distanceFromCenter: number,
    noise2D: TerrainNoise,
    profile = this.profileAt(roadSample),
    other = this.neighbourAt(roadSample.meters)
  ): number {
    const naturalHeight = TerrainUtils.getEngineeredHeight(
      point.x,
      point.z,
      roadSample.point,
      distanceFromCenter,
      noise2D,
      profile,
      roadSample.binormal,
      roadSample.normal,
      other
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
  private buildProps(noise2D: TerrainNoise): void {
    const edge = shoulderEdge(this.profile);
    const start = this.chunkIndex * this.length;
    const site = this.roadsideBusinessSite;
    const sampleAt = (fraction: number) => {
      const index = fraction * (this.samples.length - 1);
      const first = Math.floor(index);
      return this.interpolateRoadSample(this.samples[first], this.samples[first+1], index-first);
    };
    const occupied: { fraction: number; side: number }[] = [];
    const { stop, source } = this;
    const toll = stop?.type === 'toll';
    const acrossRoad = toll || stop?.type === 'weigh' || stop?.type === 'rto' || stop?.type === 'crossing';
    if (this.hasBay || acrossRoad) occupied.push({ fraction: 0.5, side: 1 }, { fraction: 0.5, side: -1 });
    if (acrossRoad) {
      const sample = sampleAt(0.5);
      const plaza = toll ? createTollPlaza(this.profile)
        : stop.type === 'crossing' ? createCrossing(this.profile) : createCheckpoint(this.profile, stop.name);
      plaza.position.copy(sample.point);
      plaza.rotation.y = Math.atan2(-sample.tangent.x, -sample.tangent.z);
      this.propsGroup.add(plaza);
    }
    const place = (kind: Sign, fraction: number, side = 1, facingBack = false) => {
      // Preserve kilometre locations and reserve a clear approach to large boards.
      const nearby = occupied.some(p => p.side === side && Math.abs(fraction - p.fraction) * this.length < 19);
      if (nearby) {
        if (kind.startsWith('chevron')) return;
        fraction += fraction > .5 ? -.105 : .105;
      }
      const sample = sampleAt(fraction);
      if (source.setting(this.chunkIndex, this.road) === 'tunnel') return;
      const beside = this.neighbourAt(sample.meters);
      if (beside && Math.abs(beside.lateral) < 60 && Math.sign(beside.lateral) === side) return;
      const overhead = kind === 'fork';
      const wide = kind === 'directions' || overhead;
      let offset = (edge + CONFIG.road.drainWidth + (wide ? 1 : 0.32)) * side;
      const point = sample.point.clone().addScaledVector(sample.binormal, offset);
      if (site && getDistanceFromPlotCore(site, point.x, point.z) < (wide ? 4 : 2)) {
        if (kind.startsWith('chevron')) return;
        offset *= -1;
        point.copy(sample.point).addScaledVector(sample.binormal, offset);
      }
      occupied.push({ fraction, side: Math.sign(offset) });
      if (overhead) point.copy(sample.point);
      else point.y = this.getPreparedTerrainHeight(point, sample, offset, noise2D);
      const sign = highwaySign(kind, start + fraction*this.length, roadBoards(source, sample.meters, this.road),
        this.profileAt(sample));
      sign.position.copy(point);
      // Artwork is on the local +Z face. Keep the posts plumb on banked roads.
      sign.rotation.y = Math.atan2(-sample.tangent.x, -sample.tangent.z) + (facingBack ? Math.PI : 0);
      this.propsGroup.add(sign);
    };

    // One stone per kilometre, including when a chunk is regenerated in reverse.
    const first = Math.ceil((start - 82) / 1000) * 1000 + 82;
    for (let m = first; m < start + this.length; m += 1000) {
      place('milestone', (m - start) / this.length);
    }
    for (const { from, to } of source.branches) {
      if (this.road !== MAIN) break;
      if (this.chunkIndex === from - 1 || this.chunkIndex === to) {
        const reverse = this.chunkIndex === to;
        place('fork', reverse ? .55 : .45, reverse ? -1 : 1, reverse);
        for (const fraction of [.67, .88]) this.buildLaneArrows(sampleAt(reverse ? 1 - fraction : fraction), reverse);
      }
    }
    const phase = THREE.MathUtils.euclideanModulo(this.chunkIndex, 8);
    if (phase === 0) place('directions', .68);
    if (phase === 1 || phase === 5) {
      place('speed', .82);
      if (source.bothWays) place('speed', .18, -1, true);
    }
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
      else if (this.profile.width < 7) place('narrow', .19);
    }
    this.buildGuardrails();
    this.buildMedian();
    if (this.hasBay) {
      this.buildBay(1);
      if (source.bothWays) this.buildBay(-1);
    }
    this.buildRoadsideBusiness(site);
    const setting = source.setting(this.chunkIndex, this.road);
    if (setting === 'tunnel') {
      this.group.add(tunnel(this.samples, this.profile, !this.isTunnel(-1), !this.isTunnel(1)));
      for (const side of [-1, 1]) {
        this.obstacles.push({
          meters: start + this.length / 2, lateral: side * (edge + 0.6), heading: 0, length: this.length, width: 0.8
        });
      }
    }
    if (setting === 'city') {
      this.group.add(cityBlocks(this.chunkIndex, this.samples, edge, (point, sample, lateral) =>
        this.getPreparedTerrainHeight(point, sample, lateral, noise2D), site));
    }
  }

  /** Mark the lane nearest the branch and the lane continuing along the highway. */
  private buildLaneArrows(sample: RoadSample, reverse: boolean): void {
    const direction = reverse ? -1 : 1;
    const profile = this.profileAt(sample);
    for (const lane of [0, 1]) {
      const lateral = laneCenter(profile, direction, lane);
      const turn = lane === (reverse ? 1 : 0) ? direction : 0;
      const arrow = new THREE.Shape();
      arrow.moveTo(-0.14, -2.2).lineTo(0.14, -2.2).lineTo(0.14, 0.65)
        .lineTo(0.65, 0.35).lineTo(0, 2.2).lineTo(-0.65, 0.35).lineTo(-0.14, 0.65).closePath();
      const geometry = new THREE.ShapeGeometry(arrow);
      const positions = geometry.getAttribute('position');
      const point = new THREE.Vector3();
      for (let i = 0; i < positions.count; i++) {
        const forward = positions.getY(i);
        const offset = lateral + direction * (positions.getX(i) + turn * forward * 0.33);
        const ratio = Math.abs(offset) / (profile.width / 2);
        const camber = ratio < 0.5 ? 0.06 - 0.03 * ratio : 0.09 * (1 - ratio);
        point.copy(sample.point).addScaledVector(sample.tangent, direction * forward)
          .addScaledVector(sample.binormal, offset).addScaledVector(sample.normal, camber + 0.012);
        positions.setXYZ(i, point.x, point.y, point.z);
      }
      geometry.computeVertexNormals();
      const mesh = new THREE.Mesh(geometry, arrowPaint);
      mesh.receiveShadow = true;
      mesh.layers.set(ROADWAY_LAYER);
      this.group.add(mesh);
    }
  }

  private isTunnel(step: 1 | -1): boolean {
    return this.source.setting(this.chunkIndex + step, this.road) === 'tunnel';
  }

  /** Concrete divider, left open around junctions so that trucks can turn across. */
  private buildMedian(): void {
    const { chunkIndex, length, source } = this;
    if (!this.profile.median || this.stop) return;
    const open = source.branches.some(({ from, to }) => [from - 1, from, to - 1, to].includes(chunkIndex));
    if (open || !source.profileAt((chunkIndex + 0.02) * length, this.road).median
      || !source.profileAt((chunkIndex + 0.98) * length, this.road).median) return;
    this.group.add(medianBarrier(this.samples));
    this.obstacles.push({ meters: (chunkIndex + 0.5) * length, lateral: 0, heading: 0, length, width: 0.7 });
  }

  private selectRoadsideBusinessSite(
    noise2D: TerrainNoise
  ): RoadsideBusinessSite | null {
    const type = this.source.businessOn(this.chunkIndex, this.road);
    if (!type) return null;

    const businessConfig = CONFIG.roadside[type];
    const sampleIndex = Math.floor(this.samples.length * businessConfig.sampleFraction);
    const sample = this.samples[sampleIndex];

    // Prefer the inside of a bend to avoid guardrails; alternate sides on straights.
    // Depots and pumps stay on the driver's side, beside their marked bay.
    const side: RoadSide = type === 'depot' || type === 'fuel' ? 1 : Math.abs(sample.curvature) > CONFIG.roadside.curveSideThreshold
      ? (sample.curvature > 0 ? 1 : -1)
      : (this.chunkIndex % 2 === 0 ? -1 : 1);
    const profile = this.profileAt(sample);
    const roadEdge = shoulderEdge(profile);
    const lateralDistance = roadEdge + businessConfig.setback;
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
      profile,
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

  private get hasBay(): boolean {
    return this.stop?.type === 'depot' || this.stop?.type === 'fuel';
  }

  /** Paints the parking outline on a shoulder. */
  private buildBay(side: 1 | -1): void {
    const { length, inner, outer } = CONFIG.roadside.bay;
    const line = 0.18;
    const edge = this.profile.width / 2;
    const half = length / 2 / this.length;
    const positions: number[] = [];
    const indices: number[] = [];
    const strip = (from: number, to: number, near: number, far: number) => {
      const steps = 8;
      for (let i = 0; i <= steps; i++) {
        const position = THREE.MathUtils.lerp(from, to, i / steps) * (this.samples.length - 1);
        const first = Math.floor(position);
        const sample = this.interpolateRoadSample(this.samples[first], this.samples[first + 1], position - first);
        for (const lateral of [near, far]) {
          // Follow the shoulder's fall of 10 cm across its width, just above the gravel.
          const height = -0.01 - 0.1 * lateral / this.profile.shoulderWidth;
          const point = sample.point.clone()
            .addScaledVector(sample.binormal, side * (edge + lateral))
            .addScaledVector(sample.normal, height);
          positions.push(point.x, point.y, point.z);
        }
        if (i === 0) continue;
        const a = positions.length / 3 - 4;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    };
    const lineFraction = line / this.length;
    strip(0.5 - half, 0.5 + half, inner, inner + line);
    strip(0.5 - half, 0.5 + half, outer - line, outer);
    strip(0.5 - half, 0.5 - half + lineFraction, inner, outer);
    strip(0.5 + half - lineFraction, 0.5 + half, inner, outer);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const bay = new THREE.Mesh(geometry, bayMat);
    bay.receiveShadow = true;
    bay.layers.set(ROADWAY_LAYER);
    this.group.add(bay);
  }

  private buildRoadsideBusiness(site: RoadsideBusinessSite | null): void {
    if (!site) return;

    const business = RoadsideBusiness.create(site.type, this.chunkIndex, this.stop);
    business.position.copy(site.center);
    business.quaternion.copy(site.orientation);
    this.propsGroup.add(business);

    // Depots and pumps list their own solid parts.
    const { building, sampleFraction, setback } = CONFIG.roadside[site.type];
    if (!building) return;
    const sampleIndex = Math.floor(this.samples.length * sampleFraction);
    this.obstacles.push({
      meters: (this.chunkIndex + sampleIndex / (this.samples.length - 1)) * CONFIG.road.chunkLength,
      lateral: site.side * (shoulderEdge(this.profile) + setback),
      heading: 0,
      length: building[0],
      width: building[1]
    });
  }

  /**
   * Generates continuous galvanized steel W-beam guardrails with reflective tabs on outer curves.
   */
  private buildGuardrails(): void {
    if (this.source.setting(this.chunkIndex, this.road) !== 'country') return;
    const halfRoad = shoulderEdge(this.profile) - 0.15;
    if (branchAt(this.source, this.chunkIndex) && this.neighbourAt((this.chunkIndex + 0.5) * this.length)?.weight === 1) return;
    if (this.source.profileAt(this.chunkIndex * this.length, this.road).width !== this.profile.width
      || this.source.profileAt((this.chunkIndex + 1) * this.length, this.road).width !== this.profile.width) return;
    // Identify sections with notable curve or embankment
    let inGuardrail = false;
    let guardrailStart = 0;
    let guardrailSide = 1;

    for (let i = 0; i < this.samples.length; i++) {
      const s = this.samples[i];
      const side = s.curvature > 0 ? -1 : 1; // Outer side of curve
      const middle = (this.samples.length - 1) / 2;
      const besideBay = this.hasBay && (side === 1 || this.source.bothWays) && Math.abs(i - middle) * this.length / (2 * middle) < CONFIG.roadside.bay.length;
      const needsRail = Math.abs(s.curvature) > 0.0065 && !besideBay;

      if (needsRail && !inGuardrail) {
        inGuardrail = true;
        guardrailStart = Math.max(0, i - 2);
        guardrailSide = side;
      } else if (inGuardrail && (!needsRail || side !== guardrailSide)) {
        inGuardrail = false;
        if (i - guardrailStart > 8) this.generateRailRibbon(guardrailStart, i, guardrailSide, halfRoad);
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
    const metersPerSample = this.length / (this.samples.length - 1);
    this.obstacles.push({
      meters: this.chunkIndex * this.length + (startIdx + endIdx) / 2 * metersPerSample,
      lateral: side * lateralDist,
      heading: 0,
      length: (endIdx - startIdx) * metersPerSample,
      width: 0.3
    });
    const count = endIdx - startIdx + 1;
    if (count < 2) return;

    const geo = new THREE.BufferGeometry();
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const posts = new THREE.InstancedMesh(postGeo, postMat, Math.ceil(count / 3));
    const reflectors = new THREE.InstancedMesh(reflectorGeo, side < 0 ? studMatRed : studMatAmber, posts.count);
    const matrix = new THREE.Matrix4();
    const railElevation = 0.62;
    // Depth of the two ridges measured toward traffic, from the post face.
    const profile = [0.014, 0, 0.068, 0.079, 0.065, 0.012, 0.065, 0.079, 0.068, 0, 0.014];
    const stride = profile.length;
    const vertex = new THREE.Vector3();
    for (let j = 0; j < count; j++) {
      const s = this.samples[startIdx + j];
      const b = s.binormal;
      const n = s.normal;
      const base = s.point.clone().addScaledVector(b, side * lateralDist).addScaledVector(n, -0.14);
      // Turn open ends down into the verge. Runs that meet a chunk boundary continue in the next one.
      const open = Math.min(startIdx > 0 ? j : 3, endIdx < this.samples.length - 1 ? count - 1 - j : 3);
      const bury = open >= 3 ? 0 : (1 - open / 3) ** 2 * 0.75;
      base.addScaledVector(n, -bury);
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
        vertex.copy(base).addScaledVector(n, 0.32);
        posts.setMatrixAt(j / 3, matrix.setPosition(vertex));
        vertex.copy(base).addScaledVector(n, railElevation + 0.1).addScaledVector(b, -side * 0.18);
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
