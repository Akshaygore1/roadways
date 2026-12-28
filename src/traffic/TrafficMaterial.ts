import * as THREE from 'three';
import { grime, truckWetness } from '../vehicle/Weathering';

export const SHEET = [1024, 512] as const;

/** Areas of the sheet behind the code-built parts as [left, top, width, height]. */
export const REGIONS = {
  hay: [0, 0, 256, 256],
  white: [256, 0, 128, 128],
  autoTail: [384, 0, 256, 64],
  stripes: [384, 64, 512, 64],
  // The shader picks one of eight plates along the bottom row for each vehicle.
  yellowPlate: [0, 448, 128, 64]
} satisfies Record<string, [number, number, number, number]>;

export type Region = keyof typeof REGIONS;

export function drawSheet(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = SHEET;
  const ctx = canvas.getContext('2d')!;
  const paint = (region: Region, background: string, draw: (width: number, height: number) => void) => {
    const [left, top, width, height] = REGIONS[region];
    ctx.save();
    ctx.translate(left, top);
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.clip();
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    draw(width, height);
    ctx.restore();
  };
  const text = (value: string, x: number, y: number, size: number, color: string) => {
    ctx.font = `bold ${size}px "Arial Black", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  };
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, ...SHEET);

  paint('hay', '#a78643', (width, height) => {
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * width, y = Math.random() * height, angle = Math.random() * Math.PI;
      ctx.strokeStyle = ['#d0b064', '#8a6a30', '#5f4720', '#bb994f'][i % 4];
      ctx.lineWidth = 0.6 + Math.random() * 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle) * 17, y + Math.sin(angle) * 17);
      ctx.stroke();
    }
  });
  paint('autoTail', '#17191a', (width, height) => text('AUTO RICKSHAW', width / 2, height / 2, 24, '#f2c22c'));
  paint('stripes', '#e5b421', (width, height) => {
    ctx.fillStyle = '#141414';
    for (let x = -height; x < width; x += 72) {
      ctx.beginPath();
      ctx.moveTo(x, height);
      ctx.lineTo(x + 36, height);
      ctx.lineTo(x + 36 + height, 0);
      ctx.lineTo(x + height, 0);
      ctx.fill();
    }
  });
  const [, top] = REGIONS.yellowPlate;
  ['MH 12', 'MH 14', 'MH 04', 'GJ 05', 'KA 22', 'MH 20', 'RJ 14', 'MP 09'].forEach((state, i) => {
    ctx.fillStyle = '#e9b91c';
    ctx.fillRect(i * 128, top, 128, 64);
    ctx.strokeStyle = '#141414';
    ctx.lineWidth = 3;
    ctx.strokeRect(i * 128 + 3, top + 3, 122, 58);
    text(state, i * 128 + 64, top + 20, 23, '#141414');
    text(`${'ABCDEFGH'[i]}${'KLMNPQRS'[i]} ${1000 + (i * 2477 + 896) % 9000}`, i * 128 + 64, top + 45, 23, '#141414');
  });
  const sheet = new THREE.CanvasTexture(canvas);
  sheet.colorSpace = THREE.SRGBColorSpace;
  return sheet;
}

/**
 * Traffic paint, glass and cloth in one material. Vertices carry the finish, wheels turn with the distance travelled,
 * and glossy parts reflect the sky above a passing treeline.
 */
export function createTrafficMaterial(map: THREE.Texture, lacquer: boolean, plates = false): THREE.MeshStandardMaterial {
  map.anisotropy = 8;
  const settings = { map, vertexColors: true };
  const material = lacquer
    ? new THREE.MeshPhysicalMaterial({ ...settings, clearcoat: 1, clearcoatRoughness: 0.07 })
    : new THREE.MeshStandardMaterial(settings);
  if (plates) material.defines = { ...material.defines, PLATES: '' };
  material.customProgramCacheKey = () => 'traffic';
  material.onBeforeCompile = shader => {
    shader.uniforms.grime = { value: grime() };
    shader.uniforms.wetness = truckWetness;
    shader.vertexShader = `
      attribute vec4 finish;
      attribute vec4 pivot;
      attribute vec2 motion;
      varying vec4 vFinish;
      varying vec3 vBody;
      varying float vDirt;
      varying vec3 vPaint;
      vec2 swing(vec2 yz) {
        float angle = pivot.z > 0.0 ? motion.x / pivot.z : 0.0;
        float s = sin(angle), c = cos(angle);
        return vec2(yz.x * c - yz.y * s, yz.x * s + yz.y * c);
      }
    ` + shader.vertexShader
      .replace('#include <uv_vertex>', `
        #include <uv_vertex>
        #ifdef PLATES
          if (uv.y < 0.126) vMapUv.x += floor(motion.y * 8.0) / 8.0;
        #endif
      `)
      .replace('#include <color_vertex>', `
        #include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = color.rgb * mix(vec3(1.0), instanceColor, finish.w);
          vPaint = instanceColor;
        #endif
        vFinish = finish;
        vBody = position;
        vDirt = motion.y;
      `)
      .replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        objectNormal.yz = swing(objectNormal.yz);
      `)
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        transformed.yz = swing(transformed.yz - pivot.xy) + pivot.xy;
      `);
    shader.fragmentShader = `
      varying vec4 vFinish;
      varying vec3 vBody;
      varying float vDirt;
      varying vec3 vPaint;
      uniform sampler2D grime;
      uniform float wetness;
      float soiled = 0.0;
      vec2 sheet = vec2(0.0);
    ` + shader.fragmentShader
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        // Half-transparent texels mark bodywork that takes the colour of the individual vehicle.
        diffuseColor.rgb *= mix(vec3(1.0), vPaint, saturate((1.0 - diffuseColor.a) * 2.0));
        diffuseColor.a = 1.0;
        {
          vec3 facing = abs(normalize(cross(dFdx(vBody), dFdy(vBody)) + 0.0000001));
          sheet = facing.x > 0.6 ? vBody.zy : facing.y > 0.7 ? vBody.xz : vBody.xy;
          vec4 g = texture2D(grime, sheet / 2.2 + vDirt * 7.0);
          float low = 1.0 - smoothstep(0.25, 1.15, vBody.y + (g.r - 0.5) * 0.9);
          float ledge = smoothstep(0.75, 0.97, facing.y);
          soiled = (low * 0.4 + ledge * 0.1) * (0.15 + 1.3 * g.r * g.r) * (0.25 + vDirt);
          soiled = clamp(soiled, 0.0, 0.8) * (1.0 - 0.35 * wetness);
          diffuseColor.rgb = mix(diffuseColor.rgb * (0.9 + 0.2 * g.r),
            vec3(0.15, 0.112, 0.078) * (0.65 + 0.6 * g.r) * (1.0 - 0.6 * wetness), soiled);
        }
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        {
          // Cloth, canvas and hide are never perfectly smooth.
          float relief = texture2D(grime, sheet / 0.8).r * 0.006 * (1.0 - vFinish.z) * step(0.8, vFinish.x);
          vec3 across = dFdx(-vViewPosition), down = dFdy(-vViewPosition);
          vec3 a = cross(down, normal), b = cross(normal, across);
          float area = dot(across, a);
          normal = normalize(abs(area) * normal - sign(area) * (dFdx(relief) * a + dFdy(relief) * b));
        }
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(vFinish.x, 0.95, soiled) * (1.0 - 0.45 * wetness);
      `)
      .replace('#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        metalnessFactor = vFinish.y * (1.0 - soiled);
      `)
      .replace('#include <lights_physical_fragment>', `
        #include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat *= vFinish.z * (1.0 - soiled);
        #endif
      `)
      .replace('#include <lights_fragment_end>', `
        #include <lights_fragment_end>
        {
          // The sky map has no roadside in it. Dark hills and trees cover the horizon and slide past as the vehicle moves.
          vec3 bounce = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
          vec3 place = cameraPosition - (vec4(vViewPosition, 0.0) * viewMatrix).xyz;
          vec2 beyond = place.xz + bounce.xz * 14.0;
          float treeline = 0.12 + 0.5 * texture2D(grime, beyond * 0.011).r + 0.12 * texture2D(grime, beyond * 0.06).r;
          float open = mix(0.12, 1.0, smoothstep(treeline - 0.07, treeline + 0.07, bounce.y));
          reflectedLight.indirectSpecular *= mix(open, 0.55, smoothstep(0.2, 0.7, roughnessFactor));
          reflectedLight.indirectDiffuse *= 0.72;
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect *= open;
          #endif
        }
      `);
  };
  return material;
}
