import * as THREE from 'three';
import { InputManager } from './core/Input';
import { AudioManager } from './core/Audio';
import { RoadsideBusiness } from './world/RoadsideBusiness';
import { RoadManager } from './world/RoadManager';
import { Environment } from './world/Environment';
import { CarModel } from './vehicle/CarModel';
import { CarController } from './vehicle/CarController';
import { CAMERA_MODES, FollowCamera } from './camera/FollowCamera';
import { HUD } from './ui/HUD';
import { MusicPlayer } from './ui/MusicPlayer';
import { CONFIG, type MusicMoodId } from './config';

class Game {
  private readonly coarsePointer = window.matchMedia('(pointer: coarse)').matches;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  
  private input: InputManager;
  private audio: AudioManager;
  private roadManager: RoadManager;
  private environment: Environment;
  private car: CarController;
  private followCamera: FollowCamera;
  private hud: HUD;
  private musicPlayer: MusicPlayer;
  
  private lastTime: number = performance.now();

  constructor(model: CarModel) {
    // 1. WebGL Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.resizeRenderer(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    const container = document.getElementById('canvas-container')!;
    container.appendChild(this.renderer.domElement);
    const recovery = document.querySelector<HTMLDialogElement>('#game-recovery')!;
    this.renderer.domElement.addEventListener('webglcontextlost', () => recovery.showModal());
    this.renderer.domElement.addEventListener('webglcontextrestored', () => recovery.close());

    // 2. Scene & Camera
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      65,
      window.innerWidth / window.innerHeight,
      0.1,
      3100
    );

    this.scene.add(this.camera);

    // 3. Core Systems
    this.input = new InputManager();
    this.audio = new AudioManager();
    const params = new URLSearchParams(window.location.search);
    const theme = params.get('theme');
    this.environment = new Environment(
      this.scene,
      theme === 'night' || theme === 'monsoon' ? theme : 'golden',
      this.coarsePointer ? CONFIG.rendering.touchShadowSize : CONFIG.rendering.shadowSize
    );
    this.roadManager = new RoadManager(this.scene);
    this.car = new CarController(this.scene, this.roadManager, this.input, model);
    this.followCamera = new FollowCamera(this.camera, this.car, this.renderer.domElement);
    this.musicPlayer = new MusicPlayer();
    (window as any).game = this;

    // 4. UI / HUD
    this.hud = new HUD(
      this.followCamera,
      () => this.toggleTheme(),
      () => {
        this.car.reset();
        this.audio.resetEngine();
        this.hud.updateAutopilotText(false);
      },
      () => {
        this.audio.startEngine();
        const enabled = this.car.toggleAutopilot();
        this.hud.updateAutopilotText(enabled);
      },
      () => this.car.toggleHeadlights(),
      () => {
        this.audio.playIndianAirHorn();
      },
      () => this.audio.toggleTruckSound(),
      () => ({
        theme: this.environment.currentTheme,
        radio: this.musicPlayer.getSelectedMood(),
        autopilot: this.car.autopilotEnabled,
        camera: CAMERA_MODES.indexOf(this.followCamera.mode)
      })
    );

    // 5. Input key callbacks
    this.input.onHorn = () => {
      this.audio.playIndianAirHorn();
    };

    this.input.onTruckSoundToggle = () => {
      this.hud.updateTruckSoundState(this.audio.toggleTruckSound());
    };

    this.input.onCabControl = code => {
      if (code === 'Home') this.followCamera.centerHead();
      else this.followCamera.cockpit.control(code, Math.abs(this.car.speedKmh) < 0.5);
    };

    this.input.onCameraToggle = () => {
      const mode = this.followCamera.toggleMode();
      this.hud.updateCameraText(mode);
    };

    this.input.onReset = () => {
      this.car.reset();
      this.audio.resetEngine();
      this.hud.updateAutopilotText(false);
    };

    this.input.onThemeToggle = () => this.toggleTheme();

    this.input.onHeadlightsToggle = () => {
      const enabled = this.car.toggleHeadlights();
      this.hud.updateHeadlightState(enabled);
    };

    this.input.onAutopilotToggle = () => {
      this.audio.startEngine();
      const enabled = this.car.toggleAutopilot();
      this.hud.updateAutopilotText(enabled);
    };

