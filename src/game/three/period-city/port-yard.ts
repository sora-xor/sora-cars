import { Vector3 } from 'three';
import type { CityFixture } from './buildings';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { seeded, type PeriodLot } from './layout';
import { signIndex, signPrint } from './signs';

const STEEL = '#6d737e', RUBBER = '#24242e', AMBER = '#ffb32d', WHITE = '#d5d1c0';
const UP: Vec3 = [0, 1, 0];

/** Mercury vapour on the tall pole to the rear and sodium over the gate.
 * Leave the carrier's running lane open between the concrete footings. */
function floodlights(b: CityMeshBuilder, x: number, z: number, rear: boolean, fixtures?: CityFixture[]) {
  const y = rear ? 13.7 : 11.65, lamps = rear ? 3 : 2;
  const colour: Vec3 = rear ? [2.61, 3.39, 4.62] : [4.2, 2.48, .89];
  b.tint('#82796c').box('stone', x - .42, x + .42, -.1, .53, z - .42, z + .42);
  b.tint(STEEL).cylinder('metal', x, .52, z, .17, y - .18, 8);
  b.tint('#4d5059').cylinder('metal', x, .54, z, .23, 1.61, 8);
  for (const h of [.71, 1.15, 1.59]) b.tint(AMBER).cylinder('metal', x, h, z, .24, .194, 8, false);
  for (const h of [4.16, 8.52, y - .76]) b.tint('#9d9995').cylinder('metal', x, h, z, .2, .135, 8);
  b.tint('#5b6268').box('metal', x - lamps * .41, x + lamps * .41, y + .24, y + .4, z - .244, z, '');
  const source = new Vector3(x, y, z - .61), target = new Vector3(0, 2.67, 4.1);
  // Aim the rectangular housings along the beam, with one axis along the crossbar.
  const beam = target.clone().sub(source).normalize();
  const right = new Vector3(1, 0, 0).addScaledVector(beam, -beam.x).normalize();
  const up = new Vector3().crossVectors(beam, right);
  for (let j = 0; j < lamps; j++) {
    const u = x + (j - (lamps - 1) / 2) * .822;
    b.tint(STEEL).box('metal', u - .065, u + .065, y + .213, y + .326, z - .718, z - .194, '');
    b.box('metal', u - .06, u + .06, y, y + .239, z - .67, z - .55, '');
    const p = (w: number, h: number, d: number): Vec3 => new Vector3(u, y, source.z)
      .addScaledVector(right, w).addScaledVector(up, h).addScaledVector(beam, d).toArray();
    const plate = (w: number, h: number, d: number) => [p(-w, -h, d), p(w, -h, d), p(w, h, d), p(-w, h, d)];
    b.tint('#505867').face('metal', plate(.32, .236, -.114), beam.clone().negate().toArray());
    for (const s of [-1, 1]) {
      const w = s * .32, h = s * .236;
      b.face('metal', [p(w, -.236, -.114), p(w, .236, -.114), p(w, .236, .167), p(w, -.236, .167)],
        right.clone().multiplyScalar(s).toArray());
      b.face('metal', [p(-.32, h, -.114), p(.32, h, -.114), p(.32, h, .167), p(-.32, h, .167)],
        up.clone().multiplyScalar(s).toArray());
    }
    b.tint(RUBBER).face('metal', plate(.32, .236, .167), beam.toArray());
    b.colour.setRGB(...colour);
    b.face('lamp', plate(.288, .205, .175), beam.toArray());
    b.beacon(...p(0, 0, .21), ...colour, .63);
  }
  fixtures?.push({ position: b.world(source), target: b.world(target), hue: rear ? 1 : 0 });
}

/** Keep the sliding leaves on the outer runs and their amber lights just
 * inside the lot, beyond the six-metre half-width of the approach. */
function gate(b: CityMeshBuilder, side: number, width: number, board: boolean) {
  const x = side * 6.55, n = Math.floor((width - 7) / .44);
  const reach = width - 6.77;
  const panel = (lo: number, hi: number, base: number, top: number, near: number, far: number) =>
    b.box('metal', x + (side > 0 ? lo : -hi), x + (side > 0 ? hi : -lo), base, top, near, far);
  b.tint('#545c69');
  for (const h of [.224, 1.64]) panel(.22, reach, h, h + .083, .164, .287);
  for (let i = 0; i <= n; i++) {
    const u = .263 + (reach - .326) * i / n, w = i === 0 || i === n ? .061 : .024;
    panel(u - w, u + w, .183, 1.87, .22 - w, .22 + w);
  }
  b.tint('#acb2af').box('metal', x - .19, x + .19, .04, 2.063, .047, .479);
  b.tint(RUBBER).box('metal', x - .201, x + .201, .16, 1.598, .032, .043);
  for (let i = 0; i < 4; i++) {
    const h = .18 + .337 * i;
    b.tint(AMBER).face('metal', [[x - .2, h, .026], [x + .2, h + .151, .026],
      [x + .2, h + .31, .026], [x - .2, h + .159, .026]], [0, 0, -1]);
  }
  b.tint(RUBBER).cylinder('metal', x, 2.05, .262, .198, .11, 8);
  b.colour.setRGB(4.1, .876, .075);
  b.cylinder('lamp', x, 2.16, .262, .133, .229, 10);
  b.beacon(x, 2.29, .262, 3.6, .746, .074, .413);
  if (!board) return;
  const print = b.print, u = x + side * 2.76;
  b.tint('#353e54').box('metal', u - 1.87, u + 1.87, .609, 1.842, .041, .206);
  b.print = signPrint('board', signIndex('board', '三栄海運'));
  b.tint('#f0f3ee').front('sign', u - 1.81, u + 1.81, .655, 1.79, .031);
  b.print = print;
}

