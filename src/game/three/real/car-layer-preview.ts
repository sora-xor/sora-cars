import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { bindCarLayer, CAR_LAYER_GLSL, carLayerUniforms, type CarLayerOutput } from './car-layer';

/**
 * CARS' stand-alone composite (round 26) for the stub real pass: the car layer drawn over an already tone-mapped
 * frame on the canvas (Neutral at the given exposure, sRGB), nearest cells, with an optional world depth texture
 * (a [0, 1] perspective depth with the camera's near / far) for the per-pixel depth test. The real pipeline composites
 * the layer in scene-linear HDR instead (CAR_LAYER_GLSL in its own shader); this exists so the layer can be judged
 * before that lands.
 */
export function createCarLayerPreview() {
  const uniforms = {
    ...carLayerUniforms(),
    previewExposure: { value: 1.3 },
    previewDepth: { value: null as THREE.Texture | null },
    previewNearFar: { value: new THREE.Vector3(.1, 1000, 0) },
  };
  const material = new THREE.RawShaderMaterial({
    name: 'SORA real car layer preview', uniforms, glslVersion: THREE.GLSL3,
    vertexShader: /* glsl */ `precision highp float;
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0., 1.); }`,
    fragmentShader: /* glsl */ `precision highp float;
precision highp sampler2D;
${CAR_LAYER_GLSL}
uniform float previewExposure;
uniform sampler2D previewDepth;
uniform vec3 previewNearFar; // near, far, 1 when previewDepth is bound
out vec4 outColour;
vec3 neutral(vec3 color) {
  const float startCompression = .8 - .04, desaturation = .15;
  float x = min(color.r, min(color.g, color.b));
  float offset = x < .08 ? x - 6.25 * x * x : .04;
  color -= offset;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < startCompression) return color;
  const float d = 1. - startCompression;
  float newPeak = 1. - d * d / (peak + d - startCompression);
  color *= newPeak / peak;
  float g = 1. - 1. / (desaturation * (peak - newPeak) + 1.);
  return mix(color, newPeak * vec3(1.), g);
}
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(vec3(.0031308), c)); }
void main() {
  float world = 1e9;
  if (previewNearFar.z > .5) {
    float z = texelFetch(previewDepth, ivec2(gl_FragCoord.xy), 0).r;
    float n = previewNearFar.x, f = previewNearFar.y;
    world = z >= 1. ? 1e9 : n * f / (f - z * (f - n));
  }
  vec4 c = carLayerAt(gl_FragCoord.xy, world);
  if (c.a <= 0.) discard;
  outColour = vec4(srgb(clamp(neutral(max(c.rgb, vec3(0.)) * previewExposure), 0., 1.)), 1.);
}`,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  });
  const quad = new FullScreenQuad(material);
  return {
    material,
    /** Draws the layer over the canvas (or `target`), output-sized. */
    draw(renderer: THREE.WebGLRenderer, out: CarLayerOutput, exposure: number, depth: { texture: THREE.Texture; near: number; far: number } | null = null,
      target: THREE.WebGLRenderTarget | null = null) {
      bindCarLayer(uniforms, out);
      uniforms.previewExposure.value = exposure;
      uniforms.previewDepth.value = depth?.texture ?? null;
      uniforms.previewNearFar.value.set(depth?.near ?? .1, depth?.far ?? 1000, depth ? 1 : 0);
      const saved = renderer.getRenderTarget(), autoClear = renderer.autoClear;
      const viewport = renderer.getViewport(new THREE.Vector4());
      try {
        renderer.autoClear = false;
        renderer.setRenderTarget(target);
        renderer.setViewport(0, 0, out.width, out.height);
        quad.render(renderer);
      } finally {
        renderer.setRenderTarget(saved); renderer.setViewport(viewport); renderer.autoClear = autoClear;
      }
    },
    dispose() { material.dispose(); quad.dispose(); },
  };
}
