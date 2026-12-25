import { Color } from 'three';
import { parkedCar } from './buildings';
import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { poseAt, seeded, type PeriodCityCourse, type PeriodCityLayout } from './layout';
import { COURT, NARAYA } from './naraya-plan';
import { roadPlantingClear } from './planting';
import { shopPools } from './shop-light';
import { siteBoard } from './signs';
import { paperLamp } from './town-eaves';
import { face, rock } from './valley-bank';

/** Naraya's low timber main house and the wings either side of the carriage
 * court. Local X points uphill along Route 1, Z down towards the Hayakawa.
 * The early Western hotel is absent in the aerials bracketing 1986. */
type Random = () => number;
const wood = '#583927', walnut = '#87583a', plaster = '#efe5cc', slate = '#515558';
const signs = [-1, 1] as const;

function roof(b: CityMeshBuilder, x0: number, x1: number, z0: number, z1: number, y: number) {
  const wide = x1 - x0 > z1 - z0;
  const e = Math.min(x1 - x0, z1 - z0) / 2, h = y + .41 * e;
  const a: Vec3 = [x0, y, z0], c: Vec3 = [x1, y, z0], d: Vec3 = [x1, y, z1], f: Vec3 = [x0, y, z1];
  const m: Vec3 = [x0 + e, h, z0 + e], n: Vec3 = [x1 - e, h, z1 - e];
  b.tint(wood).box('wall', x0, x1, y - .22, y, z0, z1, 't');
  b.tint(slate);
  face(b, 'roof', wide ? [a, c, n, m] : [a, c, m]);
  face(b, 'roof', wide ? [c, d, n] : [c, d, n, m]);
  face(b, 'roof', wide ? [d, f, m, n] : [d, f, n]);
  face(b, 'roof', wide ? [f, a, m] : [f, a, m, n]);
  b.tint('#373f45').box('roof', m[0] - .24, n[0] + .24, h - .07, h + .21, m[2] - .24, n[2] + .24);
  b.tint('#929799').box('metal', m[0] - .3, n[0] + .3, h + .21, h + .29, m[2] - .27, n[2] + .27);
}

/** Return balconies wrap around the corners. The court-side gallery
 * has closely spaced pale balusters, as in the town museum photograph. */
function wing(b: CityMeshBuilder, rng: Random, a: number, d: number, front: number, back: number, top: number,
  inner?: -1 | 1) {
  b.pattern = WALL_PATTERN.siding;
  b.tint(walnut).box('wall', a, d, -3, top, front, back, 't');
  b.pattern = WALL_PATTERN.plain;
  for (const turn of [false, true]) {
    if (turn && !inner) continue;
    const side = inner ?? 1;
    const start = turn ? front : a, end = turn ? back : d;
    const n = Math.round((end - start) / 1.81), pitch = (end - start) / n;
    const edge = side === 1 ? d : a;
    const spot = (u: number, v: number, h: number): Vec3 =>
      turn ? [edge + v * side, h, u] : [u, h, front - v];
    const stance: Vec3 = turn ? [side, 0, 0] : [0, 0, -1];
    for (const level of [0, 1]) {
      const y = .22 + level * 3.15;
      const stripe = (from: number, to: number, lo: number, hi: number, offset: number) =>
        face(b, 'wall', [spot(from, offset, y + lo), spot(to, offset, y + lo), spot(to, offset, y + hi),
          spot(from, offset, y + hi)], stance);
      b.tint(plaster);
      stripe(start, end, 2.44, level ? top - y : 3.04, .049);
      for (let i = 0; i < n; i++) {
        const u = start + i * pitch;
        const light = rng();
        b.window = [light, light < (level ? .32 : .2) ? WINDOW_KIND.dark : WINDOW_KIND.home];
        b.tint('#ffdfaa');
        if (turn) b.side('glass', edge + .05 * side, u + .07, u + pitch - .08, y + .17, y + 2.43, side);
        else b.front('glass', u + .07, u + pitch - .08, y + .17, y + 2.43, front - .05);
        b.tint(wood);
        stripe(u, u + .105, 0, 3.04, .12);
        stripe(u + pitch / 2, u + pitch / 2 + .045, .17, 2.45, .08);
        stripe(u, u + pitch, 2.03, 2.1, .11);
        if (level) {
          b.tint(turn ? plaster : walnut);
          for (let j = 0; j < 6; j++) stripe(u + pitch * j / 6, u + pitch * j / 6 + .06, .15, .94, .76);
        }
      }
      if (!level) continue;
      b.tint(wood);
      stripe(start, end, 0, .16, .83);
      b.tint(turn ? plaster : walnut);
      stripe(start, end, .88, 1.01, .81);
      face(b.tint('#8f714b'), 'wall', [spot(start, 0, y + .15), spot(end, 0, y + .15),
        spot(end, .84, y + .15), spot(start, .84, y + .15)]);
      face(b.tint(slate), 'roof', [spot(start, 0, y + .09), spot(end, 0, y + .09),
        spot(end, 1.27, y - .34), spot(start, 1.27, y - .34)]);
    }
  }
  roof(b, a - 1.23, d + 1.23, front - 1.38, back + 1.22, top);
}

