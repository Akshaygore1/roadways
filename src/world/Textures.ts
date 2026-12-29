import * as THREE from 'three';
import { randomSequence } from '../core/Random';
import type { RoadProfile } from './RoadProfile';
import { createNoise2D } from 'simplex-noise';

export class TextureGenerator {
  /** Transparent painted lettering for the truck's outward-facing sign planes. */
  public static createTruckLetteringTexture(text: string, color: string): { texture: THREE.CanvasTexture; aspect: number } {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const font = 'bold 80px Arial, sans-serif';
    ctx.font = font;
    canvas.width = Math.ceil(ctx.measureText(text).width + 16);
    canvas.height = 112;
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return { texture, aspect: canvas.width / canvas.height };
  }

  /**
   * Generates high-fidelity 2-lane Indian highway asphalt texture (1024x2048).
   * Features:
   * - Multi-scale asphalt bitumen aggregate grain with micro-roughness
   * - Darker tire contact wear tracks where heavy trucks and vehicles drive
   * - Weathered thermoplastic white dashed center divider (3m stripe, 3m gap)
   * - Solid white edge boundary lines with subtle edge feathering
   */
  public static createRoadTexture({ width, lanesPerDirection, median }: RoadProfile): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 2048;
    const ctx = canvas.getContext('2d')!;

