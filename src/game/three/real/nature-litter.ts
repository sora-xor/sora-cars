import * as THREE from 'three';
import { isRealPicture } from '../graphics';
import { decorateRealGloss } from './gloss';
import { realGroundSlope } from './ground-detail';
import { natureUniforms } from './nature-trees';
import { parkedCars } from './parked-spots';
import { realOptions } from './options';

/**
 * The real picture's fallen leaves on the roads and walkways (round 26, NATURE): the period city's leaf squares
 * (`period-city/materials.ts` fallenLeafMaterial, cut to a maple leaf by its shader), which painted them in their
 * fresh colours like decals. A leaf on the road has lain there: darker and duller than one on the tree, its lobes
 * curled at the edges (a dark rim where they lift off the asphalt and shade it), and in the rain wet, dark and glossy
 * (LIGHT's wetness through the nature uniforms). Decorated in the real picture only.
 */
export const litterOptions = realOptions('nature', {
  /** Brightness of a fallen leaf against a fresh one (linear, 0-1). */
  litterTone: .62,
  /** Share of the colour kept (the rest goes to its grey). */
  litterColour: .8,
  /**
   * Round 27, fourth pass: the share of the whole fallen leaves laid on the autumn roads (real/nature-leaves.ts). While
   * any lie, the period city's leaf squares are hidden (they would double them); 0 shows the squares again.
   */
  roadLeaves: 1,
  /** Brightness of those leaves (linear, against their palette). */
  roadLeafTone: 1,
  /** Round 27, fifth pass: the share of the leaves in the air (falling under the crowns, lifted behind a car; 0 none). */
  airLeaves: 1,
});

const litterUniforms = {
  natureLitterTone: { value: .62 },
  natureLitterColour: { value: .8 },
  /** 1 while the period city's leaf squares are drawn, 0 while the whole leaves replace them. */
  natureCityLeaves: { value: 1 },
};

/** The whole leaves' uniforms (real/nature-leaves.ts), kept here so one update pulls every leaf option. */
export const roadLeafUniforms = {
  natureRoadLeaves: { value: 1 },
  natureRoadLeafTone: { value: 1 },
};

/** The share of the leaves in the air drawn (real/nature-air.ts): the option, halved on the rungs that halve the road's. */
export const airLeafShare = { value: 1 };

/** Whether a course has its whole leaves laid (set by `RoadLeaves.setCourse`). */
export const roadLeavesLaid = { value: false };

/**
 * The share of the whole leaves (and of those in the air) kept on the quality ladder's rungs from the one that drops the
 * parked cars on (scale.ts rung 1, parked-spots.ts `parkedCars.ladder` false; sixth pass, FRAME's proposal: on the M1
 * Ultra the losses on the CPU's side pay most, and the first rung only took the occlusion; until then from rung 2, where
 * ROAD's `soraRealPocketRung` is 0, which still counts): half, each leaf going as the far ones do (its own draw).
 */
export const LEAF_RUNG_SHARE = .5;

/** Pulls the live options into the uniforms (once a frame, from `updateRealNature`). */
export function updateRealLitter(): void {
  litterUniforms.natureLitterTone.value = THREE.MathUtils.clamp(litterOptions.litterTone!, 0, 1.5);
  litterUniforms.natureLitterColour.value = THREE.MathUtils.clamp(litterOptions.litterColour!, 0, 1);
  const low = !parkedCars.ladder || (realGroundSlope().uniforms.soraRealPocketRung?.value ?? 1) <= 0;
  roadLeafUniforms.natureRoadLeaves.value = THREE.MathUtils.clamp(litterOptions.roadLeaves!, 0, 1) * (low ? LEAF_RUNG_SHARE : 1);
  roadLeafUniforms.natureRoadLeafTone.value = THREE.MathUtils.clamp(litterOptions.roadLeafTone!, 0, 2);
  airLeafShare.value = THREE.MathUtils.clamp(litterOptions.airLeaves!, 0, 1) * (low ? LEAF_RUNG_SHARE : 1);
  litterUniforms.natureCityLeaves.value = roadLeavesLaid.value && roadLeafUniforms.natureRoadLeaves.value > 0 ? 0 : 1;
}

/**
 * True to size (critique 2 E1): the period city lays each fallen leaf as one square 25-47 cm across (street.ts `leaf`,
 * sized for the pixel picture's art cells), and a maple leaf on the road is 4-9 cm. In the real picture each square is a
 * small drift instead: two staggered grids of 4 x 4 cells across it (cells 6-12 cm), most of the cells near its middle
 * holding one maple leaf (5-10 cm), turned, placed and sized by its cell, its colour its own turn of the square's
 * (browned, more orange, lighter or darker), thinning toward a ragged round edge. The squares lie where the leaves did,
 * so the drifts along the kerbs and under the trees keep their cover in leaves of the right size. A leaf keeps its lobes
 * down to about seven scene pixels across and fills out to a diamond (a speck) below four. (A far mode drawing a drift
 * as one patch of its mean colour read as a dark stain on the road: dropped.) Real picture only; the pixel and clean
 * pictures keep the painted squares.
 */