/** Broken markings, wheel scuffs and reflections along the drain. The
 * gate lights make short orange streaks through the blue of the wet slab. */
function apron(b: CityMeshBuilder, lot: PeriodLot) {
  const r = seeded(lot.seed ^ 0x2608), half = lot.width / 2;
  b.tint('#726e71').flat('metal', -half, half, 0, lot.depth, 0);
  b.tint('#373843');
  for (let z = 2.75; z < lot.depth - .15; z += 4.16) b.flat('metal', -half, half, z, z + .024, .003);
  for (let x = -half + 3.4; x < half - .14; x += 5.52) b.flat('metal', x, x + .022, 0, lot.depth, .004);
  b.flat('metal', -6.29, 6.29, .067, .305, .006);
  for (let i = 0; i < 52; i++) {
    const x = -6.22 + i * .243;
    b.tint('#83786f').flat('metal', x, x + .107, .072, .302, .012);
  }
  b.tint('#433e44').flat('metal', -9.62, 9.62, lot.depth - 3.71, lot.depth - .872, .01);
  for (const side of [-1, 1]) {
    const centre = 10.5 * side;
    b.tint('#39383f').flat('metal', centre - 3.18, centre + 3.18, 3.34, 6.26, .01);
    // Rubbed-in tyre marks. Lighter patches show through between sweeps.
    for (let i = 0; i < 32; i++) {
      const x = side * (1.6 + .72 * r()), z = .374 + r() * 6.27;
      const length = .23 + r() * 1.68, spread = .034 + r() * .15;
      b.tint(i % 2 ? '#514c51' : '#575155').face('metal', [[x, .009, z], [x + spread, .009, z],
        [x + .22 + spread, .009, z + length], [x + .19, .009, z + length]], UP);
    }
    const x = side * 5.92;
    b.tint(AMBER).flat('metal', x - .076, x + .076, .37, lot.depth - 3.83, .013);
    for (let i = 0; i < 7; i++) {
      const u = side * (i * .795 + .31);
      b.tint(WHITE).flat('metal', u - .35, u + .35, .648 + .057 * r(), .812, .014);
    }
    for (let i = 0; i < 19; i++) {
      const p = .41 + r() * (lot.depth - 4.5);
      b.tint('#524a45').flat('metal', x - .084, x + .084, p, p + .085 * r() + .032, .016);
    }
    for (let i = 0; i < 43; i++) {
      const u = side * (4.36 + r() * 2.21), z = .43 + r() * 3.72;
      const glow = r() ** 2 / (1 + 3 * (6.34 - Math.abs(u)) ** 2 + z), rain = .02 + .138 * r();
      const w = .029 + .21 * r(), d = .033 + .104 * r();
      b.colour.setRGB(.57 * glow + .39 * rain, .266 * glow + .54 * rain, .05 * glow + rain);
      b.face('lamp', [[u - w, .017, z], [u, .017, z - d], [u + w * .87, .017, z + .015],
        [u + w * .26, .017, z + d]], UP);
    }
  }
}

export function workingYard(b: CityMeshBuilder, lot: PeriodLot, fixtures?: CityFixture[]): void {
  apron(b, lot);
  chassisShadow(b, lot);
  for (const side of [-1, 1]) gate(b, side, lot.width / 2, side === lot.side);
  floodlights(b, -lot.side * 6.45, 1.35, false, fixtures);
  floodlights(b, lot.side * 6.45, 8.6, true, fixtures);
}

/** Same local transform for the chassis, tyre shadows and lamp lenses. */
export function yardMachine(lot: PeriodLot) {
  if (lot.workingYard === 'truck') {
    const turn = .19 + (lot.seed % 3) * .136;
    return { x: -.75 * lot.side, y: 0, z: 5.22, yaw: Math.PI/2 - turn * lot.side };
  }
  return { x: 0, y: 0, z: 4.1, yaw: -.2 * lot.side + (lot.side < 0 ? Math.PI : 0) };
}

function chassisShadow(b: CityMeshBuilder, lot: PeriodLot) {
  const vehicle = yardMachine(lot);
  const c = Math.cos(vehicle.yaw), s = Math.sin(vehicle.yaw);
  const local = (x: number, y: number, z: number): Vec3 =>
    [vehicle.x + x*c + z*s, y, vehicle.z - x*s + z*c];
  const truck = lot.workingYard === 'truck';
  const footprint = (mid: number, length: number, half: number) => {
    for (let i = 0; i < 3; ++i) {
      const y = .019 + .002*i, d = length - .18*i, w = half - .12*i;
      b.tint(['#41393e','#2b2832','#171921'][i]).face('metal',
        [local(-d,y,mid-w),local(-d,y,mid+w),local(d,y,mid+w),local(d,y,mid-w)], UP);
    }
  };
  if (truck) {
    footprint(0, 4.47, 1.37);
    for (const side of [-1, 1]) {
      b.beacon(...local(4.51,.947,.994*side), 3.74, 2.81, 1.17, .44);
      b.beacon(...local(4.33,2.886,.941*side), 2.1, .7, .16, .18);
    }
  } else {
    for (const side of [-1, 1]) footprint(1.92*side, 4.78, .61);
  }
}
