import * as THREE from 'three';
import { batch, box, enamel, rod, steel, upholstery } from './Coachwork';
import { CabShell } from './CabShell';
import { Mirrors } from './Mirrors';
import { CONFIG, MUSIC_PLAYLISTS, type MusicMoodId } from '../config';
import type { LightingTheme } from '../world/Environment';
import type { CarController } from './CarController';

function gaugeFace(max: number, unit: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(192, 192);
  ctx.fillStyle = '#111918';
  ctx.fillRect(-192, -192, 384, 384);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 26px sans-serif';
  for (let i = 0; i <= 30; i++) {
    const angle = (i / 30 - 0.5) * Math.PI * 1.4;
    ctx.fillStyle = i >= 26 ? '#ff7951' : '#fff0cd';
    ctx.save();
    ctx.rotate(angle);
    ctx.fillRect(-2, -175, 4, i % 5 ? 11 : 24);
    ctx.restore();
    if (i % 5 === 0) ctx.fillText(String(i * max / 30), 126 * Math.sin(angle), -126 * Math.cos(angle));
  }
  ctx.font = 'bold 21px sans-serif';
  ctx.fillStyle = '#f4c885';
  ctx.fillText(unit, 0, 86);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Driver-relative geometry in metres, looking down the camera's local -Z axis. */
export class Cockpit {
  public readonly group = new THREE.Group();
  private readonly leather = upholstery('leather_red_02', 0x332821);
  private readonly shell = new CabShell(this.leather);
  public readonly mirrors = new Mirrors(this.shell.mirrors);
  public readonly seat = new THREE.Vector3();
  private readonly doorOpen = [false, false];
  private readonly radio = document.createElement('canvas');
  private readonly radioMap = new THREE.CanvasTexture(this.radio);
  private station?: MusicMoodId;
  private signal = 0;
  private blink = 0;
  private readonly arrows: THREE.Mesh[] = [];
  private readonly wheel = new THREE.Group();
  private readonly needles: THREE.Group[] = [];
  private readonly wipers: THREE.Group[] = [];
  private readonly readout = document.createElement('canvas');
  private readonly display = new THREE.CanvasTexture(this.readout);
  private lastSpeed = '';
  private rpm = CONFIG.audio.idleRpm;
  private sweep = 0;

  constructor() {
    this.group.rotation.y = Math.PI;
    this.group.add(this.shell.group);
    const rubber = new THREE.MeshStandardMaterial({ color: 0x272523, roughness: 0.87 });
    const trim = new THREE.MeshStandardMaterial({ color: 0x47504c, roughness: 0.72 });
    const paint = enamel(0x17625c);
    const black = new THREE.MeshStandardMaterial({ color: 0x111416 });
    const accent = new THREE.MeshStandardMaterial({ color: 0xe69236 });
    const leather = this.leather;
    const center = -CONFIG.camera.driverSideOffset;
    // Split screen, painted steel pillars and rubber seals.
    box(this.group, paint, 2.44, 0.118, 0.27, center, 0.459, -0.955, 0.035);
    box(this.group, rubber, 2.5, 0.052, 0.09, center, 0.435, -1.01, 0.014);
    for (const x of [center - 1.18, center, center + 1.18]) {
      const width = x === center ? 0.047 : 0.105;
      box(this.group, rubber, width + 0.025, 1, 0.09, x, 0, -1.03, 0.012).rotation.x = 0.16;
      box(this.group, paint, width, 1, 0.095, x, 0, -1.016, 0.01).rotation.x = 0.16;
    }
    // Brass pendant and saffron tassel beside the passenger-side screen.
    const charm = new THREE.Group();
    charm.position.set(center - 0.117, 0.43, -0.94);
    this.group.add(charm);
    box(charm, rubber, 0.004, 0.144, 0.004, 0, -0.07, 0);
    box(charm, accent, 0.053, 0.053, 0.012, 0, -0.174, 0, 0.005).rotation.z = Math.PI / 4;
    box(charm, paint, 0.032, 0.032, 0.014, 0, -0.174, 0, 0.004).rotation.z = Math.PI / 4;
    const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.019, 0.07, 12), accent);
    tassel.position.y = -0.238;
    charm.add(tassel);

    for (const x of [center - 0.99, center + 0.18]) {
      const wiper = new THREE.Group();
      wiper.position.set(x, -0.421, -1.168);
      wiper.rotation.x = 0.16;
      rod(wiper, steel, [0, 0, -0.012], [0, 0, 0.068], 0.021);
      box(wiper, black, 0.48, 0.014, 0.014, 0.24, 0, 0);
      box(wiper, rubber, 0.59, 0.025, 0.019, 0.48, 0.012, 0.008);
      this.group.add(wiper);
      this.wipers.push(wiper);
    }

    // Padded dash, painted passenger fascia and recessed ventilation slots.
    box(this.group, trim, 2.42, 0.45, 0.32, center, -0.615, -0.89, 0.055);
    box(this.group, leather, 2.42, 0.072, 0.175, center, -0.39, -0.973, 0.028);
    for (const side of [-1, 1]) {
      const width = 1.21 + side * center - 0.296;
      box(this.group, leather, width, 0.072, 0.22, side * (0.296 + width / 2), -0.39, -0.806, 0.022);
    }
    box(this.group, paint, 1.23, 0.25, 0.05, -1.02, -0.56, -0.72, 0.018);
    box(this.group, accent, 1.23, 0.009, 0.01, -1.02, -0.45, -0.691);
    for (const x of [-0.56, 0.43]) {
      box(this.group, black, 0.18, 0.11, 0.06, x, -0.494, -0.69, 0.018);
      for (let i = -2; i <= 2; i++) box(this.group, trim, 0.15, 0.007, 0.018, x, -0.494 + i * 0.017, -0.659);
    }

    // Recess the glovebox and radio in the passenger fascia.
    box(this.group, rubber, 0.622, 0.199, 0.032, -1.213, -0.566, -0.688, 0.015);
    box(this.group, leather, 0.601, 0.181, 0.039, -1.213, -0.566, -0.681, 0.018);
    box(this.group, steel, 0.128, 0.023, 0.021, -1.213, -0.51, -0.659, 0.009);
    box(this.group, rubber, 0.318, 0.163, 0.083, -0.525, -0.652, -0.665, 0.022);
    this.radio.width = 512;
    this.radio.height = 224;
    this.radioMap.colorSpace = THREE.SRGBColorSpace;
    const display = new THREE.Mesh(new THREE.PlaneGeometry(0.211, 0.094),
      new THREE.MeshBasicMaterial({ map: this.radioMap, toneMapped: false }));
    display.position.set(-0.525, -0.64, -0.621);
    this.group.add(display);
    for (const x of [-0.657, -0.393]) {
      rod(this.group, steel, [x, -0.65, -0.633], [x, -0.65, -0.602], 0.02, 28);
      rod(this.group, black, [x, -0.65, -0.605], [x, -0.65, -0.596], 0.016, 28);
    }
    for (let i = 0; i < 6; i++) {
      box(this.group, trim, 0.029, 0.018, 0.024, -0.615 + i * 0.036, -0.707, -0.618, 0.004);
    }

    const panel = new THREE.Group();
    panel.position.set(0, -0.405, -0.731);
    panel.rotation.x = -0.38;
    this.group.add(panel);
    box(panel, rubber, 0.61, 0.275, 0.18, 0, 0, -0.074, 0.045);
    box(panel, black, 0.56, 0.232, 0.03, 0, 0, 0.015, 0.014);
    const orange = new THREE.MeshBasicMaterial({ color: 0xff5825, toneMapped: false });
    for (const x of [-0.147, 0.147]) {
      const arrow = new THREE.Mesh(new THREE.CircleGeometry(0.013, 3),
        new THREE.MeshBasicMaterial({ color: 0x68ff86, toneMapped: false }));
      arrow.position.set(Math.sign(x) * 0.037, 0.072, 0.034);
      arrow.rotation.z = x < 0 ? Math.PI : 0;
      this.arrows.push(arrow);
      panel.add(arrow);
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.096, 0.005, 8, 48), steel);
      bezel.position.set(x, 0, 0.035);
      const face = new THREE.Mesh(new THREE.CircleGeometry(0.096, 48), new THREE.MeshBasicMaterial({
        map: x < 0 ? gaugeFace(30, 'RPM × 100') : gaugeFace(120, 'km/h'), toneMapped: false
      }));
      face.position.copy(bezel.position);
      const needle = new THREE.Group();
      needle.position.set(x, 0, 0.042);
      box(needle, orange, 0.004, 0.091, 0.002, 0, 0.034, 0);
      box(needle, steel, 0.015, 0.015, 0.006, 0, 0, 0.004, 0.003);
      this.needles.push(needle);
      bezel.scale.setScalar(0.87);
      face.scale.setScalar(0.87);
      needle.scale.setScalar(0.87);
      panel.add(bezel, face, needle);
    }

    this.readout.width = 256;
    this.readout.height = 144;
    this.display.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.115, 0.065),
      new THREE.MeshBasicMaterial({ map: this.display, toneMapped: false }));
    screen.position.set(0, 0.015, 0.034);
    panel.add(screen);

    const column = new THREE.Group();
    column.position.set(0, -0.393, -0.45);
    column.rotation.x = -0.45;
    this.group.add(column);
    rod(this.group, rubber, [0, -0.393, -0.45], [0, -0.789, -0.858], 0.059, 28);
    for (const side of [-1, 1]) {
      rod(this.group, rubber, [0, -0.476, -0.555], [0.272 * side, -0.471, -0.52], 0.012);
      rod(this.group, trim, [0.199 * side, -0.472, -0.53], [0.28 * side, -0.471, -0.52], 0.022);
    }
    column.add(this.wheel);
    this.wheel.scale.setScalar(1.08);
    this.wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.224, 0.019, 24, 112), leather));
    for (const angle of [0.13, Math.PI - 0.13, -Math.PI / 2]) {
      const spoke = new THREE.Group();
      spoke.rotation.z = angle;
      box(spoke, rubber, 0.213, 0.047, 0.032, 0.11, 0, 0, 0.01);
      box(spoke, steel, 0.11, 0.012, 0.006, 0.131, 0, 0.016, 0.003);
      this.wheel.add(spoke);
    }
    box(this.wheel, rubber, 0.17, 0.112, 0.055, 0, 0, 0.012, 0.026);
    box(this.wheel, steel, 0.067, 0.036, 0.008, 0, 0, 0.04, 0.004);
    box(this.wheel, paint, 0.059, 0.028, 0.006, 0, 0, 0.045, 0.003);
    for (const wiper of this.wipers) batch(wiper);
    batch(this.group);
  }

  public control(code: string, parked: boolean): void {
    const side = code === 'KeyQ' ? -1 : code === 'KeyE' ? 1 : code === 'KeyX' ? 2 : 0;
    if (side) {
      this.signal = this.signal === side ? 0 : side;
      this.blink = 0;
    }
    if (parked && (code === 'KeyO' || code === 'KeyU')) {
      const i = code === 'KeyO' ? 1 : 0;
      this.doorOpen[i] = !this.doorOpen[i];
    }
    if (code === 'PageUp' || code === 'PageDown') {
      this.seat.y = THREE.MathUtils.clamp(this.seat.y + (code === 'PageUp' ? 0.02 : -0.02), -0.06, 0.07);
    }
    if (code === 'BracketLeft' || code === 'BracketRight') {
      this.seat.z = THREE.MathUtils.clamp(this.seat.z + (code === 'BracketLeft' ? -0.025 : 0.025), -0.075, 0.075);
    }
    if (code === 'KeyJ' || code === 'KeyN') this.mirrors.adjust(0, code === 'KeyJ' ? 0.03 : -0.03);
    if (code === 'KeyB' || code === 'KeyV') this.mirrors.adjust(1, code === 'KeyB' ? 0.03 : -0.03);
  }

  private tune(station: MusicMoodId): void {
    if (station === this.station) return;
    this.station = station;
    const selection = MUSIC_PLAYLISTS.find(item => item.id === station)!;
    const ctx = this.radio.getContext('2d')!;
    ctx.fillStyle = '#0e191c';
    ctx.fillRect(0, 0, 512, 224);
    ctx.fillStyle = '#7cddd9';
    ctx.font = 'bold 32px monospace';
    ctx.fillText('DESI ROADS   /   FM ' + selection.frequency, 18, 46);
    ctx.fillStyle = '#fff1c9';
    ctx.font = 'bold 65px sans-serif';
    ctx.fillText(selection.label, 18, 137, 475);
    for (let i = 0; i < 41; i++) ctx.fillRect(21 + i * 11.5, 192, 3, i % 5 ? -10 : -24);
    this.radioMap.needsUpdate = true;
  }

  public update(car: CarController, theme: LightingTheme, dt: number, close: boolean, station: MusicMoodId): void {
    this.tune(station);
    this.shell.setCloseView(close);
    this.shell.driver.position.copy(this.seat);
    this.blink = (this.blink + dt) % 0.8;
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const active = (this.signal === side || this.signal === 2) && this.blink < 0.4;
      this.arrows[i].visible = active;
      this.shell.indicators[i].emissiveIntensity = active ? 4 : 0;
      if (Math.abs(car.speedKmh) > 0.5) this.doorOpen[i] = false;
      const hinge = this.shell.doors[i];
      hinge.rotation.y = THREE.MathUtils.damp(hinge.rotation.y, this.doorOpen[i] ? side * 1.18 : 0, 6, dt);
    }
    this.shell.pedals[0].rotation.x = car.isBraking ? 0.28 : 0;
    this.shell.pedals[1].rotation.x = 0.26 * (car.isBraking ? 0 : Math.abs(car.effectiveThrottle));
    this.wheel.rotation.z = -car.steeringFraction * Math.PI * 2.5;
    if (theme === 'monsoon' || this.sweep > 0) {
      this.sweep += dt * 4.5;
      if (this.sweep >= Math.PI * 2) this.sweep = theme === 'monsoon' ? this.sweep % (Math.PI * 2) : 0;
    }
    for (const wiper of this.wipers) wiper.rotation.z = 0.11 + 0.55 * (1 - Math.cos(this.sweep));

    const speed = Math.abs(car.speedKmh);
    // Estimate revs from the same automatic shift points as the engine audio.
    const { shiftSpeeds, idleRpm, maxRpm } = CONFIG.audio;
    let gear = 0;
    while (gear + 1 < shiftSpeeds.length && speed >= shiftSpeeds[gear + 1]) gear++;
    const reverse = car.speedKmh < 0;
    this.shell.lever.rotation.z = THREE.MathUtils.damp(this.shell.lever.rotation.z,
      reverse ? -0.18 : (1 - Math.floor(gear / 2)) * 0.13, 12, dt);
    this.shell.lever.rotation.x = THREE.MathUtils.damp(this.shell.lever.rotation.x,
      reverse || gear % 2 ? 0.15 : -0.15, 12, dt);
    const low = shiftSpeeds[gear];
    const high = shiftSpeeds[gear + 1] ?? CONFIG.physics.maxSpeed;
    const progress = car.speedKmh < 0 ? speed / CONFIG.physics.reverseMaxSpeed : (speed - low) / (high - low);
    const target = THREE.MathUtils.lerp(gear && car.speedKmh > 0 ? 1200 : idleRpm, maxRpm, Math.min(progress, 1));
    this.rpm = THREE.MathUtils.lerp(this.rpm, target, Math.min(dt * 8, 1));
    this.needles[0].rotation.z = (0.5 - this.rpm / 3000) * Math.PI * 1.4;
    this.needles[1].rotation.z = (0.5 - Math.min(speed / 120, 1)) * Math.PI * 1.4;

    const value = Math.round(speed).toString();
    if (value === this.lastSpeed) return;
    this.lastSpeed = value;
    const ctx = this.readout.getContext('2d')!;
    ctx.fillStyle = '#12201c';
    ctx.fillRect(0, 0, 256, 144);
    ctx.fillStyle = '#ffdda0';
    ctx.textAlign = 'center';
    ctx.font = 'bold 98px monospace';
    ctx.fillText(value, 128, 92);
    ctx.font = 'bold 32px monospace';
    ctx.fillText('km/h', 128, 132);
    this.display.needsUpdate = true;
  }
}
