import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { REGIONS, SHEET, type Region } from './TrafficMaterial';

export type Triple = [number, number, number];

/** Surface values baked into the vertices, so a whole vehicle draws with one material. */
export interface Surface {
  color: number;
  roughness: number;
  metalness: number;
  gloss: number;     // clear lacquer or glass, 0 to 1
  tint: number;      // 1 takes the colour of the individual vehicle
}

export const surface = (color: number, roughness = 0.7, metalness = 0, gloss = 0, tint = 0): Surface =>
  ({ color, roughness, metalness, gloss, tint });

export const PAINT = surface(0xffffff, 0.42, 0, 1, 1);
export const GLASS = surface(0x05080a, 0.06, 0, 1);
export const RUBBER = surface(0x161514, 0.92);
export const PLASTIC = surface(0x1d1e1f, 0.62);
export const STEEL = surface(0x8b8e90, 0.45, 0.6);
export const CHROME = surface(0xd4d6d6, 0.16, 0.95);

/** Smooth curve through [position, value] pairs in ascending order that never overshoots them. */
export function curve(points: [number, number][]): (at: number) => number {
  const slopes = points.map((_, i) => {
    if (i === 0 || i === points.length - 1) return 0;
    const [[x0, y0], [x1, y1], [x2, y2]] = [points[i - 1], points[i], points[i + 1]];
    const before = (y1 - y0) / (x1 - x0), after = (y2 - y1) / (x2 - x1);
    return before * after <= 0 ? 0 : 2 * before * after / (before + after);
  });
  return at => {
    if (at <= points[0][0]) return points[0][1];
    const i = points.findIndex(([x]) => x >= at);
    if (i < 0) return points[points.length - 1][1];
    const [x0, y0] = points[i - 1], [x1, y1] = points[i];
    const span = x1 - x0, t = (at - x0) / span;
    return y0 * (1 + 2 * t) * (1 - t) ** 2 + slopes[i - 1] * span * t * (1 - t) ** 2
      + y1 * t * t * (3 - 2 * t) + slopes[i] * span * t * t * (t - 1);
  };
}

/** Lower edge of a body that is cut away in a semicircle over each wheel. */
export function arches(sill: number, axles: number[], centre: number, radius: number): (z: number) => number {
  return z => axles.reduce((edge, axle) => {
    const offset = Math.abs(z - axle);
    return offset < radius ? Math.max(edge, centre + Math.sqrt(radius ** 2 - offset ** 2)) : edge;
  }, sill);
}

/** Collects the parts of one vehicle, which faces +Z with its wheels on y = 0. */
export class Kit {
  private readonly parts: THREE.BufferGeometry[] = [];
  // Axle of the wheel being added: [y, z, radius, phase].
  private pivot: [number, number, number, number] = [0, 0, 0, 0];

  /** `fine` is false for the simplified version drawn far away. */
  constructor(public readonly fine: boolean) {}

  public build(): THREE.BufferGeometry {
    const result = mergeGeometries(this.parts);
    this.parts.forEach(part => part.dispose());
    return result;
  }

