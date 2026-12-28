import { CONFIG } from '../config';
import { VEHICLES, type VehicleKind, type VehicleType } from '../data/vehicles';
import { branchAt, MAIN, roadAt, type RoadLayout } from '../world/RoadLayout';
import { laneCenter, shoulderEdge } from '../world/RoadProfile';
import { followingAcceleration } from './DriverModel';

type Direction = 1 | -1;

/** Anything on the road, in metres along it and metres left of the centreline. */
export interface RoadUser {
  road: number;
  meters: number;
  lateral: number;
  velocity: number;        // m/s along the road, positive in the forward direction
  length: number;
  width: number;
}

export interface TrafficVehicle extends RoadUser {
  id: number;
  kind: VehicleKind;
  type: VehicleType;
  direction: Direction;
  desiredSpeed: number;
  speed: number;           // m/s along its own direction
  lateralSpeed: number;
  braking: boolean;
  phase: number;
  waiting: number;         // seconds held up behind something slower
  stopped: number;         // seconds at a standstill
  blocking: number;        // seconds spent holding somebody up
  overtaking: RoadUser | null;
  junction: number | null; // branch already decided on
  dodging: number;         // seconds left on the shoulder avoiding a head-on or a blockage
  yielding: number;        // seconds left giving way to the horn
  heardHorn: number;       // seconds until the horn can be heard again
  stunned: number;         // seconds stopped after a crash
}

export interface Obstacle {
  gap: number;             // bumper to bumper
  speed: number;           // along the observer's direction, negative when oncoming
  user: RoadUser;
}

const SIDE_CLEARANCE = 0.3;
const CRAWLING_CLEARANCE = 0.08;
const MAX_STEP = 1 / 30;
const EXPECTED_ONCOMING_SPEED = 20;

export class TrafficSim {
  public readonly vehicles: TrafficVehicle[] = [];
  private nextId = 0;
  private time = 0;
  private populated = false;
  private closed: ReadonlySet<number> = new Set();
  private waited = 0;
  /** Where traffic stops to let the player through a junction. */
  private courtesy: { done: number; heading: Direction; lines: { meters: number; direction: Direction }[] } | null = null;

  constructor(
    private readonly count: number,
    private readonly layout: RoadLayout,
    private readonly random: () => number = Math.random
  ) {}

  /** Position of a road user measured from the centre of another road at the same distance. */
  public lateralOn(road: number, user: RoadUser): number {
    if (user.road === road) return user.lateral;
    return user.lateral + this.layout.offset(user.meters, user.road) - this.layout.offset(user.meters, roadAt(this.layout, user.meters, road));
  }

  /**
   * `facing` is the way the player looks along the road. `others` move with the player or stand still, such as
   * a trailer or a closed gate. Closed roads are left out when traffic picks a branch.
   */
  public update(player: RoadUser, facing: Direction, delta: number, others: readonly RoadUser[] = [], closed: ReadonlySet<number> = new Set()): void {
    this.closed = closed;
    others = [...others, ...this.holdBack(player, delta)];
    this.recycle(player, facing);
    const steps = Math.max(1, Math.ceil(delta / MAX_STEP));
    for (let i = 0; i < steps; i++) {
      this.time += delta / steps;
      const users: RoadUser[] = [player, ...others, ...this.vehicles];
      for (const vehicle of this.vehicles) this.drive(vehicle, users, delta / steps);
    }
  }

  /** Nearest user ahead whose path crosses a strip of road. */
  public obstacleAhead(self: RoadUser, direction: Direction, lateral: number, users: readonly RoadUser[]): Obstacle | null {
    let nearest: Obstacle | null = null;
    // Crawling drivers squeeze through tighter gaps, which lets a queue untangle.
    const clearance = Math.abs(self.velocity) < 1.5 ? CRAWLING_CLEARANCE : SIDE_CLEARANCE;
    for (const user of users) {
      if (user === self) continue;
      const ahead = direction * (user.meters - self.meters);
      if (ahead <= 0 || Math.abs(this.lateralOn(self.road, user) - lateral) > (user.width + self.width) / 2 + clearance) continue;
      const gap = ahead - (user.length + self.length) / 2;
      if (!nearest || gap < nearest.gap) nearest = { gap, speed: direction * user.velocity, user };
    }
    return nearest;
  }

