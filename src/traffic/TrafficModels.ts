import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { VehicleKind } from '../data/vehicles';
import { arches, CHROME, curve, GLASS, Kit, PAINT, PLASTIC, RUBBER, surface, type Triple } from './TrafficKit';
import { createTrafficMaterial, drawSheet } from './TrafficMaterial';

/** Geometry that shares one material. The far version replaces the near one in the distance. */
export interface VehiclePart {
  near: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
  material: THREE.Material;
  colors: number[];              // paint or clothing, one picked per vehicle
}

export interface VehicleModel {
  parts: VehiclePart[];
  headlamps: THREE.BufferGeometry;
  tailLamps: THREE.BufferGeometry;
}

export type VehicleModels = Record<VehicleKind, VehicleModel[]>;

const YELLOW = surface(0xa87408, 0.5, 0, 0.3);
const IRON = surface(0x2b2826, 0.75, 0.3);
const WHITE = surface(0xffffff, 0.6);
const SIDES = [-1, 1];
const PAINTS = [0xc9cac7, 0x7d8285, 0x6e0f0f, 0x123052, 0x141517, 0x5e5340];
const CLOTHES = [0xb9b2a0, 0x4f6f86, 0x7a4a2c, 0x5d6b4a, 0x8a8f94, 0x6b2430];

/** Three-wheeled auto-rickshaw with open sides, a vinyl hood and a driver. */
function auto(kit: Kit): void {
  const vinyl = surface(0xb27a08, 0.78);
  const bottom = arches(0.26, [-0.9], 0.23, 0.3);
  const top = curve([[-1.3, 0.9], [-0.42, 0.92], [-0.34, 0.4], [0.62, 0.4], [0.76, 0.86], [1.02, 0.96], [1.18, 0.84], [1.3, 0.66]]);
  const wide = curve([[-1.3, 0.62], [-0.3, 0.655], [0.4, 0.62], [0.9, 0.47], [1.3, 0.24]]);
  kit.body([-1.32, 1.3], z => {
    const w = wide(z), b = bottom(z), h = Math.max(0.05, top(z) - b);
    return [[0.95 * w, b], [w, b + 0.3 * h], [w, b + 0.75 * h], [0.96 * w, b + 0.93 * h], [0.86 * w, b + h], [0, b + h + 0.03]];
  }, (z, column) => column === 4 && z > -0.36 && z < 0.66 ? RUBBER : PAINT, { step: 0.05, dome: 0.1, middle: 0.62 });

  const hood = curve([[-1.34, 1.42], [-1.15, 1.7], [-0.4, 1.77], [0.5, 1.74], [0.86, 1.6]]);
  const curtain = curve([[-1.34, 0.9], [-0.86, 0.92], [-0.72, 1.4], [0.86, 1.54]]);
  kit.body([-1.34, 0.86], z => {
    const y = hood(z), low = Math.min(curtain(z), y - 0.05);
    return [[0.64, low], [0.64, y - 0.14 * Math.min(1, y - low)], [0.6, y - 0.05 * Math.min(1, y - low)], [0.48, y], [0, y + 0.03]];
  }, () => vinyl, { step: 0.07, dome: 0.03, middle: 1.3 });

  kit.box(surface(0x35231c, 0.75), [1.08, 0.13, 0.46], [0, 0.6, -0.66], 0.05);
  kit.box(surface(0x35231c, 0.75), [1.08, 0.5, 0.12], [0, 0.95, -0.93], 0.05);
  kit.box(surface(0x35231c, 0.75), [0.5, 0.14, 0.36], [0, 0.66, 0.02], 0.05);
  kit.wheel(0.23, 0.11, 0, 1.02);
  for (const x of SIDES) {
    kit.wheel(0.23, 0.12, x * 0.56, -0.9);
    kit.rod(IRON, [x * 0.45, 0.88, 0.94], [x * 0.56, 1.62, 0.72], 0.02);
    kit.rod(IRON, [x * 0.63, 0.88, -0.4], [x * 0.62, 1.6, -0.36], 0.018);
  }
  if (!kit.fine) return;
  kit.ball(CHROME, [0.105, 0.105, 0.06], [0, 0.8, 1.205]);
  kit.rod(IRON, [-0.56, 1.62, 0.72], [0.56, 1.62, 0.72], 0.02);
  kit.rod(IRON, [-0.44, 0.92, 0.95], [0.44, 0.92, 0.95], 0.018);
  kit.rod(PLASTIC, [0.05, 1.6, 0.74], [-0.1, 1.2, 0.86], 0.008);
  kit.rod(PLASTIC, [-0.3, 1.04, 0.54], [0.3, 1.04, 0.54], 0.018);
  kit.rod(IRON, [0, 1.04, 0.54], [0, 0.6, 0.86], 0.03);
  // Split rubber surround and a single wiper on the sloping windscreen.
  kit.panel(GLASS, [0.89, 0.71], [0, 1.235, 0.779], { tilt: -0.48 });
  kit.rod(RUBBER, [-0.45, 0.92, 0.955], [0.45, 0.92, 0.955], 0.018);
  kit.rod(RUBBER, [-0.44, 1.55, 0.625], [0.44, 1.55, 0.625], 0.018);
  kit.rod(PLASTIC, [0, 0.92, 0.977], [0.21, 1.15, 0.855], 0.009);
  kit.rod(RUBBER, [0.07, 1.07, 0.895], [0.35, 1.23, 0.812], 0.014);
  kit.panel(GLASS, [0.6, 0.2], [0, 1.26, -1.347], { turn: Math.PI });
  kit.panel(WHITE, [0.8, 0.13], [0, 1.05, -1.348], { turn: Math.PI, region: 'autoTail' });
  kit.panel(WHITE, [0.3, 0.15], [0, 0.6, -1.328], { turn: Math.PI, region: 'yellowPlate' });
  kit.box(IRON, [1.2, 0.05, 0.05], [0, 0.34, -1.33], 0.015);
  kit.box(IRON, [0.14, 0.03, 0.42], [0, 0.49, 1.08], 0.014, -0.1);
  for (const x of SIDES) {
    kit.box(RUBBER, [0.26, 0.24, 0.025], [x * 0.56, 0.25, -1.17]);
    kit.box(PLASTIC, [0.13, 0.21, 0.055], [x * 0.53, 0.74, -1.29], 0.018);
    kit.box(surface(0xb12612, 0.22, 0, 0.8), [0.09, 0.13, 0.02], [x * 0.53, 0.73, -1.32], 0.009);
    kit.rod(PLASTIC, [x * 0.5, 1.15, 0.86], [x * 0.7, 1.2, 0.86], 0.009);
    kit.ball(PLASTIC, [0.06, 0.08, 0.02], [x * 0.71, 1.2, 0.86]);
    kit.box(YELLOW, [0.015, 0.05, 0.8], [x * 0.655, 0.7, -0.8]);
  }
}

