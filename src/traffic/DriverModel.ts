import type { VehicleType } from '../data/vehicles';

const MAX_BRAKING = 9;

/**
 * Intelligent Driver Model. Speeds are in m/s along the driver's own direction,
 * so an oncoming obstacle has a negative speed.
 */
export function followingAcceleration(
  driver: VehicleType, speed: number, desiredSpeed: number, gap = Infinity, obstacleSpeed = 0
): number {
  const free = 1 - (speed / Math.max(0.1, desiredSpeed)) ** 4;
  let interaction = 0;
  if (gap < Infinity) {
    const closing = speed - obstacleSpeed;
    const wanted = driver.minGap + Math.max(0, speed * driver.headway
      + speed * closing / (2 * Math.sqrt(driver.acceleration * driver.braking)));
    interaction = (wanted / Math.max(0.3, gap)) ** 2;
  }
  return Math.max(-MAX_BRAKING, driver.acceleration * (free - interaction));
}
