import * as THREE from 'three';
import { PAPER_LIGHT, type CityMeshBuilder, type Vec3 } from './geometry';
import { CANAL_COPING, canalDistance, deckOrTaper, hashInts, periodCityPlantingClear, periodCityReach, poseAt, seeded, type PeriodCityLayout, type PeriodDistrict,
  type PeriodSide } from './layout';
import { anyNobori, guideIndex, IROHA, neonPrint, NEON_COUNTS, noboriIndex, printSlice, signPrint, SIGN_REGIONS, SORA_BOARDS, SORA_NOBORI } from './signs';
import { FLORA_KIND } from './flora';
import { roadPlantingClear } from './planting';
import { nikkoFrontage } from './yasukawa-plan';
import { daiyaRoadside } from './daiya-plan';
import { hakoneRoadside } from './hakone-roadside';
import { approachAt, fixtureStation, onMountainDeck } from './fixtures';
import { buildRoadStructures } from './road-structures';
import { irohaParapet, mountainCoping, mountainRocks, wallDrain } from './mountain-walls';
import { buildCurveMirror } from './curve-mirror';
import { steelFootbridge } from './footbridge';
import { lineGear } from './line-gear';
import { markUtilityCable } from './wires';
import { crossingSignals } from './crossing-signals';
import { onBusApron } from './iroha-sites';
import { isRealPicture } from '../graphics';
import { STREET_LAMP } from '../world-gi';
import { realLitterAcross } from '../real/nature-litter';
import { autumnCrown, irohazakaCanopy, irohazakaStand, irohazakaVerge, irohazakaVista } from '../period-planting';

/**
 * The street itself, as 1980s Japan furnished it: zebra crossings under
 * horizontal signals, blue steel footbridges (歩道橋) with their name plates,
 * blue overhead guide signs, and the shopping-street lamps (商店街) of Kanda,
 * Hakone and Nikko with their globes and banners. Each item is built in a
 * route frame at its progress: local +X left across the road, +Z forward.
 */
const TOWN: ReadonlySet<PeriodDistrict> = new Set(['kanda', 'residential', 'town', 'office', 'government', 'onsen', 'nikko', 'harbour']);
const SHOPPING: ReadonlySet<PeriodDistrict> = new Set(['kanda', 'town', 'onsen', 'nikko']);
/** Streets that string SORA's cloth banners across the road between their pavements. */
const BANNERED: ReadonlySet<PeriodDistrict> = new Set(['kanda', 'town', 'onsen', 'nikko', 'residential', 'office', 'harbour']);
/** Pedestrians cross to the palace moats, parks and the shrine too, never into forest or the harbour water. */
const CROSSABLE: ReadonlySet<PeriodDistrict> = new Set([...TOWN, 'moat', 'park', 'shrine', 'temple', 'pond']);
/** Spacing of the candidate stations for lamps and crossings. */
const STATION = 8;
const INN_LAMP_OFFSET = 1.94;
/**
 * Streets strung with utility poles and overhead wires (電柱と電線), as every cutscene street is: the shopping
 * streets, backstreets and towns (Marunouchi's and Kasumigaseki's lines ran underground).
 */
const POLED: ReadonlySet<PeriodDistrict> = new Set(['kanda', 'residential', 'town', 'onsen', 'nikko', 'harbour', 'freight-yard']);
/** A pole every POLE_STATIONS stations on each side (the two sides offset by half that), standing at the kerb. */
const POLE_STATIONS = 4, POLE_KERB = .55;

/** The two open mountain approaches use the unwrapped lamp grid. Slide a
 * conflicting planting along the kerb, retaining the original station's seed. */
export const APPROACH_LAMP_GAP = 2;
export function approachPlantStation(p: number): number {
  const lamp = Math.round(p / STREET_LAMP.spacing) * STREET_LAMP.spacing;
  return Math.abs(p - lamp) < APPROACH_LAMP_GAP ? lamp + (p < lamp ? -APPROACH_LAMP_GAP : APPROACH_LAMP_GAP) : p;
}

function routeFrame(b: CityMeshBuilder, layout: PeriodCityLayout, p: number): number {
  const at = poseAt(layout.course, p);
  b.frame(at.x, at.y, at.z, at.heading);
  return at.width;
}
/** Progress distance on the course (wrapping on circuits). */
function apart(layout: PeriodCityLayout, a: number, b: number): number {
  const { course } = layout;
  if (!course.circuit) return Math.abs(a - b);
  const d = ((a - b) % course.length + course.length) % course.length;
  return Math.min(d, course.length - d);
}
/** Whether the road runs straight and clear of landmarks, rivers and footbridges around `p`. */
function openStraight(layout: PeriodCityLayout, p: number): boolean {
  const before = poseAt(layout.course, p - 25).heading, after = poseAt(layout.course, p + 25).heading;
  if (Math.abs(Math.atan2(Math.sin(after - before), Math.cos(after - before))) > .12) return false;
  // (A building that took over an ordinary street's lots leaves that street its crossings.)
  return layout.landmarks.every(l => l.replaces || apart(layout, l.p, p) > l.length / 2 + 6)
    && layout.crossings.every(c => apart(layout, c.p, p) > 45) && layout.street.footbridges.every(f => apart(layout, f, p) > 40)
    && (layout.street.arches ?? []).every(a => a.kind === 'heian-torii' || apart(layout, a.p, p) > 30);
}
/** A station's crossing draw, uniform in [0, 1). */
const draw = (k: number) => seeded(hashInts(k, 41))();
/** Crossings stand at least 120 m apart: a station wins only against its neighbours' draws (chunk-independent). */
function crossingStation(k: number): boolean {
  const own = draw(k);
  if (own >= .035) return false;
  for (let j = k - 15; j <= k + 15; j++) if (j !== k && draw(j) < Math.min(.035, own)) return false;
  return true;
}
/** Street banners hang at least 120 m apart, chunk-independent like the crossings. */
const bannerDraw = (k: number) => seeded(hashInts(k, 43))();
function bannerStation(k: number): boolean {
  const own = bannerDraw(k);
  if (own >= .14) return false;
  for (let j = k - 15; j <= k + 15; j++) if (j !== k && bannerDraw(j) < Math.min(.14, own)) return false;
  return true;
}
/** No pole on the quay edge or out in the woods. */
const UNSTRUNG: ReadonlySet<PeriodDistrict> = new Set(['quay', 'forest', 'rural']);
const inCourse = (layout: PeriodCityLayout, p: number) => layout.course.circuit
  ? p >= 0 && p < layout.course.length : p >= layout.course.poses[0]!.p && p <= layout.course.poses.at(-1)!.p;
const crossingCache = new WeakMap<PeriodCityLayout, readonly number[]>();
/** Every zebra crossing's progress on the course, ascending (deterministic, chunk-independent). */
export function streetCrossings(layout: PeriodCityLayout): readonly number[] {
  const cached = crossingCache.get(layout); if (cached) return cached;
  const { course } = layout, list: number[] = [];
  const first = course.circuit ? 0 : Math.ceil(course.poses[0]!.p / STATION), last = course.circuit ? course.length : course.poses.at(-1)!.p;
  for (let k = first; k * STATION < last; k++) {
    const p = k * STATION;
    if (!inCourse(layout, p)) continue;
    const right = layout.districtAt(p, -1), left = layout.districtAt(p, 1);
    if ((layout.street.nikkoStations || layout.street.hakone1986)
      && (approachAt(layout.landmarks, p + 2, -1, 4) || approachAt(layout.landmarks, p + 2, 1, 4))) continue;
    if (layout.railApproaches.some(a => Math.abs(a.p - p - 2) < 13)) continue;
    if (layout.street.approaches && (approachAt(layout.street.approaches, p + 2, -1, 4)
      || approachAt(layout.street.approaches, p + 2, 1, 4) || onMountainDeck(layout.crossings, p + 2))) continue;
    if ((TOWN.has(right) || TOWN.has(left)) && CROSSABLE.has(right) && CROSSABLE.has(left) && crossingStation(k) && openStraight(layout, p)) list.push(p);
  }
  crossingCache.set(layout, list);
  return list;
}

/** Zebra stripes and stop lines across the road, signals on arms facing the approach. */
function crossing(b: CityMeshBuilder, w: number): void {
  // The real picture paints the crossing into the asphalt (real/road.ts); the others lay these flats on it.
  if (isRealPicture()) return crossingSignals(b, w);
  b.colour.set('#e4e0d6');
  for (let x = -w + .3; x < w - .3; x += .9) b.flat('wall', x, x + .45, 0, 4, .017);
  b.flat('wall', -w, w, -2.2, -1.75, .017); b.flat('wall', -w, w, 5.75, 6.2, .017);
  for (const side of [-1, 1] as const) {
    const px = side * (w + 1), reach = side < 0 ? 4.2 : 2.6;
    b.colour.set('#5a5c60'); b.cylinder('metal', px, 0, -1.2, .1, 5.8, 8);
    b.box('metal', Math.min(px, px - side * reach), Math.max(px, px - side * reach), 5.3, 5.45, -1.27, -1.13, 'b');
    // The horizontal head: green, amber, red from the driver's left; the race runs on green.
    const hx = px - side * reach;
    b.colour.set('#3a3c40'); b.box('metal', hx - .7, hx + .7, 4.9, 5.35, -1.35, -1.05, 'b');
    const lamps: readonly (readonly [number, string])[] = [[.42, '#3cf0a0'], [0, '#4a3a18'], [-.42, '#40141a']];
    for (const [dx, colour] of lamps) { b.colour.set(colour); b.front('lamp', hx + dx - .16, hx + dx + .16, 4.96, 5.28, -1.36); }
    b.colour.set('#2a2c30'); b.box('metal', hx - .72, hx + .72, 5.35, 5.42, -1.55, -1.05, 'b');
  }
}

