import { buildWhole } from './build-slices';
import * as THREE from 'three';
import { WINDOW_KIND, type CityMeshBuilder, type CityMaterialKey, type Vec3 } from './geometry';
import { CANAL_COPING, CANAL_DECK, HIGASHI, MOAT, RIVER, TOKYO_1986_STREET, canalDistance, hashInts, moatWidth, periodCityReach, periodCityRouteFrame, poseAt, seeded,
  isGyoen, landmarkFootprint, type PeriodCanal, type PeriodCityCourse, type PeriodCityLayout, type PeriodCrossing, type PeriodLandmark,
  type PeriodOpenRun } from './layout';
import type { PeriodDistant } from './skyline';
import { SIGN_REGIONS, SORA_BOARDS, signPrint } from './signs';
import { castleMaples, castleStones, castleTiles, moatCoping } from './aizu-moat';
import { buildLandmark, isBuildingLandmark } from './landmarks';
import { innGarden, innWalk } from './nara-inn';
import { museumOpening } from './fukushima-museum';
import { tamozawaBridge } from './tamozawa';
import { tokiwaBridge } from './tokiwa';
import { tamanooBridge } from './tamanoo';
import { hayakawa } from './hakone-bridges';
import { mountainBridge } from './mountain-bridge';
import { gardenDrive } from './nikko-garden';
import { nikkoStationSquare } from './nikko-stations';
import { taroSugi } from './taro-sugi';
import { tamozawaVillaSlices } from './tamozawa-villa';
import { daiyaSlices } from './daiya';
import { fujiyaHotel } from './fujiya';
import { fukuzumiro } from './fukuzumiro';
import { ichinoyu } from './ichinoyu';
import { yumotoPlaza } from './yumoto-plaza';
import { yumotoStation } from './yumoto-station';
import { buildOhiradai } from './ohiradai';
import { naramachiHouse } from './naramachi';
import { buildAizuStation } from './aizu-station';
import { buildAkechidaira } from './akechidaira';
import { buildKurokamidaira } from './kurokamidaira';
import { FLORA_KIND } from './flora';
import { irohaRoad } from './iroha-road';
import { kiyotakiRoad } from './kiyotaki-road';
import { daimyoHall } from './daimyo-hall';
import { arasawa } from './arasawa';
import { isRealPicture } from '../graphics';
import { approachAt, onMountainDeck } from './fixtures';
import { wakakusaLookout } from './wakakusa-lookout';
import { wakakusa } from './wakakusa';
import { KOFUKUJI_CHUNK, kofukujiHalls } from './kofukuji-halls';
import { museumLawn } from './nara-civic';
import { bellCourt, daibutsuCourt, kasugaCourt, sarusawaCourt } from './nara-courts';
import { BELL, BELL_END, BELL_START, COURT_END, COURT_START, DAIBUTSU_BEND, KASUGA_GATE, NANENDO, naraOpening } from './nara-sites';
import { kasugaPark } from './kasuga-park';
import { kasugaPool, KASUGA_BEND } from './kasuga-hollow';
import { kasugaLantern } from './kasuga-lantern';
import { sannomaru } from './sannomaru';
import { gyoen } from './gyoen';
import { gardenWalk, shrineCourt, shrineWalk } from './tokyo-parks';
import { palaceBridge } from './nijubashi';
import { nishiCourt, nishiCut, nishiOpening } from './nishi-court';
import { maruyama } from './maruyama';
import { NIJO } from './kyoto-sites';
import { kamoBridges } from './kamo-bridges';
import { nijoBank } from './nijo-bank';
import { castleGate } from './aizu-gate';
import { gateStair } from './aizu-crossing';
import { CASTLE_GATE, aizuGarden } from './aizu-walk';
import { higashiFrontage } from './higashi-frontage';
import { horikawaVerge } from './horikawa-verge';
import { okazakiBank, okazakiGarden, okazakiLantern, okazakiParapet, okazakiWater } from './okazaki-garden';
import { ploughedBank } from './ploughed-bank';
import { poolKerb, shopPool, shopPools, tradeHue } from './shop-light';

/**
 * The palace side of the route: Uchibori's moats (a grass bank, dark water,
 * the battered stone wall 石垣 with white plaster walls and a turret), the
 * Kitanomaru park lawns and the Yasukuni shrine front with its great torii.
 * Strips follow the route, drawn perpendicular to it in world space.
 */
export const STEP = 4;
export const SIDEWALK = 1.67;

