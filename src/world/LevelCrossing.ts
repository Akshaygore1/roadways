import * as THREE from 'three';
import { CONFIG } from '../config';
import type { RoadUser } from '../traffic/TrafficSim';
import { stopMeters, type Stop } from './RoadLayout';
import type { RoadManager } from './RoadManager';
import { shoulderEdge } from './RoadProfile';
import { box, matte } from './RoadStopModels';

/** Gates that close for a train every few minutes. The same timetable applies to traffic and the player. */
export class LevelCrossing {
  private readonly group = new THREE.Group();
  private readonly train = new THREE.Group();
  private readonly arms: THREE.Group[] = [];
  private readonly lamps = new THREE.MeshStandardMaterial({ color: 0x5a0d0a, emissive: 0xff1c10, emissiveIntensity: 0 });
  private readonly place = new THREE.Matrix4();
  private readonly width: number;
  private time: number = CONFIG.crossing.openSeconds / 2;

  constructor(scene: THREE.Scene, private readonly road: RoadManager, private readonly stop: Stop) {
    this.width = 2 * shoulderEdge(road.source.profileAt(stopMeters(stop.chunk), stop.road));
    const white = matte(0xe8e4da), red = matte(0xb3231a), steel = matte(0x6b7074, 0.5);
    for (const side of [-1, 1]) {
      const post = new THREE.Group();
      post.position.set(side * (this.width / 2 + 0.2), 0, side * -CONFIG.crossing.gateMeters);
      box(post, [0.35, 1.3, 0.5], [0, 0.65, 0], steel);
      box(post, [0.12, 3.2, 0.12], [side * 0.6, 1.6, 0], white);
      for (const x of [-0.22, 0.22]) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), this.lamps);
        lamp.position.set(side * 0.6 + x, 2.9, side * -0.1);
        post.add(lamp);
      }
      const arm = new THREE.Group();
      arm.position.y = 1.15;
      const pieces = 12, piece = this.width / pieces;
      for (let i = 0; i < pieces; i++) {
        box(arm, [piece, 0.14, 0.09], [-side * (i + 0.5) * piece, 0, 0], i % 2 ? red : white);
      }
      post.add(arm);
      this.arms.push(arm);
      this.group.add(post);
    }
    this.buildTrain();
    this.group.add(this.train);
    scene.add(this.group);
  }

  private buildTrain(): void {
    const { coachMeters, coaches } = CONFIG.crossing;
    const blue = matte(0x24517a, 0.2), cream = matte(0xe0d3a8), dark = matte(0x20242a, 0.3);
    for (let i = 0; i < coaches; i++) {
      const x = -i * (coachMeters + 0.8);
      const engine = i === 0;
      box(this.train, [coachMeters, 2.5, 3], [x, 2.25, 0], engine ? matte(0xa8361f, 0.2) : blue);
      box(this.train, [coachMeters, 0.5, 3.04], [x, 2.7, 0], engine ? cream : dark);
      box(this.train, [coachMeters - 0.4, 0.5, 2.6], [x, 3.7, 0], matte(0x9aa0a2, 0.3));
      box(this.train, [coachMeters - 3, 0.7, 2.2], [x, 0.65, 0], dark);
    }
  }

  public get closed(): boolean {
    return this.time % this.cycle > CONFIG.crossing.openSeconds;
  }

  private get cycle(): number {
    return CONFIG.crossing.openSeconds + CONFIG.crossing.closedSeconds;
  }

  /** One gate for each direction while the train passes. */
  public get gates(): (RoadUser & { heading: number })[] {
    if (!this.closed) return [];
    return [-1, 1].map(side => ({
      road: this.stop.road, meters: stopMeters(this.stop.chunk) + side * CONFIG.crossing.gateMeters,
      lateral: 0, velocity: 0, length: 0.3, width: this.width, heading: 0
    }));
  }

  /** Whether something long is standing across the rails, which holds the gates open. */
  public update(delta: number, users: readonly RoadUser[]): void {
    const { openSeconds, closedSeconds, gateMeters, coachMeters, coaches, warningSeconds } = CONFIG.crossing;
    const middle = stopMeters(this.stop.chunk);
    const occupied = users.some(user => user.road === this.stop.road
      && Math.abs(user.meters - middle) < gateMeters + user.length / 2 + 1);
    const before = this.time % this.cycle;
    if (!(occupied && before < openSeconds && before + delta >= openSeconds)) this.time += delta;
    const phase = this.time % this.cycle;
    const warned = phase > openSeconds - warningSeconds;
    this.group.visible = this.road.getRoadMatrix(middle, 0, this.place, this.stop.road);
    if (!this.group.visible) return;
    this.group.position.setFromMatrixPosition(this.place);
    this.group.quaternion.setFromRotationMatrix(this.place);
    this.lamps.emissiveIntensity = warned && Math.floor(phase * 2) % 2 ? 5 : 0;
    const shut = this.closed && phase < this.cycle - 1.5;
    this.arms.forEach((arm, i) => {
      const raised = (i ? -1 : 1) * 1.35;
      arm.rotation.z = THREE.MathUtils.damp(arm.rotation.z, shut ? 0 : raised, 3, delta);
    });
    const run = THREE.MathUtils.clamp((phase - openSeconds - 4) / (closedSeconds - 7), 0, 1);
    const length = coaches * (coachMeters + 0.8);
    this.train.visible = run > 0 && run < 1;
    this.train.position.x = THREE.MathUtils.lerp(-190, 190 + length, run);
  }
}
