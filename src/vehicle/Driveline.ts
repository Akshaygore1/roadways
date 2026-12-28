import { CONFIG } from '../config';

export const ASSISTS = ['easy', 'normal', 'realistic'] as const;
export type Assist = typeof ASSISTS[number];
export const GEARBOXES = ['auto', 'manual'] as const;
export type Gearbox = typeof GEARBOXES[number];

export interface DriveInput {
  throttle: number;      // 0 to 1
  brake: number;         // 0 to 1
  reverse: boolean;
  handbrake: boolean;
  engineBrake: boolean;
  slope: number;         // sine of the climb ahead, negative downhill
  tonnes: number;        // everything that moves
  offRoad: boolean;
  topSpeed: number;      // m/s
}

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

/** Engine, gearbox and air brakes. Forces are in newtons and speed in m/s, positive forward. */
export class Driveline {
  /** -1 reverse, otherwise an index into the forward ratios counted from 1. */
  public gear = 1;
  public rpm: number = CONFIG.driveline.idleRpm;
  public airBar: number = CONFIG.brakes.fullBar;
  public brakeCelsius: number = CONFIG.brakes.ambientCelsius;
  public assist: Assist = 'easy';
  public gearbox: Gearbox = 'auto';
  public enginePower = 1;       // from upgrades and the truck itself
  public brakePower = 1;
  private shifting = 0;
  private settled = 0;

  public reset(): void {
    this.gear = 1;
    this.rpm = CONFIG.driveline.idleRpm;
    this.airBar = CONFIG.brakes.fullBar;
    this.brakeCelsius = CONFIG.brakes.ambientCelsius;
    this.shifting = 0;
  }

  /** Brakes lose their bite as the drums overheat. */
  public get brakeFade(): number {
    const { fadeStart, fadeEnd, fadedShare } = CONFIG.brakes;
    const heat = clamp((this.brakeCelsius - fadeStart) / (fadeEnd - fadeStart), 0, 1);
    return 1 - heat * (1 - fadedShare);
  }

  public get springBrakesOn(): boolean {
    return this.airBar < CONFIG.brakes.lockBar;
  }

  public shift(step: 1 | -1): void {
    if (this.gearbox !== 'manual') return;
    this.select(clamp(this.gear + step, 1, CONFIG.driveline.ratios.length));
  }

  private select(gear: number): void {
    if (gear === this.gear) return;
    this.gear = gear;
    this.shifting = CONFIG.driveline.shiftSeconds;
    this.settled = 0;
  }

  private ratio(gear = this.gear): number {
    const { ratios, reverseRatio, finalDrive } = CONFIG.driveline;
    return (gear < 0 ? reverseRatio : ratios[gear - 1]) * finalDrive;
  }

  private rpmIn(gear: number, speed: number): number {
    return Math.abs(speed) / CONFIG.driveline.wheelRadius * this.ratio(gear) * 30 / Math.PI;
  }

  /** Flat across the middle and falling away at both ends. */
  private torque(rpm: number): number {
    const { peakTorque, idleRpm, peakRpm, maxRpm } = CONFIG.driveline;
    if (rpm > maxRpm) return 0;
    const [low, high] = peakRpm;
    const share = rpm < low ? 0.62 + 0.38 * (rpm - idleRpm) / (low - idleRpm)
      : rpm > high ? 1 - 0.34 * ((rpm - high) / (maxRpm - high)) ** 2 : 1;
    return peakTorque * share * this.enginePower * CONFIG.assists[this.assist].power;
  }

  private pull(gear: number, speed: number): number {
    const { idleRpm, efficiency, wheelRadius } = CONFIG.driveline;
    return this.torque(Math.max(idleRpm, this.rpmIn(gear, speed))) * this.ratio(gear) * efficiency / wheelRadius;
  }

  private chooseGear(speed: number, input: DriveInput, resistance: number, dt: number): void {
    const { ratios, upshiftRpm, downshiftRpm, brakingRpm, settleSeconds } = CONFIG.driveline;
    this.settled += dt;
    if (this.shifting > 0) return;
    const slowing = input.engineBrake && input.throttle === 0 && input.slope < -0.01;
    const rpm = this.rpmIn(this.gear, speed);
    if (Math.abs(speed) < 1) {
      // Drop to a starting gear, but never back up out of first while still crawling.
      const start = input.tonnes > 20 || input.slope > 0.02 ? 1 : 2;
      if (this.gear > start) this.select(start);
    } else if (slowing) {
      if (this.gear > 1 && this.rpmIn(this.gear - 1, speed) < brakingRpm) this.select(this.gear - 1);
      else if (rpm > CONFIG.driveline.maxRpm && this.gear < ratios.length) this.select(this.gear + 1);
    } else if (rpm > upshiftRpm && this.gear < ratios.length && this.settled > settleSeconds) {
      // Changing up is pointless if the next gear cannot hold the speed on this climb.
      if (input.throttle === 0 || this.pull(this.gear + 1, speed) * input.throttle > resistance) this.select(this.gear + 1);
    } else if (rpm < downshiftRpm && this.gear > 1) {
      this.select(this.gear - 1);
    }
  }