function plainFootbridge(b: CityMeshBuilder, w: number, span: number, deck: number): void {
  const steel = '#3f6f7a';
  b.colour.set(steel);
  b.box('metal', -span, span, deck, deck + .55, -1.3, 1.3, '');
  for (const z of [-1.3, 1.22]) b.box('metal', -span, span, deck + .55, deck + 1.65, z, z + .08, 'b');
  b.colour.set('#2e5560');
  for (const z of [-1.32, 1.24]) b.box('metal', -span, span, deck + 1.6, deck + 1.68, z - .02, z + .1, 'b');
  for (const side of [-1, 1] as const) {
    const x = side * (w + 2.6);
    b.colour.set(steel);
    for (const z of [-1, 1]) b.box('metal', x - .14, x + .14, 0, deck, z - .14, z + .14, 'b');
    // The stair runs back along the pavement to the next landing.
    b.face('metal', [[x - .7, deck, 1.3], [x + .7, deck, 1.3], [x + .7, 0, 11.3], [x - .7, 0, 11.3]], [0, .9, -.45]);
    b.face('metal', [[x - .7, deck - .25, 1.3], [x + .7, deck - .25, 1.3], [x + .7, -.25, 11.3], [x - .7, -.25, 11.3]], [0, -.9, .45]);
    for (const dx of [-.72, .64]) b.face('metal', [[x + dx, deck, 1.3], [x + dx + .08, deck, 1.3], [x + dx + .08, 1, 11.3], [x + dx, 1, 11.3]], [side, 0, 0]);
    for (const dx of [-.72, .64]) b.face('metal', [[x + dx, deck + 1, 1.3], [x + dx, deck, 1.3], [x + dx, 0, 11.3], [x + dx, 1, 11.3]], [dx < 0 ? -1 : 1, 0, 0]);
  }
}

/** A blue steel footbridge over the road, stairs down each pavement, its place-name plate toward the approach. */
function footbridge(b: CityMeshBuilder, layout: PeriodCityLayout, p: number, place: number): void {
  const w = routeFrame(b, layout, p), span = w + 3.2, deck = 5.1, real = isRealPicture();
  if (real) {
    steelFootbridge(b, layout.course, p, span, deck);
    if (b.bridgeModel?.(span, p, place)) return;
  } else plainFootbridge(b, w, span, deck);
  b.print = printSlice(signPrint('guide', place), .52, .98); b.colour.set('#f0f0f0');
  b.front('sign', -2.6, 2.6, deck + .02, deck + .53, -1.32);
  // SORA's boards on the railing either side of the plate.
  for (const s of [-1, 1]) {
    const cx = s * Math.min(span - 1.4, 5.2);
    // The open pickets expose the backs of the panels from the stairs.
    b.colour.set('#2a2c30'); b.box('metal', cx - 1.16, cx + 1.16, deck + .5, deck + 1.66, -1.38, -1.3, real ? '' : 'bk');
    b.print = signPrint('board', SORA_BOARDS[s < 0 ? 0 : SORA_BOARDS.length - 1]!); b.colour.set('#ffffff');
    b.front('sign', cx - 1.1, cx + 1.1, deck + .55, deck + 1.6, -1.39);
  }
}

/** A blue guide sign hung from an arm over the approaching lanes. */
function guide(b: CityMeshBuilder, w: number, sign: number): void {
  const px = -(w + 1.2);
  if (b.guideModel && isRealPicture()) return b.guideModel(px, sign);
  b.colour.set('#7a7e84'); b.cylinder('metal', px, 0, 0, .16, 6.4, 10);
  b.box('metal', px, px + 6, 6, 6.25, -.12, .12, 'b');
  b.colour.set('#5a5e64'); b.box('metal', px + 1, px + 5.4, 3.8, 5.95, 0, .12, 'b');
  b.print = signPrint('guide', sign); b.colour.set('#ffffff');
  b.front('sign', px + 1.05, px + 5.35, 3.85, 5.9, -.02);
}

/** Lake Chūzenji, on the uphill approach to the gate. A short arm over
 * the kerb keeps the middle of the street open to the eastern saddle. */
function stationGuide(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  // The advance board just before the Tōbu approach stands between the
  // 224 and 232 m fixtures. Its face clears the lower service cable.
  const uphill = 228;
  if (layout.street.nikkoStations && b.guideModel && isRealPicture() &&
      from <= uphill && uphill < to && inCourse(layout, uphill)) {
    b.guideModel(-routeFrame(b, layout, uphill) - .78, guideIndex('中禅寺湖'));
  }
  const p = -1.85;
  if (p < from || p >= to || !layout.street.nikkoStations || !isRealPicture()) return;
  const pole = -routeFrame(b, layout, p) - 1.13, left = pole + .32, right = left + 3.24;
  const print = b.print;
  b.tint('#686570').cylinder('metal', pole, 0, 0, .137, 5.96, 12);
  b.tint('#504756').cylinder('metal', pole, 0, 0, .186, .38, 12);
  for (const y of [5, 5.62]) {
    b.tint('#b4a493').cylinder('metal', pole, y - .13, 0, .18, .26, 12);
    b.tint('#79717a').box('metal', pole, right - .11, y - .077, y + .077, -.095, .095, 'b');
  }
  b.tint('#332e3c').box('metal', left, right, 4.79, 5.82, -.21, -.11, 'b');
  b.tint('#aa998e').box('metal', left, right, 4.76, 4.82, -.28, -.06, 'b');
  for (const x of [left + .36, right - .36]) {
    b.box('metal', x - .073, x + .073, 4.84, 5.77, -.11, .12, '');
  }
  b.print = printSlice(signPrint('guide', guideIndex('中禅寺湖')), .5, 1);
  b.tint('#ffffff').front('sign', left + .02, right - .02, 4.82, 5.8, -.22);
  // Close the white keyline where the lower destination was cropped away.
  b.tint('#eee6e2').front('metal', left + .09, right - .09, 4.835, 4.862, -.227);
  b.print = print;
}

/** A cloth banner (横断幕) strung across the street between two poles, SORA's emblem in its centre. */
function streetBanner(b: CityMeshBuilder, w: number, index: number, phase: number): void {
  const px = w + 1.45, top = 7.4, half = Math.min(5.2, w - .4), y1 = top - .55, y0 = y1 - half / 4;
  b.colour.set('#5a5650');
  for (const s of [-1, 1]) b.cylinder('metal', s * px, 0, 0, .1, top, 8);
  b.colour.set('#2a2826');
  b.box('metal', -px, px, top - .36, top - .32, -.02, .02, 'b');
  for (const s of [-1, 1]) b.box('metal', s * half - .015, s * half + .015, y1, top - .34, -.015, .015, 'b');
  b.print = neonPrint('banner', index); b.colour.setRGB(phase, .7, 2);
  b.front('flag', -half, half, y0, y1, 0, -1);
}

/** Points (route-frame local x, height) where a pole's wires hang: the crossarm's three, then the cable below. */
const WIRE_POINTS: readonly (readonly [number, number])[] = [[-.6, 8.62], [0, 8.62], [.6, 8.62], [.18, 6.9]];
/** The telephone and cable-TV lines lower on the poles of the autumn routes' towns, as the cutscenes and their repaints
 * string five or six wires over every street. */
const LOW_CABLES: readonly (readonly [number, number])[] = [[-.2, 5.6], [.22, 5.1]];
/** Whether a pole stands at station k on `side` (chunk-independent). */
function poleAt(layout: PeriodCityLayout, k: number, side: PeriodSide): boolean {
  if (((k + (side > 0 ? 0 : POLE_STATIONS / 2)) % POLE_STATIONS + POLE_STATIONS) % POLE_STATIONS !== 0) return false;
  const p = k * STATION;
  if (!inCourse(layout, p)) return false;
  if (!POLED.has(layout.districtAt(p, side)) && !innWalk(layout, p, side)) return false;
  if (fixtureStation(p, side, [], layout.crossings, layout.landmarks) === null || approachAt(layout.railApproaches, p, side, .75)) return false;
  if (layout.street.approaches && approachAt(layout.street.approaches, p, side, .75)) return false;
  // A landmark keeps its own side's kerb clear only where its front comes near the road (a moat wall, a gate); across
  // the street and before a set-back hall (Kudan Kaikan) the poles stand as usual.
  return streetCrossings(layout).every(c => apart(layout, c, p) > 10) && layout.street.footbridges.every(f => apart(layout, f, p) > 12)
    && layout.street.guides.every(g => apart(layout, g.p, p) > 10)
    && layout.landmarks.every(l => l.side !== side || l.clearance > 2 || apart(layout, l.p, p) > l.length / 2 + 4);
}

/** Space for a fitting below a road lamp. Keep clear of the shop lamps
 * and banner posts, including the offset lanterns on the riverside walk.
 * On autumn streets the sagging telephone lines share this height. */
export function lampFittingClear(layout: PeriodCityLayout, p: number, side: PeriodSide): boolean {
  const nearest = Math.round(p / STATION) * STATION;
  if (Math.abs(p - nearest) < 1.5 || (innWalk(layout, nearest, side) && Math.abs(p - nearest - INN_LAMP_OFFSET) < 1.5)) return false;
  if (!layout.street.autumn) return true;
  // buildStreet only strings a span if both of its poles are present.
  const phase = side > 0 ? 0 : POLE_STATIONS / 2;
  const k = Math.floor((p / STATION - phase) / POLE_STATIONS) * POLE_STATIONS + phase;
  return !poleAt(layout, k, side) || !poleAt(layout, k + POLE_STATIONS, side);
}
/** Keep the post and both wire runs behind the Daiya's stone rail and projecting flower baskets. */
function polePosition(layout: PeriodCityLayout, k: number, side: PeriodSide) {
  const station = k * STATION;
  const walk = layout.street.riverside === 'nikko' && innWalk(layout, station, side);
  // At 176 m both rows meet. Stagger the shaft so the lamp base still fits on the narrow walk.
  const p = walk && station % STREET_LAMP.spacing === 0 ? station - 1 : station;
  const at = poseAt(layout.course, p);
  return { p, at, x: side * (at.width + (walk ? 1.59 : POLE_KERB)) };
}
/**
 * A concrete utility pole at the kerb: its shaft, the crossarm with its insulators, a transformer can on some, and a
 * number plate at eye height (route-frame local x).
 */
function utilityPole(b: CityMeshBuilder, x: number, side: PeriodSide, roll: number): void {
  if (roll < .35 && b.transformerModel) {
    b.transformerModel(x);
    return;
  }
  b.colour.set('#8c8b86'); b.cylinder('stone', x, 0, 0, .15, 9.4, 8);
  b.colour.set('#34343a'); b.box('metal', x - .8, x + .8, 8.5, 8.62, -.05, .05);
  b.box('metal', x - .03, x + .03, 7.9, 8.5, -.03, .03, 'b');
  b.colour.set('#d6d2c6');
  for (const [dx] of WIRE_POINTS.slice(0, 3)) b.box('metal', x + dx - .04, x + dx + .04, 8.62, 8.74, -.04, .04, 'b');
  if (roll < .35) {
    b.colour.set('#7c807c'); b.cylinder('metal', x - side * .38, 6.55, 0, .24, .9, 8);
    b.colour.set('#34343a'); b.box('metal', x - side * .38 - .05, x - side * .05, 6.9, 6.96, -.03, .03);
  }
  b.colour.set('#e8e6dc'); b.box('metal', x - .155, x + .155, 2.4, 2.75, -.02, .02);
}
/** A pair of folded enamel plates, strapped to the existing concrete post.
 * Frame the emblem and name on the board sheet. The original lettering
 * faces the traffic on each side, without mirroring the reverse. */
