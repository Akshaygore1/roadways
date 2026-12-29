import * as T from 'three';
import { CONFIG } from '../config';
import { lens } from './TruckTrim';
import { batch, box, enamel, glass, iron, ivory, red, rod, rubber, steel, tube, upholstery } from './Coachwork';

const center = -CONFIG.camera.driverSideOffset;
const binding = new T.MeshStandardMaterial({ color: 0x85654c, roughness: 0.82 });
const trim = new T.MeshStandardMaterial({ color: 0x353634, roughness: 0.84 });
const lining = new T.MeshStandardMaterial({ color: 0x968b74, roughness: 0.96 });
const teal = enamel(0x175046);

function door(side: number): T.Group {
  const hinge = new T.Group();
  hinge.position.set(center + side * 1.19, 0, -0.684);
  // Outer pressed skin, recessed waist, shoulder beads and a framed opening.
  box(hinge, ivory, 0.085, 0.863, 1.16, 0, -0.888, 0.59, 0.039);
  box(hinge, red, 0.018, 0.112, 1.136, side * 0.042, -0.84, 0.59, 0.008);
  for (const y of [-0.64, -0.57, -0.5]) {
    box(hinge, steel, 0.018, 0.016, 1.146, side * 0.044, y, 0.59, 0.007);
  }
  for (const z of [0.055, 1.128]) {
    box(hinge, ivory, 0.072, 0.925, 0.087, 0, -0.034, z, 0.02);
    box(hinge, rubber, 0.055, 0.85, 0.024, 0, -0.04, z < 0.1 ? 0.1 : 1.08, 0.009);
  }
  box(hinge, ivory, 0.078, 0.071, 1.14, 0, 0.397, 0.59, 0.02);
  box(hinge, rubber, 0.082, 0.026, 1.065, 0, -0.452, 0.59, 0.01);
  box(hinge, glass, 0.006, 0.826, 1, 0, -0.042, 0.59);
  box(hinge, steel, 0.019, 0.824, 0.023, 0, -0.04, 0.424, 0.007);
  box(hinge, trim, 0.04, 0.76, 1.079, -side * 0.048, -0.876, 0.59, 0.019);
  // Window crank and recessed escutcheon on the inside of the door.
  rod(hinge, rubber, [-side * 0.068, -0.79, 0.254], [-side * 0.083, -0.79, 0.254], 0.039);
  rod(hinge, steel, [-side * 0.083, -0.79, 0.254], [-side * 0.094, -0.857, 0.344], 0.011, 8);
  rod(hinge, rubber, [-side * 0.089, -0.857, 0.344], [-side * 0.136, -0.857, 0.344], 0.019, 12);
  box(hinge, rubber, 0.126, 0.071, 0.61, -side * 0.115, -0.703, 0.636, 0.031);
  box(hinge, iron, 0.095, 0.165, 0.68, -side * 0.105, -1.094, 0.65, 0.03);
  box(hinge, rubber, 0.042, 0.068, 0.238, side * 0.05, -0.66, 0.957, 0.02);
  tube(hinge, steel, [[side * 0.06, -0.66, 0.88], [side * 0.095, -0.652, 0.9],
    [side * 0.095, -0.652, 1.019], [side * 0.06, -0.66, 1.04]], 0.014);
  tube(hinge, steel, [[-side * 0.08, -0.69, 0.49], [-side * 0.14, -0.565, 0.39],
    [-side * 0.12, -0.558, 0.31], [-side * 0.055, -0.56, 0.29]], 0.019);
  for (const y of [-0.57, -1.14]) rod(hinge, steel, [side * 0.04, y, 0], [side * 0.04, y + 0.1, 0], 0.022);
  // Rolled lower pressing, sill protector and keyed latch.
  box(hinge, ivory, 0.048, 0.264, 1.012, side * 0.028, -1.072, 0.59, 0.023);
  box(hinge, steel, 0.014, 0.061, 1.083, side * 0.044, -1.255, 0.59, 0.006);
  for (const z of [0.112, 0.43, 0.75, 1.065]) {
    rod(hinge, iron, [side * 0.05, -1.255, z], [side * 0.054, -1.255, z], 0.008, 6);
  }
  for (const y of [-0.76, -0.92]) box(hinge, red, 0.008, 0.008, 1.115, side * 0.043, y, 0.59);
  rod(hinge, steel, [side * 0.041, -0.724, 1.01], [side * 0.055, -0.724, 1.01], 0.019);
  box(hinge, rubber, 0.006, 0.021, 0.005, side * 0.054, -0.724, 1.01);
  batch(hinge);
  return hinge;
}