export const LITTER_FUNCTIONS_GLSL = /* glsl */ `
uniform float natureLitterTone;
uniform float natureLitterColour;
uniform float natureWet;
float natureLitterHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// One of the drift's two grids (k 0 or 1, the second offset half a cell): the small leaf's own frame at q (the square's
// -1..1), whether its cell holds a leaf (z), and the leaf's hash (w).
vec4 natureLitterCell(vec2 q, float k, float seed) {
  vec2 g = (q + 1.) * 2. + k * .5, cell = floor(g), local = fract(g) * 2. - 1.;
  vec2 centre = (cell + .5 - k * .5) * .5 - 1.;
  float h = natureLitterHash(cell * vec2(1.13, .87) + vec2(k * 7.31 + seed * 61.7, seed * 17.9));
  float keep = .95 * (1. - smoothstep(.55, 1.05, length(centre) + (fract(h * 41.3) - .5) * .25));
  // No leaf whose cell would carry it past the square's edge (it would show a straight cut).
  if (fract(h * 5.13) >= keep || max(abs(centre.x), abs(centre.y)) > .8) return vec4(9., 9., 0., h);
  float turn = fract(h * 13.73) * 6.2832, size = .86 + .24 * fract(h * 3.37);
  vec2 p = (local - (vec2(fract(h * 71.31), fract(h * 157.7)) - .5) * .2) * 1.2 / size;
  return vec4(mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p, 1., h);
}
// How far inside a small leaf's outline p lies (x; negative outside), its lobe's midrib distance (y) and the outline
// (z, the maple's own inside, for the curled rim), at span leaf units a pixel: lobes and stalk while it spans seven
// pixels or more, the plain diamond from four down (a speck: its lobes would only shimmer).
vec3 natureLitterLeaf(vec2 p, float span) {
  vec2 leaf = mapleLeaf(p);
  float diamond = 1. - abs(p.y) / .8 - abs(p.x) / .52;
  float stalk = step(abs(p.x), max(.03, span * .5)) * step(-.95, p.y) * step(p.y, -.2) * (1. - smoothstep(.05, .09, span));
  float maple = max(leaf.x, stalk - .5);
  return vec3(mix(maple, diamond * .7, smoothstep(.3, .55, span)), leaf.y, leaf.x);
}`;

/**
 * Before the period city's leaf cut (and its discard): every screen derivative the drift needs, the two grids' leaves,
 * and the choice between them (the second grid's lies on top). The city's own cut is then disarmed (its leaf frame a
 * point inside the leaf, its shape the plain diamond), so `LITTER_GLSL` cuts the small leaves alone.
 */
export const LITTER_BEFORE_GLSL = /* glsl */ `
  vec2 natureQ = vLeaf;
  float natureQSpan = max(fwidth(natureQ.x), fwidth(natureQ.y));
  float natureSeed = fract(dot(vColor.rgb, vec3(12.9898, 78.233, 37.719)) * 43.7585);
  // The small leaf's frame runs 4.8 of its units to one of the square's (four cells, each two units, times 1.2).
  float natureSpan = natureQSpan * 4.8;
  vec4 natureCellA = natureLitterCell(natureQ, 0., natureSeed), natureCellB = natureLitterCell(natureQ, 1., natureSeed);
  vec3 natureLeafA = natureCellA.z > 0. ? natureLitterLeaf(natureCellA.xy, natureSpan) : vec3(-1.);
  vec3 natureLeafB = natureCellB.z > 0. ? natureLitterLeaf(natureCellB.xy, natureSpan) : vec3(-1.);
  bool natureOnB = natureLeafB.x >= 0.;
  vec3 natureLeaf = natureOnB ? natureLeafB : natureLeafA;
  vec2 natureAt = natureOnB ? natureCellB.xy : natureCellA.xy;
  float natureH = natureOnB ? natureCellB.w : natureCellA.w;
  #define cityLeafShape 0.
  #define vLeaf vec2(0.)`;

/**
 * After the city's (disarmed) cut: the small leaf's outline (or the far patch) cuts, and the leaf lies as fallen leaves
 * do: darker and duller than one on the tree, its lobes curled at the edges (a dark rim where they lift off the asphalt
 * and shade it), and in the rain wet, dark and glossy (LIGHT's wetness through the nature uniforms). No screen
 * derivative after the discard (Codex review1 #21): all of them are taken before the city's code.
 */
