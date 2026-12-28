import * as THREE from 'three';

/**
 * Replaces the stock fog in every built-in material. Haze thins with height and builds
 * gradually, so valleys fill first and each ridge stays paler than the one in front.
 * Import before any material compiles.
 */
THREE.ShaderChunk.fog_pars_vertex = `
#ifdef USE_FOG
  varying vec3 vFogRay;
#endif`;
THREE.ShaderChunk.fog_vertex = `
#ifdef USE_FOG
  vFogRay = transpose(mat3(viewMatrix)) * mvPosition.xyz;
#endif`;
THREE.ShaderChunk.fog_pars_fragment = `
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogDensity;
  varying vec3 vFogRay;
#endif`;
THREE.ShaderChunk.fog_fragment = `
#ifdef USE_FOG
  float hazeRise = clamp(vFogRay.y / 210.0, -0.9, 6.0);
  float hazeThin = abs(hazeRise) < 0.01 ? 1.0 : (1.0 - exp(-hazeRise)) / hazeRise;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 1.0 - exp(-fogDensity * 0.62 * length(vFogRay) * hazeThin));
#endif`;
