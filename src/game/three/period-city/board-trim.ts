import type { CityMeshBuilder } from './geometry';

/** Folded steel around a painted flank advertisement. Work outside the
 * print, within the margins the surrounding windows leave for the frame. */
export function boardTrim(b: CityMeshBuilder, wall: number, from: number, to: number,
  bottom: number, top: number, gap = 0, stair?: readonly [number, number]): void {
  if (gap < .2 || (stair && from - .25 < stair[1] && to + .25 > stair[0])) return;
  const s = wall < 0 ? -1 : 1, keep = b.colour.clone();
  const box = (depth: number, z0: number, z1: number, y0: number, y1: number) =>
    b.box('metal', Math.min(wall, wall + s * depth), Math.max(wall, wall + s * depth), y0, y1, z0, z1, s > 0 ? 'l' : 'r');
  const rim = gap < .5 ? .074 : .105;
  // Painted channel, with a narrow zinc return catching the sky at either
  // end. The cap overhangs the uprights and sheds water past the picture.
  b.tint('#464949');
  box(rim, from - .125, from, bottom, top);
  box(rim, to, to + .125, bottom, top);
  box(rim, from - .125, to + .125, bottom - .11, bottom);
  box(rim, from - .125, to + .125, top, top + .085);
  b.tint('#aba797');
  box(rim + .021, from - .165, from - .125, bottom - .11, top + .085);
  box(rim + .021, to + .125, to + .165, bottom - .11, top + .085);
  box(gap < .5 ? .097 : .206, from - .2, to + .2, top + .085, top + .153);
  if (gap >= .5) {
    // Shallow anchor angle in an alley, service ledge on an open wall.
    // A run of bolted seats and triangular brackets supports its outer edge.
    const reach = gap >= 1.45 ? .64 : .23;
    const run = reach - .062, drop = .219, diagonal = Math.hypot(run, drop);
    const inner = wall + s * .062, outer = wall + s * reach, seat = bottom - .195;
    b.tint('#787d79');
    box(reach, from - .18, to + .18, bottom - .195, bottom - .11);
    const count = Math.ceil((to - from) / 2.4);
    for (let i = 0; i <= count; i++) {
      const z = from + .18 + (to - from - .36) * i / count;
      b.tint('#414347');
      box(.062, z - .078, z + .078, bottom - .432, bottom - .195);
      for (const direction of [-1, 1]) {
        const at = z + direction * .034;
        b.face('metal', [[inner, seat, at], [outer, seat, at], [inner, seat - drop, at]], [0, 0, direction]);
      }
      b.face('metal', [[inner, seat - drop, z - .034], [outer, seat, z - .034], [outer, seat, z + .034],
        [inner, seat - drop, z + .034]], [s * drop / diagonal, -run / diagonal, 0]);
      b.tint('#959587');
      box(reach + .019, z - .05, z + .05, bottom - .226, bottom - .195);
    }
  }
  b.colour.copy(keep);
}
