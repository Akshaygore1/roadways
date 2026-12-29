import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { surface } from '../world/Surface';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createIndianTruck } from './IndianTruck';
import { createTruckWheel } from './TruckWheel';
import { distantWheel, runningGear } from './Coachwork';
import { Tarpaulin } from './Tarpaulin';
import { fittings, HangingTrim, lens } from './TruckTrim';
import { markCoach, truckWetness, weather, type Finish } from './Weathering';
import { CONFIG } from '../config';

interface TruckParts {
  body: THREE.Group;
  single: THREE.Group;
  dual: THREE.Group;
}

const FINISHES: Record<string, Finish> = {
  Frame: 'metal', Graphite: 'metal', Stainless: 'metal', 'Antique brass': 'metal', 'Satin aluminium': 'metal',
  Gasket: 'matte', Tyre: 'matte', Hemp: 'matte', 'Folded seam': 'matte', rajasthan: 'artwork'
};

/** Drop triangles whose centre fails the test, leaving shared vertices in place. */
function keepTriangles(mesh: THREE.Mesh, keep: (center: THREE.Vector3) => boolean): void {
  const position = mesh.geometry.getAttribute('position');
  const index = mesh.geometry.index!;
  const kept: number[] = [];
  const center = new THREE.Vector3(), corner = new THREE.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    center.set(0, 0, 0);
    for (let k = 0; k < 3; k++) center.add(corner.fromBufferAttribute(position, index.getX(i + k)));
    if (keep(center.divideScalar(3))) kept.push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
  }
  mesh.geometry.setIndex(kept);
}

