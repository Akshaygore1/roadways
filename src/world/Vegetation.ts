import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createNoise2D } from 'simplex-noise';
import { CONFIG } from '../config';
import { randomSequence } from '../core/Random';
import { getDistanceFromPlotCore, type RoadsideBusinessSite } from './RoadsidePlot';
import { ROADWAY_LAYER, surface } from './Surface';

function limb(start: THREE.Vector3, end: THREE.Vector3, radius: number, tip: number): THREE.BufferGeometry {
  const axis = end.clone().sub(start);
  const geometry = new THREE.CylinderGeometry(tip, radius, axis.length(), 7, 1, true);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()));
  return geometry.translate(...start.clone().lerp(end, 0.5).toArray());
}

const distantGeometry = new Map<THREE.Mesh, THREE.BufferGeometry>();

function broadleaf(kind: 'neem' | 'banyan' | 'gulmohar' | 'shrub', variant = 0): THREE.Mesh[] {
  const random = randomSequence(kind.charCodeAt(0) + variant * 101);
  const banyan = kind === 'banyan';
  const bush = kind === 'shrub';
  const flowering = kind === 'gulmohar';
  const spread = bush ? 1.95 : banyan ? 4.65 : flowering ? 4.1 : 2.8;
  const base = new THREE.Vector3(0, -0.6, 0);
  const fork = new THREE.Vector3(0.22, bush ? 0.18 : banyan ? 1.55 : 2.05, -0.14);
  const middle = new THREE.Vector3(-0.23, bush ? 0.55 : 3.25, 0.1);
  const leader = new THREE.Vector3(0.18, bush ? 0.9 : flowering ? 4 : 4.65, 0.3);
  const limbs = [
    limb(base, fork, banyan ? 0.7 : 0.38, 0.26),
    limb(fork, middle, 0.27, 0.17),
    limb(middle, leader, 0.18, 0.09)
  ];
  const foliage: THREE.BufferGeometry[] = [];
  const blooms: THREE.BufferGeometry[] = [];
  const levels = [fork, middle, leader];
  const counts = bush ? [2, 2, 2] : [5, 5, 3];
  const radii = [1, 0.79, 0.4];
  const layers = [
    { tilt: -0.22, offset: -0.17, rise: -0.12 },
    { tilt: -0.52, offset: 0.19, rise: 0.14 },
    { tilt: -0.88, offset: 0, rise: 0.32 }
  ];
  const heights = bush ? [0.7, 1.2, 1.65] : flowering ? [3.6, 4.7, 5.65]
    : banyan ? [3.25, 4.75, 6.15] : [3.85, 5.48, 7.15];

  for (let level = 0; level < levels.length; level++) {
    const count = counts[level];
    for (let i = 0; i < count; i++) {
      const angle = (i + random() * 0.42) * Math.PI * 2 / count + level * 2.4;
      const outward = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
      const radius = spread * radii[level] * (0.72 + random() * 0.42);
      const tip = outward.clone().multiplyScalar(radius);
      tip.y = heights[level] + (random() - 0.5) * (bush ? 0.35 : 1.05);
      const origin = levels[level].clone().lerp(levels[Math.min(level + 1, 2)], random() * 0.6);
      const joint = origin.clone().lerp(tip, 0.55);
      joint.x += 0.5 * Math.cos(angle);
      joint.z -= 0.5 * Math.sin(angle);
      joint.y += (random() - 0.35) * (bush ? 0.3 : 1.2);
      const thickness = bush ? 0.06 : 0.15 - level * 0.035;
      limbs.push(limb(origin, joint, thickness, thickness * 0.6), limb(joint, tip, thickness * 0.62, 0.025));
      if (banyan && level === 0) {
        const root = joint.clone().addScaledVector(outward, 0.28);
        root.y = -1.3;
        limbs.push(limb(joint, root, 0.055, 0.1 + random() * 0.16));
      }

      // Overlap a shaded inner spray, a drooping fringe and a sunlit crown.
      const width = (bush ? 2.3 : 1.95 + spread * 0.4) * (0.82 + random() * 0.3);
      const height = width * (flowering ? 0.51 : banyan ? 0.64 : 0.82);
      for (const [layer, { tilt, offset, rise }] of layers.entries()) {
        const spray = new THREE.PlaneGeometry(width, height, 2, 1);
        const position = spray.getAttribute('position');
        const colors: number[] = [];
        const light = 0.82 + level * 0.18 + layer * 0.11;
        for (let k = 0; k < position.count; k++) {
          const edge = Math.abs(position.getX(k)) / width;
          const top = position.getY(k) > 0;
          position.setZ(k, -edge * width * 0.31);
          position.setY(k, position.getY(k) - edge * height * 0.12);
          const shade = light * (top ? 1.42 : 0.78);
          colors.push(shade * (top ? 1.14 : 0.87), shade, shade * 0.86);
        }
        spray.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        spray.computeVertexNormals();
        spray.rotateX(tilt + random() * 0.28);
        spray.rotateZ(0.24 * Math.sin(i * 7 + layer * 3 + level));
        spray.rotateY(angle + (layer - 1) * 1.45);
        const center = tip.clone().addScaledVector(outward, width * offset);
        spray.translate(center.x, center.y + height * rise, center.z);
        foliage.push(spray);
      }
      if (flowering && i % 3 !== 0) {
        for (let k = 0; k < 8; k++) {
          const flower = new THREE.OctahedronGeometry(0.07 + random() * 0.08);
          flower.translate(tip.x + random() - 0.5, tip.y + height * 0.42 + random() * 0.16, tip.z + random() - 0.5);
          blooms.push(flower);
        }
      }
    }
  }
  const crown = mergeGeometries(foliage);
  crown.computeBoundingBox();
  const middleOfCrown = crown.boundingBox!.getCenter(new THREE.Vector3());
  const reach = crown.boundingBox!.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const leaf = crown.getAttribute('position');
  const facing = crown.getAttribute('normal');
  const tint = crown.getAttribute('color');
  const outward = new THREE.Vector3();
  // Light the crown as one rounded mass and let it darken toward the trunk.
  for (let i = 0; i < leaf.count; i++) {
    outward.fromBufferAttribute(leaf, i).sub(middleOfCrown).divide(reach);
    const depth = 0.38 + 0.68 * THREE.MathUtils.smoothstep(outward.length() + outward.y * 0.25, 0.15, 1.05);
    tint.setXYZ(i, tint.getX(i) * depth, tint.getY(i) * depth, tint.getZ(i) * depth);
    outward.y += 0.35;
    outward.normalize();
    facing.setXYZ(i, outward.x, outward.y, outward.z);
  }
  const parts = [new THREE.Mesh(mergeGeometries(limbs), bark), new THREE.Mesh(crown, leaves)];
  if (!bush) distantGeometry.set(parts[0], mergeGeometries(limbs.slice(0, 3)));
  if (blooms.length) parts.push(new THREE.Mesh(mergeGeometries(blooms), flowers));
  return parts;
}

