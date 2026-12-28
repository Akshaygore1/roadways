import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { CONFIG } from '../config';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Contact shading from scene depth, then lamp glow and tone mapping. */
export class PostProcessing {
  private readonly scene = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType)
  });
  private readonly occlusion = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly color = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly size = new THREE.Vector2();
  private readonly bloom = new UnrealBloomPass(
    new THREE.Vector2(1, 1), CONFIG.rendering.bloomStrength, 0.45, CONFIG.rendering.bloomThreshold
  );
  private readonly output = new OutputPass();

  private readonly occlusionMaterial = new THREE.ShaderMaterial({
    uniforms: {
      depthMap: { value: this.scene.depthTexture },
      projection: { value: new THREE.Matrix4() },
      unprojection: { value: new THREE.Matrix4() },
      texel: { value: new THREE.Vector2() },
      radius: { value: CONFIG.rendering.occlusionRadius },
      strength: { value: CONFIG.rendering.occlusionStrength }
    },
    depthTest: false,
    depthWrite: false,
    vertexShader,
    fragmentShader: `
      uniform sampler2D depthMap;
      uniform mat4 projection, unprojection;
      uniform vec2 texel;
      uniform float radius, strength;
      vec3 viewAt(vec2 uv) {
        // Half-resolution pixels straddle depth texels. Snap so position and depth agree.
        uv = (floor(uv / texel) + 0.5) * texel;
        vec4 p = unprojection * vec4(vec3(uv, texture2D(depthMap, uv).r) * 2.0 - 1.0, 1.0);
        return p.xyz / p.w;
      }
      void main() {
        vec2 center = (floor(gl_FragCoord.xy) * 2.0 + 0.5) * texel;
        vec3 p = viewAt(center);
        float fade = 1.0 - smoothstep(45.0, 110.0, -p.z);
        if (fade <= 0.0) { gl_FragColor = vec4(1.0, -p.z, 0.0, 1.0); return; }
        vec3 l = p - viewAt(center - vec2(texel.x, 0.0)), r = viewAt(center + vec2(texel.x, 0.0)) - p;
        vec3 d = p - viewAt(center - vec2(0.0, texel.y)), u = viewAt(center + vec2(0.0, texel.y)) - p;
        vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(d.z) < abs(u.z) ? d : u));
        float reach = min(0.16, radius * projection[1][1] * 0.5 / -p.z);
        float spin = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        float r2 = radius * radius, sum = 0.0;
        for (int i = 0; i < 12; i++) {
          float t = (float(i) + 0.5) / 12.0;
          float a = spin + t * 6.2832 * 5.0;
          vec3 v = viewAt(center + vec2(cos(a) * texel.x / texel.y, sin(a)) * reach * t) - p;
          float vv = dot(v, v);
          float f = max(1.0 - vv / r2, 0.0);
          sum += f * f * max(dot(v, n) - 0.02 + p.z * 0.0012, 0.0) / (sqrt(vv) + 0.05);
        }
        gl_FragColor = vec4(1.0 - fade * min(0.8, sum * strength / 12.0), -p.z, 0.0, 1.0);
      }`
  });

  private readonly combineMaterial = new THREE.ShaderMaterial({
    uniforms: {
      colorMap: { value: this.scene.texture },
      occlusionMap: { value: this.occlusion.texture },
      texel: { value: new THREE.Vector2() }
    },
    depthTest: false,
    depthWrite: false,
    vertexShader,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D colorMap, occlusionMap;
      uniform vec2 texel;
      void main() {
        float z = texture2D(occlusionMap, vUv).g, sum = 0.0, weight = 0.0;
        for (int x = 0; x < 4; x++) for (int y = 0; y < 4; y++) {
          vec2 s = texture2D(occlusionMap, vUv + (vec2(x, y) - 1.5) * texel).rg;
          float w = 1.0 / (0.02 + abs(s.g - z) / max(z, 0.1));
          sum += s.r * w;
          weight += w;
        }
        // Clamp stray specular pixels so they cannot flash through the glow.
        gl_FragColor = vec4(min(texture2D(colorMap, vUv).rgb, vec3(24.0)) * sum / weight, 1.0);
      }`
  });

  private readonly occlusionQuad = new FullScreenQuad(this.occlusionMaterial);
  private readonly combineQuad = new FullScreenQuad(this.combineMaterial);

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    this.output.renderToScreen = true;
    this.resize();
  }

  public resize(): void {
    const { x, y } = this.renderer.getDrawingBufferSize(this.size);
    const halfX = Math.ceil(x / 2), halfY = Math.ceil(y / 2);
    this.scene.setSize(x, y);
    this.color.setSize(x, y);
    this.occlusion.setSize(halfX, halfY);
    this.bloom.setSize(halfX, halfY);
    this.occlusionMaterial.uniforms.texel.value.set(1 / x, 1 / y);
    this.combineMaterial.uniforms.texel.value.set(1 / halfX, 1 / halfY);
  }

  public render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, delta: number): void {
    const { renderer } = this;
    renderer.setRenderTarget(this.scene);
    renderer.render(scene, camera);

    this.occlusionMaterial.uniforms.projection.value.copy(camera.projectionMatrix);
    this.occlusionMaterial.uniforms.unprojection.value.copy(camera.projectionMatrixInverse);
    renderer.setRenderTarget(this.occlusion);
    this.occlusionQuad.render(renderer);
    renderer.setRenderTarget(this.color);
    this.combineQuad.render(renderer);
    this.bloom.render(renderer, this.color, this.color, delta, false);
    this.output.render(renderer, this.color, this.color, delta, false);
    renderer.setRenderTarget(null);
  }
}
