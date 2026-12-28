export interface RoadProfile {
  width: number;               // paved width in metres
  shoulderWidth: number;
  lanesPerDirection: number;
  speedLimitKmh: number;
  median: number;              // width of the divider, 0 for a painted line
}

/** Distance from the centreline to the outer edge of the shoulder. */
export const shoulderEdge = (profile: RoadProfile): number => profile.width / 2 + profile.shoulderWidth;

/**
 * Lateral offset of a lane centre, matching the sign of distanceToCenter.
 * Traffic keeps left, which is positive when travelling forward. Lane 0 is outermost.
 */
export const laneCenter = (profile: RoadProfile, direction: 1 | -1 = 1, lane = 0): number => {
  const laneWidth = (profile.width - profile.median) / (2 * profile.lanesPerDirection);
  return direction * (profile.width / 2 - (lane + 0.5) * laneWidth);
};

/** A road that widens or narrows between two profiles. The divider starts once there is room for it. */
export function blendProfiles(a: RoadProfile, b: RoadProfile, t: number): RoadProfile {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const mix = (from: number, to: number) => from + (to - from) * t;
  const narrow = a.width < b.width ? a : b;
  return {
    width: mix(a.width, b.width),
    shoulderWidth: mix(a.shoulderWidth, b.shoulderWidth),
    lanesPerDirection: narrow.lanesPerDirection,
    speedLimitKmh: narrow.speedLimitKmh,
    median: 0
  };
}
