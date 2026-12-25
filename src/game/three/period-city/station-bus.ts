import type { CityMeshBuilder, Vec3 } from './geometry';
import { siteBoard } from './signs';

/** A parked high-floor bus. Passenger doors face the loading island on
 * the -Z side. The towns have different paint and destination boards.
 * This body was drawn on Kyoto's raised forecourt, .33 m above street grade. */
export function stationBus(b: CityMeshBuilder, x: number, z: number, city: 'kyoto' | 'aizu' | 'nikko' | 'hakone'): void {
  if (b.coachModel) return b.coachModel(x, .33, z, city);
  const level = .33, trim = '#242d31', light = '#eee4c7';
  const [stripe, body] = city === 'kyoto' ? ['#166048', '#b6e9c8']
    : city === 'hakone' ? ['#1b4688', '#f6efdc']
    : city === 'nikko' ? ['#b34524', '#f5dfb1'] : ['#b53525', '#f4e5bb'];
  // The light body picks up the platform lights. The band, doors and
  // window rubber stay dark while each pane catches the ceiling tubes.
  b.tint(body).box('floodlit', x - 5.26, x + 5.26, level + .39, 3.26, z - 1.22, z + 1.22, '');
  b.tint('#e6e6ce').box('metal', x - 5.19, x + 5.19, 3.25, 3.41, z - 1.16, z + 1.16);
  b.tint('#c1c5b6').box('metal', x - 2.15, x + .65, 3.39, 3.56, z - .8, z + .8);
  for (const s of [-1, 1] as const) {
    const outer = z + 1.24 * s;
    for (const y of [1.18, 1.54]) {
      b.tint(city === 'hakone' && y > 1.4 ? '#4684b0' : stripe);
      b.front('floodlit', x - 5.26, x + 5.26, y, y + (y < 1.4 ? .22 : .09), outer, s);
      b.side('floodlit', x + 5.28 * s, z - 1.22, z + 1.22, y, y + (y < 1.4 ? .22 : .09), s);
    }
    if (city === 'hakone') {
      b.tint('#c53826').front('floodlit', x - 5.26, x + 5.26, 1.42, 1.52, outer, s);
      b.side('floodlit', x + 5.28 * s, z - 1.22, z + 1.22, 1.42, 1.52, s);
    }
    for (let j = 0; j < 8; j++) {
      const a = x - 5.1 + j * 1.28, door = s < 0 && (j === 7 || j === 3);
      const y = door ? .76 : 1.7;
      b.tint(trim).front('metal', a, a + 1.17, y, 2.98, outer + s * .022, s);
      b.tint('#57747b').front('metal', a + .06, a + 1.11, y + .08, 2.91, outer + s * .036, s);
      b.colour.setRGB(.063, .068, .055);
      b.front('lamp', a + .075, a + 1.095, 2.45, 2.89, outer + s * .05, s);
      b.colour.setRGB(.52, .5, .38);
      b.front('lamp', a + .14, a + 1.03, 2.78, 2.84, outer + s * .06, s);
      if (door) b.tint(trim).front('metal', a + .53, a + .64, y, 2.96, outer + s * .05, s);
      else b.tint('#9bafa4').front('metal', a, a + 1.17, 2.37, 2.43, outer + s * .05, s);
    }
    b.tint(trim).side('metal', x + s * 5.29, z - 1.13, z + 1.13, 1.67, 3.19, s);
    b.tint('#465e69').side('metal', x + s * 5.31, z - 1.06, z + 1.06, 1.72, 2.83, s);
    b.tint(trim).side('metal', x + s * 5.34, z - .04, z + .04, 1.72, 2.87, s);
    b.tint('#bbb9b1').box('metal', x + s * 5.25 - .09, x + s * 5.25 + .09, .72, .91, z - 1.21, z + 1.21);
    b.print = siteBoard(city === 'hakone' ? 'yumotoBus' : city === 'kyoto' ? 'kyotoBus' : city === 'nikko' ? 'nikkoBus' : 'aizuStation');
    b.tint(light).side('sign', x + s * 5.32, z - .63, z + .63, 2.86, 3.15, s);
    for (const a of [x - 3.12, x + 2.92]) {
      const edge = (i: number, r: number, inset = 0): Vec3 =>
        [a + r * Math.cos(i * Math.PI / 5), level + .5 + r * Math.sin(i * Math.PI / 5), outer + s * (.08 - inset)];
      for (let i = 0; i < 10; i++) {
        b.tint('#211e22').face('metal', [edge(i, .28), edge(i, .53), edge(i + 1, .53), edge(i + 1, .28)], [0, 0, s]);
        const t = (i + .5) * Math.PI / 5;
        b.face('metal', [edge(i, .53), edge(i + 1, .53), edge(i + 1, .53, .32), edge(i, .53, .32)],
          [Math.cos(t), Math.sin(t), 0]);
        b.tint('#938e7f').face('metal', [edge(i, 0), edge(i, .28), edge(i + 1, .28)], [0, 0, s]);
      }
    }
    for (const offset of [-.92, -.63, .63, .92]) {
      b.tint(s > 0 ? light : '#bc3426').side('metal', x + s * 5.32, z + offset - .11, z + offset + .11, 1.03, 1.24, s);
    }
  }
}