  /** Vehicles just ahead of the player may give way, depending on the driver. */
  public horn(player: RoadUser, facing: Direction): void {
    const { hornRange } = CONFIG.traffic;
    for (const vehicle of this.vehicles) {
      const ahead = facing * (vehicle.meters - player.meters);
      if (ahead < 0 || ahead > hornRange || vehicle.heardHorn > 0) continue;
      if (vehicle.direction !== facing || vehicle.overtaking) continue;
      vehicle.heardHorn = 4;
      if (this.random() < vehicle.type.hornYield) this.giveWay(vehicle);
    }
  }

  /** Follows a branch or the main road at each junction, keeping the vehicle where it is on the ground. */
  private chooseRoad(vehicle: TrafficVehicle, users: readonly RoadUser[]): void {
    const { chunkLength } = CONFIG.road;
    const branch = branchAt(this.layout, Math.floor(vehicle.meters / chunkLength));
    if (!branch) {
      if (vehicle.road !== MAIN) this.moveTo(vehicle, MAIN);
      vehicle.junction = null;
      return;
    }
    if (vehicle.junction === branch.road) return;
    vehicle.junction = branch.road;
    if (vehicle.road !== MAIN) return;
    const { road } = branch;
    const wants = this.closed.has(-road) || (!this.closed.has(road) && this.random() < CONFIG.traffic.branchShare);
    if (!wants) return;
    // Leaving on the far side means crossing the oncoming lanes, so go only when they are empty.
    const crossing = vehicle.direction < 0 && users.some(user => user !== vehicle && user.velocity > 0
      && user.meters < vehicle.meters && user.meters > vehicle.meters - CONFIG.traffic.crossingMeters);
    if (!crossing || this.closed.has(-road)) this.moveTo(vehicle, road);
  }

  private moveTo(vehicle: TrafficVehicle, road: number): void {
    vehicle.lateral = this.lateralOn(road, vehicle);
    vehicle.road = road;
    vehicle.overtaking = null;
  }

  /** Distance to the line where a branch must wait for traffic on the main road, or null when it may go. */
  public giveWayGap(self: RoadUser, direction: Direction, users: readonly RoadUser[]): number | null {
    if (self.road === MAIN) return null;
    const branch = this.layout.branches.find(candidate => candidate.road === self.road);
    if (!branch) return null;
    const { chunkLength } = CONFIG.road;
    const end = (direction > 0 ? branch.to : branch.from) * chunkLength;
    const line = end - direction * CONFIG.traffic.giveWayMeters;
    const gap = direction * (line - self.meters) - self.length / 2;
    if (gap < -2 || gap > 90) return null;
    const busy = users.some(user => {
      if (user === self || user.road !== MAIN || this.isHeld(self, user)) return false;
      const speed = Math.abs(user.velocity);
      const way = Math.sign(user.velocity || direction);
      // Coming the other way only matters when the branch joins across those lanes.
      if (way !== direction && direction > 0) return false;
      const toMeeting = way * (end - user.meters);
      const cleared = way === direction ? -25 : -CONFIG.traffic.giveWayMeters - 15;
      return toMeeting > cleared && toMeeting < (way === direction ? CONFIG.traffic.giveWayMeters : 20) + speed * CONFIG.traffic.giveWaySeconds;
    });
    return busy ? Math.max(0, gap) : null;
  }