/** A world-space quad wound to face `hint`, with its true normal. */
export function quad(b: CityMeshBuilder, key: CityMaterialKey, a: Vec3, c: Vec3, d: Vec3, e: Vec3, hint: Vec3): void {
  const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = e[0] - a[0], vy = e[1] - a[1], vz = e[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const length = Math.hypot(nx, ny, nz) || 1;
  nx /= length; ny /= length; nz /= length;
  if (nx * hint[0] + ny * hint[1] + nz * hint[2] < 0) { nx = -nx; ny = -ny; nz = -nz; }
  b.face(key, [a, c, d, e], [nx, ny, nz]);
}

export interface Section { readonly p: number; readonly x: number; readonly y: number; readonly z: number; readonly cx: number; readonly cz: number; readonly width: number; readonly reach: number }
export function sections(layout: PeriodCityLayout, run: PeriodOpenRun, from: number, to: number, max: number,
  extra: readonly number[] = []): Section[] {
  const list: Section[] = [];
  const add = (p: number) => {
    const at = poseAt(layout.course, p);
    list.push({ p, x: at.x, y: at.y, z: at.z, cx: Math.cos(at.heading) * run.side, cz: -Math.sin(at.heading) * run.side,
      width: at.width, reach: periodCityReach(layout, p, run.side, max) });
  };
  // Extra sections (where a canal passes under the road) between the regular ones, so the strips meet its walls.
  const extras = extra.filter(p => p > from && p < to).sort((a, b) => a - b);
  for (let p = from; ; p = Math.min(to, p + STEP)) {
    while (extras.length && extras[0]! < p) add(extras.shift()!);
    add(p);
    if (p >= to) break;
  }
  return list;
}
/** A point `e` metres beyond the road edge, `dy` above the road. */
export const at = (s: Section, e: number, dy: number): Vec3 => [s.x + s.cx * (s.width + e), s.y + dy, s.z + s.cz * (s.width + e)];
export const UP: Vec3 = [0, 1, 0];
const toRoad = (s: Section): Vec3 => [-s.cx, 0, -s.cz];
const away = (s: Section): Vec3 => [s.cx, 0, s.cz];
/** A strip between two sections from (e0, y0) to (e1, y1). */
export function strip(b: CityMeshBuilder, key: CityMaterialKey, s0: Section, s1: Section, e0: (s: Section) => number, y0: number,
  e1: (s: Section) => number, y1: number, hint: (s: Section) => Vec3): void {
  quad(b, key, at(s0, e0(s0), y0), at(s1, e0(s1), y0), at(s1, e1(s1), y1), at(s0, e1(s0), y1), hint(s0));
}

/** The moat cross-section clipped to the clear reach beside the road. */
function profile(s: Section): { water: number; wall: number; top: number } {
  let water = moatWidth(s.p), platform: number = MOAT.platform;
  const room = s.reach - 4 - (MOAT.water + MOAT.batter);
  if (water + platform > room) { platform = Math.max(4, room - water); water = Math.max(6, Math.min(water, room - platform)); }
  const wall = MOAT.water + water;
  return { water, wall, top: wall + MOAT.batter + platform };
}

function moat(b: CityMeshBuilder, layout: PeriodCityLayout, run: PeriodOpenRun, from: number, to: number): void {
  const list = sections(layout, run, from, to, MOAT.water + 48 + MOAT.batter + MOAT.platform + 4);
  const grass = new THREE.Color('#5d6b45'), bank = new THREE.Color('#4f5e3c'), curb = new THREE.Color('#9a958a');
  const stone = new THREE.Color('#a19a8c'), plaster = new THREE.Color('#ebe5d6'), tile = new THREE.Color('#3e4248');
  const real = isRealPicture();
  const tsuruga = real && b.signs === SIGN_REGIONS.aizu;
  const uchibori = real && layout.street === TOKYO_1986_STREET;
  const nijo = real && b.signs === SIGN_REGIONS.kyoto;
  const tiled = tsuruga || nijo;
  const lanternWalk = tiled || uchibori;
  // A narrower outer moat than Uchibori. Keep the back edge of the
  // platform at the terrain cut, under the rear stand of trees.
  const wallAt = (s: Section) => {
    const { wall } = profile(s);
    if (nijo) return Math.min(wall, NIJO.crest - MOAT.batter);
    return tsuruga ? MOAT.water + (wall - MOAT.water) * .29 : wall;
  };
  // The high water line leaves a narrow grassy lip under the trees.
  // Keep the original stonework and arch footings below the surface.
  const level = tsuruga ? -1.62 : lanternWalk ? -.82 : MOAT.level;
  const shore = lanternWalk ? MOAT.bank + 1.35 : MOAT.water;
  // Keep an open iron railing along the cherry walk. Its low stone foot
  // leaves a view of the water even from the low chase camera.
  for (let i = 0; i < list.length - 1; i++) {
    const s0 = list[i]!, s1 = list[i + 1]!;
    const cherries = uchibori && run.side === 1 && !layout.course.storySummer && layout.districtAt(s0.p, -1) === 'residential';
    const p = (s0.p+s1.p)/2;
    const gate = nijo ? NIJO.gate : CASTLE_GATE;
    const gateBay = tiled && Math.abs(p-gate)<16 || nijo && Math.abs(p-NIJO.turret)<4;
    const landing = tiled && Math.abs(p-gate)<4;
    const foot = landing ? .1 : uchibori ? .18 : .5;
    if (profile(s0).wall < MOAT.water + 4) continue;
    const across = !nijo && causeway(layout, run.side, p);
    if (across) {
      // An earth causeway (土橋) to a palace gate: gravel at road level, dressed-stone sides.
      b.colour.set('#a39e8e'); strip(b, 'ground', s0, s1, () => SIDEWALK, -.05, s => profile(s).wall + MOAT.batter * .5, -.05, () => UP);
      for (const [s, other] of [[s0, list[i - 1]], [s1, list[i + 2]]] as const) {
        if (other && causeway(layout, run.side, (s.p + other.p) / 2)) continue;
        const forward = s === s0 ? -1 : 1, hint: Vec3 = [-s.cz * forward * run.side, 0, s.cx * forward * run.side];
        b.colour.copy(stone);
        quad(b, 'stone', at(s, MOAT.bank, -.05), at(s, profile(s).wall, -.05), at(s, profile(s).wall, MOAT.level - .3), at(s, MOAT.bank, MOAT.level - .3), hint);
      }
      continue;
    }
    b.colour.copy(grass);
    strip(b, 'ground', s0, s1, () => SIDEWALK, -.05, () => MOAT.curb, -.05, () => UP);
    // A low dressed-stone curb with a pipe rail along the moat edge.
    b.colour.copy(curb);
    strip(b, 'stone', s0, s1, () => MOAT.curb, -.1, () => MOAT.curb, foot, toRoad);
    strip(b, 'stone', s0, s1, () => MOAT.curb, foot, () => MOAT.curb + .3, foot, () => UP);
    strip(b, 'stone', s0, s1, () => MOAT.curb + .3, foot, () => MOAT.curb + .3, -.1, away);
    const post = at(s0, MOAT.curb + .15, 0);
    if (tiled && !landing) moatCoping(b, s0, s1, at(s0, MOAT.curb, 0), at(s1, MOAT.curb, 0));
    else if (!tiled) {
      b.colour.set('#3a3a3e');
      strip(b, 'metal', s0, s1, () => MOAT.curb + .15, .98, () => MOAT.curb + .15, 1.04, toRoad);
      if (uchibori) {
        b.colour.set('#9a775c');
        strip(b, 'metal', s0, s1, () => MOAT.curb + .15, 1.04, () => MOAT.curb + .235, 1.04, () => UP);
        b.colour.set('#3a3a3e');
      }
      b.frame(post[0], post[1] + .5, post[2], Math.atan2(s0.cx, s0.cz));
      b.box('metal', -.04, .04, foot - .5, .52, -.04, .04, 'b');
      b.frame(0, 0, 0, 0);
    }
    // Round 26 NATURE (real picture only): clipped azalea mounds (躑躅) along the grass under the cherries, about a metre
    // tall at most, so they hide no more of the water than the rail does.
    if (real && !landing) {
      const shrubs = seeded(hashInts(Math.round(s0.p / STEP), run.side, 263)), yaw = Math.atan2(s0.cx, s0.cz);
      for (let k = 0; k < 2; k++) {
        const base = at(s0, SIDEWALK + .65 + shrubs() * .55, -.05);
        b.frame(base[0], base[1], base[2], yaw);
        b.plant(FLORA_KIND.bush, (k + shrubs() * .6) * STEP / 2, 0, 0, shrubs() * Math.PI * 2, (.95 + shrubs() * .3) * (uchibori ? .55 : 1),
          .24 + shrubs() * .08, .34 + shrubs() * .08, .1, Math.floor(shrubs() * 1000));
        b.frame(0, 0, 0, 0);
      }
    }
    if (lanternWalk && !landing && Math.round(s0.p / STEP) % 4 === 0) {
      // Granite bollards with a bronze hood and warm frosted panes.
      b.frame(post[0], post[1] + .48, post[2], Math.atan2(s0.cx, s0.cz));
      b.colour.set('#a89b8a');
      b.box('stone', -.14, .14, foot - .5, .59, -.14, .14, 'b');
      b.colour.set('#443a37');
      b.box('metal', -.2, .2, .58, .65, -.2, .2);
      b.box('metal', -.23, .23, .91, .97, -.23, .23);
      if (tiled) {
        b.tint('#413243').gableRoof('roof', -.2, .2, -.2, .2, .97, .15, .06);
        b.gableEnds('metal', -.2, .2, -.2, .2, .97, .15);
        for (const x of [-.14, .14]) for (const z of [-.14, .14])
          b.box('metal', x - .012, x + .012, .65, .91, z - .012, z + .012, 'bt');
      }
      b.animation = [0, 3]; b.colour.set('#ffca81');
      if (tiled) b.colour.setRGB(2.2, .94, .18);
      b.box('lamp', -.13, .13, .65, .91, -.13, .13, 'bt');
      b.animation = [0, 0];
      b.beacon(0, .78, 0, 1, .52, .13, .27);
      b.frame(0, 0, 0, 0);
    }
    b.colour.copy(grass);
    strip(b, 'ground', s0, s1, () => MOAT.curb + .3, -.05, () => MOAT.bank, -.05, () => UP);
    b.colour.copy(bank);
    strip(b, 'ground', s0, s1, () => MOAT.bank, -.05, () => shore, level, () => UP);
    // The untextured water material keeps the two stations in the unused
    // vertex colour. The blue flag distinguishes this reach from other water.
    // In the lantern-bank water shader, 12 units are one reflection.
    // The stone lanterns here are sixteen metres apart.
    if (tiled) b.colour.setRGB(s0.p * .75 / 8192, s1.p * .75 / 8192, .375);
    else if (lanternWalk) b.colour.setRGB(s0.p / 8192, s1.p / 8192, 0);
    else b.colour.set('#ffffff');
    // The wall slopes away from the road above its toe. Carry high water
    // beneath the stone face so no sliver of the ground shows behind it.
    strip(b, 'water', s0, s1, () => shore, level, s => wallAt(s) + (lanternWalk ? 1 : 0), level, () => UP);
    // The far wall: battered dressed stone rising out of the water.
    b.colour.copy(stone);
    strip(b, 'stone', s0, s1, wallAt, MOAT.level - .2, s => wallAt(s) + MOAT.batter, MOAT.top, toRoad);
    const crest = (s: Section) => at(s, wallAt(s) + MOAT.batter, MOAT.top);
    if (lanternWalk) {
      castleStones(b, s0, s1, crest(s0), crest(s1), level, tiled ? 'tsuruga' : 'uchibori');
    }
    if (nijo) {
      nijoBank(b,s0,crest(s0));
      if (Math.abs(s0.p - NIJO.gate) >= 20)
        castleMaples(b,s0,crest(s0),profile(s0).top - wallAt(s0) - MOAT.batter,NIJO.turret,!!layout.course.storySummer);
    }
    if (tsuruga) {
      // The course turns through a right angle at the turret, exposing
      // the return wall across the water on the approach to the bend.
      const rear = (s: Section) => at(s, profile(s).top, MOAT.top);
      castleStones(b, s0, s1, rear(s0), rear(s1), level, 'return');
      if (s0.p === CASTLE_GATE) {
        const [x,y,z] = crest(s0);
        b.frame(x,y,z,Math.atan2(s0.cx,s0.cz));
        castleGate(b);
        b.frame(...at(s0, 0, 0), Math.atan2(s0.cx, s0.cz));
        gateStair(b, wallAt(s0) + MOAT.batter);
        b.frame(0,0,0,0);
      }
      if (Math.abs(s0.p - CASTLE_GATE) >= 20)
        castleMaples(b, s0, crest(s0), profile(s0).top - wallAt(s0) - MOAT.batter,
          (run.start + run.end) / 2, !!layout.course.storySummer);
    }
    if (lanternWalk && !gateBay && Math.round(s0.p / STEP) % 4 === 0) {
      const base = at(s0, wallAt(s0) + MOAT.batter + .53, MOAT.top);
      b.frame(base[0], base[1], base[2], Math.atan2(s0.cx, s0.cz));
      b.colour.set('#3d3c40');
      b.box('metal', -.07, .07, -.05, 1.63, -.07, .07, 'b');
      b.box('metal', -.37, .37, 2.05, 2.15, -.37, .37);
      if (uchibori) {
        b.box('metal', -.29, .29, 1.55, 1.63, -.29, .29);
        for (const u of [-.22,.22]) b.box('metal', u - .022, u + .022, 1.63, 2.05, -.25, -.22);
      }
      b.animation = [0, 3]; b.colour.set('#ffc781');
      if (uchibori) b.colour.setRGB(3.2, cherries ? .76 : 1.16, .22);
      b.box('lamp', -.22, .22, 1.63, 2.05, -.22, .22, 'bt');
      b.animation = [0, 0];
      b.beacon(0, 1.83, 0, 1.4, .65, .16, cherries ? 1.67 : uchibori ? 1.25 : .56);
      b.frame(0, 0, 0, 0);
    }
    b.colour.copy(grass);
    strip(b, 'ground', s0, s1, s => wallAt(s) + MOAT.batter, MOAT.top, s => profile(s).top, MOAT.top, () => UP);
    b.colour.copy(shade(stone, .7));
    strip(b, 'stone', s0, s1, s => profile(s).top, MOAT.top, s => profile(s).top, tsuruga ? level - .2 : -.3, away);
    if (gateBay) continue;
    // Black pines (黒松) along the top of a castle moat's wall, leaning out over the water (the autumn routes' Tsuruga-jō
    // and Nijō-jō; flora.ts), one every eight to twelve metres. Round 26: the real picture plants them on the palace's
    // banks too (Uchibori's black pines), so the far wall has a skyline.
    if (layout.street.autumn || real) {
      const station = Math.round(s0.p / STEP), pines = seeded(hashInts(station, run.side, 61));
      if (station % 3 === 0 && pines() < .8 && !(nijo && Math.abs(s0.p-NIJO.turret)<12)) {
        const base = at(s0, wallAt(s0) + MOAT.batter + (tiled ? 3.8 : 1) + pines() * 3, MOAT.top);
        b.frame(base[0], base[1], base[2], Math.atan2(s0.cx, s0.cz));
        // Local -Z faces the road (the lot frame's convention), so a pine leans toward the water at a yaw near pi.
        // At Chidorigafuchi the bank facing Ichibancho carries another
        // row of blossoms. Retain dark pines in gaps along the crest.
        const yaw = Math.PI + (pines() - .5) * 1.2, scale = .8 + pines() * .45, seed = Math.floor(pines() * 1000);
        if (cherries && seed % 4) b.plant(FLORA_KIND.sakura, 0, 0, 0, yaw, scale, 1.55, .51, .85, seed);
        else b.plant(FLORA_KIND.pine, 0, 0, 0, yaw, scale, .1, .2, .09, seed);
        b.frame(0, 0, 0, 0);
      }
    }
    // White plaster walls (塀) with a tiled cap along some stretches.
    const random = seeded(hashInts(Math.floor(s0.p / 120), run.side, 77));
    if (tiled || random() < .45) {
      const e = (s: Section) => wallAt(s) + MOAT.batter + 1.2;
      b.colour.copy(shade(stone, .85)); strip(b, 'stone', s0, s1, e, MOAT.top, e, MOAT.top + .5, toRoad);
      b.colour.copy(plaster).multiplyScalar(tiled ? 2.9 : 1);
      strip(b, tiled ? 'tsuiji' : 'wall', s0, s1, e, MOAT.top + .5, e, MOAT.top + 2.1, toRoad);
      if (tiled) {
        b.colour.set('#423746');
        strip(b, 'roof', s0, s1, s => e(s) - .45, MOAT.top + 1.88, s => e(s) - .45, MOAT.top + 2.05, toRoad);
        strip(b, 'roof', s0, s1, s => e(s) + .15, MOAT.top + 2.38, s => e(s) + .15, MOAT.top + 2.67, toRoad);
        const edge = (s: Section) => at(s, e(s) - .45, MOAT.top + 2.05);
        castleTiles(b, s0, s1, edge(s0), edge(s1));
      }
      b.colour.copy(tile);
      strip(b, 'roof', s0, s1, s => e(s) - .45, MOAT.top + 2.05, s => e(s) + .25, MOAT.top + 2.45, s => [-s.cx * .7, .7, -s.cz * .7]);
      strip(b, 'roof', s0, s1, s => e(s) + .25, MOAT.top + 2.45, s => e(s) + .9, MOAT.top + 2.05, s => [s.cx * .7, .7, s.cz * .7]);
    }
  }
  // Earth causeways close the basin where the moat run starts and ends.
  for (const [s, forward] of [[list[0]!, 1], [list.at(-1)!, -1]] as const) {
    if (s.p !== run.start && s.p !== run.end) continue;
    const wall = wallAt(s), { top } = profile(s), hx = -s.cz * forward, hz = s.cx * forward;
    b.colour.copy(stone);
    quad(b, 'stone', at(s, MOAT.bank, -.05), at(s, wall + MOAT.batter, -.05), at(s, wall + MOAT.batter, MOAT.level - .3), at(s, MOAT.bank, MOAT.level - .3), [hx * run.side, 0, hz * run.side]);
    quad(b, 'stone', at(s, wall, -.05), at(s, top, -.05), at(s, top, MOAT.top), at(s, wall, MOAT.top), [hx * run.side, 0, hz * run.side]);
    b.colour.copy(grass);
    // Grass over the causeway covers the ground cut's ragged edge outside the run.
    const outside = { ...s, x: s.x - hx * 6 * run.side, z: s.z - hz * 6 * run.side };
    quad(b, 'ground', at(s, MOAT.bank, -.04), at(s, wall + MOAT.batter, -.04), at(outside, wall + MOAT.batter, -.04), at(outside, MOAT.bank, -.04), UP);
  }
  // A white two-storey turret (櫓) over the water at the middle of a long run.
  const middle = (run.start + run.end) / 2;
  if (!nijo && run.end - run.start > 380 && middle >= from && middle < to) {
    const s = sections(layout, run, middle, middle, 120)[0]!, wall = wallAt(s);
    const base = at(s, wall + MOAT.batter + 6, MOAT.top);
    b.frame(base[0], base[1], base[2], Math.atan2(s.cx, s.cz));
    turret(b);
    b.frame(0, 0, 0, 0);
  }
}

/** The moat's causeway half-length at a palace gate, if one stands at `p`. */
function causeway(layout: PeriodCityLayout, side: number, p: number): number {
  for (const l of layout.landmarks) if (l.side === side && (l.kind === 'sakurada-gate' || l.kind === 'hanzo-gate')
    && Math.abs(l.p - p) < (l.kind === 'sakurada-gate' ? 9 : 6)) return l.kind === 'sakurada-gate' ? 9 : 6;
  return 0;
}
/**
 * A palace gate across the moat, built from the road edge (z = 0): the
 * Korai-mon at the causeway's far end in a gap of the stone wall; Sakuradamon
 * adds the great white gatehouse (渡櫓) behind its square court.
 */
function gate(b: CityMeshBuilder, great: boolean, wall: number): void {
  const z = wall + MOAT.batter * .5, stone = '#a19a8c', timber = '#3a2a22', tile = '#3e4248';
  b.colour.set(stone);
  for (const [x0, x1] of [[-16, -5], [5, 16]] as const) b.box('stone', x0, x1, -.1, MOAT.top, z - 1.6, z + 2.6);
  b.colour.set(timber);
  for (const x of [-3.4, 3.4]) b.box('wall', x - .5, x + .5, -.05, 6.2, z - .8, z + .2);
  b.box('wall', -4.4, 4.4, 5.3, 6, z - .9, z + .3);
  b.colour.set(tile); b.gableRoof('roof', -4.8, 4.8, z - 1.6, z + 1, 6.2, 1.5, .5);
  b.colour.set(timber); b.gableEnds('wall', -4.8, 4.8, z - 1.6, z + 1, 6.2, 1.5);
  if (!great) return;
  // The court's walls and the gatehouse over its inner gateway.
  const g = z + 12;
  b.colour.set(stone);
  for (const x of [-16, 15]) b.box('stone', x, x + 1, -.1, MOAT.top, z + 2.6, g);
  b.box('stone', -18, -4, -.1, MOAT.top, g, g + 9); b.box('stone', 4, 18, -.1, MOAT.top, g, g + 9);
  b.box('stone', -4, 4, 5.4, MOAT.top, g, g + 9, 'b');
  b.colour.set('#2c2a2c'); b.box('wall', -18, 18, MOAT.top, MOAT.top + 1.3, g, g + 9, 'b');
  // The palace's gates and turrets were not floodlit in 1986 (the Outer Garden's lighting dates from 2016-18).
  b.colour.set('#ece6d8'); b.box('wall', -18, 18, MOAT.top + 1.3, MOAT.top + 4.8, g + .1, g + 8.9, 'b');
  b.colour.set('#202024'); for (const x of [-12, -6, 6, 12]) b.front('wall', x - .6, x + .6, MOAT.top + 2.2, MOAT.top + 3.4, g + .08);
  b.colour.set(tile); b.gableRoof('roof', -18.5, 18.5, g, g + 9, MOAT.top + 4.8, 2.6, 1.3);
  b.colour.set('#ece6d8'); b.gableEnds('wall', -18.5, 18.5, g, g + 9, MOAT.top + 4.8, 2.6);
}

/**
 * Nijubashi (二重橋): the double-arched granite bridge across the moat to the
 * palace's main gate, its six iron lanterns lit. Built from the road edge
 * (z = 0) across to the far wall; the water runs on under its arches.
 */
function nijubashi(b: CityMeshBuilder, wall: number): void {
  const granite = '#c8c2b4', deck = .7, start = MOAT.bank, span = wall - start, half = 3.6;
  const springing = MOAT.level + .3, radius = span * .2, centres = [start + span * .29, start + span * .71];
  const rise = (deck - .9 - springing) / radius;
  const under = (z: number) => {
    for (const c of centres) { const d = Math.abs(z - c); if (d < radius) return springing + Math.sqrt(radius * radius - d * d) * rise; }
    return MOAT.level - .3;
  };
  b.colour.set(granite); b.flat('stone', -half, half, start, wall, deck);
  for (let z = start; z < wall - .01; z += .5) {
    const z1 = Math.min(wall, z + .5), low = under((z + z1) / 2);
    b.colour.set(granite);
    b.side('stone', -half, z, z1, low, deck, -1); b.side('stone', half, z, z1, low, deck, 1);
    if (low > MOAT.level) { b.colour.set('#8a857a'); b.face('stone', [[-half, under(z), z], [half, under(z), z], [half, under(z1), z1], [-half, under(z1), z1]], [0, -1, 0]); }
  }
  b.colour.set(granite);
  for (const x of [-half, half - .4]) b.box('stone', x, x + .4, deck, deck + .9, start, wall);
  for (const t of [.18, .5, .82]) for (const x of [-half + .2, half - .2]) {
    const z = start + span * t;
    b.colour.set('#2a2a2e'); b.box('metal', x - .1, x + .1, deck + .9, deck + 3.7, z - .1, z + .1, 'b');
    b.colour.set('#ffd9a0'); b.box('lamp', x - .3, x + .3, deck + 3.7, deck + 4.4, z - .3, z + .3);
    b.colour.set('#2a2a2e'); b.box('metal', x - .38, x + .38, deck + 4.4, deck + 4.6, z - .38, z + .38, 'b');
  }
  gate(b, false, wall);
}

/** Fushimi-yagura-like: plaster walls over black boards, tiled roofs with deep eaves. */
function turret(b: CityMeshBuilder): void {
  b.colour.set('#2c2a2c'); b.box('wall', -7, 7, 0, 1.6, 0, 9, 'b');
  b.colour.set('#ece6d8'); b.box('wall', -7, 7, 1.6, 6, 0, 9, 'b');
  b.colour.set('#202024');
  for (const x of [-4.6, -1.6, 1.6, 4.6]) b.front('wall', x - .6, x + .6, 3.2, 4.4, -.02);
  b.colour.set('#3e4248'); b.gableRoof('roof', -7, 7, 0, 9, 6.4, 2.2, 1.4);
  b.colour.set('#ece6d8'); b.gableEnds('wall', -7, 7, 0, 9, 6.4, 2.2); b.box('wall', -4.8, 4.8, 6.2, 10, 1.6, 7.4, 'b');
  b.colour.set('#202024'); for (const x of [-2.4, 0, 2.4]) b.front('wall', x - .5, x + .5, 7.6, 8.6, 1.58);
  b.colour.set('#3e4248'); b.gableRoof('roof', -4.8, 4.8, 1.6, 7.4, 10.2, 2.1, 1.2);
  b.colour.set('#ece6d8'); b.gableEnds('wall', -4.8, 4.8, 1.6, 7.4, 10.2, 2.1);
}

/**
 * Where a section's line crosses a canal's channel and coping (metres beyond the road edge, from and to), or null: the
 * park's lawn and hedge stop at the coping and resume beyond it. Sampled every quarter metre out to `end`.
 */
function canalGap(canals: readonly PeriodCanal[], s: Section, end: number): readonly [number, number] | null {
  if (!canals.length || canalDistance(canals, ...xz(at(s, end / 2, 0))) > end / 2 + 2) return null;
  let first = -1, last = -1;
  for (let e = 0; e <= end; e += .25) {
    if (canalDistance(canals, ...xz(at(s, e, 0))) < CANAL_COPING) { if (first < 0) first = e; last = e; } else if (first >= 0) break;
  }
  return first < 0 ? null : [first, last + .25];
}
const xz = (v: Vec3): [number, number] => [v[0], v[2]];
/** Progress where each canal passes under the road, for extra sections there. */
function canalCrossings(layout: PeriodCityLayout): number[] {
  return canalBridges(layout).map(bridge => [bridge.p - bridge.along / 2, bridge.p + bridge.along / 2]).flat();
}

function park(b: CityMeshBuilder, layout: PeriodCityLayout, run: PeriodOpenRun, from: number, to: number): void {
  if (layout.street.nikkoStations && run.side === 1) {
    // The villa owns the graded wall, wicket and grounds on this stretch.
    const villa = layout.landmarks.find(l => l.kind === 'tamozawa-gate');
    if (villa && run.start >= villa.p - villa.length / 2 && run.start < villa.p + villa.length / 2) {
      from = Math.max(from, villa.p + villa.length / 2);
      if (from >= to) return;
    }
  }
  if (isRealPicture() && b.signs === SIGN_REGIONS.kyoto && run.side === -1 && run.start === 3536)
    return maruyama(b, layout, sections(layout, run, from, to, 66), stoneLantern);
  // Keep the formal forecourts at the National Theatre and Supreme Court.
  if (isRealPicture() && layout.street === TOKYO_1986_STREET && (run.side === 1 || run.start >= 3990))
    return gardenWalk(b, layout, run, sections(layout, run, from, to, 66));
  if (isRealPicture() && isGyoen(run, layout.landmarks))
    return gyoen(b, layout, run, sections(layout, run, from, to, 66), stoneLantern);
  if (isRealPicture() && run.side === -1 && layout.landmarks.some(l => l.kind === 'kasuga-torii' && l.p === run.start))
    return kasugaPark(b, layout, sections(layout, run, from, to, 66), stoneLantern);
  if (isRealPicture() && run.side === -1 && to > 4672 &&
      layout.landmarks.some(l => l.kind === 'fukushima-museum' && l.p >= run.start && l.p < run.end)) {
    sannomaru(b, layout, sections(layout, run, Math.max(4672, from), to, 66));
    if (from >= 4672) return;
    to = 4672;
  }
  if (isRealPicture() && run.side === -1 && to > 5580 && layout.localsAt(from)?.kind === 'deer')
    wakakusa(b, layout, run, from, to);
  const sea = layout.street.seaPark, seaward = (s: Section) => !!sea && sea.side === run.side && s.p >= sea.from && s.p <= sea.to;
  const canals = layout.street.canals ?? [];
  // A pair of lanterns every 16 m along the approach, between the walkway and the clipped hedge.
  // Anchor the spacing to the gate so the two rows agree even where their park chunks break differently.
  if (isRealPicture()) for (const arch of layout.street.arches ?? []) {
    if (arch.kind !== 'heian-torii') continue;
    okazakiGarden(b, layout, run, arch.p, from, to);
    for (let p = arch.p - 232; p < arch.p + 120; p += 16) {
      if (p < from || p >= to) continue;
      const pose = poseAt(layout.course, p), offset = run.side * (pose.width + 2.65);
      const x = pose.x + Math.cos(pose.heading) * offset, z = pose.z - Math.sin(pose.heading) * offset;
      const bank = canalDistance(canals, x, z) - CANAL_COPING;
      if (bank < .7) continue;
      b.frame(x, pose.y - .05, z, pose.heading);
      // High, square lanterns above the canal walk. At the foot of the
      // bridge leave the view over the coping open to the opposite shore.
      if (p <= arch.p - 88) okazakiLantern(b, true);
      else stoneLantern(b, p === arch.p - 72 ? .68 : 1);
      if (shopPools.value && bank > 2.7) {
        const yaw = pose.heading + run.side * Math.PI / 2;
        b.frame(x, pose.y, z, yaw);
        const kerb = poolKerb(layout.course, { p, side: run.side, x, z, yaw, width: 2.1 });
        shopPool(b, -1.05, 1.05, 2.65, 0, p <= arch.p - 88 ? 1.25 : .82, kerb, tradeHue('lanterns'));
      }
      b.frame(0, 0, 0, 0);
    }
  }
  const courts = layout.landmarks.filter((l): l is PeriodLandmark & { approach: number } =>
    l.approach !== undefined && l.side === run.side && l.p >= run.start && l.p < run.end);
  // The theatre gardener recalls black pines over sasa. Its main cherry planting
  // began in 2000. Anchor the trees to the route, independently of chunk cuts.
  for (const court of courts) {
    const theatre = court.kind === 'national-theatre';
    for (let station = Math.ceil(from / STEP); station * STEP < to; station++) {
      const p = station * STEP, along = Math.abs(p - court.p);
      if (along >= court.length / 2 || along <= court.approach / 2 + 3) continue;
      const rng = seeded(hashInts(station, run.side, 1966)), pose = poseAt(layout.course, p);
      const reach = periodCityReach(layout, p, run.side, court.clearance);
      b.frame(pose.x, pose.y - .05, pose.z, pose.heading);
      for (let row = 0; row < (theatre ? 3 : 1); row++) {
        const edge = 7 + row * 9 + rng() * 5;
        if (edge + 3 >= reach) continue;
        const x = run.side * (pose.width + edge);
        if (theatre && (station + row) % 2 === 0) {
          b.plant(FLORA_KIND.pine, x, 0, 0, rng() * Math.PI * 2, .68 + rng() * .3, .1, .2, .09, Math.floor(rng() * 1000));
        }
        b.plant(FLORA_KIND.bush, x, 0, 0, rng() * Math.PI * 2, .8 + rng() * .4, .18, .31, .09, Math.floor(rng() * 1000));
      }
      b.frame(0, 0, 0, 0);
    }
  }
  const extra = courts.flatMap(l => [l.p - l.approach / 2, l.p + l.approach / 2]).filter(p => (p - from) % STEP !== 0);
  if (canals.length) extra.push(...canalCrossings(layout));
  const list = sections(layout, run, from, to, sea && sea.side === run.side ? 300 : 66, extra);
  for (let i = 0; i < list.length - 1; i++) {
    const s0 = list[i]!, s1 = list[i + 1]!, wall = sea?.edge ?? 64;
    const end = (s: Section) => Math.max(MOAT.curb + 1, Math.min(seaward(s) ? wall - .6 : 64, s.reach - 3));
    const p = (s0.p + s1.p) / 2;
    const court = courts.find(l => Math.abs(p - l.p) <= l.length / 2);
    if (court && Math.abs(p - court.p) < court.approach / 2) {
      // Paths through the hedge to the entrances at Hayabusachō.
      b.colour.set(court.kind === 'supreme-court' ? '#bab5ab' : '#979590');
      strip(b, 'stone', s0, s1, () => SIDEWALK, -.05, end, -.05, () => UP);
      continue;
    }
    // A canal through the park (round fifteen): the lawn and hedge stop at its coping and the lawn resumes beyond it.
    const g0 = canalGap(canals, s0, end(s0)), g1 = canalGap(canals, s1, end(s1));
    if (g0 || g1) {
      const near = Math.min(g0?.[0] ?? Infinity, g1?.[0] ?? Infinity), far = Math.max(g0?.[1] ?? -Infinity, g1?.[1] ?? -Infinity);
      b.colour.set('#56653f');
      if (near > SIDEWALK + .2) strip(b, 'ground', s0, s1, () => SIDEWALK, -.05, () => near, -.05, () => UP);
      if (far < Math.min(end(s0), end(s1)) - .2) strip(b, 'ground', s0, s1, () => far, -.05, end, -.05, () => UP);
      continue;
    }
    if (seaward(s0) && seaward(s1)) {
      // The sea wall: a granite coping and rail at the lawn's edge, its face down to the harbour, and the water beyond.
      const far = (s: Section) => Math.max(wall + 6, Math.min(300, s.reach - 4));
      b.colour.set('#a39e92');
      strip(b, 'stone', s0, s1, () => wall - .6, .25, () => wall, .25, () => UP);
      strip(b, 'stone', s0, s1, () => wall, .25, () => wall, QUAY.level - .4, away);
      b.colour.set('#3a3a3e');
      strip(b, 'metal', s0, s1, () => wall - .35, 1.15, () => wall - .3, 1.15, () => UP);
      b.colour.set('#ffffff');
      strip(b, 'water', s0, s1, () => wall, QUAY.level, far, QUAY.level, () => UP);
    }
    b.colour.set('#56653f'); strip(b, 'ground', s0, s1, () => SIDEWALK, -.05, end, -.05, () => UP);
    b.colour.set('#9a958a');
    strip(b, 'stone', s0, s1, () => MOAT.curb, -.1, () => MOAT.curb, .4, toRoad);
    strip(b, 'stone', s0, s1, () => MOAT.curb, .4, () => MOAT.curb + .3, .4, () => UP);
    // A clipped hedge behind the curb.
    b.colour.set('#2f4a33');
    strip(b, 'ground', s0, s1, () => MOAT.curb + .4, .3, () => MOAT.curb + .4, 1.25, toRoad);
    strip(b, 'ground', s0, s1, () => MOAT.curb + .4, 1.25, () => MOAT.curb + 1.3, 1.25, () => UP);
  }
}

function shrine(b: CityMeshBuilder, layout: PeriodCityLayout, run: PeriodOpenRun, from: number, to: number): void {
  const detailed = isRealPicture() && layout.street === TOKYO_1986_STREET;
  const list = sections(layout, run, from, to, detailed ? 66 : 40);
  if (detailed) shrineWalk(b, layout, run, list, stoneLantern);
  else for (let i = 0; i < list.length - 1; i++) {
    const s0 = list[i]!, s1 = list[i + 1]!;
    // The precinct's stone fence (玉垣) on a granite base.
    b.colour.set('#a39d90');
    strip(b, 'stone', s0, s1, () => MOAT.curb, -.1, () => MOAT.curb, .6, toRoad);
    strip(b, 'stone', s0, s1, () => MOAT.curb, .6, () => MOAT.curb + .45, .6, () => UP);
    b.colour.set('#b4ae9f');
    strip(b, 'stone', s0, s1, () => MOAT.curb + .1, 1.35, () => MOAT.curb + .1, 1.5, toRoad);
    const post = at(s0, MOAT.curb + .2, 0);
    b.frame(post[0], post[1] + .6, post[2], Math.atan2(s0.cx, s0.cz));
    b.box('stone', -.1, .1, 0, .95, -.1, .1, 'b');
    b.frame(0, 0, 0, 0);
    if (Math.round(s0.p / STEP) % 5 === 0) {
      // Stone lanterns (灯籠) along the approach, faintly lit.
      const base = at(s0, 7, 0);
      b.frame(base[0], base[1], base[2], Math.atan2(s0.cx, s0.cz));
      b.colour.set('#9b968a');
      b.box('stone', -.55, .55, 0, .35, -.55, .55); b.box('stone', -.18, .18, .35, 1.6, -.18, .18, 'b');
      b.box('stone', -.45, .45, 1.6, 1.75, -.45, .45, 'b'); b.box('stone', -.6, .6, 2.45, 2.62, -.6, .6, 'b');
      b.colour.set('#ffbe73'); b.box('lamp', -.3, .3, 1.75, 2.45, -.3, .3, 'b');
      b.frame(0, 0, 0, 0);
    }
  }
  // The great steel torii (大鳥居) facing the street: where the street plan puts it, or near the start of the precinct.
  const gate = layout.street.torii !== undefined && layout.street.torii >= run.start && layout.street.torii <= run.end
    ? layout.street.torii : run.start + Math.min(60, (run.end - run.start) * .2);
  if (gate >= from && gate < to) {
    const s = sections(layout, run, gate, gate, 40)[0]!, base = at(s, 15, 0);
    b.frame(base[0], base[1], base[2], Math.atan2(s.cx, s.cz));
    torii(b);
    if (detailed) shrineCourt(b, s, stoneLantern);
    b.frame(0, 0, 0, 0);
  }
}

/**
 * A Buddhist temple's frontage: the tile-capped earthen wall (築地塀) with the
 * five white rules of a high-ranking temple's 筋塀, behind a granite curb, and
 * stone lanterns inside. Unlike a shrine there is no torii.
 */
/** A prism (or frustum) of `sides` faces in the current frame, `r0` at y0 narrowing (or widening) to `r1` at y1, capped. */
function prism(b: CityMeshBuilder, key: CityMaterialKey, sides: number, r0: number, y0: number, r1: number, y1: number, turn = 0, caps = true): void {
  const ring = (r: number, y: number) => Array.from({ length: sides }, (_, i) => {
    const a = turn + i / sides * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r] as Vec3;
  });
  const low = ring(r0, y0), high = ring(r1, y1), slope = (r0 - r1) / Math.max(.01, y1 - y0);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides, a = turn + (i + .5) / sides * Math.PI * 2;
    b.face(key, [low[i]!, low[j]!, high[j]!, high[i]!], [Math.cos(a), slope, Math.sin(a)]);
  }
  if (!caps) return;
  for (let i = 1; i < sides - 1; i++) {
    b.face(key, [high[0]!, high[i]!, high[i + 1]!], [0, 1, 0]);
    b.face(key, [low[0]!, low[i + 1]!, low[i]!], [0, -1, 0]);
  }
}
/**
 * A Kasuga stone lantern (春日灯籠) in the current frame, standing on its base at the origin: a hexagonal footing, a
 * round post with a collar, the lotus-carved middle platform, the firebox (its windows lit at dusk), a hexagonal roof
 * whose six corners curl up (蕨手), and the jewel finial. About 2.3 m tall, as the lanterns lining Nara's and Kyoto's
 * temple walls and ponds.
 */
