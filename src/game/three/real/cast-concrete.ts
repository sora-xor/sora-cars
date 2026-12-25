import { isRealPicture } from '../graphics';
import type { CityMeshBuilder } from '../period-city/geometry';

/**
 * The Hayakawa bridges' concrete in the Real picture. Its painted tints are as pale as fresh plaster, which suits a
 * drawing. In a headlight beam the parapet was a white hole. Fifty years of rain and exhaust, and wet, leave it
 * returning about a third of the light. `splashed` faces look down the road at the traffic: spray and soot leave them
 * a dark grey, and they take a beam square on. The other pictures keep the painted tint.
 */
export function weathered(b: CityMeshBuilder, tint: string, splashed = false): CityMeshBuilder {
  b.tint(tint);
  if (isRealPicture()) b.colour.multiplyScalar(splashed ? .2 : .55);
  return b;
}

/**
 * Cast concrete on the photographed courses. The landmarks' floodlit stone draws dressed blocks, .6 m by 1.2 m, on every
 * upright face it covers. That suits a 1930s bank in Tokyo. On Hakone's tied-arch bridges the same joints ran across the
 * ribs and hangers, so a bridge poured in timber forms in 1933 looked built from giant bricks. A pour leaves other marks:
 * the boards of the forms, a day joint every metre and a half, and fifty years of rain washed down the face.
 *
 * Only grey and stone-coloured faces take them. Painted timber, lacquer and cloth in the same material keep a plain face.
 */
export const CAST_CONCRETE_GLSL = /* glsl */ `
float ccHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ccNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(ccHash(i), ccHash(i + vec2(1., 0.)), u.x), mix(ccHash(i + vec2(0., 1.)), ccHash(i + vec2(1.)), u.x), u.y);
}
// The face's shade about 1. \`m\`: metres along the face and up it; \`tint\`: its paint, linear.
float castConcrete(vec2 m, vec3 tint) {
  float top = max(tint.r, max(tint.g, tint.b)), low = min(tint.r, min(tint.g, tint.b));
  float grey = 1. - smoothstep(.34, .46, (top - low) / max(top, 1e-4));
  if (grey < .001) return 1.;
  vec2 cell = fwidth(m);
  float broad = ccNoise(m * vec2(.31, .43) + 3.1), blotch = ccNoise(m * vec2(1.3, 1.1) + 17.);
  // Rain runs: narrow across, long down, and they come and go along the face.
  float runs = mix(.5, ccNoise(vec2(m.x * 6.3, m.y * .37 + 5.)), 1. - smoothstep(.05, .16, cell.x));
  float wash = smoothstep(.5, .86, runs) * smoothstep(.36, .7, broad * .6 + blotch * .4);
  // Boards 15 cm deep, each with its own grain and a hair's step to the next.
  float board = m.y / .15, sharp = 1. - smoothstep(.03, .075, cell.y);
  float plank = (ccHash(vec2(floor(board), floor(m.x / 3.6 + ccHash(vec2(floor(board), 7.))))) - .5) * sharp;
  float seam = (1. - smoothstep(0., .05 + cell.y / .15, abs(fract(board + .5) - .5))) * sharp;
  // The day joint wanders a little. Here and there lime has run from it down the face.
  float lift = m.y / 1.5 + .05 * (blotch - .5), off = abs(fract(lift + .5) - .5) * 1.5;
  float joint = (1. - smoothstep(.004, .012 + cell.y, off)) * clamp(.02 / max(cell.y, .02), .2, 1.);
  float lime = smoothstep(.62, .85, ccNoise(vec2(m.x * 1.9, ceil(lift) * 5.))) * (1. - smoothstep(0., .4, fract(-lift))) * .5;
  return mix(1., (.8 + .34 * broad + .14 * (blotch - .5)) * (1. - .3 * wash) * (1. + .1 * plank - .07 * seam - .2 * joint + .16 * lime), grey);
}`;