/** The two parked mountain coaches are seen almost end-on from the climb.
 * The rear has a louvred service hatch beneath the destination blind. */
export function irohaCoach(b: CityMeshBuilder, x: number, z: number): void {
  const print = b.print;
  stationBus(b, x, z, 'nikko');
  b.print = print;
  if (b.coachModel) return;
  b.tint('#312a28').flat('ground', x - 5.15, x + 5.15, z - 1.28, z + 1.25, .345);
  const tail = x - 5.36;
  b.tint('#312c2a').box('metal', tail, tail + .11, .93, 1.45, z - .66, z + .66);
  for (let i = 0; i < 6; i++) {
    const y = .975 + .081 * i;
    b.tint('#9b8c76').side('metal', tail - .01, z - .63, z + .63, y, y + .032, -1);
  }
  b.tint('#244a3a').box('metal', tail - .068, tail, .989, 1.19, z - .205, z + .205);
  for (let i = 0; i < 4; i++)
    b.tint('#dfdaba').side('metal', tail - .075, z - .16 + i * .09, z - .12 + i * .09, 1.032, 1.127, -1);
  for (const s of [-1, 1]) {
    const v = z + s * .948;
    b.tint('#534240').box('metal', tail, tail + .1, .94, 1.33, v - .214, v + .214);
    b.tint('#951d18').side('floodlit', tail - .01, v - .18, v + .18, .98, 1.13, -1);
    b.tint('#ef932b').side('floodlit', tail - .01, v - .18, v + .18, 1.16, 1.29, -1);
    b.tint('#feba4a').side('metal', tail, v - .09, v + .09, 3.03, 3.13, -1);
    for (let i = 0; i < 3; i++) {
      const seat = z + s * (.19 + i * .33);
      b.tint('#273339').side('metal', tail + .036, seat - .135, seat + .135, 1.73, 1.95 + i * .036, -1);
    }
    const flank = z + 1.26 * s;
    b.tint('#383431').box('metal', x - 4.67, x + 4.67, .664, .77, flank - .03, flank + .03);
    for (let i = 0; i < 8; i++) {
      const u = x - 5.1 + i * 1.28;
      b.tint('#687877').box('metal', u + .545, u + .585, 2.45, 2.9, flank - .051, flank + .051);
    }
  }
  b.tint('#413b32').box('metal', tail, tail + .025, 2.49, 2.54, z - 1.085, z + 1.085);
  b.colour.setRGB(.55, .42, .25);
  b.side('lamp', tail - .012, z - .79, z + .79, 2.69, 2.74, -1);
}
