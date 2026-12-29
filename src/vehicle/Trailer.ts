import * as THREE from 'three';
import { CONFIG } from '../config';
import { Kit, STEEL, surface } from '../traffic/TrafficKit';
import { createTrafficMaterial, drawSheet } from '../traffic/TrafficMaterial';
import type { RoadUser } from '../traffic/TrafficSim';
import type { RoadManager } from '../world/RoadManager';
import type { Box } from './Collision';
import type { CarController } from './CarController';

const DECK = 1.18;

function buildTrailer(kit: Kit): void {
  const { length, bodyLength, width } = CONFIG.trailer;
  const frame = surface(0x1a1714, 0.8, 0.2);
  const side = surface(0x7c1f12, 0.5, 0, 0.35);
  const trim = surface(0xb07a0c, 0.5, 0, 0.35);
  const canvas = surface(0x4c4a38, 0.95);
  const rope = surface(0x8d7a55, 0.95);
  // The origin is the middle of the axle group and the hitch is `length` ahead.
  const front = length - 1.5, rear = front - bodyLength, middle = (front + rear) / 2;
  for (const x of [-1, 1]) {
    kit.box(frame, [0.14, 0.22, bodyLength], [x * 0.5, DECK - 0.24, middle], 0.02);
    kit.box(side, [0.06, 0.72, bodyLength], [x * width / 2, DECK + 0.42, middle], 0.02);
    kit.box(trim, [0.08, 0.07, bodyLength + 0.04], [x * width / 2, DECK + 0.8, middle], 0.02);
    for (let i = 0; i <= 8; i++) {
      kit.box(trim, [0.09, 0.78, 0.08], [x * width / 2, DECK + 0.42, rear + 0.05 + i * (bodyLength - 0.1) / 8], 0.02);
    }
    for (const z of [-0.65, 0.65]) kit.wheel(0.5, 0.52, x * 0.98, z);
    kit.box(frame, [0.54, 0.72, 0.04], [x * 0.98, 0.74, -1.26]);
    kit.box(frame, [0.1, 0.2, 2.2], [x * 0.62, 0.68, 0], 0.015);
    kit.rod(STEEL, [x * 0.82, DECK + 0.12, rear - 0.07], [x * 0.82, DECK + 0.75, rear - 0.07], 0.025);
    for (const y of [0.16, 0.69]) kit.box(frame, [0.14, 0.065, 0.09], [x * 0.82, DECK + y, rear - 0.06], 0.01);
    kit.box(surface(0xffffff, 0.6), [0.34, 0.12, 0.04], [x * 0.85, DECK - 0.22, rear - 0.02], 0.01);
  }
  kit.box(side, [width, 0.72, 0.06], [0, DECK + 0.42, rear], 0.02);
  kit.box(side, [width, 0.9, 0.06], [0, DECK + 0.5, front], 0.02);
  kit.box(frame, [width, 0.1, bodyLength], [0, DECK, middle], 0.02);
  for (const z of [-0.65, 0.65]) kit.rod(frame, [-0.98, 0.5, z], [0.98, 0.5, z], 0.085);
  kit.box(canvas, [width - 0.08, 1.15, bodyLength - 0.1], [0, DECK + 1.12, middle], 0.42);
  // Follow the rolled shoulders of the load down to the tie points on the deck.
  const shoulder = width / 2 - 0.46;
  for (let i = 0; i < 6; i++) {
    const z = rear + 0.8 + i * (bodyLength - 1.6) / 5;
    kit.rod(rope, [-shoulder, DECK + 1.71, z], [shoulder, DECK + 1.71, z], 0.019);
    for (const x of [-1, 1]) {
      const edge = (angle: number): [number, number, number] =>
        [x * (shoulder + 0.435 * Math.sin(angle)), DECK + 1.275 + 0.435 * Math.cos(angle), z];
      for (let j = 0; j < 4; j++) kit.rod(rope, edge(j * Math.PI / 8), edge((j + 1) * Math.PI / 8), 0.019);
      kit.rod(rope, edge(Math.PI / 2), [x * (width / 2 + 0.065), DECK + 0.82, z], 0.019);
      kit.rod(rope, [x * (width / 2 + 0.065), DECK + 0.82, z], [x * (width / 2 + 0.055), DECK, z + 0.24], 0.019);
      kit.box(frame, [0.13, 0.065, 0.1], [x * width / 2, DECK, z + 0.24], 0.012);
    }
  }
  // Drawbar
  kit.box(STEEL, [0.16, 0.14, length - front + 0.1], [0, DECK - 0.32, (front + length) / 2], 0.02);
  kit.box(frame, [1.5, 0.1, 0.12], [0, 0.55, rear + 0.1], 0.02);
  kit.panel(surface(0xffffff, 0.6), [2.2, 0.11], [0, DECK - 0.06, rear - 0.045], { turn: Math.PI, region: 'stripes' });
}

