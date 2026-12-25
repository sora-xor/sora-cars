import * as THREE from 'three';
import { FarLand, type FarLandPlan } from './far-land';
import { CityMeshBuilder } from './geometry';
import { TokyoRoofs } from './tokyo-roofs';
import { ARCADE_ROADS, arcadeFramePoint } from '../../arcade-geography';
import { hashInts, seeded, type PeriodCityCourse, type PeriodRealTowers } from './layout';
import { isRealPicture } from '../graphics';
import { realCity, realSkyline, realSkylineAir } from '../real/city';

/**
 * Real 1986 towers seen over the city: Tokyo Tower with its decks and the
 * bulbs along its edges (the floodlighting came in 1989), the Kasumigaseki
 * Building, Akasaka's hotels, Hamamatsucho's World Trade Center, ARK Hills,
 * Sunshine 60 and Shinjuku's west-side towers. Positions are approximate
 * (WGS84, a few tens of metres). Each is drawn at most PLACE metres from the
 * camera in its true direction, scaled to its true angular size, so it never
 * meets the far plane or the fog.
 */
const PLACE = 520;
// A few kilometres of low and middle roofs sit between the open parks and
// the distant towers. Keep their angular size in the same compressed space.
const ROOF_RADIUS = PLACE - 42, ROOF_SCALE = ROOF_RADIUS / 3200;
const METRES_PER_DEGREE_NORTH = 110574;
type Builder = CityMeshBuilder;
type Random = () => number;
type Build = (b: Builder, random: Random, offices?: TokyoRoofs, site?: PeriodDistant) => void;
interface Landmark { readonly lat: number; readonly lon: number; readonly build: Build }

/** A continuous silhouette below the individually located Tokyo landmarks.
 * The blocks and rooftop plant rooms are estimates, stable in compass space.
 * The lower edge extends below the visible ground, even across a moat. */
function tokyoRoofs(): THREE.BufferGeometry {
  const b = new CityMeshBuilder(0, 0), random = seeded(1986), count = 480;
  const half = ROOF_RADIUS * Math.tan(Math.PI / count) + .02;
  for (let i = 0; i < count; i++) {
    const yaw = i * Math.PI * 2 / count;
    b.frame(Math.sin(yaw) * ROOF_RADIUS, 0, Math.cos(yaw) * ROOF_RADIUS, yaw);
    const h = (14 + Math.floor(random() * 7) * 3.6) * ROOF_SCALE;
    b.colour.set('#aa9f98').multiplyScalar(.56 + random() * .38);
    b.front('wall', -half, half, -120, h, 0, -1);
    if (random() < .57) b.front('wall', -half * .6, half * .18, h, h + .86, 0, -1);
  }
  return b.finish().get('wall')!;
}

/** A plain slab tower: two paints for form, lit floor runs, red aviation lights. */
function tower(w: number, d: number, h: number, paint: string, crown: 'flat' | 'step' | 'mast' = 'flat', lit = .45) {
  return (b: Builder, random: Random, offices?: TokyoRoofs, site?: PeriodDistant) => {
    const c = new THREE.Color(paint);
    if (offices && site) return offices.add(site, b, w, d, h, c, crown);
    b.colour.copy(c); b.front('wall', -w / 2, w / 2, 0, h, -d / 2, -1); b.front('wall', -w / 2, w / 2, 0, h, d / 2, 1);
    b.colour.copy(c).multiplyScalar(.78); b.side('wall', -w / 2, -d / 2, d / 2, 0, h, -1); b.side('wall', w / 2, -d / 2, d / 2, 0, h, 1);
    b.colour.copy(c).multiplyScalar(.6); b.flat('wall', -w / 2, w / 2, -d / 2, d / 2, h);
    if (crown === 'step') { b.colour.copy(c).multiplyScalar(.85); b.box('wall', -w * .3, w * .3, h, h + 9, -d * .3, d * .3); }
    if (crown === 'mast') { b.colour.set('#6a6a70'); b.box('wall', -1, 1, h, h + 28, -1, 1, 'b'); }
    // Lit runs of windows, floor by floor, on all four faces.
    const warm = new THREE.Color(1, .66, .34).multiplyScalar(2.4), cool = new THREE.Color(.62, .66, 1).multiplyScalar(2);
    // Round 26, the real picture's city that works late (b.lateRooms, window-suites.ts): as the near blocks, the tower
    // draws its share from the street plan's range and lights that share of its floors whole (three quarters to all of
    // each face), the floors just past it along a run of some faces, and leaves the rest dark: about the share of its
    // facades, so the near blocks and the far towers agree.
    const late = b.lateRooms ? b.lateRooms[0] + (b.lateRooms[1] - b.lateRooms[0]) * random() : -1;
    for (let y = 9, rank = 0; y < h - 4; y += 3.8) for (let face = 0; face < 4; face++) {
      if (late >= 0 && face === 0) rank = random();
      const whole = late >= 0 && rank < late - .1;
      if (late >= 0 ? !whole && (rank > late + .1 || random() < .5) : random() > lit) continue;
      const span = face < 2 ? w : d, length = span * (whole ? .75 + random() * .25 : late >= 0 ? .25 + random() * .5 : .12 + random() * .5);
      const start = -span / 2 + random() * (span - length) + 1;
      b.colour.copy(random() < (late >= 0 ? .45 : .7) ? cool : warm);
      // Floor-high bands: kilometres away a lit floor must still cover an art cell. (The late floors, the real picture's: a
      // window's height, so floor after lit floor still reads as floors, and as many warm offices as cool ones.)
      const y0 = late >= 0 ? y + .5 : y, y1 = late >= 0 ? y + 2.9 : y + 3.2;
      if (face === 0) b.front('lamp', start, start + length - 2, y0, y1, -d / 2 - .4, -1);
      else if (face === 1) b.front('lamp', start, start + length - 2, y0, y1, d / 2 + .4, 1);
      else b.side('lamp', face === 2 ? -w / 2 - .4 : w / 2 + .4, start, start + length - 2, y0, y1, face === 2 ? -1 : 1);
    }
    b.colour.setRGB(4, .3, .2);
    const top = crown === 'mast' ? h + 28 : crown === 'step' ? h + 9 : h;
    for (const [x, z] of [[-w / 2, -d / 2], [w / 2, d / 2]] as const) b.box('lamp', x - 2, x + 2, top, top + 3, z - 2, z + 2);
  };
}