  /** The player asks to go whenever autopilot or the driver is standing at a junction line. */
  public askToGo(player: RoadUser, heading: Direction, waiting: boolean, seconds: number): void {
    this.waited = waiting ? this.waited + seconds : 0;
    if (this.courtesy || this.waited < CONFIG.traffic.courtesySeconds) return;
    const { chunkLength } = CONFIG.road;
    const { giveWayMeters } = CONFIG.traffic;
    const onBranch = player.road !== MAIN;
    const ends = this.layout.branches.flatMap(({ from, to }) => [from * chunkLength, to * chunkLength]);
    const junction = ends.sort((a, b) => Math.abs(a - player.meters) - Math.abs(b - player.meters))[0];
    // Joining forwards only meets traffic going the same way. Every other move crosses the lanes on the left.
    const lines: { meters: number; direction: Direction }[] = !onBranch
      ? [{ meters: junction - giveWayMeters - 15, direction: 1 }]
      : heading > 0 ? [{ meters: junction - giveWayMeters - 15, direction: 1 }]
        : [{ meters: junction - 15, direction: 1 }, { meters: junction + giveWayMeters + 15, direction: -1 }];
    this.courtesy = { heading, lines, done: onBranch ? junction + heading * 15 : junction - giveWayMeters };
  }

  private isHeld(self: RoadUser, user: RoadUser): boolean {
    const way = Math.sign(user.velocity);
    // Only the player is let through. Everyone else in traffic has a kind.
    return !!this.courtesy && !('kind' in self) && this.courtesy.lines.some(({ meters, direction }) =>
      (way === 0 || way === direction) && direction * (meters - user.meters) > 0);
  }

  private holdBack(player: RoadUser, delta: number): RoadUser[] {
    if (!this.courtesy) return [];
    const { heading, done, lines } = this.courtesy;
    this.waited += delta;
    // Give up holding traffic if the player goes elsewhere.
    if (heading * (player.meters - done) > 0 || Math.abs(player.meters - done) > 420 || this.waited > 90) {
      this.courtesy = null;
      this.waited = 0;
      return [];
    }
    return lines.map(({ meters, direction }) => {
      const { width } = this.layout.profileAt(meters, MAIN);
      return { road: MAIN, meters, lateral: direction * (width / 4 + 2), velocity: 0, length: 0.5, width: width / 2 + 4 };
    });
  }

  /** Distance to a fork on the far side of the road while oncoming traffic is too close to turn across it. */
  public crossingGap(self: RoadUser, direction: Direction, planned: ReadonlySet<number>, users: readonly RoadUser[]): number | null {
    if (direction > 0 || self.road !== MAIN) return null;
    const { chunkLength } = CONFIG.road;
    const branch = this.layout.branches.find(({ road, to }) => planned.has(road)
      && self.meters > to * chunkLength - 5 && self.meters - to * chunkLength < 110);
    if (!branch) return null;
    const fork = branch.to * chunkLength;
    const busy = users.some(user => user !== self && user.velocity > 0 && !this.isHeld(self, user)
      && user.meters < self.meters && user.meters > fork - 70 - user.velocity * CONFIG.traffic.crossingSeconds);
    return busy ? Math.max(0, self.meters - fork - self.length / 2 - 4) : null;
  }

  private giveWay(vehicle: TrafficVehicle): void {
    vehicle.yielding = CONFIG.traffic.yieldSeconds;
  }

  /** Moves a vehicle that was hit and leaves it stopped for a while. */
  public hit(vehicle: TrafficVehicle, meters: number, lateral: number, velocityChange: number): void {
    vehicle.meters += meters;
    const limit = shoulderEdge(this.layout.profileAt(vehicle.meters, vehicle.road)) - vehicle.width / 2;
    vehicle.lateral = Math.max(-limit, Math.min(limit, vehicle.lateral + lateral));
    vehicle.speed = Math.max(0, vehicle.speed + vehicle.direction * velocityChange);
    vehicle.velocity = vehicle.direction * vehicle.speed;
    vehicle.overtaking = null;
    if (Math.abs(velocityChange) > 1) vehicle.stunned = CONFIG.traffic.stunnedSeconds;
  }

