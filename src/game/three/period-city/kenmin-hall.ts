import { WALL_PATTERN, WINDOW_KIND, type CityMeshBuilder, type Vec3 } from './geometry';

/** Kanagawa Kenmin Hall, January 1975. The western plaza and diagonal foyer
 * face the approach from Ōsanbashi. See yokohama-waterfront.md for the city
 * plan, the prefecture's dimensions and the limits of the reconstruction. */
const PALE = '#d8d3c4', SHADE = '#9d978a', FRAME = '#31393b', GLASS = '#3b5058';
const LANDING = 3.92;

/** Curtain wall from the small hall to the front corner. Its diagonal is
 * continuous across the ticket doors, lobby and upper-level lounge. */
function foyer(b: CityMeshBuilder, random: () => number) {
  const normal: Vec3 = [-.832, 0, -.555];
  const face = (a: number, c: number, lo: number, hi: number, offset: number, glass = false) => {
    const p = (t: number, y: number): Vec3 => [-18 + t * 22 + normal[0] * offset, y, 39 - t * 33 + normal[2] * offset];
    b.face(glass ? 'glass' : 'metal', [p(a, lo), p(c, lo), p(c, hi), p(a, hi)], normal);
  };
  b.tint(FRAME);
  face(0, 1, LANDING, 27.5, 0);
  for (let bay = 0; bay < 22; bay++) {
    const a = bay / 22, c = (bay + 1) / 22;
    for (let row = 0; row < 6; row++) {
      const y = LANDING + row * 3.84;
      b.window = [random(), row === 0 ? WINDOW_KIND.lobby : row === 2 || row === 4 ? WINDOW_KIND.dark : WINDOW_KIND.office];
      b.tint(GLASS);
      face(a + .0015, c - .0015, y + .12, y + 3.61, .04, true);
      if (!row) {
        b.tint('#777367');
        face(a, c, y + 2.58, y + 2.68, .07);
        face(c - .009, c - .007, y + .82, y + 1.68, .09);
      }
    }
  }
  b.tint(SHADE);
  face(0, 1, 26.82, 27.65, .12);
  // Concrete roof closes the triangular end where the two wings meet.
  b.tint('#87837c').face('roof', [[-18, 27.5, 39], [4, 27.5, 6], [4, 27.5, 39]], [0, 1, 0]);
  b.tint('#994c35').face('wall', [[-3, LANDING, 16.5], [4, LANDING, 6], [4, LANDING, 16.5]], [0, 1, 0]);
  b.face('wall', [[-3, .16, 16.5], [4, .16, 6], [4, LANDING, 6], [-3, LANDING, 16.5]], normal);
}

/** Broad brick steps, stone nosings and stainless steel handrails. */
function forecourt(b: CityMeshBuilder) {
  b.tint('#975441').box('wall', -60, 60, -.58, .16, .03, 41);
  b.tint('#9b5640').box('wall', -58, 4, .15, LANDING, 16.5, 39.1);
  b.pattern = WALL_PATTERN.brick;
  const level = (i: number) => .16 + i * (LANDING - .16) / 24;
  for (let i = 0; i < 24; i++) {
    const z = 6.9 + i * .4, h = level(i + 1);
    b.tint(i % 2 ? '#a45a40' : '#a65d43').box('wall', -51, 4, .15, h, z, z + .4, 'bk');
    b.tint('#bea18c').box('metal', -51.02, 4, h - .039, h + .007, z - .021, z + .066, 'b');
  }
  b.pattern = WALL_PATTERN.plain;
  for (const x of [-50.5, -36, -21.5, -7]) {
    b.tint('#aeaca4');
    for (let i = 0; i <= 24; i += 4) b.cylinder('metal', x, level(i) - .06, 6.9 + i * .4, .05, 1.04, 6);
    const rail = (i: number, h: number, w: number): Vec3 => [x + w, level(i) + h, 6.9 + i * .4];
    for (const w of [-.045, .045]) b.face('metal', [rail(0, .89, w), rail(24, .89, w), rail(24, .98, w), rail(0, .98, w)], [Math.sign(w), 0, 0]);
    b.face('metal', [rail(0, .98, -.045), rail(0, .98, .045), rail(24, .98, .045), rail(24, .98, -.045)], [0, .93, -.36]);
  }
  // The corner plaza remains open toward the Trade Center.
  for (const x of [-55, -40, -25]) {
    b.tint('#a49e91').cylinder('stone', x, LANDING, 21.4, .46, .51, 10);
    b.tint('#504c42').cylinder('metal', x, LANDING + .51, 21.4, .071, 3.3, 7);
    b.colour.setRGB(2.16, 1.84, 1.19);
    for (const [h, r] of [[3.77, .23], [3.9, .34], [4.1, .26]]) b.cylinder('lamp', x, LANDING + h, 21.4, r, .21, 10);
  }
  for (const x of [-16, -13, -10]) {
    b.tint('#9c988e').cylinder('metal', x, LANDING, 18.3, .09, 11.6, 7);
    b.tint('#d0b777').cylinder('metal', x, LANDING + 11.6, 18.3, .15, .24, 7);
  }
}

