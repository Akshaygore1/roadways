import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';

/** A continuous skyline outside the streamed road. Valleys catch more haze than summits. */
export function createRanges(): THREE.Mesh {
  const noise = createNoise2D();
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
      const height = 0.025 + layer * 0.048 + plateau * 0.092
        + (fold * 0.021 + crags * 0.006) / (1 + layer);
      return { x, z, height, fold, crags };
    });
    for (let row = 0; row <= 15; row++) {
      const t = row / 15;
      const radius = distance + t * 360;
      for (let i = 0; i < segments; i++) {
        const { x, z, height, fold, crags } = profile[i];
        const spur = (fold * 0.024 + crags * 0.008) * Math.sin(t * Math.PI);
        const y = radius * (THREE.MathUtils.lerp(-0.27, height, 1 - (1 - t) ** 2) + spur);
        const shade = 0.82 + 0.12 * crags + 0.16 * fold;
        colors.push(shade * 0.085, shade * 0.118, shade * 0.105);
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
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying float mist;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float radius = length(position.xz);
      mist = clamp(0.31 + (radius - 1310.0) * 0.00029 + 0.42 * (1.0 - smoothstep(-0.07, 0.11, position.y / radius)), 0.0, 1.0);
    `);
    shader.fragmentShader = 'varying float mist;\n' + shader.fragmentShader.replace('#include <fog_fragment>', `
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, min(1.0, mist * (0.78 + fogDensity * 90.0)));
    `);
  };
  return new THREE.Mesh(geometry, material);
}
