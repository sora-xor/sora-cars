import { buildWhole } from './build-slices';
import { NIKKO_BASHI, NIKKO_WATER, SACRED, daiyaBanks, daiyaRise } from './daiya-plan';
import { daiyaSteps } from './daiya-steps';
import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { poseAt, seeded, type PeriodCityLayout } from './layout';
import { nikkoBashiSlices } from './nikko-bashi';
import { roadPlantingClear } from './planting';
import { shinkyoBridge } from './shinkyo';
import { siteBoard } from './signs';
import { face, rock } from './valley-bank';

const RIM = [.13, -.33] as const;

function ripple(b: CityMeshBuilder, rand: () => number, x: number, z: number, rockSide: number) {
  const drift = .22 + rand() * .27, length = rockSide ? .85 + rand() * 1.94 : .44 + rand() * 2.7;
  const width = rockSide ? .067 + rand() * .175 : .016 + rand() * .062;
  const h = NIKKO_WATER + .022 + rand() * .06;
  let a: Vec3 = [x, h, z], c = a;
  for (let j = 1; j <= 5; j++) {
    const t = j / 5, u = x - t * length, rise = rockSide ? .13 * (1 - t) * rand() : 0;
    const v = z - t * length * drift + rockSide * Math.sin(t * 2.8) * .55 + rand() * width;
    const r = width * (.35 + rand()) * Math.sin(t * Math.PI);
    const d: Vec3 = [u, h + rise, v - r], e: Vec3 = [u, h + rise, v + r];
    b.colour.set(rockSide ? '#cbebee' : '#548689').multiplyScalar(.59 + rand() * (rockSide ? 1.24 : .72));
    face(b, 'metal', j === 1 ? [c, d, e] : j === 5 ? [a, c, d] : [a, c, d, e]);
    a = e; c = d;
  }
}

// Tie each patch of foam to its rock. Shorter, cooler seams in quiet
// water make the two main races read around the shrine bridge piers.
function* river(b: CityMeshBuilder, from: number, to: number) {
  const pick = seeded(1907), glint = seeded(1962);
  // Give the streamer a boundary every 16 m, including rock-only reaches.
  for (let x = from; x < to; x += 2) {
    if ((x - from) % 16 === 0) yield;
    const a = daiyaBanks(x), c = daiyaBanks(x + 2);
    // Blue identifies the fast channel in the shared water material.
    // The two cross-sections always run south to north, then north to south.
    b.colour.setRGB(.52, .78, .625);
    face(b, 'water', [[x, NIKKO_WATER, a.south], [x, NIKKO_WATER, a.north],
      [x + 2, NIKKO_WATER, c.north], [x + 2, NIKKO_WATER, c.south]]);
    for (const i of [0, 1] as const) {
      const k = i ? 'north' : 'south', inward = i ? -1 : 1, y = RIM[i];
      const lip = (s: number, d: number, h: number): Vec3 => {
        const u = x + s * 2, high = h > -1 ? daiyaRise(u) : 0;
        return [u, h + high, (s === 0 ? a : c)[k] + inward * d];
      };
      const wall = (key: 'stone' | 'granite', d: number, h: number, e: number, j: number) =>
        face(b, key, [lip(0, d, h), lip(1, d, h), lip(1, e, j), lip(0, e, j)], [0, .05, inward]);
      // A battered stone revetment with a darker band at the waterline.
      b.tint('#545853');
      wall('granite', 2.05, NIKKO_WATER - .52, 1.49, NIKKO_WATER + 1.1);
      b.tint('#827d70').colour.multiplyScalar(.92 + .12 * pick());
      wall('stone', 1.49, NIKKO_WATER + 1.1, 0, y - .2);
      b.tint('#918d80');
      wall('granite', .14, y - .21, .14, y);
      face(b, 'granite', [lip(0, .14, y), lip(1, .14, y), lip(1, -2.5, y), lip(0, -2.5, y)]);
      if (Math.abs(x) < 10) continue;
      const r = .32 + pick() ** 2 * 1.38;
      rock(b, lip(pick(), 2.4 + pick() * 1.3, NIKKO_WATER - .15), r, r * (.6 + pick()), pick() < .27, pick, .66, b.riverStone);
      if (pick() < .37) {
        const tall = x < -20 || x > 75 && x < 224;
        const [u, y, v] = lip(pick(), .82, NIKKO_WATER + .7);
        const high = 1.5 + pick() * (tall ? 4.6 : 2.54);
        rock(b, [u, y, v], 1.62 + pick(), high, pick() < .42, pick, .6, b.daiyaBoulder);
      }
    }
    const z = a.south + (.22 + pick() * .56) * (a.north - a.south);
    if (x < -90 || x > 156 && x < 224) continue;
    for (let j = 0; j < 4; j++) ripple(b, glint, x + glint() * 3, z + glint() * 5 - 2.5, 0);
    if (pick() > .4 || Math.abs(x) < 10 || Math.abs(x - SACRED.x) < 4) continue;
    const r = .38 + pick() * 1.15;
    rock(b, [x, NIKKO_WATER - .13, z], r, 1.1 * r, false, pick, 1, b.riverStone);
    for (const side of [-1, 1]) for (let j = 0; j < 6; j++) {
      ripple(b, glint, x + r * (.5 + glint() * .6), z + side * r * (.4 + glint() * .54), side * r);
    }
  }
  if (from > 0) return;
  const crag = seeded(1821);
  for (let x = 151; x < 216; x += 3 + crag() * 4) {
    const { south } = daiyaBanks(x);
    rock(b, [x, NIKKO_WATER, south + 2], 3.4 + crag() * 1.6, 6 + crag() * 4, true, crag, .57, b.daiyaBoulder);
    rock(b, [x, NIKKO_WATER, south + 6], 1.5 + crag() * 2, 2 + crag() * 3, false, crag, .62, b.daiyaBoulder);
  }
  // The current divides around the upstream pair of stone piers.
  for (const end of [-1, 1]) for (const side of [-1, 1]) {
    const u = 2.55, v = end * 8.15;
    const x = SACRED.x + u * Math.cos(SACRED.turn) + v * Math.sin(SACRED.turn);
    const z = SACRED.z - u * Math.sin(SACRED.turn) + v * Math.cos(SACRED.turn);
    for (let i = 0; i < 5; i++) ripple(b, glint, x + .48 + glint() * .5, z + side * (.37 + glint() * .4), side);
  }
}