  private drive(vehicle: TrafficVehicle, users: readonly RoadUser[], dt: number): void {
    const { type, direction } = vehicle;
    for (const timer of ['dodging', 'yielding', 'heardHorn', 'stunned'] as const) {
      vehicle[timer] = Math.max(0, vehicle[timer] - dt);
    }

    this.chooseRoad(vehicle, users);
    const profile = this.layout.profileAt(vehicle.meters, vehicle.road);
    const home = direction * (laneCenter(profile) + type.laneOffset);
    // Pass in the inner lane where there is one, otherwise on the oncoming side.
    const passingLane = profile.lanesPerDirection > 1 ? laneCenter(profile, direction, 1) : -laneCenter(profile, direction);
    const verge = direction * (profile.width / 2 + 0.85);
    let desired = vehicle.desiredSpeed;
    let brake = Infinity;

    if (vehicle.overtaking) {
      desired *= CONFIG.traffic.overtakingBoost;
      const passed = direction * (vehicle.meters - vehicle.overtaking.meters) > 0;
      const oncoming = this.obstacleAhead(vehicle, direction, passingLane, users);
      const threat = !!oncoming && oncoming.speed < 0
        && oncoming.gap < (vehicle.speed - oncoming.speed) * CONFIG.traffic.abortSeconds;
      if ((passed || threat || vehicle.stunned > 0) && this.isBesideClear(vehicle, home, users)) vehicle.overtaking = null;
      else if (threat && !passed) brake = -type.braking * 1.6;
    }

    if (type.giveWaySeconds < Infinity && vehicle.yielding === 0) {
      const followed = users.some(user => {
        const behind = direction * (vehicle.meters - user.meters) - (vehicle.length + user.length) / 2;
        return user !== vehicle && behind > 0 && behind < 22 && direction * user.velocity >= 0
          && Math.abs(this.lateralOn(vehicle.road, user) - vehicle.lateral) < (user.width + vehicle.width) / 2 + SIDE_CLEARANCE;
      });
      vehicle.blocking = followed ? vehicle.blocking + dt : 0;
      if (vehicle.blocking > type.giveWaySeconds) this.giveWay(vehicle);
    }

    let target = vehicle.overtaking ? passingLane : home;
    if (vehicle.yielding > 0 && !vehicle.overtaking) {
      target = verge;
      desired *= 0.6;
    }

    // A driver watches both the strip it occupies and the one it is moving into.
    const give = this.giveWayGap(vehicle, direction, users);
    let obstacle = this.obstacleAhead(vehicle, direction, vehicle.lateral, users);
    const headOn = !!obstacle && obstacle.speed < -0.5 && !vehicle.overtaking
      && obstacle.gap < Math.max(35, (vehicle.speed - obstacle.speed) * 4);
    if (headOn) vehicle.dodging = 2;
    // With no gap to overtake, squeeze past a blockage along the shoulder.
    else if (vehicle.stopped > 15 && !(obstacle && obstacle.user.width > 5) && give === null) {
      vehicle.overtaking = null;
      vehicle.dodging = 14;
      vehicle.stopped = 0;
    }
    if (vehicle.dodging > 0 && !vehicle.overtaking) target = verge;
    const beside = this.obstacleAhead(vehicle, direction, target, users);
    if (beside && (!obstacle || beside.gap < obstacle.gap)) obstacle = beside;
    if (give !== null && (!obstacle || give < obstacle.gap)) obstacle = { gap: give, speed: 0, user: vehicle };

    let acceleration = Math.min(brake, followingAcceleration(
      type, vehicle.speed, desired, obstacle?.gap, obstacle?.speed));
    if (vehicle.stunned > 0) acceleration = -4;

    if (!vehicle.overtaking && vehicle.dodging === 0 && vehicle.yielding === 0 && vehicle.stunned === 0) {
      this.considerOvertaking(vehicle, obstacle, acceleration, passingLane, profile.lanesPerDirection > 1, users, dt);
    }

    vehicle.braking = acceleration < -0.7 || vehicle.speed < 0.3;
    vehicle.speed = Math.max(0, vehicle.speed + acceleration * dt);
    const contact = this.obstacleAhead(vehicle, direction, vehicle.lateral, users);
    if (contact && contact.gap < 0.3
      && Math.abs(this.lateralOn(vehicle.road, contact.user) - vehicle.lateral) < (contact.user.width + vehicle.width) / 2) {
      vehicle.speed = Math.max(0, Math.min(vehicle.speed, contact.speed));
    }
    vehicle.stopped = vehicle.speed < 0.5 ? vehicle.stopped + dt : 0;
    vehicle.velocity = direction * vehicle.speed;
    vehicle.meters += vehicle.velocity * dt;

    const wander = type.wander * Math.sin(this.time * 0.35 + vehicle.phase);
    const limit = Math.min(1.9, 0.35 + vehicle.speed * 0.22);
    const wanted = (target + wander - vehicle.lateral) * 1.6;
    const lateralSpeed = Math.max(-limit, Math.min(limit, wanted));
    vehicle.lateralSpeed += (lateralSpeed - vehicle.lateralSpeed) * Math.min(1, dt * 5);
    // Never slide sideways into somebody alongside.
    const next = vehicle.lateral + vehicle.lateralSpeed * dt;
    if (this.touchesAlongside(vehicle, next, users)) vehicle.lateralSpeed = 0;
    else vehicle.lateral = next;
  }

