import { WALL_PATTERN, WINDOW_KIND, type CityMeshBuilder, type Vec3 } from './geometry';

/** The old JMA headquarters beside the moat. The eastern wing had reached
 * eight storeys by 1982. See world/research/routes/tokyo-1986.md for the
 * period photograph, dimensions and interpretation of the roof silhouette. */
const TILE = '#817e78', TRIM = '#c8c8bf', SHADE = '#303638', WHITE = '#d7d4c9';

/** Open steel tower with crossed ties and a small railed observation deck. */
function tower(b: CityMeshBuilder, x: number, z: number, base: number, top: number, radius: number) {
  const steel = '#8d8880', span = (top - base) / 7;
  for (const side of [-1, 1] as const) {
    for (const d of [-1, 1]) b.tint(steel).cylinder('metal', x + side * radius, base, z + d * radius, .1, top - base, 5);
    for (let k = 0; k < 7; k++) {
      const y = base + k * span;
      for (const d of [-1, 1]) {
        const tie = (u: number, h: number, w: number, front: boolean): Vec3 => front
          ? [x + u * d * radius + w, h, z + side * radius] : [x + side * radius, h, z + u * d * radius + w];
        for (const front of [true, false]) {
          b.tint(steel).face('metal', [tie(-1, y, -.063, front), tie(-1, y, .063, front),
            tie(1, y + span, .063, front), tie(1, y + span, -.063, front)], front ? [0, 0, side] : [side, 0, 0]);
        }
      }
    }
  }
  const edge = radius + .5;
  b.tint('#615d58').box('metal', x - edge, x + edge, top - .25, top, z - edge, z + edge, '');
  for (const d of [-1, 1]) {
    const a = x + d * edge, c = z + d * edge;
    b.tint(TRIM).box('metal', a - .04, a + .04, top + .86, top + .93, z - edge, z + edge, '');
    b.box('metal', x - edge, x + edge, top + .86, top + .93, c - .04, c + .04, '');
    for (const s of [-1, 0, 1]) {
      b.cylinder('metal', a, top, z + s * edge, .05, .9, 4);
      if (!s) b.cylinder('metal', x, top, c, .05, .9, 4);
    }
  }
}

function rooftop(b: CityMeshBuilder) {
  b.tint('#a7a69d').box('wall', -35, -8, 31, 40.97, 21, 35);
  b.tint('#696763').box('metal', -35.2, -7.8, 40.82, 41.15, 20.8, 35.2);
  for (const x of [-31, -24, -17]) for (let i = 0; i < 6; i++)
    b.tint(SHADE).front('metal', x, x + 4.75, 35 + i * .46, 35.32 + i * .46, 20.95);
  tower(b, -4, 18, 31, 50.5, 1.46);
  b.tint(TRIM).cylinder('metal', -4, 50.5, 18, .22, 2.3, 6);
  b.colour.setRGB(3.1, .08, .025);
  b.cylinder('lamp', -4, 52.8, 18, .17, .2, 5);
  tower(b, 31, 54, 31, 48.7, .87);
  b.tint(TRIM).cylinder('metal', 22, 31, 19, .18, 13, 6);
  b.cylinder('metal', 22, 43, 19, .81, .76, 8);
  // A broad, shallow exposed dish over the equipment room. The Tokyo
  // weather radar moved from this roof to Kashiwa in 1989.
  b.tint('#666461').cylinder('metal', -23, 41.15, 27, .9, 4, 8);
  b.tint('#858381').box('metal', -24.2, -21.8, 45, 46.4, 25.8, 28.2, '');
  b.tint(TRIM).cylinder('metal', -23, 46.35, 27, .37, 2.8, 8);
  const ring = (i: number): Vec3 => [-23 + 4.1 * Math.cos(i * Math.PI / 10), 50 + 1.3 * Math.sin(i * Math.PI / 10), 27 + 3.9 * Math.sin(i * Math.PI / 10)];
  for (let i = 0; i < 20; i++) {
    const face: Vec3[] = [[-23, 49, 27], ring(i), ring(i + 1)];
    b.tint('#e0ded4').face('metal', face, [0, .95, -.32]);
    b.tint('#aba9a1').face('metal', face, [0, -.95, .32]);
  }
}

