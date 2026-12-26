import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { surface } from '../world/Surface';

export function enamel(color: number): T.MeshPhysicalMaterial {
  const paint = new T.MeshPhysicalMaterial({
    color, metalness: 0.18, roughness: 0.62, clearcoat: 0.38, clearcoatRoughness: 0.28,
    roughnessMap: surface('rusty_painted_metal_rough')
  });
  paint.onBeforeCompile = shader => {
    shader.uniforms.dust = { value: surface('brown_mud_03_diff') };
    shader.vertexShader = 'varying vec3 panel;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npanel = position;'
    );
    shader.fragmentShader = 'varying vec3 panel; uniform sampler2D dust;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', `
      #include <color_fragment>
      vec2 p = vec2(panel.x + panel.z, panel.y);
      float wear = 1.0 - smoothstep(-1.34, -0.51, p.y);
      vec3 soil = texture2D(dust, p * 0.63).rgb;
      float scuff = smoothstep(0.78, 0.95, texture2D(roughnessMap, p * vec2(2., 8.)).g);
      diffuseColor.rgb = mix(diffuseColor.rgb, soil, wear * (0.19 + 0.22 * scuff));
      `
    );
  };
  return paint;
}

export const steel = new T.MeshStandardMaterial({ color: 0xc3c4bb, metalness: 0.88, roughness: 0.31 });
export const iron = new T.MeshStandardMaterial({ color: 0x363a3a, metalness: 0.55, roughness: 0.68 });
export const rubber = new T.MeshStandardMaterial({ color: 0x202122, roughness: 0.88 });
export const ivory = enamel(0xd8d5c6);
export const red = enamel(0x9e2115);
export const glass = new T.MeshPhysicalMaterial({
  color: 0xa1c4c7, transparent: true, opacity: 0.095, depthWrite: false,
  roughness: 0.08, ior: 1.51, specularIntensity: 0.8, side: T.DoubleSide
});

export function upholstery(name: 'denim_fabric' | 'leather_red_02', color: number): T.MeshStandardMaterial {
  const woven = name === 'denim_fabric';
  const size = window.matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).get('quality') === 'low'
    ? '1k' : '4k';
  const loader = new T.TextureLoader();
  const load = (channel: string) => {
    const texture = loader.load('/surfaces/cab/' + name + '_' + channel + '_' + size + '.jpg');
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = 4;
    return texture;
  };
  const packed = load('arm');
  const diffuse = woven ? load('diff') : null;
  if (diffuse) diffuse.colorSpace = T.SRGBColorSpace;
  return new T.MeshStandardMaterial({
    color, map: diffuse, normalMap: load('nor_gl'), normalScale: new T.Vector2(0.48, 0.48),
    aoMap: packed, roughnessMap: packed, roughness: woven ? 1 : 0.84
  });
}

export function box(parent: T.Group, material: T.Material, w: number, h: number, d: number,
  x: number, y: number, z: number, radius = 0): T.Mesh {
  const geometry = radius ? new RoundedBoxGeometry(w, h, d, radius > 0.015 ? 3 : 1, radius) : new T.BoxGeometry(w, h, d);
  const part = new T.Mesh(geometry, material);
  part.position.set(x, y, z);
  parent.add(part);
  return part;
}

type Point = [number, number, number];

export function rod(parent: T.Group, material: T.Material, from: Point, to: Point, radius: number, sides = 16): T.Mesh {
  const start = new T.Vector3(...from);
  const axis = new T.Vector3(...to).sub(start);
  const part = new T.Mesh(new T.CylinderGeometry(radius, radius, axis.length(), sides), material);
  part.position.copy(start).addScaledVector(axis, 0.5);
  part.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
  parent.add(part);
  return part;
}

export function tube(parent: T.Group, material: T.Material, points: Point[], radius: number): void {
  const curve = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
  parent.add(new T.Mesh(new T.TubeGeometry(curve, points.length * 4, radius, 10), material));
}

