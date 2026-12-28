import type { Branch, DepotLook, Setting, StopType } from '../world/RoadLayout';

/**
 * Mumbai to Pune, compressed about five times and drawn by hand from general knowledge of the route.
 * Every number in the first column is a chunk of 220 m. Trucks take the old ghat road, because goods
 * vehicles are barred from the new link.
 */
export const LAST_CHUNK = 86;

/** Heading in degrees, positive to the left of the overall route. */
export const HEADINGS: readonly [number, number][] = [
  [0, 0], [3, 8], [7, -10], [10, -4], [14, 6], [18, -5], [22, 3], [25, 12],
  [27, 40], [28.6, 6], [30, -44], [31.6, -8], [33, 30], [34.6, 34], [36, 28], [37.6, -14], [39, -48], [40.6, -4], [42, 38], [43.6, 10],
  [46, -12], [50, 14], [54, 0], [58, -6], [63, 6], [68, -4], [72, 8], [76, -14], [80, 6], [84, 0], [86, 0]
];

/** Height of the road in metres. The ghat gains about 190 m at roughly 6 percent. */
export const HEIGHTS: readonly [number, number][] = [
  [0, 6], [5, 9], [10, 13], [16, 19], [22, 17], [26, 26], [28, 48], [40.5, 214], [43, 226], [46, 220], [52, 212],
  [56, 214], [63, 209], [70, 212], [78, 203], [86, 200]
];

/** How rugged the land beside the road is, from 0 on the plain to 1 in the ghat. */
export const RELIEF: readonly [number, number][] = [
  [0, 0.06], [7, 0.12], [12, 0.4], [22, 0.5], [26, 1], [43, 1], [47, 0.55], [55, 0.25], [72, 0.2], [77, 0.08], [86, 0.05]
];

/** Two lanes between these chunks, a divided highway elsewhere. */
export const GHAT = { from: 27, to: 45 };
export const TUNNEL = { from: 34, to: 36 };

export const BRANCHES: readonly Branch[] = [
  { road: 1, name: 'Old Highway', from: 10, to: 22 },
  { road: 2, name: 'Chakan Road', from: 56, to: 70 }
];

/** Metres between a branch and the main road once they have parted. */
export const BRANCH_DISTANCE = 180;
export const BRANCH_RAMP = 4;

interface CorridorStop {
  chunk: number;
  road?: number;
  type: StopType;
  name: string;
  look?: DepotLook;
}

export const STOPS: readonly CorridorStop[] = [
  { chunk: 2, type: 'depot', name: 'Navi Mumbai Port', look: 'port' },
  { chunk: 7, type: 'fuel', name: 'Panvel Diesel' },
  { chunk: 16, type: 'toll', name: 'Khalapur toll' },
  { chunk: 16, road: 1, type: 'crossing', name: 'Karjat line crossing' },
  { chunk: 24, type: 'weigh', name: 'Khopoli weighbridge' },
  { chunk: 48, type: 'fuel', name: 'Lonavala Diesel' },
  { chunk: 52, type: 'depot', name: 'Talegaon Warehouse', look: 'warehouse' },
  { chunk: 62, type: 'rto', name: 'Dehu RTO check' },
  { chunk: 63, road: 2, type: 'depot', name: 'Chakan Motor Works', look: 'factory' },
  { chunk: 74, type: 'fuel', name: 'Nigdi Diesel' },
  { chunk: 83, type: 'depot', name: 'Pune Market Yard', look: 'market' }
];

export const EATERIES: readonly { chunk: number; road?: number; type: 'dhaba' | 'chai' }[] = [
  { chunk: 5, type: 'chai' }, { chunk: 13, road: 1, type: 'dhaba' }, { chunk: 19, type: 'dhaba' },
  { chunk: 27, type: 'chai' }, { chunk: 39, type: 'chai' }, { chunk: 46, type: 'dhaba' }, { chunk: 47, type: 'chai' },
  { chunk: 60, road: 2, type: 'chai' }, { chunk: 66, type: 'dhaba' }, { chunk: 72, type: 'chai' }, { chunk: 77, type: 'dhaba' }
];

export const settingOf = (chunk: number): Setting =>
  chunk >= TUNNEL.from && chunk < TUNNEL.to ? 'tunnel' : chunk < 6 || chunk >= 78 ? 'city' : 'country';
