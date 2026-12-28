import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { CONFIG } from '../config';
import { ROADWAY_LAYER } from '../world/Surface';
import type { CarController } from './CarController';

/** Tailboard camera with distance guides, shown while backing up. */
export class ReverseCamera {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly target: THREE.WebGLRenderTarget;
  private readonly quad: FullScreenQuad;
  private readonly forward = new THREE.Vector3();
  private readonly size = new THREE.Vector2();
  private hold = 0;

  constructor(private readonly frame: HTMLElement) {
    const { width, height } = CONFIG.reverseCamera;
    this.camera = new THREE.PerspectiveCamera(78, width / height, 0.1, 160);
    this.camera.layers.enable(ROADWAY_LAYER);
    this.target = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType });
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { view: { value: this.target.texture }, bend: { value: 0 } },
      depthTest: false,
      depthWrite: false,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D view;
        uniform float bend;
        void main() {
          vec3 color = texture2D(view, vec2(1.0 - vUv.x, vUv.y)).rgb;
          color = pow(color / (color + 0.6), vec3(1.0 / 2.2));
          // Two rails that lean with the steering, ruled every couple of metres.
          float up = vUv.y / 0.62;
          if (up < 1.0) {
            float middle = 0.5 + bend * up * up * 0.35;
            float half_ = mix(0.36, 0.11, pow(up, 0.75));
            float side = abs(abs(vUv.x - middle) - half_);
            vec3 guide = up < 0.3 ? vec3(1.0, 0.2, 0.12) : up < 0.62 ? vec3(1.0, 0.75, 0.1) : vec3(0.2, 0.95, 0.35);
            float rail = 1.0 - smoothstep(0.003, 0.008, side);
            float inside = step(abs(vUv.x - middle), half_);
            float rung = inside * (1.0 - smoothstep(0.004, 0.012, min(abs(up - 0.3), min(abs(up - 0.62), abs(up - 0.97)))));
            color = mix(color, guide, 0.85 * max(rail, rung));
          }
          gl_FragColor = vec4(color, 1.0);
        }`
    }));
  }

  /** Call after the main picture has been drawn. */
  public render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, car: CarController, delta: number): void {
    this.hold = car.driveline.gear < 0 ? CONFIG.reverseCamera.holdSeconds : Math.max(0, this.hold - delta);
    const active = this.hold > 0;
    this.frame.hidden = !active;
    if (!active) return;

    const { trailer } = car;
    const yaw = trailer ? trailer.yaw : car.yaw;
    const origin = trailer ? trailer.group.position : car.position;
    const behind = trailer ? CONFIG.trailer.bodyLength - CONFIG.trailer.length + 1.6 : car.model.length / 2 + 0.05;
    this.forward.set(Math.sin(yaw), 0, Math.cos(yaw));
    this.camera.position.copy(origin).addScaledVector(this.forward, -behind);
    this.camera.position.y += 2.3;
    this.camera.lookAt(origin.x - this.forward.x * (behind + 4.4), origin.y, origin.z - this.forward.z * (behind + 4.4));
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, this.camera);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = shadows;

    // Fill the frame drawn in the page.
    const { left, bottom, width, height } = this.frame.getBoundingClientRect();
    renderer.getSize(this.size);
    const scale = this.size.x / window.innerWidth;
    renderer.setViewport(left * scale, (window.innerHeight - bottom) * scale, width * scale, height * scale);
    (this.quad.material as THREE.ShaderMaterial).uniforms.bend.value = car.steeringFraction;
    const { autoClear } = renderer;
    renderer.autoClear = false;
    this.quad.render(renderer);
    renderer.autoClear = autoClear;
    renderer.setViewport(0, 0, this.size.x, this.size.y);
  }
}
