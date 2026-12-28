import * as THREE from 'three';
import { createNoise2D, type NoiseFunction2D } from 'simplex-noise';
import { CONFIG } from '../config';
import { randomSequence } from '../core/Random';
import { stopMeters, type Stop } from './RoadLayout';
import type { RoadProfile } from './RoadProfile';
import type { RoadSource } from './RoadSource';
import { endlessBusiness, endlessStop } from './RoadStops';
import { TerrainUtils } from './TerrainUtils';

const POINTS_PER_CHUNK = 5;

/** An unbroken highway that extends in both directions. The same seed gives the same road. */
export class EndlessRoad implements RoadSource {
  public readonly branches = [];
  public readonly limits = null;
  public readonly bothWays = false;
  public readonly routeName = 'NH 44';
  public readonly noise2D: NoiseFunction2D;

  private controlPoints: Map<number, THREE.Vector3> = new Map();
  private controlDirections: Map<number, THREE.Vector3> = new Map();
  private lowestGeneratedIndex: number = 0;
  private highestGeneratedIndex: number = 0;

  constructor(seed: number) {
    this.noise2D = createNoise2D(randomSequence(seed));
    const startY = TerrainUtils.fbmNoise2D(0, 0, this.noise2D);
    const p0 = new THREE.Vector3(0, startY, 0);
    const d0 = new THREE.Vector3(0, 0, 1);

    this.controlPoints.set(0, p0);
    this.controlDirections.set(0, d0.clone());
  }

  public profileAt(): RoadProfile {
    return CONFIG.roadProfiles.twoLane;
  }

  public offset(): number {
    return 0;
  }

  public stopOn(chunk: number): Stop | null {
    return endlessStop(chunk);
  }

  public businessOn(chunk: number): ReturnType<typeof endlessBusiness> {
    return endlessBusiness(chunk);
  }

  public setting(): 'country' {
    return 'country';
  }

  public depots(meters: number): Stop[] {
    const { chunkInterval } = CONFIG.roadside.depot;
    const found: Stop[] = [];
    for (let chunk = Math.floor(meters / CONFIG.road.chunkLength); found.length < 7; chunk++) {
      const stop = endlessStop(chunk);
      if (stop?.type !== 'depot' || stopMeters(chunk) <= meters) continue;
      found.push(stop);
      chunk += chunkInterval - 1;
    }
    return found;
  }

  private ensureControlPoints(targetIndex: number): void {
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
}