export const LITTER_GLSL = /* glsl */ `
  #undef vLeaf
  #undef cityLeafShape
  if (natureLeaf.x < 0.) discard;
  {
    vec3 natureColour = diffuseColor.rgb;
    {
      // The leaf's own turn of the drift's colour: some browned, some more orange, each lighter or darker.
      float natureKind = fract(natureH * 21.3);
      natureColour *= (.8 + .36 * fract(natureH * 9.7)) * (natureKind < .22 ? vec3(.8, .55, .42) : natureKind < .38 ? vec3(1.04, 1.2, .78) : vec3(1.));
      // A paler midrib to each lobe and a darker half, while the leaf spans enough pixels to show them.
      float natureFine = 1. - smoothstep(.06, .12, natureSpan);
      float natureRib = (1. - smoothstep(0., max(.035, natureSpan * .7), natureLeaf.y)) * natureFine;
      natureColour *= (1. + .35 * natureRib) * mix(1., natureAt.x > 0. ? .86 : 1.05, natureFine * (1. - natureRib));
      // The curled rim: the lobes' last few percent lift off the road and shade it (only while the rim spans a pixel).
      float natureRim = (1. - smoothstep(0., max(.05, natureSpan * 1.5), natureLeaf.z)) * (1. - smoothstep(.06, .14, natureSpan));
      natureColour *= 1. - .45 * natureRim;
    }
    float natureGrey = dot(natureColour, vec3(.299, .587, .114));
    diffuseColor.rgb = mix(vec3(natureGrey), natureColour, natureLitterColour) * natureLitterTone;
    // Wet leaves: darker (water fills the leaf), smoother.
    diffuseColor.rgb *= 1. - .3 * natureWet;
  }`;

const decorated = new WeakSet<THREE.Material>();

/** Decorates the period city's fallen-leaf material for the real picture (a no-op elsewhere, or a second time). */
export function decorateRealLitter(material: THREE.Material | undefined): boolean {
  if (!isRealPicture() || !(material instanceof THREE.MeshStandardMaterial) || decorated.has(material)) return false;
  decorated.add(material);
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  const baseKey = previousKey === THREE.Material.prototype.customProgramCacheKey ? () => previous.toString() : () => previousKey.call(material);
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    Object.assign(shader.uniforms, litterUniforms, { natureWet: natureUniforms.natureWet });
    if (!shader.vertexShader.includes('#include <begin_vertex>') || !shader.fragmentShader.includes('mapleLeaf(') || !shader.fragmentShader.includes('#include <roughnessmap_fragment>')
      || !shader.fragmentShader.includes('#include <color_fragment>') || !shader.fragmentShader.includes('varying vec2 vLeaf;'))
      throw new Error('decorateRealLitter: not the period city\'s fallen-leaf material');
    // Round 27, fourth pass: folded to a point (nothing drawn) while the whole leaves lie in their place.
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'uniform float natureCityLeaves;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= natureCityLeaves;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${LITTER_FUNCTIONS_GLSL}\nvoid main() {`)
      .replace('#include <color_fragment>', `${LITTER_BEFORE_GLSL}\n#include <color_fragment>`)
      .replace('#include <roughnessmap_fragment>', `${LITTER_GLSL}\n#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .3, natureWet);`);
  };
  material.customProgramCacheKey = () => `${baseKey()}:r26-nature-litter-v5`;
  // A wet leaf is glossy as the wet road round it is, a little less (its film is thinner).
  decorateRealGloss(material, '.55 * natureWet');
  material.needsUpdate = true;
  return true;
}

/**
 * Real picture only: where a fallen leaf on the carriageway comes to rest (critique 2 E1: nothing on the driving line,
 * no leaf over the lane paint). `x` is its offset from the centre line (signed, metres), `half` the road's half width.
 * The paint is ROAD's (real/road.ts): two lanes a side, the centre line at .07-.19 m, the divider at .48 and the edge
 * line at .945 of the half width, a wheel path .82 m to each side of a lane's middle. A kerb drift (`drift`) packs into
 * the gutter past the edge line, against the kerb; a leaf blown across the road rests on the crown of a lane, between
 * its wheel paths (a drift reaches about .22 m from its middle: kept .52 m from a wheel path's middle and .25 m from the
 * lines). The map is monotonic, so the leaves keep their order across the road, and takes no random numbers (the
 * period city's streams, and the pixel picture's leaves, are unchanged).
 */
export function realLitterAcross(x: number, half: number, drift: boolean): number {
  const side = x < 0 ? -1 : 1, a = Math.abs(x);
  if (drift) {
    // street.ts strews the kerb drifts from 1.8 m inside the edge to .3 m past it.
    const t = THREE.MathUtils.clamp((a - (half - 1.8)) / 2.1, 0, 1), from = .945 * half + .075 + .13, to = half + .3;
    return side * (from + t * (to - from));
  }
  // Blown across the road: street.ts's scatter reaches .6 m short of the edge; the inner half rests in the inner lane.
  const t = THREE.MathUtils.clamp(a / Math.max(.1, half - .6), 0, 1);
  const crown = (middle: number, inner: number, outer: number): [number, number] =>
    [Math.max(middle - .27, inner + .25), Math.min(middle + .27, outer - .25)];
  const [from, to] = t < .5 ? crown(.5 * (.08 + .48 * half), .19, .48 * half - .075) : crown(.5 * (.48 + .945) * half, .48 * half + .075, .945 * half - .075);
  const u = t < .5 ? t * 2 : t * 2 - 1;
  return side * (to > from ? from + u * (to - from) : (from + to) / 2);
}
