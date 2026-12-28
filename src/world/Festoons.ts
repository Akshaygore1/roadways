import * as THREE from 'three';
import { CONFIG } from '../config';
import { shoulderEdge } from './RoadProfile';
import type { RoadManager } from './RoadManager';

const BULBS = 34, STRINGS = 5;

/** Strings of lights over the road beside eateries during Diwali. */
export class Festoons {
  private readonly lights: THREE.InstancedMesh[];
  private readonly place = new THREE.Matrix4();
  private enabled = false;

  constructor(scene: THREE.Scene, private readonly road: RoadManager) {
    const bulb = new THREE.SphereGeometry(0.09, 8, 6);
    const material = new THREE.MeshBasicMaterial({ toneMapped: false });
    const colors = [0xffc046, 0xff5a3c, 0x59d66f, 0x58a8ff].map(color => new THREE.Color(color).multiplyScalar(2.2));
    this.lights = Array.from({ length: 3 }, () => {
      const mesh = new THREE.InstancedMesh(bulb, material, BULBS * STRINGS);
      for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, colors[i % colors.length]);
      mesh.visible = mesh.frustumCulled = false;
      scene.add(mesh);
      return mesh;
    });
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  public update(meters: number, road: number): void {
    const { chunkLength } = CONFIG.road;
    const { source } = this.road;
    const center = Math.floor(meters / chunkLength);
    let used = 0;
    for (let chunk = center - 1; this.enabled && chunk <= center + 3 && used < this.lights.length; chunk++) {
      const type = source.businessOn(chunk, road);
      if (type !== 'dhaba' && type !== 'chai') continue;
      const at = (chunk + CONFIG.roadside[type].sampleFraction) * chunkLength;
      const mesh = this.lights[used];
      const half = shoulderEdge(source.profileAt(at, road)) + 1;
      const matrix = new THREE.Matrix4(), point = new THREE.Vector3();
      let ready = true;
      for (let string = 0; string < STRINGS && ready; string++) {
        ready = this.road.getRoadMatrix(at + (string - 2) * 9, 0, this.place, road);
        for (let i = 0; i < BULBS && ready; i++) {
          const t = i / (BULBS - 1) * 2 - 1;
          point.set(t * half, 6.4 + t * t * 1.3, 0).applyMatrix4(this.place);
          mesh.setMatrixAt(string * BULBS + i, matrix.setPosition(point));
        }
      }
      if (!ready) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = true;
      used++;
    }
    for (const mesh of this.lights.slice(used)) mesh.visible = false;
  }
}
