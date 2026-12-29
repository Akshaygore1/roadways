import * as THREE from 'three';
import { CONFIG } from '../config';
import type { VehicleKind } from '../data/vehicles';
import type { RoadManager } from '../world/RoadManager';
import { ROADWAY_LAYER } from '../world/Surface';
import type { VehicleModels } from './TrafficModels';
import type { TrafficVehicle } from './TrafficSim';

// Lower left first in fleet-contact.webp. The four car variants occupy consecutive tiles.
const SHADOW_TILE: Record<VehicleKind, number> = { car: 0, auto: 4, motorcycle: 5, bus: 6, truck: 7, tractor: 8 };

interface Batch {
  parts: { near: THREE.InstancedMesh; far: THREE.InstancedMesh; colors: number[] }[];
  headlamps: THREE.InstancedMesh;
  tailLamps: THREE.InstancedMesh;
}

function headlampPatch(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(64, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const across = Math.abs(x - 31.5) / 32, along = (y + 0.5) / 64;
      // Rows run from the far end of the patch to the near end.
      const strength = THREE.MathUtils.smoothstep(1 - across / (1.15 - along * 0.6), 0, 0.8)
        * Math.min(1, (1 - along) * 2.5) * along ** 1.5;
      image.data.set([255, 255, 255, strength * 255], (y * 64 + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  return new THREE.CanvasTexture(canvas);
}

/** Draws every vehicle of a kind together, with simpler models in the distance. */
export class TrafficRenderer {
  private readonly batches: Record<VehicleKind, Batch[]>;
  private readonly meshes: THREE.InstancedMesh[] = [];
  private readonly shadowTiles: THREE.InstancedBufferAttribute;
  private readonly shadows: THREE.InstancedMesh;
  private readonly pools: THREE.InstancedMesh;
  private readonly headlampMaterial = new THREE.MeshBasicMaterial();
  private readonly poolMaterial = new THREE.MeshBasicMaterial({
    color: 0xffe2b0, map: headlampPatch(), transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
  });
  private darkness = 0;
  private readonly tint = new THREE.Color();
  private readonly matrix = new THREE.Matrix4();
  private readonly ground = new THREE.Matrix4();
  private readonly turn = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly lamp = { on: new THREE.Color(3, 0.1, 0.06), off: new THREE.Color() };

  constructor(scene: THREE.Scene, private readonly road: RoadManager, count: number, models: VehicleModels) {
    const tailMaterial = new THREE.MeshBasicMaterial();
    const create = (geometry: THREE.BufferGeometry, material: THREE.Material, tinted = false) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (tinted) mesh.setColorAt(0, this.tint);
      mesh.count = 0;
      // Instances spread along the whole road, so one culling sphere is no use.
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.meshes.push(mesh);
      return mesh;
    };
    const createBody = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
      geometry.setAttribute('motion', new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage));
      const mesh = create(geometry, material, true);
      mesh.receiveShadow = true;
      return mesh;
    };
    this.batches = Object.fromEntries(Object.entries(models).map(([kind, shapes]) => [kind, shapes.map(model => {
      const parts = model.parts.map(({ near, far, material, colors }) => {
        const body = createBody(near, material);
        body.castShadow = true;
        return { near: body, far: createBody(far, material), colors };
      });
      return {
        parts,
        headlamps: create(model.headlamps, this.headlampMaterial),
        tailLamps: create(model.tailLamps, tailMaterial, true)
      };
    })])) as Record<VehicleKind, Batch[]>;

    const sheet = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).rotateY(Math.PI);
    const contact = new THREE.MeshBasicMaterial({
      color: 0x000000, alphaMap: new THREE.TextureLoader().load('/surfaces/fleet-contact.webp'),
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    contact.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute vec2 tile;\n' + shader.vertexShader.replace(
        '#include <uv_vertex>', '#include <uv_vertex>\n vAlphaMapUv = (vAlphaMapUv + tile) / 3.0;'
      );
    };
    this.shadowTiles = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2).setUsage(THREE.DynamicDrawUsage);
    this.shadows = create(sheet.clone().setAttribute('tile', this.shadowTiles), contact);
    this.pools = create(sheet, this.poolMaterial);
    // Flat on the road, so they stay out of the puddle reflections.
    this.shadows.layers.set(ROADWAY_LAYER);
    this.pools.layers.set(ROADWAY_LAYER);
    this.setDarkness(0);
  }

  public setDarkness(darkness: number): void {
    this.darkness = darkness;
    this.headlampMaterial.color.setRGB(1, 0.92, 0.76).multiplyScalar(0.45 + darkness * 3.4);
    this.lamp.off.setRGB(0.32, 0.015, 0.01).multiplyScalar(1 + darkness * 2);
    this.poolMaterial.opacity = CONFIG.traffic.headlampPool * darkness;
  }

  public update(vehicles: readonly TrafficVehicle[], playerMeters: number): void {
    for (const mesh of this.meshes) mesh.count = 0;
    for (const vehicle of vehicles) {
      if (!this.road.getRoadMatrix(vehicle.meters, vehicle.lateral, this.matrix, vehicle.road)) continue;
      const { kind, type, id, direction } = vehicle;
      const drift = Math.atan2(vehicle.lateralSpeed, Math.max(2, vehicle.speed)) * direction;
      this.turn.makeRotationY((direction > 0 ? 0 : Math.PI) + drift);
      this.position.setFromMatrixPosition(this.matrix);
      this.matrix.multiply(this.turn).setPosition(this.position);

      const variant = id % this.batches[kind].length;
      const { parts, headlamps, tailLamps } = this.batches[kind][variant];
      const close = Math.abs(vehicle.meters - playerMeters) < CONFIG.traffic.fullDetailMeters;
      for (const { near, far, colors } of parts) {
        const body = close ? near : far;
        const motion = body.geometry.getAttribute('motion') as THREE.InstancedBufferAttribute;
        motion.setXY(body.count, direction * vehicle.meters, (id * 0.618) % 1);
        body.setColorAt(body.count, this.tint.set(colors[(id * 5 >> 1) % colors.length]));
        body.setMatrixAt(body.count++, this.matrix);
      }
      // By day the lenses in the models show instead.
      const lit = this.darkness > 0;
      if (lit) headlamps.setMatrixAt(headlamps.count++, this.matrix);
      if (lit || vehicle.braking) {
        tailLamps.setColorAt(tailLamps.count, vehicle.braking ? this.lamp.on : this.lamp.off);
        tailLamps.setMatrixAt(tailLamps.count++, this.matrix);
      }
      if (!close) continue;
      const tile = SHADOW_TILE[kind] + variant;
      this.shadowTiles.setXY(this.shadows.count, tile % 3, Math.floor(tile / 3));
      this.ground.copy(this.matrix).scale(this.size.set(type.width + 0.95, 1, type.length + 1.25));
      this.lay(this.shadows, 0.05);
      const { poolMeters } = CONFIG.traffic;
      const ahead = vehicle.meters + direction * (type.length + poolMeters) / 2;
      if (lit && this.road.getRoadMatrix(ahead, vehicle.lateral, this.ground, vehicle.road)) {
        this.position.setFromMatrixPosition(this.ground);
        this.ground.multiply(this.turn).setPosition(this.position).scale(this.size.set(type.width + 2.4, 1, poolMeters));
        this.lay(this.pools, 0.06);
      }
    }
    this.shadowTiles.needsUpdate = true;
    for (const mesh of this.meshes) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      const motion = mesh.geometry.getAttribute('motion');
      if (motion) motion.needsUpdate = true;
    }
  }

  private lay(mesh: THREE.InstancedMesh, height: number): void {
    this.ground.elements[13] += height;
    mesh.setMatrixAt(mesh.count++, this.ground);
  }
}
