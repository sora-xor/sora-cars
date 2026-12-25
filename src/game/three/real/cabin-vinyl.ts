import * as THREE from 'three';

let grain: THREE.DataTexture | undefined;

/** A 72 mm square of embossed vinyl. Form slightly domed islands with
 * depressed borders in a periodic height field. Store its two slopes and
 * cavity shading together so they soften at the same rate in the distance. */
export function cabinGrain() {
  if (grain) return grain;
  const size = 256, pitch = 8, cells = size / pitch;
  const centres = new Float32Array(2*cells*cells);
  const height = new Float32Array(size*size);
  let state = 463;
  function random() {
    state = (Math.imul(state,1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  for (let i = 0; i < centres.length; ++i) centres[i] = .08 + .84*random();
  const wrap = (i: number) => i & (size-1);
  for (let y = 0; y < size; ++y) for (let x = 0; x < size; ++x) {
    const u = x/pitch + .08*Math.sin(2*Math.PI*y*20/size);
    const v = y/pitch + .072*Math.sin(2*Math.PI*x*26/size);
    let near = 5, next = 5;
    for (let j = Math.floor(v)-1; j <= Math.floor(v)+1; ++j) {
      for (let i = Math.floor(u)-1; i <= Math.floor(u)+1; ++i) {
        const k = 2*((j & (cells-1))*cells + (i & (cells-1)));
        const r = (u-i-centres[k]!)**2 + (v-j-centres[k+1]!)**2;
        if (r < near) { next = near; near = r; }
        else if (r < next) next = r;
      }
    }
    const gap = Math.sqrt(next) - Math.sqrt(near);
    height[y*size+x] = .71*THREE.MathUtils.smoothstep(gap,0,.27) - .32*near + .26*(random()-.5);
  }
  const bytes = new Uint8ClampedArray(size*size*4);
  for (let y = 0; y < size; ++y) for (let x = 0; x < size; ++x) {
    const i = y*size+x;
    bytes[4*i] = 128 + 113*(height[y*size+wrap(x+1)]! - height[y*size+wrap(x-1)]!);
    bytes[4*i+1] = 128 + 113*(height[wrap(y+1)*size+x]! - height[wrap(y-1)*size+x]!);
    bytes[4*i+2] = 128 + 175*(height[i]! - .34);
    bytes[4*i+3] = 255;
  }
  grain = new THREE.DataTexture(new Uint8Array(bytes.buffer),size,size);
  grain.name = 'Moulded vinyl grain';
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = THREE.LinearFilter;
  grain.minFilter = THREE.LinearMipmapLinearFilter;
  grain.generateMipmaps = true;
  grain.needsUpdate = true;
  return grain;
}

// Both projections move with the moulding, even on the rotating coupe
// steering wheel. Express the slope as a surface gradient in view space.
// This keeps the relief on curved returns without extra UVs or tangents.
export const VINYL_GLSL = /* glsl */ `
  uniform sampler2D cabinVinyl;
  float cabinRelief(vec3 p, vec3 eye, inout vec3 n) {
    vec2 uv = vec2(p.x+.56*p.z,p.y-.73*p.z);
    vec2 st = vec2(.93*p.z-.3*p.y,.8*p.x+.63*p.y);
    vec3 a = texture2D(cabinVinyl,uv/.072).rgb - .5;
    vec3 b = texture2D(cabinVinyl,st/.053).rgb - .5;
    vec3 slope = .66*vec3(a.x,a.y,.56*a.x-.73*a.y)
               + .34*vec3(.8*b.y,.63*b.y-.3*b.x,.93*b.x);
    vec3 dx = dFdx(-eye), dy = dFdy(-eye);
    vec3 s = cross(dy,n), t = cross(n,dx);
    float det = dot(dx,s);
    vec3 dn = s*dot(slope,dFdx(p)) + t*dot(slope,dFdy(p));
    n = normalize(n - .49*dn*sign(det)/max(1.e-10,abs(det)));
    return .66*a.b + .34*b.b;
  }
`;
