import { WALL_PATTERN, type CityMeshBuilder, type Vec3 } from './geometry';
import { hashInts, seeded, type PeriodLot } from './layout';
import { portSash } from './port-power';
import { signIndex, signPrint } from './signs';

/** A shallow segmental brick arch above the lintel. The projecting key and
 * the undersides of the voussoirs pick up light from the window below. */
function arch(b: CityMeshBuilder, x: number, y: number) {
  const point = (i: number, outer: boolean, z: number): Vec3 => {
    const t = i / 3.5 - 1;
    return [x + t * (outer ? 1.04 : .88), y + .22 * (1 - t * t) + (outer ? .19 : 0), z];
  };
  for (let i = 0; i < 7; i++) {
    const z = i === 3 ? -.24 : -.17;
    b.tint(i === 3 ? '#dbc39c' : i % 2 ? '#954939' : '#b66246');
    b.face('wall', [point(i, false, z), point(i + 1, false, z), point(i + 1, true, z), point(i, true, z)], [0, 0, -1]);
    b.tint('#552e25').face('wall', [point(i, false, z), point(i + 1, false, z),
      point(i + 1, false, 0), point(i, false, 0)], [0, -1, 0]);
  }
}

/** Loading sheds vent through steel louvers. A little light escapes between
 * tilted blades in the bays where the night shift is working. */
function ventilator(b: CityMeshBuilder, x: number, y: number, lit: boolean) {
  b.tint('#473840').box('metal', x - 1.21, x + 1.21, y - .11, y + 1.26, -.14, 0, 'k');
  if (lit) b.colour.setRGB(.72, .29, .087);
  else b.colour.setRGB(.022, .018, .033);
  b.front('lamp', x - 1.11, x + 1.11, y, y + 1.16, -.155);
  b.tint('#726054');
  for (let row = 0; row < 6; row++) {
    const bottom = y + row * .19;
    b.face('metal', [[x - 1.12, bottom, -.27], [x + 1.12, bottom, -.27],
      [x + 1.12, bottom + .12, -.165], [x - 1.12, bottom + .12, -.165]], [0, .659, -.753]);
  }
  b.box('metal', x - .05, x + .05, y - .06, y + 1.2, -.29, -.16);
  b.box('metal', x - 1.32, x + 1.32, y + 1.25, y + 1.35, -.4, 0, 'k');
}

/** Approach-facing gable. Stay above the service doors and their painted
 * signs and leave concrete stores to their own grids of windows. The caller
 * sets the next frame back on the front of the building. */
export function warehouseEnd(b: CityMeshBuilder, lot: PeriodLot, eaves: number, brick: boolean) {
  const { side, depth, yaw } = lot;
  if ((lot.realFlankGap?.[side < 0 ? 0 : 1] ?? 0) < .5 || depth < 10) return;
  const dx = side * lot.width / 2, dz = depth / 2, c = Math.cos(yaw), s = Math.sin(yaw);
  b.frame(lot.x + c * dx + s * dz, lot.base + lot.rise + .1, lot.z - s * dx + c * dz, yaw - side * Math.PI / 2);
  const random = seeded(hashInts(441, lot.seed));
  const bays = Math.max(2, Math.floor(depth / (brick ? 3.7 : 4.5))), pitch = (depth - .9) / bays;
  const old = b.pattern;
  b.pattern = brick ? WALL_PATTERN.brick : WALL_PATTERN.sheet;
  const beam = brick ? eaves / 2 : eaves - 2.65;
  if (brick) {
    for (const y of [beam, eaves - .4]) b.tint('#d7b797').box('stone', -dz, dz, y - .2, y, -.19, 0, 'k');
    // An enamel fascia and its canopy above the service doors. Leave
    // clear the corner downpipe and the signs at street level.
    if (beam > 5.15) {
      const at = -side * (dz - 4.15), y = beam - .51;
      b.tint('#413741').box('metal', at - 2.71, at + 2.71, y - 1.4, y + .09, -.145, 0, 'k');
      const print = b.print;
      b.print = signPrint('fascia', signIndex('fascia', '三栄倉庫'));
      b.colour.setRGB(0, .5, 1);
      b.front('sign', at - 2.6, at + 2.6, y - 1.3, y, -.16);
      b.print = print;
      b.tint('#52454a').box('metal', at - 2.8, at + 2.8, y + .16, y + .24, -.46, 0, 'k');
      b.colour.setRGB(1.2, .65, .21);
      b.flat('lamp', at - 2.6, at + 2.6, -.44, -.36, y + .15, -1);
    }
  } else {
    b.tint('#675448').box('metal', -dz, dz, beam - .19, beam, -.19, 0, 'k');
  }
  for (let i = 0; i <= bays; i++) {
    const post = (i - bays / 2) * pitch;
    const rise = brick && i * 2 === bays ? 0 : (1 - Math.abs(post) / dz) * (brick ? 3 : 1.6);
    const top = eaves - .12 + rise;
    const half = brick ? .21 : .09;
    b.tint(brick ? '#a1513c' : '#574959').box(brick ? 'wall' : 'metal', post - half, post + half,
      beam, top, -.24, 0, 'k');
    if (brick) b.tint('#bfa180').box('stone', post - .26, post + .26, top - .27, top - .12, -.31, 0, 'k');
    if (i === bays) break;
    const x = post + pitch / 2;
    if (brick) {
      const head = eaves - 1.21, y = beam + .63;
      portSash(b, x, y, head - y, random() < .32 ? .037 : .42 + .56 * random(), random);
      arch(b, x, head + .16);
    } else {
      ventilator(b, x, beam + .55, random() < .56);
    }
  }
  // Louver in the triangular attic, with a steel ladder fixed to one pier.
  if (brick) ventilator(b, 0, eaves + .32, false);
  const ladder = side * (dz - .45);
  b.tint('#574441');
  for (const x of [ladder - .3, ladder + .3]) b.box('metal', x - .04, x + .04, 1.88, eaves + .62, -.41, -.34, '');
  for (let y = 2; y < eaves + .6; y += .37) {
    b.tint('#957d65').front('metal', ladder - .31, ladder + .31, y, y + .052, -.39);
  }
  for (let y = 2; y < eaves; y += 2) b.tint('#514042').box('metal', ladder - .36, ladder + .36, y, y + .08, -.36, 0, 'k');
  b.pattern = old;
}