/** Tokyo Tower (1958): an orange-and-white tapering lattice with two decks. */
/** The tower's taper (height, half-width) and its paint: from the main deck up, alternate international orange and
 * white in seven equal bands, the scheme the 1986 repaint brought in when the aviation law changed (it had been
 * eleven); the repaint also made the orange redder. The month of the 1986 repaint is unconfirmed. */
const TOWER_TAPER: readonly (readonly [number, number])[] = [[0, 44], [40, 32], [90, 21], [120, 15], [150, 12.5], [185, 9], [223, 6.5], [250, 4.4], [262, 2.2], [333, .8]];
const towerHalfWidth = (y: number) => {
  const i = Math.max(0, TOWER_TAPER.findIndex(([top]) => top >= y) - 1), [y0, h0] = TOWER_TAPER[i]!, [y1, h1] = TOWER_TAPER[i + 1] ?? TOWER_TAPER[i]!;
  return h0 + (h1 - h0) * (y1 > y0 ? (y - y0) / (y1 - y0) : 0);
};
const TOWER_BANDS = [0, 40, 90, 120, ...Array.from({ length: 8 }, (_, i) => 150 + (333 - 150) * i / 7)];
function tokyoTower(b: Builder): void {
  const rings = TOWER_BANDS.map(y => [y, towerHalfWidth(y)] as const);
  const orange = new THREE.Color('#d6482a'), white = new THREE.Color('#e9e4da'), bulbs = new THREE.Color(1, .74, .42).multiplyScalar(3);
  for (let i = 0; i < rings.length - 1; i++) {
    const [y0, h0] = rings[i]!, [y1, h1] = rings[i + 1]!, band = i % 2 ? white : orange;
    for (let face = 0; face < 4; face++) {
      const turn = (x: number, y: number, h: number): [number, number, number] => {
        const corners = [[x, -h], [h, x], [-x, h], [-h, -x]] as const, [px, pz] = corners[face]!;
        return [px, y, pz];
      };
      const normal: [number, number, number] = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]][face] as [number, number, number];
      b.colour.copy(band).multiplyScalar(face % 2 ? .78 : 1);
      b.face('wall', [turn(-h0, y0, h0), turn(h0, y0, h0), turn(h1, y1, h1), turn(-h1, y1, h1)], normal);
      // The edge bulbs outline the silhouette at night.
      if (y0 < 262) {
        b.colour.copy(bulbs);
        const out = (p: [number, number, number]): [number, number, number] => [p[0] + normal[0] * .6, p[1], p[2] + normal[2] * .6];
        // Wide enough (6 m) to hold an art cell from three or four kilometres.
        b.face('lamp', [out(turn(-h0, y0, h0)), out(turn(-h0 + 6, y0, h0)), out(turn(-h1 + Math.min(6, h1), y1, h1)), out(turn(-h1, y1, h1))], normal);
        b.face('lamp', [out(turn(h0 - 6, y0, h0)), out(turn(h0, y0, h0)), out(turn(h1, y1, h1)), out(turn(h1 - Math.min(6, h1), y1, h1))], normal);
      }
    }
  }
  // The main deck's walls were international orange until the late 1990s (white since 1996-98).
  b.colour.copy(orange).multiplyScalar(.9); b.box('wall', -18, 18, 120, 148, -18, 18);
  b.colour.set('#cfcac0'); b.box('wall', -7.5, 7.5, 223, 250, -7.5, 7.5);
  b.colour.setRGB(2.6, 1.7, .9);
  for (const [y0, y1, h] of [[127, 141, 18.4], [233, 243, 7.9]] as const) {
    b.front('lamp', -h, h, y0, y1, -h, -1); b.front('lamp', -h, h, y0, y1, h, 1);
    b.side('lamp', -h, -h, h, y0, y1, -1); b.side('lamp', h, -h, h, y0, y1, 1);
  }
  b.colour.setRGB(4, .3, .2);
  for (const y of [150, 252, 330]) b.box('lamp', -2.5, 2.5, y, y + 4, -2.5, 2.5);
}

