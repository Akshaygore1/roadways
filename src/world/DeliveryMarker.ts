import * as THREE from 'three';
import type { RoadManager } from './RoadManager';
import { CONFIG } from '../config';
import { stopMeters, type Stop } from './RoadLayout';

/** Arrow hovering over the bay the current load is bound for. */
export class DeliveryMarker {
  private readonly mesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.9, 2, 4),
    new THREE.MeshBasicMaterial({ color: 0x35e07a, transparent: true, opacity: 0.85 })
  );
  private readonly place = new THREE.Matrix4();
  private time = 0;

  constructor(scene: THREE.Scene, private readonly road: RoadManager) {
    this.mesh.rotation.x = Math.PI;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  public update(stop: Stop | null, heading: 1 | -1, delta: number): void {
    const { inner, outer } = CONFIG.roadside.bay;
    this.mesh.visible = !!stop && this.road.getRoadMatrix(stopMeters(stop.chunk), heading *
      (this.road.source.profileAt(stopMeters(stop.chunk), stop.road).width / 2 + (inner + outer) / 2), this.place, stop.road);
    if (!this.mesh.visible) return;
    this.time += delta;
    this.mesh.position.setFromMatrixPosition(this.place);
    this.mesh.position.y += 6.5 + Math.sin(this.time * 2.5) * 0.4;
  }
}
