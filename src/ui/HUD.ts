import { CarController } from '../vehicle/CarController';
import { FollowCamera, CameraMode } from '../camera/FollowCamera';
import { LightingTheme } from '../world/Environment';
import {
  createIcons,
  Volume2,
  VolumeX,
  Megaphone,
  Sun,
  CloudRain,
  Moon,
  Camera,
  Eye,
  Gauge,
  Video,
  RotateCcw,
  Navigation,
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  LightbulbOff,
  BookOpen,
  Share2,
  Sparkles,
  Coffee,
  Radio,
  CircleHelp,
  X
} from 'lucide';

export interface TripShareState {
  theme: string;
  radio: string;
  autopilot: boolean;
  camera: number;
}

const DIAL_MAX_KMH = 120;
const DIAL_HALF_ANGLE = 75;

function dialAngle(speed: number): number {
  return (2 * Math.min(speed / DIAL_MAX_KMH, 1) - 1) * DIAL_HALF_ANGLE;
}

function drawDial(): void {
  const ticks = document.getElementById('dial-ticks')!;
  const labels = document.getElementById('dial-labels')!;
  const svg = 'http://www.w3.org/2000/svg';

  for (let speed = 0; speed <= DIAL_MAX_KMH; speed += 2) {
    const angle = dialAngle(speed);
    const major = speed % 20 === 0;
    const tick = document.createElementNS(svg, 'path');
    const length = major ? 14 : (speed % 10 === 0 ? 10 : 5);
    tick.setAttribute('d', `M120 16v${length}`);
    tick.setAttribute('transform', `rotate(${angle} 120 120)`);
    tick.setAttribute('stroke-width', major ? '3' : '1.5');
    if (speed >= 100) tick.setAttribute('stroke', '#ff7160');
    ticks.appendChild(tick);

    if (major) {
      const radians = angle * Math.PI / 180;
      const label = document.createElementNS(svg, 'text');
      label.setAttribute('x', String(120 + 76 * Math.sin(radians)));
      label.setAttribute('y', String(120 - 76 * Math.cos(radians)));
      label.textContent = speed.toString();
      labels.appendChild(label);
    }
  }
}

export class HUD {
  private readonly dial = document.querySelector<HTMLElement>('.instrument-panel')!;
  private readonly needle = document.getElementById('speed-needle')!;
  private readonly reverse = document.getElementById('reverse-indicator')!;
  private readonly handbrake = document.getElementById('handbrake-indicator')!;
  private readonly offRoad = document.getElementById('off-road-indicator')!;
  private readonly fpsCounter = document.querySelector<HTMLElement>('.fps-counter')!;
  private speedEl: HTMLElement | null;
  private distanceEl: HTMLElement | null;
  private fpsEl: HTMLElement | null;
  private autopilotEl: HTMLElement | null;
  private guideEl: HTMLElement | null;
  private toastEl: HTMLElement | null;
  private toastTimeout: number | null = null;

  private frameCount: number = 0;
  private lastFpsTime: number = performance.now();
  private currentFps: number = 60;