function seat(fabric: T.Material, leather: T.Material, side: number): T.Group {
  const group = new T.Group();
  group.position.x = center + side * CONFIG.camera.driverSideOffset;
  box(group, iron, 0.48, 0.32, 0.49, 0, -1.075, 0.067, 0.036);
  for (let i = 0; i < 4; i++) box(group, rubber, 0.49, 0.038, 0.48, 0, -0.99 + i * 0.05, 0.067, 0.017);
  box(group, leather, 0.584, 0.157, 0.58, 0, -0.766, 0.04, 0.073);
  box(group, fabric, 0.411, 0.114, 0.506, 0, -0.718, 0.035, 0.051);
  box(group, leather, 0.556, 0.683, 0.148, 0, -0.401, 0.297, 0.072).rotation.x = 0.16;
  for (let i = 0; i < 6; i++) {
    box(group, fabric, 0.376, 0.097, 0.082, 0, -0.636 + i * 0.096, 0.165 + i * 0.015, 0.037).rotation.x = 0.16;
  }
  for (const sign of [-1, 1]) {
    const x = sign * 0.218;
    box(group, leather, 0.104, 0.6, 0.16, x, -0.399, 0.216, 0.05).rotation.x = 0.16;
    tube(group, binding, [[x, -0.685, -0.186], [x, -0.666, 0.078], [x, -0.592, 0.102],
      [x, -0.26, 0.156], [x, -0.127, 0.193]], 0.004);
    rod(group, steel, [x * 0.42, -0.112, 0.34], [x * 0.42, 0.073, 0.34], 0.011);
  }
  box(group, leather, 0.357, 0.218, 0.174, 0, 0.074, 0.32, 0.078);
  box(group, rubber, 0.051, 0.146, 0.082, -side * 0.317, -0.681, 0.145, 0.012);
  box(group, red, 0.038, 0.022, 0.056, -side * 0.317, -0.604, 0.145, 0.007);
  batch(group);
  return group;
}

export class CabShell {
  public readonly group = new T.Group();
  public readonly doors = [door(-1), door(1)];
  public readonly driver: T.Group;
  public readonly pedals: T.Group[] = [];
  public readonly lever = new T.Group();
  public readonly mirrors: T.Mesh[] = [];
  public readonly indicators = [-1, 1].map(() => {
    const signal = lens(0xe87909, 0xff7100);
    signal.emissiveIntensity = 0;
    return signal;
  });
  private readonly details = new T.Group();

