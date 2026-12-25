import { FLORA_KIND } from './flora';
import { WALL_PATTERN, WINDOW_KIND, type CityMeshBuilder, type Vec3 } from './geometry';
import { siteBoard } from './signs';

const PALE = '#e0dfd9', FRAME = '#42474c', GLASS = '#415965', BRICK = '#a45a43';
const LANDING = 1.48;

/** The office block stands behind the lower exhibition hall. Chamfer the
 * corners of the roughly 60 by 50 m plan, including the roof parapet. */
function offices(b: CityMeshBuilder, random: () => number) {
  const corners = [[-46, 23], [10, 23], [12, 25], [12, 71], [10, 73], [-46, 73], [-48, 71], [-48, 25]];
  b.pattern = WALL_PATTERN.panels;
  for (let i = 0; i < corners.length; i++) {
    const [x, z] = corners[i]!, [u, v] = corners[(i + 1) % corners.length]!;
    const length = Math.hypot(u - x, v - z), nx = (v - z) / length, nz = (x - u) / length;
    const p = (t: number, y: number, out = 0): Vec3 =>
      [x + t * (u - x) / length + nx * out, y, z + t * (v - z) / length + nz * out];
    const face = (key: 'wall' | 'glass' | 'metal', a: number, c: number, lo: number, hi: number, out = 0) =>
      b.face(key, [p(a, lo, out), p(c, lo, out), p(c, hi, out), p(a, hi, out)], [nx, 0, nz]);
    b.tint(PALE);
    face('wall', 0, length, -.67, 44.2);
    b.tint('#92989a');
    face('metal', 0, length, 43.8, 44.14, .04);
    b.face('roof', [p(0, 44.2), p(length, 44.2), [-18, 44.2, 48]], [0, 1, 0]);
    if (i % 2 || i === 4) continue;
    // The two-storey base supports nine rows of recessed square windows.
    const count = i === 0 ? 16 : 13, step = length / count;
    for (let col = 0; col < count; col++) {
      const t = (col + .5) * step;
      for (let row = 0; row < 9; row++) {
        const y = 10.82 + row * 3.66;
        b.tint(FRAME);
        face('metal', t - 1.13, t + 1.13, y, y + 2.26, .055);
        b.window = [random(), WINDOW_KIND.office];
        b.tint(GLASS);
        face('glass', t - 1.01, t + 1.01, y + .12, y + 2.14, .075);
        b.tint('#a3a6a3');
        b.face('stone', [p(t - 1.18, y, .05), p(t + 1.18, y, .05), p(t + 1.18, y - .1, .26),
          p(t - 1.18, y - .1, .26)], [nx * .43, .903, nz * .43]);
      }
      if (i === 0 || i === 6) continue;
      for (const y of [1.64, 6.2]) {
        b.window = [random(), WINDOW_KIND.lobby];
        b.tint(GLASS);
        face('glass', t - 1.45, t + 1.45, y, y + 3.01, .05);
      }
    }
  }
  b.tint('#c4c5bf').box('wall', -32, 2, 44.2, 49.4, 37, 58);
  b.tint('#848c8d').box('metal', -32.2, 2.2, 49.36, 49.74, 36.8, 58.2);
  for (let x = -29; x < 0; x += 5) b.tint('#697075').front('metal', x, x + 3.7, 45.46, 48.3, 36.95);
}

/** Brick steps to the exhibition hall and the taller block's recessed
 * entrance. The street door and roof name share one dedicated sign tile. */