export class CarModel {
  public readonly group: THREE.Group;
  public readonly wheelRadius: number;
  public readonly hoodZ: number;
  public readonly length: number;
  public readonly seatZ: number;
  public readonly openCab: boolean;
  private suspension: { pivot: THREE.Group; shadow: THREE.Mesh; height: number }[] = [];
  public readonly axleZ: number[];
  private steeringWheels: { pivot: THREE.Group; ratio: number }[] = [];
  public brakeLights: THREE.Mesh[] = [];
  public headlights: THREE.SpotLight[] = [];
  private rollingWheels: THREE.Group[] = [];
  private readonly underbody: THREE.Mesh;
  private readonly beamStrength = { value: 0 };
  private headlightsOn = true;
  private brakeLightMaterial = lens(0xb00d0a, 0xff0a04);
  private readonly tarpaulin: Tarpaulin | null = null;
  private readonly hanging: HangingTrim | null = null;
  private darkness = 0;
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
      const replaced: THREE.Object3D[] = [];
      for (const part of [...body.children]) {
        if (!(part instanceof THREE.Mesh)) continue;
        const { name } = part.material;
        // Tarpaulin.ts and TruckTrim.ts supply the cloth, ropes, tail lamps and rear mudflaps.
        if (name === 'Baked Waxed canvas' || name === 'Brake') replaced.push(part);
        if (name === 'Hemp' || name === 'Folded seam') keepTriangles(part, c => c.y < 2.45 && c.z > -5.01);
        if (name === 'Saffron' || name === 'Ivory') keepTriangles(part, c => c.z > -4.96 || c.y > 1.12);
        if (name === 'Baked Tyre') keepTriangles(part, c => c.z > -4.4);
      }
      body.remove(...replaced);
      const wheelMaterials = new Map<string, THREE.MeshStandardMaterial>();
      scene.traverse(part => {
        if (!(part instanceof THREE.Mesh)) return;
        part.castShadow = part.receiveShadow = true;
        const material = part.material;
        if (material.name.startsWith('Baked ')) material.map = finish;
        const finishName = material.name.replace(/^Baked /, '');
        if (['Bottle enamel', 'Freight orange', 'Sindoor', 'Saffron', 'Ivory', 'Peacock', 'rajasthan'].includes(finishName)) {
          const paint = new THREE.MeshPhysicalMaterial({
            name: material.name, color: material.color, map: material.map, side: material.side,
            vertexColors: material.vertexColors
          });
          paint.roughnessMap = surface('rusty_painted_metal_rough');
          paint.roughness = 0.65;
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
        if (!/lens|fluting|Reflector/.test(finishName)) {
          if (part.parent === body) weather(part.material, FINISHES[finishName] ?? 'paint');
          else {
            // The body and wheels share materials in the GLB but collect dirt differently.
            const source: THREE.MeshStandardMaterial = part.material;
            if (!wheelMaterials.has(source.name)) wheelMaterials.set(source.name, weather(source.clone(), 'wheel'));
            part.material = wheelMaterials.get(source.name)!;
          }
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
    this.length = parts ? truck.length : legacy.length;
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
    if (parts) {
      this.tarpaulin = new Tarpaulin();
      this.hanging = new HangingTrim(this.axleZ[this.axleZ.length - 1]);
      this.group.add(runningGear(this.axleZ), fittings(this.axleZ, this.brakeLightMaterial), this.tarpaulin.group, this.hanging.group);
    }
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
      if (part.name === 'Tail lamp') {
        part.material = this.brakeLightMaterial;
        this.brakeLights.push(part);
      }
      if (part.name === 'Rectangular headlamp lens' || part.material.name === 'Reflector') part.material = this.headlightLensMaterial;
    });
    if (!parts) this.batchParts(this.group);
    this.addContactShadows(halfTrack, steerCount, pivots);
    this.underbody = this.createUnderbodyShadow(parts ? 11 : 8.4);
    this.group.add(this.underbody);
    const lightZ = parts ? 5.52 : 3.82;
    const lampOffset = parts ? .927 : .963;
    for (const x of [-lampOffset, lampOffset]) {
      const spot = new THREE.SpotLight(0xfffae6, 220, 130, .52, .6, 1.2);
      spot.position.set(x, parts ? 1.226 : 1.813, lightZ);
      spot.target.position.set(x, .1, 45);
      this.group.add(spot, spot.target);
      spot.add(this.createBeam());
      this.headlights.push(spot);
    }
    const flood = new THREE.SpotLight(0xfff0cc, 130, 60, .85, .7, 1.2);
    flood.position.set(0, parts ? 1.226 : 1.55, lightZ);
    flood.target.position.set(0, 0, 22);
    this.group.add(flood, flood.target);
    this.headlights.push(flood);
  }

  /** Soft occlusion between the chassis and the road. */
  private createUnderbodyShadow(length: number): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(64, 128);
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 64; x++) {
        const side = THREE.MathUtils.smoothstep(Math.min(x, 63 - x) / 64, 0, 0.3);
        const end = THREE.MathUtils.smoothstep(Math.min(y, 127 - y) / 128, 0, 0.14);
        image.data[(y * 64 + x) * 4 + 3] = 205 * side * end;
      }
    }
    ctx.putImageData(image, 0, 0);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.5, length + 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false })
    );
    shadow.renderOrder = -1;
    return shadow;
  }

  /** Visible light in dust, mist and rain ahead of one headlamp. */
  private createBeam(): THREE.Mesh {
    const length = 26;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 3.6, length, 28, 1, true).translate(0, -length / 2, 0).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: { strength: this.beamStrength },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          varying float reach;
          varying vec3 facing, eye;
          void main() {
            reach = position.z / ${length.toFixed(1)};
            facing = normalMatrix * normal;
            vec4 view = modelViewMatrix * vec4(position, 1.0);
            eye = -view.xyz;
            gl_Position = projectionMatrix * view;
          }`,
        fragmentShader: `
          uniform float strength;
          varying float reach;
          varying vec3 facing, eye;
          void main() {
            float core = pow(abs(dot(normalize(facing), normalize(eye))), 2.0);
            float near = smoothstep(0.5, 4.0, length(eye));
            float glow = strength * 0.42 * core * near * pow(1.0 - reach, 2.0);
            gl_FragColor = vec4(vec3(1.0, 0.93, 0.78) * glow, 1.0);
          }`
      })
    );
    beam.rotation.x = 0.025;
    return beam;
  }

  /** Call once every fixed and hinged part is attached. */
  public finishWeathering(): void {
    markCoach(this.group);
  }

  public setWet(wet: boolean): void {
    truckWetness.value = wet ? 1 : 0;
  }

  public updateLooseParts(delta: number, forward: number, sideways: number, bump: number, speed: number): void {
    this.tarpaulin?.update(delta, speed);
    this.hanging?.update(delta, forward, sideways, bump, speed);
  }

  /** Daylight drowns out the lamps. Beams only show as the sky darkens. */
  public setDarkness(darkness: number): void {
    this.beamStrength.value = this.darkness = darkness;
    this.headlights.forEach((light, i) => {
      light.intensity = (i < 2 ? 220 : 130) * THREE.MathUtils.lerp(0.12, 1, darkness);
    });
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
    const running = this.headlightsOn ? THREE.MathUtils.lerp(0.35, 2.2, this.darkness) : 0;
    this.brakeLightMaterial.emissiveIntensity = isBraking ? 6 : running;
  }

  public setHeadlightsEnabled(enabled: boolean): void {
    this.headlightsOn = enabled;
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
    this.underbody.position.y = 0.07 + heave;
    this.underbody.rotation.set(-pitchError, 0, -rollError);
    for (const { pivot, ratio } of this.steeringWheels) {
      pivot.rotation.y = -Math.atan(Math.tan(steerAngle) * ratio);
    }
    for (const wheel of this.rollingWheels) wheel.rotation.x += spinDelta;
  }
}
