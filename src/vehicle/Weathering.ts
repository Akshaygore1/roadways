import * as T from 'three';
import { createNoise2D } from 'simplex-noise';
import { CONFIG } from '../config';

export type Finish = 'paint' | 'artwork' | 'metal' | 'matte' | 'glass' | 'wheel';

/** 0 when dry, 1 in the monsoon. Shared by truck and traffic materials. */
export const truckWetness = { value: 0 };

let finishMap: T.Texture | undefined;

/** Shared 80 cm tile. RG encodes normal XY, B the roughness variation around 0.5. */
export function surfaceDetail(shader: T.WebGLProgramParametersWithUniforms, strength: string): void {
  if (!finishMap) {
    finishMap = new T.TextureLoader().load('/surfaces/fleet-finish.webp');
    finishMap.wrapS = finishMap.wrapT = T.RepeatWrapping;
    finishMap.anisotropy = 4;
  }
  shader.uniforms.finishMap = { value: finishMap };
  shader.fragmentShader = 'uniform sampler2D finishMap;\n' + shader.fragmentShader.replace(
    '#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      {
        vec3 detail = texture2D(finishMap, sheet / 0.8).rgb - 0.5;
        float amount = (${strength}) * (1.0 - 0.6 * wetness);
        roughnessFactor = clamp(roughnessFactor + detail.b * amount * 0.55, 0.045, 1.0);
        // Reconstruct the tangent frame from the same projection used for dirt.
        vec3 a = cross(dFdy(-vViewPosition), normal);
        vec3 b = cross(normal, dFdx(-vViewPosition));
        vec3 tangent = a * dFdx(sheet.x) + b * dFdy(sheet.x);
        vec3 bitangent = a * dFdx(sheet.y) + b * dFdy(sheet.y);
        float scale = inversesqrt(max(1e-16, max(dot(tangent, tangent), dot(bitangent, bitangent))));
        normal = normalize(normal + (detail.r * tangent + detail.g * bitangent) * scale * amount);
      }
    `
  );
}

const SIZE = 512;
let grimeMap: T.DataTexture | null = null;

/** Tileable masks over 2.2 m. Red is blotchy dirt, green is chips, blue is water runs, alpha is fine speckle. */
export function grime(): T.DataTexture {
  if (grimeMap) return grimeMap;
  const pixels = new Uint8Array(SIZE * SIZE * 4);
  const noise = createNoise2D();
  // Blend opposite edges so the tile wraps.
  const tiled = (x: number, y: number, fx: number, fy: number) => {
    const u = x / SIZE, v = y / SIZE;
    const at = (a: number, b: number) => noise(a * fx, b * fy);
    return (at(u, v) * (1 - u) + at(u - 1, v) * u) * (1 - v) + (at(u, v - 1) * (1 - u) + at(u - 1, v - 1) * u) * v;
  };
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      const blotch = tiled(x, y, 5, 5) * 0.55 + tiled(x, y, 14, 14) * 0.3 + tiled(x, y, 41, 41) * 0.2;
      pixels[i] = T.MathUtils.clamp(128 + blotch * 190, 0, 255);
      pixels[i + 2] = T.MathUtils.clamp((tiled(x, y, 60, 2.2) * 1.3 + tiled(x, y, 17, 1.4) - 0.15) * 255, 0, 255);
      pixels[i + 3] = Math.random() * 255;
    }
  }
  // Chips cluster where one knock has loosened the paint around it.
  for (let cluster = 0; cluster < 95; cluster++) {
    const cx = Math.random() * SIZE, cy = Math.random() * SIZE;
    const count = 2 + Math.random() * 7;
    for (let chip = 0; chip < count; chip++) {
      const spread = chip * 3.4;
      const px = cx + (Math.random() - 0.5) * spread, py = cy + (Math.random() - 0.5) * spread;
      const radius = 0.7 + Math.random() ** 4 * 5;
      const phase = Math.random() * 6;
      for (let dy = -8; dy <= 8; dy++) {
        for (let dx = -8; dx <= 8; dx++) {
          const angle = Math.atan2(dy, dx);
          const edge = radius * (1 + 0.32 * Math.sin(angle * 3 + phase) + 0.2 * Math.sin(angle * 7 + phase * 2));
          const cover = T.MathUtils.clamp(edge - Math.hypot(dx, dy) + 0.5, 0, 1) * 255;
          const x = (Math.floor(px + dx) + SIZE) % SIZE, y = (Math.floor(py + dy) + SIZE) % SIZE;
          const i = (y * SIZE + x) * 4 + 1;
          pixels[i] = Math.max(pixels[i], cover);
        }
      }
    }
  }
  grimeMap = new T.DataTexture(pixels, SIZE, SIZE);
  grimeMap.wrapS = grimeMap.wrapT = T.RepeatWrapping;
  grimeMap.magFilter = T.LinearFilter;
  grimeMap.minFilter = T.LinearMipmapLinearFilter;
  grimeMap.generateMipmaps = true;
  grimeMap.anisotropy = 8;
  grimeMap.needsUpdate = true;
  return grimeMap;
}

const splash = CONFIG.nationalTruck.axleZ
  .map(z => `exp(-5.0 * pow(abs(coach.z - (${(z - 0.62).toFixed(2)})), 2.0))`).join(' + ');

const patterns: Record<Exclude<Finish, 'wheel'>, string> = {
  paint: `
    // Sun-bleached patches, then rusty water runs, then knocks through to primer and steel.
    float grey = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(grey) * 1.12, 0.02 + 0.15 * broad.r);
    diffuseColor.rgb *= 0.84 + 0.3 * g.r;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.36, 0.26), g.b * upright * smoothstep(0.42, 0.7, broad.r) * 0.75);
    bareMetal = g.g * smoothstep(0.4, 0.62, broad.r + 0.22 * low);
    #ifndef FLAT_SHADED
      // Rolled edges lose paint first. Their interpolated normals turn quickly.
      float texel = length(fwidth(vCoach));
      float curve = length(fwidth(vNormal)) / max(texel, 0.00001);
      bareMetal = max(bareMetal, smoothstep(22.0, 70.0, curve) * smoothstep(0.42, 0.68, g.r) * (1.0 - smoothstep(0.004, 0.012, texel)));
    #endif
    exposedSteel = bareMetal * smoothstep(0.4, 0.7, g.r);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.045, 0.018), bareMetal);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.4, 0.37), exposedSteel);`,
  artwork: `
    diffuseColor.rgb *= 0.86 + 0.22 * g.r;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.5, 0.42, 0.34), g.b * smoothstep(0.45, 0.75, broad.r) * 0.6);`,
  metal: `
    bareMetal = smoothstep(0.6, 0.86, g.r * 0.6 + broad.r * 0.5 + 0.18 * low);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.058, 0.022) * (0.6 + g.r), bareMetal * 0.62);`,
  matte: `
    diffuseColor.rgb *= 0.8 + 0.4 * g.r;`,
  glass: `
    diffuseColor.a = max(diffuseColor.a, 0.3 * g.r * (1.0 - smoothstep(2.12, 2.34, coach.y)) + 0.05 * broad.r);`
};

/**
 * Road dirt, chipped enamel, rust and rain in vehicle space, so one pattern runs across
 * separate parts. Dust gathers low down, behind each wheel, on ledges and on the tailgate.
 */
export function weather<M extends T.MeshStandardMaterial>(material: M, finish: Finish): M {
  const wheel = finish === 'wheel';
  material.customProgramCacheKey = () => 'truck-' + finish;
  material.onBeforeCompile = shader => {
    shader.uniforms.grime = { value: grime() };
    shader.uniforms.wetness = truckWetness;
    shader.vertexShader = 'attribute vec3 coach;\nvarying vec3 vCoach;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>\nvCoach = ${wheel ? 'position' : 'coach'};`
    );
    const pattern = finish === 'wheel' ? `
      vec4 g = texture2D(grime, vec2(atan(vCoach.y, vCoach.z) * 0.6, vCoach.x + length(vCoach.yz)));
      float radius = length(vCoach.yz);
      // Mud cakes the sidewall and the well around the hub. The tread stays scrubbed.
      float dust = (0.1 + 0.34 * smoothstep(0.3, 0.42, radius) * (1.0 - smoothstep(0.5, 0.55, radius))
        + 0.22 * (1.0 - smoothstep(0.1, 0.27, radius))) * (0.55 + 0.75 * g.r);
      bareMetal = 0.0;
    ` : `
      vec3 coach = vCoach;
      vec3 facing = abs(normalize(cross(dFdx(coach), dFdy(coach))));
      sheet = facing.x > 0.6 ? coach.zy : facing.y > 0.7 ? coach.xz : coach.xy;
      vec4 g = texture2D(grime, sheet / 2.2);
      vec4 broad = texture2D(grime, sheet / 9.3 + 0.37);
      float upright = 1.0 - smoothstep(0.4, 0.8, facing.y);
      float low = 1.0 - smoothstep(0.45, 2.1, coach.y + (broad.r - 0.5) * 1.5);
      ${patterns[finish]}
      float thrown = (${splash}) * (1.0 - smoothstep(0.6, 1.75, coach.y + (g.r - 0.5) * 0.6));
      float dust = low * 0.3 + thrown * 0.42 + 0.3 * smoothstep(0.75, 0.97, facing.y)
        + 0.24 * (1.0 - smoothstep(-4.99, -4.7, coach.z)) * (1.0 - smoothstep(1.2, 3.0, coach.y));
      dust *= (0.1 + 1.6 * g.r * g.r + 0.3 * g.r) * (0.75 + 0.5 * g.a * g.r);
      ${finish === 'glass' || finish === 'artwork' ? 'dust *= 0.45;' : ''}
    `;
    shader.fragmentShader = `
      varying vec3 vCoach;
      uniform sampler2D grime;
      uniform float wetness;
      float bareMetal = 0.0, exposedSteel = 0.0, soiled = 0.0;
      vec2 sheet = vec2(0.0);
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      {
        ${pattern}
        soiled = clamp(dust, 0.0, 0.88) * (1.0 - 0.35 * wetness);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.235, 0.17, 0.112) * (0.65 + 0.6 * g.r) * (1.0 - 0.6 * wetness), soiled);
      }
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, 0.82, bareMetal);
      roughnessFactor = mix(mix(roughnessFactor, 0.43, exposedSteel), 0.97, soiled);
      roughnessFactor *= 1.0 - 0.5 * wetness;
    `).replace('#include <metalnessmap_fragment>', `
      #include <metalnessmap_fragment>
      metalnessFactor = mix(metalnessFactor * (1.0 - bareMetal), 0.9, exposedSteel) * (1.0 - soiled);
    `).replace('#include <lights_physical_fragment>', `
      #include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat *= max(0.0, 1.0 - 1.3 * soiled) * (1.0 - bareMetal);
      #endif
    `);
    if (finish === 'paint' || finish === 'metal') surfaceDetail(shader, '1.0 - 0.5 * soiled');
  };
  material.needsUpdate = true;
  return material;
}

/** Store each part's fixed position on the vehicle so dirt lines up across parts and stays put on moving ones. */
export function markCoach(vehicle: T.Object3D): void {
  vehicle.updateWorldMatrix(true, true);
  const inverse = vehicle.matrixWorld.clone().invert();
  const matrix = new T.Matrix4();
  const point = new T.Vector3();
  vehicle.traverse(part => {
    if (!(part instanceof T.Mesh) || part.geometry.getAttribute('coach')) return;
    matrix.multiplyMatrices(inverse, part.matrixWorld);
    const position = part.geometry.getAttribute('position');
    const coach = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrix).toArray(coach, i * 3);
    }
    part.geometry.setAttribute('coach', new T.BufferAttribute(coach, 3));
  });
}