/** Broad fan-shaped porch with a small hanging tablet under its ridge. */
function porch(b: CityMeshBuilder) {
  const front = 27, door = 2, ridge = (t: number) => 3.35 + 1.14 * (1 - t * t);
  b.tint('#b6ad9e').box('stone', -1.8, 5.8, -.4, .145, front + .2, 32.6);
  b.tint('#786f62').box('stone', -1.6, 5.6, .145, .296, front + .65, 32.6);
  for (let j = -8; j < 8; j++) {
    const x = door + j * .43, u = x + .43, y = ridge(j / 8), h = ridge((j + 1) / 8);
    face(b.tint(slate), 'roof', [[x, y, front], [u, h, front], [u, h + .12, 33], [x, y + .12, 33]]);
    face(b.tint(plaster), 'floodlit', [[x, y, front], [u, h, front], [u, h - .31, front],
      [x, y - .31, front]], [0, 0, -1]);
    face(b.tint(wood), 'wall', [[x, y - .29, front + .03], [u, h - .29, front + .03],
      [u, 2.78, front + .03], [x, 2.78, front + .03]], [0, 0, -1]);
  }
  b.tint('#d2ac74').box('floodlit', -1, 5, 2.67, 2.87, front + .07, 32.45, '');
  for (const side of signs) {
    const u = door + 2.63 * side;
    b.tint(plaster).box('floodlit', u - .15, u + .15, .27, 2.73, front + .59, front + .91);
    b.tint('#4a423b').box('metal', u - .2, u + .2, .24, .53, front + .55, front + .95);
    paperLamp(b, door + 2.05 * side, 2.67, front + .61, false, 1.18);
    b.wallLamp(u, 2, front, .65, NARAYA);
  }
  b.tint(wood).box('wall', .71, 3.29, 2.82, 3.61, front - .06, front + .13, '');
  b.print = siteBoard('naraya');
  b.tint('#ffdb92').front('sign', .76, 3.24, 2.87, 3.56, front - .07);
  b.colour.setRGB(.78, .51, .24);
  b.soffit(-.45, 4.45, front + .78, 32, 2.63);
  // Sliding glazed entrance with a split indigo curtain and the same
  // gourd as the piers. The upper gallery continues over the doorway.
  for (let j = -2; j < 2; j++) {
    const x = door + j * .93;
    b.window = [.93, WINDOW_KIND.hall];
    b.tint('#ffe5ba').front('glass', x, x + .93, .31, 2.62, 32.26);
    b.tint(walnut).box('floodlit', x - .04, x + .04, .3, 2.61, 32.17, 32.29);
    b.tint('#282d46').front('floodlit', x + .025, x + .89, 1.68, 2.59, 30.6);
    gourd(b, x + .45, 2.1, 30.59);
  }
  b.tint(wood).box('wall', .08, 3.93, 2.51, 2.63, 30.56, 30.66);
  b.box('wall', 3.82, 3.9, .31, 2.62, 32.17, 32.29);
}

