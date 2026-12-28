import * as THREE from 'three';
import { CONFIG } from '../config';

/** Mirrors the scene in the plane of the road under the truck for standing water. */
export class RoadReflection {
  public readonly uniforms = {
    mirrorMap: { value: null as THREE.Texture | null },
    mirrorMatrix: { value: new THREE.Matrix4() },
    mirrorStrength: { value: 0 }
  };
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly plane = new THREE.Plane();
  private readonly target = new THREE.Vector3();
  private readonly clip = new THREE.Vector4();
  private readonly corner = new THREE.Vector4();
  private image: THREE.WebGLRenderTarget | null = null;

  public render(
    renderer: THREE.WebGLRenderer, scene: THREE.Scene, view: THREE.PerspectiveCamera,
    point: THREE.Vector3, normal: THREE.Vector3
  ): void {
    const { width, height } = CONFIG.rendering.reflection;
    this.image ??= new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter
    });
    view.updateMatrixWorld();
    const { camera, plane, target } = this;
    plane.setFromNormalAndCoplanarPoint(normal, point);
    const reflect = (v: THREE.Vector3) => v.addScaledVector(plane.normal, -2 * plane.distanceToPoint(v));
    camera.position.setFromMatrixPosition(view.matrixWorld);
    view.getWorldDirection(target).add(camera.position);
    camera.up.set(0, 1, 0).transformDirection(view.matrixWorld).reflect(plane.normal);
    reflect(camera.position);
    camera.lookAt(reflect(target));
    camera.updateMatrixWorld();
    camera.projectionMatrix.copy(view.projectionMatrix);

    this.uniforms.mirrorMatrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);

    // Put the near plane on the road so the ground beneath it cannot cover the reflection.
    plane.applyMatrix4(camera.matrixWorldInverse);
    const clip = this.clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = camera.projectionMatrix.elements;
    this.corner.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(this.corner));
    p[2] = clip.x;
    p[6] = clip.y;
    p[10] = clip.z + 1;
    p[14] = clip.w;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.image);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = shadows;
    this.uniforms.mirrorMap.value = this.image.texture;
    this.uniforms.mirrorStrength.value = 1;
  }
}
