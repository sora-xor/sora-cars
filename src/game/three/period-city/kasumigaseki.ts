import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { placed, sloped } from './placed';

/**
 * Kasumigaseki's Foreign and Finance Ministries and the Parliamentary Museum (憲政記念館) beside the Diet's front garden,
 * as in 1986. Plans follow the GSI aerial survey of 1984-86 (gazo3) and OpenStreetMap's outlines; storeys and dates are
 * sourced in world/research/routes/tokyo-1986.md. Heights, bays and colours are estimates.
 * Each lot begins at the back of the pavement (z = 0) and includes the ground before its building.
 */
type Random = () => number;

/** How far the road falls per metre: along Kokkai-dōri past the south wing, and along Sakurada-dōri. */
const KOKKAI_GRADE = .0255, SAKURADA_GRADE = .0155;

/** A clipped hedge inside a low stone kerb along the pavement, with openings. */
function hedge(b: CityMeshBuilder, random: Random, x0: number, x1: number, z: number, grade: number, open: readonly (readonly [number, number])[] = []): void {
  for (let x = x0; x < x1; x += 1.6) {
    if (open.some(([a, c]) => x + 1.6 > a && x < c)) continue;
    b.tint('#9a958a').box('stone', x, x + 1.6, x * grade - .5, x * grade + .34, z - .5, z - .28);
    b.plant(FLORA_KIND.bush, x + .8, x * grade - .05, z + .35, random() * 6.28, 1.05 + random() * .2, .1, .23, .06, Math.floor(random() * 1000));
  }
}
const pine = (b: CityMeshBuilder, random: Random, x: number, y: number, z: number, scale: number) =>
  b.plant(FLORA_KIND.pine, x, y, z, random() * 6.28, scale, .12, .27, .08, Math.floor(random() * 1000));
const tree = (b: CityMeshBuilder, random: Random, x: number, y: number, z: number, scale: number) =>
  b.plant(FLORA_KIND.beech, x, y, z, random() * 6.28, scale, .14, .26, .06, Math.floor(random() * 1000));

const PALE = '#c9c5b9', EAVE = '#b9b5a8', SHADE = '#8d8a80', DARK = '#34383b', GLASS = '#3d4950';
/** The ministry's storeys: eight, each under its own eave. */
const FLOORS = 8, STOREY = 3.75;

/**
 * One wing of the Foreign Ministry (Kosaka Hideo): posts and beams standing free of the glass, with a deep eave over
 * every storey. The roof carries a set-back plant floor.
 */