function entrance(b: CityMeshBuilder, random: () => number) {
  b.pattern = WALL_PATTERN.tile;
  b.tint('#c3c2b7').box('wall', -54.5, -21, -.66, 9.89, 3.65, 24.2);
  b.box('wall', -54.5, -47.97, -.6, 9.89, 24, 71);
  b.tint('#81898b').box('metal', -54.72, -20.84, 9.84, 10.17, 3.45, 24.27);
  b.tint(PALE).box('wall', -54.62, -20.98, 5.12, 9.03, 3.42, 3.7);
  for (let x = -53; x <= -23; x += 3) {
    b.tint('#aeafa7').box('stone', x, x + .36, 5.17, 9.02, 3.22, 3.53);
    b.window = [random(), WINDOW_KIND.shop];
    b.tint(GLASS).front('glass', x - 1.04, x + 1.36, .57, 4.33, 3.59);
    b.tint(FRAME).front('metal', x + .09, x + .19, .53, 4.36, 3.54);
  }
  b.tint('#5d6669').box('metal', -54.5, -21, 4.64, 5.12, 1.63, 3.68, '');
  b.tint('#f6d9a0').soffit(-54.29, -21.28, 1.83, 3.48, 4.61);
  b.tint(FRAME).front('metal', -21, 9.9, LANDING, 9.26, 22.89);
  for (let i = 0; i < 16; i++) {
    const x = -20.78 + i * 1.91;
    for (const y of [1.56, 5.94]) {
      b.window = [random(), WINDOW_KIND.lobby];
      b.tint(GLASS).front('glass', x, x + 1.81, y, y + 3.18, 22.82);
    }
  }
  for (const x of [-19, -12.3, 2.9, 8.5]) b.tint(PALE).cylinder('stone', x, LANDING, 19, .4, 4.1, 10);
  b.tint('#969e9d').box('metal', -21, 10.1, 5.36, 5.98, 17.75, 23, '');
  b.tint('#ffe6bf').soffit(-20.72, 9.82, 18, 22.65, 5.33);
  const saved = b.print;
  b.print = siteBoard('yokohamaTrade');
  for (const [x, y, z, w] of [[-18, 42.87, 22.76, 17.5], [-4.65, 5.1, 17.51, 7]]) {
    b.tint('#c6c5b8').box('metal', x - w / 2, x + w / 2, y, y + w / 5, z, z + .36, '');
    b.tint('#eeeade').front('sign', x - w / 2 + .09, x + w / 2 - .09, y + .08, y + w / 5 - .08, z - .025);
  }
  b.print = saved;
}

function plaza(b: CityMeshBuilder, random: () => number) {
  b.pattern = WALL_PATTERN.brick;
  b.tint(BRICK).box('wall', -56, 17, -.66, .2, 3, 76);
  b.box('wall', 28, 57.8, -.68, .2, 3, 39);
  b.tint('#bcb6a7').box('stone', -56, 57.8, -.66, .15, .02, 3);
  // The narrow side street divides the two pedestrian plazas.
  b.tint('#585758').box('ground', 17, 28, -.45, .1, 3, 76);
  b.tint('#9c513c').box('wall', -21, 13, .2, LANDING, 12, 25);
  for (let i = 0; i < 8; i++) {
    const z = 8 + .5 * i, y = .36 + .16 * i;
    b.tint(BRICK).box('wall', -21, 13, .2, y, z, z + .5, 'bk');
    b.tint('#cab29a').box('stone', -21, 13, y - .048, y + .006, z - .025, z + .054);
  }
  // Keep the centre of the steps open. Low planters frame the entry.
  for (const x of [-17, 8, 33, 53]) {
    const z = x < 20 ? 6 : 8;
    b.tint('#b6aa94').box('stone', x - 3.16, x + 3.16, .19, .86, z - 1.24, z + 1.24);
    b.tint('#5c533d').flat('ground', x - 2.94, x + 2.94, z - 1.02, z + 1.02, .88);
    for (let i = -2; i <= 2; i++) b.plant(FLORA_KIND.bush, x + i * 1.11, .88, z, random() * 6.28,
      .91 + random() * .14, .13, .29, .062, Math.floor(random() * 1000));
    if (x > 20) b.plant(FLORA_KIND.maple, x, .88, z, random() * 6.28, .79, .29, .53, .12, Math.floor(random() * 1000));
  }
  for (const x of [15, 30, 56]) {
    b.tint('#807666').cylinder('stone', x, .18, 5, .31, .52, 9);
    b.tint('#4b4741').cylinder('metal', x, .7, 5, .083, 3.4, 8);
    b.tint('#ffefbf').cylinder('lamp', x, 4.08, 5, .31, .45, 10);
    b.tint('#453f38').cylinder('metal', x, 4.5, 5, .35, .095, 10);
  }
  // Circular basin on the hall side of the pair, in front of the steps.
  b.tint('#ae9d86').cylinder('stone', 49, .2, 18, 4.15, .49, 24);
  b.tint('#ffffff').cylinder('water', 49, .69, 18, 3.77, .02, 24);
  b.tint('#958c7f').cylinder('stone', 49, .69, 18, .84, .23, 12);
}

/** November 1975. The shared plaza and roadway extend east (+X) toward
 * Kenmin Hall. The middle of the office frontage lies 18 m west of centre. */
export function yokohamaTrade(b: CityMeshBuilder, random: () => number) {
  const old = b.pattern;
  plaza(b, random);
  offices(b, random);
  entrance(b, random);
  b.pattern = old;
}