  /** Pulls out when that is clearly faster and the oncoming lane stays empty for long enough. */
  private considerOvertaking(
    vehicle: TrafficVehicle, obstacle: Obstacle | null, acceleration: number,
    passingLane: number, ownSide: boolean, users: readonly RoadUser[], dt: number
  ): void {
    const { type, direction, desiredSpeed } = vehicle;
    const heldUp = !!obstacle && obstacle.speed > -0.5 && obstacle.speed < desiredSpeed * 0.8
      && obstacle.gap < 14 + vehicle.speed * 2
      && followingAcceleration(type, vehicle.speed, desiredSpeed) - acceleration > CONFIG.traffic.overtakingGain;
    vehicle.waiting = heldUp ? vehicle.waiting + dt : Math.max(0, vehicle.waiting - dt);
    // Nobody overtakes a closed gate or a barrier.
    if (!obstacle || !heldUp || vehicle.waiting < type.patience || obstacle.user.width > 5) return;

    const { user: leader, speed: leaderSpeed, gap } = obstacle;
    // The space ahead of the leader must be long enough to pull back into.
    const beyond = this.obstacleAhead(leader, direction, leader.lateral, users);
    if (beyond && beyond.gap < vehicle.length + 14) return;

    const advantage = desiredSpeed * CONFIG.traffic.overtakingBoost - leaderSpeed;
    const distance = Math.max(0, gap) + leader.length + vehicle.length + 12;
    // Accelerate to passing speed relative to the leader, then hold it.
    const closing = Math.max(0, Math.min(advantage, vehicle.speed - leaderSpeed));
    const speedingUp = (advantage - closing) / type.acceleration;
    const covered = speedingUp * (closing + advantage) / 2;
    const seconds = covered > distance
      ? (Math.sqrt(closing ** 2 + 2 * type.acceleration * distance) - closing) / type.acceleration
      : speedingUp + (distance - covered) / advantage;
    const clearance = distance + seconds * (Math.max(0, leaderSpeed) + EXPECTED_ONCOMING_SPEED) + 40;
    if (!ownSide && clearance > CONFIG.traffic.aheadMeters * 0.75) return;

    for (const user of users) {
      if (user === vehicle || user === leader) continue;
      if (Math.abs(this.lateralOn(vehicle.road, user) - passingLane) > (user.width + vehicle.width) / 2 + SIDE_CLEARANCE) continue;
      const ahead = direction * (user.meters - vehicle.meters);
      // Also wait for anyone already passing from behind.
      if (ahead > -35 && ahead < (ownSide ? distance : clearance)) return;
    }
    vehicle.overtaking = leader;
    vehicle.waiting = 0;
  }

  private isBesideClear(vehicle: TrafficVehicle, lateral: number, users: readonly RoadUser[]): boolean {
    return users.every(user => user === vehicle
      || Math.abs(this.lateralOn(vehicle.road, user) - lateral) > (user.width + vehicle.width) / 2 + SIDE_CLEARANCE
      || Math.abs(user.meters - vehicle.meters) > (user.length + vehicle.length) / 2 + 4);
  }