function clubMarker(b: CityMeshBuilder, x: number, index: number): void {
  const saved = b.print;
  const [u, v, s, t] = signPrint('board', SORA_BOARDS[index % 2]!);
  b.print = [u + (s - u) * .305, v, s - (s - u) * .305, t];
  for (const y of [2.64, 3.16]) {
    b.tint(0x55534e).box('metal', x - .086, x + .086, y - .03, y + .03, -.236, .236, 'fk');
  }
  for (const face of [-1, 1] as const) {
    const z = .25 * face;
    b.tint(0x852323).box('metal', x - .333, x + .333, 2.48, 3.32, z - .018, z + .018, face < 0 ? 'f' : 'k');
    b.tint(0xdad5ca).front('sign', x - .32, x + .32, 2.49, 3.31, z + .019 * face, face);
  }
  b.print = saved;
}
/**
 * The autumn towns' extras on a pole: clamps for the low cables, and on about a third of the poles a crime-prevention
 * light (防犯灯) on a short arm over the kerb, lit after dark, as the Nanokamachi repaint hangs one on its pole.
 */
function poleExtras(b: CityMeshBuilder, x: number, side: PeriodSide, lamp: boolean): void {
  b.colour.set('#34343a');
  if (!isRealPicture()) for (const [dx, y] of LOW_CABLES) b.box('metal', x + dx - .05, x + dx + .05, y - .06, y + .06, -.06, .06, 'b');
  if (!lamp) return;
  const end = x - side * .75;
  b.box('metal', Math.min(x, end), Math.max(x, end), 4.92, 4.98, -.03, .03, 'b');
  b.box('metal', end - .03, end + .03, 4.75, 4.98, -.03, .03, 'b');
  b.colour.setRGB(2, 1.85, 1.5); b.box('lamp', end - .2, end + .2, 4.62, 4.75, -.07, .07);
  b.beacon(end, 4.66, 0, 1.6, 1.45, 1.15, .3);
}
/**
 * A wire hung from a to b (chunk-local coordinates), sagging `sag` at its middle: eight straight segments for the
 * chunk's screen-space wire lines (wires.ts), which keep about an art pixel wide at every distance.
 */
function wire(b: CityMeshBuilder, a: Vec3, c: Vec3, sag: number): void {
  const segments = 8;
  const point = (t: number): Vec3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (c[2] - a[2]) * t];
  if (isRealPicture()) markUtilityCable(b.wires, segments, sag < .8 ? .017 : .031);
  for (let i = 0; i < segments; i++) b.wires.push(...point(i / segments), ...point((i + 1) / segments));
}
/** Where a pole's wire point lies, in chunk-local coordinates (the builder's frame is left at that pole). */
const wireAnchor = new THREE.Vector3();
function wireEnd(b: CityMeshBuilder, layout: PeriodCityLayout, p: number, x: number, point: readonly [number, number]): Vec3 {
  routeFrame(b, layout, p);
  const at = b.world(wireAnchor.set(x + point[0], point[1], 0));
  return [at.x - b.originX, at.y, at.z - b.originZ];
}

function timberLantern(b: CityMeshBuilder, x: number): void {
  b.colour.set('#42333c');
  b.box('metal', x - .09, x + .09, 0, 4.36, -.09, .09);
  b.box('metal', x - .17, x + .17, 0, .62, -.17, .17);
  b.box('metal', x - .63, x + .63, 4.12, 4.24, -.07, .07);
  for (const dx of [-.57, .57]) {
    const a = x + dx;
    b.colour.setRGB(1.92, .89, .285);
    b.paperLight(PAPER_LIGHT.andon, () => b.box('lamp', a - .248, a + .248, 3.59, 4.14, -.25, .25, 't'));
    b.beacon(a, 3.88, 0, 2.6, 1.04, .31, .52);
    b.colour.set('#432827');
    for (const h of [3.52, 4.13]) b.box('metal', a - .29, a + .29, h, h + .085, -.29, .29);
    for (const d of [-.248, .248]) b.box('metal', a + d - .022, a + d + .022, 3.56, 4.18, -.28, -.2, 'bt');
  }
}

const spaFlags = ['ゆ', 'みやげ', '温泉', '甘酒', 'コーヒー', '甘味処'].map(noboriIndex);
const nikkoFlags = ['湯波', 'みやげ', '団子', '酒', '甘味処', 'コーヒー'].map(noboriIndex);
const kandaFlags = ['大売出し', 'コーヒー', 'そば', '大特価', 'カレー', 'セール', '営業中', '新装開店'].map(noboriIndex);
const townFlags = ['営業中', '団子', 'そば', '大売出し', '甘味処', '酒', 'うどん', 'コーヒー'].map(noboriIndex);
const aizuFlags = ['酒', '甘酒', 'そば', 'みやげ', '営業中', '饅頭', '甘味処', '大売出し'].map(noboriIndex);

/** What the two photographed towns hang beside the club's cloth: Nikkō in April, Hakone's hot springs. */
const nikkoTown = ['桜まつり', '歓迎', '交通安全'].map(noboriIndex), hakoneTown = ['歓迎', '交通安全', '温泉'].map(noboriIndex);

/** Alternate the host club and local merchants across the road. Index by
 * pole station, so the designs agree across chunk boundaries and gaps.
 * `town`: the club shares its poles with the town, and keeps one in three. */
function noboriDesign(b: CityMeshBuilder, district: PeriodDistrict, station: number, side: PeriodSide,
  landmark: boolean, roll: number, town?: readonly number[]): number {
  const club = landmark || station === 0 || ((station + (side > 0 ? 1 : 0)) & 1) === 0;
  if (club && town) {
    // Every third of these poles is the club's. Count the others, so each of the town's cloths gets its turn.
    const pole = (station + (side > 0 ? 1 : 0)) / 2, third = ((pole % 3) + 3) % 3;
    if (station !== 0 && third !== 0) {
      const turn = Math.floor(pole / 3) * 2 + third - 1;
      return town[((turn % town.length) + town.length) % town.length]!;
    }
  }
  if (club) return SORA_NOBORI[roll % SORA_NOBORI.length]!;
  const flags = district === 'kanda' ? kandaFlags : district === 'onsen' ? spaFlags
    : district === 'nikko' || b.signs === SIGN_REGIONS.nikko ? nikkoFlags
    : b.signs === SIGN_REGIONS.aizu ? aizuFlags : townFlags;
  const index = Math.floor(station / 2) + (side > 0 ? 3 : 0);
  return flags[((index % flags.length) + flags.length) % flags.length]!;
}

/** Keep the long sightline between lanterns open on some spans. Shops at
 * the station and hot spring inns have different sets of cloth pennants. */
function resortLamp(b: CityMeshBuilder, x: number, banner: number, roll: number, landmark: boolean): void {
  const s = Math.sign(x);
  if (b.lanternModel) {
    b.lanternModel(x);
    for (const dx of [-.548, .548]) b.beacon(x + dx, 3.91, 0, 2.6, 1.04, .31, .52);
    if (!landmark && roll % 7 === 0) return;
  } else timberLantern(b, x);
  const phase = (roll % 997) / 997;
  const a = x - s * .1, c = x - s * .73;
  for (const h of [1.47, 3.43]) {
    b.tint('#a46a42').box('metal', Math.min(a, c) - .04, Math.max(a, c) + .04, h, h + .05, -.035, .035);
    if (!b.lanternModel) continue;
    // Iron sleeve and ferrule. The top batten sits against the lantern.
    b.tint('#392b26').box('metal', x - .109, x + .109, h - .024, h + .074, -.11, .11);
    b.tint('#a27746').box('metal', c - .053, c + .053, h - .013, h + .063, -.045, .045);
    if (h > 3) {
      b.colour.setRGB(.43, .177, .056);
      b.front('lamp', Math.min(a,c), Math.max(a,c), h + .031, h + .05, -.037);
    }
  }
  b.print = neonPrint('nobori', banner);
  b.colour.setRGB(phase, .68, s < 0 ? 1 : 0);
  b.front('flag', Math.min(a, c), Math.max(a, c), 1.5, 3.44, 0);
}

/** A shopping-street lamp: two globes on a post and a cloth banner, printed both sides, stirring on its arms. */
function shoppingLamp(b: CityMeshBuilder, x: number, z: number, banner: number, phase: number, p: number): void {
  const s = Math.sign(x), near = x - s * .08, far = x - s * .54;
  const globe = isRealPicture() && b.globeModel;
  if (globe) {
    globe(x, z);
    b.wallLamp(x + s * .5, 3.74, z, .92, p);
  } else {
    b.colour.set('#3a3a40'); b.cylinder('metal', x, 0, z, .07, 4.2, 8);
    b.box('metal', x - .55, x + .55, 3.95, 4.02, z - .04, z + .04, 'b');
    b.colour.setRGB(2, 1.3, .55);
    for (const dx of [-.5, .5]) b.cylinder('lamp', x + dx, 3.55, z, .2, .38, 14, false);
    b.colour.set('#2a2a30');
    for (const dx of [-.5, .5]) { b.cylinder('metal', x + dx, 3.93, z, .235, .07, 10); b.cylinder('metal', x + dx, 3.49, z, .12, .06, 10, false); }
    for (const y of [1.78, 3.42]) b.box('metal', Math.min(near, far), Math.max(near, far), y, y + .04, z - .02, z + .02, 'b');
  }
  for (const dx of [-.5, .5]) b.beacon(x + dx, 3.74, z, 2.2, 1.25, .4, .4);
  b.print = neonPrint('nobori', banner); b.colour.setRGB(phase, .5, s < 0 ? 1 : 0);
  b.front('flag', Math.min(near, far), Math.max(near, far), 1.8, 3.42, z, -1);
}

/** Fallen maple leaves, mostly crimson as the repaints strew them: crimson, scarlet, vermilion, orange and browned. Gold
 * leaves, a fifth of them, turned the lamp-lit night verges at Iimoriyama into a gold speckle (L .48 against .24), so
 * only the afternoon routes take them (`street.afternoonLeaves`). */
const LEAF_TONES = ['#a3261b', '#b42d1c', '#c23f1d', '#d9681f', '#7e351c'].map(tone => new THREE.Color(tone));
const GOLD_LEAF = new THREE.Color('#d9a133');
/** How large the fallen leaves lie against a real maple leaf's hand's breadth: the repaints strew leaves a third of a
 * metre across, and at their true size a leaf a few metres ahead spans too few art cells to show its lobes. */