function stoneLamp(b: CityMeshBuilder, x: number, y: number, z: number) {
  b.tint('#877e6a').box('floodlit', x - .29, x + .29, y - .47, y + .21, z - .29, z + .29);
  b.cylinder('floodlit', x, y + .2, z, .13, .58, 8);
  b.box('floodlit', x - .27, x + .27, y + .75, y + .87, z - .27, z + .27);
  b.colour.setRGB(1.32, .81, .36);
  b.box('lamp', x - .15, x + .15, y + .87, y + 1.2, z - .15, z + .15, 'bt');
  b.beacon(x, y + 1, z, .93, .51, .24, .35);
  b.tint('#716650');
  for (const j of signs) for (const k of signs)
    b.box('floodlit', x + j * .16 - .03, x + j * .16 + .03, y + .87, y + 1.2, z + k * .16 - .03, z + k * .16 + .03);
  b.cylinder('floodlit', x, y + 1.19, z, .42, .12, 6);
  b.cylinder('floodlit', x, y + 1.31, z, .26, .15, 6);
  b.cylinder('floodlit', x, y + 1.46, z, .084, .14, 6);
  b.wallLamp(x, y + 1, z, .43, NARAYA + x);
}

function litCourt(b: CityMeshBuilder, rand: Random) {
  for (const side of signs) {
    const x = 2 + side * 4.24;
    stoneLamp(b, x, .01, 27.36);
    b.tint('#817865').box('floodlit', x - .57, x + .57, -.1, .28, 28.24, 31.68);
    for (let i = 0; i < 5; i++)
      b.plant(FLORA_KIND.bush, x, .21, 28.54 + i * .65, rand() * 6.28, .97, .19, .46, .14, i + 6250);
  }
  stoneLamp(b, -28.5, -.45, 29);
  if (!shopPools.value) return;
  b.print = [0, 0, 1, 1];
  // The upper surface of each step and each stone lamp get their own
  // spill. The shaded corners between windows stay dark.
  b.colour.setRGB(1.24, 0, 7);
  b.flat('pool', -3.14, 7.14, 27.29, 20.29, .023);
  b.colour.setRGB(.96, 0, 4.23);
  b.flat('pool', -2.08, 6.08, 32.03, 27.8, .312);
  for (const side of signs) {
    const x = 2 + side * 4.24;
    b.colour.setRGB(.73, 0, 4.88);
    b.flat('pool', x - 2.41, x + 2.41, 27.36, 22.48, .024);
    b.flat('pool', x - 2.41, x + 2.41, 27.36, 32.24, .024);
  }
  for (const x of [-14, 11]) {
    const u = x - Math.sign(x) * 7;
    b.colour.setRGB(.89, .16, 7);
    face(b, 'pool', [[x, .021, 21], [x, .021, 33], [u, .021, 33], [u, .021, 21]]);
  }
  b.colour.setRGB(.97, .11, 6);
  b.flat('pool', -14, 11, 32.39, 26.39, .016);
  b.flat('pool', -25.4, -14, 21.93, 15.93, -.09);
  b.flat('pool', 10.2, 18.7, 23.91, 17.91, -.27);
  b.colour.setRGB(.48, .4, 4);
  b.flat('pool', -31, -26, 29, 25, -.426);
  b.flat('pool', -31, -26, 29, 33, -.426);
}


type Section = (p: number, beyond: number, h: number) => Vec3;
function sections(course: PeriodCityCourse, at: ReturnType<typeof poseAt>): Section {
  const c = Math.cos(at.heading), s = Math.sin(at.heading);
  return (p, beyond, h) => {
    const a = poseAt(course, p), dx = a.x - at.x, dz = a.z - at.z;
    const u = a.heading - at.heading, d = a.width + beyond;
    return [dx * s + dz * c + Math.sin(u) * d, a.y - at.y + h, dz * s - dx * c + Math.cos(u) * d];
  };
}

/** Long, low stone boundary. It steps down to the white gate piers.
 * The outer verge follows the grade and curvature of the actual asphalt. */