export function kenminHall(b: CityMeshBuilder, random: () => number) {
  forecourt(b);
  b.pattern = WALL_PATTERN.tile;
  // The recessed small hall, the hall facing the park and its taller stage house.
  b.tint(PALE).box('wall', -59, -18, -.54, 25.2, 39, 71);
  b.tint(SHADE).box('wall', -18, 4, -.54, 27.46, 39, 71, 'bf');
  b.tint(PALE).box('wall', 4, 55, -.54, 27.5, 6, 72);
  b.tint('#c4bfb1').box('wall', 10, 51, 27.5, 35.5, 38, 68);
  b.tint(SHADE).box('wall', 54.99, 59, -.54, 22.8, 21, 60);
  b.pattern = WALL_PATTERN.plain;
  b.tint('#827d72').box('metal', -59.2, -17.95, 24.9, 25.35, 38.8, 71.15);
  b.box('metal', 3.99, 55.2, 27.25, 27.65, 5.83, 72.15);
  b.box('metal', 9.94, 51.06, 35.28, 35.5, 37.94, 68.06);
  for (let i = 0; i < 6; i++) {
    const x = -54 + i * 5.84;
    b.tint(FRAME).front('metal', x, x + 4.87, LANDING, 8.2, 38.94);
    for (let j = 0; j < 3; j++) {
      b.window = [random(), WINDOW_KIND.lobby];
      b.tint(GLASS).front('glass', x + .08 + j * 1.6, x + 1.61 + j * 1.6, LANDING + .09, 7.92, 38.9);
    }
    for (const y of [14.3, 18.8]) {
      b.window = [random(), WINDOW_KIND.office];
      b.tint(FRAME).front('metal', x, x + 2, y, y + 1.44, 38.96);
      b.tint(GLASS).front('glass', x + .08, x + 1.93, y + .1, y + 1.39, 38.92);
    }
  }
  b.tint(PALE).box('wall', -57, -18, 8.19, 9.08, 35.3, 39, '');
  b.colour.setRGB(1.93, 1.55, 1.02);
  for (let i = 0; i < 10; i++) b.flat('lamp', -55 + i * 3.6, -52.6 + i * 3.6, 36.7, 36.94, 8.17, -1);
  // The dark horizontal glazed bands of the park-facing lounge.
  for (const y of [8.2, 12.1, 16, 21]) {
    b.tint(FRAME).front('metal', 4, 35, y, y + 3.35, 5.96);
    for (let j = 0; j < 17; j++) {
      const x = 4 + j * 1.82;
      b.window = [random(), y === 16 ? WINDOW_KIND.dark : WINDOW_KIND.office];
      b.tint(GLASS).front('glass', x + .06, x + 1.77, y + .1, y + 3.26, 5.91);
    }
    b.tint(SHADE).box('metal', 4, 35.08, y - .29, y, 5.42, 6.04, '');
  }
  for (const x of [35.2, 41, 46.8, 52.6]) b.tint('#bfb8a7').box('wall', x, x + .26, .15, 27.3, 5.71, 6.07);
  foyer(b, random);
}