function stoneLantern(b: CityMeshBuilder, scale = 1): void {
  const s = scale, granite = new THREE.Color('#9a958b');
  b.colour.copy(granite).multiplyScalar(.85);
  prism(b, 'wall', 6, .5 * s, 0, .42 * s, .22 * s);
  b.colour.copy(granite);
  prism(b, 'wall', 8, .15 * s, .22 * s, .13 * s, 1.1 * s, 0, false);
  prism(b, 'wall', 8, .19 * s, .62 * s, .19 * s, .7 * s);
  prism(b, 'wall', 6, .2 * s, 1.1 * s, .44 * s, 1.24 * s);
  prism(b, 'wall', 6, .44 * s, 1.24 * s, .4 * s, 1.34 * s);
  // The firebox: posts at the corners and the lit paper behind its open windows.
  // Lit by day too (mode 3): the golden-hour repaints draw every stone lantern's paper glowing.
  b.animation = [0, 3]; b.colour.set('#ffbe73'); prism(b, 'lamp', 6, .22 * s, 1.36 * s, .22 * s, 1.72 * s, Math.PI / 6); b.animation = [0, 0];
  b.colour.copy(granite).multiplyScalar(.95);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, x = Math.cos(a) * .27 * s, z = Math.sin(a) * .27 * s;
    b.box('wall', x - .05 * s, x + .05 * s, 1.34 * s, 1.76 * s, z - .05 * s, z + .05 * s, 'b');
  }
  prism(b, 'wall', 6, .3 * s, 1.34 * s, .3 * s, 1.38 * s);
  // The roof: a broad, low hexagonal hat, its corners curling up.
  b.colour.copy(granite).multiplyScalar(.9);
  prism(b, 'wall', 6, .62 * s, 1.76 * s, .62 * s, 1.84 * s);
  prism(b, 'wall', 6, .62 * s, 1.84 * s, .14 * s, 2.08 * s, 0, false);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, x = Math.cos(a) * .6 * s, z = Math.sin(a) * .6 * s;
    b.box('wall', x - .045 * s, x + .045 * s, 1.84 * s, 1.97 * s, z - .045 * s, z + .045 * s, 'b');
  }
  b.colour.copy(granite);
  prism(b, 'wall', 6, .1 * s, 2.08 * s, .07 * s, 2.14 * s);
  prism(b, 'wall', 8, .09 * s, 2.14 * s, .01 * s, 2.32 * s, 0, false);
}

