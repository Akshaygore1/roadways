import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { batch, box, iron, ivory, rod, rubber, steel, tube } from './Coachwork';
import { weather } from './Weathering';

function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Moulded lens: vertical flutes, a brighter bulb area and a dark rim. */
const lensMap = paint(96, 96, ctx => {
  for (let x = 0; x < 96; x++) {
    const flute = 168 + 70 * Math.sin(x / 96 * Math.PI * 22);
    ctx.fillStyle = `rgb(${flute},${flute},${flute})`;
    ctx.fillRect(x, 0, 1, 96);
  }
  const bulb = ctx.createRadialGradient(48, 48, 2, 48, 48, 62);
  bulb.addColorStop(0, 'rgba(255,255,255,0.85)');
  bulb.addColorStop(0.4, 'rgba(255,255,255,0.1)');
  bulb.addColorStop(1, 'rgba(0,0,0,0.8)');
  ctx.fillStyle = bulb;
  ctx.fillRect(0, 0, 96, 96);
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 5;
  ctx.strokeRect(0, 0, 96, 96);
});

export function lens(color: number, emissive = 0x000000): T.MeshPhysicalMaterial {
  return new T.MeshPhysicalMaterial({
    color, emissive, map: lensMap, emissiveMap: lensMap, bumpMap: lensMap, bumpScale: 1.5,
    roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08
  });
}

const chrome = new T.MeshStandardMaterial({ color: 0xd9dad6, metalness: 0.95, roughness: 0.17, side: T.DoubleSide });

function decal(parent: T.Group, map: T.Texture, w: number, h: number, x: number, y: number, z: number, turn = Math.PI): void {
  const face = new T.Mesh(
    new T.PlaneGeometry(w, h), weather(new T.MeshStandardMaterial({ map, roughness: 0.55 }), 'artwork')
  );
  face.position.set(x, y, z);
  face.rotation.y = turn;
  face.receiveShadow = true;
  parent.add(face);
}