/** Akasaka Prince (1982): the white folded fan of guest rooms. */
function akasakaPrince(b: Builder, random: Random, offices?: TokyoRoofs, site?: PeriodDistant): void {
  for (let fold = -2; fold <= 2; fold++) {
    b.frame(fold * 13, 0, Math.abs(fold) * 6, fold * .32);
    tower(13, 18, 138, '#e7e4dc', fold === 0 ? 'step' : 'flat', .55)(b, random, offices, site);
  }
  b.frame(0, 0, 0, 0);
}
/** Hotel New Otani (1964): a Y of wings under the round, blue-lit sky lounge. */
function newOtani(b: Builder, random: Random, offices?: TokyoRoofs, site?: PeriodDistant): void {
  for (const angle of [0, 2.09, 4.19]) { b.frame(Math.sin(angle) * 18, 0, Math.cos(angle) * 18, angle); tower(16, 36, 70, '#dcd6c8', 'flat', .5)(b, random, offices, site); }
  b.frame(0, 0, 0, 0);
  b.colour.set('#bfc4c8'); b.cylinder('wall', 0, 70, 0, 14, 7, 18);
  b.colour.setRGB(.5, .9, 2.6); b.cylinder('lamp', 0, 72, 0, 14.3, 3, 18, false);
}

/** Nikolai Cathedral (1891; dome rebuilt 1929) at Surugadai: the green Byzantine dome and its bell tower. */
function nikolai(b: Builder): void {
  const stone = new THREE.Color('#d8cfbf'), copper = new THREE.Color('#5e9a82');
  b.colour.copy(stone); b.box('wall', -16, 16, 0, 12, -10, 10); b.box('wall', -7, 7, 0, 12, -22, 22);
  b.colour.copy(stone); b.cylinder('wall', 0, 12, 0, 8, 7, 16);
  for (let i = 0; i < 6; i++) {
    const t0 = i / 6, t1 = (i + 1) / 6, r0 = 9 * Math.cos(t0 * Math.PI / 2), r1 = 9 * Math.cos(t1 * Math.PI / 2);
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, c = (k + 1) / 16 * Math.PI * 2, m = (a + c) / 2;
      b.colour.copy(copper).multiplyScalar(.85 + .15 * Math.cos(m - 1));
      b.face('wall', [[Math.cos(a) * r0, 19 + Math.sin(t0 * Math.PI / 2) * 9, Math.sin(a) * r0], [Math.cos(c) * r0, 19 + Math.sin(t0 * Math.PI / 2) * 9, Math.sin(c) * r0],
        [Math.cos(c) * r1, 19 + Math.sin(t1 * Math.PI / 2) * 9, Math.sin(c) * r1], [Math.cos(a) * r1, 19 + Math.sin(t1 * Math.PI / 2) * 9, Math.sin(a) * r1]], [Math.cos(m), .5, Math.sin(m)]);
    }
  }
  b.colour.copy(stone); b.box('wall', -4, 4, 0, 30, 20, 28);
  b.colour.copy(copper); b.box('wall', -3, 3, 30, 36, 21, 27); b.box('wall', -.3, .3, 28, 40, -.3, .3);
}
/**
 * GFX-CITY-2: 1 (the default) cuts each band face of a far mountain along one continuous snow line, rock below and snow
 * above (`snowBand`), so the ragged edge runs on from face to face. 0 colours a whole face by whether its middle lies
 * above the line, as before: where the line dipped under a face's middle by less than a band, a whole face of rock stood up
 * into the snowfield (the dark notch over Hakone's road at 5.2 km at night). Build time: PeriodCity.snowLineCut rebuilds
 * the skyline.
 */
export const snowLineCut = { value: 1 };
/**
 * One band face from ring t0 to t1 between angles a0 and a1, rock below the snow line and snow above. The line runs
 * straight across the face from its height (in rings' units) at a0, `e0`, to its height at a1, `e1`, so it meets its
 * neighbours' on their shared sides; the face (corners in its own order, so each part keeps its winding) is clipped to each
 * side of it and the parts drawn as fans. A part with no area is left out.
 */
