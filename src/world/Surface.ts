import * as THREE from 'three';

const textures = new Map<string, THREE.Texture>();

/** Shared across the truck and all active road chunks. Normal and roughness maps store linear data. */
export function surface(name: string): THREE.Texture {
  const cached = textures.get(name);
  if (cached) return cached;
  const texture = new THREE.TextureLoader().load('/surfaces/' + name + '.webp');
  if (!name.endsWith('_nor_gl') && !name.endsWith('_rough')) texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  texture.name = name;
  textures.set(name, texture);
  return texture;
}

export function isSharedSurface(texture: THREE.Texture): boolean {
  return textures.get(texture.name) === texture;
}

export function createTerrainMaterial(): THREE.MeshStandardMaterial {
  const terrain = new THREE.MeshStandardMaterial({
    map: surface('grass_ground_diff'),
    normalMap: surface('grass_ground_nor_gl'),
    vertexColors: true,
    roughness: 0.94
  });

  // Vertex channels carry soil exposure, vegetation tint and local shade.
  // Project cliff strata onto both vertical planes so they stay sharp on steep cuts.
  terrain.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      grassRough: { value: surface('grass_ground_rough') },
      soilRough: { value: surface('brown_mud_03_rough') },
      stoneRough: { value: surface('rock_face_03_rough') },
      stone: { value: surface('rock_face_03_diff') },
      stoneNormal: { value: surface('rock_face_03_nor_gl') },
      soil: { value: surface('brown_mud_03_diff') },
      soilNormal: { value: surface('brown_mud_03_nor_gl') }
    });
    shader.vertexShader = 'varying vec3 landPosition;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nlandPosition = position;'
    );
    shader.fragmentShader = `
      varying vec3 landPosition;
      uniform sampler2D grassRough, soilRough, stoneRough;
      uniform sampler2D stone, stoneNormal, soil, soilNormal;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      vec3 up = inverseTransformDirection(normalize(vNormal), viewMatrix);
      vec2 ground = landPosition.xz / 4.0;
      // Bend the strata across long cuts. Keep all three rock maps registered.
      vec2 seam = sin(landPosition.xz * 0.13 + landPosition.y * 0.17);
      vec2 wallX = landPosition.zy / vec2(11.0, 7.0) + seam * vec2(0.17, 0.13);
      vec2 wallZ = landPosition.xy / vec2(11.0, 7.0) + seam.yx * vec2(0.17, 0.13);
      float axis = smoothstep(0.25, 0.75, abs(up.z));
      vec3 rock = mix(texture2D(stone, wallX).rgb, texture2D(stone, wallZ).rgb, axis);
      vec3 dirt = texture2D(soil, ground * 1.6).rgb;
      vec3 grass = texture2D(map, ground).rgb;
      float breakup = texture2D(stone, landPosition.xz / 37.0).r - 0.19;
      float cliff = 1.0 - smoothstep(0.53, 0.84, up.y + breakup * 0.65);
      float bare = smoothstep(0.08, 0.88, vColor.r + breakup + 0.6 * (1.0 - up.y));
      grass *= mix(vec3(0.45,1.05,0.48), vec3(1.1,1.2,0.64), vColor.g);
      dirt *= vec3(1.55,0.88,0.59);
      vec3 outcrop = texture2D(stone, (landPosition.xz + vec2(0.63, -0.81) * landPosition.y) / 43.0).rgb;
      rock = mix(rock, outcrop, 0.36) * vec3(0.49, 0.68, 0.86);
      rock *= 0.91 + 0.09 * sin(landPosition.y * 1.4 + seam.x + seam.y + breakup);
      diffuseColor.rgb *= mix(mix(grass, dirt, bare), rock, cliff) * vColor.b;
    `).replace('#include <color_fragment>', '').replace('#include <normal_fragment_maps>', `
      vec2 g = mix(texture2D(normalMap, ground).xy, texture2D(soilNormal, ground * 1.6).xy, bare) * 2.0 - 1.0;
      vec2 a = texture2D(stoneNormal, wallX).xy * 2.0 - 1.0;
      vec2 b = texture2D(stoneNormal, wallZ).xy * 2.0 - 1.0;
      vec3 slope = mix(vec3(0., a.y, a.x), vec3(b, 0.), axis);
      vec3 relief = mix(vec3(g.x, 0., g.y) * 0.48, slope * 0.85, cliff);
      normal = normalize(normal + mat3(viewMatrix) * (relief - up * dot(up, relief)));
      float rockFinish = mix(texture2D(stoneRough, wallX).g, texture2D(stoneRough, wallZ).g, axis);
      // Keep exposed soil matte in dry weather. The theme scales all three finishes.
      float soilFinish = mix(1.0, texture2D(soilRough, ground * 1.6).g, 0.4);
      float groundFinish = mix(texture2D(grassRough, ground).g, soilFinish, bare);
      roughnessFactor *= mix(groundFinish, rockFinish, cliff);
    `);
  };
  return terrain;
}

/** Each panel occupies a quarter of the same painted sheet. Inset to avoid mip bleeding. */
export function paintedPanel(width: number, height: number, row: 0 | 1 | 2 | 3): THREE.PlaneGeometry {
  const panel = new THREE.PlaneGeometry(width, height);
  const uv = panel.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, 0.004 + uv.getX(i) * 0.992, (3 - row) / 4 + 0.004 + uv.getY(i) * 0.242);
  }
  return panel;
}
