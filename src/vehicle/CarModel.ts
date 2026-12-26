import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { surface } from '../world/Surface';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createIndianTruck } from './IndianTruck';
import { createTruckWheel } from './TruckWheel';
import { distantWheel, runningGear } from './Coachwork';
import { CONFIG } from '../config';

interface TruckParts {
  body: THREE.Group;
  single: THREE.Group;
  dual: THREE.Group;
}

export class CarModel {
  public readonly group: THREE.Group;
  public readonly wheelRadius: number;
  public readonly hoodZ: number;
  public readonly seatZ: number;
  public readonly openCab: boolean;
  private suspension: { pivot: THREE.Group; shadow: THREE.Mesh; height: number }[] = [];
  public readonly axleZ: number[];
  private steeringWheels: { pivot: THREE.Group; ratio: number }[] = [];
  public brakeLights: THREE.Mesh[] = [];
  public headlights: THREE.SpotLight[] = [];
  private rollingWheels: THREE.Group[] = [];
  private brakeLightMaterial = new THREE.MeshStandardMaterial({ color: 0xff2200, emissive: 0x440000, emissiveIntensity: .6 });
  private headlightLensMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff5dd, emissiveIntensity: 2.5 });

  static async load(): Promise<CarModel> {
    try {
      const [{ scene }, finish] = await Promise.all([
        new GLTFLoader().loadAsync('/models/national-5763-open.glb'),
        new THREE.TextureLoader().loadAsync('/surfaces/national-5763.webp')
      ]);
      // Blender's baked paint and contact shading share one atlas across all three assemblies.
      finish.colorSpace = THREE.SRGBColorSpace;
      finish.flipY = false;
      finish.anisotropy = 4;
      const body = scene.getObjectByName('Body');
      const single = scene.getObjectByName('Single');
      const dual = scene.getObjectByName('Dual');
      if (!(body instanceof THREE.Group && single instanceof THREE.Group && dual instanceof THREE.Group)) {
        throw new Error('National 5763 is missing a body or wheel assembly');
      }
      scene.traverse(part => {
        if (!(part instanceof THREE.Mesh)) return;
        part.castShadow = part.receiveShadow = true;
        const material = part.material;
        if (material.name.startsWith('Baked ')) material.map = finish;
        if (material.name === 'Baked Waxed canvas') {
          material.roughnessMap = surface('denim_fabric_rough');
          material.normalMap = surface('denim_fabric_nor_gl');
          material.normalScale.set(.24, .24);
        }
        const finishName = material.name.replace(/^Baked /, '');
        if (['Bottle enamel', 'Freight orange', 'Sindoor', 'Saffron', 'Ivory', 'Peacock', 'rajasthan'].includes(finishName)) {
          const paint = new THREE.MeshPhysicalMaterial({
            name: material.name, color: material.color, map: material.map, side: material.side
          });
          paint.roughnessMap = surface('rusty_painted_metal_rough');
          paint.roughness = 0.65;
          paint.metalness = 0.15;
          paint.clearcoat = 0.35;
          paint.clearcoatRoughness = 0.27;
          part.material = paint;
        }
        if (material.name === 'rajasthan') {
          // The GLB uses top-left UVs. Leave the shared world textures unchanged.
          part.material.map = surface(material.name);
          const uv = part.geometry.getAttribute('uv');
          for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
        }
      });
      return new CarModel({ body, single, dual });
    } catch (error) {
      console.warn('National 5763 unavailable, using Rajasthan Express', error);
      return new CarModel();
    }
  }

  private constructor(parts?: TruckParts) {
    const legacy = CONFIG.vehicle;
    const truck = CONFIG.nationalTruck;
    this.group = parts?.body ?? createIndianTruck();
    this.wheelRadius = parts ? truck.wheelRadius : legacy.wheelRadius;
    this.hoodZ = parts ? truck.hoodZ : 2.7;
    this.openCab = !!parts;
    this.seatZ = parts ? 4.06 : 2.45;
    this.axleZ = parts ? truck.axleZ : [legacy.frontAxleZ, legacy.middleAxleZ, legacy.rearAxleZ];
    const halfTrack = parts ? truck.halfTrack : legacy.halfTrack;
    const height = parts ? truck.wheelRadius : legacy.wheelCenterHeight;
    const front = parts?.single ?? createTruckWheel(true);
    const rear = parts?.dual ?? createTruckWheel(false);
    if (!parts) {
      this.batchParts(front);
      this.batchParts(rear);
    }
    const distant = parts ? [distantWheel(height, false), distantWheel(height, true)] : null;
    const steerCount = parts ? 2 : 1;
    const pivots: THREE.Group[] = [];
    if (parts) this.group.add(runningGear(this.axleZ));
    const rearCenter = this.axleZ[steerCount + 1];
    for (const [index, z] of this.axleZ.entries()) {
      const steers = index < steerCount;
      for (const side of [-1, 1]) {
        const pivot = new THREE.Group();
        pivot.position.set(side * halfTrack, height, z);
        const rolling = new THREE.Group();
        const hub = (steers ? front : rear).clone();
        if (distant) {
          const lod = new THREE.LOD();
          lod.scale.x = -side;
          lod.addLevel(hub, 0);
          lod.addLevel(distant[steers ? 0 : 1].clone(), 17, 0.1);
          rolling.add(lod);
        } else {
          hub.rotation.y = side * Math.PI / 2;
          rolling.add(hub);
        }
        pivot.add(rolling);
        this.group.add(pivot);
        pivots.push(pivot);
        this.rollingWheels.push(rolling);
        if (steers) {
          const ratio = (z - rearCenter) / (this.axleZ[0] - rearCenter);
          this.steeringWheels.push({ pivot, ratio });
        }
      }
    }
    this.group.traverse(part => {
      if (!(part instanceof THREE.Mesh)) return;
      if (part.name === 'Tail lamp' || part.material.name === 'Brake') {
        part.material = this.brakeLightMaterial;
        this.brakeLights.push(part);
      }
      if (part.name === 'Rectangular headlamp lens' || part.material.name === 'Reflector') part.material = this.headlightLensMaterial;
    });
    if (!parts) this.batchParts(this.group);
    this.addContactShadows(halfTrack, steerCount, pivots);
    const lightZ = parts ? 5.52 : 3.82;
    const lampOffset = parts ? .927 : .963;
    for (const x of [-lampOffset, lampOffset]) {
      const spot = new THREE.SpotLight(0xfffae6, 220, 130, .52, .6, 1.2);
      spot.position.set(x, parts ? 1.226 : 1.813, lightZ);
      spot.target.position.set(x, .1, 45);
      this.group.add(spot, spot.target);
      this.headlights.push(spot);
    }
    const flood = new THREE.SpotLight(0xfff0cc, 130, 60, .85, .7, 1.2);
    flood.position.set(0, parts ? 1.226 : 1.55, lightZ);
    flood.target.position.set(0, 0, 22);
    this.group.add(flood, flood.target);
    this.headlights.push(flood);
  }

  private addContactShadows(halfTrack: number, steerCount: number, pivots: THREE.Group[]): void {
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
    for (const [index, z] of this.axleZ.entries()) {
      for (const side of [-1,1]) {
        const dual = index >= steerCount;
        const shadow = new THREE.Mesh(plane, material);
        shadow.position.set(side*(halfTrack - (dual ? .18 : 0)), .015, z);
        shadow.scale.set(dual ? 1.39 : .76, 1, .78);
        this.group.add(shadow);
        const pivot = pivots[this.suspension.length];
        this.suspension.push({ pivot, shadow, height: pivot.position.y });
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

  public updateWheelVisuals(steerAngle: number, spinDelta: number, pitchError: number, rollError: number, heave: number): void {
    // Cancel sprung-body motion at each contact patch using the controller's road probes.
    for (const { pivot, shadow, height } of this.suspension) {
      const travel = THREE.MathUtils.clamp(heave + pitchError * pivot.position.z - rollError * pivot.position.x, -0.115, 0.115);
      pivot.position.y = height + travel;
      shadow.position.y = 0.015 + travel;
    }
    for (const { pivot, ratio } of this.steeringWheels) {
      pivot.rotation.y = -Math.atan(Math.tan(steerAngle) * ratio);
    }
    for (const wheel of this.rollingWheels) wheel.rotation.x += spinDelta;
  }
}