  private touchesAlongside(vehicle: TrafficVehicle, lateral: number, users: readonly RoadUser[]): boolean {
    return users.some(user => {
      if (user === vehicle || Math.abs(user.meters - vehicle.meters) > (user.length + vehicle.length) / 2 + 0.5) return false;
      const theirs = this.lateralOn(vehicle.road, user);
      const distance = Math.abs(theirs - lateral);
      return distance < (user.width + vehicle.width) / 2 + 0.15 && distance < Math.abs(theirs - vehicle.lateral);
    });
  }

  private recycle(player: RoadUser, facing: Direction): void {
    const { aheadMeters, behindMeters, startClearance } = CONFIG.traffic;
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const offset = facing * (this.vehicles[i].meters - player.meters);
      const { limits } = this.layout;
      const { meters } = this.vehicles[i];
      const beyondEnd = !!limits && (meters < limits[0] * CONFIG.road.chunkLength || meters > (limits[1] + 1) * CONFIG.road.chunkLength);
      if (beyondEnd || offset > aheadMeters + 60 || offset < -behindMeters - 60) this.vehicles.splice(i, 1);
    }

    if (!this.populated) {
      this.populated = true;
      for (let tries = 0; tries < this.count * 8 && this.vehicles.length < this.count; tries++) {
        const offset = -behindMeters + this.random() * (aheadMeters + behindMeters);
        if (Math.abs(offset) > startClearance) this.spawn(player.meters + facing * offset, this.random() < 0.5 ? 1 : -1, undefined, player.road);
      }
      return;
    }

    if (this.vehicles.length >= this.count) return;
    const oncoming = this.vehicles.filter(vehicle => vehicle.direction !== facing).length;
    const direction = (oncoming < this.count / 2 ? -facing : facing) as Direction;
    const kind = this.pickKind();
    // Faster traffic catches up from behind. Everything else is met ahead.
    const [slow, fast] = VEHICLES[kind].speedKmh;
    const overtakesPlayer = direction === facing && (slow + fast) / 7.2 > facing * player.velocity;
    const edges = overtakesPlayer ? [-behindMeters, aheadMeters] : [aheadMeters];
    const edge = edges[Math.floor(this.random() * edges.length)];
    this.spawn(player.meters + facing * edge, direction, kind, player.road);
  }

  private pickKind(): VehicleKind {
    const kinds = Object.keys(VEHICLES) as VehicleKind[];
    let pick = this.random() * kinds.reduce((sum, kind) => sum + VEHICLES[kind].share, 0);
    return kinds.find(kind => (pick -= VEHICLES[kind].share) < 0) ?? 'car';
  }

  private spawn(meters: number, direction: Direction, kind = this.pickKind(), near = MAIN): void {
    const { limits } = this.layout;
    if (limits && (meters < limits[0] * CONFIG.road.chunkLength || meters > (limits[1] + 1) * CONFIG.road.chunkLength)) return;
    const road = roadAt(this.layout, meters, near);
    const type = VEHICLES[kind];
    const [slow, fast] = type.speedKmh;
    const desiredSpeed = (slow + this.random() * (fast - slow)) / 3.6;
    const lateral = direction * (laneCenter(this.layout.profileAt(meters, road)) + type.laneOffset);
    const blocked = this.vehicles.some(other => {
      const clearance = other.direction === direction ? 14 + desiredSpeed * 1.5 : other.overtaking ? 200 : 0;
      return Math.abs(other.meters - meters) < clearance + (other.length + type.length) / 2;
    });
    if (blocked || this.vehicles.filter(other => other.kind === kind).length >= type.limit) return;
    this.vehicles.push({
      id: this.nextId++, road, kind, type, direction, desiredSpeed, meters, lateral,
      length: type.length, width: type.width,
      speed: desiredSpeed * 0.9, velocity: direction * desiredSpeed * 0.9, lateralSpeed: 0,
      braking: false, phase: this.random() * Math.PI * 2,
      waiting: 0, stopped: 0, blocking: 0, overtaking: null, junction: branchAt(this.layout, Math.floor(meters / CONFIG.road.chunkLength))?.road ?? null, dodging: 0, yielding: 0, heardHorn: 0, stunned: 0
    });
  }
}