function boundary(b: CityMeshBuilder, section: Section, rand: Random) {
  for (let p = 6170; p < 6308; p++) {
    if (p >= NARAYA - 5 && p < NARAYA + 5) continue;
    const away = Math.min(1, Math.max(0, (Math.abs(p - NARAYA) - 4) / 10));
    const h = .48 + away * .26;
    const near = (beyond: number, height: number) => section(p, beyond, height);
    const far = (beyond: number, height: number) => section(p + 1, beyond, height);
    const edge = (y: number, depth = 2.17) => [near(depth, y), far(depth, y)] as const;
    const normal: Vec3 = [0, 0, -1];
    const line = (y: number, y1: number, depth: number) => [near(depth, y), far(depth, y),
      far(depth, y1), near(depth, y1)];
    face(b.tint('#696251'), 'ground', [near(1.61, .155), far(1.61, .155), far(2.21, .18), near(2.21, .18)]);
    face(b.tint('#6a645a'), 'granite', line(-.83, h, 2.17), normal);
    face(b.tint('#82776a'), 'granite', line(h - .12, h + .03, 2.11), normal);
    face(b, 'granite', [...edge(h + .03, 2.11), far(2.94, h + .03), near(2.94, h + .03)]);
    face(b.tint('#504a41'), 'stone', line(-3.6, h, 2.94), [0, 0, 1]);
    if (away > .29) {
      face(b.tint('#634532'), 'wall', line(h + .21, h + .29, 2.43), normal);
      face(b, 'wall', line(h + .48, h + .56, 2.43), normal);
      if (p % 2 === 0) {
        const [x, y, z] = near(2.43, h);
        b.box('wall', x - .067, x + .067, y, y + .65, z - .067, z + .067);
      }
      if (p % 3 !== 1) {
        const [x, y, z] = near(2.65, h - .27);
        b.plant(FLORA_KIND.bush, x, y, z, rand() * 6.28, .8 + rand() * .85, .13, .34, .093, p);
      }
    }
  }
}

/** A small brass gourd on each side of the name tablet. The gourd was
 * a recurring Naraya motif, also used in the village. */
function gourd(b: CityMeshBuilder, x: number, y: number, z: number) {
  b.tint('#f2c06c').front('floodlit', x - .018, x + .018, y, y + .32, z);
  for (const [h, r] of [[-.087, .161], [.12, .113]] as const) {
    for (let i = 0; i < 12; i++) {
      const at = (j: number): Vec3 => [x + r * Math.sin(j * Math.PI / 6), y + h + r * Math.cos(j * Math.PI / 6), z];
      face(b, 'floodlit', [[x, y + h, z], at(i), at(i + 1)], [0, 0, -1]);
    }
  }
}