/** Fixed fittings in vehicle coordinates, +Z forward. */
export function fittings(axles: number[], brake: T.Material): T.Group {
  const group = new T.Group();
  const white = lens(0xf2f0e6);
  const red = lens(0xb00d0a);
  for (const side of [-1, 1]) {
    // Three-section tail lamp. The indicator lens belongs to the cockpit's signal switch.
    box(group, rubber, 0.5, 0.18, 0.09, side * 0.94, 1.035, -5.0, 0.02);
    box(group, chrome, 0.47, 0.15, 0.02, side * 0.94, 1.035, -5.044, 0.008);
    box(group, brake, 0.142, 0.13, 0.034, side * 0.79, 1.035, -5.054, 0.011);
    box(group, white, 0.142, 0.13, 0.034, side * 1.09, 1.035, -5.054, 0.011);
    rod(group, chrome, [side * 0.62, 1.035, -4.99], [side * 0.62, 1.035, -5.02], 0.047, 24);
    rod(group, red, [side * 0.62, 1.035, -5.02], [side * 0.62, 1.035, -5.031], 0.04, 24);
    tube(group, rubber, [[side * 0.72, 1.1, -4.96], [side * 0.55, 1.16, -4.9], [side * 0.5, 1.12, -4.7]], 0.009);
    // Tailgate hinges and latch.
    for (const x of [0.32, 0.92]) {
      box(group, iron, 0.075, 0.2, 0.016, side * x, 1.42, -4.952, 0.004);
      rod(group, iron, [side * x - 0.055, 1.335, -4.965], [side * x + 0.055, 1.335, -4.965], 0.017, 10);
    }
    box(group, iron, 0.05, 0.13, 0.03, side * 1.245, 2.0, -4.955, 0.006);
    rod(group, steel, [side * 1.245, 2.05, -4.975], [side * 1.12, 1.98, -4.985], 0.011, 8);

    // Leaf packs bolted between the axle and chassis rail.
    for (const z of axles) {
      for (let i = 0; i < 7; i++) {
        const length = 1.02 - i * 0.12;
        const leaf = new T.BoxGeometry(0.076, 0.013, length, 1, 1, 12);
        const position = leaf.getAttribute('position');
        for (let k = 0; k < position.count; k++) position.setY(k, position.getY(k) + 0.42 * position.getZ(k) ** 2);
        leaf.computeVertexNormals();
        const part = new T.Mesh(leaf, iron);
        part.position.set(side * 0.574, 0.735 - i * 0.0155, z);
        group.add(part);
      }
      rod(group, iron, [side * 0.574, 0.84, z - 0.5], [side * 0.574, 0.97, z - 0.53], 0.024, 8);
      rod(group, iron, [side * 0.574, 0.84, z + 0.5], [side * 0.574, 0.95, z + 0.5], 0.024, 8);
    }

    // Cab corners: a rolled post over each square edge, with a quarter-round shoulder.
    rod(group, ivory, [side * 1.185, 0.99, 5.205], [side * 1.185, 2.03, 5.195], 0.052, 24);
    rod(group, chrome, [side * 1.185, 2.03, 5.195], [side * 1.185, 2.05, 5.195], 0.058, 24);
    // Rain gutter, grab rail and corner marker.
    tube(group, steel, [[side * 1.275, 3.02, 3.0], [side * 1.285, 3.035, 4.0], [side * 1.28, 3.02, 4.92]], 0.012);
    tube(group, chrome, [[side * 1.27, 1.5, 3.42], [side * 1.32, 1.53, 3.42], [side * 1.32, 2.4, 3.42], [side * 1.27, 2.43, 3.42]], 0.013);
    rod(group, chrome, [side * 1.13, 3.3, 5.03], [side * 1.13, 3.3, 5.09], 0.042, 20);
    // Paired trumpet horns on the roof rack.
    const horn = new T.LatheGeometry([[0.012, 0], [0.014, 0.2], [0.024, 0.33], [0.05, 0.42], [0.075, 0.45], [0.07, 0.452]]
      .map(([r, l]) => new T.Vector2(r, l)), 20);
    const trumpet = new T.Mesh(horn, chrome);
    trumpet.rotation.x = Math.PI / 2;
    trumpet.position.set(side * 0.93, 3.74, 4.5);
    group.add(trumpet);
    rod(group, iron, [side * 0.93, 3.62, 4.62], [side * 0.93, 3.74, 4.62], 0.014, 8);
  }
  for (const y of [0.965]) {
    for (const z of [-4.72]) {
      // Air reservoirs slung across the tail.
      rod(group, iron, [-0.36, y, z], [0.36, y, z], 0.105, 24);
      for (const x of [-0.24, 0.24]) rod(group, steel, [x - 0.014, y, z], [x + 0.014, y, z], 0.11, 24);
    }
  }
  tube(group, rubber, [[0.34, 0.95, -4.62], [0.44, 0.8, -4.4], [0.4, 0.66, -4.0], [0.2, 0.62, -3.8]], 0.011);
  tube(group, rubber, [[-0.34, 0.95, -4.62], [-0.46, 0.82, -4.3], [-0.38, 0.66, -4.02], [-0.2, 0.62, -3.8]], 0.011);

  // Tinted visor over the split screen.
  const visor = new T.CylinderGeometry(0.34, 0.34, 2.36, 10, 1, true, -0.2, 0.5).rotateZ(Math.PI / 2);
  const shade = new T.Mesh(visor, new T.MeshPhysicalMaterial({
    color: 0x0c2f22, roughness: 0.16, clearcoat: 1, side: T.DoubleSide
  }));
  shade.position.set(0, 2.87, 5.07);
  shade.rotation.x = -0.55;
  shade.castShadow = true;

  const tape = paint(512, 32, ctx => {
    ctx.fillStyle = '#d9d6cc';
    ctx.fillRect(0, 0, 512, 32);
    ctx.fillStyle = '#b3150f';
    for (let x = -32; x < 512; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 32);
      ctx.lineTo(x + 24, 32);
      ctx.lineTo(x + 48, 0);
      ctx.lineTo(x + 24, 0);
      ctx.fill();
    }
  });
  batch(group);
  group.add(shade);
  decal(group, tape, 2.36, 0.07, 0, 0.87, -4.988);
  decal(group, tape, 2.36, 0.07, 0, 0.66, -4.988);
  decal(group, paint(512, 112, ctx => {
    ctx.fillStyle = '#e7b81c';
    ctx.fillRect(0, 0, 512, 112);
    ctx.strokeStyle = '#17150f';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, 500, 100);
    ctx.fillStyle = '#17150f';
    ctx.font = 'bold 72px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('MH 12 AB 5763', 256, 60, 470);
  }), 0.56, 0.122, 0, 1.28, -4.99);
  return group;
}

interface Pendulum {
  pivot: T.Group;
  length: number;
  drag: number;
  damping: number;
  /** Mudflaps hinge fore and aft only. */
  hinged: boolean;
  swing: T.Vector2;
  velocity: T.Vector2;
}

/** Tassels, chains, charms and mudflaps that react to braking, cornering, bumps and wind. */
export class HangingTrim {
  public readonly group = new T.Group();
  private readonly pendulums: Pendulum[] = [];
  private time = 0;

