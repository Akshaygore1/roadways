import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import { CONFIG } from '../config';
import { SplineChunk, RoadSample } from './SplineChunk';
import { TextureGenerator } from './Textures';
import { createTerrainMaterial, surface } from './Surface';
import { TerrainUtils } from './TerrainUtils';
import { applyRoadsidePlotHeight, getDistanceFromPlotCore, type RoadsideBusinessType } from './RoadsidePlot';

export interface ClosestRoadInfo {
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  binormal: THREE.Vector3;
  normal: THREE.Vector3;
  distanceToCenter: number;
  elevation: number;
  banking: number;
  chunkIndex: number;
}

const POINTS_PER_CHUNK = 5;

export class RoadManager {
  public scene: THREE.Scene;
  public chunks: SplineChunk[] = [];
  public roadGroup: THREE.Group = new THREE.Group();
  
  // A stable light count keeps streamed businesses from changing shader variants.
  private readonly businessLights = {
    chai: new THREE.PointLight(0xffa45b, 0, 9, 2),
    dhaba: new THREE.PointLight(0xffa45b, 0, 9, 2)
  };

  private noise2D: (x: number, y: number) => number;
  private wetRoughness: THREE.DataTexture | null = null;
  private roadMaterial: THREE.MeshStandardMaterial;
  private shoulderMaterial: THREE.MeshStandardMaterial;
  private terrainMaterial: THREE.MeshStandardMaterial;
  private pendingChunk: { index: number; build: Generator<void, SplineChunk> } | null = null;

  // Global continuous control point sequence
  private controlPoints: Map<number, THREE.Vector3> = new Map();
  private controlDirections: Map<number, THREE.Vector3> = new Map();
  private lowestGeneratedIndex: number = 0;
  private highestGeneratedIndex: number = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.scene.add(this.roadGroup, this.businessLights.chai, this.businessLights.dhaba);
    this.noise2D = createNoise2D();

    // High-fidelity Textures & Materials with Normal Maps
    const roadTex = TextureGenerator.createRoadTexture();
    const roadNorm = surface('asphalt_02_nor_gl');
    const roadRoughness = surface('asphalt_02_rough');
    // Tile the scan every 3 m independently of the 9 x 12 m painted road.
    roadNorm.repeat.set(CONFIG.road.width / 3, 4);
    roadRoughness.repeat.copy(roadNorm.repeat);
    this.roadMaterial = new THREE.MeshStandardMaterial({
      map: roadTex,
      vertexColors: true,
      normalMap: roadNorm,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughnessMap: roadRoughness,
      roughness: 1
    });

    const shoulderTex = TextureGenerator.createShoulderTexture();
    this.shoulderMaterial = new THREE.MeshStandardMaterial({
      map: shoulderTex,
      vertexColors: true,
      roughnessMap: surface('brown_mud_03_rough'),
      normalMap: surface('brown_mud_03_nor_gl'),
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.95,
      metalness: 0.0
    });

    this.terrainMaterial = createTerrainMaterial();