/** Two-wheeled farm trolley heaped with hay, behind the tractor. */
function trolley(kit: Kit): void {
  const blue = surface(0x1a3350, 0.6, 0, 0.3);
  for (const x of SIDES) {
    kit.wheel(0.42, 0.24, x * 0.82, -1.9);
    kit.box(blue, [0.05, 0.62, 3.1], [x * 0.97, 1.22, -1.72], 0.015);
  }
  kit.box(blue, [1.98, 0.12, 3.1], [0, 0.88, -1.72], 0.02);
  for (const z of [-3.26, -0.18]) kit.box(blue, [1.98, 0.62, 0.05], [0, 1.22, z], 0.015);
  kit.rod(IRON, [0, 0.82, -0.2], [0, 0.62, 0.85], 0.05);
  kit.rod(IRON, [-0.82, 0.42, -1.9], [0.82, 0.42, -1.9], 0.05);
  const rows = kit.fine ? 26 : 7, columns = kit.fine ? 18 : 7;
  kit.skin(Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: columns + 1 }, (_, j): Triple => {
    const z = i / rows * 2 - 1, x = 1 - j / columns * 2;
    const heap = 0.92 * Math.sqrt(Math.max(0, (1 - z ** 4) * (1 - Math.abs(x) ** 3)));
    const tuft = 0.05 * Math.sin(i * 2.4 + j * 1.7) + 0.04 * Math.sin(i * 5.1 - j * 3.3);
    return [x * (0.94 + 0.1 * Math.sqrt(heap)) , 1.42 + heap + tuft * heap, -1.72 + z * 1.52];
  })), WHITE, 'hay');
  if (!kit.fine) return;
  kit.panel(WHITE, [0.36, 0.16], [0, 1.2, -3.292], { turn: Math.PI, region: 'yellowPlate' });
  kit.panel(WHITE, [1.9, 0.08], [0, 0.88, -3.274], { turn: Math.PI, region: 'stripes' });
  for (const x of SIDES) {
    kit.box(RUBBER, [0.32, 0.52, 0.035], [x * 0.82, 0.56, -2.41]);
    kit.box(blue, [0.07, 0.62, 0.05], [x * 0.71, 1.22, -3.3], 0.01);
    kit.rod(IRON, [x * 0.59, 0.95, -3.33], [x * 0.83, 0.95, -3.33], 0.033);
    kit.box(IRON, [0.15, 0.06, 0.055], [x * 0.71, 1.45, -3.34], 0.009);
  }
  for (const x of SIDES) for (let i = 0; i < 6; i++) kit.box(blue, [0.05, 0.62, 0.06], [x * 1.005, 1.22, -3.2 + i * 0.592], 0.012);
}

function build(draw: (kit: Kit) => void, material: THREE.Material, colors: number[]): VehiclePart {
  const near = new Kit(true), far = new Kit(false);
  draw(near);
  draw(far);
  return { near: near.build(), far: far.build(), material, colors };
}

