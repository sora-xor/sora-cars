import * as THREE from 'three';
import type { CarModel } from './car';
import { isRealPicture } from './graphics';
import { pavingUniforms } from './paving-joints';
import { carLayerInputs, carsOptions, lampRadiance } from './real/car-layer';
import { REAL_LATE_LAYER } from './real/late';
import { realRoadOptions } from './real/road';
import { REAL_GROUND_GLSL, realGroundNoise, shareRealGroundUniforms } from './real/road-glsl';

/**
 * Wet roads mirror the cars' tail lamps in long red streaks running from
 * each lamp toward the camera, as a light's reflection in wet asphalt does
 * (straight down the screen under the lamp; the user's rain-night target):
 * two soft additive bands on the road per car, strongest at the lamp, as
 * strong as the road is wet. Presentation only; kept apart from the car
 * groups so the pixel-art car stages never take them for bodywork.
 */
/** Refine round 4: WIDTH .4 (was .26), about the lamp cluster's own width, as the repaints draw each car's twin streaks. */
const LAMP = { x: .55, z: -2.02 } as const, WIDTH = .4;
/**
 * Each streak starts this far under the car: from the chase camera the road
 * just behind the bumper shows through the gap under the rear overhang, in
 * the car's shadow, and a streak starting at the bumper line read as floating
 * a hand's width below the car. Starting beneath it, the streak runs out from
 * under the bumper as the concept's do.
 */
const UNDER = .9, LENGTH = 7 + UNDER;
/**
 * Round 22 (cars): a braking car's streaks run this much longer and wider (the car model's `userData.tailLamp`, as the
 * pixel-art lamp drawing reads it); 1, 1 draws every streak alike, as before.
 */
export const tailBrake = { length: 1.3, width: 1.2 };
/**
 * Round 25 (cars, `carTailReflect`): each lamp's reflection keeps the lens's own width (round 24's fine branch capped
 * the whole streak, fringe included, to wetFineWidth cells: from the chase camera every car stood on two red threads
 * running to the frame's edge). A 2-3 cell hot core under the lens, a red shoulder as wide as the lens, broken into
 * ripple patches that let more asphalt through away from the bumper. Per instance (the flat plane's unused height
 * scale carries it): brighter and wider under braking, dimmer behind a smoked lens, and faded out as the rear lens
 * turns away from the camera (from the side or the nose a rear lamp lays no streak toward the viewer).
 */
