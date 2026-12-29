import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { createRanges } from './Ranges';

export const LIGHTING_THEMES = ['daylight', 'monsoon', 'night', 'golden'] as const;
export type LightingTheme = typeof LIGHTING_THEMES[number];

const SKY_ASSET_PATHS: Record<LightingTheme, string> = {
  daylight: '/surfaces/sunflowers_puresky.webp',
  golden: '/surfaces/qwantani_sunset_puresky.webp',
  monsoon: '/surfaces/kloofendal_overcast_puresky.webp',
  night: '/surfaces/qwantani_night_puresky.webp'
};

const SKY_FALLBACK_COLORS: Record<LightingTheme, number> = {
  daylight: 0xb9d2e1,
  golden: 0xf6d7aa,
  monsoon: 0xb2c8c4,
  night: 0x111a2e
};

const SKY_Y_ROTATIONS: Record<LightingTheme, number> = {
  daylight: 0,
  golden: -0.56,
  monsoon: 0,
  night: 0
};

/** Swap the photo's brown light pollution for a navy gradient, keeping its stars. */
function gradeNightSky(texture: THREE.Texture): void {
  const canvas = document.createElement('canvas');
  const { width, height } = texture.image as HTMLImageElement;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(texture.image, 0, 0);
  const image = ctx.getImageData(0, 0, width, height);
  const { data } = image;
  for (let y = 0; y < height; y++) {
    const horizon = THREE.MathUtils.smoothstep(y / height, 0.1, 0.5);
    const clear = 1 - THREE.MathUtils.smoothstep(y / height, 0.3, 0.45);
    for (let i = y * width * 4; i < (y + 1) * width * 4; i += 4) {
      const light = (data[i] + data[i + 1] + data[i + 2]) / 765;
      const star = THREE.MathUtils.smoothstep(light, 0.4, 0.95) * clear * 215;
      const grain = Math.random() * 2;
      data[i] = 20 + 28 * horizon + star + grain;
      data[i + 1] = 32 + 32 * horizon + star + grain;
      data[i + 2] = 60 + 38 * horizon + star + grain;
    }
  }
  ctx.putImageData(image, 0, 0);
  texture.image = canvas;
}

export class Environment {
  public scene: THREE.Scene;
  public dirLight: THREE.DirectionalLight;
  public hemiLight: THREE.HemisphereLight;
  public currentTheme: LightingTheme = 'daylight';

  private ranges: THREE.Mesh;
  private lightRotation = new THREE.Quaternion();
  private shelter = 0;
  private haze = 1;
  private readonly open = { sun: 0, sky: 0, reflections: 0, density: 0 };
  private inverseLightRotation = new THREE.Quaternion();
  private lightOffset = new THREE.Vector3();
  private reflections: Partial<Record<LightingTheme, THREE.Texture>> = {};
  private skyTextures: Partial<Record<LightingTheme, THREE.Texture>> = {};

  private loadingSkies = new Set<LightingTheme>();

  constructor(scene: THREE.Scene, initialTheme: LightingTheme, shadowSize: number, seed: number) {
    this.scene = scene;
    this.ranges = createRanges(seed);
    scene.add(this.ranges);

    // Atmospheric Fog
    this.scene.fog = new THREE.FogExp2(0xf0cf9e, 0.0035);

    // Directional Sunlight (with smooth shadows)
    this.dirLight = new THREE.DirectionalLight(0xfffae6, 2.2);
    this.dirLight.position.set(60, 90, 40);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.dirLight.shadow.camera.near = 0.5;
    this.dirLight.shadow.camera.far = 210;
    this.dirLight.shadow.bias = -0.00018;
    this.dirLight.shadow.normalBias = 0.035;

    const shadowD = 52;
    this.dirLight.shadow.camera.left = -shadowD;
    this.dirLight.shadow.camera.right = shadowD;
    this.dirLight.shadow.camera.top = shadowD;
    this.dirLight.shadow.camera.bottom = -shadowD;
    this.dirLight.shadow.camera.updateProjectionMatrix();
    this.scene.add(this.dirLight);

    // Hemisphere Ambient Light
    this.hemiLight = new THREE.HemisphereLight(0xffeedd, 0x5a6650, 1.2);
    this.scene.add(this.hemiLight);

    this.applyTheme(initialTheme);
  }

  public toggleTheme(): LightingTheme {
    const next = (LIGHTING_THEMES.indexOf(this.currentTheme) + 1) % LIGHTING_THEMES.length;
    this.applyTheme(LIGHTING_THEMES[next]);
    return this.currentTheme;
  }