function wing(b: CityMeshBuilder, random: Random, x0: number, x1: number, z0: number, z1: number, base: number, plant: readonly (readonly [number, number, number, number, number])[]): number {
  const roof = base + FLOORS * STOREY, back = 1.3;
  b.tint(SHADE).box('wall', x0 + back, x1 - back, base - 3, roof, z0 + back, z1 - back, 'bt');
  for (let floor = 0; floor < FLOORS; floor++) {
    const y = base + floor * STOREY, low = y + (floor ? .95 : .3), high = y + STOREY - .7;
    for (const [along, at, from, to, facing] of [['x', z0 + back - .04, x0 + back, x1 - back, -1], ['x', z1 - back + .04, x0 + back, x1 - back, 1],
      ['z', x0 + back - .04, z0 + back, z1 - back, -1], ['z', x1 - back + .04, z0 + back, z1 - back, 1]] as const) {
      const count = Math.max(1, Math.round((to - from) / 5.6)), w = (to - from) / count;
      for (let i = 0; i < count; i++) {
        const a = from + i * w + .2, c = from + (i + 1) * w - .2;
        b.window = [random(), floor ? WINDOW_KIND.office : WINDOW_KIND.lobby]; b.tint(GLASS);
        if (along === 'x') b.front('glass', a, c, low, high, at, facing); else b.side('glass', at, a, c, low, high, facing);
        b.tint(DARK);
        for (const m of [(a + c) / 2]) if (along === 'x') b.front('metal', m - .05, m + .05, low, high, at + facing * .02, facing);
        else b.side('metal', at + facing * .02, m - .05, m + .05, low, high, facing);
      }
    }
    // The eave over the storey, then the beam that carries it.
    b.tint(EAVE).box('wall', x0 - .75, x1 + .75, y + STOREY - .2, y + STOREY, z0 - .75, z1 + .75, '');
    b.tint(PALE).box('wall', x0, x1, y + STOREY - .72, y + STOREY - .2, z0, z0 + .4, 't'); b.box('wall', x0, x1, y + STOREY - .72, y + STOREY - .2, z1 - .4, z1, 't');
    b.box('wall', x0, x0 + .4, y + STOREY - .72, y + STOREY - .2, z0, z1, 't'); b.box('wall', x1 - .4, x1, y + STOREY - .72, y + STOREY - .2, z0, z1, 't');
  }
  b.tint(PALE);
  for (const [from, to, along] of [[x0, x1, true], [z0, z1, false]] as const) {
    const count = Math.max(1, Math.round((to - from) / 5.6));
    for (let i = 0; i <= count; i++) {
      const u = Math.min(to - .35, Math.max(from + .35, from + i * (to - from) / count));
      for (const s of along ? [z0 + .35, z1 - .35] : [x0 + .35, x1 - .35])
        if (along) b.box('wall', u - .35, u + .35, base - 3, roof - .2, s - .35, s + .35, 'bt');
        else if (i && i < count) b.box('wall', s - .35, s + .35, base - 3, roof - .2, u - .35, u + .35, 'bt');
    }
  }
  b.tint(PALE).box('wall', x0 - .1, x1 + .1, roof, roof + .8, z0 - .1, z1 + .1, 'bt');
  b.tint('#a8a497').flat('roof', x0, x1, z0, z1, roof + .5);
  for (const [a, c, d, e, h] of plant) b.tint('#b4b0a4').box('wall', a, c, roof + .4, roof + h, d, e, 'b');
  return roof;
}

/** The south wing (1970) along Kokkai-dōri, behind two rows of trees. */
export function foreignMinistry(b: CityMeshBuilder, random: Random): void {
  b.tint('#7d7b76'); sloped(b, 'wall', -63, 63, 5.5, 56, .04, KOKKAI_GRADE);
  hedge(b, random, -61, 61, 1, KOKKAI_GRADE);
  for (let i = 0; i < 13; i++) for (const row of [0, 1])
    tree(b, random, -57 + i * 9 + row * 4.2, (-57 + i * 9) * KOKKAI_GRADE - .1, 4.2 + row * 6.4 + random(), .95 + random() * .3);
  // Its long side runs at a slight angle to the road, nearer it at the corner.
  placed(b, 18.8, 0, 39.7, -.103, () => {
    wing(b, random, -79, 32, -11.4, 9.8, .5, [[-74, -58, -6, 5, 4.2], [-22, 8, -5.5, 4.5, 3.4], [-48, -30, -4, 5, 2.6]]);
    // The narrower west end.
    b.tint(PALE).box('wall', 32, 43, -2, 15, -4.4, 7.6, 'b');
    b.window = [random(), WINDOW_KIND.office]; b.tint(GLASS).front('glass', 33, 42, 4.5, 13.5, -4.45);
  });
}

