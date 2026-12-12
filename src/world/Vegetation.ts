import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getDistanceFromPlotCore, type RoadsideBusinessSite } from './RoadsidePlot';
import { surface } from './Surface';

function randomSequence(seed: number): () => number {
  let state = (seed ^ 0x519f382b) >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function limb(start: THREE.Vector3, end: THREE.Vector3, radius: number, tip: number): THREE.BufferGeometry {
  const axis = end.clone().sub(start);
  const geometry = new THREE.CylinderGeometry(tip, radius, axis.length(), 7, 1, true);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()));
  return geometry.translate(...start.clone().lerp(end, 0.5).toArray());
}

function broadleaf(kind: 'neem' | 'banyan' | 'gulmohar' | 'shrub'): THREE.Mesh[] {
  const random = randomSequence(kind.charCodeAt(0));
  const banyan = kind === 'banyan';
  const bush = kind === 'shrub';
  const flowering = kind === 'gulmohar';
  const spread = banyan ? 4.9 : flowering ? 3.9 : 2.65;
  const fork = new THREE.Vector3(0.26, bush ? 0.25 : 2.9, -0.18);
  const limbs = [limb(new THREE.Vector3(0, -0.6, 0), fork, banyan ? 0.72 : 0.38, 0.24)];
  const foliage: THREE.BufferGeometry[] = [];
  const blooms: THREE.BufferGeometry[] = [];
  for (let i = 0; i < (bush ? 5 : 11); i++) {
    const angle = i * 2.4;
    const radius = spread * (0.36 + 0.64 * random());
    const rise = (kind === 'neem' ? 4.8 - radius : 2.3) + random() * 1.45;
    const tip = new THREE.Vector3(Math.cos(angle) * radius, rise, Math.sin(angle) * radius).add(fork);
    const joint = fork.clone().lerp(tip, 0.54);
    joint.y += random() - 0.45;
    limbs.push(limb(fork, joint, 0.17, 0.095), limb(joint, tip, 0.1, 0.034));
    if (banyan && i % 2 === 0) {
      limbs.push(limb(joint, new THREE.Vector3(joint.x + 0.12, -1.3, joint.z), 0.08, 0.16));
    }
    // Differently tilted sprays give a canopy depth from the road and above.
    for (let layer = 0; layer < 3; layer++) {
      const spray = new THREE.PlaneGeometry(spread * 0.65 + 1.9, 3.15 + random());
      spray.rotateX(layer === 2 ? -1.12 : random() - 0.55);
      spray.rotateY(angle + layer * 1.13);
      spray.translate(tip.x, tip.y + 0.43, tip.z);
      foliage.push(spray);
    }
    if (flowering) {
      for (let k = 0; k < 8; k++) {
        const flower = new THREE.OctahedronGeometry(0.11 + random() * 0.14);
        flower.translate(tip.x + random() * 2 - 1, tip.y + 1.4 + random(), tip.z + random() * 2 - 1);
        blooms.push(flower);
      }
    }
  }
  const parts = [new THREE.Mesh(mergeGeometries(limbs), bark), new THREE.Mesh(mergeGeometries(foliage), leaves)];
  if (blooms.length) parts.push(new THREE.Mesh(mergeGeometries(blooms), flowers));
  return parts;
}

function palmTree(): THREE.Mesh[] {
  const base = new THREE.Vector3(0, -0.55, 0);
  const mid = new THREE.Vector3(0.55, 4, 0);
  const top = new THREE.Vector3(0.8, 8, 0);
  const fronds: number[] = [];
  for (let f = 0; f < 15; f++) {
    const angle = f * 2.4;
    const outward = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const lateral = new THREE.Vector3(-outward.z, 0, outward.x);
    const stem = (t: number) => {
      const p = top.clone().addScaledVector(outward, t * (3.6 - f * 0.09));
      p.y += t * (2.7 + f * 0.25) - 4.2 * t * t;
      return p;
    };
    for (let i = 0; i < 18; i++) {
      const t = i / 18;
      const a = stem(t), b = stem(t + 0.066);
      for (const side of [-1, 1]) {
        const end = b.clone().addScaledVector(lateral, side * (0.12 + 0.47 * Math.sin(t * Math.PI)));
        end.y -= 0.35;
        fronds.push(...a.toArray(), ...b.toArray(), ...end.toArray());
      }
    }
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute('position', new THREE.Float32BufferAttribute(fronds, 3));
  crown.computeVertexNormals();
  return [
    new THREE.Mesh(mergeGeometries([limb(base, mid, 0.32, 0.21), limb(mid, top, 0.21, 0.17)]), bark),
    new THREE.Mesh(crown, new THREE.MeshStandardMaterial({ color: 0x607935, side: THREE.DoubleSide }))
  ];
}

function boulder(seed: number, detail = 2): THREE.Mesh {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const positions = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  // Distort by position so duplicate vertices on facet edges remain coincident.
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const r = 1 + 0.17 * Math.sin(4 * x + seed + z * 3) + 0.12 * Math.sin(6 * y - z * 5);
    positions.setXYZ(i, x * r + y * 0.23, Math.min(y * r, 0.58 + x * 0.19), z * r);
    uv.setXY(i, x * 0.48 + z * 0.27, y * 0.6 - z * 0.34);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, basalt);
}

