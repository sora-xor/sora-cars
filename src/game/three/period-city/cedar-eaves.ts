import type { CityMeshBuilder } from './geometry';
import { innTransom } from './komorebi';
import { hashInts, type PeriodLot } from './layout';
import { paintedQuad } from './painted-shops';

/**
 * Street-facing pent roofs of the timber shops. The camera looks up into
 * the eaves. Set the lining back above the exposed rafters and leave deep
 * shade behind the fascia. The lower edges pick up light from the rooms.
 * Everything fits the same 22 cm below the tiles as the old solid soffit.
 */
export function cedarEaves(b: CityMeshBuilder, width: number, y: number, z: number, ground: boolean): void {
  const half = width / 2 + .1, seed = hashInts(Math.round(width * 100), Math.round(y * 100));
  const edge = z + .052, seat = z + .165, top = y - .104, foot = y - .22;
  // The dark boards on the street face wrap a projecting beam. Sitting
  // behind that beam, the tongues of the lining disappear into its shadow.
  b.tint('#3e2521').box('metal', -half, half, y - .194, y - .08, edge, seat, 'ft');
  b.tint('#45282a').box('metal', -half, half, y - .195, y - .08, -.17, 0, 'kt');
  b.tint('#3a2424').flat('metal', -half, half, seat, seat + .105, top, -1);
  // Copper drip edge. Its lower bevel picks up a thin line of warm light.
  b.colour.setRGB(.138, .054, .019);
  b.face('lamp', [[-half, top, z], [half, top, z], [half, y - .09, z - .028], [-half, y - .09, z - .028]],
    [0, -.894, -.447]);
  // The cords of the paper lanterns attach to this rail between the rafters.
  if (ground) b.tint('#4c3028').box('metal', -half, half, y - .212, top, z + .29, z + .53, 't');
  const panels = Math.max(1, Math.round(width / 2.48));
  const lip = seat + .105;
  for (let i = 0; i < panels; i++) {
    const left = -half + i * 2 * half / panels, right = left + 2 * half / panels;
    const colour = hashInts(seed, i, 33);
    const offset = .04 + (colour % 13) * .015;
    // Run the planks along the building, across the projecting timbers.
    paintedQuad(b, 'timber', [[left, top, lip], [left, top, -.17], [right, top, -.17], [right, top, lip]],
      [0, -1, 0], .81 + .044 * ((colour >>> 4) % 9), [offset, .16, offset + .71, .89]);
  }
  const count = Math.max(1, Math.round(width / (ground ? .49 : .59)));
  for (let i = 0; i <= count; i++) {
    const x = width * (i / count - .5);
    const major = i % 4 === 0 || i === count;
    const grain = hashInts(seed, i, 73), r = major ? .071 : .046;
    b.colour.setRGB(.047, .016, .005).multiplyScalar(.57 + (grain % 79) / 100);
    b.flat('lamp', x - r, x + r, edge, -.17, foot, -1);
    // Worn end grain under the drip edge. Tilt the cut back into the
    // fascia so the wash of light is also visible from below.
    b.colour.setRGB(.108, .035, .012).multiplyScalar(.37 + ((grain >>> 9) % 93) / 100);
    b.face('lamp', [[x - r, foot, edge], [x + r, foot, edge], [x + r, top, z], [x - r, top, z]], [0, -.409, -.913]);
    for (const side of [-1, 1] as const) {
      const a = x + side * r;
      b.tint('#613628').face('metal', [[a, foot, edge], [a, top, z], [a, top, -.17], [a, foot, -.17]], [side, 0, 0]);
    }
    // Raised iron straps on the fascia above the principal timbers.
    if (major) b.tint('#4b4548').box('metal', x - .046, x + .046, y - .09, y + .08, z - .028, z, 'ktb');
  }
}

/** The sliding doors behind the gallery bring out the two inside edges of
 * each upright. Reuse the three exposed faces per baluster, with a wider
 * post and bronze cap at the join between rooms. Leave the inside clear
 * of the planters and seats. */
export function innRailing(b: CityMeshBuilder, lot: PeriodLot, floor: number, y: number, bays: number, deep: number, dining: boolean): void {
  innTransom(b, lot, floor, y, bays, deep);
  const half = lot.width / 2, pitch = lot.width / bays;
  const count = Math.max(2, Math.round(pitch / (dining ? .32 : .227)));
  const front = -deep, start = -half + .07, step = (lot.width - .14) / (bays * count);
  const seed = hashInts(lot.seed, floor, 86);
  if (!dining) for (let i = 0; i < bays; i++) {
    const a = start + i * step * count, c = a + step * count;
    const gain = .56 + (hashInts(seed, i, 113) % 67) / 100;
    b.colour.setRGB(.26, .092, .023).multiplyScalar(gain);
    b.face('lamp', [[a, y + .918, front - .014], [c, y + .918, front - .014],
      [c, y + .95, front], [a, y + .95, front]], [0, .401, -.916]);
  }
  for (let i = 0; i <= bays * count; i++) {
    const x = start + step * i, major = i % count === 0;
    const grain = hashInts(seed, i, 101), width = major ? .045 : .025;
    const edge = front + (major ? .008 : .027), back = front + (major ? .096 : .071);
    const lo = major ? y : y + .14, hi = y + .86;
    b.tint('#63382b').colour.multiplyScalar(.65 + (grain % 72) / 100);
    b.front('metal', x - width, x + width, lo, hi, edge);
    const light = .63 + ((grain >>> 7) % 64) / 100;
    // Sides facing a room catch the strongest reflected light. Keep
    // the outside of the last post on either end in the shade.
    for (const side of [-1, 1] as const) {
      const outer = side < 0 ? i === 0 : i === bays * count;
      b.colour.setRGB(.089, .033, .012).multiplyScalar(outer ? .15 : light);
      b.side('lamp', x + side * width, edge, back, lo, hi, side);
    }
    if (major) {
      b.tint('#4b3930').box('metal', x - .061, x + .061, y + .95, y + 1.012, front - .011, front + .111, 'b');
    }
  }
}
