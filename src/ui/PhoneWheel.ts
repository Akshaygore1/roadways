import { disconnected, pairingError, PhoneLink, type Dashboard } from '../core/PhoneLink';
import type { InputManager } from '../core/Input';
import { t } from './Language';

const actions = ['horn', 'camera', 'lights', 'pause'] as const;
const clamp = (value: number) => Math.max(-1, Math.min(1, value));

export class PhoneWheel {
  public readonly dialog = document.querySelector<HTMLDialogElement>('#phone-wheel')!;
  public impact = 0;
  private readonly message = this.dialog.querySelector('p')!;
  private readonly qr = this.dialog.querySelector('img')!;
  private readonly copy = document.getElementById('wheel-copy')!;
  private readonly retry = document.getElementById('wheel-retry')!;
  private readonly url = this.dialog.querySelector('input')!;
  private link?: PhoneLink;
  private last = 0;
  private sent = 0;
  private counts = { horn: 0, camera: 0, lights: 0, pause: 0 };

  constructor(
    private readonly input: InputManager,
    private readonly open: () => void,
    private readonly connected: (active: boolean) => void,
    private readonly togglePause: () => void,
    private readonly dashboard: () => Dashboard
  ) {
    for (const button of document.querySelectorAll('[data-wheel]')) {
      button.addEventListener('click', () => this.pair());
    }
    this.retry.onclick = () => this.pair();
    this.dialog.addEventListener('close', () => {
      if (!this.last) this.reset();
    });
    this.copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(this.url.value);
        this.copy.textContent = t('Copied');
      } catch {
        this.url.hidden = false;
        this.url.select();
      }
    };
  }

  private reset(): void {
    this.link?.close();
    this.link = undefined;
    if (this.last) {
      this.input.outside = null;
      this.input.throttle = 0;
      this.last = 0;
      this.connected(false);
    }
    this.qr.hidden = this.copy.hidden = this.url.hidden = true;
    this.qr.removeAttribute('src');
    this.url.value = '';
  }

  private pair(): void {
    this.reset();
    this.open();
    this.message.textContent = t('Connecting…');
    this.retry.hidden = true;
    this.counts = { horn: 0, camera: 0, lights: 0, pause: 0 };
    if (!window.RTCPeerConnection) return this.fail(pairingError);
    this.link = new PhoneLink(data => this.receive(data), reason => this.fail(reason));
    this.link.start(null, code => void this.showCode(code));
  }

  private async showCode(code: string): Promise<void> {
    const url = location.origin + '/wheel/#' + code + '.' + document.documentElement.lang;
    this.url.value = url;
    this.copy.hidden = false;
    this.copy.textContent = t('Copy link');
    this.message.textContent = t('Scan with your phone on the same Wi-Fi.');
    try {
      const { default: encode } = await import('qrcode-generator');
      if (url !== this.url.value) return;
      const qr = encode(0, 'M');
      qr.addData(url);
      qr.make();
      this.qr.src = qr.createDataURL(6);
      this.qr.hidden = false;
    } catch {
      this.message.textContent = t('Copy the link and open it on your phone.');
    }
  }

  private fail(reason: string): void {
    this.reset();
    this.open();
    this.message.textContent = t(reason);
    this.retry.hidden = false;
  }

  private receive(data: Record<string, unknown>): void {
    const { steering, throttle } = data;
    if (typeof steering !== 'number' || typeof throttle !== 'number' ||
        !Number.isFinite(steering) || !Number.isFinite(throttle)) return;
    for (const action of actions) {
      const count = data[action];
      if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < this.counts[action]) return;
    }
    if (!this.last) {
      this.qr.removeAttribute('src');
      this.url.value = '';
      this.last = performance.now();
      this.connected(true);
      this.dialog.close();
    }
    this.last = performance.now();
    this.input.outside = { steering: clamp(steering), throttle: clamp(throttle) };
    for (const action of actions) {
      if (data[action] === this.counts[action]) continue;
      this.counts[action] = data[action] as number;
      if (action === 'pause') this.togglePause();
      else if (!document.querySelector('dialog[open]')) {
        if (action === 'horn') this.input.onHorn?.();
        if (action === 'camera') this.input.onCameraToggle?.();
        if (action === 'lights') this.input.onHeadlightsToggle?.();
      }
    }
  }

  public update(now: number, speed: number): void {
    if (!this.last) return;
    if (now - this.last > 2000) return this.fail(disconnected);
    if (now - this.last > 500) {
      const brake = Math.abs(speed) > 4 ? -Math.sign(speed) * 0.3 : 0;
      this.input.outside = { steering: 0, throttle: brake };
      this.input.throttle = brake;
    }
    if (now - this.sent >= 100) {
      this.link?.send(this.dashboard());
      this.impact = 0;
      this.sent = now;
    }
  }

  public get active(): boolean {
    return !!this.last;
  }
}