/** The central wing (1970) facing Sakurada-dōri across its forecourt, the long north wing (1960), and the court behind. */
export function foreignMinistryCourt(b: CityMeshBuilder, random: Random): void {
  b.tint('#626366'); sloped(b, 'wall', -47, 47, .2, 24, .05, SAKURADA_GRADE); sloped(b, 'wall', -47, 47, 24, 144, .04, SAKURADA_GRADE);
  hedge(b, random, -20, 46, 1, SAKURADA_GRADE, [[-9, 1], [33, 41]]);
  // The planted island before the door.
  b.tint('#a09a8c').cylinder('stone', 15, -.4, 11, 5.4, .75, 20); b.tint('#58683a').cylinder('ground', 15, .3, 11, 5, .1, 20);
  for (const [x, z, s] of [[13, 9.5, .7], [17, 12, .85], [14.5, 13, .6], [27, 5, .9], [36, 4.5, 1], [44, 7, .85], [-16, 4.5, .8]] as const) pine(b, random, x, x * SAKURADA_GRADE + .25, z, s);
  wing(b, random, -18, 47, 23.2, 44.6, .4, [[4, 30, 28, 40, 3.2]]);
  // The porch at the middle of the front.
  b.tint(PALE).box('wall', 4, 24, 4.1, 4.75, 15.6, 23.2, '');
  for (const x of [4.8, 14, 23.2]) b.box('wall', x - .3, x + .3, -.5, 4.1, 16, 16.6, 'bt');
  b.tint('#ffe2b6').soffit(5.4, 22.6, 17, 22.4, 4.08);
  wing(b, random, -45.4, -23.4, 3.2, 133.6, .2, [[-40, -29, 20, 52, 3.6], [-38, -30, 78, 96, 2.8]]);
  // The low conference block and the lawn in the court.
  b.tint('#b9b19d').box('wall', -17, 18, -2, 9.4, 107, 142, 'b'); b.tint('#cfc7b2').flat('roof', -17, 18, 107, 142, 9.42);
  for (const y of [1.2, 5.4]) { b.window = [random(), WINDOW_KIND.office]; b.tint(GLASS).front('glass', -15, 16, y, y + 2.4, 106.95); }
  b.tint('#55703c').flat('ground', -16, 10, 62, 90, .12);
}

const TILE = '#958d82', BAND = '#aca597', PLINTH = '#87827a';

/** A plain wall of the Finance Ministry: a pair of upright windows to each bay on every floor, over a stone base. */
function officeWall(b: CityMeshBuilder, random: Random, along: 'x' | 'z', at: number, facing: -1 | 1, from: number, to: number, base: number, floors: number, detail: boolean): void {
  const count = 2 * Math.max(1, Math.round((to - from) / 6.4)), w = (to - from) / count;
  if (detail) { b.tint(TILE); for (let i = 0; i <= count; i += 2) { const c = from + i * w; b.front('wall', c - .42, c + .42, base + 4.2, base + 1.1 + (floors - 1) * 4.05 - .5, at + facing * .1, facing); } }
  for (let floor = 0; floor < floors; floor++) {
    const y = base + 1.1 + floor * 4.05, shared = random();
    for (let i = 0; i < count; i++) {
      const c = from + (i + .5 + (i % 2 ? -.14 : .14)) * w, out = at + facing * .04;
      b.window = [shared * .7 + random() * .3, WINDOW_KIND.office]; b.tint(GLASS);
      if (along === 'x') b.front('glass', c - .85, c + .85, y, y + 2.3, out, facing); else b.side('glass', out, c - .85, c + .85, y, y + 2.3, facing);
      if (!detail) continue;
      // A sill and a lintel in paler stone, and the bar between the two sashes.
      b.tint(BAND);
      if (along === 'x') { b.box('wall', c - 1, c + 1, y - .2, y, Math.min(at, at + facing * .16), Math.max(at, at + facing * .16), ''); b.front('wall', c - 1, c + 1, y + 2.3, y + 2.5, out, facing); }
      b.tint(DARK); if (along === 'x') b.front('metal', c - .04, c + .04, y, y + 2.3, at + facing * .06, facing);
    }
  }
}

/**
 * The Finance Ministry (begun 1934, in use 1940, completed 1943; tiled only in 1963): a plain five-storey square round
 * two courts, its entrance of three arches on Sakurada-dōri. Its long north side faces the race road.
 */