/** Footpath to the southern landing. The rail follows the outside of
 * the stonework and stops short of both pieces of bridge furniture. */
function path(b: CityMeshBuilder) {
  const edge = (x: number, d: number, h: number): Vec3 => [x, h, daiyaBanks(x).south - d];
  for (let x = 8; x < 50; x += 2) {
    face(b.tint('#aa9b86'), 'ground', [edge(x, .23, .164), edge(x, 3.55, .164),
      edge(x + 2, 3.55, .164), edge(x + 2, .23, .164)]);
    if (x >= 48) continue;
    const z = edge(x, .32, 0)[2];
    b.tint('#928876').box('granite', x - .12, x + .12, .13, 1.08, z - .12, z + .12);
    b.tint('#bab19a').box('granite', x - .16, x + .16, 1.05, 1.13, z - .16, z + .16);
    for (const y of [.38, .9]) {
      b.tint('#8d8073');
      const bar = (u: number, v: number, w: number) => edge(u, .32 + v * .07, y + w * .116);
      face(b, 'granite', [bar(x, -1, 1), bar(x + 2, -1, 1), bar(x + 2, 1, 1), bar(x, 1, 1)]);
      for (const s of [-1, 1]) face(b, 'granite',
        [bar(x, s, 0), bar(x + 2, s, 0), bar(x + 2, s, 1), bar(x, s, 1)], [0, 0, -s]);
    }
  }
  // Only the two stone seats of the former tramway survive downstream.
  for (const s of [-1, 1]) {
    const lip = daiyaBanks(-16)[s === 1 ? 'north' : 'south'];
    b.tint('#67645e').box('stone', -19, -13, -7.4, -1.34, lip - 1.4, lip + 1.4);
    b.tint('#999283').box('granite', -19.1, -12.9, -1.41, -1.13, lip - 1.57, lip + 1.57);
    for (const x of [-18, -14]) b.tint('#533e30').box('metal', x - .38, x + .38, -1.13, -.96, lip - .41, lip + .41);
  }
}