    const random = randomSequence(432);
    // 1. Base dark asphalt color
    ctx.fillStyle = '#222426';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 2. Multi-scale procedural aggregate noise
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      // Coarse grain + fine aggregate
      const grain = (random() - 0.5) * 28 + (random() - 0.5) * 14;
      data[i] = Math.min(255, Math.max(0, data[i] + grain));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + grain));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + grain));
    }
    ctx.putImageData(imgData, 0, 0);

    // 3. Dark tire contact wear tracks in left and right lanes
    const scale = 9 / width;                       // lines keep their size on wider roads
    const halfMedian = median / width / 2 * canvas.width;
    const lane = (canvas.width / 2 - halfMedian) / lanesPerDirection;
    for (let i = 0; i < lanesPerDirection * 2; i++) {
      const left = i < lanesPerDirection ? i * lane : canvas.width / 2 + halfMedian + (i - lanesPerDirection) * lane;
      const tracks = ctx.createLinearGradient(left, 0, left + lane, 0);
      for (const [stop, alpha] of [[0, 0], [0.27, 0.31], [0.5, 0.04], [0.73, 0.31], [1, 0.02]]) {
        tracks.addColorStop(stop, `rgba(10,12,15,${alpha})`);
      }
      ctx.fillStyle = tracks;
      ctx.fillRect(left, 0, lane, canvas.height);
    }

    // Dust dragged along the pavement lip, fading into the outer wheel path.
    for (const x of [0, canvas.width]) {
      const inward = x === 0 ? 1 : -1;
      const dust = ctx.createLinearGradient(x, 0, x + inward * 112 * scale, 0);
      dust.addColorStop(0, 'rgba(142,111,76,.65)');
      dust.addColorStop(0.5, 'rgba(122,97,69,.19)');
      dust.addColorStop(1, 'rgba(111,85,58,0)');
      ctx.fillStyle = dust;
      ctx.fillRect(x, 0, inward * 112 * scale, canvas.height);
    }

    // 4. Road edge solid white boundary lines
    ctx.strokeStyle = '#e8ebed';
    ctx.lineWidth = 18 * scale;
    const margin = 48 * scale;
    ctx.beginPath();
    for (const x of [margin, canvas.width - margin]) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
    }
    ctx.stroke();
    if (halfMedian) {
      ctx.fillStyle = '#5d5952';
      ctx.fillRect(canvas.width / 2 - halfMedian * 0.6, 0, halfMedian * 1.2, canvas.height);
      ctx.strokeStyle = '#e0b02c';
      ctx.beginPath();
      for (const x of [canvas.width / 2 - halfMedian * 0.8, canvas.width / 2 + halfMedian * 0.8]) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
      }
      ctx.stroke();
    }

    // 5. Center dashed white line (Indian Highway standard 3m paint, 3m gap)
    ctx.strokeStyle = '#e8e7dd';
    ctx.lineWidth = 16 * scale;
    ctx.lineCap = 'butt';
    ctx.setLineDash([canvas.height / 4, canvas.height / 4]);
    ctx.lineDashOffset = 0;
    ctx.beginPath();
    const dashes = lanesPerDirection === 1 ? [canvas.width / 2] : [lane, canvas.width - lane];
    for (const x of dashes) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
    }
    ctx.stroke();

    // Small chips on all three stripes, with most wear concentrated at the edges.
    ctx.fillStyle = 'rgba(36, 34, 31, 0.48)';
    for (const x of [margin, ...dashes, canvas.width - margin]) {
      for (let i = 0; i < 1300; i++) {
        const edge = (random() < 0.5 ? -1 : 1) * scale * (8 - 8 * random() ** 3);
        ctx.fillRect(x + edge - 1, random() * canvas.height, 1 + random() * 3, 1 + random() * 6);
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 16;
    return texture;
  }

  /**
   * One-off road damage over 120 m, independent of the short painted tile.
   * Red darkens (tar, cracks, oil), green bleaches (old patches), blue breaks up the sandy edge.
   */
  public static createRoadWear(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 4096;
    const ctx = canvas.getContext('2d')!;
    const { width, height } = canvas;
    const metreX = width / 9, metreY = height / 120;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'lighter';
    // Repeat strokes that cross either end so the tile has no transverse seam.
    const wrapped = (draw: () => void) => {
      for (const shift of [-height, 0, height]) {
        ctx.save();
        ctx.translate(0, shift);
        draw();
        ctx.restore();
      }
    };
    const blot = (x: number, y: number, rx: number, ry: number, color: string) => wrapped(() => {
      ctx.translate(x, y);
      ctx.scale(rx * metreX, ry * metreY);
      const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      fade.addColorStop(0, color);
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fade;
      ctx.fillRect(-1, -1, 2, 2);
    });
    const wander = (x: number, y: number, dx: number, dy: number, steps: number, line: number, color: string) => {
      const points: [number, number][] = [[x, y]];
      for (let i = 0; i < steps; i++) {
        x += (dx + (Math.random() - 0.5) * 0.32) * metreX;
        y += (dy + (Math.random() - 0.5) * 0.32) * metreY;
        points.push([x, y]);
      }
      wrapped(() => {
        ctx.strokeStyle = color;
        ctx.lineWidth = line;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        points.forEach(([px, py]) => ctx.lineTo(px, py));
        ctx.stroke();
      });
    };

    for (let i = 0; i < 1500; i++) {
      blot(Math.random() * width, Math.random() * height, 0.12 + Math.random() * 0.5, 0.2 + Math.random() * 1.1, 'rgba(0,0,255,0.32)');
    }
    // Utility cuts and resurfaced strips, some fresh and some bleached.
    for (let i = 0; i < 9; i++) {
      const w = (0.7 + Math.random() * 1.9) * metreX, h = (1 + Math.random() * 5) * metreY;
      const x = metreX * 0.6 + Math.random() * (width - w - metreX * 1.2), y = Math.random() * height;
      wrapped(() => {
        ctx.fillStyle = i % 3 ? 'rgba(92,0,0,1)' : 'rgba(0,85,0,1)';
        ctx.fillRect(x, y, w, h);
        ctx.strokeStyle = 'rgba(110,0,0,1)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x, y, w, h);
      });
    }
    // Longitudinal fatigue cracks, sealed seams and short branches.
    for (let i = 0; i < 34; i++) {
      const x = Math.random() * width, y = Math.random() * height;
      const along = i % 3 !== 0;
      wander(x, y, along ? 0 : 0.3, along ? 0.42 : 0.03, 8 + Math.random() * 16, i % 7 ? 1 : 2.6, 'rgba(170,0,0,1)');
      if (along) wander(x, y, 0.22, 0.2, 5, 0.8, 'rgba(140,0,0,1)');
    }
    // Oil drips collect along the middle of each lane.
    for (let i = 0; i < 110; i++) {
      const lane = i % 2 ? 0.25 : 0.75;
      const size = 0.05 + Math.random() ** 3 * 0.5;
      blot((lane + (Math.random() - 0.5) * 0.09) * width, Math.random() * height, size, size * 1.7, 'rgba(150,0,0,1)');
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    return texture;
  }

  /** A 120 m wetness pattern, independent of the short painted road tile. */
  public static createPuddleMask(): THREE.DataTexture {
    const width = 192;
    const height = 2048;
    const pixels = new Uint8Array(width * height * 4);
    const noise = createNoise2D();

    // Blend both noise scales into the next tile to avoid a transverse seam.
    const sample = (x: number, v: number, scale: number, blend: number): number => {
      const value = noise(x, v * scale);
      return blend === 0 ? value : THREE.MathUtils.lerp(value, noise(x, (v - 1) * scale), blend);
    };

    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const trackDistance = Math.abs((u % 0.25) - 0.125);
      const rut = 1 - THREE.MathUtils.smoothstep(trackDistance, 0.01, 0.055);
      const edge = THREE.MathUtils.smoothstep(Math.abs(u - 0.5), 0.39, 0.48);
      for (let y = 0; y < height; y++) {
        const v = y / height;
        const blend = THREE.MathUtils.smoothstep(v, 0.9, 1);
        const basin = sample(u * 9, v, 32, blend);
        const ripple = sample(u * 46, v, 240, blend);
        const depth = basin + 0.18 * ripple + 0.42 * rut + 0.55 * edge;
        const water = THREE.MathUtils.smoothstep(depth, 0.48, 0.95);
        const offset = (y * width + x) * 4;
        pixels[offset] = Math.round(255 * water);
        pixels[offset + 3] = 255;
      }
    }

    const texture = new THREE.DataTexture(pixels, width, height);
    texture.wrapT = THREE.RepeatWrapping;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }

  /** Tileable loose gravel over compacted dust, with a normal map from the same stones. */
  public static createGravelTextures(): { map: THREE.DataTexture; normalMap: THREE.DataTexture } {
    const size = 512;
    const height = new Float32Array(size * size);
    const map = new Uint8Array(size * size * 4);
    const normal = new Uint8Array(size * size * 4);
    for (let i = 0; i < size * size; i++) {
      const grain = (Math.random() - 0.5) * 30;
      height[i] = Math.random() * 0.5;
      map.set([134 + grain, 114 + grain * 0.95, 91 + grain * 0.85, 255], i * 4);
    }
    for (let stone = 0; stone < 3400; stone++) {
      const radius = 1.6 + Math.random() ** 4 * 8;
      const stretch = 0.65 + Math.random() * 0.5;
      const angle = Math.random() * Math.PI;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const cx = Math.random() * size, cy = Math.random() * size;
      const tone = 86 + Math.random() * 82;
      const warm = 0.76 + Math.random() * 0.2;
      const reach = Math.ceil(radius / 0.65);
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const u = (dx * cos + dy * sin) / radius, v = (dy * cos - dx * sin) / (radius * stretch);
          const dome = 1 - u ** 4 - v ** 4 - u * u * v * v;
          if (dome <= 0) continue;
          const x = (Math.floor(cx) + dx + size) % size, y = (Math.floor(cy) + dy + size) % size;
          const i = y * size + x;
          const top = radius * 0.42 * Math.sqrt(dome);
          if (top < height[i]) continue;
          height[i] = top;
          const shade = tone * (0.7 + 0.3 * Math.sqrt(dome)) + (Math.random() - 0.5) * 14;
          map.set([shade, shade * (warm + 1) / 2, shade * warm, 255], i * 4);
        }
      }
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const at = (dx: number, dy: number) => height[((y + dy + size) % size) * size + (x + dx + size) % size];
        const nx = (at(-1, 0) - at(1, 0)) * 0.5, ny = (at(0, -1) - at(0, 1)) * 0.5;
        const scale = 127 / Math.hypot(nx, ny, 1);
        normal.set([128 + nx * scale, 128 + ny * scale, 128 + scale, 255], (y * size + x) * 4);
      }
    }
    const finish = (pixels: Uint8Array<ArrayBuffer>) => {
      const texture = new THREE.DataTexture(pixels, size, size);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.magFilter = THREE.LinearFilter;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.anisotropy = 8;
      texture.needsUpdate = true;
      return texture;
    };
    const color = finish(map);
    color.colorSpace = THREE.SRGBColorSpace;
    return { map: color, normalMap: finish(normal) };
  }

  /**
   * Generates galvanized steel W-beam guardrail texture.
   */
  public static createGuardrailTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;

    // Galvanized steel with weathering along the folds
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0.00, '#a8b0b8');
    grad.addColorStop(0.20, '#d0d8e0');
    grad.addColorStop(0.50, '#889098');
    grad.addColorStop(0.80, '#d0d8e0');
    grad.addColorStop(1.00, '#788088');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Weathered metallic grain
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const noise = (Math.random() - 0.5) * 20;
      data[i] = Math.min(255, Math.max(0, data[i] + noise));
      data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
      data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
    }
    ctx.putImageData(imgData, 0, 0);

    // Overlapping sheets with paired countersunk fasteners and zinc runoff.
    ctx.fillStyle = '#37425288';
    ctx.fillRect(0, 0, 2, 128);
    ctx.fillStyle = '#f0f3eeaa';
    ctx.fillRect(2, 0, 1, 128);
    for (const x of [6, 16]) {
      for (const y of [21, 50, 78, 107]) {
        ctx.fillStyle = '#70402c55';
        ctx.fillRect(x - 1, y, 2, 13);
        ctx.fillStyle = '#43484c';
        ctx.fillRect(x - 2, y - 4, 4, 9);
        ctx.fillStyle = '#ecf0ee';
        ctx.fillRect(x - 1, y - 4, 3, 5);
      }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  /**
   * Generates hand-painted roadside business boards for dhabas and chai stalls.
   */
  public static createRoadsideBusinessSignTexture(type: 'dhaba' | 'chai'): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    const isDhaba = type === 'dhaba';
    ctx.fillStyle = isDhaba ? '#f4b942' : '#d94b32';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = isDhaba ? '#1f5b3a' : '#f5d76e';
    ctx.lineWidth = 22;
    ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

    ctx.fillStyle = isDhaba ? '#183a2a' : '#fff4cf';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 92px "Arial Black", "Noto Sans Devanagari", sans-serif';
    ctx.fillText(isDhaba ? 'राजस्थान भोजनालय' : 'महाराष्ट्र चहा सेंटर', canvas.width * 0.5, 103, 898);

    ctx.fillStyle = isDhaba ? '#7b261b' : '#fff0b3';
    ctx.font = '700 40px "Noto Sans Devanagari", Arial, sans-serif';
    ctx.fillText(
      isDhaba ? 'RAJASTHAN BHOJANALAYA' : 'MASALA CHAI   •   POHA',
      canvas.width * 0.5,
      195
    );

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  /**
   * Generates authentic Indian truck cargo side (Dala) wooden art texture.
   */
  public static createTruckDalaSideTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    // 1. Vibrant orange-yellow wooden base
    ctx.fillStyle = '#e67300';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 2. Horizontal wooden slats shading
    const plankCount = 6;
    const plankHeight = canvas.height / plankCount;
    for (let i = 0; i < plankCount; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 190, 40, 0.25)' : 'rgba(180, 70, 0, 0.2)';
      ctx.fillRect(0, i * plankHeight, canvas.width, plankHeight);
      ctx.strokeStyle = 'rgba(70, 30, 0, 0.4)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, (i + 1) * plankHeight);
      ctx.lineTo(canvas.width, (i + 1) * plankHeight);
      ctx.stroke();
    }

    // 3. Top Decorative Border (Indian Flag / Tri-color chevron bands)
    const bandHeight = 28;
    ctx.fillStyle = '#ff9933';
    ctx.fillRect(0, 0, canvas.width, bandHeight);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, bandHeight, canvas.width, bandHeight);
    ctx.fillStyle = '#138808';
    ctx.fillRect(0, bandHeight * 2, canvas.width, bandHeight);

    // 4. Central decorative panels
    // Main banner background
    ctx.fillStyle = '#0055aa';
    ctx.fillRect(80, 120, canvas.width - 160, 150);
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 8;
    ctx.strokeRect(80, 120, canvas.width - 160, 150);

    // Inner yellow frame
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(90, 130, canvas.width - 180, 130);

    // Text: ALL INDIA PERMIT & GOODS CARRIER
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px "Outfit", sans-serif';
    ctx.shadowColor = '#000000';
    ctx.shadowBlur = 8;
    ctx.fillText('GOODS CARRIER', canvas.width / 2, 190);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#ffd700';
    ctx.font = 'bold 36px "Outfit", sans-serif';
    ctx.fillText('★ ALL INDIA PERMIT ★', canvas.width / 2, 240);

    // 5. Traditional Decorative Floral Medallions on Left & Right
    const drawMedallion = (cx: number, cy: number, radius: number) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#d62828';
      ctx.fill();
      ctx.strokeStyle = '#ffd700';
      ctx.lineWidth = 6;
      ctx.stroke();

      // Flower petals
      const petals = 8;
      for (let p = 0; p < petals; p++) {
        const angle = (p * Math.PI * 2) / petals;
        const px = cx + Math.cos(angle) * (radius * 0.65);
        const py = cy + Math.sin(angle) * (radius * 0.65);
        ctx.beginPath();
        ctx.arc(px, py, radius * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = '#fcbf49';
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    };

    drawMedallion(170, 380, 75);
    drawMedallion(canvas.width - 170, 380, 75);

    // Center slogan banner
    ctx.fillStyle = '#9b111e';
    ctx.fillRect(280, 330, canvas.width - 560, 100);
    ctx.strokeStyle = '#f4a261';
    ctx.lineWidth = 6;
    ctx.strokeRect(280, 330, canvas.width - 560, 100);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px "Outfit", sans-serif';
    ctx.fillText('MERA BHARAT MAHAN', canvas.width / 2, 392);

    // 6. Bottom chevron teeth border
    const toothWidth = 40;
    const toothHeight = 40;
    for (let x = 0; x < canvas.width; x += toothWidth) {
      ctx.fillStyle = (x / toothWidth) % 2 === 0 ? '#d90429' : '#ffdd00';
      ctx.beginPath();
      ctx.moveTo(x, canvas.height);
      ctx.lineTo(x + toothWidth / 2, canvas.height - toothHeight);
      ctx.lineTo(x + toothWidth, canvas.height);
      ctx.closePath();
      ctx.fill();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = 8;
    return texture;
  }

  /**
   * Generates iconic Indian truck tailgate texture with 'HORN OK PLEASE'.
   */
  public static createTruckTailgateTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 768;
    const ctx = canvas.getContext('2d')!;

    // 1. Rich Red / Crimson Base
    ctx.fillStyle = '#a61c1c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 2. Yellow Inner Panel Frame
    ctx.fillStyle = '#e69500';
    ctx.fillRect(30, 30, canvas.width - 60, canvas.height - 60);

    ctx.fillStyle = '#112233';
    ctx.fillRect(50, 50, canvas.width - 100, canvas.height - 100);

    // 3. Top Banner: "DEKHO MAGAR PYAAR SE" / "USE DIPPER AT NIGHT"
    ctx.fillStyle = '#e63946';
    ctx.fillRect(70, 70, canvas.width - 140, 80);
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 4;
    ctx.strokeRect(70, 70, canvas.width - 140, 80);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px "Outfit", sans-serif';
    ctx.fillText('★ USE DIPPER AT NIGHT ★', canvas.width / 2, 125);

    // 4. Centerpiece: The Legendary "HORN OK PLEASE"
    // Left Box: "HORN"
    ctx.fillStyle = '#ffbe0b';
    ctx.fillRect(90, 200, 260, 220);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(90, 200, 260, 220);

    ctx.fillStyle = '#1a1a1a';
    ctx.font = '900 68px "Outfit", sans-serif';
    ctx.fillText('HORN', 220, 335);

    // Middle Box: "OK" (Classic Octagon / Oval)
    ctx.fillStyle = '#d90429';
    ctx.beginPath();
    ctx.arc(canvas.width / 2, 310, 110, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 96px "Outfit", sans-serif';
    ctx.fillText('OK', canvas.width / 2, 345);

    // Right Box: "PLEASE"
    ctx.fillStyle = '#ffbe0b';
    ctx.fillRect(canvas.width - 350, 200, 260, 220);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.strokeRect(canvas.width - 350, 200, 260, 220);

    ctx.fillStyle = '#1a1a1a';
    ctx.font = '900 58px "Outfit", sans-serif';
    ctx.fillText('PLEASE', canvas.width - 220, 335);

    // 5. Lower Slogan: "BURI NAZAR WALE TERA MOOH KALA"
    ctx.fillStyle = '#065a60';
    ctx.fillRect(80, 470, canvas.width - 160, 90);
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 5;
    ctx.strokeRect(80, 470, canvas.width - 160, 90);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px "Outfit", sans-serif';
    ctx.fillText('बुरी नज़र वाले तेरा मुँह काला', canvas.width / 2, 530);

    // 6. Bottom Safety Warning: "KEEP DISTANCE"
    ctx.fillStyle = '#ffb703';
    ctx.font = 'bold 32px "JetBrains Mono", monospace';
    ctx.fillText('◀ KEEP DISTANCE ▶   SPEED: 40 KM/H', canvas.width / 2, 610);

    // 7. Bottom Red & White diagonal hazard stripes
    const stripeWidth = 50;
    const stripeHeight = 60;
    const stripeY = canvas.height - 110;
    for (let x = 60; x < canvas.width - 60; x += stripeWidth) {
      ctx.fillStyle = (x / stripeWidth) % 2 === 0 ? '#d90429' : '#ffffff';
      ctx.fillRect(x, stripeY, stripeWidth, stripeHeight);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = 8;
    return texture;
  }

  /**
   * Generates ornamental roof crown (Taj) texture for Indian truck cabin.
   */
  public static createTruckTajTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    // Golden / Brass sunburst background
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0, '#f9c74f');
    grad.addColorStop(0.5, '#f8961e');
    grad.addColorStop(1, '#9d0208');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Ornate peacock / sunburst rays
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
    ctx.lineWidth = 4;
    for (let a = 0; a < Math.PI; a += Math.PI / 16) {
      ctx.beginPath();
      ctx.moveTo(canvas.width / 2, canvas.height);
      ctx.lineTo(
        canvas.width / 2 + Math.cos(a) * 300,
        canvas.height - Math.sin(a) * 200
      );
      ctx.stroke();
    }

    // Central Auspicious Medallion
    ctx.beginPath();
    ctx.arc(canvas.width / 2, 130, 80, 0, Math.PI * 2);
    ctx.fillStyle = '#ae2012';
    ctx.fill();
    ctx.strokeStyle = '#ffd700';
    ctx.lineWidth = 6;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText('ॐ', canvas.width / 2, 150);

    // Top border diamonds
    const diaSize = 32;
    for (let x = 0; x < canvas.width; x += diaSize) {
      ctx.fillStyle = (x / diaSize) % 2 === 0 ? '#0077b6' : '#ffd166';
      ctx.beginPath();
      ctx.moveTo(x + diaSize / 2, 5);
      ctx.lineTo(x + diaSize, 25);
      ctx.lineTo(x + diaSize / 2, 45);
      ctx.lineTo(x, 25);
      ctx.closePath();
      ctx.fill();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.anisotropy = 8;
    return texture;
  }

  /**
   * Generates diagonal hazard warning stripes for bumpers.
   */
  public static createHazardStripeTexture(color1: string = '#ffd000', color2: string = '#111111'): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = color1;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = color2;
    const stripeW = 40;
    for (let x = -canvas.height; x < canvas.width + canvas.height; x += stripeW * 2) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + stripeW, 0);
      ctx.lineTo(x + stripeW + canvas.height, canvas.height);
      ctx.lineTo(x + canvas.height, canvas.height);
      ctx.closePath();
      ctx.fill();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
  }

  /**
   * Generates authentic black rubber mudflap texture with white lettering.
   */
  public static createMudflapTexture(text: string = 'STOP'): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;

    // Black textured rubber
    ctx.fillStyle = '#1c1e21';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // White border
    ctx.strokeStyle = '#e6e8eb';
    ctx.lineWidth = 10;
    ctx.strokeRect(15, 15, canvas.width - 30, canvas.height - 30);

    // White bold text
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e6e8eb';
    ctx.font = '900 64px "Outfit", sans-serif';
    ctx.fillText(text, canvas.width / 2, 145);

    const texture = new THREE.CanvasTexture(canvas);
    return texture;
  }
}