// Merge direct, rigid children only. Doors, dials and other pivots remain independent.
export function batch(group: T.Group): void {
  const batches = new Map<T.Material, T.BufferGeometry[]>();
  for (const part of [...group.children]) {
    if (!(part instanceof T.Mesh) || part.material.transparent) continue;
    part.updateMatrix();
    const geo = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
    if (!batches.has(part.material)) batches.set(part.material, []);
    batches.get(part.material)!.push(geo.applyMatrix4(part.matrix));
    group.remove(part);
  }
  for (const [mat, geometries] of batches) {
    const mesh = new T.Mesh(mergeGeometries(geometries), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
}

/** Revolved sidewall and recessed rim for the distant camera. */
export function distantWheel(radius: number, dual: boolean): T.Group {
  const wheel = new T.Group();
  const profile = [[0.28, -0.14], [0.39, -0.167], [radius - 0.032, -0.145],
    [radius, -0.112], [radius, 0.112], [radius - 0.032, 0.145], [0.39, 0.167], [0.28, 0.14]];
  const tyre = new T.LatheGeometry(profile.map(([r, x]) => new T.Vector2(r, x)), 28);
  tyre.rotateZ(-Math.PI / 2);
  for (const x of dual ? [0, 0.335] : [0]) {
    const tread = new T.Mesh(tyre, rubber);
    tread.position.x = x;
    wheel.add(tread);
  }
  rod(wheel, iron, [-0.101, 0, 0], [dual ? 0.465 : 0.13, 0, 0], 0.286, 24);
  rod(wheel, steel, [-0.155, 0, 0], [-0.098, 0, 0], 0.13, 16);
  const rim = new T.Mesh(new T.TorusGeometry(0.28, 0.018, 5, 28), steel);
  rim.rotation.y = Math.PI / 2;
  rim.position.x = -0.14;
  wheel.add(rim);
  batch(wheel);
  return wheel;
}

/** Running gear is in chassis coordinates, with +Z forward. */
export function runningGear(axles: number[]): T.Group {
  const group = new T.Group();
  const detail = new T.Group();
  box(group, rubber, 1.406, 0.54, 0.016, 0, 1.51, 5.267);
  for (let i = -30; i <= 30; i++) {
    box(detail, iron, 0.008, 0.526, 0.014, i * 0.023, 1.51, 5.281);
  }
  const exhaust = new T.MeshStandardMaterial({ color: 0x827b6d, metalness: 0.76, roughness: 0.51 });
  tube(group, exhaust, [[0, 0.96, 3.1], [0.28, 0.73, 2.4], [0.33, 0.63, 1.6],
    [0.33, 0.62, 0.48], [0.46, 0.58, -0.3], [1.09, 0.46, -0.46], [1.27, 0.42, -0.46]], 0.059);
  rod(group, exhaust, [0.33, 0.63, 1.46], [0.33, 0.62, 0.6], 0.146, 28);
  rod(group, rubber, [1.26, 0.42, -0.46], [1.271, 0.418, -0.46], 0.052);
  rod(group, iron, [0, 0.67, 3.1], [0, 0.56, -3.775], 0.074);
  for (const side of [-1, 1]) {
    const x = side * 0.98;
    rod(group, steel, [x, 1.12, 0.8], [x, 1.21, 0.8], 0.085, 32);
    rod(group, iron, [x, 1.21, 0.8], [x, 1.24, 0.8], 0.09, 24);
    for (const z of axles) {
      const mount = side * 0.574;
      rod(detail, iron, [mount, 0.54, z], [mount, 0.95, z + 0.25], 0.058);
      rod(detail, steel, [mount, 0.9, z + 0.22], [mount, 1.09, z + 0.34], 0.033);
      for (const offset of [-0.14, 0.14]) {
        tube(detail, iron, [[mount - 0.055, 0.87, z + offset], [mount - 0.055, 0.49, z + offset],
          [mount, 0.455, z + offset], [mount + 0.055, 0.49, z + offset], [mount + 0.055, 0.87, z + offset]], 0.013);
      }
    }
    // Continuous rolled arch over the steering axle.
    for (const z of axles.slice(0, 2)) {
      const arch = new T.CylinderGeometry(0.669, 0.669, 0.4, 48, 1, true, -1.46, 2.92);
      arch.rotateZ(Math.PI / 2);
      arch.rotateX(-Math.PI / 2);
      const lip = new T.Mesh(arch, rubber);
      lip.position.set(side * 1.06, 0.56, z);
      group.add(lip);
      const rim = new T.Mesh(new T.TorusGeometry(0.663, 0.016, 8, 48, Math.PI), steel);
      rim.rotation.y = Math.PI / 2;
      rim.position.set(side * 1.26, 0.56, z);
      group.add(rim);
    }
    for (const z of axles.slice(2)) {
      box(group, rubber, 0.62, 0.045, 1.22, side * 0.94, 1.196, z, 0.019);
      box(group, rubber, 0.59, 0.82, 0.026, side * 0.94, 0.77, z - 0.609, 0.011);
      for (let i = 0; i < 5; i++) {
        const bx = side * (0.71 + i * 0.11);
        rod(detail, steel, [bx, 1.12, z - 0.62], [bx, 1.12, z - 0.635], 0.014, 6);
      }
    }
  }
  batch(group);
  batch(detail);
  const lod = new T.LOD();
  lod.addLevel(detail, 0);
  lod.addLevel(new T.Group(), 18, 0.1);
  group.add(lod);
  return group;
}