function snowBand(b: Builder, rock: THREE.Color, cap: THREE.Color, shade: number, t0: number, t1: number, a0: number, a1: number,
  e0: number, e1: number, point: (t: number, a: number) => [number, number, number], normal: [number, number, number]): void {
  const corners: [number, number][] = [[t0, a0], [t0, a1], [t1, a1], [t1, a0]];
  // Height over the line at a corner (t, a): positive in the snow.
  const over = ([t, a]: readonly [number, number]) => t - (e0 + (e1 - e0) * (a - a0) / (a1 - a0));
  const part = (colour: THREE.Color, sign: 1 | -1) => {
    const kept: [number, number][] = [];
    corners.forEach((p, i) => {
      const q = corners[(i + 1) % 4]!, sp = over(p) * sign, sq = over(q) * sign;
      if (sp >= 0) kept.push(p);
      if ((sp > 0 && sq < 0) || (sp < 0 && sq > 0)) { const k = sp / (sp - sq); kept.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
    });
    const unique = kept.filter((p, i) => { const q = kept[(i + kept.length - 1) % kept.length]!; return Math.abs(p[0] - q[0]) > 1e-9 || Math.abs(p[1] - q[1]) > 1e-9; });
    if (unique.length < 3) return;
    b.colour.copy(colour).multiplyScalar(shade);
    const at = unique.map(([t, a]) => point(t, a));
    if (at.length <= 4) { b.face('wall', at, normal); return; }
    for (let i = 1; i + 1 < at.length; i++) b.face('wall', [at[0]!, at[i]!, at[i + 1]!], normal);
  };
  part(rock, -1);
  part(cap, 1);
}
/** A distant volcano: concave slopes and a snow cap with a ragged lower edge. */
export function mountain(height: number, radius: number, snowLine: number, body: string, snow: string) {
  return (b: Builder, random: Random) => {
    const rings = 18, segments = 44, rock = new THREE.Color(body), cap = new THREE.Color(snow), phase = random() * 10;
    const r = (t: number) => radius * (.03 + (1 - t) ** 1.9);
    for (let i = 0; i < rings; i++) for (let k = 0; k < segments; k++) {
      const t0 = i / rings, t1 = (i + 1) / rings, a0 = k / segments * Math.PI * 2, a1 = (k + 1) / segments * Math.PI * 2, m = (a0 + a1) / 2;
      const edgeAt = (a: number) => snowLine + .05 * Math.sin(a * 7 + phase) + .03 * Math.sin(a * 17 + phase * 2), edge = edgeAt(m);
      const point = (t: number, a: number): [number, number, number] => [Math.cos(a) * r(t), t * height, Math.sin(a) * r(t)];
      if (snowLineCut.value > 0) { snowBand(b, rock, cap, .82 + .18 * Math.cos(m - 1), t0, t1, a0, a1, edgeAt(a0), edgeAt(a1), point, [Math.cos(m), .3, Math.sin(m)]); continue; }
      b.colour.copy((t0 + t1) / 2 > edge ? cap : rock).multiplyScalar(.82 + .18 * Math.cos(m - 1));
      b.face('wall', [point(t0, a0), point(t0, a1), point(t1, a1), point(t1, a0)], [Math.cos(m), .3, Math.sin(m)]);
    }
  };
}
/** A far mountain that is no volcano: a broad massif of rounded domes, a main summit with lower shoulders either
 * side so its crest runs uneven, as Hakone's Sengen-yama and Myōjōgatake or Nikkō's Akanagi-san stand; `snowLine`
 * above 1 leaves it bare. */
export function massif(height: number, radius: number, snowLine: number, body: string, snow: string) {
  return (b: Builder, random: Random) => {
    const rings = 10, segments = 32, rock = new THREE.Color(body), cap = new THREE.Color(snow), phase = random() * 10, turn = random() * Math.PI;
    const dome = (cx: number, cz: number, rise: number, foot: number, seed: number) => {
      const lobe = (a: number) => 1 + .16 * Math.sin(a * 2 + seed) + .09 * Math.sin(a * 5 + seed * 1.7);
      const point = (t: number, a: number): [number, number, number] => {
        const r = foot * lobe(a) * (1 - t) ** .6;
        return [cx + Math.cos(a) * r, t * rise, cz + Math.sin(a) * r];
      };
      for (let i = 0; i < rings; i++) for (let k = 0; k < segments; k++) {
        const t0 = i / rings, t1 = (i + 1) / rings, a0 = k / segments * Math.PI * 2, a1 = (k + 1) / segments * Math.PI * 2, m = (a0 + a1) / 2;
        // Snow lies above the same height on every dome, ragged at its edge.
        const edgeAt = (a: number) => (snowLine + .05 * Math.sin(a * 6 + seed) + .03 * Math.sin(a * 13 + seed * 2)) * height / rise, edge = edgeAt(m);
        if (snowLineCut.value > 0 && i < rings - 1) {
          snowBand(b, rock, cap, .82 + .18 * Math.cos(m - 1), t0, t1, a0, a1, edgeAt(a0), edgeAt(a1), point, [Math.cos(m), .5, Math.sin(m)]);
          continue;
        }
        b.colour.copy((t0 + t1) / 2 > edge ? cap : rock).multiplyScalar(.82 + .18 * Math.cos(m - 1));
        const corners = i === rings - 1 ? [point(t0, a0), point(t0, a1), point(1, m)] : [point(t0, a0), point(t0, a1), point(t1, a1), point(t1, a0)];
        b.face('wall', corners, [Math.cos(m), .5, Math.sin(m)]);
      }
    };
    dome(0, 0, height, radius * .78, phase);
    const reach = radius * .46;
    dome(Math.cos(turn) * reach, Math.sin(turn) * reach, height * .74, radius * .6, phase + 3);
    dome(-Math.cos(turn) * reach * 1.1, -Math.sin(turn) * reach * 1.1, height * .58, radius * .55, phase + 7);
  };
}
/** Something far off at fixed render coordinates (Arcade courses have no real origin). */
export interface PeriodDistant {
  readonly x: number; readonly z: number; readonly build: Build;
  /** Ground elevation under it, in the route's metres (Tokyo's city stands near 10 m). */
  readonly y?: number;
  /** Hidden within this many metres, where the full landmark model stands instead. */
  readonly hideWithin?: number;
  /** The ground itself out to the horizon (far-land.ts), drawn instead of a far object. */
  readonly land?: FarLandPlan;
  /** Its group's name (round 27: the real picture's far office towers, 'real-city-towers'). */
  readonly name?: string;
}
/** A far mountain at its real summit round an Arcade road: latitude, longitude and height above the sea, placed in the
 * course's frame (arcade-geography.ts `arcadeFramePoint`: ahead along the start line's heading, and to its left), its
 * silhouette standing on land `base` metres above the sea (by default just above the start line). */
const summit = (track: number, lat: number, lon: number, height: number, radius: number, snowLine: number, body: string,
  { cone = false, base }: { cone?: boolean; base?: number } = {}): PeriodDistant => {
  const at = arcadeFramePoint(track, lat, lon), start = ARCADE_ROADS[track]!.startElevation, foot = base ?? start + 10;
  return { x: at.left, z: at.ahead, y: foot - start, build: (cone ? mountain : massif)(height - foot, radius, snowLine, body, '#d9dbea') };
};
/**
 * The mountains round the Arcade roads at their real summits (OpenStreetMap). A far mountain is a silhouette the camera
 * must stay outside, so each stands clear of the course on its real road by more than its own
 * foot: the slopes the road is itself cut into (Yusaka-yama and Tōnomine in Hakone's lower gorge, Sengen-yama's flank
 * above it) are the banks beside the road, and only their upper masses stand here. Route 1 climbs Sengen-yama's flank
 * to Miyanoshita within 900 m of its top, so it is narrow and stands on the 350 m terrace round it; Myōjōgatake's foot
 * is the far side of the Haya-kawa from Miyanoshita.
 * Hakone (Route 1 leaves Yumoto heading 228° and winds west): Sengen-yama (802 m) and Kamiyama (1,438 m) to the west,
 * Myōjōgatake (924 m) and Myōjingatake (1,169 m) across the Haya-kawa to the north-west. Mt. Fuji cannot be seen from
 * this stretch of the road, so it is not drawn.
 * Nikkō (the main street runs 295°): Nantai-san (2,484 m) ahead to the left, Nyohō-san (2,483 m) ahead to the right and
 * Akanagi-san (2,011 m) to its right, with Nakimushi-yama (1,104 m) on the left across the Daiya.
 */
export const ARCADE_DISTANT: readonly (readonly PeriodDistant[])[] = [
  [summit(0, 35.2334873, 139.0595048, 802, 650, .6, '#343f64', { base: 350 }), summit(0, 35.2561211, 139.0674855, 924, 1050, .55, '#37426a', { base: 300 }),
    summit(0, 35.2794977, 139.0525134, 1169, 2400, .5, '#3a466e'), summit(0, 35.2334784, 139.0209682, 1438, 1900, .45, '#3d4a74')],
  [],
  // Nantai-san is the one true cone; Nyohō-san and Akanagi-san are broken old volcanoes.
  [summit(2, 36.7651459, 139.4908754, 2484, 5200, .62, '#3e5a62', { cone: true }), summit(2, 36.8114429, 139.5364791, 2483, 3500, .64, '#42606a'),
    summit(2, 36.8091988, 139.5691913, 2011, 2600, .8, '#3c565e'), summit(2, 36.7304176, 139.5963423, 1104, 1600, 1.01, '#34504c')],
];

function shinjuku(lat: number, lon: number, w: number, d: number, h: number, paint: string, crown: 'flat' | 'step' | 'mast'): Landmark {
  return { lat, lon, build: tower(w, d, h, paint, crown, .4) };
}
/** Approximate positions of the 1986 skyline. */
const LANDMARKS: readonly Landmark[] = [
  { lat: 35.65858, lon: 139.74543, build: tokyoTower },
  { lat: 35.67080, lon: 139.74960, build: tower(52, 32, 147, '#cdcbc4', 'mast', .5) },   // Kasumigaseki Building, 1968
  // Uchisaiwaichō, over Hibiya Park (heights approximate): Fukoku Seimei (1980, 29 floors), Hibiya Kokusai (1981)
  // and the Imperial Hotel's tower (1983).
  { lat: 35.67060, lon: 139.75510, build: tower(50, 40, 120, '#c8c6c0', 'flat', .45) },
  { lat: 35.66930, lon: 139.75510, build: tower(56, 40, 110, '#b7b2a6', 'flat', .45) },
  { lat: 35.67180, lon: 139.75920, build: tower(52, 30, 115, '#d8d2c4', 'step', .5) },
  { lat: 35.65550, lon: 139.75690, build: tower(48, 30, 163, '#5c5a5c', 'step', .45) },  // World Trade Center, Hamamatsucho
  { lat: 35.66690, lon: 139.74070, build: tower(46, 38, 153, '#bdb39e', 'step', .5) },   // ARK Mori Building, 1986
  { lat: 35.67960, lon: 139.73720, build: akasakaPrince },
  { lat: 35.68070, lon: 139.73390, build: newOtani },
  { lat: 35.72930, lon: 139.71930, build: tower(62, 42, 240, '#a9a8a6', 'mast', .45) },  // Sunshine 60, 1978
  shinjuku(35.68980, 139.69260, 56, 40, 178, '#e3e0d8', 'flat'),   // Keio Plaza
  shinjuku(35.69180, 139.69280, 58, 58, 210, '#c9c6be', 'step'),   // Sumitomo
  shinjuku(35.69230, 139.69430, 52, 40, 225, '#3e3e44', 'mast'),   // Mitsui
  shinjuku(35.69290, 139.69560, 50, 42, 210, '#b8ad98', 'step'),   // Nomura
  shinjuku(35.69300, 139.69660, 46, 40, 200, '#8e7f72', 'flat'),   // Yasuda Kasai
  shinjuku(35.69210, 139.69750, 54, 40, 223, '#cfcdc6', 'step'),   // Center Building
  shinjuku(35.68890, 139.69210, 38, 30, 165, '#d6d2c8', 'mast'),   // KDD
  shinjuku(35.68820, 139.69300, 52, 52, 134, '#c4c8cc', 'flat'),   // NS Building
  { lat: 35.69940, lon: 139.76530, build: nikolai },
  // Mt. Fuji, about 95 km west-southwest, over the city on clear evenings.
  { lat: 35.36060, lon: 138.72740, build: mountain(3776, 15000, .64, '#4a5684', '#eceaf2') },
];

/**
 * Round 27 (CITY), the real picture's far street: one of the anonymous office towers of 1986 that stood behind the
 * frontage blocks (ten to twenty-odd floors past the 31 m limit's end), for the towers receding into the rain at the end
 * of a long street (the target). A slab with its plant room on top; at night each floor a row of lit window bays (3.2 m
 * of glass between 0.6 m piers, so it reads as windows and not as stripes, the piers over a pixel at 520 m), a block's
 * share of them lit in runs as the near blocks' late rooms (b.lateRooms), in warm and cool tubes; a lit rooftop sign on
 * some; two small red aviation lights on the roof's corners.
 */
function cityTower(w: number, d: number, storeys: number, paint: THREE.Color, crown: number, sign: THREE.Color | null) {
  return (b: Builder, random: Random) => {
    const ground = 6, storey = 3.8, h = ground + storey * (storeys - 1);
    b.colour.copy(paint); b.front('wall', -w / 2, w / 2, 0, h, -d / 2, -1); b.front('wall', -w / 2, w / 2, 0, h, d / 2, 1);
    b.colour.copy(paint).multiplyScalar(.8); b.side('wall', -w / 2, -d / 2, d / 2, 0, h, -1); b.side('wall', w / 2, -d / 2, d / 2, 0, h, 1);
    b.colour.copy(paint).multiplyScalar(.6); b.flat('wall', -w / 2, w / 2, -d / 2, d / 2, h);
    // The plant room (larger on some), on the roof.
    const pw = w * (.3 + .25 * crown), pd = d * .5, ph = 4 + 3 * crown;
    b.colour.copy(paint).multiplyScalar(.7); b.box('wall', -pw / 2, pw / 2, h, h + ph, -pd / 2, pd / 2);
    const share = b.lateRooms ? b.lateRooms[0] + (b.lateRooms[1] - b.lateRooms[0]) * random() : .45 + .3 * random();
    const warm = new THREE.Color(1, .7, .4).multiplyScalar(2.2), cool = new THREE.Color(.78, .84, 1).multiplyScalar(1.9);
    const bay = 3.8, glass = 3.2;
    for (let f = 1, y = ground; f < storeys; f++, y += storey) for (let face = 0; face < 4; face++) {
      if (random() >= share) continue;
      const span = face < 2 ? w : d, bays = Math.floor((span - 1) / bay), run = Math.max(1, Math.round(bays * (.4 + .6 * random())));
      const first = Math.floor(random() * (bays - run + 1)), x0 = -bays * bay / 2;
      b.colour.copy(random() < .55 ? warm : cool).multiplyScalar(.75 + .35 * random());
      for (let i = first; i < first + run; i++) {
        const a = x0 + i * bay + (bay - glass) / 2, c = a + glass, y0 = y + .9, y1 = y + 2.9;
        if (face === 0) b.front('lamp', a, c, y0, y1, -d / 2 - .3, -1);
        else if (face === 1) b.front('lamp', a, c, y0, y1, d / 2 + .3, 1);
        else b.side('lamp', face === 2 ? -w / 2 - .3 : w / 2 + .3, a, c, y0, y1, face === 2 ? -1 : 1);
      }
    }
    if (sign) {
      // A lit name board on the roof's street edge (the frame dark, the face lit).
      const sw = Math.min(w * .6, 18), sh = sw * .22;
      b.colour.set('#2a2a2c'); b.box('wall', -sw / 2 - .4, sw / 2 + .4, h, h + sh + .6, -d / 2 + 1, -d / 2 + 1.6);
      b.colour.copy(sign); b.front('lamp', -sw / 2, sw / 2, h + .4, h + .4 + sh, -d / 2 + .9, -1);
    }
    b.colour.setRGB(4, .3, .2);
    for (const [x, z] of [[-w / 2 + .8, -d / 2 + .8], [w / 2 - .8, d / 2 - .8]] as const) b.box('lamp', x - .6, x + .6, h + ph, h + ph + 1.2, z - .6, z + .6);
  };
}
const TOWER_PAINTS = ['#8a8680', '#6e6c6a', '#9a9284', '#5a5856', '#7a746a', '#a8a49a', '#4e5054'].map(c => new THREE.Color(c));
const TOWER_SIGNS = [new THREE.Color(2.4, .5, .4), new THREE.Color(2.2, 2.2, 2), new THREE.Color(.6, 1.2, 2.4), new THREE.Color(2.4, 1.6, .4)];

/**
 * Round 27 (CITY), the real picture: clusters of far office towers round a circuit's outside (never inside the loop: there
 * Tokyo keeps the Palace and its moats), each cluster one far object (one draw for its walls, one for its lights), every
 * tower in it at least `near` metres from the road, so the near city's blocks stand in front of it and it never stands on
 * the road. Placed by the course's own hash: the same towers every run.
 */
export function realCityTowers(course: PeriodCityCourse, plan: PeriodRealTowers): PeriodDistant[] {
  const poses = course.poses;
  if (!course.circuit || poses.length < 8) return [];
  const step = Math.max(1, Math.floor(poses.length / 400)), ring = poses.filter((_, i) => i % step === 0);
  const inside = (x: number, z: number) => {
    let odd = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i]!, c = ring[j]!;
      if ((a.z > z) !== (c.z > z) && x < (c.x - a.x) * (z - a.z) / (c.z - a.z) + a.x) odd = !odd;
    }
    return odd;
  };
  const nearest = (x: number, z: number) => {
    let best = Infinity, y = 10;
    for (const pose of ring) { const d = Math.hypot(pose.x - x, pose.z - z); if (d < best) { best = d; y = pose.y; } }
    return { distance: best, y };
  };
  const random = seeded(hashInts(Math.round(course.length), poses.length, 2727));
  const items: PeriodDistant[] = [], placed: { x: number; z: number }[] = [];
  for (let k = 0, tries = 0; k < plan.clusters && tries < plan.clusters * 20; tries++) {
    // A centre outward from a point of the course (to its left, (cos h, -sin h), or right), `near` to `far` metres out.
    const pose = poses[Math.floor(random() * poses.length)]!;
    const out = random() < .5 ? 1 : -1, reach = plan.near + 60 + (plan.far - plan.near - 60) * random();
    const cx = pose.x + Math.cos(pose.heading) * out * reach, cz = pose.z - Math.sin(pose.heading) * out * reach;
    if (inside(cx, cz)) continue;
    const towers: { x: number; z: number; yaw: number; w: number; d: number; storeys: number; paint: THREE.Color; crown: number; sign: THREE.Color | null }[] = [];
    const count = plan.perCluster[0] + Math.floor(random() * (plan.perCluster[1] - plan.perCluster[0] + 1)), yaw = random() * Math.PI;
    for (let t = 0, attempts = 0; t < count && attempts < 40; attempts++) {
      const x = cx + (random() - .5) * 220, z = cz + (random() - .5) * 220;
      const w = 26 + random() * 26, d = 18 + random() * 16;
      if (inside(x, z) || nearest(x, z).distance < plan.near + w / 2) continue;
      if (placed.some(o => Math.hypot(o.x - x, o.z - z) < 58)) continue;
      placed.push({ x, z }); t++;
      const storeys = Math.round(plan.storeys[0] + (plan.storeys[1] - plan.storeys[0]) * random() ** 1.4);
      towers.push({ x, z, yaw: yaw + (random() < .3 ? Math.PI / 2 : 0) + (random() - .5) * .2, w, d, storeys,
        paint: TOWER_PAINTS[Math.floor(random() * TOWER_PAINTS.length)]!, crown: random(), sign: random() < .35 ? TOWER_SIGNS[Math.floor(random() * TOWER_SIGNS.length)]! : null });
    }
    if (!towers.length) continue;
    k++;
    const ground = nearest(cx, cz).y;
    items.push({ x: cx, z: cz, y: ground, name: 'real-city-towers', build: (b, r, offices, site) => {
      for (const tower of towers) {
        b.frame(tower.x - cx, 0, tower.z - cz, tower.yaw);
        if (offices && site) offices.add(site, b, tower.w, tower.d, 6 + 3.8 * (tower.storeys - 1), tower.paint, 'flat', tower.sign);
        else cityTower(tower.w, tower.d, tower.storeys, tower.paint, tower.crown, tower.sign)(b, r);
      }
      b.frame(0, 0, 0, 0);
    } });
  }
  return items;
}

