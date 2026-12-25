import * as THREE from 'three';

// The reference capture sits at the centre of the studio. A mirror on the
// front wing sees a different point on each diffuser than one on the rear
// wing. Intersect the reflected ray with the room before looking up the
// filtered radiance. Keep the irradiance integral broad, with no parallax.
const room = /* glsl */ `
  vec3 studioRay(vec3 ray, float rough) {
    vec3 p = cameraPosition - vViewPosition * mat3(viewMatrix);
    vec3 walls = mix(vec3(-4.,-1.25,-4.1), vec3(4.,4.2,4.1), step(vec3(0.),ray));
    vec3 t = abs(walls-p)/max(abs(ray),vec3(.0001));
    vec3 hit = p + min(t.x,min(t.y,t.z))*ray;
    return mix(normalize(hit),ray,smoothstep(.24,.72,rough));
  }
`;

export const STUDIO_ENVIRONMENT = room + THREE.ShaderChunk.envmap_physical_pars_fragment
  .replace('envMapRotation * reflectVec', 'envMapRotation * studioRay(reflectVec,roughness)');

// Independent slopes for the transparent coat and a third channel for the
// metallic pigment beneath. Mips converge to zero displacement at distance.
let lacquer: THREE.DataTexture | undefined;
export function lacquerGrain() {
  if (lacquer) return lacquer;
  const pixels = new Uint8Array(128 * 128 * 4);
  let seed = 32761;
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    pixels[i] = seed >>> 24;
  }
  lacquer = new THREE.DataTexture(pixels,128,128);
  lacquer.name = 'Clearcoat slopes and flake';
  lacquer.wrapS = lacquer.wrapT = THREE.RepeatWrapping;
  lacquer.magFilter = THREE.LinearFilter;
  lacquer.minFilter = THREE.LinearMipmapLinearFilter;
  lacquer.generateMipmaps = true;
  lacquer.needsUpdate = true;
  return lacquer;
}

// Follow the same stamped crown as the car in motion. Distort the
// transparent surface more than the paint underneath. Surface irregularity
// stays in object space and filters away in the full-car view.
export const STUDIO_PAINT = /* glsl */ `
  #ifdef USE_CLEARCOAT
    vec3 panelSlope = mat3(viewMatrix) * soraPanelAxis.xyz;
    vec3 axis = normalize(mat3(viewMatrix) * soraCarUp);
    vec3 p = studioPoint;
    vec2 u = vec2(p.x+.73*p.z, p.y-.58*p.z);
    vec2 v = vec2(.89*p.z-.41*p.y, p.x+.56*p.y);
    vec3 panel = texture2D(studioGrain,u*.22).rgb - .5;
    vec3 peel = texture2D(studioGrain,v*4.73).rgb - .5;
    vec3 flake = texture2D(studioGrain,u*18.64).rgb - .5;
    vec3 d = .004*panel + .0048*(peel + flake*.74)*(1. - .67*studioWet);
    vec3 across = cross(axis,normal);
    vec3 ripple = axis*d.x + across*d.y + cross(axis,across)*d.z;
    ripple -= dot(ripple,normal)*normal;
    clearcoatNormal = normalize(clearcoatNormal + .46*panelSlope + ripple);
    normal = normalize(normal + .16*panelSlope + .32*ripple);
    roughnessFactor += metalnessFactor*.15*flake.z;
    diffuseColor.rgb *= 1. + metalnessFactor*.38*flake.x;
  #endif
`;

// Screen-printed vinyl follows the crown of the panel. It still returns a
// broader, softer reflection than the clear coat. Use the geometric normal
// in the car frame so that the highlight passes across the print on a drag.
export const STUDIO_VINYL = /* glsl */ `
  vec3 foil = studioPoint;
  float flank = smoothstep(.61,.77,abs(foil.x)) * (1. - smoothstep(.8,1.,foil.y));
  vec3 bend = mix(vec3(.13*foil.x,0.,.11*(foil.z-1.34)),
                  vec3(0.,.22*(foil.y-.68),.043*foil.z),flank);
  bend *= 1.-smoothstep(1.67,1.89,abs(foil.z));
  normal = normalize(normal + .46 * mat3(viewMatrix) * mat3(studioFrame) * bend);
  roughnessFactor = mix(.275,.165,studioWet);
`;
