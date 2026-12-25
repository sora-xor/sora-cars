import type { Color } from 'three';
import type { CityMeshBuilder, Vec3 } from './geometry';

/**
 * Cars built into landmark forecourts. These belong to the streamed block,
 * so a busy car park still shares one metal draw with its street furniture.
 * The wheels and the 4.48 x 1.72 m clearance are shared with parkedCar.
 */
export function parkedBody(b: CityMeshBuilder, cx: number, z0: number, body: Color, variant: number) {
  const wagon = variant % 5 === 2, tall = wagon || variant % 4 === 0;
  const top = tall ? 1.465 : 1.36, waist = tall ? .857 : .803;
  const rear = wagon ? .19 : tall ? .78 : .93, pillar = wagon ? .39 : tall ? 1.28 : 1.54;
  const screen = tall ? 2.82 : 2.67, sill = tall ? 3.36 : 3.4;
  const at = (x: number, y: number, z: number): Vec3 => [cx + x, y, z0 + z];
  const panel = (a: Vec3, c: Vec3, d: Vec3, e: Vec3, n: Vec3) => b.face('metal', [a, c, d, e], n);
  const paint = (gain = 1) => b.colour.copy(body).multiplyScalar(gain);
  const trim = variant % 3 === 1 ? '#3b3e41' : '#aba9a1';
  // Sill tucked under the doors, angled beltline, rolled bonnet and boot.
  b.tint('#191a1b').box('metal', cx - .71, cx + .71, .164, .37, z0 + .23, z0 + 4.17, 'bt');
  paint(.88);
  b.box('metal', cx - .813, cx + .813, .32, waist - .104, z0 + .056, z0 + 4.344, 'bt');
  for (const s of [-1, 1] as const) {
    const x = s * .813, inside = s * .76, edge = s * .624;
    paint(1.14);
    panel(at(x, waist - .104, .056), at(x, waist - .104, 4.344), at(inside, waist, 4.3),
      at(inside, waist, .1), [s * .89, .456, 0]);
    // A continuous rubbing strip sits below the latches on both doors.
    b.tint('#333337').side('metal', cx + s * .819, z0 + .18, z0 + 4.22, .456, .51, s);
    for (const z of [.99, 2.18]) {
      b.tint(trim).side('metal', cx + s * .819, z0 + z, z0 + z + .17, waist - .187, waist - .148, s);
    }
    b.tint('#353336').side('metal', cx + s * .821, z0 + 2.096, z0 + 2.112, .32, waist - .104, s);
    // The raked side glass and its painted pillars follow the same taper.
    const side = (a: number, c: number, u: number, v: number) =>
      panel(at(inside, waist, a), at(inside, waist, c), at(edge, top, v), at(edge, top, u), [s * .974, .226, 0]);
    paint();
    side(rear, rear + (wagon ? .1 : .27), pillar, pillar + (wagon ? .09 : .15));
    side(2.03, 2.14, 2.04, 2.15);
    side(sill - .105, sill, screen - .08, screen);
    b.tint('#29333d');
    side(rear + (wagon ? .1 : .27), 2.03, pillar + (wagon ? .09 : .15), 2.04);
    b.tint('#343e48');
    side(2.14, sill - .105, 2.15, screen - .08);
    b.tint(trim).side('metal', cx + s * .803, z0 + rear, z0 + sill, waist - .058, waist - .031, s);
    b.tint('#353639').box('metal', cx + s * .782 - .076, cx + s * .782 + .076, waist, waist + .091, z0 + 3, z0 + 3.12);
  }
  // The roof has a shallow crown to pick up the sky.
  paint(1.21);
  for (const s of [-1, 1]) panel(at(s * .624, top, pillar), at(0, top + .041, pillar),
    at(0, top + .041, screen), at(s * .624, top, screen), [s * .065, .998, 0]);
  for (const s of [-1, 1] as const) {
    const front = s === 1, z = front ? 4.344 : .056;
    const outer = z - s * .044, bottom = front ? sill : rear, roof = front ? screen : pillar;
    const end = (l: number, r: number, y: number, h: number, out: number, color: string) =>
      b.tint(color).front('metal', cx + l, cx + r, y, h, z0 + z + s * out, s);
    paint();
    panel(at(-.813, waist - .104, z), at(.813, waist - .104, z), at(.76, waist, outer), at(-.76, waist, outer), [0, .39, .92 * s]);
    b.flat('metal', cx - .76, cx + .76, z0 + Math.min(outer, bottom), z0 + Math.max(outer, bottom), waist);
    b.tint(front ? '#4a5564' : wagon ? '#252c34' : '#35404d');
    const lean = Math.atan2(Math.abs(roof - bottom), top - waist);
    panel(at(-.76, waist, bottom), at(.76, waist, bottom), at(.624, top, roof), at(-.624, top, roof),
      [0, Math.sin(lean), s * Math.cos(lean)]);
    paint();
    b.face('metal', [at(-.624, top, roof), at(0, top + .041, roof), at(.624, top, roof)], [0, 0, s]);
    const nose = z0 + z + s * .043;
    b.tint('#28292b').box('metal', cx - .858, cx + .858, .296, .451, nose - .052, nose + .052, 'b');
    end(-.82, .82, .396, .427, .096, trim);
    end(-.74, .74, .47, .683, .007, '#272728');
    for (const dir of [-1, 1]) {
      const u = dir * .587;
      end(u - .194, u + .194, .498, .665, .013, front ? '#d2d1c8' : '#9d2424');
      end(dir * .716 - .047, dir * .716 + .047, .498, .665, .018, '#c47831');
    }
    if (front) for (let i = 0; i < 3; i++) end(-.37, .37, .52 + i * .05, .534 + i * .05, .016, trim);
    end(-.165, .165, .474, .639, .022, '#d2d2c4');
    end(-.112, .112, .511, .561, .027, '#414c46');
  }
}
