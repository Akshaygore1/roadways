import { CONFIG } from '../config';

export const STEERING_MODES = ['buttons', 'tilt'] as const;
export type SteeringMode = typeof STEERING_MODES[number];

const DEGREES = 180 / Math.PI;

type PermissionRequest = { requestPermission?: () => Promise<'granted' | 'denied'> };

/** Steering from -1 to +1 for a turn in degrees, positive to the right. */
export function steeringFor(degrees: number, fullLock = CONFIG.tilt.fullLock): number {
  const { deadZone, curve } = CONFIG.tilt;
  const share = Math.min(1, Math.max(0, Math.abs(degrees) - deadZone) / (fullLock - deadZone));
  return Math.sign(degrees) * share ** curve;
}

/** Reads the phone as a steering wheel. Gravity stays reliable while the phone is upright, unlike tilt angles. */
export class TiltSteering {
  public static get supported(): boolean {
    return 'DeviceMotionEvent' in window && window.matchMedia('(any-pointer: coarse)').matches;
  }

  private active = false;
  private x = 0;
  private y = 0;
  private lastReading = 0;
  private center: number | null = null;
  private timer = 0;

  /** `failed` runs when motion access is refused or the device has no sensor. */
  constructor(private readonly steer: (value: number) => void, private readonly failed: () => void,
    private readonly lock = CONFIG.tilt.fullLock) {}

  public start(): void {
    if (this.active) return;
    this.active = true;
    // Safari only shows its motion prompt in answer to a tap.
    if ((DeviceMotionEvent as unknown as PermissionRequest).requestPermission) window.addEventListener('click', this.askPermission);
    else this.listen();
  }

  public stop(): void {
    this.active = false;
    window.clearTimeout(this.timer);
    window.removeEventListener('click', this.askPermission);
    window.removeEventListener('devicemotion', this.read);
    this.lastReading = 0;
    this.center = null;
  }

  /** Takes the next reading as straight ahead. */
  public recenter(): void {
    this.center = null;
  }

  private readonly askPermission = async (): Promise<void> => {
    window.removeEventListener('click', this.askPermission);
    const answer = await (DeviceMotionEvent as unknown as PermissionRequest).requestPermission!().catch(() => 'denied');
    if (!this.active) return;
    if (answer === 'granted') this.listen();
    else this.fail();
  };

  private listen(): void {
    window.addEventListener('devicemotion', this.read);
    this.awaitSensor();
  }

  /** Browsers send no motion to a hidden page, so only a visible one counts as having no sensor. */
  private awaitSensor(): void {
    this.timer = window.setTimeout(() => document.hidden ? this.awaitSensor() : this.fail(), CONFIG.tilt.sensorTimeoutMs);
  }

  private fail(): void {
    this.stop();
    this.failed();
  }

  private readonly read = ({ accelerationIncludingGravity: gravity, timeStamp }: DeviceMotionEvent): void => {
    if (!gravity || gravity.x === null || gravity.y === null) return;
    window.clearTimeout(this.timer);
    const blend = this.lastReading ? 1 - Math.exp((this.lastReading - timeStamp) / CONFIG.tilt.smoothingMs) : 1;
    this.lastReading = timeStamp;
    this.x += (gravity.x - this.x) * blend;
    this.y += (gravity.y - this.y) * blend;
    // A phone lying flat has no left or right.
    if (Math.hypot(this.x, this.y) < CONFIG.tilt.minGravity) {
      this.steer(0);
      return;
    }
    const angle = Math.atan2(this.x, this.y) * DEGREES;
    this.center ??= angle;
    // Safari reports gravity with the opposite sign, which shifts both angles equally and cancels out.
    const turn = this.center - angle;
    this.steer(steeringFor(turn - 360 * Math.round(turn / 360), this.lock));
  };
}