    this.initControlPoints();
    this.initStartingChunks();
  }

  public setWetSurfaces(wet: boolean): void {
    this.terrainMaterial.roughness = wet ? 0.64 : 0.94;
    this.terrainMaterial.color.setScalar(wet ? 0.76 : 1);
    this.roadMaterial.roughnessMap = wet
      ? (this.wetRoughness ??= TextureGenerator.createWetRoadRoughness())
      : surface('asphalt_02_rough');
    this.roadMaterial.roughness = wet ? 0.52 : 1;
    this.roadMaterial.color.setScalar(wet ? 0.68 : 1);
    this.shoulderMaterial.roughness = wet ? 0.65 : 0.95;
    this.shoulderMaterial.color.setScalar(wet ? 0.72 : 1);
  }

  private initControlPoints(): void {
    const startY = TerrainUtils.fbmNoise2D(0, 0, this.noise2D);
    const p0 = new THREE.Vector3(0, startY, 0);
    const d0 = new THREE.Vector3(0, 0, 1);

    this.controlPoints.set(0, p0);
    this.controlDirections.set(0, d0.clone());
    this.lowestGeneratedIndex = 0;
    this.highestGeneratedIndex = 0;
  }

  public ensureControlPoints(targetIndex: number): void {
    const segLength = CONFIG.road.chunkLength / POINTS_PER_CHUNK;

    while (this.highestGeneratedIndex < targetIndex) {
      const i = this.highestGeneratedIndex + 1;
      const prevPos = this.controlPoints.get(i - 1)!;
      const prevDir = this.controlDirections.get(i - 1)!;
      const currentDir = prevDir.clone();

      const rot = new THREE.Matrix4().makeRotationY(this.getTurnAngle(i));
      currentDir.applyMatrix4(rot).normalize();

      const nextPos = prevPos.clone().add(currentDir.clone().multiplyScalar(segLength));

      const naturalTerrainY = TerrainUtils.fbmHighwayGrade2D(nextPos.x, nextPos.z, this.noise2D);
      nextPos.y = this.getSmoothedElevation(naturalTerrainY, prevPos.y, segLength);

      this.controlPoints.set(i, nextPos);
      this.controlDirections.set(i, currentDir);
      this.highestGeneratedIndex = i;
    }

    while (this.lowestGeneratedIndex > targetIndex) {
      const i = this.lowestGeneratedIndex - 1;
      const nextPos = this.controlPoints.get(i + 1)!;
      const nextDir = this.controlDirections.get(i + 1)!;
      const previousDir = nextDir.clone();

      const rot = new THREE.Matrix4().makeRotationY(-this.getTurnAngle(i + 1));
      previousDir.applyMatrix4(rot).normalize();

      const previousPos = nextPos.clone().addScaledVector(nextDir, -segLength);
      const naturalTerrainY = TerrainUtils.fbmHighwayGrade2D(
        previousPos.x,
        previousPos.z,
        this.noise2D
      );
      previousPos.y = this.getSmoothedElevation(naturalTerrainY, nextPos.y, segLength);

      this.controlPoints.set(i, previousPos);
      this.controlDirections.set(i, previousDir);
      this.lowestGeneratedIndex = i;
    }
  }

  private getTurnAngle(index: number): number {
    const curveNoise = this.noise2D(
      index * CONFIG.road.curveNoiseFrequency,
      CONFIG.road.curveNoiseOffset
    );
    return curveNoise * CONFIG.road.maxCurveAngle * CONFIG.road.curveStrength;
  }

  private getSmoothedElevation(
    naturalTerrainY: number,
    adjacentElevation: number,
    segmentLength: number
  ): number {
    const maxDeltaY = segmentLength * CONFIG.road.maxGrade;
    const rawDeltaY = naturalTerrainY - adjacentElevation;
    const smoothedDeltaY = rawDeltaY * CONFIG.road.elevationSmoothing;
    return adjacentElevation + THREE.MathUtils.clamp(smoothedDeltaY, -maxDeltaY, maxDeltaY);
  }

  public getChunkControlPoints(chunkIndex: number): THREE.Vector3[] {
    const startIdx = chunkIndex * POINTS_PER_CHUNK - 2;
    const endIdx = (chunkIndex + 1) * POINTS_PER_CHUNK + 2;
    this.ensureControlPoints(startIdx);
    this.ensureControlPoints(endIdx);

    const points: THREE.Vector3[] = [];
    for (let idx = startIdx; idx <= endIdx; idx++) {
      points.push(this.controlPoints.get(idx)!);
    }
    return points;
  }

  private *createChunk(chunkIndex: number): Generator<void, SplineChunk> {
    const points = this.getChunkControlPoints(chunkIndex);
    const chunk = new SplineChunk(
      chunkIndex,
      points,
      this.noise2D,
      this.roadMaterial,
      this.shoulderMaterial
    );
    yield;
    yield* chunk.buildScenery(this.noise2D, this.terrainMaterial);
    // Roadside objects stay fixed. Only their visibility changes during a drive.
    chunk.group.updateMatrixWorld(true);
    chunk.group.traverse(object => {
      object.matrixAutoUpdate = false;
      object.matrixWorldAutoUpdate = false;
    });
    return chunk;
  }

  private initStartingChunks(): void {
    for (let i = -CONFIG.road.activeChunksBehind; i <= CONFIG.road.activeChunksAhead; i++) {
      // The initial road must be complete before the first physics update.
      const build = this.createChunk(i);
      let result = build.next();
      while (!result.done) result = build.next();
      this.chunks.push(result.value);
      this.roadGroup.add(result.value.group);
    }
  }

  private updateChunkVisibility(chunk: SplineChunk, carPosition: THREE.Vector3): number {
    const mid = chunk.samples[Math.floor(chunk.samples.length / 2)];
    const distanceSq = mid.point.distanceToSquared(carPosition);
    chunk.vegetation.updateVisibility(distanceSq);
    return distanceSq;
  }

  private updateBusinessLight(type: RoadsideBusinessType, carPosition: THREE.Vector3): void {
    const light = this.businessLights[type];
    let nearest = Infinity;
    for (const chunk of this.chunks) {
      const site = chunk.roadsideBusinessSite;
      if (site?.type !== type) continue;
      const distanceSq = site.center.distanceToSquared(carPosition);
      if (distanceSq >= nearest) continue;
      nearest = distanceSq;
      light.position.copy(site.center).addScaledVector(site.roadDirection, 1.7);
      light.position.y += 2.5;
    }
    // Keep the light in the scene even when no matching plot is loaded.
    light.intensity = nearest === Infinity ? 0 : (type === 'chai' ? 35 : 65);
  }

  public update(carPosition: THREE.Vector3): void {
    this.updateBusinessLight('chai', carPosition);
    this.updateBusinessLight('dhaba', carPosition);

    // Find current closest chunk
    let closestChunkIdx = 0;
    let minSqDist = Infinity;

    for (const chunk of this.chunks) {
      const d = this.updateChunkVisibility(chunk, carPosition);
      if (d < minSqDist) {
        minSqDist = d;
        closestChunkIdx = chunk.chunkIndex;
      }
    }

    const first = this.chunks[0].chunkIndex;
    const last = this.chunks[this.chunks.length - 1].chunkIndex;
    const forward = last < closestChunkIdx + CONFIG.road.activeChunksAhead;
    if (!forward && first <= closestChunkIdx - CONFIG.road.activeChunksBehind) {
      this.pendingChunk = null;
      return;
    }

    // Build one stage per frame off-scene. Keep the active road continuous
    // until the replacement is ready, even if the driver reverses midway.
    const index = forward ? last + 1 : first - 1;
    if (this.pendingChunk?.index !== index) {
      this.pendingChunk = { index, build: this.createChunk(index) };
    }
    const result = this.pendingChunk.build.next();
    if (!result.done) return;
    this.pendingChunk = null;

    const oldChunk = forward ? this.chunks.shift()! : this.chunks.pop()!;
    this.roadGroup.remove(oldChunk.group);
    oldChunk.dispose();

    const chunk = result.value;
    this.updateChunkVisibility(chunk, carPosition);
    if (forward) this.chunks.push(chunk);
    else this.chunks.unshift(chunk);
    this.roadGroup.add(chunk.group);
  }

  /**
   * Continuous query for the closest road point, tangent, binormal, normal, and banking.
   * Projects onto polyline segments to eliminate stair-stepping and coordinate jumps.
   */
  public getClosestRoadSample(pos: THREE.Vector3): ClosestRoadInfo {
    let bestDistSq = Infinity;
    let bestChunkIndex = 0;
    let bestSampleA: RoadSample | null = null;
    let bestSampleB: RoadSample | null = null;
    let bestT = 0;

    // A point on the road gives an upper bound before projecting any segments.
    let limitSq = Infinity;
    for (const chunk of this.chunks) {
      const mid = chunk.samples[Math.floor(chunk.samples.length / 2)].point;
      const dx = mid.x - pos.x;
      const dz = mid.z - pos.z;
      limitSq = Math.min(limitSq, dx * dx + dz * dz);
    }

    for (const chunk of this.chunks) {
      // The query is horizontal, so elevation must not affect pruning.
      const { min, max } = chunk.roadBounds;
      const dx = Math.max(min.x - pos.x, 0, pos.x - max.x);
      const dz = Math.max(min.z - pos.z, 0, pos.z - max.z);
      if (dx * dx + dz * dz > Math.min(bestDistSq, limitSq)) continue;

      const samples = chunk.samples;
      const numSamples = samples.length;
      if (numSamples < 2) continue;

      for (let sIdx = 0; sIdx < numSamples - 1; sIdx++) {
        const sA = samples[sIdx];
        const sB = samples[sIdx + 1];

        const segX = sB.point.x - sA.point.x;
        const segZ = sB.point.z - sA.point.z;
        const segLenSq = segX * segX + segZ * segZ;

        if (segLenSq < 0.000001) continue;

        // Project pos onto horizontal 2D segment
        const dX = pos.x - sA.point.x;
        const dZ = pos.z - sA.point.z;
        const t = Math.max(0, Math.min(1, (dX * segX + dZ * segZ) / segLenSq));

        // Closest point on this segment
        const projX = sA.point.x + t * segX;
        const projZ = sA.point.z + t * segZ;

        const distSq = (pos.x - projX) * (pos.x - projX) + (pos.z - projZ) * (pos.z - projZ);

        if (distSq < bestDistSq) {
          bestDistSq = distSq;
          bestChunkIndex = chunk.chunkIndex;
          bestSampleA = sA;
          bestSampleB = sB;
          bestT = t;
        }
      }
    }

    if (!bestSampleA || !bestSampleB) {
      return {
        point: new THREE.Vector3(0, 0, 0),
        tangent: new THREE.Vector3(0, 0, 1),
        binormal: new THREE.Vector3(1, 0, 0),
        normal: new THREE.Vector3(0, 1, 0),
        distanceToCenter: 0,
        elevation: 0,
        banking: 0,
        chunkIndex: 0
      };
    }

    // Continuous linear interpolation along the exact closest segment
    const point = bestSampleA.point.clone().lerp(bestSampleB.point, bestT);
    const tangent = bestSampleA.tangent.clone().lerp(bestSampleB.tangent, bestT).normalize();
    const binormal = bestSampleA.binormal.clone().lerp(bestSampleB.binormal, bestT).normalize();
    const normal = bestSampleA.normal.clone().lerp(bestSampleB.normal, bestT).normalize();
    const elevation = point.y;
    const banking = THREE.MathUtils.lerp(bestSampleA.banking, bestSampleB.banking, bestT);

    // Project vector from road center to pos onto continuous binormal
    const toPos = pos.clone().sub(point);
    const distToCenter = toPos.dot(binormal);

    return {
      point,
      tangent,
      binormal,
      normal,
      distanceToCenter: distToCenter,
      elevation,
      banking,
      chunkIndex: bestChunkIndex
    };
  }

  /**
   * Get precise ground elevation at any (x, z) matching the visual terrain and road earthworks.
   */
  public getGroundHeight(x: number, z: number): number {
    const probe = new THREE.Vector3(x, 0, z);
    const roadInfo = this.getClosestRoadSample(probe);
    const naturalHeight = TerrainUtils.getEngineeredHeight(
      x,
      z,
      roadInfo.point,
      roadInfo.distanceToCenter,
      this.noise2D,
      roadInfo.binormal,
      roadInfo.normal
    );

    const roadEdge = CONFIG.road.width * 0.5 + CONFIG.road.shoulderWidth;
    if (Math.abs(roadInfo.distanceToCenter) <= roadEdge) return naturalHeight;

    for (const chunk of this.chunks) {
      const site = chunk.roadsideBusinessSite;
      if (!site) continue;
      if (getDistanceFromPlotCore(site, x, z) > site.gradingTransition) continue;
      return applyRoadsidePlotHeight(naturalHeight, x, z, site);
    }

    return naturalHeight;
  }
}