function temple(b: CityMeshBuilder, layout: PeriodCityLayout, run: PeriodOpenRun, from: number, to: number): void {
  if (run.side === 1 && from < HIGASHI.end && to > HIGASHI.start) {
    const gate = layout.landmarks.find(l => l.kind === 'higashi-goeido-gate');
    if (gate) {
      if (from < HIGASHI.start) temple(b, layout, run, from, HIGASHI.start);
      higashiFrontage(b, layout, gate, Math.max(from, HIGASHI.start), Math.min(to, HIGASHI.end), stoneLantern);
      if (to > HIGASHI.end) temple(b, layout, run, HIGASHI.end, to);
      return;
    }
  }
  if (isRealPicture() && run.side < 0 && layout.street.aizuStation)
    return aizuGarden(b, layout, sections(layout, run, from, to, 62), stoneLantern);
  const nishi = isRealPicture() && run.side === -1 && b.signs === SIGN_REGIONS.kyoto;
  const list = sections(layout, run, from, to, nishi ? 98 : 40, nishi ? nishiCut : []), wall = MOAT.curb + 1.2;
  const kofuku = isRealPicture() && run.side === 1 && run.start === 1048 && layout.landmarks.some(l => l.kind === 'pagoda-kofukuji');
  if (kofuku && from <= NANENDO && NANENDO < to) sarusawaCourt(b, layout.course);
  if (kofuku && from <= KOFUKUJI_CHUNK && KOFUKUJI_CHUNK < to) kofukujiHalls(b, layout.course);
  if (kofuku && from <= BELL && BELL < to) bellCourt(b, layout.course);
  if (nishi) nishiCourt(b, layout, list, wall, stoneLantern);
  for (let i = 0; i < list.length - 1; i++) {
    const s0 = list[i]!, s1 = list[i + 1]!;
    if (kofuku && (s0.p >= COURT_START && s0.p < COURT_END || s0.p >= BELL_START && s0.p < BELL_END)) continue;
    if (nishi && nishiOpening((s0.p + s1.p) / 2)) continue;
    const kasuga = isRealPicture() && run.side === 1 && layout.localsAt(s0.p)?.kind === 'deer';
    if (nishi) horikawaVerge(b, layout, s0, s1, wall);
    b.colour.set('#8f8a7e');
    strip(b, 'stone', s0, s1, () => wall - .2, -.1, () => wall - .2, .45, toRoad);
    // The plastered earthen wall (築地塀) and its five white lines (筋塀), dappled by the crowns' shade in the golden hours.
    b.colour.set(kasuga ? '#f4c788' : '#d8c79a');
    strip(b, 'tsuiji', s0, s1, () => wall, .45, () => wall, 3.4, toRoad);
    for (const y of [1.1, 1.55, 2, 2.45, 2.9]) {
      b.colour.set(kasuga ? '#f6deaa' : '#f1ece0');
      strip(b, 'tsuiji', s0, s1, () => wall - .02, y, () => wall - .02, y + .1, toRoad);
      if (kasuga) {
        // The raised plaster stripes cast a thin shadow along their bottom edge.
        b.colour.set('#9c633b');
        strip(b, 'wall', s0, s1, () => wall - .012, y - .019, () => wall - .02, y, toRoad);
      }
    }
    // The coping: a small tiled roof (築地塀の瓦屋根) over the wall's thickness, eaves out both sides, a ridge of round tiles.
    const ridge = wall + .45, front = wall - .55, back = wall + 1.45;
    b.colour.set('#2e3136');
    strip(b, 'wall', s0, s1, () => wall, 3.3, () => front, 3.3, () => [0, -1, 0]);
    b.colour.set('#4a4f56');
    strip(b, 'roof', s0, s1, () => front, 3.3, () => ridge, 3.86, s => [-s.cx, 1.6, -s.cz]);
    strip(b, 'roof', s0, s1, () => ridge, 3.86, () => back, 3.3, s => [s.cx, 1.6, s.cz]);
    b.colour.set('#3a3e44');
    strip(b, 'roof', s0, s1, () => front, 3.3, () => front, 3.18, toRoad);
    b.colour.set('#2a2d32');
    strip(b, 'roof', s0, s1, () => ridge - .14, 3.86, () => ridge - .14, 4.02, toRoad);
    strip(b, 'roof', s0, s1, () => ridge - .14, 4.02, () => ridge + .14, 4.02, () => UP);
    // Above the coping, keep the aisle in front of Kōfuku-ji open.
    // Let the trees frame the tower from both ends of the pond.
    const station = Math.round(s0.p / STEP);
    // The tower is seen through this gap from the two turns of the approach.
    // Keep the nearest crown against the outer edge of the tiled roof.
    const overhang = station === 289;
    const frame = station === 279 || overhang;
    if (kasuga && !(kofuku && naraOpening(s0.p, run.side)) && (frame || ((s0.p < 1090 || s0.p > 1162) && station % 4 === 2)) && s0.reach > wall + 10) {
      const random = seeded(hashInts(station, 119));
      const base = at(s0, wall + (overhang ? 7.85 : frame ? 6.8 : 2.9 + 2 * random()), 0);
      b.frame(base[0], base[1], base[2], Math.atan2(s0.cx, s0.cz));
      const summer = layout.course.storySummer;
      b.plant(FLORA_KIND.maple, 0, 0, 0, random() * 6.28, (1.49 + random() * .49) * (overhang ? .76 : 1),
        summer ? .18 : 1.17, summer ? .45 : (overhang ? .43 : .13) + random() * .32, .032, Math.floor(random() * 1000));
      b.frame(0, 0, 0, 0);
    }
    if (kasuga) {
      // Stagger the short joints in the wall. Use the same interpolated
      // surface as the plaster so the lines stay flush on the ascent.
      const a0 = at(s0, wall - .012, 0), a1 = at(s1, wall - .012, 0);
      const joint = (t: number, h: number): Vec3 => [a0[0] + (a1[0] - a0[0]) * t,
        a0[1] + (a1[1] - a0[1]) * t + h, a0[2] + (a1[2] - a0[2]) * t];
      b.colour.set('#b57e53');
      for (let row = 0; row < 5; row++) {
        const t = row % 2 ? .71 : .21, y = 1.08 + row * .45;
        const start = row === 0 ? .53 : y - .33;
        quad(b, 'wall', joint(t, start), joint(t + .005, start), joint(t + .005, y), joint(t, y), toRoad(s0));
      }
      // The roof shades the top of the plaster. A pair of projecting courses
      // seats the eaves on the wall and the plaster on the granite foot.
      b.colour.set('#59403d');
      strip(b, 'wall', s0, s1, () => wall - .07, 3.11, () => wall - .07, 3.31, toRoad);
      b.colour.set('#70504a');
      strip(b, 'wall', s0, s1, () => wall - .07, 3.11, () => wall, 3.11, () => [0, -1, 0]);
      b.colour.set('#85756b');
      strip(b, 'stone', s0, s1, () => wall - .2, .45, () => wall, .53, () => UP);
      b.colour.set('#4b3d48');
      strip(b, 'stone', s0, s1, () => wall - .22, .39, () => wall - .22, .45, toRoad);
      // Individual cap tiles cast a fine scalloped shadow on the plaster.
      // The ridge and the front lip follow the local pitch of the street.
      const count = Math.ceil((s1.p - s0.p) / .31), a = at(s0, front, 3.3), c = at(s1, front, 3.3);
      for (let j = 0; j < count; j++) {
        const t = (j + .5) / count;
        b.frame(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t,
          a[2] + (c[2] - a[2]) * t, Math.atan2(s0.cx, s0.cz));
        // Round cover tiles and their glazed ends. The two faces catch
        // different amounts of light along the slope of the wall.
        for (const sign of [-1, 1]) {
          const x = sign * .093;
          b.tint(sign < 0 ? '#52516a' : '#353344').face('roof',
            [[x, -.048, -.106], [0, .056, -.106], [0, .64, .924], [x, .51, .924]],
            [sign * .73, .596, -.335]);
        }
        b.tint('#353344').front('roof', -.088, .088, -.116, -.011, -.108);
        b.face('roof', [[-.093, -.011, -.108], [.093, -.011, -.108], [0, .056, -.108]], [0, 0, -1]);
        b.tint('#998373').face('wall', [[-.061, -.046, -.12], [0, .016, -.12], [.061, -.046, -.12], [0, -.108, -.12]], [0, 0, -1]);
        b.tint('#3c3741').front('roof', -.023, .023, -.068, -.023, -.129);
      }
      b.frame(0, 0, 0, 0);
    }
    if (station % 4 === 0 && (!nishi || s0.p % STEP === 0)) {
      const base = at(s0, wall - 1.3, 0);
      b.frame(base[0], base[1], base[2], Math.atan2(s0.cx, s0.cz));
      if (kasuga) kasugaLantern(b, .9);
      else stoneLantern(b, .9);
      b.frame(0, 0, 0, 0);
    }
  }
}

