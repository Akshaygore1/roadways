import * as THREE from 'three';
import { CONFIG } from '../config';
import type { CarController } from '../vehicle/CarController';
import { ROADWAY_LAYER } from './Surface';

/** Monsoon rain around the camera and spray thrown up by the rear wheels. */
export class Weather {
  private readonly rain: THREE.LineSegments;
  private readonly spray: THREE.Points;
  private readonly time = { value: 0 };
  private readonly velocity = { value: new THREE.Vector3() };
  private readonly drift: Float32Array;
  private readonly side = new THREE.Vector3();
  private next = 0;
  private pending = 0;

  constructor(scene: THREE.Scene, light: boolean) {
    const drops = light ? CONFIG.weather.touchRainDrops : CONFIG.weather.rainDrops;
    const seeds = new Float32Array(drops * 6);
    const ends = new Float32Array(drops * 2);
    for (let i = 0; i < drops; i++) {
      for (let k = 0; k < 3; k++) seeds[i * 6 + k] = seeds[i * 6 + 3 + k] = Math.random();
      ends[i * 2 + 1] = 1;
    }
    const rainGeometry = new THREE.BufferGeometry();
    rainGeometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    rainGeometry.setAttribute('end', new THREE.BufferAttribute(ends, 1));
    this.rain = new THREE.LineSegments(rainGeometry, new THREE.ShaderMaterial({
      uniforms: { time: this.time, velocity: this.velocity },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute float end;
        uniform float time;
        uniform vec3 velocity;
        varying float alpha;
        void main() {
          vec3 box = vec3(44.0, 22.0, 44.0);
          vec3 fall = vec3(1.6, -13.0 - position.x * 4.0, 0.8);
          vec3 p = mod(position * box + fall * time - cameraPosition, box) - box * 0.5;
          float range = length(p);
          alpha = smoothstep(2.5, 6.0, range) * (1.0 - smoothstep(13.0, 22.0, range)) * (0.3 + 0.7 * end);
          // Relative motion slants the streaks toward the windscreen at speed.
          p += (fall - velocity) * 0.028 * end;
          gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + p, 1.0);
        }`,
      fragmentShader: `
        varying float alpha;
        void main() { gl_FragColor = vec4(0.62, 0.68, 0.72, alpha * 0.34); }`
    }));

    const count = CONFIG.weather.sprayParticles;
    this.drift = new Float32Array(count * 3);
    const sprayGeometry = new THREE.BufferGeometry();
    sprayGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    sprayGeometry.setAttribute('age', new THREE.BufferAttribute(new Float32Array(count).fill(1), 1));
    const viewport = { value: 1 };
    const size = new THREE.Vector2();
    this.spray = new THREE.Points(sprayGeometry, new THREE.ShaderMaterial({
      uniforms: { viewport },
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute float age;
        uniform float viewport;
        varying float alpha;
        void main() {
          vec4 view = viewMatrix * vec4(position, 1.0);
          alpha = smoothstep(0.0, 0.12, age) * (1.0 - age) * smoothstep(1.0, 4.0, -view.z);
          gl_PointSize = min(viewport * 0.3, (0.5 + age * 2.1) * viewport * 0.5 * projectionMatrix[1][1] / max(-view.z, 0.1));
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        varying float alpha;
        void main() {
          float soft = 1.0 - smoothstep(0.0, 0.5, length(gl_PointCoord - 0.5));
          gl_FragColor = vec4(0.58, 0.62, 0.64, alpha * soft * soft * 0.075);
        }`
    }));
    this.spray.onBeforeRender = renderer => { viewport.value = renderer.getDrawingBufferSize(size).y; };

    for (const object of [this.rain, this.spray]) {
      object.frustumCulled = false;
      object.visible = false;
      object.layers.set(ROADWAY_LAYER);
      scene.add(object);
    }
  }

  public setRaining(raining: boolean): void {
    this.rain.visible = this.spray.visible = raining;
  }

  public update(car: CarController, delta: number): void {
    if (!this.rain.visible) return;
    this.time.value = (this.time.value + delta) % 3600;
    const speed = car.speedKmh / 3.6;
    this.velocity.value.copy(car.forward).multiplyScalar(speed);

    const position = this.spray.geometry.getAttribute('position') as THREE.BufferAttribute;
    const age = this.spray.geometry.getAttribute('age') as THREE.BufferAttribute;
    for (let i = 0; i < age.count; i++) {
      if (age.getX(i) >= 1) continue;
      age.setX(i, Math.min(1, age.getX(i) + delta / 0.85));
      position.setXYZ(i,
        position.getX(i) + this.drift[i * 3] * delta,
        position.getY(i) + this.drift[i * 3 + 1] * delta,
        position.getZ(i) + this.drift[i * 3 + 2] * delta);
      this.drift[i * 3 + 1] -= 2.2 * delta;
    }

    // Fill the pool in proportion to speed and stop when the truck does.
    const pace = THREE.MathUtils.smoothstep(Math.abs(speed), 4, 26);
    this.pending = Math.min(this.pending + pace * age.count * delta, age.count);
    this.side.set(car.forward.z, 0, -car.forward.x);
    const rear = car.model.axleZ[car.model.axleZ.length - 1];
    for (; this.pending >= 1; this.pending--) {
      const i = this.next = (this.next + 1) % age.count;
      const lateral = (i % 2 ? 1 : -1) * (0.6 + Math.random() * 0.8);
      const back = rear - 0.6 - Math.random() * Math.abs(speed) * delta;
      position.setXYZ(i,
        car.position.x + car.forward.x * back + this.side.x * lateral,
        car.position.y + 0.2 + Math.random() * 0.25,
        car.position.z + car.forward.z * back + this.side.z * lateral);
      const carry = speed * (0.3 + Math.random() * 0.25);
      const spread = Math.sign(lateral) * Math.random() * 2.4;
      this.drift[i * 3] = car.forward.x * carry + this.side.x * spread;
      this.drift[i * 3 + 1] = 0.9 + Math.random() * 1.6;
      this.drift[i * 3 + 2] = car.forward.z * carry + this.side.z * spread;
      age.setX(i, 0);
    }
    position.needsUpdate = age.needsUpdate = true;
  }
}