  public applyTheme(theme: LightingTheme): void {
    this.currentTheme = theme;
    this.loadSky(theme);
    this.applySkyBackground(theme);

    if (theme === 'daylight') {
      const fog = this.scene.fog as THREE.FogExp2;
      fog.color.setHex(0xbac6cb);
      fog.density = 0.00155;

      // The panorama's solar disc sits at longitude 36°, elevation 43°.
      this.lightOffset.setFromSphericalCoords(100, THREE.MathUtils.degToRad(47), THREE.MathUtils.degToRad(54));
      // Integrated solar radiance above the probe cutoff, scaled to the environment exposure.
      this.dirLight.color.setRGB(1, 0.782, 0.438);
      this.dirLight.intensity = 5.26 * this.open.reflections;
      this.hemiLight.color.setHex(0xc6dff8);
      this.hemiLight.groundColor.setHex(0x817361);
      this.hemiLight.intensity = 0.84;
    } else if (theme === 'golden') {
      (this.scene.fog as THREE.FogExp2).color.setHex(0xecdcc6);
      (this.scene.fog as THREE.FogExp2).density = 0.0022;

      this.dirLight.color.setHex(0xffd59e);
      this.dirLight.intensity = 3.4;
      this.lightOffset.set(80, 36, -38);

      this.hemiLight.color.setHex(0xe2ecff);
      this.hemiLight.groundColor.setHex(0x635a49);
      this.hemiLight.intensity = 1;
    } else if (theme === 'monsoon') {
      (this.scene.fog as THREE.FogExp2).color.setHex(0xb2c4ce);
      (this.scene.fog as THREE.FogExp2).density = 0.0031;

      this.dirLight.color.setHex(0xdcebe8);
      this.dirLight.intensity = 1.35;
      this.lightOffset.set(30, 80, 50);

      this.hemiLight.color.setHex(0xc2ded8);
      this.hemiLight.groundColor.setHex(0x4a6549);
      this.hemiLight.intensity = 1.15;
    } else if (theme === 'night') {
      (this.scene.fog as THREE.FogExp2).color.setHex(0x111a2e);
      (this.scene.fog as THREE.FogExp2).density = 0.0018;

      this.dirLight.color.setHex(0x6d8fc7);
      this.dirLight.intensity = 0.74;
      this.lightOffset.set(40, 70, 30);

      this.hemiLight.color.setHex(0x6782ab);
      this.hemiLight.groundColor.setHex(0x37465c);
      this.hemiLight.intensity = 1.2;
    }
    this.open.sun = this.dirLight.intensity;
    this.open.sky = this.hemiLight.intensity;
    this.open.density = (this.scene.fog as THREE.FogExp2).density;
    this.applyShelter();
    const basis = new THREE.Matrix4().lookAt(this.lightOffset, new THREE.Vector3(), this.dirLight.up);
    this.lightRotation.setFromRotationMatrix(basis);
    this.inverseLightRotation.copy(this.lightRotation).invert();
  }

  private loadSky(theme: LightingTheme): void {
    if (this.skyTextures[theme] || this.loadingSkies.has(theme)) return;
    this.loadingSkies.add(theme);
    const hdr = SKY_ASSET_PATHS[theme].replace('/surfaces/', '/surfaces/cab/').replace('.webp', '_hdri_1k.hdr');
    new RGBELoader().setDataType(THREE.HalfFloatType).load(hdr, texture => {
      texture.mapping = THREE.EquirectangularReflectionMapping;
      if (theme === 'daylight') {
        // Direct sun is already shadowed by dirLight. Limit the solar disc in the indirect probe.
        const pixels = texture.image.data;
        const ceiling = THREE.DataUtils.toHalfFloat(6);
        for (let i = 0; i < pixels.length; i++) pixels[i] = Math.min(pixels[i], ceiling);
      }
      this.reflections[theme] = texture;
      if (this.currentTheme === theme) this.applySkyBackground(theme);
    }, undefined, error => console.warn('Using standard sky reflections', error));
    const panorama = theme === 'daylight' && window.matchMedia('(pointer: coarse)').matches
      ? '/surfaces/sunflowers_puresky_2k.webp' : SKY_ASSET_PATHS[theme];
    new THREE.TextureLoader().load(panorama, (texture) => {
      this.loadingSkies.delete(theme);
      if (theme === 'night') gradeNightSky(texture);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = THREE.RepeatWrapping;
      texture.mapping = THREE.EquirectangularReflectionMapping;
      this.skyTextures[theme] = texture;
      if (this.currentTheme === theme) this.applySkyBackground(theme);
    }, undefined, (error) => {
      this.loadingSkies.delete(theme);
      console.warn('Using fallback sky for', theme, error);
    });
  }

  private applySkyBackground(theme: LightingTheme): void {
    this.scene.backgroundRotation.y = SKY_Y_ROTATIONS[theme];
    this.scene.environmentRotation.y = SKY_Y_ROTATIONS[theme];
    this.scene.environment = this.reflections[theme] ?? this.skyTextures[theme] ?? null;
    this.open.reflections = theme === 'night' ? 0.24 : 0.56;
    this.applyShelter();
    this.scene.backgroundIntensity = theme === 'night' ? 0.25 : theme === 'daylight' ? 1 : 1.08;
    this.scene.background = this.skyTextures[theme]
      ?? new THREE.Color(SKY_FALLBACK_COLORS[theme]);
  }

  /** Thickens the air for foggy seasons. */
  public setHaze(haze: number): void {
    this.haze = haze;
    this.applyShelter();
  }

  /** Dims daylight inside a tunnel. 1 is fully underground. */
  public setShelter(shelter: number): void {
    if (Math.abs(shelter - this.shelter) < 0.002) return;
    this.shelter = shelter;
    this.applyShelter();
  }

  private applyShelter(): void {
    const { sun, sky, reflections, density } = this.open;
    this.dirLight.intensity = sun * (1 - this.shelter);
    this.hemiLight.intensity = THREE.MathUtils.lerp(sky, 0.95, this.shelter);
    this.scene.environmentIntensity = reflections * (1 - 0.85 * this.shelter);
    (this.scene.fog as THREE.FogExp2).density = density * this.haze;
  }

  public update(targetPosition: THREE.Vector3): void {
    // Keep directional sunlight centered around the player car
    this.ranges.position.copy(targetPosition);
    // Move the shadow projection in whole texels so foliage shadows stay stable.
    const target = this.dirLight.target.position.copy(targetPosition);
    const camera = this.dirLight.shadow.camera;
    const texel = (camera.right - camera.left) / this.dirLight.shadow.mapSize.x;
    target.applyQuaternion(this.inverseLightRotation);
    target.x = Math.round(target.x / texel) * texel;
    target.y = Math.round(target.y / texel) * texel;
    target.applyQuaternion(this.lightRotation);
    this.dirLight.position.copy(target).add(this.lightOffset);
    this.dirLight.target.updateMatrixWorld();
  }
}
