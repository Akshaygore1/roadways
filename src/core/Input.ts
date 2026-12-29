/** Analogue controls from outside the page's own keys and buttons, from -1 to +1. */
export interface OutsideInput {
  steering: number;
  throttle: number;
}

export class InputManager {
  /** Used whenever no key or button is held for that control. */
  public outside: OutsideInput | null = null;
  public throttle: number = 0;   // -1 (reverse/brake) to +1 (accelerate)
  public steering: number = 0;   // -1 (left) to +1 (right)
  public handbrake: boolean = false;
  public onCabControl?: (code: string) => void;
  public onCameraToggle?: () => void;
  public onReset?: () => void;
  public onThemeToggle?: () => void;
  public onHeadlightsToggle?: () => void;
  public onAutopilotToggle?: () => void;
  public onHorn?: () => void;
  public onTruckSoundToggle?: () => void;
  public onGuideToggle?: () => void;
  public onShareTrip?: () => void;
  public onJobBoard?: () => void;
  public onStopAction?: () => void;
  public onMap?: () => void;
  public onEngineBrake?: () => void;
  public onShift?: (step: 1 | -1) => void;

  private enabled = true;
  private keys: Record<string, boolean> = {};
  private readonly touchPointers = new Map<string, number>();
  private readonly shortcuts = new Map<string, HTMLElement>();

  constructor() {
    for (const button of document.querySelectorAll<HTMLElement>('.hud-btn[data-key]')) {
      this.shortcuts.set(`Key${button.dataset.key}`, button);
    }
    this.setupKeyboard();
    this.setupTouch();
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) this.releaseInputs();
  }

  private setupKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      if (!this.enabled || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.code === 'Space' && e.target instanceof HTMLElement && e.target.closest('#game-guide')) return;

      // Keep keyboard navigation available until a driving key is pressed.
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code) && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }

      this.keys[e.code] = true;
      if (e.repeat && e.code !== 'KeyH') return;
      this.shortcuts.get(e.code)?.classList.add('is-pressed');

      if (['KeyQ', 'KeyE', 'KeyX', 'KeyU', 'KeyO', 'KeyJ', 'KeyN', 'KeyB', 'KeyV', 'PageUp', 'PageDown',
        'BracketLeft', 'BracketRight', 'Home'].includes(e.code) && !document.querySelector('#game-guide[aria-hidden="false"]')) {
        e.preventDefault();
        this.onCabControl?.(e.code);
      } else if (e.code === 'KeyC') {
        this.onCameraToggle?.();
      } else if (e.code === 'KeyR') {
        this.onReset?.();
      } else if (e.code === 'KeyT') {
        this.onThemeToggle?.();
      } else if (e.code === 'KeyL') {
        this.onHeadlightsToggle?.();
      } else if (e.code === 'KeyP') {
        this.onAutopilotToggle?.();
      } else if (e.code === 'KeyH') {
        this.onHorn?.();
      } else if (e.code === 'KeyM') {
        this.onTruckSoundToggle?.();
      } else if (e.code === 'KeyI') {
        this.onGuideToggle?.();
      } else if (e.code === 'KeyK') {
        this.onShareTrip?.();
      } else if (e.code === 'KeyG') {
        this.onJobBoard?.();
      } else if (e.code === 'KeyF') {
        this.onStopAction?.();
      } else if (e.code === 'KeyY') {
        this.onMap?.();
      } else if (e.code === 'KeyZ') {
        this.onEngineBrake?.();
      } else if (e.code === 'Period' || e.code === 'Comma') {
        this.onShift?.(e.code === 'Period' ? 1 : -1);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      this.shortcuts.get(e.code)?.classList.remove('is-pressed');
    });

    window.addEventListener('blur', () => this.releaseInputs());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.releaseInputs();
      }
    });
  }

  private releaseInputs(): void {
    this.keys = {};
    this.touchPointers.clear();
    document.querySelectorAll('.hud-btn.is-pressed, .touch-btn.is-pressed').forEach(button => {
      button.classList.remove('is-pressed');
    });
    this.throttle = 0;
    this.steering = 0;
    this.handbrake = false;
  }

  private setupTouch(): void {
    const btnGas = document.getElementById('btn-gas');
    const btnBrake = document.getElementById('btn-brake');
    const btnLeft = document.getElementById('btn-left');
    const btnRight = document.getElementById('btn-right');

    const bindTouch = (el: HTMLElement | null, key: string) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || this.touchPointers.has(key)) return;
        e.preventDefault();
        if (e.buttons & 1) el.setPointerCapture(e.pointerId);
        this.touchPointers.set(key, e.pointerId);
        el.classList.add('is-pressed');
      });
      const release = (e: PointerEvent) => {
        if (this.touchPointers.get(key) !== e.pointerId) return;
        this.touchPointers.delete(key);
        el.classList.remove('is-pressed');
      };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
    };

    bindTouch(btnGas, 'KeyW');
    bindTouch(btnBrake, 'KeyS');
    bindTouch(btnLeft, 'KeyA');
    bindTouch(btnRight, 'KeyD');

    // Pointer events, because a click does not fire while another finger holds the gas.
    for (const [id, step] of [['btn-gear-up', 1], ['btn-gear-down', -1]] as const) {
      document.getElementById(id)?.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !this.enabled) return;
        e.preventDefault();
        this.onShift?.(step);
      });
    }
  }

  public update(delta: number): void {
    let targetThrottle = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp'] || this.touchPointers.has('KeyW')) targetThrottle += 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown'] || this.touchPointers.has('KeyS')) targetThrottle -= 1;

    let targetSteer = 0;
    if (this.keys['KeyA'] || this.keys['ArrowLeft'] || this.touchPointers.has('KeyA')) targetSteer -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight'] || this.touchPointers.has('KeyD')) targetSteer += 1;

    this.handbrake = !!this.keys['Space'];

    // Smooth input interpolation
    const steerSpeed = 8.0;
    // Outside steering is already smooth, so easing it again would only add delay.
    if (targetSteer === 0 && this.outside) this.steering = this.outside.steering;
    else this.steering += (targetSteer - this.steering) * Math.min(1, delta * steerSpeed);
    if (targetThrottle === 0 && this.outside) targetThrottle = this.outside.throttle;
    this.throttle += (targetThrottle - this.throttle) * Math.min(1, delta * 10.0);
  }
}
