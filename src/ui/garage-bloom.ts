import * as THREE from 'three';

// The source is the resolved HDR scene, before exposure. Average four
// bilinear samples per quarter-resolution pixel. A bright saturated lens
// scatters red light even though its photopic luminance is relatively low.
const BRIGHT = /* glsl */ `
  precision highp float;
  uniform highp sampler2D source;
  in vec2 uv;
  out vec4 fragColor;
  void main() {
    vec2 d = 1. / vec2(textureSize(source,0));
    vec3 c = .25 * (texture(source,uv-d).rgb + texture(source,uv+d).rgb
                  + texture(source,uv-vec2(d.x,-d.y)).rgb + texture(source,uv+vec2(d.x,-d.y)).rgb);
    float peak = max(c.r,max(c.g,c.b));
    float excess = max(0.,peak-.61);
    fragColor = vec4(c * (excess / (.27+peak)) / (1. + .042*excess),1.);
  }`;

// Use the pyramid for the long tail of the point spread function. Gather
// between levels and across cell boundaries to hide the box filter grid.
// The three lobes cover a constant angle as the device scale changes.
const SCATTER = /* glsl */ `
  precision highp float;
  uniform highp sampler2D source;
  in vec2 uv;
  out vec4 fragColor;
  vec3 spread(vec2 texel, float radius) {
    float level = max(0.,log2(radius));
    vec2 d = texel * radius * .78;
    vec2 a = vec2(.89,.45)*d, b = vec2(-.45,.89)*d;
    return .28 * textureLod(source,uv,level).rgb
      + .18 * (textureLod(source,uv-a,level).rgb + textureLod(source,uv+a,level).rgb
             + textureLod(source,uv-b,level).rgb + textureLod(source,uv+b,level).rgb);
  }
  void main() {
    vec2 size = vec2(textureSize(source,0)), stepUV = 1./size;
    vec3 lobe = .31*spread(stepUV,size.y*.008) + .39*spread(stepUV,size.y*.032)
              + .30*spread(stepUV,size.y*.101);
    fragColor = vec4(lobe,1.);
  }`;

/** Two small draws, independent of the lamp count. No depth, history or
 * extra scene draw. The buffers are allocated only on the first night. */
export function studioBloom(geometry: THREE.BufferGeometry) {
  const bright = new THREE.WebGLRenderTarget(1,1, { type: THREE.HalfFloatType, depthBuffer: false,
    minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
  const halo = new THREE.WebGLRenderTarget(1,1, { type: THREE.HalfFloatType, depthBuffer: false });
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  const filter = (fragmentShader: string) => new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { source: { value: null } },
    vertexShader: `precision highp float;
      in vec3 position;
      out vec2 uv;
      void main() { gl_Position = vec4(position.xy,0.,1.); uv = .5 * position.xy + .5; }`,
    fragmentShader,
  });
  const extract = filter(BRIGHT), blur = filter(SCATTER);
  const triangle = new THREE.Mesh(geometry,extract);
  triangle.frustumCulled = false;
  scene.add(triangle);
  return (renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget) => {
    const w = Math.ceil(target.width / 4), h = Math.ceil(target.height / 4);
    bright.setSize(w,h);
    halo.setSize(w,h);
    extract.uniforms.source!.value = target.texture;
    triangle.material = extract;
    renderer.setRenderTarget(bright);
    renderer.render(scene,camera);
    blur.uniforms.source!.value = bright.texture;
    triangle.material = blur;
    renderer.setRenderTarget(halo);
    renderer.render(scene,camera);
    return halo.texture;
  };
}
