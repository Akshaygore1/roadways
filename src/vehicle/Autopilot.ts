import * as THREE from 'three';
import { CONFIG } from '../config';
import { RoadManager } from '../world/RoadManager';
import type { Obstacle } from '../traffic/TrafficSim';
import { laneCenter } from '../world/RoadProfile';

export interface AutopilotInput {
  throttle: number;   // -1 to 1, negative brakes
  steering: number;   // -1 to 1
}

export class Autopilot {
  /**
   * Compute autonomous throttle + steering based on
   * the car's position, speed and road data. It drives along the road in the given direction.
   */
  public compute(
    carPosition: THREE.Vector3,
    direction: 1 | -1,
    carSpeedKmh: number,
    carYaw: number,
    roadManager: RoadManager,
    obstacle: Obstacle | null,
    road: number,
    cautionKmh: number
  ): AutopilotInput {
    // 1. Get nearest road sample + a look-ahead sample
    const roadInfo = roadManager.getSampleOn(carPosition, road);

    // 2. Look-ahead point: project 15m ahead on road tangent for smoother steering
    const lookAheadDist = 15.0;
    const lookAheadPos = carPosition.clone()
      .addScaledVector(roadInfo.tangent, lookAheadDist * direction);
    const aheadInfo = roadManager.getSampleOn(lookAheadPos, road);

    // 3. Steering: follow the lane at the look-ahead point
    //    Compute desired yaw from road tangent at look-ahead
    const desiredDir = aheadInfo.tangent.clone().multiplyScalar(direction);
    const desiredYaw = Math.atan2(desiredDir.x, desiredDir.z);

    // Yaw error (wrapped to [-PI, PI])
    let yawError = desiredYaw - carYaw;
    while (yawError > Math.PI) yawError -= 2 * Math.PI;
    while (yawError < -Math.PI) yawError += 2 * Math.PI;

    // Add lateral offset correction: steer toward the left lane
    // distanceToCenter > 0 means car is to Screen Left (+X) of centerline, so steer right (+steering) when beyond the lane centre
    const lateralCorrection = (direction * aheadInfo.distanceToCenter - laneCenter(aheadInfo.profile)) * 0.06;

    // Map yaw error + lateral correction to [-1, 1] steering
    // When desiredYaw < carYaw (road curves right), we output positive steering (+steering)
    const rawSteer = -(yawError * 2.0) + lateralCorrection;
    const steering = Math.max(-1, Math.min(1, rawSteer));

    // 4. Throttle: simple P-controller toward cruise speed
    const { cruiseSpeedKmh, stoppingGap, deceleration } = CONFIG.autopilot;
    let targetSpeed = Math.min(cruiseSpeedKmh, roadInfo.profile.speedLimitKmh, cautionKmh);
    if (obstacle) {
      // The fastest speed from which the truck can still match the vehicle ahead in the spare gap.
      const ahead = Math.max(0, obstacle.speed);
      const spare = obstacle.gap - stoppingGap - carSpeedKmh / 3.6 * 0.6;
      const following = spare > 0 ? Math.sqrt(ahead ** 2 + 2 * deceleration * spare) : ahead + spare * 0.4;
      targetSpeed = THREE.MathUtils.clamp(following * 3.6, 0, targetSpeed);
    }
    const speedError = targetSpeed - carSpeedKmh;
    // Coast through small overshoots, then brake.
    const throttle = speedError > 0 ? Math.min(1, speedError * 0.12)
      : speedError > -1.5 && targetSpeed > 0 ? 0 : Math.max(-1, speedError * 0.05 - 0.1);

    return { throttle, steering };
  }
}