const LEAF_SPAN = 1.1;
/** Shrubs share the city's 'ground' material, whose forest-floor scan averages sRGB (107, 89, 68): dividing a colour
 * by that mean (linear) keeps it its own colour on average, with the scan's grain over it. */
const GROUND_SCAN_MEAN = new THREE.Color(.147, .100, .058);
/** A colour on the 'ground' material, compensated for the scan as the leaves are, and varied by `spread`. */
function groundTone(b: CityMeshBuilder, tone: THREE.Color, random: () => number, spread: number): void {
  b.colour.setRGB(tone.r / GROUND_SCAN_MEAN.r, tone.g / GROUND_SCAN_MEAN.g, tone.b / GROUND_SCAN_MEAN.b).multiplyScalar(1 - spread / 2 + random() * spread);
}
/** Open ground whose verge, level with the road, takes the leaves too (in towns the pavement stands above it). */
const VERGES: ReadonlySet<PeriodDistrict> = new Set(['forest', 'park', 'rural', 'temple', 'shrine', 'pond']);
/** Open ground the autumn wood, its shrubs and its grass may grow on. A temple or shrine precinct stands behind its wall
 * and a pond's water begins at its stone curb, so there only the grass verge before them takes leaves. */
const WOODED: ReadonlySet<PeriodDistrict> = new Set(['forest', 'park', 'rural']);
/** How far beyond the road edge the leaves may lie on a precinct's or pond's grass verge: short of its curb. */
const CURBED_VERGE = 3.3;
/** The road's shoulder strip runs this far past the asphalt at the road's own level (world.ts); the hillside beyond. */
const SHOULDER = 1.6;
/** The kerb's walkway top above the road (infrastructure.ts), and the fallen leaves on it per metre and side. */
const WALKWAY_TOP = .18, WALKWAY_LEAVES = 7;
/**
 * The ground under a route-frame point, as a height in the frame (0 at the road), or null where there is none. On the
 * climbs the hillside falls or rises away from the shoulder, so verge planting stands on it rather than floating at
 * the road's level. Near the road, more than `limit` metres of drop or rise belongs to another leg's cut or bank, and
 * nothing is planted; the wood's far rows, already kept short of other legs by their reach, climb the slope further.
 */
function verge(b: CityMeshBuilder, layout: PeriodCityLayout, roadY: number, x: number, z: number, limit = 6,
  groundHeightAt = layout.vegetationGroundHeightAt): number | null {
  const at = b.world(new THREE.Vector3(x, 0, z));
  // Nothing grows in a canal or on its coping (round fifteen: the autumn wood, its bushes and its leaves stood in the
  // Biwa canal's channel at Okazaki).
  const canals = layout.street.canals;
  if (canals?.length && canalDistance(canals, at.x, at.z) < CANAL_COPING + .3) return null;
  const h = groundHeightAt(at.x, at.z);
  // A newly admitted hillside must not plant through a reserved landmark or a neighbouring building.
  if (h !== null && groundHeightAt !== layout.groundHeightAt && layout.groundHeightAt(at.x, at.z) === null
    && !periodCityPlantingClear(layout, at.x, at.z, 3)) return null;
  return h === null || !Number.isFinite(h) || Math.abs(h - roadY) > limit ? null : h - roadY;
}
/** A fallen leaf's square against its length as a plain diamond: the maple outline fills the square (materials.ts), and
 * the diamond the far leaves keep stands in it at the old size. */
const LEAF_SQUARE = 1.25;
/** One fallen maple leaf at a random turn, lying `y` above the route frame's road: one square (the city's faces are
 * stored unindexed, so a leaf costs 6 vertices) out of which the 'leaf' material cuts the outline. Plain diamonds,
 * as they were, read as confetti beside the repaints' maple leaves, and twice as long more so. */
function leaf(b: CityMeshBuilder, random: () => number, x: number, y: number, z: number, gold = 0): void {
  const size = (.09 + random() * .08) * LEAF_SQUARE * LEAF_SPAN, turn = random() * Math.PI * 2, c = Math.cos(turn) * size, s = Math.sin(turn) * size, pick = random();
  const tone = pick < gold ? GOLD_LEAF : LEAF_TONES[Math.min(LEAF_TONES.length - 1, Math.floor((pick - gold) / (1 - gold) * LEAF_TONES.length))]!;
  b.colour.copy(tone).multiplyScalar(.825 + random() * .35);
  // Corners in the leaf's own frame, (-1,-1) (1,-1) (1,1) (-1,1): its stalk toward -y, its middle lobe toward +y.
  b.face('leaf', [[x - s - c, y, z + c - s], [x + s - c, y, z - c - s], [x + s + c, y, z - c + s], [x - s + c, y, z + c + s]], [0, 1, 0]);
}
/** Autumn undergrowth: azalea and maple scrub turned crimson, orange and gold, russet bracken, and a few evergreens. */
const SHRUB_TONES = ['#8f2a1a', '#b5461c', '#cf7a22', '#b8902c', '#6e4122', '#2d4a2c'].map(tone => new THREE.Color(tone));
/**
 * One shrub: a mound of small tilted leaf plates, `radius` across and `height` tall, each plate a little lighter or
 * darker than the shrub's own tone and turned its own way, so the art cells catch a speckled, lit-and-shaded mass as the
 * repaints paint undergrowth. Solid six-sided mounds read as faceted gems. About thirty triangles.
 */
function shrub(b: CityMeshBuilder, random: () => number, x: number, y: number, z: number, radius: number, height: number, draw = true): void {
  const tone = SHRUB_TONES[Math.floor(random() * SHRUB_TONES.length)]!, normal = new THREE.Vector3(), across = new THREE.Vector3(), along = new THREE.Vector3();
  for (let n = 0; n < 14; n++) {
    // A point in the mound's upper half-ellipsoid, denser toward its middle; plates face mostly up and out.
    const a = random() * Math.PI * 2, r = Math.sqrt(random()) * radius, lift = random() * (1 - (r / radius) ** 2) ** .5 * height;
    const cx = x + Math.cos(a) * r, cy = y + lift, cz = z + Math.sin(a) * r, size = .16 + random() * .14;
    normal.set(Math.cos(a) * (.4 + random()), 1.1 + random(), Math.sin(a) * (.4 + random())).normalize();
    across.set(-normal.z, 0, normal.x).normalize(); along.crossVectors(normal, across);
    const turn = random() * Math.PI, u = across.clone().multiplyScalar(Math.cos(turn) * size).addScaledVector(along, Math.sin(turn) * size);
    const v = across.clone().multiplyScalar(-Math.sin(turn) * size * .7).addScaledVector(along, Math.cos(turn) * size * .7);
    groundTone(b, tone, random, .55);
    if (draw) b.face('ground', [[cx - u.x, cy - u.y, cz - u.z], [cx - v.x, cy - v.y, cz - v.z], [cx + u.x, cy + u.y, cz + u.z], [cx + v.x, cy + v.y, cz + v.z]],
      [normal.x, normal.y, normal.z]);
  }
}
/**
 * Round 26 review (critique 3's C2), the real picture only: its verges leave out the plate shrubs (`shrubs` 0), whose
 * flat orange plates read as chips and opaque diamonds among its photographed bushes (flora.ts buildBush), which carry
 * those patches; their random draws are still taken, so every other plant stands where it did. 1 draws them, as merged
 * (read when a chunk is built: PeriodCity.rebuild after a change). The other pictures always draw them.
 */
export const REAL_VERGE = { shrubs: 0 };
/** Course frames and six-metre bank samples shared by the chunk's leaves, retaining walls and parapets. */
function bankStations(layout: PeriodCityLayout) {
  const poses = new Map<number, ReturnType<typeof poseAt>>();
  const left = new Map<number, number | null>(), right = new Map<number, number | null>();
  const pose = (p: number) => {
    let at = poses.get(p);
    if (!at) { at = poseAt(layout.course, p); poses.set(p, at); }
    return at;
  };
  const lookout = layout.street.kurokamidaira;
  const apex = lookout && pose(lookout.apex);
  const bank = (p: number, side: PeriodSide) => {
    // The lookout has its own valley wall along the outside of the bay.
    if (side === 1 && lookout && p > lookout.from && p < lookout.to) return null;
    const heights = side < 0 ? right : left, known = heights.get(p);
    if (known !== undefined) return known;
    const at = pose(p), lateral = side * (at.width + 6);
    // On the turn below, the lookout wall already retains this slope.
    // A second battered wall would stick through its base.
    if (apex && side === 1 && p < apex.p && Math.abs(at.x - apex.x) < 48 && Math.abs(at.z - apex.z) < 48) {
      const foot = at.width + WALL_FOOT;
      if (!periodCityPlantingClear(layout, at.x + Math.cos(at.heading) * foot, at.z - Math.sin(at.heading) * foot, .5)) {
        heights.set(p, null);
        return null;
      }
    }
    const h = layout.groundHeightAt(at.x + Math.cos(at.heading) * lateral, at.z - Math.sin(at.heading) * lateral);
    const height = h === null || !Number.isFinite(h) ? null : h - at.y;
    heights.set(p, height);
    return height;
  };
  return { pose, bank };
}
type BankStations = ReturnType<typeof bankStations>;
function wallHeight(bank: number | null): number {
  return bank === null || bank < 2.5 ? 0 : Math.min(7, bank + .2);
}
/** The wall's footprint: its foot just beyond the shoulder strip, leaning back three in ten (間知石 masonry's batter). */
const WALL_FOOT = 1.75, WALL_BATTER = .3;
const STONE = new THREE.Color('#8e8a82'), COPING = new THREE.Color('#aaa69c');
const IROHA_STONE = new THREE.Color('#818cb6');
/**
 * Retaining walls (擁壁) where a mountain road is cut into the hillside: battered masonry from the gutter to the slope,
 * capped with a concrete coping, as the uphill side of every hairpin is walled in the Irohazaka and Nara repaints. Built
 * in the chunk's own frame from the route's stations, so neighbouring metres (and chunks) meet edge to edge.
 */