/**
 * A townhouse on a pond's far bank, facing the water (local -Z), in the current frame: two storeys of dark timber or
 * plaster under a tiled roof with its eaves to the water, the street floor a row of lit shoji, the upper floor glazed
 * windows (lit rooms, as the period city's windows), and a lantern by the door. Seen 60-90 m off across the water, as
 * the inns and shops of Naramachi line Sarusawa-ike's south bank; their lights mirror in the pond.
 */
function bankHouse(b: CityMeshBuilder, random: () => number, w: number, d: number): void {
  if (isRealPicture()) return naramachiHouse(b, random, w, d);
  const timber = new THREE.Color(random() < .55 ? '#4a3a30' : '#d8cdb8').multiplyScalar(.9 + random() * .15), ground = 3, h = ground + 2.7;
  const tile = new THREE.Color('#3e4248');
  b.colour.copy(timber);
  b.side('wall', -w / 2, 0, d, 0, h, -1); b.side('wall', w / 2, 0, d, 0, h, 1); b.front('wall', -w / 2, w / 2, 0, h, d, 1);
  // Street floor: timber posts between lit shoji (a lamp face, warm paper lit from within).
  b.colour.copy(timber).multiplyScalar(.75);
  b.front('wall', -w / 2, w / 2, ground - .4, ground, 0); b.front('wall', -w / 2, w / 2, 0, .25, 0);
  const bays = Math.max(2, Math.round(w / 2.2));
  for (let i = 0; i < bays; i++) {
    const x0 = -w / 2 + w * i / bays + .12, x1 = -w / 2 + w * (i + 1) / bays - .12;
    if (random() < .8) { b.colour.setRGB(1.05, .72, .36); b.front('lamp', x0, x1, .25, ground - .4, .15); }
    else { b.window = [random(), WINDOW_KIND.shop]; b.colour.set('#6a5a44'); b.front('glass', x0, x1, .25, ground - .4, .15); }
    b.colour.copy(timber).multiplyScalar(.7); b.box('wall', x1, x1 + .24, .25, ground - .4, -.04, .15, 'bk');
  }
  b.colour.copy(timber).multiplyScalar(.7); b.box('wall', -w / 2, -w / 2 + .12, 0, ground, -.04, .15, 'bk');
  // A pent roof between the storeys.
  b.colour.copy(tile);
  b.face('roof', [[-w / 2 - .1, ground + .2, 0], [w / 2 + .1, ground + .2, 0], [w / 2 + .1, ground - .2, -.8], [-w / 2 - .1, ground - .2, -.8]], [0, .9, -.43]);
  // Upper floor: plaster with two or three glazed windows.
  b.colour.copy(timber).multiplyScalar(1.1); b.front('wall', -w / 2, w / 2, ground + .2, h, 0);
  const windows = w > 9 ? 3 : 2;
  for (let i = 0; i < windows; i++) {
    const c = -w / 2 + w * (i + .5) / windows;
    b.window = [random(), WINDOW_KIND.home]; b.colour.set('#4a4038');
    b.front('glass', c - .8, c + .8, ground + .75, ground + 2.15, -.02);
  }
  // The roof, eaves to the water, and its ridge.
  b.colour.copy(tile); b.gableRoof('roof', -w / 2, w / 2, 0, d, h, 1.8, .7);
  b.colour.copy(timber); b.gableEnds('wall', -w / 2, w / 2, 0, d, h, 1.8);
  b.colour.copy(tile).multiplyScalar(.75); b.box('roof', -w / 2 - .3, w / 2 + .3, h + 1.75, h + 1.95, d / 2 - .15, d / 2 + .15, 'b');
  // A red lantern by the door, kept as a far light.
  const lx = (random() - .5) * (w - 2);
  b.colour.setRGB(2.4, .5, .25); b.box('lamp', lx - .2, lx + .2, ground - 1.1, ground - .5, -.5, -.1);
  b.beacon(lx, ground - .8, -.3, 2.4, .5, .2, .5);
  b.beacon(0, 1.4, -.2, 1.6, 1.05, .5, Math.min(2.4, w * .25));
}

/**
 * A temple pond beside the road, such as Sarusawa-ike or Daibutsu-ike: a grass
 * verge with a stone curb, a dressed-stone edge falling to water a few metres
 * below the road, willows leaning over it and a grassy far bank.
 */
function pond(b: CityMeshBuilder, layout: PeriodCityLayout, run: PeriodOpenRun, from: number, to: number): void {
  const list = sections(layout, run, from, to, 90), edge = MOAT.curb + .6;
  const nara = isRealPicture() && layout.localsAt((run.start + run.end) / 2)?.kind === 'deer';
  const daibutsu = nara && run.start === 2240 && layout.landmarks.some(l => l.kind === 'daibutsuden');
  const level = nara ? -1.21 : -3.4;
  for (let i = 0; i < list.length - 1; i++) {
    // The water runs out to about 40 m (Sarusawa-ike is about that across from the road), its far bank rising steeply.
    const s0 = list[i]!, s1 = list[i + 1]!, far = (s: Section) => Math.max(edge + 8, Math.min(40, s.reach - 6));
    b.colour.set('#5d6b45'); strip(b, 'ground', s0, s1, () => SIDEWALK, -.05, () => MOAT.curb, -.05, () => UP);
    b.colour.set('#9a958a');
    strip(b, 'stone', s0, s1, () => MOAT.curb, -.1, () => MOAT.curb, .45, toRoad);
    strip(b, 'stone', s0, s1, () => MOAT.curb, .45, () => edge, .45, () => UP);
    b.colour.set('#8a8478'); strip(b, 'stone', s0, s1, () => edge, .45, () => edge + .4, level, away);
    // Station pair as on the Tokyo moat. A quarter in blue marks the
    // tighter spacing of Nara's fires and the cooler pool between them.
    if (nara) b.colour.setRGB(s0.p / 8192, s1.p / 8192, .25);
    else b.colour.set('#ffffff');
    strip(b, 'water', s0, s1, () => edge + .4, level, far, level, () => UP);
    b.colour.set('#4f5e3c'); strip(b, 'ground', s0, s1, far, level, s => far(s) + 6, .5, toRoad);
    strip(b, 'ground', s0, s1, s => far(s) + 6, .5, s => far(s) + 24, .5, () => UP);
    const station = Math.round(s0.p / STEP);
    const court = daibutsu && s0.p >= 2344 && s0.p < 2480;
    if (nara) {
      // Cut stone at the water, a line of timber lanterns on the far
      // bank, and maples interleaved with the existing willows.
      const summer = !!layout.course.storySummer;
      b.colour.set('#56485b');
      strip(b, 'stone', s0, s1, far, level, s => far(s) + .25, level + .63, toRoad);
      strip(b, 'stone', s0, s1, s => far(s) + .25, level + .63, s => far(s) + 2.28, level + .63, () => UP);
      // Return the retaining wall across Sarusawa-ike, keeping the garden
      // on the pond side of the lot boundary. Local X runs from the road
      // to the crest of the far bank.
      if (s1.p === run.end && run.side === -1 && layout.landmarks.some(l =>
        l.kind === 'pagoda-kofukuji' && l.p >= run.start && l.p < run.end)) {
        const end = at(s1, edge, 0), span = far(s1) - edge + 5.6;
        b.frame(end[0], end[1], end[2], Math.atan2(s1.cx, s1.cz) - Math.PI / 2);
        b.tint('#776568').box('stone', 0, span + .4, level - .14, .35, -1.78, 0, 'b');
        b.tint('#514858').box('stone', 0, span + .4, .35, .5, -1.84, 0, 'b');
        b.tint('#958278').box('stone', .07, span + .4, .47, .57, -1.89, -1.56, 'b');
        // The garden backs onto the shops' timber fence.
        b.tint('#5f3c36').box('wall', 2.2, span, .5, 2.16, -.31, -.08, 'bt');
        b.tint('#302336').box('roof', 2.04, span + .16, 2.16, 2.36, -.46, -.03);
        b.tint('#382433');
        for (let x = 2.2; x <= span; x += 2.3)
          b.box('wall', x - .086, x + .086, .48, 2.16, -.42, -.29, 'bkt');
        const bank = seeded(hashInts(1986, 321));
        for (let x = 1.8; x < span; x += 1.26) {
          b.plant(FLORA_KIND.bush, x, .43, -.89 - bank() * .31, bank() * 6.28, 1.42 + bank() * .73,
            summer ? .12 : .62 + .41 * bank(), .22 + bank() * .18, .044, Math.floor(bank() * 1000));
        }
        for (let i = 0; i < 5 && span > 22; i++) {
          const x = span * (.12 + .198 * i);
          if (i % 2) b.plant(FLORA_KIND.willow, x, .41, -.89, -Math.PI / 2 + .23 * bank(), 1.36, .4, .47, .085, 151 + i);
          else b.plant(FLORA_KIND.maple, x, .41, -.91, bank() * 6.28, 1.21 + bank() * .57,
            summer ? .13 : 1.22, summer ? .41 : .12 + bank() * .26, .03, Math.floor(bank() * 1000));
        }
        b.frame(0, 0, 0, 0);
      }
      const random = seeded(hashInts(station, run.side, 227));
      const lantern = station % 3 === 0;
      const near = !court && (station % 7 === 5 || station === 282 || station === 289);
      if (lantern || near || (!court && station % 3 === 2)) {
        const base = at(s0, near ? edge - .32 : far(s0) + (lantern ? .9 : 3.5), near ? .45 : level + (lantern ? .63 : .93));
        b.frame(base[0], base[1], base[2], Math.atan2(s0.cx, s0.cz));
        if (!near && lantern) {
          b.tint('#352639').box('wall', -.105, .105, 0, 1.49, -.105, .105);
          b.box('wall', -.34, .34, 1.43, 1.6, -.34, .34);
          b.tint('#382d3c').gableRoof('roof', -.34, .34, -.34, .34, 2.31, .29, .13);
          b.colour.setRGB(3.6, 1.22, .19);
          b.box('lamp', -.25, .25, 1.6, 2.31, -.25, .25, 'bt');
          b.beacon(0, 1.95, 0, 2.32, .82, .17, .46);
        } else {
          const size = (near ? 1.33 : 1.47) + random() * .36;
          b.plant(FLORA_KIND.maple, 0, -.06, 0, random() * 6.28, size,
            summer ? .14 : 1.25, summer ? .44 : .05 + .31 * random(), .025, Math.floor(random() * 1000));
        }
        b.frame(0, 0, 0, 0);
      }
    }
    // Townhouses along the far bank, one every 12-16 m where the ground beyond runs clear of the road's other legs, and
    // willows between them at the water's edge.
    if (!court && station % 3 === 0) {
      const random = seeded(hashInts(station, run.side, 83)), bank = far(s0) + 7, w = 8 + random() * 5, depth = 9;
      if (periodCityReach(layout, s0.p, run.side, bank + depth + 12) >= bank + depth + 6) {
        const base = at(s0, bank + .5, .5);
        b.frame(base[0], base[1], base[2], Math.atan2(s0.cx, s0.cz));
        bankHouse(b, random, w, depth);
        b.frame(0, 0, 0, 0);
      }
    } else if (!court && station % 3 === 1 && seeded(hashInts(station, run.side, 89))() < .6) {
      const random = seeded(hashInts(station, run.side, 89)), base = at(s0, far(s0) + 2, level + 1.2);
      random();
      b.frame(base[0], base[1], base[2], Math.atan2(s0.cx, s0.cz));
      b.plant(FLORA_KIND.willow, 0, 0, 0, -Math.PI / 2 + (random() - .5) * .5, .85 + random() * .3, .3, .36, .1, Math.floor(random() * 1000));
      b.frame(0, 0, 0, 0);
    }
    if (!court && station % 7 === 0) {
      // A weeping willow on the near edge, leaning out over the water (flora.ts), its autumn strands yellow-green.
      const base = at(s0, edge - .4, .45);
      b.frame(base[0], base[1], base[2], Math.atan2(s0.cx, s0.cz));
      const random = seeded(hashInts(station, 77));
      b.plant(FLORA_KIND.willow, 0, 0, 0, Math.PI / 2 + (random() - .5) * .5, .9 + random() * .3, .3, .36, .1, Math.floor(random() * 1000));
      b.frame(0, 0, 0, 0);
    } else if (station % 7 === 3) {
      // A stone lantern on the curb between the willows.
      const base = at(s0, MOAT.curb + .8, .45);
      b.frame(base[0], base[1], base[2], Math.atan2(s0.cx, s0.cz));
      if (nara) kasugaLantern(b, .8);
      else stoneLantern(b, .8);
      b.frame(0, 0, 0, 0);
    }
  }
}

