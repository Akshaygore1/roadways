import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createIndianTruck } from './IndianTruck';
import { createTruckWheel } from './TruckWheel';
import { CONFIG } from '../config';

export interface CarWheelMeshes {
  frontLeft: THREE.Group;
  frontRight: THREE.Group;
  rearLeft: THREE.Group;
  rearRight: THREE.Group;
}

export class CarModel {
  public group: THREE.Group;
  public wheels: CarWheelMeshes;
  public brakeLights: THREE.Mesh[] = [];
  public headlights: THREE.SpotLight[] = [];
  private rollingWheels: THREE.Group[] = [];
  private brakeLightMaterial = new THREE.MeshStandardMaterial({ color: 0xff2200, emissive: 0x440000, emissiveIntensity: .6 });
  private headlightLensMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff5dd, emissiveIntensity: 2.5 });

  constructor() {
    this.group = createIndianTruck();
    const { halfTrack, wheelCenterHeight, frontAxleZ, rearAxleZ, middleAxleZ } = CONFIG.vehicle;
    const front = createTruckWheel(true);
    const rear = createTruckWheel(false);
    this.batchParts(front);
    this.batchParts(rear);
    const makeWheel = (side: number, z: number): THREE.Group => {
      const steering = new THREE.Group();
      steering.position.set(side * halfTrack, wheelCenterHeight, z);
      const rolling = new THREE.Group();
      const hub = (z === frontAxleZ ? front : rear).clone();
      hub.rotation.y = side * Math.PI / 2;
      rolling.add(hub);
      steering.add(rolling);
      this.group.add(steering);
      this.rollingWheels.push(rolling);
      return steering;
    };
    this.wheels = {
      frontLeft: makeWheel(-1, frontAxleZ),
      frontRight: makeWheel(1, frontAxleZ),
      rearLeft: makeWheel(-1, rearAxleZ),
      rearRight: makeWheel(1, rearAxleZ)
    };
    makeWheel(-1, middleAxleZ);
    makeWheel(1, middleAxleZ);
    this.group.traverse(part => {
      if (!(part instanceof THREE.Mesh)) return;
      if (part.name === 'Tail lamp') {
        part.material = this.brakeLightMaterial;
        this.brakeLights.push(part);
      }
      if (part.name === 'Rectangular headlamp lens') part.material = this.headlightLensMaterial;
    });
    this.batchParts(this.group);
    this.addContactShadows();
    for (const x of [-.963, .963]) {
      const spot = new THREE.SpotLight(0xfffae6, 220, 130, .52, .6, 1.2);
      spot.position.set(x, 1.813, 3.82);
      spot.target.position.set(x, .1, 45);
      this.group.add(spot, spot.target);
      this.headlights.push(spot);
    }
    const flood = new THREE.SpotLight(0xfff0cc, 130, 60, .85, .7, 1.2);
    flood.position.set(0, 1.55, 3.82);
    flood.target.position.set(0, 0, 22);
    this.group.add(flood, flood.target);
    this.headlights.push(flood);
  }

  private addContactShadows(): void {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const falloff = ctx.createRadialGradient(64,64,0,64,64,64);
    falloff.addColorStop(0,'rgba(0,0,0,.85)');
    falloff.addColorStop(.45,'rgba(0,0,0,.46)');
    falloff.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle = falloff;
    ctx.fillRect(0,0,128,128);
    const material = new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false
    });
    const plane = new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2);
    const { frontAxleZ, middleAxleZ, rearAxleZ, halfTrack } = CONFIG.vehicle;
    for (const z of [frontAxleZ, middleAxleZ, rearAxleZ]) {
      for (const side of [-1,1]) {
        const dual = z !== frontAxleZ;
        const shadow = new THREE.Mesh(plane, material);
        shadow.position.set(side*(halfTrack - (dual ? .18 : 0)), .015, z);
        shadow.scale.set(dual ? 1.39 : .76, 1, .78);
        this.group.add(shadow);
      }
    }
  }

  // Batch only within a rigid assembly. Keep lenses and glazing independent.
  private batchParts(group: THREE.Group): void {
    const batches = new Map<THREE.Material, THREE.Mesh[]>();
    for (const part of group.children) {
      if (!(part instanceof THREE.Mesh)) continue;
      const material = part.material;
      if (material.transparent || material === this.brakeLightMaterial || material === this.headlightLensMaterial) continue;
      if (!batches.has(material)) batches.set(material, []);
      batches.get(material)!.push(part);
    }

    for (const [material, parts] of batches) {
      if (parts.length < 2) continue;
      // Keep shared vertices for indexed batches. Three requires matching index formats.
      const indexed = parts.every(part => part.geometry.index !== null);
      const geometry = mergeGeometries(parts.map(part => {
        part.updateMatrix();
        const source = !indexed && part.geometry.index
          ? part.geometry.toNonIndexed()
          : new THREE.BufferGeometry().copy(part.geometry);
        return source.applyMatrix4(part.matrix);
      }));
      const combined = new THREE.Mesh(geometry, material);
      combined.castShadow = combined.receiveShadow = true;
      group.remove(...parts);
      group.add(combined);
    }
  }

  public setBraking(isBraking: boolean): void {
    this.brakeLightMaterial.emissive.setHex(isBraking ? 0xff1100 : 0x440000);
    this.brakeLightMaterial.emissiveIntensity = isBraking ? 3 : .6;
  }

  public setHeadlightsEnabled(enabled: boolean): void {
    this.headlights.forEach(light => { light.visible = enabled; });
    this.headlightLensMaterial.emissiveIntensity = enabled ? 2.5 : 0;
  }

  public updateWheelVisuals(steerAngle: number, spinDelta: number): void {
    this.wheels.frontLeft.rotation.y = -steerAngle;
    this.wheels.frontRight.rotation.y = -steerAngle;
    for (const wheel of this.rollingWheels) wheel.rotation.x += spinDelta;
  }
}