  public add(source: THREE.BufferGeometry, finish: Surface | ((triangle: number) => Surface), region?: Region): void {
    const geometry = source.index ? source.toNonIndexed() : source;
    const count = geometry.getAttribute('position').count;
    const colors = new Uint8Array(count * 4), finishes = new Uint8Array(count * 4);
    const pivots = new Float32Array(count * 4);
    const uv = new Float32Array(count * 2);
    const sourceUv = geometry.getAttribute('uv');
    const [left, top, width, height] = REGIONS[region ?? 'white'];
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const { color: hex, roughness, metalness, gloss, tint } = typeof finish === 'function' ? finish(Math.floor(i / 3)) : finish;
      color.set(hex);
      colors.set([color.r * 255, color.g * 255, color.b * 255, 255].map(Math.round), i * 4);
      finishes.set([roughness, metalness, gloss, tint].map(value => Math.round(value * 255)), i * 4);
      pivots.set(this.pivot, i * 4);
      const u = region ? sourceUv.getX(i) : 0.5, v = region ? sourceUv.getY(i) : 0.5;
      uv.set([(left + u * width) / SHEET[0], 1 - (top + (1 - v) * height) / SHEET[1]], i * 2);
    }
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name);
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4, true));
    geometry.setAttribute('finish', new THREE.BufferAttribute(finishes, 4, true));
    geometry.setAttribute('pivot', new THREE.BufferAttribute(pivots, 4));
    geometry.clearGroups();
    this.parts.push(geometry);
  }

  public box(finish: Surface, size: Triple, position: Triple, round = 0, pitch = 0): void {
    const geometry = round && this.fine ? new RoundedBoxGeometry(...size, round > 0.025 ? 2 : 1, round) : new THREE.BoxGeometry(...size);
    this.add(geometry.rotateX(pitch).translate(...position), finish);
  }

  public ball(finish: Surface, radii: Triple, position: Triple): void {
    const [across, down] = this.fine ? Math.max(...radii) < 0.08 ? [8, 6] : [16, 11] : [8, 5];
    this.add(new THREE.SphereGeometry(1, across, down).scale(...radii).translate(...position), finish);
  }

  public rod(finish: Surface, from: Triple, to: Triple, radius: number, endRadius = radius): void {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const geometry = new THREE.CylinderGeometry(endRadius, radius, a.distanceTo(b), this.fine ? radius < 0.022 ? 6 : 12 : 5);
    const direction = b.clone().sub(a).normalize();
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction));
    this.add(geometry.translate(...a.add(b).multiplyScalar(0.5).toArray()), finish);
  }

  /** Smooth sheet over rows of points. Each row runs from the +X side over the top to the -X side, and rows advance along +Z. */
  public skin(rows: Triple[][], finishAt: Surface | ((row: number, column: number) => Surface), region?: Region): void {
    const columns = rows[0].length;
    const index: number[] = [];
    for (let i = 0; i < rows.length - 1; i++) {
      for (let j = 0; j < columns - 1; j++) {
        const a = i * columns + j;
        index.push(a, a + 1, a + columns, a + 1, a + columns + 1, a + columns);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(rows.flat(2), 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(rows.flatMap((row, i) =>
      row.flatMap((_, j) => [i / (rows.length - 1), j / (columns - 1)])), 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    this.add(geometry, typeof finishAt === 'function' ? triangle => {
      const quad = Math.floor(triangle / 2);
      return finishAt(Math.floor(quad / (columns - 1)), quad % (columns - 1));
    } : finishAt, region);
  }

  /**
   * Bodywork from cross sections. `section` gives the +X half from the sill to the centre of the roof.
   * Both ends curve in to the centre line over the depth of `dome`, drawing slightly toward height `middle`.
   */
  public body(
    [back, front]: [number, number], section: (z: number) => [number, number][],
    finishAt: (z: number, column: number, side: number) => Surface,
    options: { step?: number; cuts?: number[]; dome?: number; middle?: number; corner?: number } = {}
  ): void {
    const { step = 0.06, cuts = [], dome = 0.12, middle = 0.6, corner = 3 } = options;
    const closing = (this.fine ? [0.3, 0.55, 0.75, 0.88, 0.96, 1] : [0.8, 1]).map(s => dome * (1 - s));
    const stations = new Set<number>([...cuts, ...closing.flatMap(inset => [back + inset, front - inset])]);
    const spacing = this.fine ? step : step * 4;
    const count = Math.ceil((front - back - 2 * dome) / spacing);
    for (let i = 0; i <= count; i++) stations.add(back + dome + (front - back - 2 * dome) * i / count);
    const zs = [...stations].filter(z => z >= back && z <= front).sort((a, b) => a - b);
    const rows = zs.map(z => {
      const depth = Math.max(0, 1 - Math.min(z - back, front - z) / dome);
      const scale = (1 - Math.min(1, depth) ** corner) ** (1 / corner);
      const half = section(z).map(([x, y]): Triple => [x * scale, middle + (y - middle) * (0.86 + 0.14 * scale), z]);
      return [...half, ...half.slice(0, -1).reverse().map(([x, y]): Triple => [-x, y, z])];
    });
    const last = rows[0].length - 2;
    this.skin(rows, (row, column) => {
      const right = column > last / 2;
      return finishAt((zs[row] + zs[row + 1]) / 2, right ? last - column : column, right ? -1 : 1);
    });
  }

  /** Flat or slightly bowed sheet. `turn` 0 faces forward, PI backward and PI / 2 the +X side. */
  public panel(
    finish: Surface, [width, height]: [number, number], position: Triple,
    { turn = 0, tilt = 0, bow = 0, region }: { turn?: number; tilt?: number; bow?: number; region?: Region } = {}
  ): void {
    const geometry = new THREE.PlaneGeometry(width, height, bow ? 8 : 1, 1);
    const point = geometry.getAttribute('position');
    for (let i = 0; i < point.count; i++) point.setZ(i, -bow * Math.abs(2 * point.getX(i) / width) ** 3);
    geometry.computeVertexNormals();
    this.add(geometry.rotateX(tilt).rotateY(turn).translate(...position), finish, region);
  }

  /** Tyre on a pressed steel rim. The hub faces away from the vehicle. */
  public wheel(radius: number, width: number, x: number, z: number): void {
    const half = width / 2, rim = radius * 0.58, side = x < 0 ? -1 : 1, edge = radius * 0.06;
    const turned = (profile: number[][], finish: Surface) => this.add(
      new THREE.LatheGeometry(profile.map(([r, out]) => new THREE.Vector2(r, out)), this.fine ? 32 : 12)
        .rotateZ(-side * Math.PI / 2).translate(x, radius, z), finish);
    this.pivot = [radius, z, radius, 0];
    turned([[rim, -half], [radius - edge * 1.5, -half], [radius - edge * 0.4, -half + edge * 0.5], [radius, -half + edge * 1.6],
      [radius, half - edge * 1.6], [radius - edge * 0.4, half - edge * 0.5], [radius - edge * 1.5, half], [rim, half - 0.01]], RUBBER);
    turned([[rim, half - 0.01], [rim * 0.94, half - 0.005], [rim * 0.88, half - 0.045], [rim * 0.4, half - 0.06],
      [rim * 0.36, half - 0.02], [0, half - 0.015]], STEEL);
    for (let i = 0; this.fine && i < 8; i++) {
      this.add(new THREE.CylinderGeometry(rim * 0.12, rim * 0.12, 0.012, 10).rotateZ(Math.PI / 2).translate(0, rim * 0.65, 0)
        .rotateX(i * Math.PI / 4).translate(x + side * (half - 0.052), radius, z), RUBBER);
    }
    this.pivot = [0, 0, 0, 0];
  }
}