// Visitors approach from the south and return the same way. The low
// timber barrier is an estimate, set back on the north stone landing.
function landingGate(b: CityMeshBuilder) {
  for (const x of [-3.54, -1.76, 1.76, 3.54]) {
    b.tint('#47342a').box('wall', x - .105, x + .105, 0, 1.24, 15.41, 15.62);
    b.tint('#413c34').box('metal', x - .126, x + .126, 1.19, 1.3, 15.39, 15.64);
    b.tint('#ac8653').box('metal', x - .113, x + .113, 1.16, 1.2, 15.4, 15.63);
  }
  for (const s of [-1, 1]) {
    const from = s < 0 ? -3.54 : .022, to = s > 0 ? 3.54 : -.022;
    for (const y of [.23, .89]) {
      b.tint('#643b2c').box('wall', from, to, y, y + .12, 15.45, 15.57);
      const x = s * 1.48;
      b.tint('#35312c').box('metal', x - .19, x + .19, y + .014, y + .106, 15.44, 15.58);
    }
    for (let i = 0; i < 16; i++) {
      const x = s * (.093 + i * .217);
      b.tint('#70432e').box('wall', x - .048, x + .048, .11, 1.09, 15.47, 15.55);
    }
    const x = s * 3.54;
    for (const y of [.23, .89]) b.tint('#643b2c').box('wall', x - .07, x + .07, y, y + .12, 13.77, 15.51);
  }
}

function* grove(b: CityMeshBuilder, layout: PeriodCityLayout) {
  const course = layout.course, pick = seeded(119120);
  const a = poseAt(course, NIKKO_BASHI), c = Math.cos(a.heading), s = Math.sin(a.heading);
  // Small colonies above the river wall and on the bank behind the
  // south walk. Leave its paving, both landings and the gate clear.
  if (b.fern) {
    const foliage = seeded(77120);
    for (const start of [31, 39, 45, 60, 64, 72, 79]) {
      for (let i = 0; i < 4; i++) {
        const x = start + i * .51 + .29 * foliage();
        const z = daiyaBanks(x).south - (start < 50 ? 4.42 : 3.5) - .8 * foliage();
        const wx = a.x + x * c + z * s, wz = a.z - x * s + z * c;
        const y = layout.groundHeightAt(wx, wz);
        if (y === null || !roadPlantingClear(course, wx, wz, 2.3)) continue;
        b.fern(x, y - a.y - .026, z, .69 + .53 * foliage(), foliage() * Math.PI * 2, .84 + .42 * foliage());
      }
    }
  }
  function plant(x: number, z: number, bush: boolean) {
    const wx = a.x + x * c + z * s, wz = a.z - x * s + z * c;
    const y = layout.groundHeightAt(wx, wz);
    if (y === null || !roadPlantingClear(course, wx, wz, bush ? 2.3 : 6.4)) return;
    const kind = bush ? FLORA_KIND.bush : pick() < .75 ? FLORA_KIND.cedar : FLORA_KIND.maple;
    const size = bush ? .7 + pick() * .95 : kind === FLORA_KIND.cedar ? 1.1 + pick() * 1.14 : .77 + pick() * .41;
    b.plant(kind, x, y - a.y - .1, z, pick() * 6.28, size, .27, .45 + pick() * .31, .18, pick() * 10000);
  }
  for (let x = -97; x < 170; x += 3) {
    if ((x + 97) % 30 === 0) yield;
    const { south, north } = daiyaBanks(x);
    if (x > 17 && x < 43 || x > 63 || x < -28) {
      plant(x, south - 4 - 2 * pick(), true);
      if (x % 2 && x > 28) plant(x, south - 7 - 3 * pick(), false);
    }
    if (x > 29 && x < 153) {
      // The wooded bluff behind the south landing screens the hotel
      // foundations. Let the cedars break into small stands on the slope.
      for (let i = 0; i < 3; i++) {
        const z = south - 10 - 5.2 * i - 2.2 * pick();
        if (z < -17) continue;
        const u = x - 1.5 + 3 * pick();
        if (pick() > .26) plant(u, z, true);
        if (i > 0 && pick() > .57) plant(u + .68, z - .9, false);
      }
    }
    if (x < -20 || x > 60) plant(x, north + 1.7 + pick(), true);
    // Cedars on the shrine side of the junction, behind the road.
    if (x < -12 || x > 14 && x < 137) {
      if (x < 93 || x > 120) plant(x + pick() * 2, north + 21 + 6 * pick(), false);
      if (x % 2 === 0) plant(x + pick() * 3, north + 31 + 9 * pick(), false);
      if (x < 94) plant(x, north + 17 + 2.3 * pick(), true);
    }
    // Frame the stairs with a dense, irregular stand up the hillside.
    if (x > -66 && x < 126) {
      for (const r of [44, 58, 73, 87]) {
        const u = x + pick() * 3, v = r + north + pick() * 14;
        if (Math.abs(u) > 11 || v > 84) plant(u, v, false);
      }
    }
    if (x > -15 && x < 16) {
      for (let z = 37; z < 78; z += 5) {
        const u = x + pick() * 1.8;
        if (Math.abs(u) > 10) plant(u, z + pick() * 4, false);
        if (Math.abs(u) > 8) plant(u, z + pick() * 2, true);
      }
    }
  }
  // Upstream of Shinkyō the north bank widens into a wooded strip
  // between Route 120 and the water. Leave the view across the bridge
  // open, then stagger the two stands so the far wall recedes into trees.
  yield;
  for (let x = 83; x < 218; x += 2.6 + pick() * 2) {
    const { south, north } = daiyaBanks(x);
    plant(x, north + 3 + 3 * pick(), true);
    if (pick() < .74) plant(x + pick(), north + 4 + 4 * pick(), false);
    if (x > 97) plant(x - 1, north + 8 + 3 * pick(), true);
    if (x > 125 && pick() < .6) plant(x + 1, north + 12 + 4 * pick(), false);
    if (x < 141) continue;
    plant(x, south - 3 - pick() * 2, true);
    plant(x, south - 6 - pick() * 4, false);
    if (pick() < .64) plant(x + 2, south - 13 - pick() * 6, false);
  }
}

