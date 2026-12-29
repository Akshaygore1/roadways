import * as T from 'three';
import { batch, box, rod, rubber, steel, tube } from './Coachwork';

const brass = new T.MeshStandardMaterial({ color: 0xd6a667, metalness: 0.68, roughness: 0.34 });
const thread = new T.MeshStandardMaterial({ color: 0xc48853, roughness: 0.9 });

export function windscreenTrim(parent: T.Group, center: number, paint: T.Material): void {
  // Woven diamond border along the headliner, above the driver's sight line.
  const cloth = new T.MeshStandardMaterial({ color: 0x752f24, roughness: 0.96 });
  box(parent, cloth, 2.35, 0.071, 0.018, center, 0.378, -0.876, 0.005);
  for (const y of [0.348, 0.408]) box(parent, thread, 2.35, 0.004, 0.003, center, y, -0.866);
  for (let i = -17; i <= 17; i++) {
    const x = center + i * 0.066;
    box(parent, thread, 0.033, 0.033, 0.002, x, 0.378, -0.866).rotation.z = Math.PI / 4;
    box(parent, paint, 0.023, 0.023, 0.002, x, 0.378, -0.864).rotation.z = Math.PI / 4;
    box(parent, thread, 0.009, 0.009, 0.002, x, 0.378, -0.862).rotation.z = Math.PI / 4;
  }

  const x = center - 0.12;
  const saffron = new T.MeshStandardMaterial({ color: 0xe56c1f, roughness: 0.88 });
  rod(parent, cloth, [x, 0.36, -0.874], [x, 0.174, -0.874], 0.002, 6);
  for (let i = 0; i < 5; i++) {
    const bead = new T.Mesh(new T.SphereGeometry(0.006, 10, 6), i % 2 ? brass : cloth);
    bead.position.set(x, 0.31 - i * 0.016, -0.874);
    parent.add(bead);
  }
  rod(parent, brass, [x, 0.202, -0.88], [x, 0.202, -0.868], 0.036, 32);
  rod(parent, paint, [x, 0.202, -0.868], [x, 0.202, -0.866], 0.031, 32);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const petal = new T.Mesh(new T.SphereGeometry(0.005, 8, 6), brass);
    petal.scale.y = 2.1;
    petal.rotation.z = -a;
    petal.position.set(x + 0.017 * Math.sin(a), 0.202 + 0.017 * Math.cos(a), -0.866);
    parent.add(petal);
  }
  rod(parent, saffron, [x, 0.202, -0.866], [x, 0.202, -0.86], 0.007);
  rod(parent, brass, [x, 0.171, -0.874], [x, 0.154, -0.874], 0.009);
  for (let i = -3; i <= 3; i++) {
    rod(parent, i % 2 ? saffron : cloth, [x + i * 0.002, 0.154, -0.874],
      [x + i * 0.006, 0.099 + Math.abs(i) * 0.002, -0.874], 0.0035, 6);
  }
}

export function steeringWheel(wheel: T.Group, leather: T.Material, paint: T.Material): void {
  wheel.add(new T.Mesh(new T.TorusGeometry(0.236, 0.02, 16, 112), leather));
  // Saddle stitching along the inner seam and a wrapped centre marker.
  for (let i = 0; i < 112; i++) {
    const a = i * Math.PI / 56;
    box(wheel, thread, 0.007, 0.0016, 0.0015, 0.222 * Math.sin(a), 0.222 * Math.cos(a), 0.0143).rotation.z = -a;
  }
  const band = new T.Mesh(new T.TorusGeometry(0.236, 0.0205, 16, 6, 0.078), thread);
  band.rotation.z = Math.PI / 2 - 0.039;
  wheel.add(band);
  for (const a of [-0.13, Math.PI + 0.13, -Math.PI / 2]) {
    const spoke = new T.Group();
    const rotation = new T.Matrix4().makeRotationZ(a);
    box(spoke, rubber, 0.228, 0.055, 0.035, 0.114, 0, 0, 0.016);
    box(spoke, steel, 0.126, 0.029, 0.008, 0.134, 0, 0.017, 0.004);
    box(spoke, paint, 0.115, 0.02, 0.006, 0.133, 0, 0.02, 0.003);
    for (const part of [...spoke.children]) {
      part.applyMatrix4(rotation);
      wheel.add(part);
    }
  }
  box(wheel, rubber, 0.185, 0.108, 0.058, 0, 0, 0.008, 0.028);
  box(wheel, leather, 0.171, 0.098, 0.04, 0, 0, 0.026, 0.019);
  rod(wheel, brass, [0, 0, 0.045], [0, 0, 0.05], 0.035, 40);
  rod(wheel, paint, [0, 0, 0.05], [0, 0, 0.052], 0.031, 40);
  // National monogram inlaid in the horn button.
  for (const x of [-0.013, 0.013]) box(wheel, brass, 0.006, 0.034, 0.003, x, 0, 0.053);
  box(wheel, brass, 0.006, 0.04, 0.003, 0, 0, 0.053).rotation.z = 0.68;
  batch(wheel);
}