/** Eight floors behind continuous ribbons of glazing. Paired pale columns
 * carry the dark upper six storeys over the inset entrance and offices. */
export function otemachiWeather(b: CityMeshBuilder, random: () => number) {
  b.tint('#8c8a7f').box('stone', -51, 51, -.57, .16, .3, 44);
  b.pattern = WALL_PATTERN.tile;
  b.tint(WHITE).box('wall', -44.5, 44.5, .14, 7.9, 10, 39.9);
  b.tint(TILE).box('wall', -45, 45, 7.9, 31, 9, 39.9, '');
  b.tint('#b1b0aa').box('wall', 17, 45, -.57, 31, 39.9, 82.95, 'bf');
  b.pattern = WALL_PATTERN.plain;
  b.tint(TRIM).box('metal', -45.16, 45.16, 30.69, 31.01, 8.87, 40.06);
  for (let floor = 0; floor < 8; floor++) {
    const low = floor < 2, y = low ? 1 + floor * 3.79 : 8.89 + (floor - 2) * 3.75;
    const z = low ? 9.95 : 8.95;
    b.tint(SHADE).front('metal', -43.6, 43.6, y, y + 2.14, z);
    for (let col = 0; col < 48; col++) {
      if (low && col >= 20 && col < 28) continue;
      const x = (col - 24) * 1.8;
      b.window = [random(), floor === 3 ? WINDOW_KIND.dark : WINDOW_KIND.office];
      b.tint('#455358').front('glass', x + .05, x + 1.73, y + .08, y + 2.07, z - .024);
    }
    b.tint(low ? WHITE : '#97948e').box('metal', -43.66, 43.66, y - .12, y + .01, z - .31, z + .08, '');
    for (const side of [-1, 1] as const) {
      const x = side * (low ? 44.54 : 45.04);
      for (let j = 0; j < 9; j++) {
        const a = 16.2 + 1.76 * j;
        b.window = [random(), WINDOW_KIND.office];
        b.tint('#47555a').side('glass', x, a, a + 1.66, y, y + 2.1, side);
      }
    }
    for (let j = 0; j < 20; j++) {
      const a = 41.12 + 2 * j;
      b.window = [random(), WINDOW_KIND.office];
      b.tint('#546268').side('glass', 16.96, a, a + 1.87, y, y + 2.1, -1);
    }
  }
  for (let x = -43.2; x <= 43.3; x += 7.2)
    b.tint(WHITE).box('wall', x - .38, x + .38, .16, 7.9, 9.19, 10.06);
  for (let i = 0; i < 8; i++) {
    const x = (i - 4) * 1.48;
    b.window = [random(), WINDOW_KIND.lobby];
    b.tint('#374746').front('glass', x, x + 1.4, .46, 4, 9.88);
  }
  b.tint('#c9c6b9').box('wall', -7.2, 7.2, 4.12, 4.65, 2, 10, '');
  for (let i = 0; i < 3; i++) b.tint('#aaa698').box('wall', -7.8, 7.8, .16, .29 + i * .13, 1.7 + i * .4, 9.9);
  for (const d of [-1, 1]) {
    const x = d * 6.6;
    b.tint(TRIM).box('wall', x - .48, x + .48, .4, 4.13, 2.6, 4.2);
    b.colour.setRGB(1.24, 1.11, .86);
    b.flat('lamp', x / 2 - 2.1, x / 2 + 2.1, 3, 3.32, 4.1, -1);
    const start = d > 0 ? 10 : -42;
    b.tint('#938f83').box('stone', start, start + 32, .16, .67, 3.1, 5.2);
    for (let j = 0; j < 16; j++) b.tint(j % 3 ? '#455339' : '#50603f').box('ground', start + j * 2, start + j * 2 + 2,
      .63, 1.4 + .24 * random(), 3.27, 5.03);
  }
  rooftop(b);
}