function entrance(b: CityMeshBuilder, section: Section) {
  // Each narrow strip starts on the dropped kerb. The drive splays into
  // a carriage court at the level of the older, recessed main house.
  for (let k = -5; k < 5; k++) {
    const a = section(NARAYA + k, 1.6, .035), d = section(NARAYA + k + 1, 1.6, .035);
    const c: Vec3 = [k * 1.74, COURT, 20], f: Vec3 = [(k + 1) * 1.74, COURT, 20];
    b.tint(Math.abs(k + .5) < 3.8 ? '#867f74' : '#989186');
    face(b, 'ground', [a, d, f]);
    face(b, 'ground', [a, f, c]);
    face(b.tint('#827d71'), 'ground', [section(NARAYA + k, .11, .018), section(NARAYA + k + 1, .11, .018), d, a]);
    if (k === -5 || k === 4) {
      const u = k < 0 ? a : d, v = k < 0 ? c : f;
      face(b.tint('#7a7160'), 'stone', [u, v, [v[0], COURT - 3, v[2]], [u[0], COURT - 3, u[2]]], [k, 0, 0]);
    }
  }
  for (const side of signs) {
    const [x, y, z] = section(NARAYA + side * 5.5, 2.7, .04);
    b.tint('#8d8272').box('granite', x - .53, x + .53, y - 2, y + .45, z - .56, z + .56);
    b.tint('#e4dfce').box('floodlit', x - .4, x + .4, y + .45, y + 2.21, z - .4, z + .4);
    b.tint('#ad9f89').box('stone', x - .52, x + .52, y + 2.21, y + 2.34, z - .52, z + .52);
    b.tint('#5b5544').box('metal', x - .31, x + .31, y + 2.34, y + 2.44, z - .31, z + .31);
    b.tint('#ffe3ac').box('lamp', x - .22, x + .22, y + 2.44, y + 2.87, z - .22, z + .22);
    b.tint('#5b5544').box('metal', x - .31, x + .31, y + 2.87, y + 2.98, z - .31, z + .31);
    b.wallLamp(x, y + 2.45, z - .19, .57, NARAYA + side * 5.5);
    gourd(b, x, y + 1.53, z - .41);
    if (side < 0) continue;
    const u = x + 3.13, v = z + 2.1;
    for (const end of signs)
      b.tint(wood).box('wall', u + end * 1.32 - .095, u + end * 1.32 + .095, y - 2, y + 2.87, v - .1, v + .1);
    b.tint('#483321').box('wall', u - 1.78, u + 1.78, y + 1.31, y + 2.63, v - .15, v + .15, '');
    b.print = siteBoard('naraya');
    b.tint('#ffdfaa').front('sign', u - 1.68, u + 1.68, y + 1.38, y + 2.5, v - .16);
    roof(b, u - 1.95, u + 1.95, v - .72, v + .72, y + 2.82);
    b.wallLamp(u, y + 2.64, v - .34, .52, NARAYA + 8);
  }
}

function litDrive(b: CityMeshBuilder, section: Section) {
  const edge = (k: number, t: number, lift: number): Vec3 => {
    const [x, y, z] = section(NARAYA + k, 1.6, .035);
    return [x + (k * 1.74 - x) * t, y + (COURT - y) * t + lift, z + (20 - z) * t];
  };
  b.print = [0, 0, 1, 1];
  for (const side of signs) {
    for (const t of [.36, .85]) {
      const [x, y, z] = edge(side * 4.49, t, .02);
      stoneLamp(b, x, y, z);
    }
    const inner = side * 3.78, outer = side * 4.12;
    for (let i = 0; i < 16; i++) {
      const a = i / 16, d = (i + .97) / 16;
      face(b.tint('#a09382'), 'stone', [edge(inner, a, .09), edge(outer, a, .09),
        edge(outer, d, .09), edge(inner, d, .09)]);
      face(b.tint('#978474'), 'floodlit', [edge(inner, a, -.04), edge(inner, a, .09),
        edge(inner, d, .09), edge(inner, d, -.04)], [-side, 0, 0]);
    }
    if (!shopPools.value) continue;
    for (const t of [.06, .36, .85]) for (const d of signs) {
      const end = Math.min(1, Math.max(0, t + d * .34));
      b.colour.setRGB(t === .06 ? .77 : .68, .09, 14 * Math.abs(end - t));
      const strip = (u: number) => [edge(side * .77, u, .046), edge(side * 5, u, .046)] as const;
      const [a, c] = strip(t), [f, e] = strip(end);
      face(b, 'pool', [a, c, e, f]);
    }
  }
  if (shopPools.value) {
    // The two pools from the piers meet in the middle of the gate. Spill
    // on the dropped pavement gives a readable transition from Route 1.
    b.colour.setRGB(.38, .36, 8);
    face(b, 'pool', [edge(-4, 0, .026), edge(4, 0, .026), edge(4, 1, .026), edge(-4, 1, .026)]);
    b.colour.setRGB(.37, .2, 1.58);
    face(b, 'pool', [edge(-4, 0, .026), edge(4, 0, .026),
      section(NARAYA + 4, .15, .044), section(NARAYA - 4, .15, .044)]);
  }
}


/** The side garden has its own lower pond. Keep the cedar crowns at
 * the edges of the grounds and leave the view to the porch open. */
