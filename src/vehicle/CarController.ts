import * as THREE from 'three';
import { CONFIG } from '../config';
import { CarModel } from './CarModel';
import { RoadManager, type ClosestRoadInfo } from '../world/RoadManager';
import { laneCenter } from '../world/RoadProfile';
import { InputManager } from '../core/Input';
import { Autopilot } from './Autopilot';
import type { Obstacle } from '../traffic/TrafficSim';
import { Driveline } from './Driveline';
import type { Trailer } from './Trailer';

export class CarController {
  public model: CarModel;
  public position: THREE.Vector3;
  public velocity: THREE.Vector3 = new THREE.Vector3();
  public forward: THREE.Vector3 = new THREE.Vector3(0, 0, 1);
  public speedKmh: number = 0;
  public yaw: number = 0;
  public pitch: number = 0;
  public roll: number = 0;
  public distanceTraveledKm: number = 0;
  public headlightsEnabled: boolean = true;
  public effectiveThrottle: number = 0;
  public isBraking: boolean = false;
  public outOfFuel: boolean = false;
  public limping: boolean = false;
  /** Holds back an exhausted driver. */
  public topKmh = Infinity;
  public roadInfo!: ClosestRoadInfo;
  /** What autopilot must not run into. Set before each update. */
  public obstacle: Obstacle | null = null;

  public readonly driveline = new Driveline();
  public trailer: Trailer | null = null;
  /** Everything that moves, in tonnes. */
  public grossTonnes: number = CONFIG.collision.truckTonnes;
  /** The way along the road autopilot and recovery should face. */
  public heading: 1 | -1 = 1;
  public engineBrake = false;
  /** The road under the truck, and the one autopilot should follow. */
  public road = 0;
  public routeRoad = 0;
  /** A lower limit for autopilot than the road's own, for checks and special loads. */
  public cautionKmh = Infinity;

  private steerAngle: number = 0;
  private roadManager: RoadManager;
  private input: InputManager;
  public isOffRoad: boolean = false;
  private climb: number = 0;
  private verticalVelocity: number = 0;
  private pitchVelocity: number = 0;
  private rollVelocity: number = 0;
  public autopilotEnabled: boolean = false;
  private autopilot: Autopilot = new Autopilot();

  constructor(scene: THREE.Scene, roadManager: RoadManager, input: InputManager, model: CarModel, start: { road: number; meters: number; heading: 1 | -1 }) {
    this.roadManager = roadManager;
    this.input = input;
    this.model = model;
    scene.add(this.model.group);

    this.heading = start.heading;
    this.road = this.routeRoad = start.road;
    const place = new THREE.Matrix4();
    roadManager.getRoadMatrix(start.meters, 0, place, start.road);
    this.position = new THREE.Vector3().setFromMatrixPosition(place);
    this.reset();
  }

  public reset(): void {
    // Recover into the left lane of the nearest active road instead of returning to an artificial start.
    const roadInfo = this.roadManager.getClosestRoadSample(this.position, this.road);
    this.position.copy(roadInfo.point).addScaledVector(roadInfo.binormal, laneCenter(roadInfo.profile, this.heading));
    this.position.y = this.roadManager.getGroundHeight(this.position.x, this.position.z);
    this.roadInfo = this.roadManager.getClosestRoadSample(this.position, this.road);
    this.forward.copy(roadInfo.tangent).setY(0).multiplyScalar(this.heading).normalize();
    this.yaw = Math.atan2(this.forward.x, this.forward.z);

    this.velocity.set(0, 0, 0);
    this.speedKmh = 0;
    this.steerAngle = 0;
    this.pitch = 0;
    this.roll = 0;
    this.verticalVelocity = 0;
    this.pitchVelocity = 0;
    this.rollVelocity = 0;
    this.autopilotEnabled = false;
    this.distanceTraveledKm = 0;
    this.effectiveThrottle = 0;
    this.isBraking = false;
    this.isOffRoad = false;
    this.driveline.reset();
    this.updateTransform();
    this.trailer?.reset(this);
  }

  /** Faces the other way in the matching lane, stationary. */
  public turnRound(): void {
    const { distanceTraveledKm } = this;
    this.heading = -this.heading as 1 | -1;
    this.reset();
    this.distanceTraveledKm = distanceTraveledKm;
  }

  public get steeringFraction(): number {
    return this.steerAngle / CONFIG.physics.maxSteerAngle;
  }

  public get handbrakeEngaged(): boolean {
    return !this.autopilotEnabled && this.input.handbrake;
  }

  public toggleAutopilot(): boolean {
    this.autopilotEnabled = !this.autopilotEnabled;
    return this.autopilotEnabled;
  }