function retainingWalls(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number, stations: BankStations): void {
  const ranges = layout.street.litter;
  if (!ranges?.length) return;
  const real = isRealPicture(), rocky = real && layout.street.autumn && !layout.street.forestBanks;
  const iroha = real && layout.street.mountainWoods === 'irohazaka';
  const retains = (p: number, side: PeriodSide) => inCourse(layout, p) && inCourse(layout, p + 1)
    && ranges.some(([start, end]) => p >= start && p < end) && VERGES.has(layout.districtAt(p, side))
    && (wallHeight(stations.bank(p, side)) || wallHeight(stations.bank(p + 1, side)));
  const point = (p: number, lateral: number, up: number): Vec3 => {
    const pose = stations.pose(p);
    return [pose.x + Math.cos(pose.heading) * lateral - b.originX, pose.y + up, pose.z - Math.sin(pose.heading) * lateral - b.originZ];
  };
  b.frame(b.originX, 0, b.originZ, 0);
  for (let k = Math.ceil(from); k < to; k++) {
    if (!inCourse(layout, k) || !inCourse(layout, k + 1) || !ranges.some(([start, end]) => k >= start && k < end)) continue;
    for (const side of [-1, 1] as PeriodSide[]) {
      const district = layout.districtAt(k, side);
      if (!VERGES.has(district)) continue;
      if (rocky && district === 'forest' && k % 8 === 0) mountainRocks(b, layout, stations.pose(k), side);
      const h0 = wallHeight(stations.bank(k, side)), h1 = wallHeight(stations.bank(k + 1, side));
      if (!h0 && !h1) continue;
      const w0 = stations.pose(k).width, w1 = stations.pose(k + 1).width;
      const top0 = Math.max(h0, .4), top1 = Math.max(h1, .4);
      const foot0 = point(k, side * (w0 + WALL_FOOT), -.15), foot1 = point(k + 1, side * (w1 + WALL_FOOT), -.15);
      const head0 = point(k, side * (w0 + WALL_FOOT + WALL_BATTER * top0), top0), head1 = point(k + 1, side * (w1 + WALL_FOOT + WALL_BATTER * top1), top1);
      const heading = stations.pose(k + .5).heading, inward: Vec3 = [-side * Math.cos(heading), WALL_BATTER, side * Math.sin(heading)];
      b.colour.copy(iroha ? IROHA_STONE : STONE).multiplyScalar(.9 + ((k * 7919) % 13) / 13 * .16);
      b.face('stone', [foot0, foot1, head1, head0], inward);
      if (real) {
        if (k % 3 === 0 && h0 && h1) wallDrain(b, foot0, foot1, head1, inward);
        mountainCoping(b, k, side, head0, head1,
          point(k, side * (w0 + WALL_FOOT + WALL_BATTER * top0 + .4), top0),
          point(k + 1, side * (w1 + WALL_FOOT + WALL_BATTER * top1 + .4), top1),
          [inward[0], 0, inward[2]], .18, !retains(k - 1, side), !retains(k + 1, side), iroha);
        continue;
      }
      // The coping: a concrete cap along the wall's head, its face catching the light as a crisp line.
      const capTop0 = point(k, side * (w0 + WALL_FOOT + WALL_BATTER * top0), top0 + .18), capTop1 = point(k + 1, side * (w1 + WALL_FOOT + WALL_BATTER * top1), top1 + .18);
      const capBack0 = point(k, side * (w0 + WALL_FOOT + WALL_BATTER * top0 + .4), top0 + .18), capBack1 = point(k + 1, side * (w1 + WALL_FOOT + WALL_BATTER * top1 + .4), top1 + .18);
      b.colour.copy(COPING);
      b.face('wall', [head0, head1, capTop1, capTop0], [inward[0], 0, inward[2]]);
      b.face('wall', [capTop0, capTop1, capBack1, capBack0], [0, 1, 0]);
    }
  }
}
/** The outward extent (m beyond the road edge) a retaining wall occupies at a station and side, or 0 where there is none. */
function wallExtent(bank: number | null): number {
  const h = wallHeight(bank);
  return h ? WALL_FOOT + WALL_BATTER * h + .6 : 0;
}
/** On the downhill side a bank more than 0.4 m below the road takes a parapet. */
function needsParapet(bank: number | null): boolean {
  return bank !== null && bank < -.4;
}
/**
 * Stone parapets (石積みの擁壁笠) along the downhill side of a mountain road: a low wall of dressed stone a metre high and
 * half a metre thick behind the guard rail, its concrete coping a pale line, its outer face falling to the slope below,
 * as the Irohazaka repaints draw the valley side of every bend, with the view open over it. Built station by station in
 * the chunk's frame, like the retaining walls, so they meet edge to edge.
 */
function parapets(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number, stations: BankStations): void {
  const ranges = layout.street.litter;
  if (!ranges?.length) return;
  const real = isRealPicture();
  const iroha = real && layout.street.mountainWoods === 'irohazaka';
  const runs = (p: number, side: PeriodSide) => inCourse(layout, p) && inCourse(layout, p + 1)
    && ranges.some(([start, end]) => p >= start && p < end) && VERGES.has(layout.districtAt(p, side))
    && !(iroha && onBusApron(p, side))
    && needsParapet(stations.bank(p, side)) && needsParapet(stations.bank(p + 1, side));
  const point = (p: number, lateral: number, up: number): Vec3 => {
    const pose = stations.pose(p);
    return [pose.x + Math.cos(pose.heading) * lateral - b.originX, pose.y + up, pose.z - Math.sin(pose.heading) * lateral - b.originZ];
  };
  b.frame(b.originX, 0, b.originZ, 0);
  for (let k = Math.ceil(from); k < to; k++) {
    for (const side of [-1, 1] as PeriodSide[]) {
      if (!runs(k, side)) continue;
      const w0 = stations.pose(k).width, w1 = stations.pose(k + 1).width, heading = stations.pose(k + .5).heading;
      const out: Vec3 = [side * Math.cos(heading), 0, -side * Math.sin(heading)], back: Vec3 = [-out[0], 0, -out[2]];
      const inner0 = side * (w0 + WALL_FOOT), inner1 = side * (w1 + WALL_FOOT), outer0 = side * (w0 + WALL_FOOT + .5), outer1 = side * (w1 + WALL_FOOT + .5);
      // Inner face toward the road, the coping on top, the outer face down past the slope's edge.
      b.colour.copy(iroha ? IROHA_STONE : STONE).multiplyScalar(.88 + ((k * 7919) % 13) / 13 * .16);
      b.face('stone', [point(k, inner0, -.1), point(k + 1, inner1, -.1), point(k + 1, inner1, .95), point(k, inner0, .95)], back);
      b.face('stone', [point(k, outer0, -2.2), point(k + 1, outer1, -2.2), point(k + 1, outer1, .95), point(k, outer0, .95)], out);
      if (real) {
        const start = !runs(k - 1, side), end = !runs(k + 1, side);
        const close = (p: number, inner: number, outer: number, dir: number) => {
          const angle = stations.pose(p).heading;
          b.face('stone', [point(p, inner, -.1), point(p, outer, -2.2), point(p, outer, .95), point(p, inner, .95)],
            [dir * Math.sin(angle), 0, dir * Math.cos(angle)]);
        };
        if (start) close(k, inner0, outer0, -1);
        if (end) close(k + 1, inner1, outer1, 1);
        if (iroha) irohaParapet(b, k, side, point(k, inner0, 0), point(k + 1, inner1, 0), back);
        mountainCoping(b, k, side, point(k, inner0 - side * .04, .95), point(k + 1, inner1 - side * .04, .95),
          point(k, outer0 + side * .04, .95), point(k + 1, outer1 + side * .04, .95), back, .15, start, end, iroha);
        continue;
      }
      b.colour.copy(COPING);
      b.face('wall', [point(k, inner0 - side * .04, .95), point(k + 1, inner1 - side * .04, .95), point(k + 1, inner1 - side * .04, 1.1), point(k, inner0 - side * .04, 1.1)], back);
      b.face('wall', [point(k, inner0 - side * .04, 1.1), point(k + 1, inner1 - side * .04, 1.1), point(k + 1, outer1 + side * .04, 1.1), point(k, outer0 + side * .04, 1.1)], [0, 1, 0]);
    }
  }
}

/** Curve mirrors (カーブミラー): an orange pole and a round convex mirror at the outside of every hairpin. */
const MIRROR = { orange: new THREE.Color('#e0601c'), glass: new THREE.Color('#c4ccd4') };
function curveMirror(b: CityMeshBuilder, x: number, side: PeriodSide, cutaway: boolean): void {
  if (isRealPicture()) return buildCurveMirror(b, x, side, cutaway);
  b.colour.copy(MIRROR.orange);
  b.box('metal', x - .04, x + .04, 0, 2.95, -.04, .04, 'b');
  // The mirror faces back down the road and a little across it, toward the drivers coming into the bend.
  const facing = new THREE.Vector3(-side * .55, -.08, -1).normalize(), right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), facing).normalize();
  const up = new THREE.Vector3().crossVectors(facing, right), centre = new THREE.Vector3(x, 2.72, 0), segments = 14, radius = .42;
  const ring = (r: number, along: number) => Array.from({ length: segments }, (_, i) => {
    const a = i / segments * Math.PI * 2;
    return centre.clone().addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).addScaledVector(facing, along);
  });
  const front = ring(radius * .9, .05), rim = ring(radius, .06), back = ring(radius, -.05), v = (p: THREE.Vector3): Vec3 => [p.x, p.y, p.z];
  const centreFront = centre.clone().addScaledVector(facing, .07);
  for (let i = 0; i < segments; i++) {
    const j = (i + 1) % segments, a = (i + .5) / segments * Math.PI * 2;
    const out = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
    b.colour.copy(MIRROR.glass);
    b.face('metal', [v(centreFront), v(front[i]!), v(front[j]!)], [facing.x, facing.y, facing.z]);
    b.colour.copy(MIRROR.orange);
    b.face('metal', [v(front[i]!), v(rim[i]!), v(rim[j]!), v(front[j]!)], [facing.x * .5 + out.x * .5, facing.y * .5 + out.y * .5, facing.z * .5 + out.z * .5]);
    b.face('metal', [v(rim[i]!), v(back[i]!), v(back[j]!), v(rim[j]!)], [out.x, out.y, out.z]);
    b.face('metal', [v(centre), v(back[j]!), v(back[i]!)], [-facing.x, -facing.y, -facing.z]);
  }
}
/** Hairpins on the autumn mountain roads: where the road turns through more than 70 degrees within 30 m, at the turn's peak. */
function hairpinTurn(layout: PeriodCityLayout, p: number): number {
  const before = poseAt(layout.course, p - 15).heading, after = poseAt(layout.course, p + 15).heading;
  return Math.atan2(Math.sin(after - before), Math.cos(after - before));
}

/** Maple crowns, one picked per tree (linear tints over the near-white leaf atlas, at the hues of the repaints' crowns):
 * crimson, vermilion, orange, gold, a deep crimson, and now and then one still green. */
