import * as THREE from 'three';
import { CONFIG } from '../config';
import type { RoadUser } from '../traffic/TrafficSim';
import { MAIN } from './RoadLayout';
import type { RoadManager } from './RoadManager';
import { shoulderEdge } from './RoadProfile';
import { box, lettering, matte } from './RoadStopModels';

type Barrier = RoadUser & { heading: number };

/** Barricades at the ends of the route and across whichever side of a fork is shut for the day. */
export class RoadWorks {
  public barriers: Barrier[] = [];
  private readonly groups: THREE.Group[] = [];
  private readonly place = new THREE.Matrix4();

  constructor(private readonly scene: THREE.Scene, private readonly road: RoadManager) {}

  /** A branch is closed by its number and the main road beside it by the negative. */
  public setClosed(closed: ReadonlySet<number>): void {
    for (const group of this.groups) {
      group.removeFromParent();
      group.traverse(part => {
        if (!(part instanceof THREE.Mesh)) return;
        part.geometry.dispose();
        part.material.map?.dispose();
        part.material.dispose();
      });
    }
    this.groups.length = 0;
    this.barriers = [];
    const { limits } = this.road.source;
    if (limits) for (const chunk of [limits[0] + 0.3, limits[1] + 0.7]) this.block(MAIN, chunk);
    for (const { road: branch, from, to } of this.road.source.branches) {
      if (!closed.has(branch) && !closed.has(-branch)) continue;
      const road = closed.has(branch) ? branch : MAIN;
      // Just past the point where the two roads have separated.
      for (const chunk of [from + 1.3, to - 1.3]) this.block(road, chunk);
    }
  }

  private block(road: number, chunk: number): void {
    const meters = chunk * CONFIG.road.chunkLength;
    const width = 2 * shoulderEdge(this.road.source.profileAt(meters, road));
    this.barriers.push({ road, meters, lateral: 0, velocity: 0, length: 0.8, width, heading: 0 });
    const group = this.build(width);
    this.groups.push(group);
    this.scene.add(group);
  }

  private build(width: number): THREE.Group {
    const group = new THREE.Group();
    const orange = matte(0xe06a12), white = matte(0xf0ece2);
    const count = Math.round(width / 2.2);
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * (width / count);
      box(group, [1.9, 0.5, 0.5], [x, 0.3, 0], i % 2 ? orange : white);
      box(group, [1.9, 0.28, 0.16], [x, 1, 0], i % 2 ? white : orange);
      box(group, [0.1, 1, 0.1], [x - 0.8, 0.6, 0], white);
    }
    box(group, [6, 1.5, 0.12], [0, 2.3, 0], matte(0xffc21a));
    for (const x of [-2.6, 2.6]) box(group, [0.12, 2.2, 0.12], [x, 1.1, 0], white);
    for (const back of [false, true]) {
      const face = new THREE.Group();
      lettering(face, 'ROAD CLOSED', '#161917', 5.6, 0.8, [0, 2.5, 0.08]);
      lettering(face, 'रास्ता बंद', '#161917', 5, 0.6, [0, 1.95, 0.08]);
      if (back) face.rotation.y = Math.PI;
      group.add(face);
    }
    return group;
  }

  public update(): void {
    this.groups.forEach((group, i) => {
      const { meters, road } = this.barriers[i];
      group.visible = this.road.getRoadMatrix(meters, 0, this.place, road);
      if (!group.visible) return;
      group.position.setFromMatrixPosition(this.place);
      group.quaternion.setFromRotationMatrix(this.place);
    });
  }
}
