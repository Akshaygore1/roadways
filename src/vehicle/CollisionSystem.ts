import { CONFIG } from '../config';
import type { TrafficSim } from '../traffic/TrafficSim';
import type { RoadManager } from '../world/RoadManager';
import type { CarController } from './CarController';
import { findContact, type Box, type Contact } from './Collision';

const NEARBY = 40;

/** Keeps the truck out of traffic, rails and buildings. */
export class CollisionSystem {
  constructor(
    private readonly car: CarController, private readonly road: RoadManager, private readonly traffic: TrafficSim
  ) {}

  /** Returns the severity of the hardest new hit in km/h, or 0. `barriers` are closed gates and road works. */
  public update(grossTonnes: number, barriers: readonly Box[]): number {
    const { trailer } = this.car;
    const rear = trailer ? this.collide(trailer.box, grossTonnes, barriers) : 0;
    return Math.max(rear, this.collide(this.box, grossTonnes, barriers));
  }

  private collide(box: Box, grossTonnes: number, barriers: readonly Box[]): number {
    const { road } = this.car;
    const { chunkIndex } = this.car.roadInfo;
    let severity = 0;
    for (const vehicle of this.traffic.vehicles) {
      if (Math.abs(vehicle.meters - box.meters) > NEARBY) continue;
      const contact = findContact(box, { ...vehicle, lateral: this.traffic.lateralOn(road, vehicle), heading: 0 });
      if (!contact) continue;
      const share = vehicle.type.tonnes / (vehicle.type.tonnes + grossTonnes);
      const closing = this.resolve(contact, share, vehicle.velocity, vehicle.lateralSpeed);
      const { restitution, minSeverity } = CONFIG.collision;
      const push = contact.depth * (1 - share);
      this.traffic.hit(vehicle, -contact.meters * push, -contact.lateral * push,
        -contact.meters * closing * (1 + restitution) * (1 - share));
      severity = Math.max(severity, closing * 3.6 * Math.max(minSeverity, share));
    }
    for (const obstacle of [...this.road.getObstacles(chunkIndex, road), ...barriers]) {
      const contact = findContact(box, obstacle);
      if (contact) severity = Math.max(severity, this.resolve(contact, 1, 0, 0) * 3.6);
    }
    return severity;
  }

  private get box(): Box {
    const { roadInfo, forward, model } = this.car;
    return {
      meters: roadInfo.meters,
      lateral: roadInfo.distanceToCenter,
      heading: Math.atan2(forward.dot(roadInfo.binormal), forward.dot(roadInfo.tangent)),
      length: model.length,
      width: CONFIG.collision.truckWidth
    };
  }

  /** Moves the truck by its share of the overlap and returns the closing speed in m/s. */
  private resolve(contact: Contact, share: number, velocity: number, lateralSpeed: number): number {
    const { tangent, binormal } = this.car.roadInfo;
    const direction = tangent.clone().multiplyScalar(contact.meters).addScaledVector(binormal, contact.lateral);
    direction.y = 0;
    const closing = Math.max(0, contact.meters * velocity + contact.lateral * lateralSpeed
      - this.car.velocity.dot(direction));
    this.car.push(
      direction.clone().multiplyScalar(contact.depth * share),
      direction.multiplyScalar(closing * (1 + CONFIG.collision.restitution) * share)
    );
    return closing;
  }
}
