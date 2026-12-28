import * as T from 'three';
import { ROADWAY_LAYER } from '../world/Surface';

/** Render the road behind the truck from the mirror positions, one visible mirror per update. */
export class Mirrors {
  private readonly camera = new T.PerspectiveCamera(48, 0.52, 0.12, 420);
  private readonly targets: T.WebGLRenderTarget[] = [];
  private readonly screens: T.MeshBasicMaterial[] = [];
  private readonly point = new T.Vector3();
  private readonly direction = new T.Vector3();
  private readonly aim = [0.05, 0.05];
  private last = 0;
  private next = 0;

  private readonly backing: T.Material | T.Material[];

  constructor(private readonly faces: T.Mesh[]) {
    this.backing = faces[0].material;
    this.camera.layers.enable(ROADWAY_LAYER);
  }

  public setActive(active: boolean): void {
    this.faces.forEach((face, i) => {
      face.material = active && this.screens[i] ? this.screens[i] : this.backing;
    });
  }

  public adjust(side: number, delta: number): void {
    this.aim[side] = T.MathUtils.clamp(this.aim[side] + delta, -0.12, 0.25);
  }

  public render(renderer: T.WebGLRenderer, scene: T.Scene, view: T.Camera, truck: T.Group): void {
    const now = performance.now();
    if (now - this.last < 65) return;
    view.updateMatrixWorld();
    truck.updateMatrixWorld();
    for (let n = 0; n < 2; n++) {
      const i = (this.next + n) % 2;
      const face = this.faces[i];
      const ndc = face.getWorldPosition(this.point).project(view);
      if (ndc.z > 1 || Math.abs(ndc.x) > 1.13 || Math.abs(ndc.y) > 1.55) continue;
      if (!this.targets[i]) {
        const target = new T.WebGLRenderTarget(192, 368, { type: T.HalfFloatType });
        target.texture.repeat.x = -1;
        target.texture.offset.x = 1;
        this.targets[i] = target;
        face.material = this.screens[i] = new T.MeshBasicMaterial({ map: target.texture });
      }
      face.getWorldPosition(this.camera.position);
      this.direction.set(i ? -this.aim[i] : this.aim[i], -0.145, -1).applyQuaternion(truck.quaternion);
      this.camera.up.set(0, 1, 0).applyQuaternion(truck.quaternion);
      this.camera.lookAt(this.direction.add(this.camera.position));
      const previous = renderer.getRenderTarget();
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      face.visible = false;
      try {
        renderer.setRenderTarget(this.targets[i]);
        renderer.render(scene, this.camera);
      } finally {
        face.visible = true;
        renderer.shadowMap.autoUpdate = shadows;
        renderer.setRenderTarget(previous);
      }
      this.next = 1 - i;
      this.last = now;
      return;
    }
  }
}
