export type VehicleKind = 'car' | 'auto' | 'motorcycle' | 'bus' | 'truck' | 'tractor';

export interface VehicleType {
  share: number;                 // relative chance of appearing
  length: number;                // metres
  width: number;
  tonnes: number;
  speedKmh: [number, number];
  acceleration: number;          // m/s²
  braking: number;               // comfortable braking, m/s²
  headway: number;               // seconds kept behind the vehicle in front
  minGap: number;                // metres when stopped
  laneOffset: number;            // metres toward the road edge from the lane centre
  wander: number;                // metres of side to side drift
  patience: number;              // seconds stuck before looking to overtake
  hornYield: number;             // chance of giving way to the horn
  giveWaySeconds: number;        // pulls over after holding somebody up this long
  limit: number;                 // most on the road at once
}

export const VEHICLES: Record<VehicleKind, VehicleType> = {
  car: { share: 30, length: 4, width: 1.72, tonnes: 1.2, speedKmh: [58, 82], acceleration: 2.2, braking: 3, headway: 1.1, minGap: 2, laneOffset: 0, wander: 0.15, patience: 1.5, hornYield: 0.6, giveWaySeconds: Infinity, limit: 99 },
  auto: { share: 16, length: 2.7, width: 1.35, tonnes: 0.6, speedKmh: [32, 46], acceleration: 1.3, braking: 2.6, headway: 0.9, minGap: 1.4, laneOffset: 1, wander: 0.25, patience: 3, hornYield: 0.8, giveWaySeconds: 12, limit: 99 },
  motorcycle: { share: 22, length: 2.05, width: 0.8, tonnes: 0.25, speedKmh: [44, 72], acceleration: 2.6, braking: 3.4, headway: 0.8, minGap: 1.2, laneOffset: 1.2, wander: 0.3, patience: 0.8, hornYield: 0.9, giveWaySeconds: Infinity, limit: 99 },
  bus: { share: 10, length: 10.5, width: 2.5, tonnes: 14, speedKmh: [54, 72], acceleration: 1.1, braking: 2.2, headway: 1.3, minGap: 2.5, laneOffset: 0, wander: 0.12, patience: 2, hornYield: 0.3, giveWaySeconds: Infinity, limit: 99 },
  truck: { share: 18, length: 9, width: 2.45, tonnes: 24, speedKmh: [40, 58], acceleration: 0.8, braking: 2, headway: 1.6, minGap: 3, laneOffset: 0, wander: 0.12, patience: 5, hornYield: 0.45, giveWaySeconds: Infinity, limit: 99 },
  tractor: { share: 4, length: 6.6, width: 2.1, tonnes: 6, speedKmh: [18, 26], acceleration: 0.7, braking: 1.8, headway: 1.6, minGap: 2.5, laneOffset: 0.7, wander: 0.15, patience: 8, hornYield: 0.75, giveWaySeconds: 12, limit: 2 }
};