/** A horizontal round beam along local X (a torii's lintel). */
function rod(b: CityMeshBuilder, x0: number, x1: number, y: number, radius: number, segments = 12): void {
  const ring = (i: number) => [Math.cos(i / segments * Math.PI * 2) * radius, Math.sin(i / segments * Math.PI * 2) * radius] as const;
  for (let i = 0; i < segments; i++) {
    const [ay, az] = ring(i), [cy, cz] = ring(i + 1), m = (i + .5) / segments * Math.PI * 2;
    b.face('metal', [[x0, y + ay, az], [x1, y + ay, az], [x1, y + cy, cz], [x0, y + cy, cz]], [0, Math.cos(m), Math.sin(m)]);
    for (const x of [x0, x1]) b.face('metal', [[x, y, 0], [x, y + ay, az], [x, y + cy, cz]], [x === x0 ? -1 : 1, 0, 0]);
  }
}
/** Yasukuni's great steel torii (大鳥居), Shinmei style (神明鳥居): straight
 * upright pillars, a straight tie beam (貫) and a straight round lintel (笠木). */
/**
 * Yasukuni's first torii (第一鳥居), rebuilt in 1974 in unpainted weathering steel: a Shinmei-style torii 25 m high
 * whose straight kasagi is 34 m long, on pillars 2.5 m across, weathered to a dark rust-brown.
 */
function torii(b: CityMeshBuilder): void {
  const steel = '#5a4a3f', base = '#433a33';
  for (const x of [-11.2, 11.2]) {
    b.colour.set(steel); b.cylinder('metal', x, 0, 0, 1.25, 24.2, 16, false);
    b.colour.set(base); b.cylinder('metal', x, 0, 0, 1.55, 1.4, 16);
  }
  b.colour.set(steel);
  b.box('metal', -13.6, 13.6, 18.2, 19.8, -.65, .65);
  rod(b, -17, 17, 24.9, 1.1);
}

const shade = (c: THREE.Color, k: number) => c.clone().multiplyScalar(k);
/** The quay edge (metres beyond the road edge) and the harbour water level. */
export const QUAY = { edge: 4.6, level: -2.2 } as const;

/** Yokohama's quay: bollards, a dressed-stone edge and harbour water out toward the painted far shore. */
function quay(b: CityMeshBuilder, layout: PeriodCityLayout, run: PeriodOpenRun, from: number, to: number): void {
  const list = sections(layout, run, from, to, 300), edge = QUAY.edge;
  for (let i = 0; i < list.length - 1; i++) {
    const s0 = list[i]!, s1 = list[i + 1]!, far = (s: Section) => Math.max(edge + 6, Math.min(300, s.reach - 4));
    b.colour.set('#a39e92');
    strip(b, 'stone', s0, s1, () => edge - .4, .02, () => edge, .02, () => UP);
    strip(b, 'stone', s0, s1, () => edge, .02, () => edge, QUAY.level - .4, away);
    b.colour.set('#ffffff');
    strip(b, 'water', s0, s1, () => edge, QUAY.level, far, QUAY.level, () => UP);
    if (Math.round(s0.p / STEP) % 2 === 0) {
      const post = at(s0, edge - .9, 0);
      b.frame(post[0], post[1], post[2], Math.atan2(s0.cx, s0.cz));
      b.colour.set('#2a2c30'); b.cylinder('metal', 0, 0, 0, .2, .55, 8); b.cylinder('metal', 0, .55, 0, .28, .12, 8);
      b.frame(0, 0, 0, 0);
    }
  }
}

/** Yokohama Marine Tower (1961): a red-and-white decagonal lattice, the deck lit, the beacon on top. */
function marineTower(b: CityMeshBuilder): void {
  const rings: readonly (readonly [number, number])[] = [[0, 9], [30, 7], [60, 5], [86, 4.2], [94, 6.5], [100, 6.5], [101, 3], [106, 2]];
  for (let i = 0; i < rings.length - 1; i++) {
    const [y0, r0] = rings[i]!, [y1, r1] = rings[i + 1]!;
    b.colour.set(i % 2 ? '#e8e2d6' : '#c8362b');
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * Math.PI * 2, c = (k + 1) / 10 * Math.PI * 2, m = (k + .5) / 10 * Math.PI * 2;
      b.face('floodlit', [[Math.cos(a) * r0, y0, Math.sin(a) * r0], [Math.cos(c) * r0, y0, Math.sin(c) * r0],
        [Math.cos(c) * r1, y1, Math.sin(c) * r1], [Math.cos(a) * r1, y1, Math.sin(a) * r1]], [Math.cos(m), 0, Math.sin(m)]);
    }
  }
  b.colour.setRGB(2.4, 1.6, .9); b.cylinder('lamp', 0, 95, 0, 6.6, 3.5, 10, false);
  b.colour.setRGB(.4, 2.8, 1.2); b.cylinder('lamp', 0, 106, 0, 1.4, 2, 8);
  b.colour.set('#8a8680'); b.box('stone', -12, 12, 0, 4, -12, 12);
}

/** Hikawa Maru moored at Yamashita Park, dressed overall: her hull marine blue in 1986 (black again from December
 * 1988) under white decks, NYK's black funnel with its white band and two red stripes, and strings of lights. */
function liner(b: CityMeshBuilder): void {
  const length = 150, beam = 20, hull = new THREE.Color('#2c6d98');
  b.colour.copy(hull); b.box('metal', -length / 2, length / 2, QUAY.level - 1, 9, 0, beam);
  b.face('metal', [[length / 2, QUAY.level - 1, 0], [length / 2 + 14, 9, beam / 2], [length / 2, 9, beam]], [1, 0, 0]);
  b.face('metal', [[length / 2, 9, 0], [length / 2 + 14, 9, beam / 2], [length / 2, 9, beam]], [0, 1, 0]);
  b.colour.set('#ece8de'); b.box('wall', -length * .32, length * .3, 9, 13, 2, beam - 2); b.box('wall', -length * .2, length * .18, 13, 16, 4, beam - 4);
  b.colour.set('#c8362b'); b.cylinder('metal', -length * .02, 16, beam / 2, 3.2, 9, 12);
  b.colour.set('#1c1c20'); b.cylinder('metal', -length * .02, 25, beam / 2, 3.25, 1.2, 12);
  // A white sheer strake under the rail, and the NYK funnel's two red bands on white.
  b.colour.set('#e8e6de'); b.box('wall', -length / 2, length / 2, 7.6, 9, -.06, beam + .06, 'b');
  b.colour.set('#1c1c20'); b.cylinder('metal', -length * .02, 16, beam / 2, 3.26, 9, 12, false);
  b.colour.set('#ece8de'); b.cylinder('metal', -length * .02, 19.4, beam / 2, 3.28, 3.2, 12, false);
  b.colour.set('#c8362b'); for (const y of [20, 21.4]) b.cylinder('metal', -length * .02, y, beam / 2, 3.31, .7, 12, false);
  // Lit portholes and promenade windows.
  b.colour.setRGB(2.2, 1.4, .7);
  for (let x = -length * .44; x < length * .44; x += 3.2) b.front('lamp', x - .5, x + .5, 5.4, 6.2, -.04);
  for (let x = -length * .3; x < length * .28; x += 2.6) b.front('lamp', x - .8, x + .8, 10.4, 11.6, 1.96);
  // Masts and the strings of bulbs from bow to stern.
  b.colour.set('#3a3a3e');
  for (const x of [-length * .36, length * .26]) b.box('metal', x - .25, x + .25, 9, 34, beam / 2 - .25, beam / 2 + .25, 'b');
  b.colour.setRGB(3, 2.2, 1.2);
  const strings: readonly (readonly [number, number, number, number])[] = [[-length / 2, 9, -length * .36, 34], [-length * .36, 34, length * .26, 34], [length * .26, 34, length / 2 + 12, 9]];
  for (const [xa, ya, xc, yc] of strings) for (let t = 0; t <= 1; t += .045) {
    const px = xa + (xc - xa) * t, py = ya + (yc - ya) * t - Math.sin(t * Math.PI) * (ya === yc ? 2.5 : .8);
    b.box('lamp', px - .35, px + .35, py - .35, py + .35, beam / 2 - .35, beam / 2 + .35);
  }
}

/**
 * Towers seen long before their own stretch of city is built (the Marine Tower was the tallest thing in 1986
 * Yokohama, and the Symbol Tower's lit boards are a harbour signal): the same model as a far silhouette, which
 * gives way to the real one within `hideWithin` metres.
 */
export function periodFarLandmarks(course: PeriodCityCourse, landmarks: readonly PeriodLandmark[]): PeriodDistant[] {
  return landmarks.flatMap((l): PeriodDistant[] => {
    if (l.kind !== 'marine-tower' && l.kind !== 'symbol-tower') return [];
    const pose = poseAt(course, l.p), inset = l.kind === 'symbol-tower' ? 14 : l.depth / 2;
    const lateral = l.side * (pose.width + l.clearance + inset);
    return [{ x: pose.x + Math.cos(pose.heading) * lateral, z: pose.z - Math.sin(pose.heading) * lateral, y: pose.y, hideWithin: 260,
      build: (b, random) => {
        if (l.kind === 'marine-tower') marineTower(b);
        else { b.frame(0, 0, -14, 0); buildLandmark(b, 'symbol-tower', random); b.frame(0, 0, 0, 0); }
      } }];
  });
}

/** Ichibanchō. The outer row follows the wide walk along the wall. The gate
 * opens onto a short drive, with a few older cherries inside the grounds.
 * The building frame starts 8 cm below the road, the walkway is 18 cm above. */
function embassyWalk(b: CityMeshBuilder, clearance: number, summer: boolean): void {
  const pick = seeded(1898), walk = .26, kerb = 1.6 - clearance;
  b.tint('#aaa594').box('stone', -90, 90, -.15, walk, kerb, .02);
  b.tint('#bdb7a6').box('stone', -5.54, 5.54, -.12, walk, 0, 25.99);
  for (const side of [-1, 1]) {
    b.tint('#73695b').flat('ground', Math.min(8 * side, 90 * side), Math.max(8 * side, 90 * side),
      kerb + .28, kerb + 1.76, walk + .016);
    // Space the trees around the lamp and power poles. Keep the matching
    // summer crowns in the same positions as the spring blossom.
    const offsets = [14, 20, 26, 36, 44, 52, 60, 68, 74, 84];
    for (const [i, along] of offsets.entries()) {
      const x = side * along, z = kerb + 1.02;
      for (const inside of [false, true]) {
        if (inside && i % 3 !== 1) continue;
        const scale = (inside ? 1.02 : .84) + pick() * .12;
        const dx = inside ? 3 * side : 0, depth = inside ? 4 + 3 * pick() : z;
        const seed = Math.floor(pick() * 10000), turn = pick() * Math.PI * 2;
        if (summer) b.plant(FLORA_KIND.maple, x + dx, inside ? -.06 : walk, depth, turn, scale, .31, .54, .18, seed);
        else b.plant(FLORA_KIND.sakura, x + dx, inside ? -.06 : walk, depth, turn, scale, 1.13, .77, .89, seed);
      }
    }
  }
}

/** A landmark in its reserved footprint, its face toward the road. */
function* landmark(b: CityMeshBuilder, layout: PeriodCityLayout, l: PeriodLandmark) {
  if (isRealPicture() && l.kind === 'kasuga-torii' && l.p === KASUGA_GATE) return kasugaCourt(b, layout.course);
  if (isRealPicture() && l.kind === 'daibutsuden' && l.p === DAIBUTSU_BEND) return daibutsuCourt(b, layout.course);
  if (layout.street.nikkoStations && l.kind === 'tamozawa-gate') return yield* tamozawaVillaSlices(b, layout, l);
  if (layout.street.nikkoStations && l.kind === 'taro-sugi') return taroSugi(b, layout.course, l);
  if (layout.street.hakone1986 && l.kind === 'fujiya') return fujiyaHotel(b, layout, l);
  if (layout.street.hakone1986 && l.kind === 'fukuzumiro') return fukuzumiro(b, layout, l);
  if (layout.street.hakone1986 && l.kind === 'ichinoyu') return ichinoyu(b, layout.course, l);
  if (layout.street.hakone1986 && l.kind === 'yumoto-station') return yumotoStation(b, layout.course, l);
  if (l.kind === 'ajisai-bridge' || l.kind === 'yumoto-bus') return yumotoPlaza(b, layout.course, l);
  if (l.kind === 'ohiradai') return buildOhiradai(b, layout);
  if (layout.street.nikkoStations && (l.kind === 'nikko-station' || l.kind === 'tobu-nikko-station'))
    return nikkoStationSquare(b, layout.course, l);
  const f = landmarkFootprint(layout.course, l), pose = poseAt(layout.course, l.p);
  if (isBuildingLandmark(l.kind)) {
    // Landmark models start at the middle of their long facade, even when a short gable faces the road.
    const gate = l.kind === 'nishi-goei-gate' || l.kind === 'nishi-amida-gate';
    b.frame(f.x - Math.sin(f.yaw) * l.depth / 2, pose.y + (gate ? .07 : -.08),
      f.z - Math.cos(f.yaw) * l.depth / 2, f.yaw + (gate ? .14 : 0));
    if (isRealPicture() && layout.street.nikkoStations && l.kind === 'nikko-city-hall')
      daimyoHall(b, !!layout.course.storySummer);
    else buildLandmark(b, l.kind, seeded(hashInts(Math.round(l.p), l.side, 1986)), l.gableToRoad);
    if (l.kind === 'british-embassy') embassyWalk(b, l.clearance, !!layout.course.storySummer);
    if (l.kind === 'nikko-garden') gardenDrive(b, l.clearance);
    if (l.kind === 'tokyo-kaikan') {
      // Join the carriage entrance to the lowered kerb across the pavement.
      const x = l.approachOffset!, r = l.approach! / 2;
      b.tint('#49494c').box('ground', x - r, x + r, -.08, .071, -l.clearance + .16, .25);
      b.tint('#e3dece').flat('wall', x - r + .4, x - r + .54, -l.clearance + .28, .65, .083);
    }
    if (l.kind === 'fukushima-museum' && !layout.course.storySummer) museumOpening(b, l.clearance);
    if (l.kind === 'nara-museum') museumLawn(b, !!layout.course.storySummer);
    if (l.kind === 'heijo-inn' || l.kind === 'mikasa-inn') {
      innWalk(b, l.kind === 'mikasa-inn', l.clearance);
      if (isRealPicture()) innGarden(b, layout, l.kind === 'mikasa-inn', l.clearance);
    }
  } else if (l.kind === 'nijubashi') {
    const moatRun = { district: 'moat' as const, side: l.side, start: l.p, end: l.p }, reach = MOAT.water + 48 + MOAT.batter + MOAT.platform + 4;
    const s = sections(layout, moatRun, l.p, l.p, reach)[0]!, edge = at(s, 0, -.05);
    b.frame(edge[0], edge[1], edge[2], f.yaw);
    const wall = profile(s).wall;
    if (isRealPicture() && layout.street === TOKYO_1986_STREET) {
      palaceBridge(b, wall);
      gate(b, false, wall);
    } else nijubashi(b, wall);
    // The Fushimi turret stands on the wall a little along.
    const t = sections(layout, moatRun, l.p + 32, l.p + 32, reach)[0]!, base = at(t, profile(t).wall + MOAT.batter + 6, MOAT.top);
    b.frame(base[0], base[1], base[2], Math.atan2(t.cx, t.cz));
    turret(b);
  } else if (l.kind === 'sakurada-gate' || l.kind === 'hanzo-gate') {
    if (isRealPicture() && b.signs === SIGN_REGIONS.kyoto) return; // Built with the Nijō bank.
    const s = sections(layout, { district: 'moat', side: l.side, start: l.p, end: l.p }, l.p, l.p, MOAT.water + 48 + MOAT.batter + MOAT.platform + 4)[0]!;
    const edge = at(s, 0, -.05);
    b.frame(edge[0], edge[1], edge[2], f.yaw);
    gate(b, l.kind === 'sakurada-gate', profile(s).wall);
  } else if (l.kind === 'marine-tower') { b.frame(f.x, pose.y, f.z, f.yaw); marineTower(b); }
  else {
    // The liner floats beside the quay: its hull face toward the road.
    b.frame(f.x - Math.sin(f.yaw) * l.depth / 2, pose.y, f.z - Math.cos(f.yaw) * l.depth / 2, f.yaw);
    liner(b);
  }
  b.frame(0, 0, 0, 0);
}