const MAPLE_TINTS = [[.95, .052, .04], [.92, .15, .03], [.92, .3, .05], [.88, .47, .09], [.55, .04, .03], [.26, .36, .12]] as const;
const MAPLE_ODDS = [.38, .2, .12, .07, .17, .06];
/** Sugi: a dark, cool green, the repaints' near-black conifers among the maples. */
const CEDAR_TINT = [.05, .1, .06] as const;
function mapleTint(random: () => number): readonly [number, number, number] {
  let roll = random();
  for (let i = 0; i < MAPLE_ODDS.length; i++) if ((roll -= MAPLE_ODDS[i]!) < 0) return MAPLE_TINTS[i]!;
  return MAPLE_TINTS[0]!;
}
/** Swards (four grass tufts as one plant, flora.ts) to a metre and side of a wooded verge, beside its five single tufts. */
const SWARDS = 2;
/** Bushes to a metre and side of a wooded verge: the chance of one, how far beyond the verge's edge its band starts, and
 * the band's depth (m). */
const BUSH_BANDS = [[.62, 0, 3], [.3, 3.2, 6.5]] as const;
/** Bush tints (linear, over the maples' near-white leaf clusters): crimson, vermilion, orange, gold, a deep crimson, and
 * a few still green; more orange and gold than the crowns, so the scrub stands out under them. */
const BUSH_TINTS = [[.9, .06, .04], [.92, .16, .03], [.94, .32, .05], [.9, .5, .1], [.5, .04, .03], [.3, .38, .13]] as const;
const BUSH_ODDS = [.24, .2, .22, .2, .07, .07];
function bushTint(random: () => number, green = 0): readonly [number, number, number] {
  let roll = random();
  if (roll < green) return BUSH_TINTS[5];
  roll = (roll - green) / (1 - green);
  for (let i = 0; i < BUSH_ODDS.length; i++) if ((roll -= BUSH_ODDS[i]!) < 0) return BUSH_TINTS[i]!;
  return BUSH_TINTS[0]!;
}
/** Rows of the autumn wood behind the verge: nearest and farthest offsets beyond the road edge (m), a tree every so many metres. */
const WOOD_ROWS = [[4.5, 10, 5, 0], [10, 20, 5, 2], [20, 34, 6, 4], [34, 56, 7, 1]] as const;
/**
 * Fallen maple leaves (紅葉の落ち葉) along a route's autumn stretches (`street.litter`): drifts in the gutters, a scatter
 * across the carriageway and the open verges carpeted, as every autumn cutscene (iroha-wide, nara-detail) and every
 * cutscene-style repaint of these routes paints the ground. Behind the verge stands the autumn wood, three rows of
 * modelled maples (flora.ts) with sugi among them on the mountain roads (`street.cedars`), susuki and turned shrubs at
 * its edge. One draw stream per metre, so chunks never disagree.
 */
function leafLitter(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number, stations: BankStations): void {
  const ranges = layout.street.litter, cedars = layout.street.cedars, afternoon = layout.street.afternoonLeaves;
  if (!ranges?.length) return;
  const within = (list: readonly (readonly [number, number])[] | undefined, k: number) => !!list?.some(([start, end]) => k >= start && k < end);
  // Round 26, the real picture only: the leaves on the carriageway rest clear of the lane paint and the wheel paths (the
  // kerb drifts in the gutter, the blown ones on a lane's crown; real/nature-litter.ts). The others lay them as before.
  const real = isRealPicture();
  for (let k = Math.ceil(from); k < to; k++) {
    if (!inCourse(layout, k) || !within(ranges, k)) continue;
    const random = seeded(hashInts(k, 1031)), at = stations.pose(k), w = at.width, roadY = at.y, sugi = within(cedars, k);
    const deck = deckOrTaper(layout.crossings, k);
    const rest = (x: number, drift: boolean) => real ? realLitterAcross(x, w, drift) : x;
    b.frame(at.x, at.y, at.z, at.heading);
    const late = !afternoon || k >= (afternoon.until ?? Infinity), gold = late ? 0 : afternoon.gold, extra = late ? 0 : afternoon.drifts;
    for (const side of [-1, 1] as PeriodSide[]) {
      const stand = layout.street.mountainWoods === 'irohazaka' ? irohazakaStand(k, side) : undefined;
      const district = layout.districtAt(k, side), open = VERGES.has(district), wooded = WOODED.has(district);
      const bank = open ? stations.bank(k, side) : null;
      const reach = open ? Math.min(periodCityReach(layout, k, side, 58), wooded ? 58 : CURBED_VERGE) : 0, wall = wallExtent(bank);
      // Drifts piled against the kerb, thinning out into the lane; on the afternoon routes thicker, from their own stream.
      for (let n = 0; n < 10; n++) leaf(b, random, rest(side * (w - .2 - random() * random() * 1.6 + random() * .5), true), .02, random() - .5, gold);
      const drift = seeded(hashInts(k, side, 1986, 47));
      for (let n = 0; n < extra; n++) leaf(b, drift, rest(side * (w - .15 - drift() * drift() * 1.3 + drift() * .4), true), .021, drift() - .5, gold);
      // On the kerb's walkway (finish pass, November 11): it stands 18 cm above the road from 0.31 to 1.6 m beyond the
      // edge (infrastructure.ts), so leaves strewn there at the road's level lay hidden inside it and no pavement carried
      // a leaf, where every autumn repaint strews them. Their own stream, so the rest lies where it did.
      // There is no footway or planted verge over a ravine. Keep the drifts
      // inside the bridge rail, including where the outer bevel draws in.
      if (deck) continue;
      const walk = seeded(hashInts(k, side, 2026, 61));
      for (let n = 0; n < WALKWAY_LEAVES; n++) leaf(b, walk, side * (w + .38 + walk() * 1.15), WALKWAY_TOP + .012, walk() - .5, gold);
      if (!open || (real && stand && onBusApron(k, side))) continue;
      // Beyond a retaining wall the verge planting starts at its top, on the hillside above.
      const clear = (off: number) => off > wall;
      for (let n = 0; n < 7; n++) {
        const off = .6 + random() * Math.min(4.4, reach), x = side * (w + off), z = random() - .5;
        const y = off < SHOULDER ? .03 : verge(b, layout, roadY, x, z);
        if (y !== null && (off < SHOULDER || clear(off))) leaf(b, random, x, y + .03, z, gold);
      }
      if (!wooded) continue;
      // Low, grazed growth in the opening beside the deer on the Nara drive.
      const grazing = real && side === 1 && k >= 3731 && k < 3746 && layout.localsAt(k)?.kind === 'deer';
      // Turned shrubs every other metre, beyond the guard rail and short of any other leg of the road.
      if (k % 2 === 0 && reach > 2) for (let n = 0; n < 2; n++) {
        if (random() < .45) continue;
        const off = SHOULDER + .2 + random() * Math.min(5, reach - 1), x = side * (w + off), z = random() * 2 - 1;
        const y = verge(b, layout, roadY, x, z), radius = .35 + random() * .45;
        if (y !== null && clear(off - radius)) {
          // These leaf plates are ground geometry, separate from the batched flora.
          const centre = !real || REAL_VERGE.shrubs > 0 ? b.world(new THREE.Vector3(x, y, z)) : null;
          const draw = centre !== null && roadPlantingClear(layout.course, centre.x, centre.z, radius + .3);
          shrub(b, random, x, y, z, radius, radius * (.9 + random() * .6), draw);
        }
      }
      // Low grass tufts carpet the bank beyond the shoulder, thickest near the road (the repaints' golden banks). Their own
      // stream, so the planting after them is unchanged.
      const tufts = seeded(hashInts(k, side, 1986, 43));
      const groundLight = real && stand ? 1 - irohazakaCanopy(k) * .47 : 1;
      if (reach > SHOULDER + 1) for (let n = 0; n < 5; n++) {
        const off = SHOULDER + .3 + tufts() * tufts() * Math.min(12, reach - .5), x = side * (w + off), z = tufts() - .5, y = verge(b, layout, roadY, x, z);
        const shade = (.8 + tufts() * .3) * groundLight;
        if (y !== null && clear(off - .3)) b.plant(FLORA_KIND.grass, x, y, z, tufts() * Math.PI * 2, .7 + tufts() * .6, shade, shade * .97, shade * .9, Math.floor(tufts() * 1000));
      }
      // Swards between the tufts (finish pass, round eleven): two to a metre, four tufts each, thickest near the road
      // as the tufts are. The repaints' banks stand thick with golden grass, where ours showed bare litter between a
      // few tufts. Their own stream.
      const swards = seeded(hashInts(k, side, 2026, 67));
      if (reach > SHOULDER + 1.6) for (let n = 0; n < SWARDS; n++) {
        const off = SHOULDER + .9 + swards() * swards() * Math.min(11, reach - 1.2), x = side * (w + off), z = swards() - .5, y = verge(b, layout, roadY, x, z);
        const shade = (.8 + swards() * .3) * groundLight;
        if (y !== null && clear(off - .9)) b.plant(FLORA_KIND.sward, x, y, z, swards() * Math.PI * 2, .8 + swards() * .5, shade, shade * .97, shade * .9, Math.floor(swards() * 1000));
      }
      // Turned bushes crowd the bank behind the rail, most of them within a few metres of it and some further in
      // (finish pass, round eleven). Their own stream; beyond a parapet they stand clear of it, on the slope below.
      const scrub = seeded(hashInts(k, side, 2026, 71)), edge = needsParapet(bank) ? WALL_FOOT + 1.2 : SHOULDER + .5;
      for (const [chance, from, span] of BUSH_BANDS) {
        if (scrub() > chance || reach < edge + from + 1) continue;
        const off = edge + from + scrub() * Math.min(span, reach - edge - from - .6), x = side * (w + off), z = scrub() - .5;
        const y = verge(b, layout, roadY, x, z), size = (.7 + scrub() * .6) * (grazing ? .29 : 1);
        if (y !== null && clear(off - .6)) b.plant(FLORA_KIND.bush, x, y, z, scrub() * Math.PI * 2, size, ...bushTint(scrub, stand?.green), Math.floor(scrub() * 1000));
      }
      // Susuki at the wood's edge.
      if (k % 2 === 1 && reach > 3 && random() < .5) {
        const off = SHOULDER + .5 + random() * Math.min(3.5, reach - 2), x = side * (w + off), z = random() * 2 - 1, y = verge(b, layout, roadY, x, z);
        const shade = (.85 + random() * .2) * groundLight;
        if (y !== null && clear(off - .6)) {
          const yaw = random() * Math.PI * 2, size = (.75 + random() * .45) * (grazing ? .18 : 1), seed = Math.floor(random() * 1000);
          // Fold the tall plumes clear of the coping, preserving the draws for the trees that follow.
          const margin = WALL_FOOT + .54 + .86 * size;
          const beyond = real && needsParapet(bank) && off < margin ? 2 * margin - off : off;
          const base = side * (w + beyond);
          const root = beyond === off ? y : beyond > reach ? null : verge(b, layout, roadY, base, z);
          if (root !== null) b.plant(FLORA_KIND.susuki, base, root, z, yaw, size, shade, shade, shade, seed);
        }
      }
      // The autumn wood; on the valley side (a parapet) only a thin near row, so the view over the valley stays open. A
      // forest bank's verge (`street.forestBanks`) keeps to its understory: the race's own forest stands on the bank.
      const valley = needsParapet(bank);
      if (!(layout.street.forestBanks && district === 'forest')) for (const [near, far, every, salt] of WOOD_ROWS) {
        if ((k + salt + (side > 0 ? 2 : 0)) % every !== 0 || reach < near + 1) continue;
        if (valley && (near > 5 || random() < .5)) continue;
        const off = near + random() * (Math.min(far, reach - 1) - near), x = side * (w + off), z = random() * 3 - 1.5;
        // The race already supplies its hillside forest. New slope sampling fills only the understory; adding these
        // tree rows there too closes the open valley views. Keep every existing modelled tree on its original ground.
        const y = verge(b, layout, roadY, x, z, near > 15 ? 30 : 6, layout.groundHeightAt);
        if (y === null || !clear(off - 1)) continue;
        // The woods sample the original hillside, even under paved sites.
        // Check the actual root against reservations from every switchback.
        const root = b.world(new THREE.Vector3(x, y, z));
        if (!periodCityPlantingClear(layout, root.x, root.z, 1.8)) continue;
        const seed = Math.floor(random() * 10000);
        // Preserve the original number of random draws. Even where a crown
        // changes colour, its neighbours and the opposite verge stay put.
        const roll = sugi ? random() : 1, deep = near > 15;
        const yaw = random() * Math.PI * 2, growth = random();
        const tint = roll < (deep ? .5 : .25) ? CEDAR_TINT : mapleTint(random);
        const vista = real && stand ? irohazakaVista(k) : 0;
        if (roll < (stand ? stand.conifer * (deep ? 1.1 : .8) : deep ? .5 : .25)) {
          b.plant(FLORA_KIND.cedar, x, y, z, yaw, (.7 + growth * .45) * (1 - .61 * vista), ...CEDAR_TINT, seed);
        } else {
          const crown = stand && autumnCrown(real && !deep ? irohazakaVerge(k, side) : stand, seed / 10000);
          const kind = real && crown === 'beech' ? FLORA_KIND.beech : FLORA_KIND.maple;
          const shade = crown === 'oak' ? MAPLE_TINTS[5] : crown === 'beech' ? MAPLE_TINTS[3]
            : crown && tint[1] > tint[0] ? MAPLE_TINTS[seed % 5]! : tint;
          b.plant(kind, x, y, z, yaw, (.7 + growth * .5) * (1 - (deep ? .38 : .23) * vista), ...shade, seed);
        }
      }
    }
    for (let n = 5 + Math.floor(random() * 3); n > 0; n--) {
      const across = random() * 2 - 1, edgeward = Math.sign(across) * Math.sqrt(Math.abs(across));
      leaf(b, random, rest(edgeward * (w - .6), false), .02, random() - .5, gold);
    }
  }
}