/** Round twenty: 1 holds the far towers near the night's violet through the twilight (0: they lightened from daylight .2). */
export const skylineTwilight = { value: 1 };
/** Round twenty: the far towers' lights (lit floor bands, aviation lights, Tokyo Tower's bulbs) from the twilight on, x their
 * emission (1: as before; the night keeps them whole). */
export const skylineWindowGain = { value: .6 };

/** Distant landmark silhouettes for a course whose origin is a real place. */
export class PeriodSkyline {
  readonly group = new THREE.Group();
  private readonly roofs?: THREE.Mesh;
  private readonly offices?: ReturnType<TokyoRoofs['build']>;
  private readonly towers: { readonly mesh: THREE.Group; readonly x: number; readonly z: number; readonly y: number; readonly hideWithin: number }[] = [];
  private readonly land: FarLand | undefined;
  /** Round 26: the towers' lights as built, and built with the street plan's late floors (`late`), one set shown. */
  private readonly todayLamps: THREE.Mesh[] = [];
  private readonly lateLamps: THREE.Mesh[] = [];
  private readonly silhouette = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  private readonly lights = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  /** At night the far towers catch the city's glow: a violet skyline, as in the cutscenes' far shores. */
  private readonly night = new THREE.Color('#5a4a78');
  private readonly dawn = new THREE.Color('#b9a6b4');