function gardens(b: CityMeshBuilder, layout: PeriodCityLayout, rand: Random) {
  const at = poseAt(layout.course, NARAYA), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const ground = (x: number, z: number) => {
    const wx = at.x + s * x - c * z, wz = at.z + c * x + s * z;
    if (!roadPlantingClear(layout.course, wx, wz, 5)) return null;
    const y = layout.groundHeightAt(wx, wz);
    return y === null ? null : y - at.y - COURT;
  };
  b.tint('#80836a').box('ground', -47, -26, -3, -.45, 21, 43);
  b.tint('#337379').flat('water', -43, -31, 26, 38, -.31);
  for (let i = 0; i < 40; i++) {
    const t = i * Math.PI / 20, x = -37 + 5.82 * Math.sin(t), z = 32 + 5.82 * Math.cos(t);
    rock(b, [x, -.35, z], .61 + .77 * rand(), .42 + rand(), true, rand);
    if (i % 3) b.plant(FLORA_KIND.bush, x, -.71, z, t, 1.45, .28, .46, .16, i + 804);
  }
  for (let i = 0; i < 200; i++) {
    const x = -63 + rand() * 105, z = 11 + rand() * 55;
    if (x < 24 && x > -52 && z < 49) continue;
    const base = ground(x, z);
    if (base === null) continue;
    const kind = rand() < .61 ? FLORA_KIND.cedar : rand() < .6 ? FLORA_KIND.beech : FLORA_KIND.maple;
    b.plant(kind, x, base - .56, z, rand() * 6.28, .71 + rand() * .77, .15, .34, .14, 671 + i);
  }
  for (const [x, z] of [[-31, 23.5], [-41, 24], [-26.9, 32], [14, 20], [-12.3, 18.5]] as const) {
    const y = x < -26 ? -.45 : x > 0 ? -.31 : -.11;
    b.plant(x === 14 ? FLORA_KIND.pine : FLORA_KIND.maple, x, y - .4, z, rand() * 6.28, 1.07, .25, .49, .12, x + 180);
    for (let i = 0; i < 9; i++) {
      const r = .87 + rand() * 1.52, dx = x + r * Math.cos(i * 2.4), dz = z + r * Math.sin(i * 2.4);
      if (i % 2) b.plant(FLORA_KIND.bush, dx, y - .38, dz, i, .86 + .61 * rand(), .22, .53, .09, i + 231);
      else rock(b, [dx, y - .24, dz], .4 + .39 * rand(), .83, true, rand);
    }
  }
}

export function naraya(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  if (!layout.street.hakone1986 || from > NARAYA || to <= NARAYA) return;
  const at = poseAt(layout.course, NARAYA), rand = seeded(18846240);
  const { shoji, print, pattern, window } = b;
  b.frame(at.x, at.y, at.z, at.heading - Math.PI / 2);
  const section = sections(layout.course, at);
  boundary(b, section, rand);
  entrance(b, section);
  litDrive(b, section);
  b.frame(at.x, at.y + COURT, at.z, at.heading - Math.PI / 2);
  b.tint('#8e8371').box('ground', -26, 19, -3, 0, 20, 45);
  b.tint('#766d60').box('ground', -26, -10, -3, -.11, 15.5, 20);
  b.tint('#797f57').box('ground', 10, 17, -3, -.31, 17, 20);
  b.shoji = true;
  wing(b, rand, -14, 11, 32.5, 44.5, 6.72);
  wing(b, rand, -25.8, -14, 22, 43.5, 6.55, 1);
  wing(b, rand, 11, 18.8, 24, 44, 6.61, -1);
  wing(b, rand, -47, -27, 43, 53, 6.32);
  b.shoji = false;
  porch(b);
  litCourt(b, rand);
  parkedCar(b, -8.51, 21.18, new Color('#78756c'));
  parkedCar(b, -5.62, 21.42, new Color('#523540'));
  gardens(b, layout, rand);
  b.shoji = shoji;
  b.print = print;
  b.pattern = pattern;
  b.window = window;
  b.frame(0, 0, 0, 0);
}