function palmCrown(segments: number): THREE.BufferGeometry {
  const top = new THREE.Vector3(0.8, 8, 0);
  const fronds: number[] = [];
  for (let f = 0; f < 15; f++) {
    const angle = f * 2.4 + 0.13 * Math.sin(f * 7);
    const droop = 4.2 + 0.55 * Math.cos(f * 5);
    const outward = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const lateral = new THREE.Vector3(-outward.z, 0, outward.x);
    const stem = (t: number) => {
      const p = top.clone().addScaledVector(outward, t * (3.6 - f * 0.09));
      p.y += t * (2.7 + f * 0.25) - droop * t * t;
      return p;
    };
    for (let i = 0; i < segments; i++) {
      const t = i / segments;
      const a = stem(t), b = stem(Math.min(1, t + 1.19 / segments));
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
  return crown;
}

function palmTree(): THREE.Mesh[] {
  const base = new THREE.Vector3(0, -0.55, 0);
  const mid = new THREE.Vector3(0.55, 4, 0);
  const top = new THREE.Vector3(0.8, 8, 0);
  const crown = new THREE.Mesh(palmCrown(18), new THREE.MeshStandardMaterial({ color: 0x607935, side: THREE.DoubleSide }));
  distantGeometry.set(crown, palmCrown(5));
  return [
    new THREE.Mesh(mergeGeometries([limb(base, mid, 0.32, 0.21), limb(mid, top, 0.21, 0.17)]), bark),
    crown
  ];
}

function boulder(seed: number, detail = 2): THREE.Mesh {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const slab = seed === 3;
  const upright = seed === 9;
  const positions = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  // Distort by position so duplicate vertices on facet edges remain coincident.
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const r = 1 + 0.17 * Math.sin(4 * x + seed + z * 3) + 0.12 * Math.sin(6 * y - z * 5);
    const cap = slab ? 0.36 + x * 0.08 : upright ? 0.92 - x * 0.35 : 0.58 + x * 0.19;
    const width = upright ? 0.64 : 1;
    positions.setXYZ(i, x * r * width + y * 0.23, Math.min(y * r, cap), z * r);
    uv.setXY(i, x * 0.48 + z * 0.27, y * 0.6 - z * 0.34);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, basalt);
}

function tussock(): THREE.Mesh {
  const random = randomSequence(29);
  const vertices: number[] = [];
  const colors: number[] = [];
  for (let i = 0; i < 46; i++) {
    const angle = i * 2.4;
    const radius = Math.sqrt(random()) * 0.9;
    const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
    const w = 0.01 + random() * 0.018;
    vertices.push(x - w, -0.06, z, x + w, -0.06, z + w, x * 1.12 + (random() - 0.5) * 0.3, 0.16 + random() * 0.36, z * 1.12 + (random() - 0.5) * 0.3);
    colors.push(0.13,0.14,0.05, 0.14,0.15,0.055, 0.36,0.36,0.14);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  // Light blades like the ground beneath them, on both faces.
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(vertices.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'
    );
  };
  return new THREE.Mesh(geo, material);
}

const bark = new THREE.MeshStandardMaterial({ map: surface('bark_brown_02_diff'), roughness: 0.98 });
const leaves = new THREE.MeshLambertMaterial({
  map: surface('neem'), side: THREE.DoubleSide, alphaTest: 0.4, vertexColors: true, alphaToCoverage: true
});
// Thin leaves transmit light through the canopy even when seen from below.
leaves.onBeforeCompile = shader => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', `
    #include <normal_fragment_begin>
    normal = normalize(vNormal);
  `).replace('#include <map_fragment>', `
    #include <map_fragment>
    diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))), diffuseColor.rgb, 0.72) * vec3(0.98, 1.0, 0.85);
  `).replace('#include <lights_fragment_end>', `
    #include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
      float through = pow(saturate(-dot(normalize(vViewPosition), directionalLights[0].direction)), 3.0);
      reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vec3(1.0, 1.05, 0.42) * (0.05 + 0.4 * through);
    #endif
  `);
};
const flowers = new THREE.MeshLambertMaterial({ color: 0xe9581a });
const basalt = new THREE.MeshStandardMaterial({
  map: surface('rock_face_03_diff'), normalMap: surface('rock_face_03_nor_gl'),
  roughnessMap: surface('rock_face_03_rough'), color: 0xb7d5eb
});
const trees = [broadleaf('neem'), broadleaf('banyan'), broadleaf('gulmohar'), palmTree(), broadleaf('neem', 1), broadleaf('gulmohar', 2)];
const shrub = broadleaf('shrub');
const stones = [boulder(3), boulder(9), boulder(15)];
const gravel = boulder(7, 0);
const grass = tussock();

const forestNoise = createNoise2D(randomSequence(73));
const ATTEMPTS_PER_SIDE = window.matchMedia('(pointer: coarse)').matches
  ? CONFIG.vegetation.touchAttemptsPerSide : CONFIG.vegetation.attemptsPerSide;
const ATTEMPTS_PER_STEP = 250;

export interface Vegetation {
  group: THREE.Group;
  updateVisibility(distanceSq: number): void;
}

export function* createVegetation(
  chunk: number, terrain: THREE.BufferGeometry, offsets: number[], rows: number, site: RoadsideBusinessSite | null,
  isWild: (row: number, lateral: number) => boolean
): Generator<void, Vegetation> {
  const random = randomSequence(chunk);
  const group = new THREE.Group();
  const detail = new THREE.Group();
  const treeBatches: { mesh: THREE.InstancedMesh; near: THREE.BufferGeometry; far: THREE.BufferGeometry }[] = [];
  detail.visible = false;
  group.add(detail);
  // Store each placement once, even when a tree has separate trunk, leaf and flower meshes.
  const transforms = new Float32Array(2 * ATTEMPTS_PER_SIDE * 16);
  let nextOffset = 0;
  const batches = new Map<THREE.Mesh, number[]>();
  const positions = terrain.getAttribute('position');
  const normals = terrain.getAttribute('normal');
  const width = offsets.length;
  const transform = new THREE.Object3D();
  const vertexPosition = new THREE.Vector3();
  const cluster = (parts: THREE.Mesh[], size: number, height = size, depth = size) => {
    transform.scale.set(size, height, depth);
    transform.updateMatrix();
    transform.matrix.toArray(transforms, nextOffset);
    for (const part of parts) {
      if (!batches.has(part)) batches.set(part, []);
      batches.get(part)!.push(nextOffset);
    }
    nextOffset += 16;
  };

  // Sample the actual triangle, including banked shoulders and graded plots.
  for (const side of [0, 1]) {
    for (let i = 0; i < ATTEMPTS_PER_SIDE; i++) {
      if ((side !== 0 || i !== 0) && i % ATTEMPTS_PER_STEP === 0) yield;
      const tree = i < 120;
      const rock = !tree && i < 272;
      const margin = tree ? 5 : rock ? CONFIG.road.drainWidth + 0.3 : 0.25;
      const dist = offsets[0] + margin + random() ** 2 * (tree ? 124 : rock ? 30 : CONFIG.vegetation.groundCoverWidth);
      const col = offsets.findIndex(d => d >= dist);
      const u = (dist - offsets[col - 1]) / (offsets[col] - offsets[col - 1]);
      const row = random() * (rows - 1);
      const v = row % 1;
      if (!isWild(Math.floor(row), side ? dist : -dist)) continue;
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
        if (slope < 0.71) continue;
        // World coordinates keep forest patches continuous across chunk boundaries.
        const scale = CONFIG.vegetation.forestScale;
        const cover = THREE.MathUtils.smoothstep(forestNoise(point.x / scale, point.z / scale), -0.65, 0.65);
        const edge = a - (col - 1);
        const roadY = THREE.MathUtils.lerp(positions.getY(edge), positions.getY(edge + width), v);
        const valley = THREE.MathUtils.smoothstep(roadY - point.y, 1, 9);
        const grove = forestNoise(point.x / 42, point.z / 42);
        const density = (0.38 + 0.68 * cover + grove * 0.24) * (1 - 0.8 * valley) * (dist < 23 ? 0.7 : 1);
        if (random() > density) continue;
        const kind = random();
        const size = 0.58 + cover * 0.18 + random() * 0.64;
        const second = random() < 0.45;
        if (grove > 0.15 && kind < 0.18) {
          cluster(trees[0], size * 0.62, size * 0.52);
          continue;
        }
        cluster(trees[kind < 0.56 ? (second ? 4 : 0) : kind < 0.74 ? 1 : kind < 0.89 ? (second ? 5 : 2) : 3], size, size * (0.88 + random() * 0.38));
      } else if (rock) {
        const size = Math.min((dist - offsets[0] - CONFIG.road.drainWidth) * 0.65, 0.09 + random() ** 3 * (slope < 0.8 ? 3.9 : 0.95));
        if (slope < 0.55 && size > 0.5) continue;
        // Bed stones into the bank along its normal, deeper on steep ground.
        const bed = size * (0.12 + (1 - slope) * 0.75);
        point.x -= (normals.getX(a) * wa + normals.getX(b) * wb + normals.getX(c) * wc) * bed;
        point.y -= slope * bed;
        point.z -= (normals.getZ(a) * wa + normals.getZ(b) * wb + normals.getZ(c) * wc) * bed;
        transform.rotation.x = random() * 0.6;
        transform.rotation.z = random() - 0.5;
        cluster([size < 0.43 ? gravel : stones[i % 3]], size, size * (0.48 + random() * 0.63), size * (0.54 + random() * 0.65));
      } else if (slope > 0.67) {
        const thicket = forestNoise(point.x / 18, point.z / 18);
        if (i % 12 === 0 && thicket > -0.25 && dist > offsets[0] + 2) cluster(shrub, 0.23 + random() * 0.31);
        // Leave bare gaps between drifts instead of an even scatter.
        else if (thicket + random() > 0.1) cluster([grass], 0.4 + random() * 0.6 + Math.max(0, thicket) * 0.3);
      }
    }
  }

  yield;
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  const instanceBounds = new THREE.Sphere();
  let packed = 0;
  for (const [part, matrixOffsets] of batches) {
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, matrixOffsets.length);
    // Build culling bounds off-scene so the first visible frame need not scan every instance.
    if (!part.geometry.boundingSphere) part.geometry.computeBoundingSphere();
    const far = distantGeometry.get(part);
    const partBounds = part.geometry.boundingSphere!.clone();
    if (far) {
      if (!far.boundingSphere) far.computeBoundingSphere();
      partBounds.union(far.boundingSphere!);
      treeBatches.push({ mesh, near: part.geometry, far });
    }
    const bounds = new THREE.Sphere();
    for (let i = 0; i < matrixOffsets.length; i++) {
      if (packed === ATTEMPTS_PER_STEP) {
        packed = 0;
        yield;
      }
      matrix.fromArray(transforms, matrixOffsets[i]);
      mesh.setMatrixAt(i, matrix);
      bounds.union(instanceBounds.copy(partBounds).applyMatrix4(matrix));
      const shade = 0.64 + random() * 0.5;
      const dry = random();
      mesh.setColorAt(i, color.setRGB(shade * (0.84 + dry * 0.32), shade, shade * (1.05 - dry * 0.2)));
      packed++;
    }
    mesh.boundingSphere = bounds;
    mesh.receiveShadow = true;
    mesh.castShadow = part !== grass;
    const parent = part === grass || part === gravel || part.material === flowers ? detail : group;
    if (parent === detail) mesh.layers.set(ROADWAY_LAYER);
    parent.add(mesh);
  }
  let fullTrees = true;
  return {
    group,
    updateVisibility(distanceSq) {
      const { detailDistance, fullTreeDistance, viewDistance } = CONFIG.vegetation;
      group.visible = distanceSq < viewDistance ** 2;
      detail.visible = distanceSq < detailDistance ** 2;
      const showFullTrees = distanceSq < fullTreeDistance ** 2;
      if (fullTrees === showFullTrees) return;
      fullTrees = showFullTrees;
      for (const batch of treeBatches) {
        batch.mesh.geometry = fullTrees ? batch.near : batch.far;
      }
    }
  };
}