/**
 * Nikko's Shinkyo (神橋): the vermilion arch over the Daiya gorge beside the
 * road bridge, stone piers, black-and-gold fittings, lanterns at its ends.
 */
function shinkyo(b: CityMeshBuilder, layout: PeriodCityLayout, c: PeriodCrossing): void {
  if (c.kind === 'gorge' && !c.rail && layout.street.nikkoStations && isRealPicture()) return arasawa(b, layout, c);
  if (c.rail === 'concrete' && layout.street.hakone1986) return hayakawa(b, layout, c);
  const pose = poseAt(layout.course, c.p), w = pose.width, edge = w + 1.7, level = -7;
  const left = w + periodCityReach(layout, c.p, 1, c.span), right = -(w + periodCityReach(layout, c.p, -1, c.span));
  b.frame(pose.x, pose.y, pose.z, pose.heading);
  const half = c.half ?? 12;
  if (c.rail === 'steel') {
    tamozawaBridge(b, layout, pose.y, edge, half, level, left, -right);
    b.frame(0, 0, 0, 0);
    return;
  }
  for (const [x0, x1] of [[edge, left], [right, -edge]] as const) {
    if (x1 - x0 < 4) continue;
    b.colour.set('#ffffff'); b.flat('water', x0, x1, -half, half, level);
    // Rocky banks fall to the river.
    b.colour.set('#7d786c');
    b.face('stone', [[x0, -.05, -half - 3], [x1, -.05, -half - 3], [x1, level - .2, -half], [x0, level - .2, -half]], [0, .6, .8]);
    b.face('stone', [[x0, -.05, half + 3], [x1, -.05, half + 3], [x1, level - .2, half], [x0, level - .2, half]], [0, .6, -.8]);
  }
  // A plain mountain gorge has no arch beside its road bridge.
  if (c.kind === 'gorge') { b.frame(0, 0, 0, 0); return; }
  // The arch runs parallel to the road bridge, on the left, 18 m out.
  const vermilion = new THREE.Color('#c8362b'), x = w + 18, span = 2 * (half + 3), rise = 3.2;
  b.colour.set('#8a8478');
  for (const z of [-half - 3, half + 3]) b.box('stone', x - 4.4, x + 4.4, level, .4, z - 1.5, z + 1.5);
  const arch = (t: number) => .4 + Math.sin(t * Math.PI) * rise;
  for (let i = 0; i < 12; i++) {
    const t0 = i / 12, t1 = (i + 1) / 12, z0 = -span / 2 + span * t0, z1 = -span / 2 + span * t1;
    b.colour.copy(vermilion);
    b.face('wall', [[x - 3.7, arch(t0), z0], [x + 3.7, arch(t0), z0], [x + 3.7, arch(t1), z1], [x - 3.7, arch(t1), z1]], [0, 1, 0]);
    b.face('floodlit', [[x - 3.7, arch(t0) - 1.2, z0], [x - 3.7, arch(t0), z0], [x - 3.7, arch(t1), z1], [x - 3.7, arch(t1) - 1.2, z1]], [-1, 0, 0]);
    b.face('floodlit', [[x + 3.7, arch(t0) - 1.2, z0], [x + 3.7, arch(t0), z0], [x + 3.7, arch(t1), z1], [x + 3.7, arch(t1) - 1.2, z1]], [1, 0, 0]);
    for (const side of [-1, 1]) {
      const rx = x + side * 3.5;
      b.box('wall', rx - .12, rx + .12, arch(t0), arch(t0) + 1.1, z0 - .12, z0 + .12, 'b');
      b.face('wall', [[rx - .14, arch(t0) + 1.05, z0], [rx + .14, arch(t0) + 1.05, z0], [rx + .14, arch(t1) + 1.05, z1], [rx - .14, arch(t1) + 1.05, z1]], [0, 1, 0]);
      b.face('wall', [[rx - .14 * side * -1, arch(t0) + .85, z0], [rx - .14 * side * -1, arch(t0) + 1.05, z0], [rx - .14 * side * -1, arch(t1) + 1.05, z1], [rx - .14 * side * -1, arch(t1) + .85, z1]], [-side, 0, 0]);
    }
  }
  // Under-arch struts of black-lacquered timber.
  b.colour.set('#2a2224');
  for (const z of [-span / 4, 0, span / 4]) b.box('wall', x - 3.4, x + 3.4, level, arch(.5 + z / span) - 1.2, z - .4, z + .4, 'b');
  b.colour.set('#ffcf8a');
  for (const z of [-span / 2 - .5, span / 2 + .5]) for (const side of [-1, 1]) b.cylinder('lamp', x + side * 3.2, .4, z, .25, .7, 8);
  b.frame(0, 0, 0, 0);
}

/**
 * The Shuto Expressway over the Nihonbashi River (1960s, still bare concrete
 * and green steel in 1986): a walled channel, T-piers standing in the water,
 * the deck with its sodium lamps, and a SORA board on the fascia over the road.
 */
/**
 * A plain city river under its road bridge, such as the Kamo at Shijō Ōhashi:
 * a broad shallow channel between stone revetments and dry riverside walks
 * (河原), with low concrete parapets and bridge lamps; no expressway overhead.
 */
function river(b: CityMeshBuilder, layout: PeriodCityLayout, c: PeriodCrossing): void {
  const pose = poseAt(layout.course, c.p), w = pose.width, edge = w + 1.7, half = c.half ?? RIVER.half, level = -3.2;
  const left = w + periodCityReach(layout, c.p, 1, c.span), right = -(w + periodCityReach(layout, c.p, -1, c.span));
  b.frame(pose.x, pose.y, pose.z, pose.heading);
  if (isRealPicture() && b.signs === SIGN_REGIONS.kyoto) {
    kamoBridges(b, edge, left, -right, half, c.p === 3012, !!layout.course.storySummer);
    b.frame(0, 0, 0, 0);
    return;
  }
  const walk = Math.min(9, half * .25), water = half - walk;
  for (const [x0, x1] of [[edge, left], [right, -edge]] as const) {
    if (x1 - x0 < 4) continue;
    b.colour.set('#ffffff'); b.flat('water', x0, x1, -water, water, level - .4);
    b.colour.set('#9a958a');
    for (const s of [-1, 1]) {
      b.flat('ground', x0, x1, Math.min(s * water, s * (half - .4)), Math.max(s * water, s * (half - .4)), level);
      b.front('stone', x0, x1, level - .4, level, s * water, -s as -1 | 1);
    }
    b.colour.set('#8a867c'); b.front('stone', x0, x1, level, -.05, -half, 1); b.front('stone', x0, x1, level, -.05, half, -1);
    b.colour.set('#b8b2a6'); b.box('stone', x0, x1, -.05, .95, -half - .45, -half, 'b'); b.box('stone', x0, x1, -.05, .95, half, half + .45, 'b');
  }
  for (const x of [-(w + .9), w + .9]) for (const z of [-half - .3, half + .3]) {
    b.colour.set('#2e3032'); b.cylinder('metal', x, 0, z, .1, 4.4, 8);
    b.colour.set('#ffd08a'); b.cylinder('lamp', x, 4.4, z, .28, .5, 10);
  }
  b.frame(0, 0, 0, 0);
}
function* crossing(b: CityMeshBuilder, layout: PeriodCityLayout, c: PeriodCrossing) {
  if (c.kind === 'tokiwa') return tokiwaBridge(b, layout.course);
  if (c.kind === 'tamanoo') return tamanooBridge(b, layout.course);
  if (c.mountainSpans) { mountainBridge(b, layout, c); return; }
  if (c.kind === 'shinkyo' || c.kind === 'gorge') {
    if (c.rail === 'giboshi' && layout.street.nikkoStations) return yield* daiyaSlices(b, layout);
    return shinkyo(b, layout, c);
  }
  if (c.kind === 'river') { river(b, layout, c); return; }
  const pose = poseAt(layout.course, c.p), w = pose.width, edge = w + 1.7;
  const left = w + periodCityReach(layout, c.p, 1, c.span), right = -(w + periodCityReach(layout, c.p, -1, c.span));
  b.frame(pose.x, pose.y, pose.z, pose.heading);
  const { half, level, deck, deckHalf } = RIVER;
  for (const [x0, x1] of [[edge, left], [right, -edge]] as const) {
    if (x1 - x0 < 4) continue;
    b.colour.set('#ffffff'); b.flat('water', x0, x1, -half, half, level);
    b.colour.set('#8a867c');
    b.front('stone', x0, x1, level - .3, -.05, -half, 1); b.front('stone', x0, x1, level - .3, -.05, half, -1);
    b.colour.set('#a39e92');
    b.box('stone', x0, x1, -.05, .25, -half - .5, -half, 'b'); b.box('stone', x0, x1, -.05, .25, half, half + .5, 'b');
    b.colour.set('#3a3a3e');
    b.box('metal', x0, x1, 1.0, 1.06, -half - .3, -half - .24, 'b'); b.box('metal', x0, x1, 1.0, 1.06, half + .24, half + .3, 'b');
  }
  // Ornamental lamps at the bridge corners.
  for (const x of [-(w + .9), w + .9]) for (const z of [-half - .4, half + .4]) {
    b.colour.set('#2e3032'); b.cylinder('metal', x, 0, z, .12, 4.2, 8); b.box('metal', x - .3, x + .3, 0, .5, z - .3, z + .3);
    b.colour.set('#ffd08a'); b.cylinder('lamp', x, 4.2, z, .32, .6, 10);
  }
  const x0 = right, x1 = left, concrete = new THREE.Color('#8d8a84');
  // Deck, girders and parapets; the underside is what a driver sees.
  b.colour.copy(concrete); b.box('wall', x0, x1, deck, deck + 1.1, -deckHalf, deckHalf, '');
  b.colour.set('#6f7c78');
  for (const z of [-5.2, 0, 5.2]) b.box('metal', x0, x1, deck - 1.8, deck, z - 1.1, z + 1.1, 't');
  b.colour.copy(concrete);
  for (const z of [-deckHalf, deckHalf - .35]) b.box('wall', x0, x1, deck + 1.1, deck + 2.2, z, z + .35, 'b');
  b.colour.set('#3a3a3e');
  for (const z of [-deckHalf + .05, deckHalf - .1]) b.box('metal', x0, x1, deck + 2.2, deck + 2.3, z, z + .05, 'b');
  for (let x = x0 + 12, i = 0; x < x1 - 6; x += 38, i++) {
    const z = i % 2 ? deckHalf - .2 : -deckHalf + .2, arm = z > 0 ? -1 : 1;
    b.colour.set('#4a4c50'); b.box('metal', x - .09, x + .09, deck + 2.2, deck + 9, z - .09, z + .09, 'b');
    b.box('metal', x - .07, x + .07, deck + 8.9, deck + 9.05, Math.min(z, z + arm * 1.8), Math.max(z, z + arm * 1.8), 'b');
    b.colour.set('#ffb05a'); b.box('lamp', x - .22, x + .22, deck + 8.72, deck + 8.9, z + arm * 1.5 - .3, z + arm * 1.5 + .3);
  }
  // T-piers in the river, never in the street.
  b.colour.copy(shade(concrete, .92));
  for (let x = 0; x <= Math.max(-x0, x1); x += 34) for (const s of [-1, 1]) {
    const px = s * (x + 17);
    if (px < x0 + 4 || px > x1 - 4 || Math.abs(px) < w + 5) continue;
    b.box('wall', px - 1.1, px + 1.1, level, deck - 3.2, -1.3, 1.3, 'b');
    b.box('wall', px - 1.3, px + 1.3, deck - 3.2, deck - 1.8, -7.6, 7.6, '');
  }
  // The fascia board faces drivers arriving at the bridge.
  b.print = signPrint('board', SORA_BOARDS[1] ?? 1); b.colour.set('#ffffff');
  b.front('sign', -3.7, 3.7, deck - 1.7, deck + 2.1, -deckHalf - .08);
  b.frame(0, 0, 0, 0);
}