/** Two-axle drawbar trailer. It follows the hitch without a physics engine. */
export class Trailer {
  public readonly group = new THREE.Group();
  public yaw = 0;
  public jackknifed = false;
  private truckRoad = 0;
  private readonly axle = new THREE.Vector3();
  private readonly hitch = new THREE.Vector3();
  private readonly motion: THREE.InstancedBufferAttribute;
  private readonly tailMaterial = new THREE.MeshStandardMaterial({ color: 0x7a0b08, emissive: 0xff0a04, emissiveIntensity: 0.4 });

  constructor(scene: THREE.Scene, private readonly road: RoadManager, lacquer: boolean) {
    const kit = new Kit(true);
    buildTrailer(kit);
    const geometry = kit.build();
    this.motion = new THREE.InstancedBufferAttribute(new Float32Array(2), 2);
    geometry.setAttribute('motion', this.motion);
    const body = new THREE.InstancedMesh(geometry, createTrafficMaterial(drawSheet(), lacquer), 1);
    body.setMatrixAt(0, new THREE.Matrix4());
    body.setColorAt(0, new THREE.Color(0xffffff));
    body.castShadow = body.receiveShadow = true;
    body.frustumCulled = false;
    this.group.add(body);
    const rear = CONFIG.trailer.length - 1.5 - CONFIG.trailer.bodyLength - 0.05;
    for (const x of [-0.85, 0.85]) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.03), this.tailMaterial);
      lamp.position.set(x, DECK - 0.22, rear);
      this.group.add(lamp);
    }
    scene.add(this.group);
  }

  private setHitch(truck: CarController): void {
    this.hitch.copy(truck.position).addScaledVector(truck.forward, -CONFIG.trailer.hitchBehind);
  }

  /** Straight behind the truck. */
  public reset(truck: CarController): void {
    this.yaw = truck.yaw;
    this.jackknifed = false;
    this.setHitch(truck);
    this.place();
  }

  public update(truck: CarController, distance: number): void {
    const { length, maxAngle } = CONFIG.trailer;
    this.truckRoad = truck.road;
    const previous = this.hitch.clone();
    this.setHitch(truck);
    // Sideways movement of the hitch swings the trailer about its axles, forwards or in reverse.
    const sideways = (this.hitch.x - previous.x) * Math.cos(this.yaw) - (this.hitch.z - previous.z) * Math.sin(this.yaw);
    this.yaw += sideways / length;
    const angle = THREE.MathUtils.euclideanModulo(truck.yaw - this.yaw + Math.PI, Math.PI * 2) - Math.PI;
    this.jackknifed = Math.abs(angle) >= maxAngle;
    if (this.jackknifed) this.yaw = truck.yaw - Math.sign(angle) * maxAngle;
    this.tailMaterial.emissiveIntensity = truck.isBraking ? 5 : truck.headlightsEnabled ? 1.2 : 0.2;
    this.motion.setXY(0, this.motion.getX(0) + distance, 0.3);
    this.motion.needsUpdate = true;
    this.place();
  }

  private place(): void {
    const { length } = CONFIG.trailer;
    const forward = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.axle.copy(this.hitch).addScaledVector(forward, -length);
    this.axle.y = this.road.getGroundHeight(this.axle.x, this.axle.z);
    const front = this.road.getGroundHeight(this.hitch.x, this.hitch.z);
    const side = (x: number) => this.road.getGroundHeight(this.axle.x + forward.z * x, this.axle.z - forward.x * x);
    this.group.position.copy(this.axle);
    this.group.rotation.set(-Math.atan2(front - this.axle.y, length), this.yaw, Math.atan2(side(1) - side(-1), 2), 'YXZ');
  }

  private get center(): THREE.Vector3 {
    const { length, bodyLength } = CONFIG.trailer;
    const offset = length - 1.5 - bodyLength / 2;
    return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(offset).add(this.axle);
  }

  public get box(): Box & { road: number } {
    const { bodyLength, width } = CONFIG.trailer;
    const info = this.road.getClosestRoadSample(this.center, this.truckRoad);
    const x = Math.sin(this.yaw), z = Math.cos(this.yaw);
    return {
      road: info.road,
      meters: info.meters,
      lateral: info.distanceToCenter,
      heading: Math.atan2(x * info.binormal.x + z * info.binormal.z, x * info.tangent.x + z * info.tangent.z),
      length: bodyLength,
      width
    };
  }

  /** The trailer as other drivers see it. */
  public roadUser(velocity: number): RoadUser {
    const { road, meters, lateral, heading, length, width } = this.box;
    const along = Math.abs(Math.cos(heading)), across = Math.abs(Math.sin(heading));
    return { road, meters, lateral, velocity, length: length * along + width * across, width: width * along + length * across };
  }

  public dispose(): void {
    this.group.removeFromParent();
    this.group.traverse(part => {
      if (!(part instanceof THREE.Mesh)) return;
      part.geometry.dispose();
      part.material.map?.dispose();
      part.material.dispose();
    });
  }
}