  /** Advances one step and returns the new speed. */
  public step(speed: number, input: DriveInput, dt: number): number {
    const { idleRpm, maxRpm, efficiency, wheelRadius, dragTorque, engineBrakeTorque } = CONFIG.driveline;
    const { gravity, rollingResistance, offRoadResistance, airDrag, brakeDeceleration } = CONFIG.physics;
    const assist = CONFIG.assists[this.assist];
    const mass = input.tonnes * 1000;
    this.shifting = Math.max(0, this.shifting - dt);

    const grade = mass * gravity * input.slope;
    const rolling = mass * gravity * (input.offRoad ? offRoadResistance : rollingResistance);
    const air = airDrag * speed * speed;
    const travel = Math.sign(speed);

    if (input.reverse && speed < 0.5) this.gear = -1;
    else if (this.gear < 0 && (input.throttle > 0 || speed > 0.5)) this.gear = 1;
    else if (this.gear > 0 && this.gearbox === 'auto') this.chooseGear(speed, input, grade + rolling + air, dt);

    const drive = this.gear < 0 ? -1 : 1;
    const wheelRpm = this.rpmIn(this.gear, speed);
    const engaged = this.shifting === 0;
    let force = -grade;
    if (engaged && input.throttle > 0 && travel * drive >= 0) {
      const limit = this.gear < 0 ? CONFIG.physics.reverseMaxSpeed / 3.6 : input.topSpeed;
      if (Math.abs(speed) < limit) force += drive * this.pull(this.gear, speed) * input.throttle;
    } else if (engaged && wheelRpm > idleRpm) {
      // Compression slows the wheels, far more in a low gear and with the exhaust flap shut.
      const flap = input.engineBrake ? engineBrakeTorque : dragTorque;
      const overrun = Math.min(1.6, wheelRpm / maxRpm);
      force -= travel * flap * overrun * this.ratio() * efficiency / wheelRadius;
    }

    // Air brakes
    const { fullBar, workingBar, pumpPerSecond, usePerSecond, ambientCelsius, drumHeat, coolingPerSecond } = CONFIG.brakes;
    const wanted = this.springBrakesOn ? 1 : Math.max(input.brake, input.handbrake ? 0.8 : 0);
    if (assist.brakeWear) this.airBar = clamp(this.airBar
      + (pumpPerSecond * (0.5 + this.rpm / maxRpm) - usePerSecond * input.brake) * dt, 0, fullBar);
    else this.airBar = fullBar;
    const pressure = this.springBrakesOn ? 1 : clamp(this.airBar / workingBar, 0, 1);
    // Laden trucks stop in a longer distance, but nowhere near in proportion to their weight.
    const laden = brakeDeceleration * (1 - 0.28 * clamp((input.tonnes - 12) / 40, 0, 1));
    const braking = mass * laden * wanted * pressure * this.brakeFade * this.brakePower;
    const heating = assist.brakeWear * braking * Math.abs(speed) / drumHeat;
    this.brakeCelsius += (heating - (this.brakeCelsius - ambientCelsius) * coolingPerSecond * (1 + Math.abs(speed) / 12)) * dt;

    let next = speed + force / mass * dt;
    const resisting = (rolling + air + braking) / mass * dt;
    next = Math.abs(next) <= resisting ? 0 : next - Math.sign(next) * resisting;
    // The parking brake holds a truck that nobody is asking to move.
    if (input.throttle === 0 && Math.abs(speed) < 0.3) next = 0;
    if (input.brake > 0 && next * speed < 0) next = 0;

    const free = idleRpm + (input.throttle > 0 && speed === 0 ? 500 * input.throttle : 0);
    const target = engaged ? clamp(this.rpmIn(this.gear, next), free, maxRpm + 200) : idleRpm * 1.6;
    this.rpm += (target - this.rpm) * Math.min(1, dt * 9);
    return next;
  }
}