  public toggleHeadlights(): boolean {
    this.headlightsEnabled = !this.headlightsEnabled;
    this.model.setHeadlightsEnabled(this.headlightsEnabled);
    return this.headlightsEnabled;
  }

  public update(delta: number): void {
    // Limit delta time for physics stability
    const dt = Math.min(delta, 0.1);

    // Autopilot override: compute synthetic input when enabled
    let effectiveThrottle = this.input.throttle;
    let effectiveSteering = this.input.steering;
    const effectiveHandbrake = this.handbrakeEngaged;

    if (this.autopilotEnabled) {
      const autoInput = this.autopilot.compute(
        this.position, this.heading, this.speedKmh, this.yaw, this.roadManager, this.obstacle, this.routeRoad, this.cautionKmh
      );
      effectiveThrottle = autoInput.throttle;
      effectiveSteering = autoInput.steering;
    }

    // The brakes still work on a dry tank, but the truck cannot drive or reverse.
    if (this.outOfFuel && (effectiveThrottle > 0 || this.velocity.dot(this.forward) <= 0.5)) effectiveThrottle = 0;
    this.effectiveThrottle = effectiveThrottle;

    // 1. Steering computation
    const targetSteer = effectiveSteering * CONFIG.physics.maxSteerAngle;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * CONFIG.physics.steerSpeed);

    // 2. Engine, gears and brakes
    let forwardSpeed = this.velocity.dot(this.forward);
    const previousSpeed = forwardSpeed;
    const backwards = effectiveThrottle < -0.05 && forwardSpeed <= 0.5 && !this.autopilotEnabled;
    const footBrake = backwards ? 0 : Math.max(0, -effectiveThrottle, forwardSpeed < -0.5 ? effectiveThrottle : 0);
    const isBraking = footBrake > 0.05 || effectiveHandbrake;
    this.isBraking = isBraking;
    this.model.setBraking(isBraking);
    const automaticEngineBrake = CONFIG.assists[this.driveline.assist].autoEngineBrake || this.autopilotEnabled;
    forwardSpeed = this.driveline.step(forwardSpeed, {
      throttle: backwards ? -effectiveThrottle : forwardSpeed < -0.5 || effectiveThrottle < 0.05 ? 0 : effectiveThrottle,
      brake: footBrake,
      reverse: backwards,
      handbrake: effectiveHandbrake,
      engineBrake: this.engineBrake || automaticEngineBrake,
      slope: this.climb,
      tonnes: this.grossTonnes,
      offRoad: this.isOffRoad,
      topSpeed: Math.min(CONFIG.physics.maxSpeed / (this.limping ? 2 : 1), this.topKmh) / 3.6
    }, dt);
    if (forwardSpeed < 0 && this.trailer?.jackknifed) forwardSpeed = 0;

    // 3. Angular turning based on speed & steering angle
    const speedRatio = Math.min(1, Math.abs(forwardSpeed) / (CONFIG.physics.maxSpeed / 3.6));
    const turnSensitivity = (1.0 - speedRatio * 0.45); // high speed stability
    // With camera facing +Z along the road, turning right requires negative yaw rate (decreasing yaw)
    const turnRate = (forwardSpeed >= 0 ? -1 : 1) * (this.steerAngle * turnSensitivity * (Math.abs(forwardSpeed) * 0.14));
    this.yaw += turnRate * dt;