export function fascia(parent: T.Group, center: number, leather: T.Material, paint: T.Material,
  radio: T.CanvasTexture): void {
  const trim = new T.MeshStandardMaterial({ color: 0x454746, roughness: 0.74 });
  const black = new T.MeshStandardMaterial({ color: 0x0c1011 });
  box(parent, trim, 2.42, 0.45, 0.32, center, -0.615, -0.89, 0.055);
  box(parent, rubber, 2.42, 0.072, 0.175, center, -0.39, -0.973, 0.028);
  for (const side of [-1, 1]) {
    const width = 1.21 + side * center - 0.29;
    const x = side * (0.29 + width / 2);
    box(parent, rubber, width, 0.072, 0.22, x, -0.39, -0.806, 0.022);
    box(parent, paint, width, 0.261, 0.05, x, -0.55, -0.72, 0.018);
    box(parent, brass, width, 0.007, 0.009, x, -0.43, -0.693);
  }
  box(parent, black, 0.622, 0.199, 0.032, -1.213, -0.566, -0.688, 0.015);
  box(parent, leather, 0.601, 0.181, 0.039, -1.213, -0.566, -0.681, 0.018);
  box(parent, steel, 0.128, 0.023, 0.021, -1.213, -0.51, -0.659, 0.009);
  tube(parent, steel, [[-1.38, -0.4, -0.71], [-1.35, -0.36, -0.64], [-1.3, -0.36, -0.63],
    [-0.86, -0.36, -0.63], [-0.81, -0.36, -0.64], [-0.78, -0.4, -0.71]], 0.014);
  rod(parent, leather, [-1.29, -0.36, -0.63], [-0.87, -0.36, -0.63], 0.019, 24);

  for (const x of [-0.807, 0.439]) {
    box(parent, trim, 0.18, 0.11, 0.06, x, -0.497, -0.687, 0.018);
    box(parent, black, 0.162, 0.092, 0.014, x, -0.497, -0.657, 0.006);
    for (let i = -2; i <= 2; i++) {
      box(parent, trim, 0.15, 0.005, 0.018, x, -0.497 + i * 0.017, -0.65).rotation.x = -0.28;
    }
    box(parent, steel, 0.038, 0.01, 0.014, x, -0.497, -0.636, 0.004);
  }

  const stereo = new T.Group();
  stereo.position.set(-0.496, -0.451, -0.695);
  stereo.rotation.set(-0.34, 0.23, 0);
  parent.add(stereo);
  box(stereo, rubber, 0.366, 0.203, 0.163, 0, 0, -0.049, 0.026);
  box(stereo, trim, 0.334, 0.163, 0.017, 0, 0, 0.033, 0.008);
  box(stereo, black, 0.326, 0.155, 0.017, 0, 0, 0.037, 0.008);
  const screen = new T.Mesh(new T.PlaneGeometry(0.205, 0.09),
    new T.MeshBasicMaterial({ map: radio, toneMapped: false }));
  screen.position.set(0, 0.016, 0.046);
  stereo.add(screen);
  for (const x of [-0.131, 0.131]) {
    rod(stereo, steel, [x, 0.012, 0.045], [x, 0.012, 0.064], 0.023, 28);
    rod(stereo, rubber, [x, 0.012, 0.064], [x, 0.012, 0.069], 0.019, 28);
    box(stereo, brass, 0.003, 0.009, 0.002, x, 0.025, 0.069);
  }
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.036;
    box(stereo, trim, 0.031, 0.021, 0.016, x, -0.051, 0.047, 0.004);
    box(stereo, steel, 0.01, 0.002, 0.002, x, -0.05, 0.055);
  }
  batch(stereo);
}