export function financeMinistry(b: CityMeshBuilder, random: Random): void {
  const x0 = -62, x1 = 62, z0 = 20.6, z1 = 151.4, base = -.3, top = base + 21.6;
  b.tint('#7f7d77'); sloped(b, 'wall', x0, x1, 9, z0, .04, -KOKKAI_GRADE); b.flat('wall', x0, x1, z0, z1, -1.4);
  // Planting between the pavement and the north side.
  hedge(b, random, x0 + 1, x1 - 1, 1, -KOKKAI_GRADE);
  for (let i = 0; i < 13; i++) tree(b, random, x0 + 6 + i * 9.3, -(x0 + 6 + i * 9.3) * KOKKAI_GRADE - .1, 5.2 + random() * 2, .95 + random() * .35);
  const wings = [[x0, x1, z0, z0 + 17.6], [x0, x1, z1 - 16.4, z1], [x1 - 17.8, x1, z0 + 17.6, z1 - 16.4], [x0, x0 + 23, z0 + 17.6, z1 - 16.4], [-9, 9.4, z0 + 17.6, z1 - 16.4]] as const;
  for (const [a, c, d, e] of wings) {
    b.pattern = WALL_PATTERN.tile;
    b.tint(TILE).box('wall', a, c, base + 4.2, top, d, e, 'bt');
    b.pattern = WALL_PATTERN.plain;
    b.tint(PLINTH).box('wall', a - .12, c + .12, base - 4, base + 4.2, d - .12, e + .12, 'b');
    b.tint(BAND).box('wall', a - .3, c + .3, top - .5, top + .25, d - .3, e + .3, '');
    // The strong cornice runs below the top floor.
    b.box('wall', a - .55, c + .55, base + 16.45, base + 16.95, d - .55, e + .55, '');
    b.tint(TILE).box('wall', a, c, top + .25, top + 1.1, d, e, 'bt');
    b.tint('#9b9483').flat('roof', a + .1, c - .1, d + .1, e - .1, top + .9);
  }
  officeWall(b, random, 'x', z0 - .12, -1, x0 + 1, x1 - 1, base, 5, true);
  officeWall(b, random, 'x', z1 + .12, 1, x0 + 1, x1 - 1, base, 5, false);
  officeWall(b, random, 'z', x0 - .12, -1, z0 + 1, z1 - 1, base, 5, false);
  officeWall(b, random, 'z', x1 + .12, 1, z0 + 1, 74, base, 5, false); officeWall(b, random, 'z', x1 + .12, 1, 98, z1 - 1, base, 5, false);
  // The added top floors along the west side, in steel.
  b.tint('#8f9290').box('metal', x0 + 1.4, x0 + 21, top + .9, top + 4.4, z0 + 22, z1 - 22, 'b');
  // The entrance on the east side: three arches under a plain wall.
  b.tint(BAND).side('wall', x1 + .16, 75, 97, base, base + 9.4, 1);
  for (const z of [79, 86, 93]) {
    b.tint('#2b2723').side('metal', x1 + .2, z - 2, z + 2, base, base + 5.4, 1);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 8, c = a + Math.PI / 8;
      b.face('metal', [[x1 + .2, base + 5.4, z], [x1 + .2, base + 5.4 + 2 * Math.sin(a), z + 2 * Math.cos(a)], [x1 + .2, base + 5.4 + 2 * Math.sin(c), z + 2 * Math.cos(c)]], [1, 0, 0]);
    }
  }
}

const WHITE = '#dbd9d0';

/** A flat roof with a hole over a court: x and z ranges of the slab, then of the hole. */
function slab(b: CityMeshBuilder, tint: string, y0: number, y1: number, [x0, x1, z0, z1]: readonly number[], [a, c, d, e]: readonly number[]): void {
  b.tint(tint);
  b.box('wall', x0!, x1!, y0, y1, z0!, d!, ''); b.box('wall', x0!, x1!, y0, y1, e!, z1!, '');
  b.box('wall', x0!, a!, y0, y1, d!, e!, ''); b.box('wall', c!, x1!, y0, y1, d!, e!, '');
}

/**
 * The Parliamentary Museum: the Ozaki Memorial Hall (Ebihara Ichirō, 1960), low and white with its auditorium rising
 * through a wide roof, and the darker square exhibition block added for the museum's opening in March 1972.
 */