  /** `origin`: the course's real (lat, lon), adding the 1986 skyline; render X is west, Z north. */
  /** `late`: the street plan's late shares (the real picture's city that works late; PeriodStreetPlan.lateRooms). */
  constructor(origin: { readonly lat: number; readonly lon: number } | null, distant: readonly PeriodDistant[] = [],
    late: readonly [number, number] | null = null) {
    this.group.name = 'SORA period skyline (1986 landmarks)';
    this.silhouette.name = 'period-skyline-silhouettes'; this.lights.name = 'period-skyline-lights';
    if (origin) {
      this.roofs = new THREE.Mesh(tokyoRoofs(), this.silhouette);
      this.roofs.name = 'Tokyo distant rooftops';
      this.group.add(this.roofs);
    }
    realSkylineAir(this.silhouette, isRealPicture()); // Compiled fogged from the course's warm-up on.
    const east = origin ? 111320 * Math.cos(origin.lat * Math.PI / 180) : 0;
    const offices = origin && isRealPicture() ? new TokyoRoofs() : undefined;
    const items: PeriodDistant[] = [...(origin ? LANDMARKS.map(landmark => ({ build: landmark.build,
      x: -(landmark.lon - origin.lon) * east, z: (landmark.lat - origin.lat) * METRES_PER_DEGREE_NORTH })) : []), ...distant];
    const land = distant.find(item => item.land)?.land;
    this.land = land ? new FarLand(land) : undefined;
    if (this.land) this.group.add(this.land.group);
    items.forEach((item, index) => {
      if (item.land) return;
      const b = new CityMeshBuilder(0, 0);
      b.frame(0, 0, 0, 0);
      item.build(b, seeded(hashInts(index, 1986)), offices, item);
      const mesh = new THREE.Group();
      if (item.name) mesh.name = item.name;
      for (const [key, geometry] of b.finish()) {
        const part = new THREE.Mesh(geometry, key === 'lamp' ? this.lights : this.silhouette);
        mesh.add(part);
        if (late && !offices && key === 'lamp') this.todayLamps.push(part);
      }
      if (!mesh.children.length) return;
      // The combined offices change tenancy in the shader. The other
      // Tokyo landmarks keep the same lamps at every occupancy.
      if (late && !offices) {
        // Round 26, the real picture's city that works late: the same tower's lights built again with its late floors (from
        // the same stream; its walls are the same), shown in their place while realCity.lateRooms is on.
        const l = new CityMeshBuilder(0, 0);
        l.frame(0, 0, 0, 0); l.lateRooms = late;
        item.build(l, seeded(hashInts(index, 1986)));
        const lamps = l.finish().get('lamp');
        if (lamps) { const part = new THREE.Mesh(lamps, this.lights); part.visible = false; mesh.add(part); this.lateLamps.push(part); }
      }
      this.group.add(mesh);
      this.towers.push({ mesh, x: item.x, z: item.z, y: item.y ?? 10, hideWithin: item.hideWithin ?? 0 });
    });
    if (offices && origin) {
      const bridge = { x: (origin.lon - 139.75312) * east, z: (35.69587 - origin.lat) * METRES_PER_DEGREE_NORTH };
      this.offices = offices.build(bridge, late);
      this.group.add(this.offices.mesh);
    }
  }

