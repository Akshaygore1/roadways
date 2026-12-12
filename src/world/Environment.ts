import * as THREE from 'three';
import { createRanges } from './Ranges';

export type LightingTheme = 'golden' | 'monsoon' | 'night';

const SKY_ASSET_PATHS: Record<LightingTheme, string> = {
  golden: '/surfaces/qwantani_sunset_puresky.webp',
  monsoon: '/surfaces/kloofendal_overcast_puresky.webp',
  night: '/surfaces/qwantani_night_puresky.webp'
};

const SKY_FALLBACK_COLORS: Record<LightingTheme, number> = {
  golden: 0xf6d7aa,
  monsoon: 0xb2c8c4,
  night: 0x111a2e
};

const SKY_Y_ROTATIONS: Record<LightingTheme, number> = {
  golden: -0.56,
  monsoon: 0,
  night: 0
};

export class Environment {
  public scene: THREE.Scene;
  public dirLight: THREE.DirectionalLight;
  public hemiLight: THREE.HemisphereLight;
  public currentTheme: LightingTheme = 'golden';

  private ranges = createRanges();
  private lightOffset = new THREE.Vector3();
  private skyTextures: Partial<Record<LightingTheme, THREE.Texture>> = {};

  private loadingSkies = new Set<LightingTheme>();

  constructor(scene: THREE.Scene, initialTheme: LightingTheme, shadowSize: number) {
    this.scene = scene;
    scene.add(this.ranges);

    // Atmospheric Fog
    this.scene.fog = new THREE.FogExp2(0xf0cf9e, 0.0035);

    // Directional Sunlight (with smooth shadows)
    this.dirLight = new THREE.DirectionalLight(0xfffae6, 2.2);
    this.dirLight.position.set(60, 90, 40);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.dirLight.shadow.camera.near = 0.5;
    this.dirLight.shadow.camera.far = 300;
    this.dirLight.shadow.bias = -0.00018;
    this.dirLight.shadow.normalBias = 0.035;

    const shadowD = 60;
    this.dirLight.shadow.camera.left = -shadowD;
    this.dirLight.shadow.camera.right = shadowD;
    this.dirLight.shadow.camera.top = shadowD;
    this.dirLight.shadow.camera.bottom = -shadowD;
    this.scene.add(this.dirLight);

    // Hemisphere Ambient Light
    this.hemiLight = new THREE.HemisphereLight(0xffeedd, 0x5a6650, 1.2);
    this.scene.add(this.hemiLight);

    this.applyTheme(initialTheme);
  }

  public toggleTheme(): LightingTheme {
    if (this.currentTheme === 'golden') {
      this.applyTheme('monsoon');
    } else if (this.currentTheme === 'monsoon') {
      this.applyTheme('night');
    } else {
      this.applyTheme('golden');
    }
    return this.currentTheme;
  }

  public applyTheme(theme: LightingTheme): void {
    this.currentTheme = theme;
    this.loadSky(theme);
    this.applySkyBackground(theme);

    if (theme === 'golden') {
      (this.scene.fog as THREE.FogExp2).color.setHex(0xefd6ba);
      (this.scene.fog as THREE.FogExp2).density = 0.0022;

      this.dirLight.color.setHex(0xffdeb0);
      this.dirLight.intensity = 2.8;
      this.lightOffset.set(80, 42, -38);

      this.hemiLight.color.setHex(0xe2ecff);
      this.hemiLight.groundColor.setHex(0x625746);
      this.hemiLight.intensity = 1.4;
    } else if (theme === 'monsoon') {
      (this.scene.fog as THREE.FogExp2).color.setHex(0xb6c2ca);
      (this.scene.fog as THREE.FogExp2).density = 0.0028;

      this.dirLight.color.setHex(0xdcebe8);
      this.dirLight.intensity = 1.35;
      this.lightOffset.set(30, 80, 50);

      this.hemiLight.color.setHex(0xc2ded8);
      this.hemiLight.groundColor.setHex(0x4a6549);
      this.hemiLight.intensity = 1.6;
    } else if (theme === 'night') {
      (this.scene.fog as THREE.FogExp2).color.setHex(0x111a2e);
      (this.scene.fog as THREE.FogExp2).density = 0.0018;

      this.dirLight.color.setHex(0x6d8fc7);
      this.dirLight.intensity = 0.74;
      this.lightOffset.set(40, 70, 30);

      this.hemiLight.color.setHex(0x3d547a);
      this.hemiLight.groundColor.setHex(0x1d2738);
      this.hemiLight.intensity = 1.2;
    }
  }

  private loadSky(theme: LightingTheme): void {
    if (this.skyTextures[theme] || this.loadingSkies.has(theme)) return;
    this.loadingSkies.add(theme);
    new THREE.TextureLoader().load(SKY_ASSET_PATHS[theme], (texture) => {
      this.loadingSkies.delete(theme);
      texture.colorSpace = THREE.SRGBColorSpace;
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
    this.scene.environment = this.skyTextures[theme] ?? null;
    this.scene.environmentIntensity = theme === 'night' ? 0.14 : 0.56;
    this.scene.backgroundIntensity = theme === 'night' ? 0.18 : 1.16;
    this.scene.background = this.skyTextures[theme]
      ?? new THREE.Color(SKY_FALLBACK_COLORS[theme]);
  }

  public update(targetPosition: THREE.Vector3): void {
    // Keep directional sunlight centered around the player car
    this.ranges.position.copy(targetPosition);
    this.dirLight.position.copy(targetPosition).add(this.lightOffset);
    this.dirLight.target.position.copy(targetPosition);
    this.dirLight.target.updateMatrixWorld();
  }
}
