import * as T from 'three';
import { createNoise2D } from 'simplex-noise';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { surface } from '../world/Surface';
import { weather } from './Weathering';

// Cargo body rails sit inside x = 1.30, y = 3.72, z = -4.96 to 2.79. Hooks match the existing rings.
const TIES = [-4.9, -3.81, -2.715, -1.63, -0.54, 0.545, 1.635, 2.725];
const HALF = 1.385, SHOULDER = 3.79, ROUND = 0.34, HEM = 2.84, CROWN = 0.27;
const FRONT = 2.84, REAR = -5.0;
const FLAT = HALF - ROUND, BEND = ROUND * Math.PI / 2, HANG = SHOULDER - ROUND - HEM;
const REACH = FLAT + BEND + HANG;
const { smoothstep, lerp, clamp } = T.MathUtils;

let seed = 5763;
const noise = createNoise2D(() => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const ridge = (x: number, y: number) => 1 - Math.abs(noise(x, y));

/** Loose cloth over sacks, pinched under each rope. u runs from one hem over the top to the other. */
function cloth(u: number, z: number, out: T.Vector3): T.Vector3 {
  const side = Math.sign(u), d = Math.abs(u) * REACH;
  const bend = clamp((d - FLAT) / ROUND, 0, Math.PI / 2);
  const nx = Math.sin(bend), ny = Math.cos(bend);
  let x = Math.min(d, FLAT) + nx * ROUND;
  let y = SHOULDER - ROUND * (1 - ny) - Math.max(0, d - FLAT - BEND) + CROWN * (1 - (x / HALF) ** 2);

  let k = 0;
  for (let i = 1; i < TIES.length; i++) if (Math.abs(z - TIES[i]) < Math.abs(z - TIES[k])) k = i;
  const dz = z - TIES[k];
  const slack = Math.sin(Math.min(1, Math.abs(dz) / 0.545) * Math.PI / 2) ** 2;
  const hang = smoothstep(d, FLAT + BEND * 0.6, REACH);

  // Creases fan out of the hook that pulls each rope tight.
  const h = Math.max(0.05, y - 2.5);
  const angle = Math.atan2(dz, h);
  const fan = Math.max(0, 1 - Math.abs(Math.sin(angle * 5.5 + k * 1.7 + side))) ** 2
    * smoothstep(Math.abs(angle), 0.04, 0.3) * Math.exp(-0.75 * Math.hypot(dz, h));
  const sacks = noise(z * 1.05 + side * 3, x * 1.2) * 0.5 + 0.5;
  const lift = slack * lerp(0.03 + 0.095 * sacks, 0.02 + 0.05 * noise(z * 1.3 + side * 7, y * 1.6), hang)
    + fan * 0.1 * hang
    + ridge(z * 1.5 + y * 0.9, y * 1.9 - z * 0.6 + x) ** 5 * 0.036
    + ridge(z * 3.8 - y, y * 4.2 + x * 2 + 9) ** 4 * 0.013
    - 0.022 * Math.exp(-((dz / 0.05) ** 2));

  x += nx * Math.max(-0.028, lift);
  y += ny * Math.max(-0.028, lift);
  y += hang * hang * (0.13 * slack - 0.1 * (1 - slack) + 0.045 * noise(z * 2.2, side * 4));
  return out.set(side * x, y, z);
}

/** Olive canvas with sewn panels, faded shoulders, stains and mismatched repairs. */
function canvasMap(): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  ctx.fillStyle = '#5d5b48';
  ctx.fillRect(0, 0, width, height);
  const stain = (x: number, y: number, r: number, color: string) => {
    const fade = ctx.createRadialGradient(x, y, 0, x, y, r);
    fade.addColorStop(0, color);
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  for (let i = 0; i < 420; i++) {
    const color = i % 3 === 0 ? 'rgba(148,138,108,0.13)' : i % 3 === 1 ? 'rgba(34,34,26,0.16)' : 'rgba(92,70,46,0.12)';
    stain(Math.random() * width, Math.random() * height, 25 + Math.random() * 150, color);
  }
  const bleach = ctx.createLinearGradient(0, 0, 0, height);
  bleach.addColorStop(0, 'rgba(30,26,18,0.42)');
  bleach.addColorStop(0.24, 'rgba(0,0,0,0)');
  bleach.addColorStop(0.5, 'rgba(176,166,132,0.3)');
  bleach.addColorStop(0.76, 'rgba(0,0,0,0)');
  bleach.addColorStop(1, 'rgba(30,26,18,0.42)');
  ctx.fillStyle = bleach;
  ctx.fillRect(0, 0, width, height);
  const seam = (x0: number, y0: number, x1: number, y1: number) => {
    ctx.setLineDash([]);
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(24,23,17,0.6)';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = 'rgba(190,178,140,0.55)';
    ctx.stroke();
  };
  for (let x = 170; x < width; x += 330) seam(x, 0, x, height);
  for (const y of [20, height - 20, height * 0.36, height * 0.64]) seam(0, y, width, y);
  for (const [x, y, w, h, color] of [
    [420, 190, 120, 84, '#6f6a50'], [1180, 772, 150, 96, '#474a3d'], [1640, 236, 88, 112, '#7a6a4c'], [760, 520, 130, 100, '#4b4c40']
  ] as const) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.09 * Math.sin(x));
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    seam(0, 0, w, 0);
    seam(w, 0, w, h);
    seam(w, h, 0, h);
    seam(0, h, 0, 0);
    ctx.restore();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function ropeMap(): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#9c7f55';
  ctx.fillRect(0, 0, 32, 32);
  ctx.strokeStyle = '#4c3920';
  ctx.lineWidth = 5;
  for (const x of [-32, 0, 32]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 32, 32);
    ctx.stroke();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export class Tarpaulin {
  public readonly group = new T.Group();
  private readonly time = { value: 0 };
  private readonly wind = { value: 0 };

  constructor() {
    const material = weather(new T.MeshStandardMaterial({
      map: canvasMap(), normalMap: surface('denim_fabric_nor_gl'), normalScale: new T.Vector2(0.5, 0.5),
      roughness: 0.94, side: T.DoubleSide
    }), 'matte');
    material.normalMap!.repeat.set(34, 18);
    const weathered = material.onBeforeCompile;
    material.customProgramCacheKey = () => 'truck-tarpaulin';
    material.onBeforeCompile = (shader, renderer) => {
      weathered.call(material, shader, renderer);
      Object.assign(shader.uniforms, { flutterTime: this.time, flutterWind: this.wind });
      // The free hem ripples between hooks at speed.
      shader.vertexShader = 'attribute float loose;\nuniform float flutterTime, flutterWind;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', `#include <begin_vertex>
        transformed += normal * loose * flutterWind * (0.6 * sin(position.z * 5.0 + position.x * 4.0 + flutterTime * 17.0)
          + 0.4 * sin(position.z * 11.0 - position.x * 7.0 + flutterTime * 29.0));`
      );
    };
    const sheet = new T.Mesh(this.sheet(), material);
    const rope = weather(new T.MeshStandardMaterial({ map: ropeMap(), roughness: 1 }), 'matte');
    const ropes = new T.Mesh(this.ropes(), rope);
    for (const mesh of [sheet, ropes]) {
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }
  }

  public update(delta: number, speed: number): void {
    this.time.value = (this.time.value + delta) % 1000;
    this.wind.value = 0.03 * smoothstep(Math.abs(speed), 5, 30);
  }

  private sheet(): T.BufferGeometry {
    const columns = 120, along = 190, drop = 26;
    const positions: number[] = [], uvs: number[] = [], loose: number[] = [], indices: number[] = [];
    const p = new T.Vector3();
    const row = (z: number, end: number, t: number) => {
      for (let c = 0; c <= columns; c++) {
        const u = c / columns * 2 - 1;
        cloth(u, z, p);
        const tie = Math.min(...TIES.map(k => Math.abs(z - k)));
        let free = smoothstep(Math.abs(u) * REACH, FLAT + BEND, REACH) * smoothstep(tie, 0.06, 0.5);
        if (end) {
          // Turn over the last rail, then hang in soft pleats with the corners gathered in.
          const turn = Math.min(1, t * 6) * Math.PI / 2;
          const base = (end < 0 ? 3.06 : 3.0) - 0.075 * Math.cos(p.x * 2.3) + 0.03 * noise(p.x * 2.4, end * 5);
          const top = p.y;
          if (top > base) p.y = lerp(top, base, t) - 0.05 * (1 - Math.cos(turn)) * (1 - t);
          const gather = smoothstep(Math.abs(p.x), 0.7, 1.35);
          p.x *= 1 - 0.022 * Math.sin(turn);
          const pleat = ridge(p.x * 2.6 + t * 0.5, end * 3 + t * 0.35) ** 4 * 0.055 * t
            + Math.max(0, Math.sin(Math.abs(p.x) * 16 - t * 5)) ** 3 * 0.03 * gather
            + ridge(p.x * 1.7 - Math.sign(p.x) * t * 1.6, 7) ** 6 * 0.04;
          // The side drop has no end panel to pleat.
          p.z += end * (0.07 * Math.sin(turn) + pleat) * smoothstep(top, base, base + 0.3);
          free = t * t * (1 - gather) * 0.6;
        }
        positions.push(p.x, p.y, p.z);
        uvs.push((p.z + 5.2) / 8.2, 0.5 + u * 0.5 + (end ? t * 0.1 : 0));
        loose.push(free);
      }
    };
    for (let i = drop; i > 0; i--) row(FRONT, 1, i / drop);
    for (let i = 0; i <= along; i++) row(lerp(FRONT, REAR, i / along), 0, 0);
    for (let i = 1; i <= drop; i++) row(REAR, -1, i / drop);
    const rows = along + 2 * drop, stride = columns + 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        const a = r * stride + c, b = a + stride;
        indices.push(a, a + 1, b + 1, a, b + 1, b);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute('loose', new T.Float32BufferAttribute(loose, 1));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  private ropes(): T.BufferGeometry {
    const strands: T.BufferGeometry[] = [];
    const strand = (points: T.Vector3[], radius = 0.0125) => {
      const curve = new T.CatmullRomCurve3(points, false, 'centripetal');
      const length = curve.getLength();
      const tube = new T.TubeGeometry(curve, Math.max(6, Math.ceil(length * 16)), radius, 6);
      const uv = tube.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * length * 16);
      strands.push(tube);
    };
    const over = (u: number, z: number, gap = 0.014) => {
      const p = cloth(u, z, new T.Vector3());
      const bend = clamp((Math.abs(u) * REACH - FLAT) / ROUND, 0, Math.PI / 2);
      return p.add(new T.Vector3(Math.sign(u) * Math.sin(bend) * gap, Math.cos(bend) * gap, 0));
    };
    for (const z of TIES) {
      const points = [new T.Vector3(-1.335, 2.42, z)];
      for (let i = 0; i <= 44; i++) points.push(over((i / 44 * 2 - 1) * 0.985, z));
      points.push(new T.Vector3(1.335, 2.42, z));
      strand(points);
      // A turn around the hook and a short loose end.
      for (const side of [-1, 1]) {
        strand([[1.335, 2.44, 0], [1.36, 2.39, 0.025], [1.345, 2.33, 0.012], [1.35, 2.22, 0.03], [1.338, 2.12 + 0.05 * Math.sin(z * 9), 0.018]]
          .map(([x, y, dz]) => new T.Vector3(side * x, y, z + dz)), 0.0095);
      }
    }
    // Diagonal lashings keep the load from walking backwards.
    for (let k = 0; k < TIES.length - 1; k += 2) {
      for (const flip of [-1, 1]) {
        const points: T.Vector3[] = [];
        for (let i = 0; i <= 40; i++) {
          const t = i / 40;
          points.push(over(flip * (t * 2 - 1) * 0.6, lerp(TIES[k], TIES[k + 1], t), 0.018));
        }
        strand(points, 0.0105);
      }
    }
    for (const side of [-1, 1]) {
      strand([[-0.9, 3.8, -5.15], [0.1, 3.2, -5.175], [0.72, 2.84, -5.09], [1.22, 2.5, -5.0], [1.3, 2.42, -4.93]]
        .map(([x, y, z]) => new T.Vector3(side * x, y, z)));
      strand([-4.0, -4.5, -4.9].map(z => over(-side * 0.95 / REACH, z, 0.02))
        .concat(new T.Vector3(-side * 0.93, 3.95, -5.1), new T.Vector3(-side * 0.9, 3.8, -5.15)));
    }
    return mergeGeometries(strands);
  }
}
