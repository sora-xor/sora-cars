import * as THREE from 'three';

/** GLSL 3 fullscreen-triangle vertex shader: `vUv` 0..1 over the target's viewport. */
export const FULLSCREEN_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Common header of the pipeline's fragment shaders. */
export const FRAGMENT_HEADER = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 vUv;
`;

/** A raw GLSL 3 fullscreen material: no tone mapping, colour space or fog from three; no depth, no blending. */
export function fullscreenMaterial(name: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>,
  defines: Record<string, string | number> = {}): THREE.RawShaderMaterial {
  const material = new THREE.RawShaderMaterial({
    name, glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VERTEX, fragmentShader: FRAGMENT_HEADER + fragmentShader,
    uniforms, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  });
  return material;
}

/** One triangle covering the viewport, drawn with any fullscreen material into any target. */
export class Fullscreen {
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  constructor() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
  }
  draw(renderer: THREE.WebGLRenderer, material: THREE.Material, target: THREE.WebGLRenderTarget | null): void {
    this.mesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(this.mesh, this.camera);
  }
  dispose(): void { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

/** A linear-filtered RGBA16F colour target without depth (allocated once per size by its owner). */
export function colourTarget(name: string, filter: THREE.MagnificationTextureFilter = THREE.LinearFilter, depthBuffer = false): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: filter, magFilter: filter,
    depthBuffer, stencilBuffer: false, generateMipmaps: false, samples: 0,
  });
  target.texture.name = name;
  target.texture.colorSpace = THREE.LinearSRGBColorSpace;
  return target;
}