/** A few planted cherries on the station approach in the spring picture. These are
 * separate from the wild groves. Halfway between the 16 m lamps and utility poles,
 * each tree shares the chunk's one blossom template, with a different turn and stature. */
function stationCherries(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number): void {
  if (!isRealPicture() || layout.course.storySummer || from > 344 || to <= -56
    || !layout.landmarks.some(site => site.kind === 'nikko-station')) return;
  const crossings = streetCrossings(layout);
  // Keep the station trees in two small groups. The long cherry avenue lies east of this route.
  for (const [p, side] of [[-56, 1], [-24, 1], [8, -1], [24, 1], [40, -1], [72, 1], [88, -1],
    [232, 1], [280, -1], [312, 1], [344, -1]] as const) {
    if (layout.street.riverside && p < 216) continue; // the gorge has its own avenue
    if (!layout.street.nikkoStations && side === 1 && p > 0 && p < 216) continue;
    if (p < from || p >= to || !inCourse(layout, p) || layout.districtAt(p, side) !== 'nikko'
      || crossings.some(c => Math.abs(c - p) < 5)) continue;
    const w = routeFrame(b, layout, p), x = side * (w + 1.14), at = b.world(new THREE.Vector3(x, 0, 0));
    if (!periodCityPlantingClear(layout, at.x, at.z, .93) || !roadPlantingClear(layout.course, at.x, at.z, .93)) continue;
    const y = verge(b, layout, at.y, x, 0, .45, layout.groundHeightAt);
    if (y === null) continue;
    const own = seeded(hashInts(p, side, 1986));
    b.plant(FLORA_KIND.sakura, x, y, 0, own() * Math.PI * 2, .72 + own() * .11, 1.23, .8, .96, 0);
    b.colour.set('#82736d');
    b.box('stone', x - .43, x + .43, y - .09, y + .22, -.6, .6);
    b.colour.set('#3d302d');
    b.flat('ground', x - .34, x + .34, -.51, .51, y + .231, 1);
  }
}

/** The riverside lots face a pedestrian walk over the bank rather than a
 * regular pavement. Hang the matching pennants and wires beside their doors. */
function innWalk(layout: PeriodCityLayout, p: number, side: PeriodSide): boolean {
  if (side !== -1 || p < 0 || layout.street.hakone1986) return false;
  return layout.street.riverside === 'hakone' ? p < 196
    : layout.street.riverside === 'nikko' && (p === 0 || (p >= 58 && p < 212));
}

/** Build the street furniture whose progress falls in [from, to). */
export function buildStreet(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number): void {
  stationCherries(b, layout, from, to);
  stationGuide(b, layout, from, to);
  const crossings = streetCrossings(layout);
  for (const p of crossings) if (p >= from && p < to) { const w = routeFrame(b, layout, p); crossing(b, w); }
  for (let k = Math.ceil(from / STATION); k * STATION < to; k++) {
    const p = k * STATION;
    if (k % 2 || !inCourse(layout, p) || crossings.some(c => Math.abs(c - p) < 14)) continue;
    for (const side of [-1, 1] as PeriodSide[]) {
      if (layout.street.nikkoStations && (daiyaRoadside(p, side) || nikkoFrontage(p, side))) continue;
      if (layout.street.hakone1986 && (side === 1 && p >= 4430 && p <= 4495 || p >= 5835 && hakoneRoadside(p, side))) continue;
      if ((layout.street.nikkoStations || layout.street.hakone1986) && approachAt(layout.landmarks, p, side, 1)) continue;
      if (approachAt(layout.railApproaches, p, side, .75)) continue;
      if (layout.street.approaches && (onMountainDeck(layout.crossings, p) || approachAt(layout.street.approaches, p, side, 1))) continue;
      const water = innWalk(layout, p, side);
      if (!water && !SHOPPING.has(layout.districtAt(p, side))) continue;
      // The overhead guide's support occupies the same kerb strip. Stagger
      // the right-hand shopping lamp without moving its opposite number.
      const besideGuide = side === -1 && layout.street.guides.some(g => apart(layout, g.p, p) < .6);
      const w = routeFrame(b, layout, besideGuide ? p + 1.2 : p);
      // Keep random shop adverts away from identified frontages, such as
      // the former banks on Nanokamachi. Their lamps fly the race banner.
      const frontage = layout.landmarks.find(l =>
        l.side === side && l.clearance < 6 && apart(layout, l.p, p) <= l.length / 2);
      // Keep the corner entrance and the two colonnades clear on Nanokamachi.
      if (isRealPicture() && (frontage?.kind === 'koriyama-bank' || frontage?.kind === 'takiya-office'
        || frontage?.kind === 'shirokiya')) continue;
      const roll = hashInts(k, side, 7) >>> 0;
      const district = water ? (layout.street.nikkoStations ? 'nikko' : 'onsen') : layout.districtAt(p, side);
      const banner = isRealPicture()
        ? noboriDesign(b, district, k / 2, side, !!frontage, roll, layout.street.nikkoStations ? nikkoTown : layout.street.hakone1986 ? hakoneTown : undefined)
        : water || (k / 2) % 2 === 0 || frontage ? SORA_NOBORI[roll % SORA_NOBORI.length]! : anyNobori(roll);
      if (water) {
        // Offset from the utility pole and the row of spectators.
        const setback = routeFrame(b, layout, p + INN_LAMP_OFFSET);
        resortLamp(b, side * (setback + 1.03), banner, roll, !!frontage);
      } else if (isRealPicture() && (district === 'onsen' || district === 'nikko')) {
        resortLamp(b, side * (w + 1.25), banner, roll, !!frontage);
      } else shoppingLamp(b, side * (w + 1.25), 0, banner, (roll % 997) / 997, besideGuide ? p + 1.2 : p);
    }
  }
  // Utility poles, and the wires from each to the next pole on its side (and, from some, across the road to the
  // other side's next pole): hung in this chunk even where they reach into the next.
  for (let k = Math.ceil(from / STATION); k * STATION < to; k++) for (const side of [-1, 1] as PeriodSide[]) {
    if (!poleAt(layout, k, side)) continue;
    const { p, at, x } = polePosition(layout, k, side), roll = (hashInts(k, side, 53) >>> 0) / 4294967296;
    b.frame(at.x, at.y, at.z, at.heading);
    const town = !!layout.street.autumn;
    if (isRealPicture() && !town && roll >= .75 && b.junctionModel) {
      // Joint boxes occupy a subset of the four-wire runs. Their offset
      // follows the cable, so keep the same orientation on both kerbs.
      b.junctionModel(x);
    } else if (isRealPicture()) {
      const transformer = roll < .35 && !!b.transformerModel;
      if (transformer) b.transformerModel!(x);
      lineGear(b, x, hashInts(k, side, 71), transformer, town);
    } else utilityPole(b, x, side, roll);
    // Use the surveyed pole sites, with their sight-line and approach exclusions.
    // Skip the lamp pennants at this same station and the low riverside walk.
    const marker = hashInts(k, side, 1986) >>> 0;
    if (isRealPicture() && marker % 5 < 3 && !SHOPPING.has(layout.districtAt(p, side)) && !innWalk(layout, p, side)) {
      clubMarker(b, x, marker >>> 8);
    }
    if (town) poleExtras(b, x, side, (hashInts(k, side, 59) >>> 0) % 100 < 35);
    const lines: [Vec3, Vec3, number][] = [];
    const next = k + POLE_STATIONS;
    if (poleAt(layout, next, side)) {
      const end = polePosition(layout, next, side);
      for (const point of town ? [...WIRE_POINTS, ...LOW_CABLES] : WIRE_POINTS) {
        const a = wireEnd(b, layout, p, x, point), c = wireEnd(b, layout, end.p, end.x, point);
        lines.push([a, c, point[1] < 6 ? 1.1 : point[1] < 8 ? .9 : .55]);
      }
    }
    const across = k + POLE_STATIONS / 2;
    if (side > 0 && roll > .45 && poleAt(layout, across, -1)) {
      const end = polePosition(layout, across, -1);
      lines.push([wireEnd(b, layout, p, x, WIRE_POINTS[1]!), wireEnd(b, layout, end.p, end.x, WIRE_POINTS[1]!), .7]);
    }
    b.frame(b.originX, 0, b.originZ, 0);
    for (const [a, c, sag] of lines) wire(b, a, c, sag);
  }
  for (const p of layout.street.footbridges) if (p >= from && p < to && inCourse(layout, p)) {
    // The plate names the nearest place on the guide signs.
    const near = [...layout.street.guides].sort((a, c) => apart(layout, a.p, p) - apart(layout, c.p, p))[0];
    footbridge(b, layout, p, near?.sign ?? 0);
  }
  for (let k = Math.ceil(from / STATION); k * STATION < to; k++) {
    const p = k * STATION;
    const right = layout.districtAt(p, -1), left = layout.districtAt(p, 1);
    if (left === 'ravine' || right === 'ravine' || layout.railApproaches.some(a => Math.abs(a.p - p) < 12)) continue;
    if (layout.street.approaches && (onMountainDeck(layout.crossings, p) || approachAt(layout.street.approaches, p, -1, 1))) continue;
    if (!inCourse(layout, p) || !(BANNERED.has(right) || BANNERED.has(left)) || UNSTRUNG.has(right) || UNSTRUNG.has(left) || !bannerStation(k)) continue;
    if (!openStraight(layout, p) || streetCrossings(layout).some(c => apart(layout, c, p) < 20)
      || layout.street.guides.some(g => apart(layout, g.p, p) < 30)) continue;
    const roll = hashInts(k, 44) >>> 0, w = routeFrame(b, layout, p);
    streetBanner(b, w, roll % NEON_COUNTS.banner, (roll % 991) / 991);
  }
  for (const g of layout.street.guides) if (g.p >= from && g.p < to && inCourse(layout, g.p)) {
    const w = routeFrame(b, layout, g.p); guide(b, w, g.sign);
  }
  for (const a of layout.street.arches ?? []) if (a.kind === 'heian-torii' && a.p >= from && a.p < to && inCourse(layout, a.p)) {
    const w = routeFrame(b, layout, a.p); heianTorii(b, w);
  }
  // Rock sheds, tied-arch bridges, railway girders and viaducts follow the road's own line (road-structures.ts).
  buildRoadStructures(b, layout, from, to);
  for (const m of layout.street.markers ?? []) if (m.p >= from && m.p < to && inCourse(layout, m.p)) {
    const w = routeFrame(b, layout, m.p);
    curveBoard(b, m.side * (w + .9), IROHA.indexOf(m.text), isRealPicture() && layout.street.mountainWoods === 'irohazaka');
  }
  if (layout.street.litter?.length) {
    const stations = bankStations(layout);
    leafLitter(b, layout, from, to, stations);
    for (let k = Math.ceil(from / 5) * 5; k < to; k += 5) {
      if (!inCourse(layout, k) || !layout.street.litter?.some(([start, end]) => k >= start && k < end)) continue;
      const turn = hairpinTurn(layout, k);
      if (Math.abs(turn) < 1.2 || Math.abs(hairpinTurn(layout, k - 5)) > Math.abs(turn) || Math.abs(hairpinTurn(layout, k + 5)) >= Math.abs(turn)) continue;
      const side: PeriodSide = turn > 0 ? -1 : 1, w = routeFrame(b, layout, k);
      // In front of any retaining wall's foot, just behind the guard rail.
      curveMirror(b, side * (w + 1.3), side, layout.street.mountainWoods === 'irohazaka');
    }
    retainingWalls(b, layout, from, to, stations);
    parapets(b, layout, from, to, stations);
  }
  b.frame(0, 0, 0, 0);
}