export const TAIL_REFLECT = {
  /** Rear-lens facing (cosine toward the camera) where the reflection starts / is whole. */
  facing: [.1, .4] as const,
  /** Brightness under braking and behind a smoked lens. */
  braking: 1.3, smoked: .62,
  /** Share of the plane's length the reflection runs: it fades out before the camera. */
  reach: .78,
} as const;
/** The rear lens's facing toward the camera as the reflection's fade (0 hidden .. 1 whole). */
export function tailFacingFade(facing: number): number {
  const [a, b] = TAIL_REFLECT.facing;
  const t = Math.min(Math.max((facing - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

/**
 * Round 26 (the real picture): a tail lamp's reflection's peak radiance (scene-linear), the lamp's own radiance
 * (real/car-layer.ts lampRadiance) times what the film returns (`streakReflect`), softly held under `streakPeak` (a
 * braking lamp brighter, never past deep red into orange-white under the frame's tone map: m3b), times the `streaks`
 * gain; a smoked lens is dimmer. The streak owns the lamps' light on the film (the trace mirrors the lens's
 * finished colour only, cars.lampReflect 0); cars.streakAlpha 1 is PIPELINE's rule instead (x DST_ALPHA). Pure.
 */
/**
 * Round 27: a head lamp's track length over the tail's for a car `distance` metres from the camera (along the road):
 * (distance / cars.headGrow) squared, so a far car's track keeps about its near length on screen (a ground length at d
 * metres spans 1 / d^2 of the view), never reaching within HEAD_CLEAR metres of the camera and never past HEAD_SPAN_MAX
 * (the track is one flat quad in its car's ground plane: longer, it floated over a hill's crest and ran off a hairpin's
 * road); 1 at headGrow 0.
 */
export const HEAD_CLEAR = 4, HEAD_SPAN_MAX = 3.5;
export function realHeadSpan(distance: number, options: Partial<Pick<typeof carsOptions, 'headGrow'>> = carsOptions): number {
  const grow = Number.isFinite(options.headGrow) ? options.headGrow! : 0;
  if (!(distance > 0) || !(grow > 0)) return 1;
  return THREE.MathUtils.clamp((distance / grow) ** 2, 1, Math.max(1, Math.min(HEAD_SPAN_MAX, (distance - HEAD_CLEAR) / LENGTH)));
}
export function realStreakGain(night: number, braking: boolean, smoked: boolean,
  options: Pick<typeof carsOptions, 'lampTail' | 'lampBrake' | 'lampDay' | 'streaks' | 'streakReflect' | 'streakPeak'>
    & Partial<Pick<typeof carsOptions, 'streakDay'>> = carsOptions): number {
  const light = lampRadiance(night, braking ? 1 : 0, options) * Math.max(0, options.streakReflect);
  const peak = Number.isFinite(options.streakPeak) && options.streakPeak > 0 ? options.streakPeak : Infinity;
  const held = peak === Infinity ? light : peak * (1 - Math.exp(-light / peak));
  // Round 27: by day the sky's own light on the film drowns most of a lamp's (cars.streakDay: the share left at noon).
  const n = Number.isFinite(night) ? THREE.MathUtils.clamp(night, 0, 1) : 0;
  const day = Number.isFinite(options.streakDay) ? THREE.MathUtils.clamp(options.streakDay!, 0, 1) : 1;
  return held * Math.max(0, options.streaks) * (smoked ? TAIL_REFLECT.smoked : 1) * THREE.MathUtils.lerp(day, 1, n);
}

/**
 * Round 26 (ROAD's damp road, 47a4e939): the asphalt's own filmed-share curve. A place on the road is filmed where the
 * ground noise's patch channel (A, read at `xz / cell + offset`) plus `lift = gain * smoothstep(from, to, wetness) -
 * drop` passes 0: none to .45, 2% at .55, 17% at .6, 73% at .7, all from .85. The lamp's mirror track is the film's
 * reflection, so it lies on the same patches (tests pin these numbers to road.ts's asphalt shader).
 */
export const ROAD_FILM = { gain: 1.4, from: .4, to: .95, drop: 1.15, cell: 3.1, offset: 9.2 } as const;

/** Round 26: ROAD's film lift at a wetness (the asphalt's `sLift`; -2, no film anywhere, below 1% wet). Pure. */
export function roadFilmLift(wetness: number): number {
  const w = Number.isFinite(wetness) ? wetness : 0;
  return w < .01 ? -2 : ROAD_FILM.gain * THREE.MathUtils.smoothstep(w, ROAD_FILM.from, ROAD_FILM.to) - ROAD_FILM.drop;
}

/** The ground noise's patch channel as a cumulative count (entry k: texels whose byte is at most k), made once. */
let patchCounts: Uint32Array | null = null;
/** Round 26: the share of the road ROAD films at a wetness (its curve over the baked noise's patch channel). */
export function roadFilmedShare(wetness: number): number {
  const lift = roadFilmLift(wetness);
  if (lift <= -1) return 0;
  if (lift >= 0) return 1;
  if (!patchCounts) {
    const data = realGroundNoise().image.data as Uint8Array, counts = new Uint32Array(256);
    for (let i = 3; i < data.length; i += 4) counts[data[i]!]!++;
    for (let k = 1; k < 256; k++) counts[k]! += counts[k - 1]!;
    patchCounts = counts;
  }
  // Filmed where byte / 255 + lift > 0, i.e. byte > -lift * 255.
  const total = patchCounts[255]!, at = Math.floor(-lift * 255);
  return (total - patchCounts[Math.min(255, Math.max(0, at))]!) / total;
}

/**
 * Round 26: how the real lamp reflection follows the road's wetness (0 dry .. 1 soaked), keyed to ROAD's film so the
 * streak and the road agree. `track`: the filmed share (roadFilmedShare); the shader lays the track only on the filmed
 * patches themselves (`lift`, ROAD's curve), so a damp road (wetness .6, a sixth filmed) shows it in a few places and a
 * clear night's dry one (.45 and below) none; `length`: its reach's share, shorter on a damp road; `glow`: the lamp's
 * short red glow on the bare asphalt right behind it (the shader keeps it off the filmed patches; it fades as the film
 * spreads). Pure apart from the noise's one bake.
 */
export function realStreakWet(wetness: number, options: Pick<typeof carsOptions, 'streakGlowDry'> = carsOptions):
  { track: number; length: number; glow: number; lift: number } {
  const track = roadFilmedShare(wetness);
  return { track, length: THREE.MathUtils.lerp(.25, 1, track * track), glow: Math.max(0, options.streakGlowDry) * (1 - track),
    lift: roadFilmLift(wetness) };
}

/** Round 26: the streak tints (instance colour g: 0 red, 1 white; b: the dry glow's share, realStreakGlowShare). */
const TAIL_TINT = new THREE.Color(1, 0, 0), HEAD_TINT = new THREE.Color(1, 1, 1), NO_TINT = new THREE.Color(1, 1, 1);

/** Round 26: a brake lamp's dry glow by day, as a share of its night glow (critique 2 E: faint). */
export const BRAKE_DAY_GLOW = .2;

/**
 * Round 26 (critique 2 E: a red glow sat on dry sunlit asphalt under the cars at tokyo:1:0.9): the share of the dry
 * glow a lamp lays on the asphalt behind it, by the hour (`night` 0 day .. 1 night) and the brake. A lamp's light on
 * dry asphalt shows at night only; by day a brake lamp keeps a faint glow (BRAKE_DAY_GLOW), a tail or head lamp none.
 * Pure.
 */
export function realStreakGlowShare(night: number, braking: boolean): number {
  const n = Number.isFinite(night) ? THREE.MathUtils.clamp(night, 0, 1) : 0;
  return braking ? THREE.MathUtils.lerp(BRAKE_DAY_GLOW, 1, n) : n;
}

/** Round 26: one side's lamp on a car (car-local m, +z the nose): its centre's |x| and height, its face's z, its half width. */
export interface LampMount { readonly x: number; readonly y: number; readonly z: number; readonly halfWidth: number }
/** The detailed AE86's rear red lens and head lamp, for a model whose lamps cannot be measured. */
export const TAIL_MOUNT: LampMount = { x: LAMP.x, y: .75, z: LAMP.z, halfWidth: .17 };
export const HEAD_MOUNT: LampMount = { x: .6, y: .62, z: 2.02, halfWidth: .14 };

/**
 * Round 26 (Codex's m1b review: each lamp a finite source at its real mount, per model): a car's rear red lens and
 * head lamp, measured once from its meshes. Both car kinds name the lens material 'LampCovers' and the rear housing
 * 'TailightFrame' (asset-car.ts, period-cars/model.ts; the pixel-art car stage reads the same names): the rear lens is
 * the lens vertices inside the housing's box, the head lamp those within .35 m of the nose. The AE86's mounts where a
 * model has neither.
 */
export function measureLampMounts(object: THREE.Object3D): { tail: LampMount; head: LampMount } {
  object.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(object.matrixWorld).invert(), toCar = new THREE.Matrix4();
  const housing = new THREE.Box3(), box = new THREE.Box3(), point = new THREE.Vector3();
  const lenses: { mesh: THREE.Mesh; toCar: THREE.Matrix4 }[] = [];
  object.traverse(child => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry?.getAttribute('position')) return;
    const names = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map(material => material?.name ?? '');
    toCar.multiplyMatrices(inverse, mesh.matrixWorld);
    if (names.includes('TailightFrame')) {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      housing.union(box.copy(mesh.geometry.boundingBox!).applyMatrix4(toCar));
    }
    if (names.includes('LampCovers')) lenses.push({ mesh, toCar: toCar.clone() });
  });
  const rear = housing.isEmpty() ? -1 : Math.sign(housing.min.z + housing.max.z) || -1;
  const span = () => ({ inner: Infinity, outer: -Infinity, bottom: Infinity, top: -Infinity, face: -Infinity });
  const tail = span(), head = span();
  let nose = -Infinity;
  const each = (visit: (p: THREE.Vector3) => void) => {
    for (const { mesh, toCar: matrix } of lenses) {
      const position = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < position.count; i++) visit(point.fromBufferAttribute(position, i).applyMatrix4(matrix));
    }
  };
  each(p => { nose = Math.max(nose, -rear * p.z); });
  const grow = (s: ReturnType<typeof span>, p: THREE.Vector3, face: number) => {
    const x = Math.abs(p.x);
    s.inner = Math.min(s.inner, x); s.outer = Math.max(s.outer, x);
    s.bottom = Math.min(s.bottom, p.y); s.top = Math.max(s.top, p.y); s.face = Math.max(s.face, face);
  };
  each(p => {
    if (!housing.isEmpty() && p.z >= housing.min.z - .12 && p.z <= housing.max.z + .12 && p.y >= housing.min.y - .1 && p.y <= housing.max.y + .1) grow(tail, p, rear * p.z);
    else if (-rear * p.z >= nose - .35) grow(head, p, -rear * p.z);
  });
  const mount = (s: ReturnType<typeof span>, sign: number, fallback: LampMount): LampMount =>
    s.outer - s.inner > .05 && s.top - s.bottom > .02
      ? { x: (s.inner + s.outer) / 2, y: (s.bottom + s.top) / 2, z: sign * s.face, halfWidth: (s.outer - s.inner) / 2 } : fallback;
  // Car-local +z is the nose in both car kinds; a model built the other way round still gets its own faces.
  return { tail: mount(tail, rear, TAIL_MOUNT), head: mount(head, -rear, HEAD_MOUNT) };
}

/**
 * Round 26: the tail lamps' glow in the rain (the real picture's late layer, after the pixel cars): a tight soft red
 * halo hugging each lit lens, wider than tall as a lamp is (half sizes in m), how far it sits in front of the lens toward
 * the camera (m, so the car's own depth never hides it), and dark over the lens itself (the drawn cells stay readable).
 * The m2a frame's .6 m halo covered the whole lower rear of the car in red haze.
 */
const GLOW = { width: .34, height: .17, toward: .35 } as const;
const GLOW_VERTEX = /* glsl */ `
varying vec2 vQuad;
varying float vGain;
void main() {
  // A camera-facing quad at the instance's position; its brightness rides in the instance's x scale.
  vGain = length(instanceMatrix[0].xyz);
  vQuad = position.xy * 2.;
  vec4 centre = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.);
  centre.xy += position.xy * vec2(${(GLOW.width * 2).toFixed(3)}, ${(GLOW.height * 2).toFixed(3)});
  gl_Position = projectionMatrix * centre;
}`;
const GLOW_FRAGMENT = /* glsl */ `
varying vec2 vQuad;
varying float vGain;
void main() {
  float r2 = dot(vQuad, vQuad);
  float glow = max(exp(-r2 * 4.) - .7 * exp(-r2 * 14.), 0.) * (1. - smoothstep(.75, 1., r2));
  gl_FragColor = vec4(vec3(1., .05, .03) * vGain * glow, 1.);
}`;
/** Round 26: how far (m) a real streak's plane reaches past its lens's half width on either side (room for the lobe). */
const REAL_SPREAD = .3;

/**
 * Round 26 (after the m3b judgment): the real picture's lamp reflection, smooth (no art cells), as the target draws
 * it: under each lamp a narrow track about the lens wide (the half vector to the camera and to the nearest point of
 * the lens, across the view, `tailLobe.y`), from the car's bottom edge (the plane starts under the car; the car's
 * depth hides that part) a long way down the screen, brightest at the car and fading over `tailShape.z` metres,
 * deep red, hard-edged. ROAD's film breaks it into short sharp dashes: the asphalt's undulations a water film follows
 * (soraRealUndulationSlope, not the rain rings) read along the track's centre line, along the view against
 * `tailLobe.x` (x `tailFilm`), a little across (x `tailShape.y`). `tailShape.w` 1 adds the mirror's own geometry along the view (dark under the bumper, brightest at
 * the lamp's mirror point; m3a), 0 lays the whole track in the mirror. Brightness rides in the plane's height scale
 * (realStreakGain).
 */
const REAL_STREAK = /* glsl */ `{
          vec3 up = normalize(vStreakUp), side = normalize(vStreakSide), axis = cross(side, up);
          vec3 toLens = vStreakLens.xyz - vStreakPos;
          // The track spans tailLobe.z of the lens's width (the target's columns run narrower than the lamps).
          float halfWidth = max(vStreakLens.w * tailLobe.z, .01);
          if (tailFrag.x > .5) {
            // Round 27 (cars.streakFragments): the target's column. A soft column about the lens wide, brightest down its
            // centre and fading down the road, broken into irregular fragments: lumps along it (the film's broad swells,
            // world-anchored on its centre line) and the aggregate's specks (world-anchored grain, smeared along the
            // view so a speck reads square on screen, not a full-width stroke). Where the column is strong the specks
            // merge into a solid hot core; toward its sides and its end they thin out (soft tapering sides). The colour
            // follows the local brightness: deep red, then orange, then a pinkish-white core under the lamp.
            vec3 rel = vStreakPos - vStreakStart;
            // Round 27: a head lamp's track (instance colour g) reaches farther toward the camera, and its quad spans
            // vColor.r of the tail's length (realHeadSpan: the farther its car, the farther down the road).
            float headTrack = 0., span = 1.;
#ifdef USE_COLOR
            headTrack = vColor.g; span = mix(1., max(vColor.r, 1.), headTrack);
#endif
            float past = vStreak.y * ${LENGTH.toFixed(3)} * span - ${UNDER.toFixed(3)}, behind = max(past, 0.);
            float reach = max(tailShape.z * tailWet.y * mix(1., tailHead.x * span, headTrack), .05);
            float fade = exp(-behind / reach) * (1. - smoothstep(.7, 1., vStreak.y));
            float rise = smoothstep(tailGap.x, tailGap.x + tailGap.y, past);
            float u = dot(rel, side) / (max(vStreakLens.w * tailNear.z, .01) * mix(1., tailFrag2.x, smoothstep(0., 2., behind / reach)));
            float column = exp(-u * u * 2.2), scatter = exp(-u * u * .4);
            float foot = max(length(fwidth(vStreakPos)), 1e-4);
            // Lumps: read a little off the centre line, so their ends are ragged, not ovals.
            vec3 line = mix(vStreakStart + axis * dot(rel, axis), vStreakPos, .35);
            float lump = soraRGNoiseTex(line.xz / tailFrag.w + vec2(5.3, -2.1), foot / tailFrag.w).x;
            lump = mix(tailFrag2.y, 1., smoothstep(.32, .6, lump));
            // The specks: the baked noise at the aggregate's size, world-anchored, its maximum along a short segment
            // toward the camera (five taps, tailFrag2.z of a speck long): the ground direction that runs straight down
            // the screen, so a speck reads about square on screen near the car, not a stroke across the track. Filtered
            // by the pixel's narrow side.
            vec2 sp = vStreakPos.xz / tailFrag.y, ray = normalize(vStreakPos.xz - cameraPosition.xz + vec2(1e-5)) * (tailFrag2.z * .25);
            float spFoot = max(min(length(dFdx(vStreakPos)), length(dFdy(vStreakPos))), 1e-4) / tailFrag.y;
            float speck = soraRGNoiseTex(sp, spFoot).x;
            speck = max(speck, max(soraRGNoiseTex(sp + ray, spFoot).x, soraRGNoiseTex(sp - ray, spFoot).x));
            speck = max(speck, max(soraRGNoiseTex(sp + 2. * ray, spFoot).x, soraRGNoiseTex(sp - 2. * ray, spFoot).x));
            // The hot specks: an independent noise, brightest down the column's core.
            float spark = smoothstep(.6, .92, soraRGNoiseTex(sp * .71 + vec2(-13.7, 4.9) + ray * .71, spFoot * .71).w) * column;
            // Brightest right under the lamp (the target's hot core below the bumper).
            float near = 1. + tailNear.x * exp(-behind / max(tailNear.y, .01));
            float level = (column * lump * near + tailFrag2.w * scatter * (.4 + .6 * lump)) * fade * rise;
            float density = clamp(level * tailFrag.z, 0., 1.);
            float lit = smoothstep(1. - density - .06, 1. - density + .02, speck);
            float glint = level * lit * (tailNear.w + .5 * speck + tailHot.z * spark);
            float off = max(abs(dot(rel, side)) - vStreakLens.w, 0.);
            float glow = tailWet.z * exp(-behind / .15) * exp(-off * off * 300.);
#ifdef USE_COLOR
            glow *= vColor.b;
#endif
            float patchFoot = max(length(dFdx(vStreakPos)), length(dFdy(vStreakPos)));
            float patchEdge = .04 + .5 * patchFoot / ${ROAD_FILM.cell.toFixed(1)}, filmed = tailWet.w >= patchEdge ? 1. : tailWet.w <= -1. - patchEdge ? 0.
              : smoothstep(-patchEdge, patchEdge, soraRGNoiseTex(vStreakPos.xz / ${ROAD_FILM.cell.toFixed(1)} + ${ROAD_FILM.offset.toFixed(1)}, patchFoot / ${ROAD_FILM.cell.toFixed(1)}).w + tailWet.w);
            float energy = glint * vStreakGain;
            // Deep red (tailMid.zw), then orange (tailMid.xy) and toward a pinkish white (tailHot.xy) as the radiance climbs
            // past tailHot.w: the hot specks down the core.
            vec3 tint = mix(vec3(1., tailMid.zw), vec3(1., tailMid.xy), smoothstep(tailHot.w * .5, tailHot.w, energy));
            tint = mix(tint, vec3(1., tailHot.xy), smoothstep(tailHot.w, tailHot.w * 2., energy));
            // Round 27: a head lamp's track: warm gold where it is faint, the lamp's warm white, a white-hot core where
            // the specks merge under the lamp (tailHead.y; 0: the even warm white of before).
            vec3 headTint = mix(vec3(1., .9, .75), mix(vec3(1., .74, .44), vec3(1., .9, .75), smoothstep(tailHot.w * .5, tailHot.w, energy)), tailHead.y);
            headTint = mix(headTint, vec3(1., .99, .96), tailHead.y * smoothstep(tailHot.w, tailHot.w * 2.5, energy));
            tint = mix(tint, headTint, headTrack);
            gl_FragColor = vec4(tint * (energy * filmed + vStreakGain * glow * (1. - filmed)) * opacity, 1.);
            return;
          }
          vec3 toward = normalize(toLens + side * clamp(-dot(toLens, side), -halfWidth, halfWidth));
          vec3 halfway = normalize(toward + normalize(cameraPosition - vStreakPos));
          vec2 need = vec2(dot(halfway, axis), dot(halfway, side)) / max(dot(halfway, up), .05);
          // The film's bands fade by the pixel's narrow side times tailShape.x (0: its whole footprint, ROAD's own fade):
          // read along the centre line, each screen row picks one value of the aggregate's grain, so the track breaks
          // into one-row specks and short dashes where ROAD's surface would blur them to a smooth column.
          float footprint = max(length(fwidth(vStreakPos)), 1e-4);
          if (tailShape.x > 0.) footprint = max(min(length(dFdx(vStreakPos)), length(dFdy(vStreakPos))) * tailShape.x, 1e-4);
          // ROAD's film (soraRealUndulationSlope: the undulations a water film follows, not the rain rings) read along
          // the track's centre line (world points: the dashes stay on the road as the track slides over it), a little
          // off it for ragged ends (tailRagged): each row lights or not across the narrow track, so the break-up reads
          // as short horizontal dashes (read at the fragment itself, the zero lines of the film's slope drew diagonal
          // worms through the track). The film as it stands (travel vec2(0.)): the dashes are its finest bands read
          // along the track, which is along the travel, and any travel through ROAD's moving read fades exactly those
          // (m7c with its multi-tap average, m8a with its analytic filter: solid bars); a world-anchored dash in motion
          // is a lamp's reflection in a film that moves, as on a real road.
          vec3 at = mix(vStreakStart + axis * dot(vStreakPos - vStreakStart, axis), vStreakPos, tailRagged);
          vec2 film = soraRealUndulationSlope(at.xz, footprint, vec2(0.)) * tailFilm;
          // Brightest and densest down the track's centre line (the target's columns: a hot core of close specks, fewer
          // and dimmer outward): the film's tolerance there x (1 + tailLobe.w / 2), at the edges x (1 - tailLobe.w / 2).
          float centre = dot(vStreakPos - vStreakStart, side) / halfWidth, core = exp(-centre * centre * 1.5);
          float along = (need.x * tailShape.w + dot(film, axis.xz)) / (tailLobe.x * (1. + tailLobe.w * (core - .5)));
          float across = (need.y + dot(film, side.xz) * tailShape.y) / tailLobe.y;
          float dash = smoothstep(.3, .75, exp(-along * along));
          float lobe = dash * (1. - smoothstep(.5, 1.3, abs(across))) * (.3 + .7 * core);
          float span = 1.;   // (a head lamp's longer quad, realHeadSpan)
#ifdef USE_COLOR
          span = mix(1., max(vColor.r, 1.), vColor.g);
#endif
          float past = vStreak.y * ${LENGTH.toFixed(3)} * span - ${UNDER.toFixed(3)}, behind = max(past, 0.);
          float fade = exp(-behind / max(tailShape.z * tailWet.y * span, .05)) * (1. - smoothstep(.7, 1., vStreak.y));
          // The bumper's own shadow on the film (critique 2 B3): no track under the car and for tailGap.x metres behind
          // the lamp, then it rises over tailGap.y metres: a small dark gap under the bumper, the track's peak below it.
          float rise = smoothstep(tailGap.x, tailGap.x + tailGap.y, past);
          // The lamp's own light on the asphalt right behind it (dry or wet): short and soft, about the lens wide.
          float off = max(abs(dot(vStreakPos - vStreakStart, side)) - vStreakLens.w, 0.);
          // The dry road's short faint glow right behind the lamp: about 15 cm long, a few centimetres past the lens (at 25 cm
          // and 11 cm with .15 of the peak it laid a red pool a metre long and wider than the car at the arcade, v15d).
          float glow = tailWet.z * exp(-behind / .15) * exp(-off * off * 300.);
#ifdef USE_COLOR
          // By the hour and the brake (realStreakGlowShare, instance colour b): none by day unless braking.
          glow *= vColor.b;
#endif
          // ROAD's patches (its asphalt's own curve, ROAD_FILM; tailWet.w its lift): the mirror track lies on the filmed
          // places only, the glow on the bare ones.
          float patchFoot = max(length(dFdx(vStreakPos)), length(dFdy(vStreakPos)));
          float patchEdge = .04 + .5 * patchFoot / ${ROAD_FILM.cell.toFixed(1)}, filmed = tailWet.w >= patchEdge ? 1. : tailWet.w <= -1. - patchEdge ? 0.
            : smoothstep(-patchEdge, patchEdge, soraRGNoiseTex(vStreakPos.xz / ${ROAD_FILM.cell.toFixed(1)} + ${ROAD_FILM.offset.toFixed(1)}, patchFoot / ${ROAD_FILM.cell.toFixed(1)}).w + tailWet.w);
          // Deep red, hotter (a little pinker) in the core (never white: the gain is held under the peak): tailTint's
          // track green and blue, then the core's.
          vec3 tint = mix(vec3(1., tailTint.xy), vec3(1., tailTint.zw), min(tailLobe.w * core * dash, 1.));
#ifdef USE_COLOR
          tint = mix(tint, vec3(1., .9, .75), vColor.g);
#endif
          // Added on the late layer (cars.streakAlpha 1: x DST_ALPHA, the frame's alpha 1 - the receiver's car share).
          gl_FragColor = vec4(tint * vStreakGain * (lobe * fade * rise * filmed + glow * (1. - filmed)) * opacity, 1.);
          return;
        }`;

/**
 * Round 26 (critique 2 B3): the track's start, as the real shader's `rise` (tailGap): 0 under the car and for
 * `streakGap` metres behind the lamp's plane (`past` metres behind it; negative under the car), full `streakRise` metres
 * later. A gap below -UNDER is off: the track from under the car, as before. Pure, for tests.
 */
export function realStreakRise(past: number, options: Pick<typeof carsOptions, 'streakGap' | 'streakRise'> = carsOptions): number {
  const [gap, rise] = realStreakGap(options);
  const t = Math.min(1, Math.max(0, (past - gap) / rise));
  return t * t * (3 - 2 * t);
}

/** The shader's tailGap: the gap (m, -2 when not finite) and the rise (at least a centimetre: smoothstep's edges stay ordered). */
function realStreakGap(options: Pick<typeof carsOptions, 'streakGap' | 'streakRise'>): [number, number] {
  return [Number.isFinite(options.streakGap) ? options.streakGap : -2, Math.max(.01, Number.isFinite(options.streakRise) ? options.streakRise : .01)];
}

type FragmentOptions = Pick<typeof carsOptions, 'streakFragments' | 'streakSpeckSize' | 'streakDensity' | 'streakLump' | 'streakTaper'
  | 'streakLumpFloor' | 'streakStretch' | 'streakScatter' | 'streakMidG' | 'streakMidB' | 'streakHotG' | 'streakHotB' | 'streakHot' | 'streakHotAt' | 'streakNear' | 'streakNearLength' | 'streakDeepG' | 'streakDeepB' | 'streakColumn' | 'streakBase'>;

/**
 * Round 27: the fragmented column's uniforms (REAL_STREAK's tailFrag branch) from the live options, sanitised: `frag`
 * (on, speck size m, density gain, lump size m), `frag2` (the far end's width share, the lumps' floor, the specks'
 * stretch along the view, the scatter's share), `hot` (the hot core's green and blue, its extra light, the radiance it
 * starts at), `mid` (the orange's green and blue) and `near` (the extra light right under the lamp, the metres it fades
 * over). Pure.
 */
export function realStreakFragments(options: FragmentOptions, frag: THREE.Vector4, frag2: THREE.Vector4, hot: THREE.Vector4,
  mid: THREE.Vector4, near: THREE.Vector4): void {
  const v = (value: number, lo: number, hi: number, fallback: number) => Number.isFinite(value) ? THREE.MathUtils.clamp(value, lo, hi) : fallback;
  frag.set(options.streakFragments > 0 ? 1 : 0, v(options.streakSpeckSize, .002, .2, .012), v(options.streakDensity, 0, 8, 1.3),
    v(options.streakLump, .02, 4, .3));
  frag2.set(v(options.streakTaper, .1, 2, .7), v(options.streakLumpFloor, 0, 1, .25), v(options.streakStretch, .25, 12, 3.5),
    v(options.streakScatter, 0, 2, .3));
  hot.set(v(options.streakHotG, 0, 1, .5), v(options.streakHotB, 0, 1, .35), v(options.streakHot, 0, 8, 1), v(options.streakHotAt, .01, 20, 1));
  mid.set(v(options.streakMidG, 0, 1, .2), v(options.streakMidB, 0, 1, .1), v(options.streakDeepG, 0, 1, .05), v(options.streakDeepB, 0, 1, .045));
  near.set(v(options.streakNear, 0, 8, .8), v(options.streakNearLength, .01, 5, .5), v(options.streakColumn, .1, 2, .6), v(options.streakBase, 0, 2, .35));
}

/** The two lamps of a car (no per-frame array). */
const SIDES = [-1, 1] as const;

export class TailStreaks {
  readonly mesh: THREE.InstancedMesh;
  /** Round 26: the tail lamps' glow on the real picture's late layer (a child of `mesh`). */
  readonly glow: THREE.InstancedMesh;
  private readonly glowAt = new THREE.Vector3();
  private readonly glowScale = new THREE.Vector3();
  private readonly noTurn = new THREE.Quaternion();
  private readonly material: THREE.MeshBasicMaterial;
  private readonly matrix = new THREE.Matrix4();
  private readonly lamp = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly reach = new THREE.Vector3(1, 1, 1);
  /** Scene pixels per art cell while the pixel-art renderer draws (0 otherwise): the streak breaks on art-pixel rows. */
  private readonly artCell = { value: 0 };
  /** 1 while the pixel-art renderer paints the wet road (round twenty-one, wetPaint): the streak is drawn in its tones. */
  private readonly paint = { value: 0 };
  private readonly fineWidth = { value: 0 };
  /** Round 25: 1 draws the lens-wide reflection (carTailReflect), 0 the earlier branches exactly. */
  private readonly lookUniform = { value: 0 };
  private readonly rear = new THREE.Vector3();
  private readonly toCamera = new THREE.Vector3();
  private readonly lens = new THREE.Vector3();
  /** Round 26: the real picture's smooth streaks (follows the picture: a race world outlives a switch of picture). */
  private real: boolean;
  private alpha = false;
  /** Round 26: each car's measured lamp mounts (measureLampMounts), once per car group. */
  private readonly mounts = new WeakMap<THREE.Object3D, { tail: LampMount; head: LampMount }>();
  /** Round 26: each real streak's lens (world xyz, projected half width), per instance. */
  private readonly lenses: THREE.InstancedBufferAttribute;
  /** Round 26: one real streak's instance colour (its tint and its dry glow's share). */
  private readonly tint = new THREE.Color();
  private readonly film = { value: 1 };
  private readonly lobe = { value: new THREE.Vector4(1, 1, 1, 0) };
  private readonly shape = { value: new THREE.Vector4(0, 0, 1, 0) };
  private readonly ragged = { value: 0 };
  private readonly wet = { value: new THREE.Vector4(1, 1, 0, 1) };
  private readonly tints = { value: new THREE.Vector4(.015, .009, .094, .027) };
  /** Round 26 (critique 2 B3): where the track starts behind the lamp and the length it rises over (cars.streakGap, streakRise). */
  private readonly gap = { value: new THREE.Vector2(-2, .01) };
  /** Round 27 (cars.streakFragments ...): the fragmented column's switch and shape, its mid and hot tints. */
  private readonly frag = { value: new THREE.Vector4() };
  private readonly frag2 = { value: new THREE.Vector4() };
  private readonly hot = { value: new THREE.Vector4() };
  private readonly mid = { value: new THREE.Vector4() };
  /** Round 27: the column's extra light right under the lamp and the length it fades over (cars.streakNear, streakNearLength). */
  private readonly near = { value: new THREE.Vector4() };
  /** Round 27: a head lamp's track: x its reach over the tail's (cars.headReach), y its hot core's whiteness (cars.headCore). */
  private readonly head = { value: new THREE.Vector2(1, 0) };
  private readonly carUp = new THREE.Vector3();
  private readonly back = new THREE.Vector3();
  private readonly across = new THREE.Vector3();
  private readonly start = new THREE.Vector3();

  constructor(capacity = 16) {
    // Flat on the road, running back from the lamp (uv.y 0 at the lamp, 1 at the far end).
    const geometry = new THREE.PlaneGeometry(WIDTH, LENGTH); geometry.rotateX(-Math.PI / 2); geometry.translate(0, 0, -LENGTH / 2);
    // Round 26: read only by the real picture's program (the other pictures' programs never declare it).
    this.lenses = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2 * 4), 4);
    this.lenses.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('streakLens', this.lenses);
    this.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .035, .03), transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.material.name = 'Wet-road tail lamp streaks';
    // Round 26 (the real picture; update() follows a switch of picture): a light mirrored in wet asphalt as a photograph shows it,
    // smooth HDR radiance on the late layer x the frame's alpha (1 - the receiver's car share: PIPELINE's lamp rule).
    this.real = isRealPicture();
    this.applyPicture();
    this.material.onBeforeCompile = shader => {
      shader.uniforms.tailArtCell = this.artCell;
      shader.uniforms.tailPaint = this.paint;
      shader.uniforms.tailFineWidth = this.fineWidth;
      shader.uniforms.tailLook = this.lookUniform;
      shader.uniforms.tailTravel = pavingUniforms.soraPavingTravel;
      shader.vertexShader = shader.vertexShader.replace('void main() {', `varying vec2 vStreak, vStreakWorld;
varying float vStreakGain;
void main() {
  vStreak = uv;
  // Round 25: the flat plane's height scale is its brightness (braking, smoked lens, facing).
  vStreakGain = length(instanceMatrix[1].xyz);
  vStreakWorld = (modelMatrix * instanceMatrix * vec4(position, 1.)).xz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `uniform float tailArtCell, tailPaint, tailFineWidth, tailLook;
uniform vec2 tailTravel;
varying vec2 vStreak, vStreakWorld;
varying float vStreakGain;
// Cycles per metre. Attenuate each world-space ripple over its art-cell footprint
// and the camera's travel per tick before it can alias into a blinking gap.
float tailRipple(vec2 frequency) {
  float phase = dot(vStreakWorld, frequency);
  float cycles = max(fwidth(phase) * tailArtCell, abs(dot(tailTravel, frequency)));
  return cos(6.2831853 * fract(phase)) * (1. - smoothstep(.12, .48, cycles));
}
void main() {`)
        // A long red streak, as a light mirrored in wet asphalt (the user's concept and the cutscene-style repaint
        // of a race frame): a hot yellow core down its axis near the lamp, saturated red either side, ragged edges
        // row by row and small dark holes through it, more toward the far end; solid out from under the bumper.
        // In pixel art its rows are the art grid's screen rows, and some whole rows go dark: the wet road's ripples
        // break it into horizontal strokes as they break every reflection (refine round 4 waves).
        // Round twenty-one (the painted wet road; Codex's critique named this mesh as the red ladder under each bumper:
        // whole art rows dropped to 12%): with tailPaint the streak is a bell about its axis, hottest at the lamp, in
        // five tones (pink-white core, orange-red, red, deep red, a dark red fringe), broken along ripple bands as the
        // pixel pass breaks every other reflection: bands two or three art rows deep whose stretches (5-12 cells) shift
        // sideways, step in level, crack along their first row or, a share of them, drop to dark road. Art cells on
        // screen, so it holds still under a still car.
        .replace('#include <alphamap_fragment>', /* glsl */ `#include <alphamap_fragment>${this.real ? `
        ${REAL_STREAK}` : ''}
        if (tailLook > .5 && tailPaint > .5 && tailArtCell > 0.) {
          // Round 25 (cars): the lens's own width. Ripple bands on the art grid's screen rows (2-3 rows deep, their
          // stretches 4-10 cells long shifting a cell sideways or dropping to the asphalt), as round 21's; a hot core
          // 2-3 cells wide under the lens near the bumper, a red shoulder across the lens, more of the asphalt showing
          // through farther from the bumper; nothing past TAIL_REFLECT.reach of the plane.
          vec2 art = floor(gl_FragCoord.xy / tailArtCell);
          float wander = fract(sin(floor(art.x / 9.) * 91.7) * 43758.5453), wanderNext = fract(sin((floor(art.x / 9.) + 1.) * 91.7) * 43758.5453);
          float v = art.y / 2.4 + mix(wander, wanderNext, smoothstep(0., 1., fract(art.x / 9.))) * 1.4;
          float band = floor(v);
          float span = mix(4., 10., fract(sin(band * 12.9898) * 43758.5453));
          float stretch = floor((art.x + fract(sin(band * 78.233) * 43758.5453) * span) / span);
          float roll = fract(sin(dot(vec2(band, stretch), vec2(12.9898, 78.233)) + 17.31) * 43758.5453);
          float roll2 = fract(sin(dot(vec2(band, stretch), vec2(39.346, 11.135))) * 43758.5453);
          float cellUv = max(length(vec2(dFdx(vStreak.x), dFdy(vStreak.x))) * tailArtCell, 1e-5);
          float x = abs(vStreak.x - .5 - floor((roll2 - .5) * 3. + .5) * cellUv) * 2.;
          float y = vStreak.y / ${TAIL_REFLECT.reach.toFixed(3)};
          float coreHalf = 2.5 * cellUv;
          float core = (1. - smoothstep(coreHalf, coreHalf + 2. * cellUv, x)) * (1. - smoothstep(.12, .5, y));
          float shoulder = exp(-2.2 * x * x) * (1. - x * x);
          // Away from the bumper more of each band's stretches drop to the asphalt.
          float drop = .18 + .4 * smoothstep(.1, .9, y);
          float gain = roll < drop ? mix(.0, .22, roll / drop) : mix(.72, 1.22, (roll - drop) / (1. - drop));
          if (fract(v) * 2.4 < 1. && roll2 < .4) gain *= .14;
          float level = pow(max(1. - y, 0.), 1.35) * smoothstep(0., .04, vStreak.y) * gain * vStreakGain
            * (.95 * shoulder + .55 * core);
          vec3 tone = vec3(.5, .02, .04) * .3 * smoothstep(.06, .08, level);
          tone = mix(tone, vec3(.78, .03, .04) * .6, smoothstep(.14, .18, level));
          tone = mix(tone, vec3(1., .05, .04), smoothstep(.3, .38, level));
          tone = mix(tone, vec3(1., .16, .07) * 1.5, smoothstep(.56, .68, level));
          tone = mix(tone, vec3(1., .42, .2) * 1.9, smoothstep(.84, 1., level));
          diffuseColor.rgb = tone;
          diffuseColor.a *= step(.06, level);
        } else if (tailFineWidth > 0. && tailPaint > .5 && tailArtCell > 0.) {
          // Cap the road reflection by both the lamp mesh's projected width and
          // its art-cell budget. A distant brake light can stay sub-cell wide.
          float cellUv = max(length(vec2(dFdx(vStreak.x), dFdy(vStreak.x))) * tailArtCell, 1e-6);
          float outer = min(.5, .5 * tailFineWidth * cellUv) * (1. - .25 * vStreak.y);
          float x = abs(vStreak.x - .5);
          float fringe = 1. - smoothstep(max(0., outer - cellUv), outer, x);
          float core = 1. - smoothstep(0., outer, x);
          float ripple = .54 * tailRipple(vec2(1.73, .61)) + .46 * tailRipple(vec2(-.53, 2.11));
          float gap = smoothstep(.26, .70, ripple);
          float along = pow(max(0., 1. - vStreak.y), .8) * smoothstep(0., .04, vStreak.y);
          diffuseColor.rgb = mix(vec3(.65, .012, .025), vec3(2.1, .19, .08), core * along);
          diffuseColor.a *= fringe * along * (1. - .89 * gap);
        } else if (tailPaint > .5 && tailArtCell > 0.) {
          vec2 art = floor(gl_FragCoord.xy / tailArtCell);
          float wander = fract(sin(floor(art.x / 9.) * 91.7) * 43758.5453), wanderNext = fract(sin((floor(art.x / 9.) + 1.) * 91.7) * 43758.5453);
          float v = art.y / 2.6 + mix(wander, wanderNext, smoothstep(0., 1., fract(art.x / 9.))) * 1.4;
          float band = floor(v);
          float span = mix(5., 12., fract(sin(band * 12.9898) * 43758.5453));
          float stretch = floor((art.x + fract(sin(band * 78.233) * 43758.5453) * span) / span);
          float roll = fract(sin(dot(vec2(band, stretch), vec2(12.9898, 78.233)) + 17.31) * 43758.5453);
          float roll2 = fract(sin(dot(vec2(band, stretch), vec2(39.346, 11.135))) * 43758.5453);
          float cellUv = max(abs(dFdx(vStreak.x)), 1e-5) * tailArtCell;
          float x = abs(vStreak.x - .5 - floor((roll2 - .5) * 3. + .5) * cellUv) * 2.;
          float gain = roll < .24 ? mix(.1, .28, roll / .24) : mix(.7, 1.3, (roll - .24) / .76);
          if (fract(v) * 2.6 < 1. && roll2 < .4) gain *= .14;
          float level = pow(max(1. - vStreak.y, 0.), 1.15) * exp(-3. * x * x) * (1. - x * x) * gain * 1.2 * smoothstep(0., .04, vStreak.y);
          // Eased thresholds: with hard steps the tones blinked as the car's own sub-cell motion moved the bell.
          vec3 tone = vec3(.5, .02, .04) * .28 * smoothstep(.06, .08, level);
          tone = mix(tone, vec3(.75, .03, .04) * .55, smoothstep(.14, .18, level));
          tone = mix(tone, vec3(1., .05, .04), smoothstep(.3, .38, level));
          tone = mix(tone, vec3(1., .14, .07) * 1.5, smoothstep(.55, .69, level));
          tone = mix(tone, vec3(1., .3, .2) * 1.8, smoothstep(.86, 1.04, level));
          diffuseColor.rgb = tone;
          diffuseColor.a *= step(.06, level);
        } else {
          float row = tailArtCell > 0. ? floor(gl_FragCoord.y / tailArtCell) : floor(vStreak.y * 40.);
          float sway = fract(sin(row * 12.9898) * 43758.5453) - .5, reach = fract(sin(row * 78.233) * 43758.5453);
          float halfWidth = mix(.32, .5, reach) * (1. - .35 * vStreak.y);
          float x = abs(vStreak.x - .5 - sway * .1);
          float body = smoothstep(halfWidth, halfWidth - .12, x);
          float speck = fract(sin(dot(vec2(row, floor(vStreak.x * 8.)), vec2(12.9898, 78.233))) * 43758.5453);
          body *= speck < .3 * smoothstep(.15, 1., vStreak.y) ? 0. : 1.;
          float ripple = fract(sin(row * 3.17 + 1.3) * 43758.5453);
          if (tailArtCell > 0. && ripple < .18 + .3 * smoothstep(.1, .8, vStreak.y)) body *= .12;
          float core = smoothstep(.15, .04, x) * (1. - smoothstep(0., .65, vStreak.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .72, .3), core * .85);
          diffuseColor.a *= body * (1. - vStreak.y) * 1.3;
        }`);
    };
    {
      // Round 26: the real picture's program only: the fragment's world position, the plane's road normal and its
      // across axis, the lens (instanced streakLens), ROAD's ground slope and the lobe's uniforms.
      const base = this.material.onBeforeCompile;
      this.material.onBeforeCompile = (shader, renderer) => {
        base.call(this.material, shader, renderer);
        if (!this.real) return;
        shareRealGroundUniforms(shader);
        shader.uniforms.tailFilm = this.film;
        shader.uniforms.tailLobe = this.lobe;
        shader.uniforms.tailShape = this.shape;
        shader.uniforms.tailRagged = this.ragged;
        shader.uniforms.tailWet = this.wet;
        shader.uniforms.tailTint = this.tints;
        shader.uniforms.tailGap = this.gap;
        shader.uniforms.tailFrag = this.frag;
        shader.uniforms.tailFrag2 = this.frag2;
        shader.uniforms.tailHot = this.hot;
        shader.uniforms.tailMid = this.mid;
        shader.uniforms.tailNear = this.near;
        shader.uniforms.tailHead = this.head;
        shader.vertexShader = shader.vertexShader.replace('void main() {', `attribute vec4 streakLens;
varying vec3 vStreakPos, vStreakUp, vStreakSide, vStreakStart;
varying vec4 vStreakLens;
void main() {
  mat4 streakFrame = modelMatrix * instanceMatrix;
  vStreakPos = (streakFrame * vec4(position, 1.)).xyz;
  vStreakUp = streakFrame[1].xyz; vStreakSide = streakFrame[0].xyz; vStreakStart = streakFrame[3].xyz;
  vStreakLens = streakLens;`);
        shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${REAL_GROUND_GLSL}
uniform float tailFilm, tailRagged;
uniform vec4 tailLobe;
uniform vec4 tailShape;
uniform vec4 tailWet;
uniform vec4 tailTint;
uniform vec2 tailGap;
uniform vec4 tailFrag, tailFrag2, tailHot;
uniform vec4 tailMid, tailNear;
uniform vec2 tailHead;
varying vec3 vStreakPos, vStreakUp, vStreakSide, vStreakStart;
varying vec4 vStreakLens;
void main() {`);
      };
    }
    this.material.customProgramCacheKey = () => this.real ? 'sora-tail-streaks-v8-real18' : 'sora-tail-streaks-v8';
    // Room for the real picture's head-lamp reflections too (two per car facing the camera); the other pictures keep
    // master's room, whose instance matrices are uploaded every frame (Codex review 3 #12).
    this.mesh = new THREE.InstancedMesh(geometry, this.material, this.real ? capacity * 2 : capacity);
    this.mesh.name = 'Wet-road tail lamp streaks';
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.layers.set(this.real ? REAL_LATE_LAYER : 0);
    // Round 26: the lamps' glow, a child on the real picture's late layer (no other pass draws that layer).
    this.glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      name: 'SORA real tail lamp glow', vertexShader: GLOW_VERTEX, fragmentShader: GLOW_FRAGMENT,
      transparent: true, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    }), capacity);
    this.glow.name = 'SORA real tail lamp glow';
    this.glow.layers.set(REAL_LATE_LAYER);
    this.glow.count = 0; this.glow.frustumCulled = false; this.glow.visible = false;
    this.glow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Only a real world carries it: the warm-up compiles every program in the scene, and the pixel and clean pictures
    // must start with exactly the programs they had before the round (Codex review 1 #11).
    if (this.real) this.mesh.add(this.glow);
  }

  /**
   * Round 26: the real picture adds the smooth HDR streak without touching the frame's alpha; the other pictures keep
   * their additive streak and their programs exactly (a separate program cache key). The streak owns the lamps' light
   * on the film: PIPELINE's rule (x DST_ALPHA, 1 - the receiver's car share, cars.streakAlpha 1) erased it across the
   * car's whole mirror image, the band from the bumper down where the lamps mirror (m3a: the tracks detached from the
   * cars, red pools at the foot of the frame), since the share counts any hit on the car, its bumper and undertray too.
   */
  private applyPicture(): void {
    this.alpha = this.real && carsOptions.streakAlpha > 0;
    if (this.real) Object.assign(this.material, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: this.alpha ? THREE.DstAlphaFactor : THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    else this.material.blending = THREE.AdditiveBlending;
    // PIPELINE's lamp rule: on the late layer, after the reflections, before rain and spray (renderOrder 1 < 2, 20).
    this.mesh?.layers.set(this.real ? REAL_LATE_LAYER : 0);
  }

  /** Scene pixels per art cell while the pixel-art renderer draws, 0 otherwise. */
  setArtCell(pixels: number): void { this.artCell.value = Math.max(0, pixels); }

  /** Whether the pixel-art renderer paints the wet road (PixelArtOptions.wetPaint): the streak takes the painted tones. */
  setPaint(on: boolean): void { this.paint.value = on ? 1 : 0; }

  /** Resolved wetFine width in art cells, or zero to use the earlier painted tail. */
  setFineWidth(cells: number): void { this.fineWidth.value = cells; }

  /** Round 25 (carTailReflect): 1 the lens-wide reflection, faded by facing and lit by brake and lens; 0 as before. */
  setLook(look: number): void { this.lookUniform.value = look > 0 ? 1 : 0; }
  get look(): number { return this.lookUniform.value; }

  /** Round 26: a car's lamp mounts, measured on first sight (measureLampMounts). */
  private mountsOf(group: THREE.Object3D): { tail: LampMount; head: LampMount } {
    let mounts = this.mounts.get(group);
    if (!mounts) { mounts = measureLampMounts(group); this.mounts.set(group, mounts); }
    return mounts;
  }

  /**
   * Round 26: one lamp's reflection (instance `n`), from under the car at its lamp across the car's own road plane
   * (its up: a banked road tilts the plane with it), running toward the camera, wide enough for the lobe round a lens of
   * projected half width `halfWidth`; the lens (this.lens) and its brightness ride per instance. False if not laid.
   */
  private layReal(n: number, car: CarModel, mount: LampMount, side: number, toward: number, gain: number, tint: THREE.Color,
    camera: THREE.Vector3, head = false): boolean {
    const halfWidth = mount.halfWidth * toward;
    this.start.set(side * mount.x, .02, mount.z - Math.sign(mount.z) * UNDER).applyMatrix4(car.group.matrix);
    this.back.subVectors(this.start, camera);
    this.back.addScaledVector(this.carUp, -this.back.dot(this.carUp));
    if (!(gain > 0) || this.back.lengthSq() < 1e-6) return false;
    // Round 27: a head lamp's track spans farther the farther its car (realHeadSpan; its colour r carries the span).
    const span = head ? realHeadSpan(this.back.length()) : 1;
    if (head) tint.r = span;
    this.back.normalize();
    this.across.crossVectors(this.carUp, this.back).multiplyScalar(2 * (halfWidth + REAL_SPREAD) / WIDTH);
    this.matrix.makeBasis(this.across, this.reach.copy(this.carUp).multiplyScalar(gain), this.back.multiplyScalar(span)).setPosition(this.start);
    this.mesh.setMatrixAt(n, this.matrix);
    this.mesh.setColorAt(n, tint);
    this.lenses.setXYZW(n, this.lens.x, this.lens.y, this.lens.z, halfWidth);
    return true;
  }

  /** Round 26: the head lamps' reflections of a car facing the camera (white), from instance `n`; returns the next. */
  private headStreaks(car: CarModel, camera: THREE.Vector3, n: number): number {
    const mount = this.mountsOf(car.group).head;
    this.rear.set(0, 0, 1).applyQuaternion(car.group.quaternion);
    this.carUp.set(0, 1, 0).applyQuaternion(car.group.quaternion);
    // Round 27: by day as faint as the tail lamps' tracks (cars.streakDay).
    const day = Number.isFinite(carsOptions.streakDay) ? THREE.MathUtils.clamp(carsOptions.streakDay, 0, 1) : 1;
    const gain = lampRadiance(carLayerInputs.night, 0) * Math.max(0, carsOptions.lampHead) * Math.max(0, carsOptions.streaks)
      * Math.max(0, carsOptions.streakReflect) * THREE.MathUtils.lerp(day, 1, THREE.MathUtils.clamp(carLayerInputs.night, 0, 1));
    for (const side of SIDES) {
      if (gain <= 0 || n >= this.mesh.instanceMatrix.count) break;
      this.lens.set(side * mount.x, mount.y, mount.z).applyMatrix4(car.group.matrix);
      const fade = tailFacingFade(this.rear.dot(this.toCamera.subVectors(camera, this.lens).projectOnPlane(this.carUp).normalize()));
      this.tint.copy(HEAD_TINT).b = realStreakGlowShare(carLayerInputs.night, false);
      if (fade > 0 && this.layReal(n, car, mount, side, fade, gain * fade, this.tint, camera, true)) n++;
    }
    return n;
  }

  /** Follow the visible cars; `wetness` (0-1) is the road's; each streak points from its lamp toward `camera`. */
  update(cars: readonly CarModel[], wetness: number, camera: THREE.Vector3): void {
    const real = isRealPicture();
    if (real !== this.real || (real && this.alpha !== carsOptions.streakAlpha > 0)) {
      this.real = real; this.applyPicture(); this.material.needsUpdate = true;
      if (real && !this.glow.parent) this.mesh.add(this.glow);
    }
    // Round 26: the real picture lays its streaks at any wetness (a dry road keeps the lamp's short glow behind it;
    // the mirror track follows the wetness through tailWet, realStreakWet).
    this.material.opacity = this.real ? 1 : THREE.MathUtils.clamp((wetness - .3) / .55, 0, 1) * .85;
    let n = 0, g = 0;
    // Round 26: the glow is the lamps' own (wet or dry); the streaks need a wet road.
    if (this.material.opacity > 0 || (this.real && carsOptions.lampGlow > 0)) for (const car of cars) {
      if (!car.group.visible || n + 2 > this.mesh.instanceMatrix.count) continue;
      car.group.updateMatrix();
      for (const side of SIDES) {
        this.lamp.set(side * LAMP.x, .02, LAMP.z + UNDER).applyMatrix4(car.group.matrix);
        // The streak's length runs along its local -Z: turn that toward the camera across the ground.
        this.turn.setFromAxisAngle(this.up, Math.atan2(this.lamp.x - camera.x, this.lamp.z - camera.z));
        const braking = (car.group.userData.tailLamp as { braking?: boolean } | undefined)?.braking === true;
        if (this.real) {
          // Round 26: the lamp at its measured mount; brightness is its real radiance times the wet road's reflectance
          // (the plane's height scale), faded as the lens turns away from the camera.
          const mount = this.mountsOf(car.group).tail;
          this.carUp.set(0, 1, 0).applyQuaternion(car.group.quaternion);
          this.rear.set(0, 0, -1).applyQuaternion(car.group.quaternion);
          this.lens.set(side * mount.x, mount.y, mount.z).applyMatrix4(car.group.matrix);
          const fade = tailFacingFade(this.rear.dot(this.toCamera.subVectors(camera, this.lens).projectOnPlane(this.carUp).normalize()));
          const smoked = (car.group.userData.tailLamp as { smoked?: boolean } | undefined)?.smoked === true;
          const glow = lampRadiance(carLayerInputs.night, braking ? 1 : 0) * Math.max(0, carsOptions.lampGlow) * fade
            * (smoked ? TAIL_REFLECT.smoked : 1);
          if (glow > 0 && g < this.glow.instanceMatrix.count) {
            this.glowAt.copy(this.lens).addScaledVector(this.toCamera.subVectors(camera, this.lens).normalize(), GLOW.toward);
            this.glow.setMatrixAt(g++, this.matrix.compose(this.glowAt, this.noTurn, this.glowScale.set(glow, 1, 1)));
          }
          const gain = realStreakGain(carLayerInputs.night, braking, smoked, carsOptions);
          this.tint.copy(TAIL_TINT).b = realStreakGlowShare(carLayerInputs.night, braking);
          if (fade > 0 && this.layReal(n, car, mount, side, fade, gain * fade, this.tint, camera)) n++;
          continue;
        }
        if (this.lookUniform.value > 0) {
          // Round 25: the rear lens's facing toward the camera fades the reflection; its brightness rides in the
          // flat plane's height scale (braking, a smoked lens).
          this.rear.set(0, 0, -1).applyQuaternion(car.group.quaternion);
          const facing = this.rear.dot(this.toCamera.subVectors(camera, this.lamp).setY(0).normalize());
          const fade = tailFacingFade(facing);
          if (fade <= 0) continue;
          const gain = (braking ? TAIL_REFLECT.braking : 1) * ((car.group.userData.tailLamp as { smoked?: boolean } | undefined)?.smoked === true ? TAIL_REFLECT.smoked : 1);
          this.reach.set((braking ? tailBrake.width : 1) * fade, gain, (braking ? tailBrake.length : 1) * fade);
          this.mesh.setMatrixAt(n++, this.matrix.compose(this.lamp, this.turn, this.reach));
          continue;
        }
        this.mesh.setMatrixAt(n++, this.matrix.compose(this.lamp, this.turn, braking ? this.reach.set(tailBrake.width, 1, tailBrake.length) : this.one));
      }
      // Round 26: a car facing the camera lays its head lamps' white reflections on the wet road the same way.
      if (this.real && this.material.opacity > 0 && carsOptions.lampHead > 0) n = this.headStreaks(car, camera, n);
    }
    this.mesh.count = this.material.opacity > 0 ? n : 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) {
      // After a switch of picture the other pictures' streaks take no tint (their diffuse is multiplied by it).
      if (!this.real) for (let i = 0; i < n; i++) this.mesh.setColorAt(i, NO_TINT);
      this.mesh.instanceColor.needsUpdate = true;
    }
    if (this.real) {
      this.lenses.needsUpdate = true;
      this.film.value = Math.max(0, carsOptions.streakFilm);
      this.lobe.value.set(Math.max(1e-3, carsOptions.streakAlong), Math.max(1e-3, carsOptions.streakAcross),
        THREE.MathUtils.clamp(carsOptions.streakWidth, .1, 1), THREE.MathUtils.clamp(carsOptions.streakCore, 0, 1.5));
      this.ragged.value = THREE.MathUtils.clamp(carsOptions.streakRagged, 0, 1);
      // ROAD's film is the wetness times its film option (the asphalt's sWet).
      const wet = realStreakWet(wetness * realRoadOptions().film, carsOptions);
      this.wet.value.set(wet.track, wet.length, wet.glow, wet.lift);
      this.shape.value.set(Math.max(0, carsOptions.streakSpeck), Math.max(0, carsOptions.streakFilmAcross), Math.max(.05, carsOptions.streakLength),
        THREE.MathUtils.clamp(carsOptions.streakMirror, 0, 1));
      const tint = (v: number) => THREE.MathUtils.clamp(Number.isFinite(v) ? v : 0, 0, 1);
      this.tints.value.set(tint(carsOptions.streakTintG), tint(carsOptions.streakTintB), tint(carsOptions.streakCoreG), tint(carsOptions.streakCoreB));
      // Below -UNDER the gap is off (realStreakRise).
      this.gap.value.set(...realStreakGap(carsOptions));
      realStreakFragments(carsOptions, this.frag.value, this.frag2.value, this.hot.value, this.mid.value, this.near.value);
      this.head.value.set(Math.max(.1, Number.isFinite(carsOptions.headReach) ? carsOptions.headReach : 1),
        THREE.MathUtils.clamp(Number.isFinite(carsOptions.headCore) ? carsOptions.headCore : 0, 0, 1));
    }
    this.glow.count = g; this.glow.visible = this.real && g > 0;
    if (g > 0) this.glow.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.glow.geometry.dispose(); (this.glow.material as THREE.Material).dispose(); this.glow.dispose();
    this.mesh.geometry.dispose(); this.material.dispose(); this.mesh.dispose();
  }
}
