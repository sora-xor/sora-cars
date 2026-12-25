import * as THREE from 'three';
import { ManagedTextureLoader } from '../asset-texture-loader';
import { scannedSurface } from '../surfaces';

// Eight physical studies from art/keshou/study.py. The city and its shops
// share the decoded data. The lettering and glass keep their own atlases.
export const RELIEF_URL = 'assets/materials/keshou/relief.png';
const relief = { value: null as THREE.Texture | null };
const available = { value: 0 };
const cedar = { value: null as THREE.Texture | null };
const cedarLoaded = { get value() { return cedar.value?.userData.sourceLoadState === 'detailed' ? 1 : 0; } };
let pending: Promise<void> | undefined;

export function prepareRelief(root: string, wall: THREE.Material) {
  if (!pending) {
    // Reuse the scan already resident for the weatherboard material.
    cedar.value = scannedSurface('japanese_cedar_planks').map;
    const { map, ready } = new ManagedTextureLoader().loadOptional(root + RELIEF_URL, texture => {
      if (texture.image.width !== 1536 || texture.image.height !== 768) return;
      relief.value = texture;
      available.value = 1;
      wall.userData.warmTextures = [...(wall.userData.warmTextures ?? []), texture];
    });
    map.colorSpace = THREE.NoColorSpace;
    map.anisotropy = 4;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.name = 'Keshō / relief, pigment and roughness';
    // Like the scan sets, this texture stays resident between races.
    pending = ready;
  }
  return pending;
}

export function bindRelief(shader: { uniforms: Record<string, THREE.IUniform> }) {
  shader.uniforms.ksRelief = relief;
  shader.uniforms.ksLoaded = available;
  shader.uniforms.ksCedar = cedar;
  shader.uniforms.ksCedarReady = cedarLoaded;
}

export const RELIEF_GLSL = /* glsl */ `
uniform sampler2D ksRelief;
uniform float ksLoaded;
struct KsFinish { vec2 slope; float gain; float rough; float weight; };

// Unwrapped coordinates determine both mip selection and the local axes.
// The 32 texel gutter contains a continuation of this field. Limit the
// filter radius inside it, fading to neutral before a distant repeat aliases.
KsFinish ksField(float cell, vec2 at, vec2 gradientX, vec2 gradientY, float strength) {
  vec2 dx = gradientX*320., dy = gradientY*320.;
  float span = max(length(dx), length(dy));
  float w = ksLoaded * strength * (1. - smoothstep(10., 48., span));
  if (w <= 0.) return KsFinish(vec2(0.), 1., .5, 0.);
  vec2 sizePx = vec2(1536.,768.);
  vec2 origin = vec2(mod(cell,4.),floor(cell*.25))*384. + 32.;
  vec2 texel = (origin + 320.*fract(at))/sizePx;
  vec2 scale = min(1., 15./max(span,.01))/sizePx;
  vec4 t = textureGrad(ksRelief, texel, dx*scale, dy*scale);
  return KsFinish((2.*t.rg-1.)*w, 1. + (2.*t.b-1.)*w, t.a, w);
}
KsFinish ksRead(float cell, vec2 at, float strength) {
  return ksField(cell,at,dFdx(at),dFdy(at),strength);
}

// Project the baked slopes onto the actual surface, including the two
// returns of a lintel. The sign of the Jacobian handles mirrored panels.
vec3 ksNormal(vec3 n, vec3 p, vec2 uv, vec2 slope) {
  vec3 a = dFdx(p), b = dFdy(p);
  vec2 u = dFdx(uv), v = dFdy(uv);
  // Keep derivatives uniform across the quad. Beyond the relief mip
  // range (and on uncoated fittings) the tilt is identically zero.
  if (all(equal(slope, vec2(0.)))) return normalize(n);
  vec3 tx = a*v.y - b*u.y, ty = b*u.x - a*v.x;
  vec2 inverseLength = inversesqrt(max(vec2(dot(tx,tx),dot(ty,ty)),vec2(1.e-18)));
  vec2 lift = slope*inverseLength*sign(u.x*v.y-u.y*v.x);
  vec3 tilt = tx*lift.x + ty*lift.y;
  return normalize(n + tilt - n*dot(n,tilt));
}
`;

/** A cut through a single plank in the 14-board sugi scan. The growth
 * rings and knots are measured albedo. Combine with the relief field's
 * finer checks and cavities, keeping all view-dependent light separate.
 * Input is in metres from the centre of the cut, X across, Y along. */