function tussock(): THREE.Mesh {
  const random = randomSequence(29);
  const vertices: number[] = [];
  const colors: number[] = [];
  for (let i = 0; i < 30; i++) {
    const x = random() - 0.5, z = random() - 0.5;
    const w = 0.014 + random() * 0.028;
    vertices.push(x - w, -0.06, z, x + w, -0.06, z + w, x * 1.4 + 0.08, 0.16 + random() * 0.43, z * 1.5);
    colors.push(0.08,0.09,0.02, 0.1,0.12,0.03, 0.6,0.63,0.18);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
}

const bark = new THREE.MeshStandardMaterial({ map: surface('bark_brown_02_diff'), roughness: 0.98 });
const leaves = new THREE.MeshLambertMaterial({
  map: surface('neem'), side: THREE.DoubleSide, alphaTest: 0.45, color: 0xdff1d1
});
const flowers = new THREE.MeshLambertMaterial({ color: 0xe9581a });
const basalt = new THREE.MeshStandardMaterial({
  map: surface('rock_face_03_diff'), normalMap: surface('rock_face_03_nor_gl'),
  color: 0xb7d5eb, roughness: 0.87
});
const trees = [broadleaf('neem'), broadleaf('banyan'), broadleaf('gulmohar'), palmTree()];
const shrub = broadleaf('shrub');
const stones = [boulder(3), boulder(9), boulder(15)];
const gravel = boulder(7, 0);
const grass = tussock();

export function createVegetation(
  chunk: number, terrain: THREE.BufferGeometry, offsets: number[], rows: number, site: RoadsideBusinessSite | null
): { group: THREE.Group; detail: THREE.Group } {
  const random = randomSequence(chunk);
  const group = new THREE.Group();
  const detail = new THREE.Group();
  detail.visible = false;
  group.add(detail);
  const batches = new Map<THREE.Mesh, THREE.Matrix4[]>();
  const positions = terrain.getAttribute('position');
  const normals = terrain.getAttribute('normal');
  const width = offsets.length;
  const transform = new THREE.Object3D();
  const vertexPosition = new THREE.Vector3();
  const cluster = (parts: THREE.Mesh[], size: number, height = size, depth = size) => {
    transform.scale.set(size, height, depth);
    transform.updateMatrix();
    for (const part of parts) {
      if (!batches.has(part)) batches.set(part, []);
      batches.get(part)!.push(transform.matrix.clone());
    }
  };

  // Sample the actual triangle, including banked shoulders and graded plots.
  for (const side of [0, 1]) {
    for (let i = 0; i < 1250; i++) {
      const tree = i < 88;
      const rock = !tree && i < 240;
      const margin = tree ? 5 : rock ? 0.9 : 0.25;
      const dist = offsets[0] + margin + random() ** 2 * (tree ? 124 : rock ? 30 : 9);
      const col = offsets.findIndex(d => d >= dist);
      const u = (dist - offsets[col - 1]) / (offsets[col] - offsets[col - 1]);
      const row = random() * (rows - 1);
      const v = row % 1;
      const a = (side * rows + Math.floor(row)) * width + col - 1;
      const b = a + (u > v ? 1 : width), c = a + width + 1;
      const wa = 1 - Math.max(u, v), wb = Math.abs(u - v), wc = Math.min(u, v);
      const point = transform.position.fromBufferAttribute(positions, a).multiplyScalar(wa);
      point.addScaledVector(vertexPosition.fromBufferAttribute(positions, b), wb);
      point.addScaledVector(vertexPosition.fromBufferAttribute(positions, c), wc);
      const slope = normals.getY(a) * wa + normals.getY(b) * wb + normals.getY(c) * wc;
      if (site && getDistanceFromPlotCore(site, point.x, point.z) < site.gradingTransition + margin) continue;
      transform.rotation.set(0, random() * 2 * Math.PI, 0);
      if (tree) {
        if (slope < 0.71 || (dist < 23 && random() < 0.42)) continue;
        const kind = random();
        const size = 0.65 + random() * 0.64;
        cluster(trees[kind < 0.56 ? 0 : kind < 0.74 ? 1 : kind < 0.89 ? 2 : 3], size, size * (0.88 + random() * 0.38));
      } else if (rock) {
        const size = Math.min((dist - offsets[0]) * 0.65, 0.09 + random() ** 3 * (slope < 0.8 ? 3.9 : 0.95));
        transform.rotation.x = random() * 0.6;
        transform.rotation.z = random() - 0.5;
        cluster([size < 0.43 ? gravel : stones[i % 3]], size, size * (0.48 + random() * 0.63), size * (0.54 + random() * 0.65));
      } else if (slope > 0.67) {
        if (i % 23 === 0 && dist > offsets[0] + 1) cluster(shrub, 0.18 + random() * 0.23);
        else cluster([grass], 0.38 + random() * 0.95);
      }
    }
  }

  for (const [part, matrices] of batches) {
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, matrices.length);
    matrices.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix);
      const shade = 0.64 + random() * 0.55;
      mesh.setColorAt(i, new THREE.Color(shade * (0.86 + random() * 0.28), shade, shade));
    });
    mesh.receiveShadow = true;
    mesh.castShadow = part !== grass;
    const parent = part === grass || part === gravel || part.material === flowers ? detail : group;
    parent.add(mesh);
  }
  return { group, detail };
}
