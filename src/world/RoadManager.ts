import * as THREE from 'three';
import { CONFIG } from '../config';
import type { Box } from '../vehicle/Collision';
import { branchAt, JUNCTION_CHUNKS, MAIN, neighbour, roadAt } from './RoadLayout';
import type { RoadSource } from './RoadSource';
import type { RoadProfile } from './RoadProfile';
import { SplineChunk, RoadSample } from './SplineChunk';
import { TextureGenerator } from './Textures';
import { RoadReflection } from './RoadReflection';
import { createRoadMaterial, createTerrainMaterial, surface } from './Surface';
import { TerrainUtils } from './TerrainUtils';
import { applyRoadsidePlotHeight, getDistanceFromPlotCore } from './RoadsidePlot';

/** Scenery drawn past each end of a road that has ends. */
const SPARE_CHUNKS = 3;

export interface ClosestRoadInfo {
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  binormal: THREE.Vector3;
  normal: THREE.Vector3;
  distanceToCenter: number;
  elevation: number;
  banking: number;
  chunkIndex: number;
  profile: RoadProfile;
  road: number;
  meters: number;       // distance along the road from its origin
}

export class RoadManager {
  public scene: THREE.Scene;
  public chunks: SplineChunk[] = [];
  public roadGroup: THREE.Group = new THREE.Group();
  
  // A stable light count keeps streamed businesses from changing shader variants.
  private readonly businessLights = {
    chai: new THREE.PointLight(0xffa45b, 0, 9, 2),
    dhaba: new THREE.PointLight(0xffa45b, 0, 9, 2)
  };

  private readonly wet = { value: 0 };
  private readonly frame = {
    center: new THREE.Vector3(), binormal: new THREE.Vector3(), normal: new THREE.Vector3(),
    tangent: new THREE.Vector3(), point: new THREE.Vector3()
  };
  private readonly reflection = new RoadReflection();
  /** Painted for one lane or two each way. */
  private readonly roadMaterials: THREE.MeshStandardMaterial[];
  private shoulderMaterial: THREE.MeshStandardMaterial;
  private terrainMaterial: THREE.MeshStandardMaterial;
  private pendingChunk: { key: string; build: Generator<void, SplineChunk> } | null = null;

  constructor(scene: THREE.Scene, public readonly source: RoadSource, startMeters = 0, startRoad = MAIN, heading: 1 | -1 = 1) {
    this.scene = scene;
    this.scene.add(this.roadGroup, this.businessLights.chai, this.businessLights.dhaba);

    const gravel = TextureGenerator.createGravelTextures();
    const wear = { value: TextureGenerator.createRoadWear() };
    const puddles = { value: TextureGenerator.createPuddleMask() };
    const { twoLane, divided } = CONFIG.roadProfiles;
    this.roadMaterials = (source.limits ? [twoLane, divided] : [twoLane]).map(profile => {
      const normalMap = surface('asphalt_02_nor_gl').clone();
      const roughnessMap = surface('asphalt_02_rough').clone();
      // Tile the scan every 3 m independently of the 12 m painted road.
      normalMap.repeat.set(profile.width / 3, 4);
      roughnessMap.repeat.copy(normalMap.repeat);
      return createRoadMaterial({
        map: TextureGenerator.createRoadTexture(profile),
        vertexColors: true,
        normalMap,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughnessMap,
        roughness: 1
      }, {
        wear,
        puddles,
        gravel: { value: gravel.map },
        roadWidth: { value: profile.width },
        halfMedian: { value: profile.median / 2 },
        lanes: { value: profile.lanesPerDirection * 2 },
        wet: this.wet,
        ...this.reflection.uniforms
      });
    });

    this.shoulderMaterial = new THREE.MeshStandardMaterial({
      ...gravel,
      vertexColors: true,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 1
    });

    this.terrainMaterial = createTerrainMaterial();

    // The first stretch must be complete before the first physics update.
    for (const { road, chunk } of this.wanted(Math.floor(startMeters / CONFIG.road.chunkLength), startRoad, heading)) {
      const build = this.createChunk(chunk, road);
      let result = build.next();
      while (!result.done) result = build.next();
      this.add(result.value);
    }
  }