  constructor(rearAxle: number) {
    const yarn = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: T.DoubleSide });
    const tassel = this.tassel();
    for (const side of [-1, 1]) {
      for (const [x, y, z, size] of [[1.2, 0.95, -5.0, 1.05], [0.5, 1.13, -5.0, 0.62], [1.16, 0.86, 5.4, 0.6], [1.522, 2.32, 4.85, 0.5]]) {
        const pivot = this.hang(side * x, y, z, 0.34 * size, 1, 1.6);
        const mesh = new T.Mesh(tassel, yarn);
        mesh.scale.setScalar(size);
        mesh.castShadow = true;
        pivot.add(mesh);
      }
      // Tailgate safety chain, looped between two eyes.
      const chain = new T.Mesh(this.chain(0.5, 0.3), iron);
      chain.castShadow = true;
      this.hang(side * 0.98, 1.36, -5.0, 0.3, 0.15, 1.2).add(chain);

      const flap = this.hang(side * 0.95, 1.16, rearAxle - 0.63, 0.8, 0.55, 3.2, true);
      box(flap, rubber, 0.62, 0.8, 0.016, 0, -0.41, 0, 0.006);
      batch(flap);
      const words = side > 0 ? ['BURI', 'NAZAR', 'WALE'] : ['TERA', 'MUNH', 'KALA'];
      decal(flap, paint(256, 320, ctx => {
        ctx.fillStyle = '#17181a';
        ctx.fillRect(0, 0, 256, 320);
        ctx.strokeStyle = '#d8a11c';
        ctx.lineWidth = 7;
        ctx.strokeRect(12, 12, 232, 296);
        ctx.fillStyle = '#e9e2cd';
        ctx.font = 'bold 62px Arial, sans-serif';
        ctx.textAlign = 'center';
        words.forEach((word, i) => ctx.fillText(word, 128, 98 + i * 78, 208));
      }), 0.56, 0.7, 0, -0.42, -0.011);
    }

    // Seven chillies and a lemon against the evil eye.
    const charm = this.hang(0, 0.8, 5.42, 0.3, 0.9, 1.1);
    const parts = new T.Group();
    const lemon = new T.MeshStandardMaterial({ color: 0xe3c51f, roughness: 0.45 });
    const chilli = new T.MeshStandardMaterial({ color: 0x2f6f1c, roughness: 0.35 });
    rod(parts, rubber, [0, 0, 0], [0, -0.3, 0], 0.003, 5);
    const fruit = new T.Mesh(new T.SphereGeometry(0.03, 14, 10).scale(1, 1.18, 1), lemon);
    fruit.position.y = -0.27;
    parts.add(fruit);
    for (let i = 0; i < 7; i++) {
      const pod = new T.Mesh(new T.ConeGeometry(0.0085, 0.1, 7), chilli);
      pod.position.set(0.03 * Math.sin(i * 2.4), -0.06 - i * 0.021, 0.012 * Math.cos(i * 2.4));
      pod.rotation.z = Math.PI + (i % 2 ? 0.95 : -0.95);
      parts.add(pod);
    }
    batch(parts);
    charm.add(parts);
    this.garland();
  }

  private hang(x: number, y: number, z: number, length: number, drag: number, damping: number, hinged = false): T.Group {
    const pivot = new T.Group();
    pivot.position.set(x, y, z);
    this.group.add(pivot);
    this.pendulums.push({ pivot, length, drag, damping, hinged, swing: new T.Vector2(), velocity: new T.Vector2() });
    return pivot;
  }

  /** Black yarn with red and gold binding. */
  private tassel(): T.BufferGeometry {
    const strands: T.BufferGeometry[] = [];
    const tint = (geometry: T.BufferGeometry, r: number, g: number, b: number) => {
      const count = geometry.getAttribute('position').count;
      geometry.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
      strands.push(geometry);
    };
    tint(new T.CylinderGeometry(0.006, 0.006, 0.08, 6).translate(0, -0.04, 0), 0.25, 0.02, 0.015);
    tint(new T.SphereGeometry(0.03, 12, 8).translate(0, -0.095, 0), 0.4, 0.02, 0.015);
    tint(new T.CylinderGeometry(0.026, 0.03, 0.022, 12).translate(0, -0.126, 0), 0.75, 0.42, 0.04);
    for (let i = 0; i < 46; i++) {
      const angle = i * 2.4, ring = 0.006 + 0.024 * Math.sqrt(i / 46);
      const x = Math.cos(angle) * ring, z = Math.sin(angle) * ring;
      const length = 0.3 + 0.07 * Math.sin(i * 7.3);
      const strand = new T.CylinderGeometry(0.0035, 0.0045, length, 4, 3, true);
      const position = strand.getAttribute('position');
      for (let k = 0; k < position.count; k++) {
        const t = 0.5 - position.getY(k) / length;
        const spread = 1 + 0.75 * t + 0.2 * Math.sin(t * 5 + i);
        position.setXYZ(k, position.getX(k) + x * spread, -0.13 - t * length, position.getZ(k) + z * spread);
      }
      strand.computeVertexNormals();
      const tone = i % 9 === 0 ? [0.42, 0.02, 0.02] : [0.018, 0.016, 0.016];
      tint(strand, tone[0], tone[1], tone[2]);
    }
    return mergeGeometries(strands);
  }

  private chain(width: number, sag: number): T.BufferGeometry {
    const links: T.BufferGeometry[] = [];
    const curve = new T.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => {
      const t = i / 4 - 1;
      return new T.Vector3(t * width / 2, -sag * (1 - t * t), 0);
    }));
    const count = Math.round(curve.getLength() / 0.034);
    const matrix = new T.Matrix4(), turn = new T.Matrix4();
    for (let i = 0; i <= count; i++) {
      const link = new T.TorusGeometry(0.0135, 0.0042, 5, 10).scale(1.5, 1, 1);
      const tangent = curve.getTangentAt(i / count);
      matrix.makeRotationZ(Math.atan2(tangent.y, tangent.x)).multiply(turn.makeRotationX(i % 2 ? Math.PI / 2 : 0));
      links.push(link.applyMatrix4(matrix.setPosition(curve.getPointAt(i / count))));
    }
    return mergeGeometries(links);
  }

  /** Marigolds draped across the grille. */
  private garland(): void {
    const flowers: T.BufferGeometry[] = [];
    for (let i = 0; i < 96; i++) {
      const t = i / 95 * 2 - 1;
      const swag = Math.abs(((t + 1) * 1.5) % 1 - 0.5) * 2;
      const flower = new T.IcosahedronGeometry(0.03 + 0.004 * Math.sin(i * 5), 1);
      const position = flower.getAttribute('position');
      for (let k = 0; k < position.count; k++) {
        const ruffle = 1 + 0.2 * Math.sin(position.getX(k) * 400 + i) * Math.sin(position.getY(k) * 370);
        position.setXYZ(k, position.getX(k) * ruffle, position.getY(k) * ruffle, position.getZ(k) * 0.8);
      }
      flower.computeVertexNormals();
      const color = Math.floor(i / 4) % 2 ? [0.85, 0.2, 0.01] : [0.9, 0.46, 0.02];
      flower.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: position.count }, () => color).flat(), 3));
      flowers.push(flower.translate(t * 1.06, 1.97 - 0.2 * (1 - swag * swag), 5.335));
    }
    const mesh = new T.Mesh(mergeGeometries(flowers), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
    mesh.castShadow = true;
    this.group.add(mesh);
  }

  /** Accelerations are in vehicle axes, metres per second squared. */
  public update(delta: number, forward: number, sideways: number, bump: number, speed: number): void {
    this.time += delta;
    const steps = Math.max(1, Math.ceil(delta / 0.017));
    const dt = delta / steps;
    const wind = T.MathUtils.clamp(speed / 28, -0.4, 1.2);
    for (const [i, p] of this.pendulums.entries()) {
      const gravity = 9.8 / p.length;
      const gust = 0.5 + 0.5 * Math.sin(this.time * 7.1 + i * 2.3) * Math.sin(this.time * 3.3 + i);
      const push = p.drag * wind * Math.abs(wind) * (2.2 + 3.2 * gust);
      for (let step = 0; step < steps; step++) {
        const { swing, velocity } = p;
        velocity.x += (-gravity * Math.sin(swing.x) + (forward + push) / p.length + bump * 0.4 * Math.sin(i * 3) - velocity.x * p.damping) * dt;
        velocity.y += (-gravity * Math.sin(swing.y) - (sideways + gust * wind * p.drag * 0.8) / p.length - velocity.y * p.damping) * dt;
        swing.addScaledVector(velocity, dt);
        swing.x = T.MathUtils.clamp(swing.x, p.hinged ? -0.12 : -0.9, 1.15);
        swing.y = p.hinged ? 0 : T.MathUtils.clamp(swing.y, -0.9, 0.9);
      }
      // Positive swing trails toward the tail.
      p.pivot.rotation.set(p.swing.x, 0, p.swing.y);
    }
  }
}