export const CUT_CEDAR_GLSL = /* glsl */ `
uniform sampler2D ksCedar;
uniform float ksCedarReady;
void ksCut(inout KsFinish finish, vec2 p, vec2 dx, vec2 dy, float width, float seed) {
  float span = max(length(dx),length(dy));
  float level = ksCedarReady * (1. - smoothstep(.046,.18,span));
  if (level <= 0.) return;
  // Keep away from the two sawn edges. The scan starts 4% of a plank
  // before its first joint. Broad pillars get the full board width.
  vec2 scale = vec2(.813 / (14.*max(width,.169)),1./2.87);
  vec2 start = vec2((floor(14.*seed)+.54)/14.,fract(17.83*seed));
  vec3 sugi = textureGrad(ksCedar,start + p*scale,dx*scale,dy*scale).rgb;
  float fibre = dot(sugi,vec3(.3,.55,.15)) / .196;
  float figure = clamp(1.49*(fibre - 1.),-.76,.79)*level;
  finish.gain *= 1. + figure;
  // The darker latewood is dense. Where worn smooth the oil remains
  // glossy between pale strands of the softer, eroded spring growth.
  finish.rough = clamp(finish.rough + .27*figure,.28,.89);
}
`;

export const WALL_RELIEF_GLSL = /* glsl */ `
// The clay courses line up with rcFinish's joints, including the half
// brick shift on alternate courses. Only shift by whole pairs of rows.
float ksKind = rcWood ? 4. : rcSheet ? 3. : rcCloth ? 7. :
    rcPat == 1. ? 1. : rcPat == 2. ? 2. : rcPat == 3. ? 3. :
    rcPat == 5. ? 5. : rcPat == 4. ? 6. : 0.;
bool ksClay = ksKind == 1. || ksKind == 2. || ksKind == 5.;
vec2 ksPhase = floor(rcPhase + .5);
// The same field breaks up the paint loss across several repeats of
// the sheet. Keep the tiling of brick, timber and masonry unchanged.
vec2 ksPlume = rcM * vec2(1.41,.43) + rcPhase;
float ksFilm = rcNoise(ksPlume*.49)*.58 + rcNoise(ksPlume*vec2(2.1,1.18))*.42;
vec2 ksUv;
if (ksKind == 1.) ksUv = (rcM + vec2(.235,.136)*ksPhase)/vec2(.94,.952);
else if (ksKind == 2.) ksUv = (rcM + vec2(.22,.14)*ksPhase)/vec2(.88,.84);
else if (ksKind == 5.) ksUv = (rcM + .05*ksPhase)/.4;
else if (rcWood) ksUv = (rcPost ? rcM.yx : rcM)/vec2(.91,.42) + rcPhase;
else if (ksKind == 3.) ksUv = mat2(1.16,.22,-.31,1.28) * rcM + rcPhase + vec2(.28,-.39)*ksFilm;
else ksUv = rcM / (ksKind == 6. ? 1.2 : ksKind == 0. ? .96 : .16) + rcPhase;
KsFinish ksWall = ksRead(ksKind, ksUv, rcFacade.x);
if (ksKind == 3.) {
  float chipped = .1 + .9*smoothstep(.31,.63,ksFilm);
  ksWall.gain = mix(1.,ksWall.gain,chipped);
  ksWall.slope *= chipped;
}
float ksPits = clamp(1.-ksWall.gain,0.,.8);
float ksPorous = max(rcFin.joint,rcPorosity);
float ksDamp = rcWet * ksPorous * ksPits;
float ksAmount = ksClay ? .77 : rcWood ? .85 : 1.06;
diffuseColor.rgb *= (1. + ksAmount*(ksWall.gain-1.)) * (1. - ksDamp * vec3(.24,.19,.13));
// Paint fades in broad irregular patches between sill and plinth. Let
// trowel marks and the side of the grain facing away from the sun retain
// their old pigment. Open sky scatters more from chalk than damp timber.
float ksWash = (ksFilm-.50)*ksWall.weight*(rcWood ? .66 : ksClay ? .23 : .49);
diffuseColor.rgb *= 1. + ksWash * vec3(.82,1.,1.24);
// In lime render the raised aggregates retain a powdery skin but a
// long wash exposes old, iron-rich sand between them. Tie the edge of
// a patch to the scan's own porosity rather than another noise octave.
if (ksKind == 0. && ksWall.weight > 0.) {
  float sand = smoothstep(.47,.78,ksFilm + .62*ksPits + .46*(1.-rcArm.r)) * ksWall.weight;
  diffuseColor.rgb *= 1. - vec3(.21,.315,.37)*sand;
  rcFin.rough += .11*sand;
  ksWall.slope *= 1. + .75*sand;
}
if (ksKind == 3.) {
  float exposed = smoothstep(.16,.43,ksPits);
  diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.172,.079,.038),exposed*.68);
  rcFin.gloss *= 1.-exposed;
}
rcFin.rough = mix(rcFin.rough,ksWall.rough,ksWall.weight*(ksClay ? .59 : .39));
rcFin.rough += ksWash*.27;
rcFin.height *= 1. - (ksClay ? .74 : .0)*ksWall.weight;
`;