export const upperDaiya = buildWhole(upperDaiyaSlices);
export function* upperDaiyaSlices(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  if (from > 2040 || to <= 2040) return;
  const a = poseAt(layout.course, NIKKO_BASHI);
  b.frame(a.x, a.y, a.z, a.heading);
  yield* river(b, 224, 362);
  yield;
  const pick = seeded(2140);
  for (let x = 221; x < 358; x += 2.8 + pick() * 2) {
    yield;
    const { south } = daiyaBanks(x);
    // Flood debris collects in low overlapping fans at the foot of the
    // revetment. The height of the road above the water is unrelated.
    const radius = 1.34 + pick() * 1.76;
    rock(b, [x, NIKKO_WATER - .34, south + 1.75], radius, radius * (.59 + pick() * .5),
      pick() > .41, pick, .44, b.riverStone);
    const fan = seeded(Math.round(x * 151));
    for (let i = 0; i < 5; i++) {
      const r = radius * (.14 + fan() * .35);
      rock(b, [x + radius * (fan() * 2 - 1), NIKKO_WATER - .17, south + 2.1 + radius * fan()],
        r, r * (.51 + fan() * .56), fan() > .76, fan, .52, b.riverStone);
    }
    const c = Math.cos(a.heading), s = Math.sin(a.heading);
    for (const d of [3, 6, 14, 21]) {
      const z = south - d - pick() * 4, u = x + pick() * 2;
      const wx = a.x + u * c + z * s, wz = a.z - u * s + z * c;
      const ground = layout.groundHeightAt(wx, wz);
      if (ground === null || !roadPlantingClear(layout.course, wx, wz, 5)) continue;
      const bush = d === 3, kind = bush ? FLORA_KIND.bush : pick() < .24 ? FLORA_KIND.maple : FLORA_KIND.cedar;
      b.plant(kind, u, ground - a.y - .09, z, pick() * 6, .97 + pick() * (bush ? .42 : 1.18),
        .24, .46, .15, pick() * 1000);
    }
  }
  b.frame(0, 0, 0, 0);
}

export const daiya = buildWhole(daiyaSlices);
export function* daiyaSlices(b: CityMeshBuilder, layout: PeriodCityLayout) {
  const a = poseAt(layout.course, NIKKO_BASHI);
  yield* nikkoBashiSlices(b, layout.course);
  b.frame(a.x, a.y, a.z, a.heading);
  yield* river(b, -168, 224);
  yield;
  path(b);
  yield;
  daiyaSteps(b);
  yield;
  yield* grove(b, layout);
  yield;
  const { x, z, turn } = SACRED, c = Math.cos(a.heading), s = Math.sin(a.heading);
  b.frame(a.x + c * x + s * z, a.y + .18, a.z - s * x + c * z, a.heading + turn);
  shinkyoBridge(b);
  yield;
  landingGate(b);
  b.tint('#939086').box('granite', -4.8, 4.8, -1.4, 0, -19, -13.53);
  b.tint('#9d9787').box('granite', -4.25, 4.25, -1.4, 0, 13.5, 16.1);
  b.tint('#777064').box('granite', 4.18, 4.85, -.6, 1.92, -16.5, -15.9);
  const saved = b.print;
  b.print = siteBoard('shinkyo');
  b.tint('#ffefd7').side('sign', 4.168, -16.48, -15.92, 1.24, 1.52, -1);
  b.print = saved;
  b.frame(0, 0, 0, 0);
}
