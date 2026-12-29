import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { randomSequence } from '../core/Random';
import { CONFIG } from '../config';
import type { Boards, Place } from './HighwaySigns';
import { MAIN, stopMeters, type RoadLayout, type Stop } from './RoadLayout';
import { shoulderEdge, type RoadProfile } from './RoadProfile';
import { getDistanceFromPlotCore, type RoadsideBusinessSite } from './RoadsidePlot';
import { box, lettering, matte } from './RoadStopModels';
import type { RoadSample } from './SplineChunk';

// Shared by every chunk, so never disposed with one.
const concrete = new THREE.MeshStandardMaterial({ color: 0x9d9789, roughness: 0.93, side: THREE.DoubleSide });
const lining = new THREE.MeshStandardMaterial({ color: 0x8b8577, roughness: 0.9, side: THREE.DoubleSide });
const lampGlow = new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffc070, emissiveIntensity: 3.2 });
const hillside = new THREE.MeshStandardMaterial({ color: 0x5f6340, roughness: 1, side: THREE.DoubleSide });

const LOCAL_NAMES: Record<string, string> = {
  'Navi Mumbai Port': 'नवी मुंबई', 'Talegaon Warehouse': 'तळेगाव', 'Chakan Motor Works': 'चाकण', 'Pune Market Yard': 'पुणे'
};
const shortName = (name: string): string => name.replace(/ (Port|Warehouse|Motor Works|Market Yard)$/, '');

/** Text for signs along a hand-drawn road. The endless road returns null and keeps its own towns. */
export function roadBoards(layout: RoadLayout, meters: number, road: number): Boards | null {
  if (!layout.limits) return null;
  const depots = layout.depots(meters);
  const places: Place[] = depots
    .map(stop => ({ stop, ahead: stopMeters(stop.chunk) - meters }))
    .filter(({ ahead }) => ahead > 0)
    .sort((a, b) => a.ahead - b.ahead)
    .slice(0, 2)
    .map(({ stop, ahead }) => ({
      local: LOCAL_NAMES[stop.name] ?? '', english: shortName(stop.name),
      km: Math.ceil(ahead * CONFIG.jobs.distanceScale / 1000)
    }));
  if (places.length === 0) places.push({ local: 'पुणे', english: 'Pune', km: 0 });
  const chunk = Math.floor(meters / CONFIG.road.chunkLength);
  const branch = layout.branches.find(({ from, to }) => chunk === from - 1 || chunk === to);
  const reverse = chunk === branch?.to;
  const terminal = branch && depots.filter(stop => stop.road === MAIN)
    .sort((a, b) => reverse ? a.chunk - b.chunk : b.chunk - a.chunk)[0];
  return {
    route: layout.routeName, limit: layout.profileAt(meters, road).speedLimitKmh, places,
    fork: branch && { branch: branch.name, ahead: terminal ? shortName(terminal.name) : layout.routeName, right: reverse }
  };
}

/** Sweeps a cross-section of [lateral, height] points along the road. */
function sweep(samples: readonly RoadSample[], section: readonly [number, number][]): THREE.BufferGeometry {
  const positions: number[] = [], indices: number[] = [];
  const point = new THREE.Vector3();
  samples.forEach((sample, row) => section.forEach(([lateral, height], i) => {
    point.copy(sample.point).addScaledVector(sample.binormal, lateral).addScaledVector(sample.normal, height);
    positions.push(point.x, point.y, point.z);
    if (row === 0 || i === 0) return;
    const a = row * section.length + i, b = a - section.length;
    indices.push(b - 1, a - 1, a, b - 1, a, b);
  }));
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const solid = (geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

function dividerFinish(): THREE.MeshStandardMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const random = randomSequence(48);
  ctx.fillStyle = '#b8b4a7';
  ctx.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 4; i++) {
    const x = i * 256;
    ctx.fillStyle = i % 2 ? '#303031' : '#e4ddc6';
    ctx.fillRect(x, 48, 256, 208);
    ctx.fillStyle = '#26232288';
    ctx.fillRect(x, 0, 4, 256);
    for (const y of [76, 151]) {
      for (const dx of [38, 218]) ctx.fillRect(x + dx, y, 5, 6);
    }
  }
  for (let i = 0; i < 3500; i++) {
    ctx.fillStyle = i % 2 ? '#52362414' : '#ddd5c415';
    ctx.fillRect(random() * 1024, random() * 256, random() * 6, random() ** 4 * 62);
  }
  const stain = ctx.createLinearGradient(0, 144, 0, 256);
  stain.addColorStop(0, '#66453000');
  stain.addColorStop(1, '#533728cf');
  ctx.fillStyle = stain;
  ctx.fillRect(0, 144, 1024, 112);
  ctx.fillStyle = '#292725';
  ctx.fillRect(10, 9, 32, 28);
  ctx.fillStyle = '#ffb51b';
  ctx.fillRect(14, 13, 24, 20);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.87 });
}