    this.input.onGuideToggle = () => {
      this.hud.toggleGuide();
    };

    this.input.onShareTrip = () => {
      this.hud.shareTrip(() => ({
        theme: this.environment.currentTheme,
        radio: this.musicPlayer.getSelectedMood(),
        autopilot: this.car.autopilotEnabled,
        camera: CAMERA_MODES.indexOf(this.followCamera.mode)
      }));
    };

    // Apply URL search parameters (deep linking)
    this.roadManager.setWetSurfaces(this.environment.currentTheme === 'monsoon');
    this.hud.updateThemeText(this.environment.currentTheme);
    this.applyUrlParams(params);

    // 6. User interaction audio starter (Web Audio autoplay policy)
    const startAudioOnInteraction = () => {
      this.audio.startEngine();
      window.removeEventListener('keydown', startAudioOnInteraction);
      window.removeEventListener('pointerdown', startAudioOnInteraction);
      window.removeEventListener('touchstart', startAudioOnInteraction);
    };
    window.addEventListener('keydown', startAudioOnInteraction, { passive: true });
    window.addEventListener('pointerdown', startAudioOnInteraction, { passive: true });
    window.addEventListener('touchstart', startAudioOnInteraction, { passive: true });

    // 7. Window Resize
    window.addEventListener('resize', this.onResize.bind(this));

    // 8. Start Loop
    this.animate();
  }

  private toggleTheme(): void {
    const theme = this.environment.toggleTheme();
    this.roadManager.setWetSurfaces(theme === 'monsoon');
    this.hud.updateThemeText(theme);
  }

  private applyUrlParams(params: URLSearchParams): void {
    // Radio Mood
    const radioParam = params.get('radio') as MusicMoodId | null;
    if (radioParam && ['highway', '80s-bollywood', 'punjabi', '90s-bollywood'].includes(radioParam)) {
      this.musicPlayer.selectMood(radioParam);
    }

    // Autopilot
    const autopilotParam = params.get('autopilot');
    if (autopilotParam === '1' || autopilotParam === 'true') {
      const enabled = this.car.toggleAutopilot();
      this.hud.updateAutopilotText(enabled);
    }

    // Camera
    const camParam = params.get('cam');
    const mode = CAMERA_MODES.find((name, index) => camParam === name || camParam === String(index));
    if (mode) {
      this.followCamera.setMode(mode);
      this.hud.updateCameraText(mode);
    }
  }

  private onResize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.resizeRenderer(width, height);
  }

  private resizeRenderer(width: number, height: number): void {
    const { maxPixels, maxPixelRatio, touchPixelRatio } = CONFIG.rendering;
    const cap = this.coarsePointer ? touchPixelRatio : maxPixelRatio;
    const ratio = Math.min(window.devicePixelRatio, cap, Math.sqrt(maxPixels / (width * height)));
    this.renderer.setDrawingBufferSize(width, height, ratio);
  }

  private animate = (): void => {
    const now = performance.now();
    const delta = Math.min((now - this.lastTime) / 1000.0, 0.1);
    this.lastTime = now;

    // Update Systems
    this.input.update(delta);
    this.car.update(delta);
    this.audio.update(this.car.speedKmh, this.car.effectiveThrottle, this.car.isBraking, delta);
    this.roadManager.update(this.car.position);
    this.environment.update(this.car.position);
    this.followCamera.update(delta, this.environment.currentTheme, this.musicPlayer.getSelectedMood());
    this.hud.update(this.car);

    if (this.followCamera.mode === 'cockpit') {
      this.followCamera.cockpit.mirrors.render(this.renderer, this.scene, this.camera, this.car.model.group);
    }

    // Render Frame
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this.animate);
  };
}

// Initialize on load
window.addEventListener('DOMContentLoaded', async () => {
  const recovery = document.querySelector<HTMLDialogElement>('#game-recovery')!;
  recovery.querySelector('button')!.addEventListener('click', () => window.location.reload());
  try {
    const [model] = await Promise.all([CarModel.load(), RoadsideBusiness.ready]);
    new Game(model);
  } catch (error) {
    recovery.showModal();
    throw error;
  }
});
