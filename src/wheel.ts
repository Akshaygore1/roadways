import { Camera, Crosshair, Lightbulb, Megaphone, Pause, createIcons } from 'lucide';
import { CONFIG } from './config';
import { PhoneLink, disconnected, pairingError, type Controls } from './core/PhoneLink';
import { TiltSteering } from './core/TiltSteering';
import { isLanguage, setLanguage, t } from './ui/Language';

createIcons({ icons: { Camera, Crosshair, Lightbulb, Megaphone, Pause } });
const [code, language] = location.hash.slice(1).split('.');
history.replaceState(null, '', location.pathname);
if (isLanguage(language)) setLanguage(language);
const element = (id: string) => document.getElementById(id)!;
const overlay = document.querySelector('aside')!;
const status = document.querySelector('p')!;
const start = element('start');
const controls: Controls = { steering: 0, throttle: 0, horn: 0, camera: 0, lights: 0, pause: 0 };
const pedals = new Map<string, number>();
let link: PhoneLink | undefined;
let pulse = 0;
let last = 0;
let paused = true;
let wake: WakeLockSentinel | undefined;

function release(): void {
  pedals.clear();
  controls.throttle = 0;
  for (const button of document.querySelectorAll('.is-pressed')) button.classList.remove('is-pressed');
}

function stop(reason: string): void {
  release();
  controls.steering = 0;
  link?.send(controls);
  link?.close();
  link = undefined;
  window.clearInterval(pulse);
  tilt.stop();
  void wake?.release();
  overlay.hidden = false;
  start.hidden = true;
  status.textContent = t(reason) + ' ' + t('Open a new link from the PC.');
}

function dashboard(data: Record<string, unknown>): void {
  if (typeof data.speed !== 'number' || typeof data.gear !== 'number' || typeof data.paused !== 'boolean') return;
  last = performance.now();
  overlay.hidden = true;
  if (isLanguage(data.language) && data.language !== document.documentElement.lang) setLanguage(data.language);
  if (paused !== data.paused) release();
  paused = data.paused;
  element('live').textContent = t(paused ? 'Paused' : 'Live');
  element('pause').querySelector('span')!.textContent = t(paused ? 'Resume' : 'Pause');
  document.querySelector('output')!.textContent = t('{speed} km/h · Gear {gear}', {
    speed: data.speed, gear: data.gear < 0 ? 'R' : data.gear
  });
  const color = (value: unknown) => typeof value === 'string' && /^#[a-f0-9]{6}$/i.test(value) ? value : '';
  element('horn').style.backgroundColor = color(data.paint);
  element('flowers').style.stroke = color(data.garland);
  if (typeof data.impact === 'number' && data.impact > 0) navigator.vibrate?.(Math.min(150, data.impact * 150));
}

const motionError = 'Allow motion access and hold the phone sideways.';
const tilt = new TiltSteering(value => {
  controls.steering = value;
  element('rim').style.transform = 'rotate(' + (-value * CONFIG.tilt.wheelLock) + 'deg)';
  if (link) return;
  link = new PhoneLink(dashboard, stop);
  link.start(code);
  pulse = window.setInterval(() => {
    if (last && performance.now() - last > 2500) stop(disconnected);
    else link?.send(controls);
  }, 1000 / 30);
}, () => {
  void wake?.release();
  status.textContent = t(motionError);
  start.hidden = false;
}, CONFIG.tilt.wheelLock);

if (!/^[a-f0-9]{32}$/.test(code) || !window.RTCPeerConnection) stop(pairingError);
else if (!TiltSteering.supported) {
  start.hidden = true;
  status.textContent = t(motionError);
} else {
  status.textContent = t('Hold the phone sideways and level.');
  start.onclick = () => {
    start.hidden = true;
    status.textContent = t('Connecting…');
    tilt.start();
    if (navigator.wakeLock) {
      void navigator.wakeLock.request('screen').then(lock => {
        if (document.hidden) void lock.release();
        else wake = lock;
      }).catch(() => console.warn('Screen wake lock unavailable'));
    }
  };
}

for (const id of ['gas', 'brake']) {
  const button = element(id);
  const update = () => {
    controls.throttle = pedals.has('brake') ? -1 : Number(pedals.has('gas'));
    button.classList.toggle('is-pressed', pedals.has(id));
  };
  button.onpointerdown = event => {
    if (paused || pedals.has(id)) return;
    button.setPointerCapture(event.pointerId);
    pedals.set(id, event.pointerId);
    update();
  };
  button.onpointerup = button.onpointercancel = button.onlostpointercapture = event => {
    if (pedals.get(id) !== event.pointerId) return;
    pedals.delete(id);
    update();
  };
}
for (const id of ['camera', 'lights', 'pause', 'horn'] as const) {
  element(id).onpointerdown = () => {
    if (id === 'pause') release();
    if (!paused || id === 'pause') controls[id]++;
  };
}
element('center').onclick = () => tilt.recenter();
window.addEventListener('blur', release);
window.addEventListener('pagehide', () => stop(disconnected));
document.addEventListener('visibilitychange', () => {
  if (document.hidden && link) stop(disconnected);
});