const divider = dividerFinish();

export function medianBarrier(samples: readonly RoadSample[]): THREE.Mesh {
  const section: [number, number][] = [
    [-0.32, 0], [-0.3, 0.1], [-0.13, 0.36], [-0.1, 0.87], [-0.07, 0.9],
    [0.07, 0.9], [0.1, 0.87], [0.13, 0.36], [0.3, 0.1], [0.32, 0]
  ];
  const geometry = sweep(samples, section);
  // Close the exposed ends at breaks in the divider.
  const indices = Array.from(geometry.getIndex()!.array);
  for (const end of [0, (samples.length - 1) * section.length]) {
    for (let i = 0; i < section.length / 2 - 1; i++) {
      const a = end + i, b = end + section.length - 1 - i;
      indices.push(a, b, a + 1, b, b - 1, a + 1);
    }
  }
  geometry.setIndex(indices);
  const uv: number[] = [];
  for (const sample of samples) {
    for (const [, height] of section) uv.push(sample.meters / 5, height / 0.9);
  }
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return solid(geometry, divider);
}

const TUNNEL_HEIGHT = 7.2;

/** Lined tube with lamps, buried in the hill above it. Portals close the open ends. */
export function tunnel(samples: readonly RoadSample[], profile: RoadProfile, entry: boolean, exit: boolean): THREE.Group {
  const group = new THREE.Group();
  const half = shoulderEdge(profile) + 0.35;
  const arch: [number, number][] = [[-half, -1]];
  for (let i = 0; i <= 12; i++) {
    const angle = Math.PI * (1 - i / 12);
    arch.push([Math.cos(angle) * half, 3 + Math.sin(angle) * (TUNNEL_HEIGHT - 3)]);
  }
  arch.push([half, -1]);
  group.add(solid(sweep(samples, arch), lining));

  // Rough ground over the top, meeting the cut slopes either side.
  const cover: [number, number][] = [
    [-46, -9], [-34, 4], [-24, 8.4], [-14, 10.6], [-6, 11.8], [0, 12.2], [6, 11.6], [14, 10.8], [24, 8.8], [34, 4], [46, -9]
  ];
  group.add(solid(sweep(samples, cover), hillside));

  const lamps: THREE.BufferGeometry[] = [];
  const matrix = new THREE.Matrix4();
  for (let i = 2; i < samples.length; i += 5) {
    const { point, binormal, normal, tangent } = samples[i];
    for (const side of [-1, 1]) {
      const position = point.clone().addScaledVector(binormal, side * 3.2).addScaledVector(normal, TUNNEL_HEIGHT - 0.95);
      lamps.push(new THREE.BoxGeometry(0.34, 0.1, 1.5).applyMatrix4(matrix.makeBasis(binormal, normal, tangent).setPosition(position)));
    }
  }
  group.add(new THREE.Mesh(mergeGeometries(lamps), lampGlow));

  for (const [open, sample] of [[entry, samples[0]], [exit, samples[samples.length - 1]]] as const) {
    if (!open) continue;
    const face = new THREE.Shape();
    face.moveTo(-26, -4).lineTo(26, -4).lineTo(26, 9).lineTo(13, 12.6).lineTo(-13, 12.6).lineTo(-26, 9).closePath();
    const hole = new THREE.Path();
    hole.moveTo(-half, -4);
    for (const [x, y] of arch.slice(1, -1)) hole.lineTo(x, y);
    hole.lineTo(half, -4).closePath();
    face.holes.push(hole);
    const portal = solid(new THREE.ExtrudeGeometry(face, { depth: 0.7, bevelEnabled: false }).translate(0, 0, -0.35), concrete);
    portal.position.copy(sample.point);
    portal.rotation.y = Math.atan2(sample.tangent.x, sample.tangent.z);
    group.add(portal);
  }
  return group;
}