  constructor(
    camera: FollowCamera,
    onThemeToggle: () => void,
    onReset: () => void,
    onAutopilotToggle: () => void,
    onHeadlightsToggle: () => boolean,
    onHorn?: () => void,
    onTruckSoundToggle?: () => boolean,
    getTripParams?: () => TripShareState
  ) {
    this.speedEl = document.getElementById('hud-speed');
    this.distanceEl = document.getElementById('hud-distance');
    this.fpsEl = document.getElementById('hud-fps');
    this.autopilotEl = document.getElementById('autopilot-indicator');
    this.guideEl = document.getElementById('game-guide');
    this.toastEl = document.getElementById('hud-toast');

    drawDial();

    // Initialize all Lucide SVG icons
    this.refreshIcons();

    // Button event listeners with focus blurring to prevent spacebar activations
    const btnCamera = document.getElementById('btn-camera');
    if (btnCamera) {
      btnCamera.addEventListener('click', (e) => {
        (e.currentTarget as HTMLElement)?.blur();
        const mode = camera.toggleMode();
        this.updateCameraText(mode);
      });
    }

    const btnTheme = document.getElementById('btn-theme');
    if (btnTheme) {
      btnTheme.addEventListener('click', (e) => {
        (e.currentTarget as HTMLElement)?.blur();
        onThemeToggle();
      });
    }

    const btnHeadlights = document.getElementById('btn-headlights');
    if (btnHeadlights) {
      btnHeadlights.addEventListener('click', (e) => {
        (e.currentTarget as HTMLElement)?.blur();
        this.updateHeadlightState(onHeadlightsToggle());
      });
    }

    const btnReset = document.getElementById('btn-reset');
    if (btnReset) {
      btnReset.addEventListener('click', (e) => {
        (e.currentTarget as HTMLElement)?.blur();
        onReset();
      });
    }

    const btnAutopilot = document.getElementById('btn-autopilot');
    if (btnAutopilot) {
      btnAutopilot.addEventListener('click', (e) => {
        (e.currentTarget as HTMLElement)?.blur();
        onAutopilotToggle();
      });
    }

    const btnHorn = document.getElementById('btn-horn');
    if (btnHorn) {
      btnHorn.addEventListener('click', (e) => {
        (e.currentTarget as HTMLElement)?.blur();
        onHorn?.();
      });
    }

    const btnTruckSound = document.getElementById('btn-truck-sound');
    if (btnTruckSound) {
      btnTruckSound.addEventListener('click', (e) => {
        (e.currentTarget as HTMLElement)?.blur();
        const enabled = onTruckSoundToggle?.();
        if (enabled !== undefined) {
          this.updateTruckSoundState(enabled);
        }
      });
    }

    const btnGuide = document.getElementById('btn-guide');
    if (btnGuide) {
      btnGuide.addEventListener('click', (e) => {
        (e.currentTarget as HTMLElement)?.blur();
        this.toggleGuide();
      });
    }

    const btnGuideClose = document.getElementById('btn-guide-close');
    if (btnGuideClose) {
      btnGuideClose.addEventListener('click', () => {
        this.toggleGuide(false);
      });
    }

    const nativeShare = document.getElementById('btn-native-share');
    if (nativeShare && typeof navigator.share === 'function') {
      nativeShare.hidden = false;
      nativeShare.addEventListener('click', () => this.shareTrip(getTripParams, true));
    }

    const btnShare = document.getElementById('btn-share');
    if (btnShare) {
      btnShare.addEventListener('click', (e) => {
        (e.currentTarget as HTMLElement)?.blur();
        this.shareTrip(getTripParams);
      });
    }

    const btnFps = document.getElementById('btn-fps')!;
    btnFps.addEventListener('click', () => {
      this.fpsCounter.hidden = !this.fpsCounter.hidden;
      btnFps.setAttribute('aria-pressed', String(!this.fpsCounter.hidden));
      btnFps.textContent = this.fpsCounter.hidden ? 'Show FPS' : 'Hide FPS';
      this.frameCount = 0;
      this.lastFpsTime = performance.now();
    });

    // Dismiss guide on Esc key
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isGuideOpen()) {
        this.toggleGuide(false);
      }
    });
  }

  public isGuideOpen(): boolean {
    return this.guideEl ? this.guideEl.classList.contains('is-open') : false;
  }

  public toggleGuide(force?: boolean): void {
    if (!this.guideEl) return;
    const shouldOpen = force !== undefined ? force : !this.isGuideOpen();
    this.guideEl.inert = !shouldOpen;
    this.guideEl.classList.toggle('is-open', shouldOpen);
    this.guideEl.setAttribute('aria-hidden', (!shouldOpen).toString());
    const btnGuide = document.getElementById('btn-guide');
    if (shouldOpen) {
      document.getElementById('btn-guide-close')?.focus({ preventScroll: true });
    } else {
      btnGuide?.focus({ preventScroll: true });
    }
    if (btnGuide) {
      btnGuide.setAttribute('aria-expanded', shouldOpen.toString());
      btnGuide.classList.toggle('guide-active', shouldOpen);
    }
  }

  public async shareTrip(getTripParams?: () => TripShareState, native = false): Promise<void> {
    const params = getTripParams?.();
    const url = new URL('https://desiroads.space/');
    if (params) {
      if (params.theme && params.theme !== 'golden') {
        url.searchParams.set('theme', params.theme);
      }
      if (params.radio && params.radio !== 'highway') {
        url.searchParams.set('radio', params.radio);
      }
      if (params.autopilot) {
        url.searchParams.set('autopilot', '1');
      }
      if (params.camera && params.camera !== 0) {
        url.searchParams.set('cam', params.camera.toString());
      }
    }

    url.searchParams.set('utm_source', 'trip_share');
    const shareUrl = url.toString();
    if (native) {
      try {
        await navigator.share({ title: 'Desi Roads', url: shareUrl });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        this.showToast('Sharing unavailable. Use Copy trip link.');
        return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      this.showToast('Trip link copied');
    } catch {
      window.prompt('Copy this trip link', shareUrl);
    }
  }

  public showToast(message: string): void {
    if (!this.toastEl) return;
    this.toastEl.textContent = message;
    this.toastEl.classList.add('is-visible');

    if (this.toastTimeout !== null) {
      window.clearTimeout(this.toastTimeout);
    }

    this.toastTimeout = window.setTimeout(() => {
      if (this.toastEl) {
        this.toastEl.classList.remove('is-visible');
      }
      this.toastTimeout = null;
    }, 2800);
  }

  public refreshIcons(): void {
    createIcons({
      icons: {
        Volume2,
        VolumeX,
        Megaphone,
        Sun,
        CloudRain,
        Moon,
        Camera,
        Eye,
        Gauge,
        Video,
        RotateCcw,
        Navigation,
        ChevronLeft,
        ChevronRight,
        Lightbulb,
        LightbulbOff,
        BookOpen,
        Share2,
        Sparkles,
        Coffee,
        Radio,
        CircleHelp,
        X
      }
    });
  }

  public updateCameraText(mode: CameraMode): void {
    const btnCamera = document.getElementById('btn-camera');
    const modeName = { chase: 'Chase Cam', hood: 'Hood Cam', drone: 'Drone Cam', cockpit: 'Cockpit' }[mode];
    this.dial.classList.toggle('in-cockpit', mode === 'cockpit');
    if (btnCamera) {
      btnCamera.title = `Switch Camera (C) [${modeName}]`;
      btnCamera.setAttribute('aria-label', `Switch Camera, currently ${modeName}`);
    }
    const camIcon = document.getElementById('cam-icon');
    if (camIcon) {
      const iconName = { chase: 'camera', hood: 'eye', drone: 'video', cockpit: 'gauge' }[mode];
      camIcon.innerHTML = `<i data-lucide="${iconName}"></i>`;
      this.refreshIcons();
    }
  }

  public updateThemeText(theme: LightingTheme): void {
    const btnTheme = document.getElementById('btn-theme');
    this.dial.classList.toggle('is-night', theme === 'night');
    const themeName = theme === 'golden' ? 'Golden Hour' : (theme === 'monsoon' ? 'Monsoon Green' : 'Night Cruise');
    if (btnTheme) {
      btnTheme.title = `Toggle Lighting Preset (T) [${themeName}]`;
      btnTheme.setAttribute('aria-label', `Toggle Lighting Preset, currently ${themeName}`);
    }
    const themeIcon = document.getElementById('theme-icon');
    if (themeIcon) {
      const iconName = theme === 'golden' ? 'sun' : (theme === 'monsoon' ? 'cloud-rain' : 'moon');
      themeIcon.innerHTML = `<i data-lucide="${iconName}"></i>`;
      this.refreshIcons();
    }
  }

  public updateAutopilotText(enabled: boolean): void {
    if (this.autopilotEl) {
      this.autopilotEl.hidden = !enabled;
    }
    const btnAutopilot = document.getElementById('btn-autopilot');
    if (btnAutopilot) {
      btnAutopilot.classList.toggle('autopilot-active', enabled);
      btnAutopilot.setAttribute('aria-pressed', enabled.toString());
      btnAutopilot.setAttribute('aria-label', enabled ? 'Disengage Autopilot' : 'Engage Autopilot');
      btnAutopilot.title = `${enabled ? 'Disengage' : 'Toggle'} Autopilot (P)`;
    }
  }

  public updateHeadlightState(enabled: boolean): void {
    const button = document.getElementById('btn-headlights');
    const icon = document.getElementById('headlights-icon');
    document.getElementById('headlight-indicator')!.toggleAttribute('hidden', !enabled);

    if (button) {
      button.classList.toggle('headlights-active', enabled);
      button.setAttribute('aria-pressed', enabled.toString());
      button.setAttribute('aria-label', enabled ? 'Turn headlights off' : 'Turn headlights on');
      button.title = `${enabled ? 'Turn Off' : 'Turn On'} Headlights (L)`;
    }
    if (icon) {
      icon.innerHTML = `<i data-lucide="${enabled ? 'lightbulb' : 'lightbulb-off'}"></i>`;
      this.refreshIcons();
    }
  }

  public updateTruckSoundState(enabled: boolean): void {
    const button = document.getElementById('btn-truck-sound');
    const icon = document.getElementById('truck-sound-icon');

    if (button) {
      button.classList.toggle('truck-sound-active', enabled);
      button.classList.toggle('truck-sound-muted', !enabled);
      button.setAttribute('aria-pressed', enabled.toString());
      button.setAttribute('aria-label', enabled ? 'Mute truck sound' : 'Unmute truck sound');
      button.title = `${enabled ? 'Mute' : 'Unmute'} Truck Sound (M)`;
    }
    if (icon) {
      icon.innerHTML = `<i data-lucide="${enabled ? 'volume-2' : 'volume-x'}"></i>`;
      this.refreshIcons();
    }
  }

  public update(car: CarController): void {
    const speed = Math.abs(car.speedKmh);
    const value = Math.round(speed).toString();
    if (this.speedEl && this.speedEl.textContent !== value) {
      this.speedEl.textContent = value;
    }
    const rotation = `rotate(${dialAngle(speed).toFixed(2)} 120 120)`;
    if (this.needle.getAttribute('transform') !== rotation) {
      this.needle.setAttribute('transform', rotation);
    }
    this.reverse.toggleAttribute('hidden', car.speedKmh >= 0);
    this.handbrake.toggleAttribute('hidden', !car.handbrakeEngaged);
    this.offRoad.toggleAttribute('hidden', !car.isOffRoad);

    const distance = `${car.distanceTraveledKm.toFixed(1)} KM`;
    if (this.distanceEl && this.distanceEl.textContent !== distance) {
      this.distanceEl.textContent = distance;
    }

    if (this.fpsCounter.hidden) return;
    this.frameCount++;
    const now = performance.now();
    if (now - this.lastFpsTime >= 500) {
      this.currentFps = Math.round((this.frameCount * 1000) / (now - this.lastFpsTime));
      this.frameCount = 0;
      this.lastFpsTime = now;
      if (this.fpsEl) {
        this.fpsEl.textContent = this.currentFps.toString();
      }
    }
  }
}