    // Recalculate forward vector from yaw
    this.forward.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).normalize();

    // 4. Update velocity with lateral friction/drift
    const lateralDir = new THREE.Vector3(this.forward.z, 0, -this.forward.x);
    let lateralSpeed = this.velocity.dot(lateralDir);

    const gripFactor = effectiveHandbrake ? 0.3 : (this.isOffRoad ? 0.6 : 0.92);
    lateralSpeed *= Math.pow(gripFactor, dt * 60);

    this.velocity.copy(this.forward).multiplyScalar(forwardSpeed)
      .addScaledVector(lateralDir, lateralSpeed);

    // 5. Apply movement
    const displacement = this.velocity.clone().multiplyScalar(dt);
    this.position.add(displacement);

    // Distance tracking
    const movedMeters = displacement.length();
    this.distanceTraveledKm += (movedMeters / 1000.0);
    this.speedKmh = forwardSpeed * 3.6;

    // 6. Ground & Road Contact / Smooth Heavy Suspension
    const roadInfo = this.roadManager.getClosestRoadSample(this.position, this.road);
    this.roadInfo = roadInfo;
    this.road = roadInfo.road;
    this.isOffRoad = Math.abs(roadInfo.distanceToCenter) > (roadInfo.profile.width / 2);

    const groundY = this.roadManager.getGroundHeight(this.position.x, this.position.z);
    const targetY = groundY; // Tires bottom contact patch is at local y = 0.0

    // Smooth critical-damped suspension tracking
    const heightDiff = targetY - this.position.y;
    this.verticalVelocity += (heightDiff * CONFIG.physics.suspensionStiffness - this.verticalVelocity * CONFIG.physics.suspensionDamping) * dt;
    this.position.y += this.verticalVelocity * dt;

    // Soft ground adherence: smoothly converge to ground if lagging
    if (this.position.y < targetY) {
      this.position.y = THREE.MathUtils.lerp(this.position.y, targetY, Math.min(1, dt * 25.0));
      if (this.verticalVelocity < 0) {
        this.verticalVelocity *= 0.5;
      }
    }

    const { axleZ } = this.model;
    const frontZ = axleZ[0];
    const rearZ = axleZ[axleZ.length - 1];
    const frontProbe = this.position.clone().addScaledVector(this.forward, frontZ);
    const rearProbe = this.position.clone().addScaledVector(this.forward, rearZ);
    const frontGroundY = this.roadManager.getGroundHeight(frontProbe.x, frontProbe.z);
    const rearGroundY = this.roadManager.getGroundHeight(rearProbe.x, rearProbe.z);
    const roadPitch = -Math.atan2(frontGroundY - rearGroundY, frontZ - rearZ);
    this.climb = Math.sin(-roadPitch);

    // Dynamic weight transfer pitch during acceleration & braking
    const weightTransferPitch = (effectiveThrottle > 0.05 ? -0.012 * effectiveThrottle : 0) + (isBraking && forwardSpeed !== 0 ? 0.025 : 0);
    const targetPitch = THREE.MathUtils.clamp(roadPitch + weightTransferPitch, -0.35, 0.35);
    // Underdamped springs let the loaded body rock and settle.
    const { swayStiffness, swayDamping } = CONFIG.physics;
    this.pitchVelocity += ((targetPitch - this.pitch) * swayStiffness * 1.5 - this.pitchVelocity * swayDamping * 1.4) * dt;
    this.pitch += this.pitchVelocity * dt;

    // Body roll from cornering + lateral road camber/banking slope (track width 2.4m)
    // In coordinate frame facing +Z, Screen Right is world -X and Screen Left is world +X
    const rightDir = new THREE.Vector3(-this.forward.z, 0, this.forward.x);
    const leftProbe = this.position.clone().addScaledVector(rightDir, -1.2);
    const rightProbe = this.position.clone().addScaledVector(rightDir, 1.2);
    const leftGroundY = this.roadManager.getGroundHeight(leftProbe.x, leftProbe.z);
    const rightGroundY = this.roadManager.getGroundHeight(rightProbe.x, rightProbe.z);
    const roadRoll = Math.atan2(leftGroundY - rightGroundY, 2.4);

    // Centrifugal roll: steering right (steerAngle > 0) causes truck body to lean left (targetRoll < 0)
    const targetRoll = THREE.MathUtils.clamp(-this.steerAngle * (speedRatio * 0.14) + roadRoll, -0.22, 0.22);
    this.rollVelocity += ((targetRoll - this.roll) * swayStiffness - this.rollVelocity * swayDamping) * dt;
    this.roll += this.rollVelocity * dt;

    // 7. Update 3D visual transforms
    this.updateTransform();
    this.trailer?.update(this, forwardSpeed * dt);

    // 8. Update wheels animation
    const wheelRadius = this.model.wheelRadius;
    const spinDelta = (forwardSpeed * dt) / wheelRadius;
    this.model.updateWheelVisuals(this.steerAngle, spinDelta, this.pitch - roadPitch, this.roll - roadRoll, targetY - this.position.y);
    if (dt > 0) {
      this.model.updateLooseParts(dt, (forwardSpeed - previousSpeed) / dt, forwardSpeed * turnRate, this.verticalVelocity, forwardSpeed);
    }
  }

  /** Applies a collision after the truck has moved. */
  public push(displacement: THREE.Vector3, velocityChange: THREE.Vector3): void {
    this.position.add(displacement);
    this.velocity.add(velocityChange);
    this.speedKmh = this.velocity.dot(this.forward) * 3.6;
    this.roadInfo = this.roadManager.getClosestRoadSample(this.position, this.road);
    this.updateTransform();
  }

  private updateTransform(): void {
    this.model.group.position.copy(this.position);

    // Build Euler rotation (Yaw -> Pitch -> Roll)
    const euler = new THREE.Euler(this.pitch, this.yaw, this.roll, 'YXZ');
    this.model.group.quaternion.setFromEuler(euler);
  }
}