  constructor(leather: T.Material) {
    const shell = this.group;
    const fabric = upholstery('denim_fabric', 0x989488);
    const floor = -1.25;
    const details = this.details;
    box(shell, iron, 2.42, 0.092, 2.25, center, floor - 0.037, 0.086, 0.024);
    box(shell, lining, 2.35, 0.078, 2.14, center, 0.468, 0.095, 0.028);
    box(shell, ivory, 2.422, 1.76, 0.066, center, -0.403, 1.15, 0.032);
    box(shell, fabric, 2.31, 1.53, 0.062, center, -0.352, 1.088, 0.026);
    box(shell, fabric, 2.29, 0.173, 0.562, center, -0.751, 0.796, 0.069);
    box(shell, trim, 2.28, 0.39, 0.54, center, -1.02, 0.813, 0.025);
    box(shell, ivory, 2.42, 0.816, 0.14, center, -0.913, -0.987, 0.045);
    box(shell, teal, 2.4, 0.099, 0.153, center, -0.468, -1.011, 0.031);
    for (let i = 0; i < 8; i++) box(details, lining, 2.18, 0.024, 0.035, center, 0.424, -0.72 + i * 0.234, 0.011);
    box(shell, trim, 0.32, 0.045, 0.165, center, 0.405, -0.034, 0.021);
    box(shell, new T.MeshStandardMaterial({ color: 0xffefd2, emissive: 0xf9b86f, emissiveIntensity: 0.32 }),
      0.245, 0.016, 0.104, center, 0.381, -0.034, 0.008);

    box(shell, iron, 0.505, 0.15, 0.62, 0, floor + 0.075, 0.067, 0.012);
    this.driver = seat(fabric, leather, 1);
    shell.add(this.driver, seat(fabric, leather, -1), ...this.doors);
    for (const side of [-1, 1]) {
      const x = center + side * 1.19;
      const sx = center + side * 0.55;
      // Raked laminated windscreen and quarter lights.
      box(shell, glass, 1.104, 0.92, 0.006, sx, -0.012, -1.042).rotation.x = 0.16;
      box(shell, ivory, 0.088, 0.86, 0.363, x, -0.89, -0.87, 0.035);
      box(shell, glass, 0.006, 0.84, 0.287, x, -0.035, -0.849);
      box(shell, ivory, 0.089, 0.932, 0.065, x, -0.01, -0.71, 0.018);
      box(shell, ivory, 0.091, 1.746, 0.676, x, -0.433, 0.841, 0.04);
      box(shell, red, 0.013, 0.112, 0.65, x + side * 0.046, -0.84, 0.843, 0.006);
      box(shell, teal, 0.017, 0.575, 0.483, x + side * 0.047, -0.05, 0.84, 0.008);
      for (let i = 0; i < 7; i++) box(details, steel, 0.03, 0.026, 0.416, x + side * 0.059, -0.26 + i * 0.07, 0.84, 0.012);
      box(shell, rubber, 0.064, 1.74, 0.028, x, -0.433, 0.499, 0.01);
      box(shell, rubber, 0.065, 1.74, 0.023, x, -0.433, -0.685, 0.01);
      box(shell, rubber, 0.7, 0.021, 0.837, sx, floor + 0.019, -0.474, 0.01);
      for (let i = 0; i < 17; i++) box(details, trim, 0.018, 0.012, 0.776, sx - 0.304 + i * 0.038, floor + 0.033, -0.474, 0.005);
      const belt = x - side * 0.124;
      box(shell, rubber, 0.052, 1.465, 0.012, belt, -0.456, 0.482);
      box(shell, steel, 0.081, 0.049, 0.026, belt, 0.27, 0.489, 0.011);
      box(shell, steel, 0.065, 0.088, 0.018, belt, -0.45, 0.465, 0.008);
      box(shell, trim, 0.096, 0.123, 0.115, belt, -1.164, 0.525, 0.019);
      box(shell, lining, 0.795, 0.113, 0.039, sx, 0.377, -0.906, 0.023).rotation.x = -0.18;
      for (const y of [-0.17, 0.16]) {
        const mountZ = -1.016 + Math.tan(0.16) * y;
        box(shell, rubber, 0.027, 0.079, 0.072, x + side * 0.045, y, mountZ, 0.011).rotation.x = 0.16;
        tube(shell, steel, [[x + side * 0.05, y, mountZ], [x + side * 0.11, y, -0.915],
          [x + side * 0.3, y, -0.847], [x + side * 0.332, y, -0.804]], 0.015);
      }
      const housing = new T.Group();
      housing.position.set(x + side * 0.332, -0.018, -0.791);
      housing.rotation.y = -side * (side > 0 ? 0.42 : 0.6);
      box(housing, rubber, 0.251, 0.467, 0.097, 0, 0, 0, 0.045);
      box(housing, trim, 0.234, 0.441, 0.013, 0, 0, 0.044, 0.006);
      for (const y of [-0.178, 0.159]) {
        rod(housing, iron, [0, y - 0.022, -0.043], [0, y + 0.022, -0.043], 0.026, 10);
      }
      batch(housing);
      const mirror = box(housing, steel, 0.219, 0.421, 0.012, 0, 0, 0.05, 0.006);
      this.mirrors.push(mirror);
      shell.add(housing);

      const signal = this.indicators[side > 0 ? 1 : 0];
      box(shell, signal, 0.172, 0.066, 0.012, center + side * 1.052, -0.671, -1.259, 0.005);
      box(shell, signal, 0.132, 0.128, 0.016, center + side * 0.94, -1.525, 9.117, 0.008);
      box(shell, signal, 0.019, 0.06, 0.123, x + side * 0.049, -0.715, -0.853, 0.009);
    }

    for (const x of [-0.08, 0.135]) {
      const pedal = new T.Group();
      pedal.position.set(x, -0.824, -0.841);
      rod(pedal, iron, [0, 0, 0], [0, -0.24, 0.146], 0.014);
      box(pedal, rubber, x < 0 ? 0.128 : 0.079, 0.133, 0.026, 0, -0.246, 0.156, 0.012);
      for (let i = -2; i < 3; i++) box(pedal, trim, 0.071, 0.008, 0.009, 0, -0.246 + i * 0.022, 0.17);
      batch(pedal);
      shell.add(pedal);
      this.pedals.push(pedal);
    }
    box(shell, trim, 0.36, 0.35, 0.92, center, -1.064, -0.163, 0.065);
    this.lever.position.set(center, -0.895, -0.358);
    rod(this.lever, steel, [0, 0, 0], [0, 0.39, 0], 0.014);
    for (let i = 0; i < 5; i++) rod(this.lever, rubber, [0, i * 0.017, 0], [0, i * 0.017 + 0.015, 0], 0.083 - i * 0.012);
    box(this.lever, leather, 0.071, 0.093, 0.092, 0, 0.39, 0, 0.035);
    batch(this.lever);
    shell.add(this.lever);
    batch(details);
    batch(shell);
    shell.add(details);
  }

  public setCloseView(close: boolean): void {
    this.details.visible = close;
  }
}
