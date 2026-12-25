import * as THREE from 'three';
import { isRealPicture } from '../graphics';
import { decorateRealGloss } from './gloss';
import { realOptions } from './options';
import { BASIN, PIER_LIGHTS } from './port-basin';
import { basinShore } from './port-cranes';
import { REAL_GROUND_GLSL, shareRealGroundUniforms } from './road-glsl';

/**
 * The real picture's open water (round 26, NATURE): the palace moats, the canals and rivers, Yokohama's harbour basin
 * at the quays and the ponds of the old capitals, all drawn with the period city's one water material
 * (`period-city/materials.ts`), which this decorates in the real picture only.
 *
 * - Gloss: the water tells PIPELINE it is nearly a mirror (`water` in the HDR alpha), so the screen-space
 *   reflections carry the city's lamps and windows across it, smeared down the vertical roughness pyramid into the
 *   long columns of a harbour at night.
 * - Wind ripples: three bands of drifting noise slopes (0.35, 1.1 and 3.2 m) bend the shading normal, each faded out
 *   where a pixel spans more water than its wavelength (its slope then goes into roughness), so nothing sparkles or
 *   crawls at a distance or at speed.
 * - Rain rings: ROAD's world-anchored rings (`real/road-glsl.ts`, the same field PIPELINE's reflection rays bend by),
 *   so the lit ripples and the reflected ones match.
 */
export const waterOptions = realOptions('nature', {
  /** Gloss of calm water (0-1, HDR alpha 1 - gloss). */
  water: .88,
  /**
   * Wind ripple slope (1 = a light breeze on a moat). Round 27: .45, the still air of an autumn evening: at 1 the ripples
   * too small to draw roughened the whole mirror, so Nara's Sarusawa pond and Aizu's moat read as flat grey sheets with
   * no bank in them.
   */
  waterWind: .45,
  /** Darkening of the water's own colour (deep water scatters little back). */
  waterBody: .55,
});

// From basin-local metres to world XZ, matching the ship's long axis in port-basin.ts.
function berth([x, z, yaw, scale]: readonly [number, number, number, number]) {
  return new THREE.Vector4(x, z, Math.cos(yaw) * scale, -Math.sin(yaw) * scale);
}

const waterUniforms = {
  natureWaterGloss: { value: .88 },
  natureWaterWind: { value: .45 },
  natureWaterBody: { value: .55 },
  natureHarbor: { value: new THREE.Vector3() },
  natureBasinShore: { value: basinShore },
  natureEastPier: { value: berth(BASIN.eastPier) },
  natureQuays: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] },
  natureLiners: { value: [berth(BASIN.westLiner), berth(BASIN.eastLiner)] },
  natureTower: { value: new THREE.Vector3(BASIN.tower[0], BASIN.tower[1], BASIN.tower[3]) },
};

/** Plan view of the distant dock lights. A zero radius restores the ordinary pond and canal shader. */
export function setRealHarborWater(centerX: number, centerZ: number, radius: number, quays?: readonly THREE.Vector4[]): void {
  waterUniforms.natureHarbor.value.set(centerX, centerZ, radius);
  waterUniforms.natureQuays.value.forEach((target, i) => {
    const source = quays?.[i];
    if (source) target.copy(source);
    else target.set(0, 0, 0, 0);
  });
}

/** Pulls the live options into the shared uniforms (once a frame, from `updateRealNature`). */
export function updateRealWater(): void {
  const o = waterOptions;
  waterUniforms.natureWaterGloss.value = THREE.MathUtils.clamp(o.water!, 0, 1);
  waterUniforms.natureWaterWind.value = Math.max(0, o.waterWind!);
  waterUniforms.natureWaterBody.value = THREE.MathUtils.clamp(o.waterBody!, 0, 1);
}