export function parliamentaryMuseum(b: CityMeshBuilder, random: Random): void {
  const base = 1.2;
  placed(b, -18.75, 0, 36.1, .093, () => {
    const x = 35, z = 20.3, eave = base + 7.6, hole = [2, 14, -5.5, 6.8] as const;
    b.tint('#a39f94').box('stone', -x + 1, x - 1, -3, base, -z + 1, z - 1, 'b');
    slab(b, WHITE, eave, eave + .95, [-x, x, -z, z], hole);
    slab(b, WHITE, base + 3.5, base + 4, [-x + 1.6, x - 1.6, -z + 1.6, z - 1.6], hole);
    b.tint('#c9c6bb');
    for (let i = 0; i <= 12; i++) for (const w of [-z + 1.9, z - 1.9]) b.box('wall', -x + 1.9 + i * 5.516 - .28, -x + 1.9 + i * 5.516 + .28, base, eave, w - .28, w + .28, 'bt');
    for (let i = 1; i < 7; i++) for (const u of [-x + 1.9, x - 1.9]) b.box('wall', u - .28, u + .28, base, eave, -z + 1.9 + i * 5.257 - .28, -z + 1.9 + i * 5.257 + .28, 'bt');
    b.tint('#8f8c83').box('wall', -x + 4.4, x - 4.4, base, eave, -z + 4.4, -6, 'bt'); b.box('wall', -x + 4.4, x - 4.4, base, eave, 7.4, z - 4.4, 'bt');
    b.box('wall', -x + 4.4, 1.6, base, eave, -6, 7.4, 'bt'); b.box('wall', 14.4, x - 4.4, base, eave, -6, 7.4, 'bt');
    for (const [low, high] of [[base + .3, base + 3.3], [base + 4.3, eave - .3]] as const) {
      for (let i = 0; i < 11; i++) for (const [w, facing] of [[-z + 4.36, -1], [z - 4.36, 1]] as const) {
        b.window = [random(), WINDOW_KIND.hall]; b.tint(GLASS).front('glass', -x + 4.7 + i * 5.516, -x + 9.7 + i * 5.516, low, high, w, facing);
      }
      for (let i = 0; i < 6; i++) for (const [u, facing] of [[-x + 4.36, -1], [x - 4.36, 1]] as const) {
        b.window = [random(), WINDOW_KIND.hall]; b.tint(GLASS).side('glass', u, -z + 4.7 + i * 5.2, -z + 9.4 + i * 5.2, low, high, facing);
      }
    }
    // The auditorium.
    b.tint('#b3b0a6').box('wall', -31, -1, eave, eave + 4.6, -17.5, 6.3, 'bt'); b.tint('#7c7a74').flat('roof', -31, -1, -17.5, 6.3, eave + 4.6);
    b.tint(WHITE).box('wall', -31.4, -.6, eave + 4.2, eave + 4.9, -17.9, 6.7, 'bt');
  });
  placed(b, 37.5, 0, 21.2, .07, () => {
    const h = 18.2, eave = base + 8.2, hole = [-6, 6, -7, 8] as const;
    b.tint('#8d897e').box('stone', -h + 1, h - 1, -4, base, -h + 1, h - 1, 'b');
    b.tint('#a7a193').box('wall', -h + 2.4, h - 2.4, base, eave, -h + 2.4, -7.4, 'bt'); b.box('wall', -h + 2.4, h - 2.4, base, eave, 8.4, h - 2.4, 'bt');
    b.box('wall', -h + 2.4, -6.4, base, eave, -7.4, 8.4, 'bt'); b.box('wall', 6.4, h - 2.4, base, eave, -7.4, 8.4, 'bt');
    slab(b, '#857f72', eave, eave + 1.3, [-h, h, -h, h], hole);
    b.tint('#a7b4b2').gableRoof('metal', -5.8, 5.8, -6.8, 7.8, eave - 1.2, 1.4, 0);
    for (const y of [base + .8, base + 4.7]) for (let i = 0; i < 5; i++) {
      const u = -h + 4 + i * 6;
      for (const [w, facing] of [[-h + 2.36, -1], [h - 2.36, 1]] as const) { b.window = [random(), WINDOW_KIND.hall]; b.tint(GLASS).front('glass', u, u + 4.4, y, y + 2.4, w, facing); }
      for (const [w, facing] of [[-h + 2.36, -1], [h - 2.36, 1]] as const) { b.window = [random(), WINDOW_KIND.hall]; b.tint(GLASS).side('glass', w, u, u + 4.4, y, y + 2.4, facing); }
    }
  });
}