/** A lamp on each side, or a single one when x is 0. The radii are those of the lens. */
function lamps([x, y, z]: Triple, radii: Triple): THREE.BufferGeometry {
  const kit = new Kit(false);
  for (const side of x ? SIDES : [1]) kit.ball(WHITE, radii, [side * x, y, z]);
  return kit.build();
}

/** Loads the converted models described in models/visual-assets.md. */
export async function loadVehicleModels(lacquer: boolean): Promise<VehicleModels> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const load = async (name: string): Promise<(colors?: number[], place?: THREE.Matrix4) => VehiclePart> => {
    const { scene } = await loader.loadAsync(`/models/traffic/${name}.glb`);
    const mesh = (lod: string) => scene.getObjectByName(lod) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    const material = createTrafficMaterial(mesh('near').material.map!, lacquer);
    return (colors = [0xffffff], place = new THREE.Matrix4()) => {
      const [near, far] = ['near', 'far'].map(lod => {
        const geometry = mesh(lod).geometry.clone().applyMatrix4(place);
        geometry.setAttribute('finish', geometry.getAttribute('_finish'));
        const pivot = geometry.getAttribute('_pivot').clone() as THREE.BufferAttribute;
        for (let i = 0; i < pivot.count; i++) if (pivot.getZ(i) !== 0) pivot.setY(i, pivot.getY(i) + place.elements[14]);
        geometry.setAttribute('pivot', pivot);
        return geometry.deleteAttribute('_finish').deleteAttribute('_pivot');
      });
      return { near, far, material, colors };
    };
  };
  const [saloon, hatchback, mpv, ambassador, motorcycle, bus, truck, tractor, rider, driver, passenger] = await Promise.all([
    'saloon', 'hatchback', 'mpv', 'ambassador', 'motorcycle', 'bus', 'truck', 'tractor', 'rider', 'driver', 'passenger'
  ].map(load));
  const sheet = createTrafficMaterial(drawSheet(), lacquer, true);
  // People are posed around the hips.
  const seat = (x: number, y: number, z: number, size = 1) => new THREE.Matrix4().makeScale(size, size, size).setPosition(x, y, z);

  return {
    car: [
      { parts: [hatchback(PAINTS)], headlamps: lamps([0.55, 0.73, 1.85], [0.11, 0.05, 0.05]), tailLamps: lamps([0.66, 0.87, -1.83], [0.11, 0.045, 0.05]) },
      { parts: [saloon(PAINTS)], headlamps: lamps([0.52, 0.6, 1.93], [0.1, 0.04, 0.05]), tailLamps: lamps([0.6, 0.8, -1.93], [0.11, 0.05, 0.05]) },
      { parts: [ambassador([0xd2cfc4, 0x111213, 0xd2cfc4, 0x3a4a3a])], headlamps: lamps([0.7, 0.8, 2.02], [0.09, 0.09, 0.03]), tailLamps: lamps([0.8, 0.9, -2.04], [0.04, 0.07, 0.03]) },
      { parts: [mpv(PAINTS)], headlamps: lamps([0.58, 0.69, 1.89], [0.09, 0.06, 0.05]), tailLamps: lamps([0.74, 0.84, -1.91], [0.04, 0.09, 0.04]) }
    ],
    auto: [{
      parts: [
        build(auto, sheet, [0x0c4a24, 0x0b0c0c, 0x0c4a24]),
        driver([0x7d6c42], seat(0, 0.84, -0.12, 0.88)),
        passenger(CLOTHES, seat(0.24, 0.8, -0.72, 0.88))
      ],
      headlamps: lamps([0, 0.8, 1.235], [0.085, 0.085, 0.05]), tailLamps: lamps([0.53, 0.74, -1.31], [0.045, 0.08, 0.03])
    }],
    motorcycle: [{
      parts: [motorcycle(), rider(CLOTHES, seat(0, 0.9, -0.24))],
      headlamps: lamps([0, 0.92, 0.78], [0.08, 0.05, 0.04]), tailLamps: lamps([0, 1, -0.9], [0.07, 0.025, 0.03])
    }],
    bus: [{
      parts: [bus([0x8c120d, 0x0e4a2c, 0x123c78, 0xa84a08])],
      headlamps: lamps([0.78, 0.82, 5.16], [0.13, 0.08, 0.05]), tailLamps: lamps([0.85, 0.95, -5.12], [0.12, 0.07, 0.05])
    }],
    truck: [{ parts: [truck()], headlamps: lamps([0.85, 1.05, 4.2], [0.1, 0.1, 0.05]), tailLamps: lamps([0.96, 0.99, -3.98], [0.16, 0.06, 0.04]) }],
    tractor: [{
      parts: [tractor([0xffffff], seat(0, 0, 1.65)), build(trolley, sheet, [0xffffff]), driver(CLOTHES, seat(0, 1.45, 1.15, 0.95))],
      headlamps: lamps([0.16, 1.35, 3.29], [0.06, 0.06, 0.03]), tailLamps: lamps([0.85, 0.92, -3.3], [0.06, 0.06, 0.03])
    }]
  };
}