const WATER_GLSL = /* glsl */ `
uniform float natureWaterGloss;
uniform float natureWaterWind;
uniform float natureWaterBody;
uniform float natureCityNight;
uniform vec3 natureHarbor;
uniform vec4 natureBasinShore;
uniform vec4 natureEastPier;
uniform vec4 natureQuays[2];
uniform vec4 natureLiners[2];
uniform vec3 natureTower;
varying vec3 vNatureWaterWorld;
varying float vNatureAcross;
varying float vBankStation; varying float vBankKind;
varying float vDaiyaAlong;
// Wind ripples: drifting value-noise slopes in three bands; .z the share of slope the pixel cannot resolve.
vec3 natureWaterWindSlope(vec2 q, float footprint) {
  vec2 drift = vec2(.92, .39) * soraRealTime;
  vec2 g = vec2(0.);
  float lost = 0.;
  float keepFine = soraRGKeep(footprint, .35), keepMid = soraRGKeep(footprint, 1.1), keepBroad = soraRGKeep(footprint, 3.2);
  if (keepFine > 0.) g += soraRGNoiseGradient(q / .35 + drift * 1.9 + vec2(3.1, 7.4)) * (.012 / .35) * keepFine;
  if (keepMid > 0.) g += soraRGNoiseGradient(q / 1.1 + drift * .8 + vec2(-21.7, 4.9)) * (.03 / 1.1) * keepMid;
  if (keepBroad > 0.) g += soraRGNoiseGradient(q / 3.2 + drift * .35 + vec2(11.3, -30.2)) * (.06 / 3.2) * keepBroad;
  lost = (1. - keepFine) * .4 + (1. - keepMid) * .35 + (1. - keepBroad) * .25;
  return vec3(g * natureWaterWind, lost * natureWaterWind);
}

// A band of wind-driven ripples still resolvable at this grazing angle. Crossfade
// both the crest and the sideways deflection when moving through an octave.
vec2 natureChop(vec2 q, float foot) {
  float lod = clamp(log2(max(.14, foot) / .14), 0., 7.);
  float cell = .32 * exp2(floor(lod));
  vec2 at = (q + vec2(.71, .29) * soraRealTime) / cell;
  vec2 travel = soraRGTravel() / cell;
  vec2 fine = soraRGNoiseMoving(at, .42, travel).xw;
  vec2 broad = soraRGNoiseMoving(at * .5, .42, travel * .5).xw;
  vec2 crest = mix(fine, broad, smoothstep(.08, .92, fract(lod)));
  // Crossing swells move more slowly than the short ripples.
  vec2 swell = soraRGNoiseTex((q + vec2(.25, -.13) * soraRealTime) / 3.7, foot / 3.7).xw;
  return mix(crest, swell, .26);
}

// Short capillary waves on the sheltered pond and canal. Keep their scale in
// metres so the highlights travel with the water even on the bend. Filtering
// each slope by both pixel footprint and travel makes distant glints merge.
vec2 lanternRipples(vec2 q, float foot) {
  vec2 travel = soraRGTravel();
  vec4 small = soraRGNoiseMoving((q + vec2(.117, .074) * soraRealTime) / .19, foot / .19, travel / .19);
  vec4 wave = soraRGNoiseMoving((q + vec2(-.18, .095) * soraRealTime) / .43, foot / .43, travel / .43);
  vec4 swell = soraRGNoiseMoving((q + vec2(.22, -.083) * soraRealTime) / 1.11, foot / 1.11, travel / 1.11);
  return .5 + .34 * small.yz + .28 * wave.zy + .125 * swell.yz + .18 * (wave.wx - swell.xw);
}

// On the long tangents beside Uchibori and the docks a pixel can cover metres down the
// view ray but only centimetres across it. Filter the short wave at three
// positions along that long axis so the bright strokes stay broken across
// the water instead of spreading from one tree to the next.
vec2 bankRipples(vec2 q, vec2 longAxis, float narrow) {
  float scale = 1. / .32;
  vec2 p = (q + vec2(.153, -.11) * soraRealTime) * scale;
  vec2 stride = longAxis * (.31 * scale);
  float filterWidth = max(narrow, .13 * length(longAxis)) * scale;
  vec2 travel = soraRGTravel() * scale;
  vec2 crest = soraRGNoiseMoving(p, filterWidth, travel).xw * .4
             + soraRGNoiseMoving(p + stride, filterWidth, travel).xw * .3
             + soraRGNoiseMoving(p - stride, filterWidth, travel).xw * .3;
  vec2 swell = soraRGNoiseMoving((q + vec2(.22, .18) * soraRealTime) / 1.08,
    filterWidth * .55, soraRGTravel() / 1.08).wx;
  return .5 + 1.45 * (crest - .5) + .24 * (swell - .5);
}

// Intersect the reflected bearing with a promenade. A ray rising H metres
// in the first d metres reaches H * (range / d - 1) above the water at the
// boat. Give that row of windows a broken vertical spread on the rough sea.
vec2 linerLight(vec4 boat, vec2 sight, float d, float height, float scatter) {
  vec2 delta = boat.xy - cameraPosition.xz;
  float range = dot(delta, sight);
  if (range < 0. || range > 660.) return vec2(0.);
  vec2 side = vec2(sight.y, -sight.x);
  float scale = length(boat.zw);
  float span = dot(boat.zw, side);
  float offset = dot(delta, side) + scatter * range;
  float beam = max(7. * scale, 52. * abs(span));
  if (abs(offset) > beam * 1.16) return vec2(0.);
  float along = clamp(-offset * span / max(.002, span * span), -52., 52.);
  range += along * dot(sight, boat.zw);
  float h = height * (range / d - 1.) / scale;
  float hull = (1. - smoothstep(.83, 1.16, abs(offset) / beam)) * smoothstep(-2., 2., h)
    * (1. - smoothstep(245., 600., range));
  float windows = (1. - smoothstep(22., 42., abs(along))) * (.6 + .4 * cos(along * .83));
  float decks = smoothstep(4., 11., h) * (1. - smoothstep(16., 36., h));
  float masts = (1. - smoothstep(0., 4., abs(abs(along) - 31.))) * (1. - smoothstep(0., 26., abs(h - 29.)));
  return vec2(hull * (1. - smoothstep(10., 24., h)), hull * (.12 * decks + windows * decks + .74 * masts));
}

// The two nearer quays move against the far shore. Intersect the reflected
// bearing with the quay, whose zw vector reaches from its centre to one end.
// A 34 m frontage has three sodium lamps and one cool one (port-cranes.ts).
vec3 quayLight(vec4 quay, vec2 sight, vec3 distant) {
  float span = length(quay.zw);
  if (span < 1.) return distant;
  vec2 axis = quay.zw / span, across = vec2(axis.y, -axis.x);
  float facing = dot(sight, across);
  if (facing < .01) return distant;
  vec2 delta = quay.xy - cameraPosition.xz;
  float range = dot(delta, across) / facing;
  if (range < 0. || range > 840.) return distant;
  float along = dot(sight * range - delta, axis);
  float visible = (1. - smoothstep(span - 8., span, abs(along))) * (1. - smoothstep(390., 840., range));
  float z = mod(along + span, 34.);
  float gap = min(abs(z - 4.), min(abs(z - 23.), abs(z - 29.)));
  float amber = 1. - smoothstep(.41, 2.27, gap);
  float white = 1. - smoothstep(.37, 2.18, abs(z - 12.));
  float group = soraRGHash(vec2(floor((along + span) / 34.), 2.));
  vec3 lamps = vec3(5.1, 1.37, .102) * amber * (.47 + group) + vec3(.31,.49,1.24) * white;
  return mix(distant, lamps, visible);
}

// The crane apron is much closer than the offices. Work in its own metres:
// the six-metre lamps are just above the fenders, with a brighter lamp every
// third bay. Project the paired platform floods and the lamps along the
// truss at their own elevations and setbacks from the face of the quay.
vec3 pierLight(vec2 sight, float d, float height, vec3 behind) {
  vec2 axis = natureEastPier.zw;
  float scale = length(axis);
  vec2 forward = vec2(-axis.y, axis.x) / scale;
  vec2 toPier = natureEastPier.xy - cameraPosition.xz;
  float facing = dot(sight, forward);
  if (facing < .01) return behind;
  const float front = ${PIER_LIGHTS.fender.z.toFixed(3)};
  const float pitch = ${PIER_LIGHTS.fender.pitch.toFixed(3)};
  float range = (dot(toPier, forward) + front * scale) / facing;
  if (range < d || range > 175.) return behind;
  float x = dot(sight * range - toPier, axis) / dot(axis, axis);
  if (x < -17. || x > 50.) return behind;
  float weight = smoothstep(-17., -14., x) * (1. - smoothstep(48.,50.,x)) * (1. - smoothstep(112.,175.,range));
  float h = height * (range / d - 1.) / scale;
  float lamp = (x - (${PIER_LIGHTS.fender.centre})) / pitch;
  float bright = 1. - smoothstep(.42, 2.1, abs(mod(lamp + 1.5,3.) - 1.5) * pitch);
  float strip = 1. - smoothstep(.32,1.83,abs(fract(lamp + .5) - .5) * pitch);
  vec3 shine = strip * mix(vec3(4.9,1.4,.13),vec3(7.1,3.1,.57),bright) * (1. - smoothstep(5.,23.,h));
  // Each metre along the reflected ray changes both local X and the
  // reflected height. Reusing the fender height displaces the high lamps
  // as the view becomes oblique around the bend.
  vec2 slope = vec2(dot(sight,axis) / scale, height / d) / facing;
  vec2 deck = vec2(x,h) + slope * (-${PIER_LIGHTS.platform.depth} - front);
  float flood = 1. - smoothstep(.41,3.56,abs(abs(deck.x) - ${PIER_LIGHTS.platform.x}));
  shine += vec3(5.8,2.64,.69) * flood * (1. - smoothstep(1.,19.,abs(deck.y - ${PIER_LIGHTS.platform.y + 2.2})));
  const float brace = ${PIER_LIGHTS.truss.pitch.toFixed(6)};
  vec2 boom = vec2(x,h) + slope * (-${PIER_LIGHTS.truss.depth}. - front);
  float line = boom.x - (${PIER_LIGHTS.truss.start}.);
  float nearest = clamp(floor((line+brace)/(4.*brace)),0.,${PIER_LIGHTS.truss.spans/4 - 1}.);
  float truss = 1. - smoothstep(.31,2.8,abs(line - (nearest*4.+1.)*brace));
  shine += vec3(5.3,1.7,.28) * truss * (1. - smoothstep(3.,30.,abs(boom.y - ${PIER_LIGHTS.truss.y + 2.2})));
  return mix(behind,shine,weight);
}

// The distant waterfront is outside the screen-space trace. Intersect the eye's horizontal
// bearing with its ring to put each streak directly under the corresponding dock light.
vec3 harborLight(vec2 q, vec2 chop) {
  float d = max(.01, length(q - cameraPosition.xz));
  vec2 sight = (q - cameraPosition.xz) / d;
  float scatter = .027 * (chop.y - .5);
  vec2 reflected = normalize(sight - vec2(sight.y, -sight.x) * scatter);
  vec2 eye = cameraPosition.xz - natureHarbor.xy;
  float b = dot(reflected, eye);
  float distanceToDock = sqrt(max(0., b * b + natureHarbor.z * natureHarbor.z - dot(eye, eye))) - b;
  vec2 dock = eye + reflected * distanceToDock;
  float a = atan(dock.x, dock.y) * (360. / 6.28318530718);

  // Across the open basin the short ripples scatter the point lights
  // sideways, while the crossing swell breaks up their long reflections.
  // Preserve some light when a moving pixel integrates several wavelets.
  float glint = smoothstep(.45, .71, chop.x);
  float index = mod(floor(a + .5), 360.);
  float offset = abs(fract(a + .5) - .5);
  float brightness = soraRGHash(vec2(index, 8.));
  float core = 1. - smoothstep(.04, .21 + .17 * brightness, offset);
  vec3 lamp = mod(index, 4.) < .5 ? vec3(.135, .29, 1.18) : vec3(4.7, 1.33, .117);
  vec3 bay = mix(vec3(.003, .004, .028), vec3(.024, .022, .165), glint)
           + vec3(.073, .065, .235) * smoothstep(.68, .94, chop.x);
  vec3 dockLight = lamp * core * (.092 + 2.06 * brightness * brightness);

  float height = max(0., cameraPosition.y - vNatureWaterWorld.y);
  dockLight = quayLight(natureQuays[0], reflected, dockLight);
  dockLight = quayLight(natureQuays[1], reflected, dockLight);
  dockLight = quayLight(natureBasinShore, reflected, dockLight);
  dockLight = pierLight(reflected, d, height, dockLight);
  dockLight *= .049 + glint * glint;
  vec2 ships = linerLight(natureLiners[0], sight, d, height, scatter)
             + linerLight(natureLiners[1], sight, d, height, scatter);
  vec2 tower = natureTower.xy - cameraPosition.xz;
  float range = dot(tower, sight);
  float offsetM = abs(dot(tower, vec2(sight.y, -sight.x)) + scatter * range);
  float h = height * (range / d - 1.) / natureTower.z;
  float gallery = (1. - smoothstep(2., 9., offsetM)) * (1. - smoothstep(0., 58., abs(h - 90.)))
                * (1. - smoothstep(390., 850., range));
  vec3 local = (vec3(3.68, 1.27, .204) * ships.y + vec3(4.7, 1.33, .117) * gallery) * (.04 + glint * glint);
  return bay + dockLight * (1. - .88 * min(ships.x, 1.)) + local;
}
`;

