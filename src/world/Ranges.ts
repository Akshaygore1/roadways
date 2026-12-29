import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import { randomSequence } from '../core/Random';

/** A continuous skyline outside the streamed road. */
export function createRanges(seed: number): THREE.Mesh {
  const noise = createNoise2D(randomSequence(seed));
  const segments = 768;
  const positions: number[] = [];
  const colors: number[] = [];
  const triangles: number[] = [];
  for (let layer = 0; layer < 3; layer++) {
    const distance = 1040 + layer * 750;
    // Sample by direction so the far ridges stay broad and folds run down the face.
    const profile = Array.from({ length: segments }, (_, i) => {
      const angle = i * Math.PI * 2 / segments;
      const x = Math.sin(angle), z = Math.cos(angle);
      const scale = 3.2 - layer * 0.55;
      const mass = noise(x * scale + layer * 12, z * scale);
      const plateau = THREE.MathUtils.smoothstep(mass, -0.65, 0.48);
      const fold = noise(x * 8, z * 8 + layer * 9);
      const crags = noise(x * 27 + layer * 7, z * 27);
      // Flat-topped basalt caps break into steep, fluted scarps above the foothills.
      const cap = THREE.MathUtils.smoothstep(mass + fold * 0.27, 0.04, 0.22);
      const height = 0.025 + layer * 0.052 + plateau * 0.073 + cap * 0.056
        + (fold * 0.021 + crags * 0.006) / (1 + layer);
      return { x, z, height, fold, crags, cap };
    });
    for (let row = 0; row <= 15; row++) {
      const t = row / 15;
      const radius = distance + t * 360;
      for (let i = 0; i < segments; i++) {
        const { x, z, height, fold, crags, cap } = profile[i];
        const spur = (fold * 0.024 + crags * 0.008) * Math.sin(t * Math.PI);
        const cliff = THREE.MathUtils.smoothstep(t, 0.71, 0.86);
        const rise = THREE.MathUtils.lerp(-0.27, height, 1 - (1 - t) ** 2);
        const y = radius * (rise + spur - cap * 0.045 * (1 - cliff) * t);
        const shade = 0.82 + 0.12 * crags + 0.16 * fold;
        const exposed = cap * Math.sin(cliff * Math.PI);
        const haze = layer * 0.021;
        colors.push(shade * (0.072 + exposed * 0.035) + haze,
          shade * (0.114 - exposed * 0.024) + haze, shade * 0.086 + haze * 1.6);
        const n = positions.length / 3;
        positions.push(x * radius, y, z * radius);
        if (row > 0) {
          const next = i === segments - 1 ? n + 1 - segments : n + 1;
          triangles.push(n - segments, n, next, n - segments, next, next - segments);
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  return new THREE.Mesh(geometry, material);
}