  public setWetSurfaces(wet: boolean): void {
    this.terrainMaterial.roughness = wet ? 0.64 : 0.94;
    // Rain darkens the soil and greens the slopes.
    this.terrainMaterial.color.setRGB(...(wet ? [0.5, 0.62, 0.4] : [1, 1, 1]) as [number, number, number]);
    this.wet.value = wet ? 1 : 0;
    this.shoulderMaterial.roughness = wet ? 0.6 : 1;
    this.shoulderMaterial.color.setScalar(wet ? 0.55 : 1);
  }

  /** Solid things on a chunk and its neighbours. */
  public getObstacles(chunkIndex: number, road: number): Box[] {
    return this.chunks
      .filter(chunk => Math.abs(chunk.chunkIndex - chunkIndex) <= 1 && chunk.road === roadAt(this.source, chunk.chunkIndex * CONFIG.road.chunkLength, road))
      .flatMap(chunk => chunk.obstacles);
  }

  /** Placement on the road surface with +Z along the road. False when that stretch is not built. */
  public getRoadMatrix(meters: number, lateral: number, target: THREE.Matrix4, road = MAIN): boolean {
    const chunkIndex = Math.floor(meters / CONFIG.road.chunkLength);
    const carrier = roadAt(this.source, meters, road);
    const chunk = this.chunks.find(candidate => candidate.chunkIndex === chunkIndex && candidate.road === carrier);
    if (!chunk) return false;
    const position = (meters / CONFIG.road.chunkLength - chunkIndex) * (chunk.samples.length - 1);
    const a = chunk.samples[Math.floor(position)];
    const b = chunk.samples[Math.floor(position) + 1];
    const t = position % 1;
    const { center, binormal, normal, tangent, point } = this.frame;
    center.lerpVectors(a.point, b.point, t);
    tangent.lerpVectors(a.tangent, b.tangent, t).normalize();
    normal.lerpVectors(a.normal, b.normal, t).normalize();
    binormal.crossVectors(normal, tangent).normalize();
    point.copy(center).addScaledVector(binormal, lateral);
    point.y = TerrainUtils.getEngineeredHeight(
      point.x, point.z, center, lateral, this.source.noise2D, this.source.profileAt(meters, carrier), binormal, normal
    );
    target.makeBasis(binormal, normal, tangent).setPosition(point);
    return true;
  }

  public renderReflection(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, position: THREE.Vector3): void {
    const { point, normal } = this.getClosestRoadSample(position);
    this.reflection.render(renderer, this.scene, camera, point, normal);
  }

  private *createChunk(chunkIndex: number, road: number): Generator<void, SplineChunk> {
    const points = this.source.getChunkControlPoints(chunkIndex, road);
    const { chunkLength } = CONFIG.road;
    const lanes = Math.max(...[0.01, 0.99].map(t => this.source.profileAt((chunkIndex + t) * chunkLength, road).lanesPerDirection));
    const chunk = new SplineChunk(
      chunkIndex,
      points,
      this.source,
      road,
      this.roadMaterials[lanes - 1],
      this.shoulderMaterial
    );
    yield;
    yield* chunk.buildScenery(this.source.noise2D, this.terrainMaterial);
    // Roadside objects stay fixed. Only their visibility changes during a drive.
    chunk.group.updateMatrixWorld(true);
    chunk.group.traverse(object => {
      object.matrixAutoUpdate = false;
      object.matrixWorldAutoUpdate = false;
    });
    return chunk;
  }

