import * as THREE from 'three';
import { CONFIG } from '../config';
import { shoulderEdge, type RoadProfile } from './RoadProfile';
import { TextureGenerator } from './Textures';

export const matte = (color: number, metalness = 0): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color, roughness: metalness ? 0.55 : 0.92, metalness });

export function box(
  parent: THREE.Group, size: [number, number, number], position: [number, number, number], material: THREE.Material
): void {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
}

/** Lettering on a +Z face, scaled down to fit the board. */
export function lettering(parent: THREE.Group, text: string, color: string, maxWidth: number, maxHeight: number, position: [number, number, number]): void {
  const { texture, aspect } = TextureGenerator.createTruckLetteringTexture(text, color);
  const height = Math.min(maxHeight, maxWidth / aspect);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(height * aspect, height),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
  );
  mesh.position.set(...position);
  parent.add(mesh);
}

/** Local +Z faces the road, matching the other roadside plots. */
export function createDepot(name: string): THREE.Group {
  const group = new THREE.Group();
  const { plotWidth, plotDepth } = CONFIG.roadside.depot;
  const wall = matte(0xc9b48c);
  const roof = matte(0x3f6667, 0.3);
  const shutter = matte(0x7f8a8c, 0.5);
  box(group, [plotWidth, 0.12, plotDepth], [0, -0.03, 0], matte(0x9a8874));
  box(group, [13, 5, 7], [0, 2.5, -2], wall);
  box(group, [13.6, 0.3, 7.8], [0, 5.15, -2], roof);
  box(group, [13, 1, 2], [0, 0.5, 2.5], matte(0x8a8378));
  for (const x of [-4.1, 0, 4.1]) box(group, [3, 3, 0.12], [x, 2.5, 1.55], shutter);
  box(group, [10, 1.3, 0.16], [0, 6.05, 1.9], matte(0x7a1f16));
  lettering(group, name, '#ffe7a2', 9.4, 0.95, [0, 6.05, 2]);
  return group;
}

export function createFuelStation(): THREE.Group {
  const group = new THREE.Group();
  const { plotWidth, plotDepth } = CONFIG.roadside.fuel;
  const white = matte(0xe9e6dc);
  const green = matte(0x1f6b3a);
  const steel = matte(0x7f8a8c, 0.5);
  box(group, [plotWidth, 0.12, plotDepth], [0, -0.03, 0], matte(0x9a8874));
  box(group, [6, 3, 3.4], [0, 1.5, -4], white);
  box(group, [11, 0.6, 6.4], [0, 5, 1.6], white);
  box(group, [11.1, 0.3, 6.5], [0, 4.8, 1.6], green);
  for (const x of [-3.4, 3.4]) {
    box(group, [0.35, 4.8, 0.35], [x, 2.4, 1.6], steel);
    box(group, [0.9, 1.7, 0.6], [x, 0.85, 3.4], green);
    box(group, [0.6, 0.4, 0.62], [x, 1.35, 3.4], white);
  }
  box(group, [6, 1.1, 0.16], [0, 5.9, 4.7], green);
  lettering(group, 'Desi Diesel', '#ffffff', 5.4, 0.85, [0, 5.9, 4.8]);
  return group;
}

/** Spans the road with a clear lane each way. The booths stand on the shoulders. */
export function createTollPlaza(profile: RoadProfile): THREE.Group {
  const group = new THREE.Group();
  const yellow = matte(0xd9a21b);
  const blue = matte(0x1d4f8c);
  const post = shoulderEdge(profile) + 0.4;
  const booth = shoulderEdge(profile) - 1;
  const roofHeight = 7;
  for (const side of [-1, 1]) {
    // Posts reach below the verge because the bank falls away on some bends.
    box(group, [0.5, roofHeight + 3, 0.5], [side * post, roofHeight / 2 - 1.5, 0], yellow);
    box(group, [1.4, 2.8, 2.4], [side * booth, 1.3, 0], blue);
    box(group, [1.44, 0.9, 1.6], [side * booth, 1.9, 0], matte(0x9fc4d4, 0.3));
  }
  box(group, [post * 2 + 1, 0.5, 6], [0, roofHeight, 0], yellow);
  box(group, [9, 1.3, 0.3], [0, roofHeight + 0.9, 0], blue);
  for (const back of [false, true]) {
    const face = new THREE.Group();
    lettering(face, `Toll plaza  ₹${CONFIG.jobs.toll}`, '#ffffff', 8.4, 0.9, [0, roofHeight + 0.9, 0.17]);
    if (back) face.rotation.y = Math.PI;
    group.add(face);
  }
  return group;
}
