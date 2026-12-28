import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import { CONFIG } from '../config';
import { randomSequence } from '../core/Random';
import {
  BRANCHES, BRANCH_DISTANCE, BRANCH_RAMP, EATERIES, GHAT, HEADINGS, HEIGHTS, LAST_CHUNK, RELIEF, settingOf, STOPS
} from '../data/corridor-mumbai-pune';
import { MAIN, type Setting, type Stop } from './RoadLayout';
import { blendProfiles, type RoadProfile } from './RoadProfile';
import type { RoadSource, TerrainNoise } from './RoadSource';

const POINTS_PER_CHUNK = 5;
const PADDING = 4;             // chunks drawn past each end so the last stretch has scenery
const SEED = 4801;

/** Smooth interpolation through [chunk, value] pairs. */
function along(table: readonly [number, number][], at: number): number {
  if (at <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [x1, y1] = table[i];
    if (at > x1) continue;
    const [x0, y0] = table[i - 1];
    return THREE.MathUtils.lerp(y0, y1, THREE.MathUtils.smoothstep(at, x0, x1));
  }
  return table[table.length - 1][1];
}

/** Straight lines between pairs, averaged so that gradients change gently. */
function graded(table: readonly [number, number][], at: number): number {
  let sum = 0;
  for (let i = -4; i <= 4; i++) {
    const x = THREE.MathUtils.clamp(at + i * 0.25, table[0][0], table[table.length - 1][0]);
    const next = Math.max(1, table.findIndex(([edge]) => edge >= x));
    const [[x0, y0], [x1, y1]] = [table[next - 1], table[next]];
    sum += THREE.MathUtils.lerp(y0, y1, (x - x0) / (x1 - x0));
  }
  return sum / 9;
}

/** The hand-drawn Mumbai to Pune route, the same for every player. */
export class Corridor implements RoadSource {
  public readonly branches = BRANCHES;
  public readonly limits = [0, LAST_CHUNK] as const;
  public readonly bothWays = true;
  public readonly routeName = 'NH 48';
  public readonly noise2D: TerrainNoise;
  private readonly points: THREE.Vector3[] = [];
  private readonly stops = new Map<string, Stop>();
  private readonly eateries = new Map<string, 'dhaba' | 'chai'>();

  constructor() {
    const spacing = CONFIG.road.chunkLength / POINTS_PER_CHUNK;
    const noise = createNoise2D(randomSequence(SEED));
    const position = new THREE.Vector3(0, 0, -PADDING * CONFIG.road.chunkLength);
    for (let i = -PADDING * POINTS_PER_CHUNK; i <= (LAST_CHUNK + 1 + PADDING) * POINTS_PER_CHUNK; i++) {
      const chunk = i / POINTS_PER_CHUNK;
      const rolling = 1.6 * noise(chunk * 0.35, 9) * (chunk > GHAT.from && chunk < GHAT.to ? 0.3 : 1);
      this.points.push(position.clone().setY(graded(HEIGHTS, chunk) + rolling));
      const heading = along(HEADINGS, chunk + 0.5 / POINTS_PER_CHUNK) * Math.PI / 180;
      position.x += Math.sin(heading) * spacing;
      position.z += Math.cos(heading) * spacing;
    }

    // The route always gains ground along +Z, so distance across the country can be read from z alone.
    const chunkAt = (z: number): number => {
      let low = 0, high = this.points.length - 1;
      while (high - low > 1) {
        const middle = (low + high) >> 1;
        if (this.points[middle].z > z) high = middle;
        else low = middle;
      }
      const t = THREE.MathUtils.clamp((z - this.points[low].z) / (this.points[high].z - this.points[low].z), 0, 1);
      return (low + t) / POINTS_PER_CHUNK - PADDING;
    };
    this.noise2D = Object.assign((x: number, z: number) => noise(x, z), {
      baseHeight: (z: number) => graded(HEIGHTS, chunkAt(z)),
      relief: (z: number) => along(RELIEF, chunkAt(z))
    });

    for (const stop of STOPS) this.stops.set(`${stop.road ?? MAIN}:${stop.chunk}`, { ...stop, road: stop.road ?? MAIN });
    for (const { chunk, road, type } of EATERIES) this.eateries.set(`${road ?? MAIN}:${chunk}`, type);
  }

  public profileAt(meters: number, road: number): RoadProfile {
    const { twoLane, divided, ghat } = CONFIG.roadProfiles;
    if (road !== MAIN) return twoLane;
    const chunk = meters / CONFIG.road.chunkLength;
    // One chunk of taper at each end of the ghat.
    return chunk < (GHAT.from + GHAT.to) / 2
      ? blendProfiles(divided, ghat, chunk - (GHAT.from - 1))
      : blendProfiles(ghat, divided, chunk - GHAT.to);
  }

  public offset(meters: number, road: number): number {
    const branch = BRANCHES.find(candidate => candidate.road === road);
    if (!branch) return 0;
    const chunk = meters / CONFIG.road.chunkLength;
    const t = THREE.MathUtils.smootherstep(Math.min(chunk - branch.from, branch.to - chunk) / BRANCH_RAMP, 0, 1);
    // Starts flush with the outer edge of the main road.
    const { divided, twoLane } = CONFIG.roadProfiles;
    return THREE.MathUtils.lerp((divided.width - twoLane.width) / 2, BRANCH_DISTANCE, t);
  }

  public stopOn(chunk: number, road: number): Stop | null {
    return this.stops.get(`${road}:${chunk}`) ?? null;
  }

  public businessOn(chunk: number, road: number): 'dhaba' | 'chai' | 'depot' | 'fuel' | null {
    const stop = this.stopOn(chunk, road);
    if (stop?.type === 'depot' || stop?.type === 'fuel') return stop.type;
    return this.eateries.get(`${road}:${chunk}`) ?? null;
  }

  public setting(chunk: number): Setting {
    return settingOf(chunk);
  }

  public depots(): Stop[] {
    return [...this.stops.values()].filter(stop => stop.type === 'depot');
  }

  private pointAt(index: number, road: number): THREE.Vector3 {
    const i = THREE.MathUtils.clamp(index + PADDING * POINTS_PER_CHUNK, 1, this.points.length - 2);
    const point = this.points[i];
    if (road === MAIN) return point.clone();
    const tangent = this.points[i + 1].clone().sub(this.points[i - 1]).setY(0).normalize();
    const offset = this.offset(index / POINTS_PER_CHUNK * CONFIG.road.chunkLength, road);
    return point.clone().add(new THREE.Vector3(tangent.z, 0, -tangent.x).multiplyScalar(offset));
  }

  public getChunkControlPoints(chunkIndex: number, road: number): THREE.Vector3[] {
    const start = chunkIndex * POINTS_PER_CHUNK - 2;
    return Array.from({ length: POINTS_PER_CHUNK + 5 }, (_, i) => this.pointAt(start + i, road));
  }
}