  /** Re-place every tower around the camera; daylight 0 night .. 1 sunrise. */
  update(camera: THREE.Vector3, daylight: number): void {
    // Round twenty: in the twilight the far towers stay near the night's violet, darker than the glowing sky behind them,
    // and take the dawn's mauve only as the day comes (from daylight .45, was .2; skylineTwilight 0 restores it). From
    // .2 a pale office tower near Tokyo's twilight chapter stood lighter than the afterglow, its lit floor bands at twice
    // white over it, and read as a glowing white cube with a halo.
    this.silhouette.color.lerpColors(this.night, this.dawn, THREE.MathUtils.smoothstep(daylight, .2 + .25 * skylineTwilight.value, 1));
    // Round twenty: from the twilight on, the lights take skylineWindowGain (the night keeps them whole): over the twilight's
    // paler walls the lit floor bands at twice white merged into one glowing grid.
    this.lights.color.setScalar(THREE.MathUtils.lerp(1, .12, THREE.MathUtils.smoothstep(daylight, .45, 1))
      * THREE.MathUtils.lerp(1, skylineWindowGain.value, THREE.MathUtils.smoothstep(daylight, .1, .3)));
    if (isRealPicture()) realSkyline(this.silhouette.color, this.lights.color, daylight);
    realSkylineAir(this.silhouette, isRealPicture());
    if (this.lateLamps.length) {
      const late = realCity.lateRooms > 0;
      for (const part of this.lateLamps) part.visible = late;
      for (const part of this.todayLamps) part.visible = !late;
    }
    this.offices?.update(daylight, this.lights.color.r);
    this.land?.update(daylight);
    // Only the lowest strip of the roof silhouette is needed beneath
    // the modelled blocks across the park, where it seals the horizon.
    this.roofs?.position.set(camera.x, camera.y + ((this.offices ? -14 : 10) - camera.y) * ROOF_SCALE, camera.z);
    for (const tower of this.towers) {
      const dx = tower.x - camera.x, dz = tower.z - camera.z, distance = Math.hypot(dx, dz);
      const scale = distance > PLACE ? PLACE / distance : 1;
      // Graded at its own ground (Tokyo's city near 10 m above the datum).
      tower.mesh.position.set(camera.x + dx * scale, camera.y + (tower.y - camera.y) * scale, camera.z + dz * scale);
      tower.mesh.scale.setScalar(scale);
      tower.mesh.visible = distance >= tower.hideWithin;
    }
  }

  dispose(): void {
    this.group.traverse(object => { if (object instanceof THREE.Mesh) object.geometry.dispose(); });
    this.offices?.mesh.material.dispose();
    this.silhouette.dispose(); this.lights.dispose(); this.land?.dispose();
  }
}