  /** Every chunk needed around the truck, nearest first. */
  private wanted(center: number, road: number, heading: 1 | -1): { road: number; chunk: number }[] {
    const { activeChunksAhead, activeChunksBehind } = CONFIG.road;
    const list: { road: number; chunk: number }[] = [];
    for (let i = -activeChunksBehind; i <= activeChunksAhead; i++) {
      const chunk = center + i * heading;
      const { limits } = this.source;
      if (limits && (chunk < limits[0] - SPARE_CHUNKS || chunk > limits[1] + SPARE_CHUNKS)) continue;
      const branch = branchAt(this.source, chunk);
      // Stay on the road the truck is on. Before a fork, build the one it is routed along.
      const own = !branch ? MAIN : this.planned.has(branch.road) || road === branch.road ? branch.road : MAIN;
      const chosen = branch && branchAt(this.source, center) === branch ? roadAt(this.source, chunk * CONFIG.road.chunkLength, road) : own;
      list.push({ road: chosen, chunk });
      if (branch && Math.min(chunk - branch.from, branch.to - 1 - chunk) < JUNCTION_CHUNKS) {
        list.push({ road: chosen === MAIN ? branch.road : MAIN, chunk });
      }
    }
    return list.sort((a, b) => Math.abs(a.chunk - center) - Math.abs(b.chunk - center) || a.road - b.road);
  }

  /** Branches the route takes. Set by the navigator. */
  public planned: ReadonlySet<number> = new Set();

  private add(chunk: SplineChunk): void {
    this.chunks.push(chunk);
    this.roadGroup.add(chunk.group);
  }

  private updateChunkVisibility(chunk: SplineChunk, carPosition: THREE.Vector3): number {
    const mid = chunk.samples[Math.floor(chunk.samples.length / 2)];
    const distanceSq = mid.point.distanceToSquared(carPosition);
    chunk.vegetation.updateVisibility(distanceSq);
    return distanceSq;
  }