const decorated = new WeakSet<THREE.Material>();

/**
 * Decorates the period city's water material for the real picture (a no-op elsewhere, or a second time). Chains the
 * material's own hooks; call it before the material first renders.
 */
export function decorateRealWater(material: THREE.Material | undefined, night: THREE.IUniform<number> = { value: 0 }): boolean {
  if (!isRealPicture() || !(material instanceof THREE.MeshStandardMaterial) || decorated.has(material)) return false;
  decorated.add(material);
  const previous = material.onBeforeCompile, previousKey = material.customProgramCacheKey;
  const baseKey = previousKey === THREE.Material.prototype.customProgramCacheKey ? () => previous.toString() : () => previousKey.call(material);
  material.roughness = .05;
  material.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer);
    shareRealGroundUniforms(shader);
    Object.assign(shader.uniforms, waterUniforms);
    shader.uniforms.natureCityNight = night;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNatureWaterWorld;\nvarying float vNatureAcross;\nvarying float vBankStation; varying float vBankKind;\nvarying float vDaiyaAlong;\n#ifndef USE_COLOR\nattribute vec3 color;\n#endif')
      .replace('#include <project_vertex>', `#include <project_vertex>
  // CityMeshBuilder packs each water strip as an indexed quad. Corners 0
  // and 1 follow one bank, 2 and 3 the other, including at cell boundaries.
  vNatureAcross = float((gl_VertexID / 2) % 2);
  float corner = float(gl_VertexID % 4);
  vBankKind = color.b;
  // The two Daiya reaches share the bridge frame. Water UVs repeat
  // every six metres along its X axis, increasing upstream.
  vDaiyaAlong = 6. * uv.x;
  if (abs(color.b - .625) < .002) vNatureAcross = float(corner == 1. || corner == 2.);
  vBankStation = color.b < .5 ? 8192. * mix(color.r, color.g, float(corner == 1. || corner == 2.)) : -1.;
  vNatureWaterWorld = (modelMatrix * vec4(transformed, 1.)).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      // PIPELINE's gloss helper declares (and binds) soraRealSsrOn itself.
      .replace('#include <common>', `#include <common>\n${REAL_GROUND_GLSL.replace('uniform float soraRealSsrOn;', '')}\n${WATER_GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= 1. - natureWaterBody;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  float natureWaterLost = 0.;
  vec2 natureQ = vNatureWaterWorld.xz;
  float natureFoot = max(max(length(dFdx(natureQ)), length(dFdy(natureQ))), 1e-4);
  bool lanternBank = vBankKind > .125 && vBankKind < .5;
  bool hillPool = abs(vBankKind - .75) < .002;
  bool daiya = abs(vBankKind - .625) < .002;
  vec2 chop = vBankKind < .125 || natureHarbor.z > 0. ? bankRipples(natureQ, dFdy(natureQ), length(dFdx(natureQ)))
    : lanternBank ? lanternRipples(natureQ, natureFoot) : natureChop(natureQ, natureFoot);
  vec2 natureWave = mix(vec2(.5), chop, smoothstep(0., .45, natureWaterWind));
  float natureShore = min(vNatureAcross, 1. - vNatureAcross);
  float natureOpen = smoothstep(.0, .16, natureShore + .048 * (natureWave.y - .5));
  float natureCrest = smoothstep(.36, .72, natureWave.x);
  float natureMirror = mix(.38, 1., natureOpen) * mix(.55, 1., natureCrest);
  // These shores supply their own reflected lights below. Retain a little
  // traced colour from the trees without filling the troughs with sky.
  if (lanternBank) natureMirror *= .105;
  if (vBankKind < .125) natureMirror *= .12;
  if (hillPool) natureMirror *= .13;
  if (daiya) natureMirror *= .71;
  {
    // The water is level: its normal is world up, bent by the ripples' slopes (world XZ).
    vec3 natureWind = natureWaterWindSlope(natureQ, natureFoot);
    vec3 natureRings = soraRealRipples(natureQ, natureFoot);
    vec2 natureSlope = natureWind.xy + natureRings.xy;
    natureWaterLost = clamp(natureWind.z + natureRings.z * .5, 0., 1.);
    normal = normalize((viewMatrix * vec4(normalize(vec3(-natureSlope.x, 1., -natureSlope.y)), 0.)).xyz);
    // Ripples too small to draw roughen the water's mirror instead of sparkling.
    roughnessFactor = mix(roughnessFactor, .14, natureWaterLost);
  }`)
      // Water's own Fresnel (F0 .02, IOR 1.33), as the pipeline's reflections take it, not a dielectric's .04.
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  material.specularColor = vec3(.02);
  material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);`)
      .replace('#include <opaque_fragment>', `
  if (natureHarbor.z > 0.) {
    outgoingLight = .044 * outgoingLight + harborLight(natureQ, natureWave);
  } else if (daiya) {
    // Streaks follow the bend instead of the bridge axis. The fine
    // crests drift faster than the green swells above the submerged bed.
    vec2 reach = vec2(vDaiyaAlong, 35. * vNatureAcross);
    float span = max(natureFoot, max(length(dFdx(reach)), length(dFdy(reach))));
    vec2 eddy = soraRGNoiseTex(reach * vec2(.21,.48) + vec2(.22*soraRealTime,0.), span*.48).xw;
    vec2 chutes = reach * vec2(1.2,3.7) + eddy * 2. + vec2(2.1*soraRealTime,0.);
    vec2 riffle = soraRGNoiseMoving(chutes, span*3.7, soraRGTravel()*3.7).xw;
    float lip = smoothstep(.7,.89, .48 * riffle.x + .32 * natureWave.y + .2 * eddy.x);
    float glint = smoothstep(.76,.95, .62 * riffle.y + .38 * natureWave.x);
    float shade = .15 + .85 * natureOpen;
    vec3 bed = mix(vec3(.002,.006,.007),vec3(.011,.025,.023),eddy.y);
    vec3 sky = vec3(.012,.019,.026) * natureCrest + vec3(.14,.115,.088) * glint;
    vec3 stream = bed + sky + vec3(.16,.22,.24) * lip;
    outgoingLight = .51 * outgoingLight + stream * shade * mix(1.,.12,natureCityNight);
  } else if (hillPool) {
    // The glade reflects the warm opening in the canopy to the northwest.
    // Broad swells break up the sky while the small ripples pick out gold.
    vec2 bearing = normalize(natureQ - cameraPosition.xz);
    float opening = smoothstep(.9, .995, dot(bearing, vec2(.64, .7684)));
    vec2 chopAxis = mat2(.7684,.64,-.64,.7684) * natureQ;
    vec2 skew = vec2(1.28,2.07);
    float strip = soraRGNoiseMoving(chopAxis * skew + vec2(.03, -.11) * soraRealTime,
      .38, soraRGTravel() * .22).x;
    float spec = smoothstep(.51, .76, strip + natureWave.y * .21 - .091);
    outgoingLight = .02 * outgoingLight + mix(vec3(.011,.007,.021), vec3(.043,.018,.013), natureCrest)
      + opening * (1. - .85 * soraRealRain) * (vec3(.041,.012,.002) + vec3(.55,.19,.022) * spec);
  } else {
    // The banks and troughs reflect the cool shadows. Only the occasional
    // crest catches the brighter colour of the sky above the far bank.
    vec3 shade = mix(vec3(.13, .29, .54), vec3(.49, .73, 1.12), natureOpen);
    outgoingLight *= mix(shade, vec3(1.), natureCrest * natureOpen)
                   * (.54 + 1.65 * natureCrest * natureCrest);
  }
  // Project the eye ray from the ripple to the far bank in strip
  // coordinates. The Nara inns, Okazaki canal and Uchibori lamps carry their own spacing.
  if (vBankStation >= 0.) {
    vec2 dx = dFdx(natureQ), dy = dFdy(natureQ);
    vec2 eye = natureQ - cameraPosition.xz;
    float det = dx.x * dy.y - dx.y * dy.x;
    vec2 screen = vec2(eye.x * dy.y - eye.y * dy.x, eye.y * dx.x - eye.x * dx.y) * sign(det) / max(1.e-7, abs(det));
    float travel = dot(screen, vec2(dFdx(vBankStation), dFdy(vBankStation)));
    float crossWater = max(.1, dot(screen, vec2(dFdx(vNatureAcross), dFdy(vNatureAcross))));
    float reach = (1. - vNatureAcross) / crossWater;
    float bearing = vBankStation + travel * reach;
    if (lanternBank) {
      bool canal = vBankKind > .3125;
      float phase = bearing / 12. + .57 * (natureWave.y - .5);
      float gap = abs(fract(phase + .5) - .5);
      float lamp = 1. - smoothstep(.012, canal ? .16 : .116, gap);
      // The slopes have zero mean. At distance and speed, blend toward
      // their average light instead of losing the lamps at a hard cutoff.
      float glint = smoothstep(.46, .664, natureWave.x);
      vec3 dusk = mix(vec3(.004,.008,.026), vec3(.024,.037,.102), glint);
      if (canal) {
        // Every third andon stands above the smaller ones beside Keiryū-bashi.
        float post = mod(floor(phase + .5) - 16., 3.);
        float height = reach * max(.1, cameraPosition.y - vNatureWaterWorld.y);
        float drop = abs(height - (post == 1. ? 4.6 : 2.45));
        // The gaps reflect the sunset between the maples. Keep blue
        // troughs under the dark bank, with broken coral and amber paths
        // beneath the paper lamps. The wider penumbra stays visible in
        // the strip of water seen through the bridge's bronze rail.
        vec2 scale = vec2(2.3, 7.6);
        vec2 crest = soraRGNoiseMoving((natureQ + vec2(.044, .061) * soraRealTime) * scale,
          natureFoot * 4.8, soraRGTravel() * scale).yz * smoothstep(0., .45, natureWaterWind);
        glint = smoothstep(.424, .654, natureWave.x + .44 * crest.x);
        float flare = (1. - smoothstep(.02, .33, gap)) * (.12 + .25 * glint);
        lamp = (lamp + flare) * (1. - smoothstep(1.65, 6., drop));
        dusk = mix(vec3(.014,.016,.073), vec3(.048,.046,.16), glint);
        dusk += vec3(.31,.031,.012) * smoothstep(.47,.74,natureWave.y + .35 * crest.y) * (.22 + glint);
      } else {
        // Sarusawa's inn windows form a second set of smaller points.
        float inn = smoothstep(.24, .85, reach) * (1. - smoothstep(1.45, 2.8, reach));
        float panes = abs(fract(phase * 4. + .17) - .5);
        lamp = lamp * (1. - smoothstep(1., 1.8, reach)) + .42 * inn * (1. - smoothstep(.0, .22, panes));
      }
      vec3 amber = mix(vec3(.96,.065,.004), vec3(3.05,.493,.014), glint);
      outgoingLight = .037 * outgoingLight + (dusk + amber * lamp * (.058 + glint * glint))
        * (.27 + .73 * natureOpen);
    } else {
      // Uchibori. Keep the reflections centred on the line of lamps above
      // the rampart. A crossing swell shifts only the glint on each crest.
      float night = smoothstep(.28, .94, natureCityNight);
      float bank = bearing + 3.7 * (natureWave.y - .5);
      float gap = abs(fract(bank / 16. + .5) - .5);
      float lamp = (1. - smoothstep(.02, .137, gap)) * smoothstep(.0, .26, reach);
      float crest = smoothstep(.46, .84, natureWave.x);
      float sparkle = crest * crest;
      vec3 ink = mix(vec3(.018,.029,.121), vec3(.006,.01,.041), night);
      vec3 sky = mix(vec3(.107,.067,.185), vec3(.022,.031,.16), night);
      vec3 glints = mix(vec3(.97,.43,.064), vec3(.19,.13,.53), night);
      vec3 light = mix(vec3(1.21,.047,.074), vec3(4.7,1.06,.096), crest);
      float lanterns = lamp * night * (.127 + 1.32 * sparkle);
      float morning = (1. - night) * (1. - .85 * soraRealRain);
      vec3 surface = mix(ink, sky, crest) + light * lanterns
        + glints * sparkle * (.24 + .76 * morning);
      outgoingLight = .047 * outgoingLight + surface * (.47 + .53 * natureOpen);
    }
  }
  #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => `${baseKey()}:r26-nature-water-v14`;
  decorateRealGloss(material, 'natureWaterGloss * (1. - .35 * natureWaterLost) * (natureHarbor.z > 0. ? .08 : natureMirror)');
  material.needsUpdate = true;
  return true;
}
