import { CONFIG } from '../config';
import type { RoadProfile } from './RoadProfile';

export type StopType = 'depot' | 'fuel' | 'toll' | 'weigh' | 'rto' | 'crossing';
export type DepotLook = 'yard' | 'port' | 'warehouse' | 'factory' | 'market';
export type Setting = 'country' | 'city' | 'tunnel';

export interface Stop {
  type: StopType;
  name: string;
  road: number;
  chunk: number;
  look?: DepotLook;
}

/** The through road. Branches leave it and join it again further on. */
export const MAIN = 0;

/** Covers chunks `from` up to but not including `to`, sharing its distances with the main road. */
export interface Branch {
  road: number;
  name: string;
  from: number;
  to: number;
}

/** Another road close enough to share earthworks with this one. */
export interface Neighbour {
  lateral: number;       // of its centre, measured from this road's centre
  profile: RoadProfile;
  weight: number;        // fades out where the roads part company
}

/** What the rules, traffic and scenery need to know about a road network. No Three.js here. */
export interface RoadLayout {
  readonly branches: readonly Branch[];
  /** First and last chunk, or null for a road without ends. */
  readonly limits: readonly [number, number] | null;
  /** Bays on both sides, for roads driven in both directions. */
  readonly bothWays: boolean;
  readonly routeName: string;
  profileAt(meters: number, road: number): RoadProfile;
  /** Lateral position of a road's centre, measured from the main road. */
  offset(meters: number, road: number): number;
  stopOn(chunk: number, road: number): Stop | null;
  businessOn(chunk: number, road: number): 'dhaba' | 'chai' | 'depot' | 'fuel' | null;
  setting(chunk: number, road: number): Setting;
  /** Depots worth offering loads to from here. */
  depots(meters: number): Stop[];
}

/** Chunks from each end of a branch where both roads are built side by side. */
export const JUNCTION_CHUNKS = 3;

/** Every stop sits halfway along its chunk. */
export const stopMeters = (chunk: number): number => (chunk + 0.5) * CONFIG.road.chunkLength;
export const stopId = ({ road, chunk }: Pick<Stop, 'road' | 'chunk'>): string => `${road}:${chunk}`;

export function findStop(layout: RoadLayout, id: string): Stop | null {
  const [road, chunk] = id.split(':').map(Number);
  return layout.stopOn(chunk, road);
}

export const branchAt = (layout: RoadLayout, chunk: number): Branch | undefined =>
  layout.branches.find(branch => chunk >= branch.from && chunk < branch.to);

/** The road that carries on from this one at a distance along it. */
export function roadAt(layout: RoadLayout, meters: number, road: number): number {
  const chunk = Math.floor(meters / CONFIG.road.chunkLength);
  return branchAt(layout, chunk)?.road === road ? road : MAIN;
}

export function neighbour(layout: RoadLayout, meters: number, road: number): Neighbour | null {
  const at = meters / CONFIG.road.chunkLength;
  const branch = layout.branches.find(candidate => at >= candidate.from && at <= candidate.to);
  if (!branch || (road !== MAIN && road !== branch.road)) return null;
  const inside = Math.min(at - branch.from, branch.to - at);
  if (inside >= JUNCTION_CHUNKS + 1) return null;
  const lateral = layout.offset(meters, branch.road);
  const other = road === MAIN ? branch.road : MAIN;
  return {
    lateral: road === MAIN ? lateral : -lateral,
    profile: layout.profileAt(meters, other),
    weight: Math.min(1, JUNCTION_CHUNKS + 1 - inside)
  };
}

/** First stop of a type ahead on the given roads, looking no further than `range` chunks. */
export function nextStop(
  layout: RoadLayout, type: StopType, meters: number, heading: 1 | -1, road: number, range = 60
): Stop | null {
  const start = Math.floor(meters / CONFIG.road.chunkLength);
  for (let i = 0; i <= range; i++) {
    const chunk = start + i * heading;
    if (heading * (stopMeters(chunk) - meters) <= 0) continue;
    const stop = layout.stopOn(chunk, roadAt(layout, stopMeters(chunk), road));
    if (stop?.type === type) return stop;
  }
  return null;
}