  private updateBusinessLight(type: 'chai' | 'dhaba', carPosition: THREE.Vector3): void {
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

  public update(carPosition: THREE.Vector3, road = MAIN, heading: 1 | -1 = 1): void {
    this.updateBusinessLight('chai', carPosition);
    this.updateBusinessLight('dhaba', carPosition);
    for (const chunk of this.chunks) this.updateChunkVisibility(chunk, carPosition);

    const { chunkIndex } = this.getClosestRoadSample(carPosition, road);
    const wanted = this.wanted(chunkIndex, road, heading);
    const key = (chunk: { road: number; chunk: number }) => `${chunk.road}:${chunk.chunk}`;
    const missing = wanted.find(item => !this.chunks.some(chunk => chunk.road === item.road && chunk.chunkIndex === item.chunk));
    if (!missing) {
      this.pendingChunk = null;
      return;
    }

    // Build one stage per frame off-scene. The old road stays until its replacement is ready.
    if (this.pendingChunk?.key !== key(missing)) {
      this.pendingChunk = { key: key(missing), build: this.createChunk(missing.chunk, missing.road) };
    }
    const result = this.pendingChunk.build.next();
    if (!result.done) return;
    this.pendingChunk = null;

    const kept = new Set(wanted.map(key));
    for (const old of this.chunks.filter(chunk => !kept.has(`${chunk.road}:${chunk.chunkIndex}`))) {
      this.roadGroup.remove(old.group);
      old.dispose();
      this.chunks.splice(this.chunks.indexOf(old), 1);
    }
    this.updateChunkVisibility(result.value, carPosition);
    this.add(result.value);
  }

  /**
   * Continuous query for the closest road point, tangent, binormal, normal, and banking.
   * Projects onto polyline segments to eliminate stair-stepping and coordinate jumps.
   */
  public getClosestRoadSample(pos: THREE.Vector3, road?: number): ClosestRoadInfo {
    if (road === undefined || this.source.branches.length === 0) return this.closestOn(pos);
    // Keep to one road through a junction until the other is clearly nearer.
    const own = this.closestOn(pos, road);
    if (Math.abs(own.distanceToCenter) < own.profile.width / 2 + 1) return own;
    const any = this.closestOn(pos);
    return this.pastPavement(own) > this.pastPavement(any) + 1.5 ? any : own;
  }

  private pastPavement({ distanceToCenter, profile }: ClosestRoadInfo): number {
    return Math.abs(distanceToCenter) - profile.width / 2;
  }

  /** Follows one road only, for steering along a planned route. */
  public getSampleOn(pos: THREE.Vector3, road: number): ClosestRoadInfo {
    return this.closestOn(pos, road);
  }

  private closestOn(pos: THREE.Vector3, road?: number): ClosestRoadInfo {
    let bestDistSq = Infinity;
    let bestChunkIndex = 0;
    let bestSampleA: RoadSample | null = null;
    let bestSampleB: RoadSample | null = null;
    let bestT = 0;
    let bestMeters = 0;
    let bestRoad = MAIN;
    let candidates = this.chunks;
    if (road !== undefined) {
      const onRoute = candidates.filter(chunk => chunk.road === roadAt(this.source, chunk.chunkIndex * CONFIG.road.chunkLength, road));
      if (onRoute.length > 0) candidates = onRoute;
    }

    // A point on the road gives an upper bound before projecting any segments.
    let limitSq = Infinity;
    for (const chunk of candidates) {
      const mid = chunk.samples[Math.floor(chunk.samples.length / 2)].point;
      const dx = mid.x - pos.x;
      const dz = mid.z - pos.z;
      limitSq = Math.min(limitSq, dx * dx + dz * dz);
    }

    for (const chunk of candidates) {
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
          bestRoad = chunk.road;
          bestSampleA = sA;
          bestSampleB = sB;
          bestT = t;
          bestMeters = (chunk.chunkIndex + (sIdx + t) / (numSamples - 1)) * CONFIG.road.chunkLength;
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
        chunkIndex: 0,
        meters: 0,
        road: MAIN,
        profile: this.source.profileAt(0, MAIN)
      };
    }

    // Continuous linear interpolation along the exact closest segment
    const point = bestSampleA.point.clone().lerp(bestSampleB.point, bestT);
    const tangent = bestSampleA.tangent.clone().lerp(bestSampleB.tangent, bestT).normalize();
    const binormal = bestSampleA.binormal.clone().lerp(bestSampleB.binormal, bestT).normalize();
    const normal = bestSampleA.normal.clone().lerp(bestSampleB.normal, bestT).normalize();
    const elevation = point.y;
    const banking = THREE.MathUtils.lerp(bestSampleA.banking, bestSampleB.banking, bestT);

    // Measure across the road in plan. Callers may not know the height of the point yet.
    const across = binormal.x ** 2 + binormal.z ** 2;
    const distToCenter = ((pos.x - point.x) * binormal.x + (pos.z - point.z) * binormal.z) / across;

    return {
      point,
      tangent,
      binormal,
      normal,
      distanceToCenter: distToCenter,
      elevation,
      banking,
      chunkIndex: bestChunkIndex,
      meters: bestMeters,
      road: bestRoad,
      profile: this.source.profileAt(bestMeters, bestRoad)
    };
  }

  /**
   * Get precise ground elevation at any (x, z) matching the visual terrain and road earthworks.
   */
  public getGroundHeight(x: number, z: number): number {
    const probe = new THREE.Vector3(x, 0, z);
    const roadInfo = this.getClosestRoadSample(probe);
    const beside = neighbour(this.source, roadInfo.meters, roadInfo.road);
    const naturalHeight = TerrainUtils.getEngineeredHeight(
      x,
      z,
      roadInfo.point,
      roadInfo.distanceToCenter,
      this.source.noise2D,
      roadInfo.profile,
      roadInfo.binormal,
      roadInfo.normal,
      beside
    );

    if (TerrainUtils.pastEdge(roadInfo.distanceToCenter, roadInfo.profile) <= 0) return naturalHeight;
    if (beside && TerrainUtils.pastEdge(roadInfo.distanceToCenter - beside.lateral, beside.profile) <= 0) return naturalHeight;

    for (const chunk of this.chunks) {
      const site = chunk.roadsideBusinessSite;
      if (!site) continue;
      if (getDistanceFromPlotCore(site, x, z) > site.gradingTransition) continue;
      return applyRoadsidePlotHeight(naturalHeight, x, z, site);
    }

    return naturalHeight;
  }
}
