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
    for (let row = 0; row <= 15; row++) {
      const t = row / 15;
      const radius = distance + t * 360;
      for (let i = 0; i < segments; i++) {
        const angle = i * Math.PI * 2 / segments;
        const x = radius * Math.sin(angle);
        const z = radius * Math.cos(angle);
        const a = noise(x * 0.0017, z * 0.0017);
        const fold = 1 - Math.abs(noise(x * 0.004, z * 0.004));
        const crags = noise(x * 0.013, z * 0.013) + 0.36 * noise(x * 0.04, z * 0.04);
        const height = 0.07 + layer * 0.054 + a * 0.073 + fold * fold * 0.061 + crags * 0.019;
        const y = radius * THREE.MathUtils.lerp(-0.27, height, 1 - (1 - t) ** 2);
        const shade = 0.8 + 0.22 * crags + 0.1 * fold;
        colors.push(shade * 0.085, shade * 0.118, shade * 0.105);
        const n = positions.length / 3;
        positions.push(x, y, z);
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
      mist = clamp(0.38 + (radius - 1310.0) * 0.00025 + 0.46 * (1.0 - smoothstep(-0.03, 0.13, position.y / radius)), 0.0, 1.0);
    `);
    shader.fragmentShader = 'varying float mist;\n' + shader.fragmentShader.replace('#include <fog_fragment>', `
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, min(1.0, mist * (0.78 + fogDensity * 90.0)));
    `);
  };
  return new THREE.Mesh(geometry, material);
}
