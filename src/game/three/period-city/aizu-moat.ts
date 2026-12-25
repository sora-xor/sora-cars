import type { CityMeshBuilder, Vec3 } from './geometry';
import { FLORA_KIND } from './flora';
import { hashInts, MOAT, seeded } from './layout';
import type { Section } from './open-ground';

/** Position along a curved bank, relative to the segment's datum at both ends. */
function bankSegment(a: Section, c: Section, left: Vec3, right: Vec3) {
  return (u: number, h: number, d: number): Vec3 => [
    left[0] + (right[0] - left[0]) * u + (a.cx + (c.cx - a.cx) * u) * d,
    left[1] + (right[1] - left[1]) * u + h,
    left[2] + (right[2] - left[2]) * u + (a.cz + (c.cz - a.cz) * u) * d,
  ];
}

/** Tsuruga-jō and Uchibori's ishigaki. Interpolate along both ends of the sloping
 * rampart, so even on a bend the granite follows the backing wall. */
export function castleStones(b: CityMeshBuilder, a: Section, c: Section, topA: Vec3, topC: Vec3, water: number,
  side: 'tsuruga' | 'return' | 'uchibori'): void {
  const rear = side === 'return';
  const random = seeded(hashInts(a.p, 1868)), height = MOAT.top - water;
  const slope = rear ? 0 : MOAT.batter / (MOAT.top - MOAT.level + .2);
  const scale = rear ? -1 : 1 / Math.hypot(1, slope);
  const front: Vec3 = [-a.cx * scale, slope * scale, -a.cz * scale];
  const bank = bankSegment(a, c, topA, topC);
  const point = (t: number, down: number, relief: number) =>
    bank(t, -down, rear ? relief : -down * slope - relief);
  // Larger footing stones at the waterline. Alternate the joints and
  // taper the blocks a little so each course locks into the one below.
  const courses = [0, .49, 1.23, 2.04, 2.92, 3.86, 4.86, 5.93, height + .15];
  for (let row = 0; row < courses.length - 1; row++) {
    const upper = courses[row]! + .013, lower = courses[row + 1]! - .014;
    const count = (row < 4 ? 4 : 3) - row % 2;
    let left = 0, skew = 0;
    for (let i = 1; i <= count; i++) {
      const right = i === count ? 1 : (i + .48 * (random() - .5)) / count;
      const tilt = i === count ? 0 : .055 * (random() - .5);
      const depth = .065 + .136 * random();
      const l = point(left + .004, upper, depth), r = point(right - .004, upper, depth);
      const lb = point(left + skew + .004, lower, depth), rb = point(right + tilt - .004, lower, depth);
      // A cool sky glancing off the wet stone, amber close to the lanterns.
      const p = a.p + (c.p - a.p) * (left + right) * .5;
      const warm = rear ? 0 : 1 / (1 + .19 * (p - 16 * Math.round(p / 16)) ** 2 + .18 * upper ** 2);
      const value = (.17 + .32 * random()) * (1 - .042 * upper);
      b.colour.setRGB(value + .92 * warm, .95 * value + .33 * warm, 1.18 * value + .067 * warm);
      // The east rampart at Tokyo stays in the pines' shadow past daybreak.
      if (side === 'uchibori') {
        b.colour.multiplyScalar(.47 + .18 * Math.sin(p * .07));
        b.colour.b *= .76;
      }
      b.face('granite', [lb, rb, r, l], front);
      b.face('granite', [l, r, point(right, upper, 0), point(left, upper, 0)], [0, 1, 0]);
      // At racing height the eye sees the returns almost end-on.
      // Close the sides of the projecting blocks with recessed, darker stone.
      if (!rear) {
        b.colour.multiplyScalar(.58);
        const start: Vec3 = [-a.cz, 0, a.cx];
        b.face('granite', [point(left + skew, lower, 0), lb, l, point(left, upper, 0)], start);
        b.face('granite', [rb, point(right + tilt, lower, 0), point(right, upper, 0), r], [-start[0], 0, -start[2]]);
      }
      left = right; skew = tilt;
    }
  }
}

/** Clumps of red and golden maples rise behind the tiled parapet.
 * Leave a clearing at the turret and breaks between the groups. */
