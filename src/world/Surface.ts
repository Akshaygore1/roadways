import * as THREE from 'three';

/** Road surfaces, ground cover and rain. Skipped when rendering the reflection they display. */
export const ROADWAY_LAYER = 2;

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
      // Hand over to a larger, tilted projection with distance so the tile never reads as bands.
      vec2 crag = mix(landPosition.zy, landPosition.xy, axis);
      crag = mat2(0.86, 0.5, -0.5, 0.86) * crag / vec2(47.0, 39.0);
      vec3 mass = texture2D(stone, crag).rgb;
      float far = smoothstep(25.0, 190.0, length(vViewPosition));
      rock = mix(rock, mass, 0.3 + 0.5 * far);
      vec3 dirt = texture2D(soil, ground * 1.6).rgb;
      vec3 grass = mix(texture2D(map, ground).rgb, texture2D(map, ground.yx * 0.23).rgb, 0.3 + 0.35 * far);
      float breakup = texture2D(stone, landPosition.xz / 37.0).r - 0.19;
      float cliff = 1.0 - smoothstep(0.53, 0.84, up.y + breakup * 0.65);
      float scatter = texture2D(stone, landPosition.zx / 9.0).r - 0.19;
      float bare = smoothstep(0.08, 0.88, vColor.r + breakup * 1.5 + scatter * 1.1 + 0.6 * (1.0 - up.y));
      grass *= mix(vec3(0.68,0.95,0.42), vec3(1.2,1.12,0.6), vColor.g);
      // Sun-cured straw patches and leaf litter between the green.
      float straw = smoothstep(-0.03, 0.17, breakup + scatter * 0.7 + (vColor.g - 0.5) * 0.12);
      grass = mix(grass, dot(grass, vec3(0.4, 0.5, 0.1)) * vec3(1.55, 1.2, 0.66), straw * 0.7);
      dirt *= vec3(1.3,0.98,0.74);
      vec3 outcrop = texture2D(stone, (landPosition.xz + vec2(0.63, -0.81) * landPosition.y) / 43.0).rgb;
      rock = mix(rock, outcrop, 0.36) * vec3(0.49, 0.68, 0.86);
      // Weathered mineral seams follow the bedding across adjacent rock faces.
      float bed = fract(landPosition.y * 0.17 + seam.x * 0.12 + breakup * 0.45);
      float band = smoothstep(0.27, 0.47, abs(bed - 0.5)) * (1.0 - far);
      rock *= (0.82 + 1.1 * mass.g) * mix(vec3(1.0), vec3(0.84, 0.69, 0.58), band);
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

/** Painted asphalt with long-range wear, sand drifting in from the verge and standing water. */
export function createRoadMaterial(
  parameters: THREE.MeshStandardMaterialParameters, uniforms: Record<string, THREE.IUniform>
): THREE.MeshStandardMaterial {
  const road = new THREE.MeshStandardMaterial(parameters);
  road.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = 'varying vec3 roadPosition;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nroadPosition = position;'
    );
    shader.fragmentShader = `
      varying vec3 roadPosition;
      uniform sampler2D wear, puddles, gravel, mirrorMap;
      uniform mat4 mirrorMatrix;
      uniform float wet, mirrorStrength, roadWidth, lanes, halfMedian;
    ` + shader.fragmentShader.replace('#include <map_fragment>', `
      #include <map_fragment>
      // Wear and water repeat every ten painted tiles.
      vec2 stretch = vMapUv * vec2(1.0, 0.1);
      vec3 age = texture2D(wear, stretch).rgb;
      float water = wet * texture2D(puddles, stretch).r;
      float lateral = abs(vMapUv.x - 0.5) * roadWidth;
      float lane = abs(fract((lateral - halfMedian) * lanes / (roadWidth - 2.0 * halfMedian)) - 0.5);
      float tyre = 1.0 - smoothstep(0.03, 0.13, abs(lane - 0.21));
      float paint = smoothstep(0.38, 0.72, diffuseColor.r);
      float joint = 1.0 - smoothstep(0.008, 0.035, abs(lateral - halfMedian - 0.36 + age.b * 0.09));
      diffuseColor.rgb *= 1.0 - joint * 0.32 * (1.0 - paint);
      diffuseColor.rgb *= (1.0 - 0.75 * age.r) * (1.0 + 0.7 * age.g) * (1.0 - 0.2 * tyre);
      float rim = (0.5 - abs(vMapUv.x - 0.5)) * roadWidth;
      float sand = 1.0 - smoothstep(0.02, 0.5, (rim + (0.08 - age.b) * 2.0) * 0.8);
      sand = max(sand, 1.0 - smoothstep(0.0, 0.1, rim));
      diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(gravel, roadPosition.xz / 2.4).rgb * 0.85, sand * 0.92);
      diffuseColor.rgb *= mix(1.0, mix(0.5, 0.2, water), wet);
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor *= 1.0 - 0.18 * tyre - 0.12 * paint + 0.08 * age.g;
      roughnessFactor = mix(roughnessFactor, mix(0.5, 0.06, water), wet * (1.0 - 0.6 * sand));
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      normal = normalize(mix(normal, nonPerturbedNormal, 0.92 * water));
    `).replace('#include <opaque_fragment>', `
      if (mirrorStrength * wet > 0.0) {
        vec4 mirror = mirrorMatrix * vec4(roadPosition, 1.0);
        vec2 ripple = (normal - nonPerturbedNormal).xy * 0.05;
        vec3 view = normalize(vViewPosition);
        float fresnel = 0.03 + 0.97 * pow(1.0 - saturate(dot(nonPerturbedNormal, view)), 3.2);
        // The plane fits the road near the truck. Fall back to the sky map as the road bends away.
        float reach = 1.0 - smoothstep(30.0, 75.0, length(vViewPosition));
        vec3 image = texture2D(mirrorMap, mirror.xy / mirror.w + ripple, mix(3.5, 0.5, water)).rgb;
        outgoingLight = mix(outgoingLight, image, reach * (1.0 - sand) * mix(0.35, 1.0, water) * min(1.0, fresnel * 1.6));
      }
      #include <opaque_fragment>
    `);
  };
  return road;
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