/** The open districts overlapping [from, to) of the course. */
/** Plowed snow banks heaped along both roadsides beyond the sidewalk. */
function snowBanks(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number): void {
  const lo = Math.max(from, layout.course.poses[0]!.p), hi = Math.min(to, layout.course.poses.at(-1)!.p);
  if (lo >= hi) return;
  // The plough leaves the side roads and the bridges open. Heaped straight on, the bank crossed Shin-Asahi-bashi's
  // junction and hung in the air outside the bridges' parapets. In the towns the shopkeepers have cleared their fronts.
  const mouths = isRealPicture() ? [...layout.landmarks, ...layout.street.approaches ?? []] : null;
  for (const side of [-1, 1] as const) {
    if (mouths) {
      ploughedBank(b, layout.course, side, lo, hi, (middle, half) => onMountainDeck(layout.crossings, middle)
        || !!approachAt(mouths, middle, side, half + .5) || !['forest', 'rural'].includes(layout.districtAt(middle, side)));
      continue;
    }
    const list = sections(layout, { district: 'forest', side, start: lo, end: hi }, lo, hi, 4);
    for (let i = 0; i < list.length - 1; i++) {
      const s0 = list[i]!, s1 = list[i + 1]!;
      const crest = .28 + .16 * Math.sin(s0.p * .37 + side);
      b.colour.set('#e8ecf6');
      strip(b, 'ground', s0, s1, () => SIDEWALK, .02, () => SIDEWALK + .5, crest, s => [-s.cx * .6, .8, -s.cz * .6]);
      b.colour.set('#dfe4f0');
      strip(b, 'ground', s0, s1, () => SIDEWALK + .5, crest, () => SIDEWALK + 1.3, -.06, s => [s.cx * .6, .8, s.cz * .6]);
    }
  }
}

/** Canal pieces about this long (m) along the channel, each drawn by the chunk of its nearest route progress. */
const CANAL_PIECE = 2;
interface CanalPiece {
  readonly canal: PeriodCanal; readonly p: number; readonly y: number;
  readonly a: readonly [number, number]; readonly b: readonly [number, number];
  /** Under the road and its walkway (the bridge): water only. */
  readonly under: boolean; readonly start: boolean; readonly end: boolean;
}
interface CanalBridge { readonly p: number; readonly along: number; readonly canal: PeriodCanal }
const canalPieceCache = new WeakMap<PeriodCityLayout, CanalPiece[]>();
const canalBridgeCache = new WeakMap<PeriodCityLayout, CanalBridge[]>();
function canalPieces(layout: PeriodCityLayout): CanalPiece[] {
  const cached = canalPieceCache.get(layout);
  if (cached) return cached;
  const list: CanalPiece[] = [], frame = periodCityRouteFrame(layout.course, 140);
  for (const canal of layout.street.canals ?? []) {
    const raw: { a: [number, number]; b: [number, number]; p: number | null; under: boolean }[] = [];
    for (let i = 1; i < canal.points.length; i++) {
      const [ax, az] = canal.points[i - 1]!, [bx, bz] = canal.points[i]!, n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / CANAL_PIECE));
      const point = (t: number): [number, number] => [ax + (bx - ax) * t, az + (bz - az) * t];
      const deck = (t: number) => { const f = frame(...point(t)); return !!f && f.beyond < CANAL_DECK; };
      for (let k = 0; k < n; k++) {
        // A piece crossing the bridge deck's edge splits there, so the walls stop where the bridge parapet's face drops
        // to the water and nothing of the bank stands on the walkway.
        const cuts = [k / n, (k + 1) / n];
        if (deck(cuts[0]!) !== deck(cuts[1]!)) {
          let lo = cuts[0]!, hi = cuts[1]!;
          for (let j = 0; j < 14; j++) { const mid = (lo + hi) / 2; if (deck(mid) === deck(lo)) lo = mid; else hi = mid; }
          cuts.splice(1, 0, (lo + hi) / 2);
        }
        for (let j = 1; j < cuts.length; j++) {
          const a = point(cuts[j - 1]!), b = point(cuts[j]!), f = frame((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
          raw.push({ a, b, p: f?.p ?? null, under: !!f && f.beyond < CANAL_DECK });
        }
      }
    }
    // Pieces beyond the route's reach go with the nearest piece that has a progress.
    const fallback = raw.find(piece => piece.p !== null)?.p ?? 0;
    let last = fallback;
    raw.forEach((piece, i) => {
      const p = piece.p ?? last; last = p;
      list.push({ canal, p, y: poseAt(layout.course, p).y, a: piece.a, b: piece.b, under: piece.under, start: i === 0, end: i === raw.length - 1 });
    });
  }
  canalPieceCache.set(layout, list);
  return list;
}
/** Where each canal passes under the road: the progress and the stretch of road over its channel. */
function canalBridges(layout: PeriodCityLayout): CanalBridge[] {
  const cached = canalBridgeCache.get(layout);
  if (cached) return cached;
  const list: CanalBridge[] = [], poses = layout.course.poses;
  for (const canal of layout.street.canals ?? []) for (let i = 1; i < canal.points.length; i++) {
    const [ax, az] = canal.points[i - 1]!, [bx, bz] = canal.points[i]!, ux = bx - ax, uz = bz - az;
    for (let k = 1; k < poses.length; k++) {
      const p0 = poses[k - 1]!, p1 = poses[k]!, vx = p1.x - p0.x, vz = p1.z - p0.z, d = ux * vz - uz * vx;
      if (Math.abs(d) < 1e-9) continue;
      const t = ((p0.x - ax) * vz - (p0.z - az) * vx) / d, u = ((p0.x - ax) * uz - (p0.z - az) * ux) / d;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const sine = Math.abs(d) / (Math.hypot(ux, uz) * Math.hypot(vx, vz));
      list.push({ p: p0.p + (p1.p - p0.p) * u, along: (canal.width + 2 * CANAL_COPING) / Math.max(.35, sine), canal });
    }
  }
  canalBridgeCache.set(layout, list);
  return list;
}
/**
 * The canals (PeriodCanal) whose pieces lie by this stretch of road: water between dressed-stone walls and a stone coping
 * along each bank; under the road only the water. Where a canal passes under the road, the bridge's stone parapets along
 * the walkway's outer edge, as Keiryū-bashi's before the great torii. A black railing along the copings drew as a dark
 * smear where it ran close past the camera, and was dropped.
 */
function canals(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number): void {
  const bridges = canalBridges(layout);
  const keiryu = isRealPicture() && bridges.find(bridge =>
    layout.street.arches?.some(a => a.kind === 'heian-torii' && Math.abs(a.p - bridge.p) < 100));
  const crossing = keiryu && poseAt(layout.course, keiryu.p);
  const pieces = canalPieces(layout).filter(piece => piece.p >= from && piece.p < to);
  b.frame(0, 0, 0, 0);
  for (const piece of pieces) {
    const { canal, a, y } = piece, end = piece.b, dx = end[0] - a[0], dz = end[1] - a[1], length = Math.hypot(dx, dz) || 1;
    const okazaki = keiryu && canal === keiryu.canal;
    // A higher water line at Okazaki allows the glints through the bridge rail.
    const nx = -dz / length, nz = dx / length, half = canal.width / 2, water = y - (okazaki ? .46 : canal.depth);
    const p = (along: 0 | 1, across: number, dy: number): Vec3 => {
      const [x, z] = along ? end : a;
      return [x + nx * across, dy, z + nz * across];
    };
    if (okazaki && crossing && !piece.under && Math.abs(a[0] - crossing.x) < 85)
      okazakiWater(b, a[0] - crossing.x, end[0] - crossing.x);
    else b.colour.set('#ffffff');
    quad(b, 'water', p(0, -half, water), p(1, -half, water), p(1, half, water), p(0, half, water), UP);
    if (piece.under) continue;
    for (const s of [-1, 1]) {
      const inward: Vec3 = [-s * nx, 0, -s * nz], outward: Vec3 = [s * nx, 0, s * nz];
      // The wall, dressed stone from below the water to the bank.
      b.colour.set('#8a867c');
      quad(b, 'stone', p(0, s * half, water - .4), p(1, s * half, water - .4), p(1, s * half, y - .05), p(0, s * half, y - .05), inward);
      // The coping along the bank, its face to the water and its top.
      b.colour.set('#a39e92');
      quad(b, 'stone', p(0, s * half, y - .05), p(1, s * half, y - .05), p(1, s * half, y + .14), p(0, s * half, y + .14), inward);
      quad(b, 'stone', p(0, s * half, y + .14), p(1, s * half, y + .14), p(1, s * (half + CANAL_COPING), y + .14), p(0, s * (half + CANAL_COPING), y + .14), UP);
      quad(b, 'stone', p(0, s * (half + CANAL_COPING), y - .3), p(1, s * (half + CANAL_COPING), y - .3), p(1, s * (half + CANAL_COPING), y + .14),
        p(0, s * (half + CANAL_COPING), y + .14), outward);
    }
    // The channel's ends: a stone face across it.
    for (const [cap, along] of [[piece.start, 0], [piece.end, 1]] as const) {
      if (!cap) continue;
      b.colour.set('#8a867c');
      quad(b, 'stone', p(along, -half, water - .4), p(along, half, water - .4), p(along, half, y - .05), p(along, -half, y - .05),
        along ? [dx / length, 0, dz / length] : [-dx / length, 0, -dz / length]);
    }
  }
  // The bridge parapets: granite along the walkway's outer edge, the length of the channel and its copings.
  for (const bridge of bridges) {
    if (bridge.p < from || bridge.p >= to) continue;
    if (bridge === keiryu) okazakiBank(b, layout, bridge.canal, bridge.p);
    const pose = poseAt(layout.course, bridge.p), w = pose.width, half = bridge.along / 2 + .6;
    b.frame(pose.x, pose.y, pose.z, pose.heading);
    for (const s of [-1, 1]) {
      const x0 = s * (w + CANAL_DECK - .08), x1 = s * (w + CANAL_DECK + .3);
      if (bridge === keiryu) okazakiParapet(b, w, half, s);
      else {
        b.colour.set('#b8b2a6'); b.box('stone', Math.min(x0, x1), Math.max(x0, x1), -.05, .85, -half, half, 'b');
        b.colour.set('#cfc8b8'); b.box('stone', Math.min(x0, x1) - .05, Math.max(x0, x1) + .05, .85, .97, -half - .05, half + .05, 'b');
      }
      // The parapet's face down to the water on the canal's side.
      b.colour.set('#8a867c'); b.side('stone', s * (w + CANAL_DECK + .3), -half, half, -bridge.canal.depth - .4, bridge === keiryu ? -.55 : -.05, s as -1 | 1);
    }
    b.frame(0, 0, 0, 0);
  }
}

export const buildOpenGround = buildWhole(buildOpenGroundSlices);
export function* buildOpenGroundSlices(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number, snow = 0) {
  // The last lot left its own translation and yaw on the builder. The snow banks and
  // canal edges already use world coordinates and should run along the kerb.
  b.frame(0, 0, 0, 0);
  if (isRealPicture() && layout.street.mountainWoods === 'irohazaka') irohaRoad(b, layout, from, to);
  if (isRealPicture() && layout.street.nikkoStations) kiyotakiRoad(b, layout, from, to);
  if (snow > 0) snowBanks(b, layout, from, to);
  if (layout.street.canals?.length) canals(b, layout, from, to);
  if (isRealPicture() && from <= KASUGA_BEND && KASUGA_BEND < to && layout.localsAt(KASUGA_BEND)?.kind === 'deer')
    kasugaPool(b, layout);
  const end = layout.course.poses.at(-1)!;
  const start = layout.course.poses[0]!;
  if (layout.street.aizuStation && from <= start.p && start.p < to)
    buildAizuStation(b, start, layout.street.aizuStation, !!layout.street.autumn);
  if (isRealPicture() && from <= end.p && end.p < to && layout.landmarks.some(l => l.kind === 'kasuga-torii' && l.p === KASUGA_GATE))
    wakakusaLookout(b, end, !!layout.course.storySummer);
  if (layout.street.akechidaira && from <= end.p && end.p < to) buildAkechidaira(b, layout, end, layout.street.akechidaira);
  const lookout = layout.street.kurokamidaira;
  if (lookout && from <= lookout.apex && lookout.apex < to) buildKurokamidaira(b, layout.course, lookout);
  for (const c of layout.crossings) if (c.p >= from && c.p < to) { yield* crossing(b, layout, c); yield; }
  for (const l of layout.landmarks) if (l.p >= from && l.p < to) { yield* landmark(b, layout, l); yield; }
  b.frame(0, 0, 0, 0);
  for (const run of layout.open) {
    const a = Math.max(run.start, from), c = Math.min(run.end, to);
    if (a >= c) continue;
    if (run.district === 'moat') moat(b, layout, run, a, c);
    else if (run.district === 'park') park(b, layout, run, a, c);
    else if (run.district === 'shrine') shrine(b, layout, run, a, c);
    else if (run.district === 'temple') temple(b, layout, run, a, c);
    else if (run.district === 'pond') pond(b, layout, run, a, c);
    else if (run.district === 'quay') quay(b, layout, run, a, c);
    // Forest districts use the race's tree pools, supplemented on the Kiyotaki climb.
  }
}