export function castleMaples(b: CityMeshBuilder, s: Section, base: Vec3, depth: number, centre: number, summer: boolean): void {
  const random = seeded(hashInts(s.p, 1912));
  if (depth < 9 || Math.abs(s.p - centre) < 12 || Math.sin(s.p * .073) + random() < -.15) return;
  b.frame(base[0], base[1], base[2], Math.atan2(s.cx, s.cz));
  const gold = !summer && Math.sin(s.p * .21) + random() > 1.19;
  b.plant(gold ? FLORA_KIND.beech : FLORA_KIND.maple, 0, -.16, 4.5 + random() * Math.min(8, depth - 8),
    random() * Math.PI * 2, .94 + random() * .48, summer ? .18 : 1.12,
    summer ? .42 : .11 + random() ** 2 * .51, .041, Math.floor(random() * 1000));
  b.frame(0, 0, 0, 0);
}

/** Alternating semicircular roof tiles and dark mortar along the crest.
 * Pin both ends to the same eave even on a sloping bend. */
export function castleTiles(b: CityMeshBuilder, a: Section, c: Section, left: Vec3, right: Vec3): void {
  const count = Math.max(1, Math.round(Math.hypot(right[0] - left[0], right[2] - left[2]) / .33));
  const point = bankSegment(a, c, left, right);
  const front: Vec3 = [-a.cx, 0, -a.cz];
  const up: Vec3 = [-a.cx * .5, .866, -a.cz * .5];
  for (let i = 0; i < count; i++) {
    const l = (i + .18) / count, r = (i + .82) / count, mid = (i + .5) / count;
    const p = point(l, 0, -.056), q = point(r, 0, -.056), cap = point(mid, .114, -.056);
    const peak = point(mid, .51, .70);
    b.tint('#4a4867').face('roof', [p, cap, peak, point(l, .39, .70)], up);
    b.tint('#77748b').face('roof', [cap, q, point(r, .39, .70), peak], up);
    b.tint('#282035').face('roof', [p, q, cap], front);
    b.tint('#787286').face('granite', [point(l, -.12, -.056), point(r, -.12, -.056), q, p], front);
  }
}

/** Two stone courses below the near rail and a broad cap that catches
 * the roadside lights. Continue the gleam around the iron stanchions. */
export function moatCoping(b: CityMeshBuilder, a: Section, c: Section, left: Vec3, right: Vec3): void {
  const point = bankSegment(a, c, left, right);
  const front: Vec3 = [-a.cx, 0, -a.cz], up: Vec3 = [0, 1, 0];
  const random = seeded(hashInts(a.p, 1991));
  for (let row = 0; row < 2; row++) {
    const count = 5 - row, bottom = row * .25;
    for (let i = 0; i < count; i++) {
      const l = i / count + .003, r = (i + 1) / count - .003, d = -.04 - random() * .05;
      const offset = a.p + (c.p - a.p) * (l + r) * .5;
      const sun = 1 / (1 + .21 * (offset - 16 * Math.round(offset / 16)) ** 2);
      const v = .21 + .24 * random();
      b.colour.setRGB(v + 1.42 * sun, .86 * v + .58 * sun, v + .061 * sun);
      b.face('granite', [point(l, bottom, d), point(r, bottom, d),
        point(r, bottom + .241, d), point(l, bottom + .241, d)], front);
      if (row) {
        b.colour.setRGB(.87 + sun, .53 + .28 * sun, .27);
        b.face('granite', [point(l, .48, -.12), point(r, .48, -.12), point(r, .6, -.12), point(l, .6, -.12)], front);
        b.face('granite', [point(l, .6, -.12), point(r, .6, -.12), point(r, .6, .36), point(l, .6, .36)], up);
      }
    }
  }
  // Bronze rails catch a narrow edge light above the low stonework.
  for (const h of [.8, 1.04]) {
    b.tint('#735040').face('metal', [point(0, h - .055, .094), point(1, h - .055, .094),
      point(1, h, .094), point(0, h, .094)], front);
    b.tint('#f9bd77').face('granite', [point(0, h, .094), point(1, h, .094), point(1, h, .21), point(0, h, .21)], up);
  }
  b.frame(left[0], left[1], left[2], Math.atan2(a.cx, a.cz));
  b.tint('#834d32').box('metal', -.076, .076, .59, 1.08, .074, .226, 'b');
  b.tint('#edb865').box('granite', -.106, .106, 1.06, 1.14, .044, .256, 'b');
  b.frame(0, 0, 0, 0);
}