/** Rows of windows, some lit, on plaster stained by the monsoon. */
function facade(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 768;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(3, 3);
  const random = randomSequence(26);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 90; i++) {
    ctx.fillStyle = `rgba(70, 62, 50, ${random() * 0.1})`;
    ctx.fillRect(random() * 256, random() * 100, 3 + random() * 12, 60 + random() * 120);
  }
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      const x = column * 64 + 14, y = row * 64 + 14;
      // Concrete chajjas cast a deep reveal over sliding windows and security grilles.
      const stain = ctx.createLinearGradient(x, y + 32, x, y + 51);
      stain.addColorStop(0, 'rgba(52,48,38,0.38)');
      stain.addColorStop(1, 'rgba(52,48,38,0)');
      ctx.fillStyle = stain;
      ctx.fillRect(x - 3, y + 32, 42, 19);
      ctx.fillStyle = '#938d80';
      ctx.fillRect(x - 2, y - 2, 40, 36);
      ctx.fillStyle = '#29302f';
      ctx.fillRect(x, y, 36, 32);
      const glass = ctx.createLinearGradient(x, y, x, y + 31);
      glass.addColorStop(0, '#1c272c');
      glass.addColorStop(1, random() < 0.25 ? '#c0ab84' : '#67808a');
      ctx.fillStyle = glass;
      ctx.fillRect(x + 1, y + 1, 34, 30);
      if (random() < 0.55) {
        ctx.fillStyle = random() < 0.5 ? '#999987' : '#867464';
        ctx.fillRect(x + 1, y + 1, 4 + random() * 11, 30);
      }
      ctx.fillStyle = '#c2beb0';
      ctx.fillRect(x + 17, y, 1.5, 32);
      ctx.fillRect(x, y + 6, 36, 1);
      ctx.fillStyle = '#383934';
      for (let k = 0; k < 7; k++) ctx.fillRect(x + 3 + 5 * k, y + 7, 0.48, 25);
      ctx.fillRect(x, y + 20, 36, 0.6);
      ctx.fillStyle = 'rgba(35,30,26,0.38)';
      ctx.fillRect(x - 4, y - 3, 44, 8);
      ctx.fillStyle = '#dedad0';
      ctx.fillRect(x - 5, y - 5, 46, 2);
      ctx.fillRect(x - 3, y + 32, 42, 1.6);
      if (random() < 0.32) {
        ctx.fillStyle = '#635e54';
        ctx.fillRect(x + 22, y + 35, 15, 9);
        ctx.fillStyle = '#d2cec1';
        ctx.fillRect(x + 21, y + 34, 15, 9);
        ctx.fillStyle = '#666a65';
        ctx.beginPath();
        ctx.arc(x + 26, y + 38.5, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

const block = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const plaster = new THREE.MeshStandardMaterial({ map: facade(), roughness: 0.9 });
// Windows keep their size however large the instance is.
plaster.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
    #include <uv_vertex>
    vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    vec2 bays = floor(vec2(abs(normal.x) > 0.5 ? size.z : size.x, size.y) / 3.2 + 0.5);
    vMapUv = abs(normal.y) > 0.5 ? vec2(0.02) : uv * bays / 4.0;
  `);
};
const PLASTERS = [0xd9c7a2, 0xc9b9a6, 0xb9c4c0, 0xd8b59a, 0xcfcabd, 0xa9b7bf, 0xd4a98a];

// Shared across blocks. A ribbed black water tank stands beside the stair enclosure.
const roofTank = mergeGeometries([
  new THREE.CylinderGeometry(0.78, 0.78, 1.32, 12).translate(0, 0.66, 0),
  new THREE.CylinderGeometry(0.48, 0.78, 0.22, 12).translate(0, 1.43, 0),
  new THREE.CylinderGeometry(0.39, 0.39, 0.09, 12).translate(0, 1.585, 0),
  ...[0.18, 0.61, 1.12].map(y => new THREE.CylinderGeometry(0.81, 0.81, 0.065, 12).translate(0, y, 0))
]);
const tankMaterial = matte(0x25282a);

/** Street front for the city edges. */
export function cityBlocks(
  chunk: number, samples: readonly RoadSample[], edge: number,
  heightAt: (point: THREE.Vector3, sample: RoadSample, lateral: number) => number, site: RoadsideBusinessSite | null
): THREE.Group {
  const random = randomSequence(chunk * 31 + 7);
  const matrices: THREE.Matrix4[] = [];
  const slabs: THREE.Matrix4[] = [], tanks: THREE.Matrix4[] = [];
  const detail = randomSequence(chunk * 113 + 23);
  const point = new THREE.Vector3(), scale = new THREE.Vector3();
  for (const side of [-1, 1]) {
    for (const row of [0, 1]) {
      for (let i = 3; i < samples.length - 3;) {
        const width = 9 + random() * 11, depth = 9 + random() * 8;
        const sample = samples[Math.min(samples.length - 1, i + 2)];
        const lateral = side * (edge + 11 + row * 24 + depth / 2 + random() * 5);
        point.copy(sample.point).addScaledVector(sample.binormal, lateral);
        point.y = heightAt(point, sample, lateral) - 1.5;
        i += Math.ceil((width + 2 + random() * 6) / (CONFIG.road.chunkLength / (samples.length - 1)));
        if (random() < 0.14 || (site && getDistanceFromPlotCore(site, point.x, point.z) < 13)) continue;
        const floors = 2 + Math.floor(random() ** 2 * (row ? 10 : 5));
        const height = floors * 3.2;
        const turn = new THREE.Quaternion().setFromAxisAngle(THREE.Object3D.DEFAULT_UP, Math.atan2(sample.tangent.x, sample.tangent.z));
        const frame = new THREE.Matrix4().makeRotationFromQuaternion(turn).setPosition(point);
        const place = (x: number, y: number, z: number) => frame.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));
        matrices.push(frame.clone().scale(scale.set(depth, height, width)));
        slabs.push(place(0, height, 0).scale(scale.set(depth + 0.55, 0.24, width + 0.55)));
        const offset = (detail() - 0.5) * (width - 6);
        slabs.push(place(0, height + 0.24, offset).scale(scale.set(3.2, 2.35, 2.8)));
        if (detail() < 0.8) tanks.push(place(side * 2.65, height + 0.24, offset));
        if (row === 0) {
          const projection = detail() < 0.5 ? 0.62 : 1.13;
          for (let floor = 1; floor <= floors; floor++) {
            slabs.push(place(-side * depth / 2, floor * 3.2 - 0.48, 0).scale(scale.set(projection * 2, 0.14, width)));
          }
        }
      }
    }
  }
  const group = new THREE.Group();
  const instances = (geometry: THREE.BufferGeometry, material: THREE.Material, transforms: THREE.Matrix4[]) => {
    const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
    transforms.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  };
  const mesh = instances(block, plaster, matrices);
  instances(block, concrete, slabs);
  instances(roofTank, tankMaterial, tanks);
  const color = new THREE.Color();
  matrices.forEach((_, i) => {
    mesh.setColorAt(i, color.setHex(PLASTERS[Math.floor(random() * PLASTERS.length)]).multiplyScalar(0.75 + random() * 0.3));
  });
  return group;
}

/** Gantry over the road with a booth on each shoulder. */
export function createCheckpoint(profile: RoadProfile, name: string): THREE.Group {
  const group = new THREE.Group();
  const post = shoulderEdge(profile) + 0.4, booth = shoulderEdge(profile) - 1;
  const steel = matte(0x8b9094, 0.6), panel = matte(0x1f3d2a), wall = matte(0xd8d2c2);
  for (const side of [-1, 1]) {
    box(group, [0.35, 9, 0.35], [side * post, 3, 0], steel);
    box(group, [1.4, 2.6, 2.4], [side * booth, 1.2, 0], wall);
    box(group, [1.7, 0.16, 2.9], [side * booth, 2.6, 0], panel);
    box(group, [0.5, 0.02, 5], [side * (booth - 1.6), 0.05, 0], matte(0xffc21a));
  }
  box(group, [post * 2 + 0.4, 0.35, 0.35], [0, 7.2, 0], steel);
  box(group, [11, 2, 0.2], [0, 7.3, 0], panel);
  for (const back of [false, true]) {
    const face = new THREE.Group();
    lettering(face, name, '#ffffff', 10, 0.85, [0, 7.75, 0.12]);
    lettering(face, `All trucks slow to ${CONFIG.checkpoints.speedKmh}`, '#ffd45e', 10, 0.7, [0, 6.8, 0.12]);
    if (back) face.rotation.y = Math.PI;
    group.add(face);
  }
  return group;
}

/** Rails across the road. LevelCrossing adds the moving gates and the train. */
export function createCrossing(profile: RoadProfile): THREE.Group {
  const group = new THREE.Group();
  const rail = matte(0x6b5d50, 0.6), sleeper = matte(0x4a4138), ballast = matte(0x6f675b), deck = matte(0x57514a);
  const width = profile.width + 1;
  box(group, [width, 0.1, 5], [0, 0.045, 0], deck);
  for (const side of [-1, 1]) {
    box(group, [70, 0.5, 4.4], [side * (width / 2 + 35), -0.3, 0], ballast);
    for (let i = 0; i < 46; i++) box(group, [0.25, 0.14, 2.7], [side * (width / 2 + 0.8 + i * 1.5), 0, 0], sleeper);
  }
  for (const z of [-0.84, 0.84]) box(group, [140 + width, 0.14, 0.08], [0, 0.09, z], rail);
  return group;
}

/** Container stacks, sheds, chimneys or market arcades. Local +Z faces the road. */
export function createNamedDepot(stop: Stop): THREE.Group {
  const group = new THREE.Group();
  const { plotWidth, plotDepth } = CONFIG.roadside.depot;
  box(group, [plotWidth, 0.12, plotDepth], [0, -0.03, 0], matte(0x9a8874));
  const random = randomSequence(stop.chunk);
  let signHeight = 6.4;
  if (stop.look === 'port') {
    const colors = [0x9c3a22, 0x1f5a7a, 0x2f6b43, 0xb98a1e, 0x6a6f74].map(color => matte(color, 0.3));
    for (let x = 0; x < 2; x++) for (let z = 0; z < 2; z++) for (let y = 0; y < 2 + Math.floor(random() * 2); y++) {
      box(group, [6.1, 2.55, 2.44], [-3.4 + x * 6.8, 1.3 + y * 2.6, -4.4 + z * 3], colors[Math.floor(random() * colors.length)]);
    }
    const crane = matte(0xd06a1c, 0.3);
    for (const x of [-6.7, 6.7]) for (const z of [-5.5, 1.4]) box(group, [0.5, 13, 0.5], [x, 6.5, z], crane);
    for (const z of [-5.5, 1.4]) box(group, [18, 0.8, 0.6], [0, 13, z], crane);
    box(group, [2, 1.6, 7.6], [2.5, 12.4, -2], matte(0xe4ded0));
    signHeight = 10.6;
  } else if (stop.look === 'factory') {
    const brick = matte(0x8c4a33), pale = matte(0xcbc3b2), roof = matte(0x50616a, 0.3);
    box(group, [13, 6, 6.5], [0, 3, -2.2], brick);
    for (let i = 0; i < 4; i++) {
      const ridge = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 6.6, 3).rotateX(Math.PI / 2), roof);
      ridge.position.set(-4.85 + i * 3.23, 6.6, -2.2);
      ridge.castShadow = true;
      group.add(ridge);
    }
    for (const x of [-5, 5]) {
      const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 19, 14), pale);
      stack.position.set(x, 9.5, -5);
      stack.castShadow = true;
      group.add(stack);
      box(group, [1.5, 0.8, 1.5], [x, 17, -5], matte(0xa32a1c));
    }
    signHeight = 7.6;
  } else if (stop.look === 'market') {
    const cloths = [0xc2452d, 0xe0a52a, 0x2f7a55, 0x2b5e8c];
    const wall = matte(0xd9c290);
    box(group, [13, 4.6, 4.5], [0, 2.3, -3.4], wall);
    for (let i = 0; i < 5; i++) {
      const x = -5.2 + i * 2.6;
      box(group, [2.3, 0.1, 2.6], [x, 2.7, 0.4], matte(cloths[i % 4]));
      box(group, [2, 0.8, 1.2], [x, 0.4, 0.6], matte(0x6d4d31));
      for (let k = 0; k < 3; k++) box(group, [0.5, 0.34, 0.8], [x - 0.6 + k * 0.6, 0.95, 0.6], matte([0xb8432c, 0xd7932a, 0x5f8a3a][(i + k) % 3]));
    }
    for (const x of [-6.6, 6.6]) box(group, [0.8, 7.4, 0.8], [x, 3.7, 1.6], wall);
    signHeight = 6.8;
  } else {
    const steel = matte(0xb8c0c2, 0.4), blue = matte(0x27527a, 0.2);
    box(group, [13.4, 7.5, 7.5], [0, 3.75, -2], steel);
    box(group, [13.6, 0.9, 7.7], [0, 7.2, -2], blue);
    for (const x of [-4.6, -1.55, 1.55, 4.6]) {
      box(group, [2.5, 3.2, 0.14], [x, 2.6, 1.8], matte(0x59636a, 0.4));
      box(group, [2.7, 0.9, 0.5], [x, 0.5, 2], matte(0x24272a));
    }
    signHeight = 8.6;
  }
  box(group, [11, 1.4, 0.16], [0, signHeight, 2.1], matte(0x7a1f16));
  for (const x of [-5, 5]) box(group, [0.2, signHeight, 0.2], [x, signHeight / 2, 2], matte(0x6b7074, 0.5));
  lettering(group, stop.name, '#ffe7a2', 10.4, 1, [0, signHeight, 2.2]);
  return group;
}