/** A curve board on its post at the road edge, facing the approaching traffic. */
function curveBoard(b: CityMeshBuilder, x: number, kana: number, detailed: boolean): void {
  if (kana < 0) return;
  if (detailed) {
    // Keep the post and back straps behind the ink, even at a grazing angle.
    b.tint('#787d7a').cylinder('metal', x, 0, .16, .064, 2.34, 8);
    for (const y of [.66, 1.05, 1.29]) {
      b.tint('#473b32').cylinder('metal', x, y, .16, .069, .17, 8);
      b.tint('#ffb53d').cylinder('metal', x, y + .04, .16, .072, .09, 8);
    }
    b.tint('#383734').box('metal', x - .54, x + .54, 1.44, 2.52, -.04, .086);
    b.tint('#e3dcc5').box('metal', x - .513, x + .513, 1.467, 2.493, -.056, -.031);
    b.tint('#51483e').box('metal', x - .56, x + .56, 2.51, 2.55, -.117, .12);
    b.print = signPrint('kana', kana);
    b.tint('#ffffff').front('sign', x - .5, x + .5, 1.48, 2.48, -.065);
    return;
  }
  b.colour.set('#8e9396'); b.box('metal', x - .05, x + .05, 0, 1.75, -.05, .05, 'b');
  b.colour.set('#3a3d42'); b.box('metal', x - .44, x + .44, 1.35, 2.23, .02, .1, 'b');
  b.print = signPrint('kana', kana); b.colour.set('#ffffff'); b.front('sign', x - .4, x + .4, 1.39, 2.19, 0);
}

/**
 * Heian Jingū's great torii (1929) across Jingū-michi: vermilion concrete
 * pillars 24.4 m high on black bases, a black kasagi lintel 33.9 m long with
 * upswept ends, the nuki tie beam and the central plaque.
 */
function heianTorii(b: CityMeshBuilder, w: number): void {
  // Use the smooth painted finish for the gate. The landmark material cuts stone joints into every upright face.
  const real = isRealPicture(), paint = real ? 'metal' : 'floodlit';
  const vermilion = real ? '#ff4121' : '#c8402e', black = '#262022', x = w + 4.4, top = 24.4;
  // Bake the paired uplights into the lacquer, keeping the metal's live specular response.
  const lacquer = (wash: number) => b.colour.set(vermilion).multiplyScalar(real ? wash : 1);
  for (const side of [-1, 1]) {
    b.colour.set(black); b.cylinder('stone', side * x, 0, 0, 2.3, 2.2, 14);
    if (real) {
      // A lacquer collar over the foot and a stepped cap where the lintel rests on the post.
      b.cylinder('metal', side * x, 2.1, 0, 2.38, .2, 24);
      b.cylinder('metal', side * x, top - 2.65, 0, 2.05, .36, 24);
      lacquer(3.6);
      b.cylinder('metal', side * x, top - 2.95, 0, 1.92, .3, 24);
      b.box('metal', side * x - 2, side * x + 2, top - 2.3, top - 1.5, -1.65, 1.65, '');
      // Round pillars, the light strongest on the inner shoulders.
      for (let i = 0; i < 40; i++) {
        const a = i * Math.PI / 20, c = (i + 1) * Math.PI / 20, mid = (a + c) / 2;
        const point = (angle: number, y: number): Vec3 =>
          [side * x + 1.8 * Math.cos(angle), y, 1.8 * Math.sin(angle)];
        const wash = Math.max(0, -.44 * side * Math.cos(mid) - .9 * Math.sin(mid));
        lacquer(1.33 + 4.65 * wash ** 2);
        b.face('metal', [point(a, 2.2), point(c, 2.2), point(c, top - 2), point(a, top - 2)], [Math.cos(mid), 0, Math.sin(mid)]);
      }
    } else {
      b.colour.set(vermilion); b.cylinder(paint, side * x, 2.2, 0, 1.8, top - 4.2, 14);
    }
  }
  lacquer(5.5);
  b.box(paint, -x - 3.4, x + 3.4, 17.2, 18.8, -.9, .9, '');
  lacquer(4.4);
  b.box(paint, -x - .6, x + .6, top - 2.3, top - 1.2, -1.2, 1.2, '');
  if (real) {
    lacquer(8.5);
    b.box('metal', -x - 3.43, x + 3.43, 18.69, 18.82, -.965, .965, 'b');
    b.box('metal', -x - 1, x + 1, top - 1.35, top - 1.21, -1.36, 1.36, 'b');
  }
  b.colour.set(black);
  b.box('wall', -x - 1, x + 1, top - 1.2, top, -1.5, 1.5, '');
  // The kasagi's ends sweep up past the pillars.
  for (const side of [-1, 1]) {
    const x0 = side * (x + 1), x1 = side * (x + 6.6);
    b.face('wall', [[x0, top, -1.5], [x1, top + 1.1, -1.5], [x1, top + 1.1, 1.5], [x0, top, 1.5]], [0, 1, 0]);
    b.face('wall', [[x0, top - 1.2, -1.5], [x1, top - .3, -1.5], [x1, top + 1.1, -1.5], [x0, top, -1.5]], [0, 0, -1]);
    b.face('wall', [[x0, top - 1.2, 1.5], [x1, top - .3, 1.5], [x1, top + 1.1, 1.5], [x0, top, 1.5]], [0, 0, 1]);
    b.face('wall', [[x0, top - 1.2, -1.5], [x1, top - .3, -1.5], [x1, top - .3, 1.5], [x0, top - 1.2, 1.5]], [0, -1, 0]);
  }
  b.colour.set('#2e2a30'); b.box('wall', -1.6, 1.6, 18.8, top - 2.3, -.5, .5, '');
  b.colour.set('#d6a646'); b.front('metal', -1.2, 1.2, 19.4, top - 2.9, -.52);
  if (real) {
    b.colour.setRGB(.94, .44, .053);
    b.box('lamp', -1.35, 1.35, 19.08, 21.82, -.6, -.52, 'k');
    b.tint('#30232e').box('metal', -1.19, 1.19, 19.24, 21.66, -.69, -.61, 'k');
    // Gilded chrysanthemum in relief against the enamel panel.
    b.colour.setRGB(1.26, .56, .079);
    for (let i = 0; i < 16; i++) {
      const point = (r: number, offset = 0): Vec3 => {
        const a = (i + offset) * Math.PI / 8;
        return [Math.cos(a) * r, 20.45 + Math.sin(a) * r, -.71];
      };
      b.face('lamp', [point(.16), point(.86, -.44), point(1.05), point(.86, .44)], [0, 0, -1]);
      b.face('lamp', [[0, 20.45, -.72], point(.21), point(.21, 1)], [0, 0, -1]);
    }
  }
}
