import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { hashInts, seeded, type PeriodSide } from './layout';
import { isRealPicture } from '../graphics';
import { photoCourse } from '../real/photo-course';

type Point = (t: number, offset: number, height: number) => Vec3;
const UP: Vec3 = [0, 1, 0];

/** An irregular face on each block with a chipped edge deep enough to
 * interrupt the highlight. Alternate the headers on successive courses. */
export function graniteCourse(b: CityMeshBuilder, a: Vec3, c: Vec3, d: Vec3, e: Vec3,
  p: number, side: PeriodSide) {
  const rand = seeded(hashInts(p, side, 272));
  const face = (t: number, h: number, depth: number): Vec3 => {
    const f = c[1] - a[1] + ((e[1] - d[1]) - (c[1] - a[1])) * t;
    const x = a[0] + (d[0] - a[0]) * t, z = d[2] * t;
    const rise = Math.max(0, 1 - h / f);
    return [x + ((c[0] - a[0]) + ((e[0] - d[0]) - (c[0] - a[0])) * t) * rise - side * depth,
      a[1] + (d[1] - a[1]) * t + f * rise, z + (e[2] - d[2]) * t * rise];
  };
  const h = .414;
  for (let j = 0; j * h < Math.max(c[1] - a[1], e[1] - d[1]) - .32; j++) {
    const start = j * h + .009, end = start + h - .018;
    const count = j % 2 ? 4 : 5;
    let lo = 0;
    for (let i = 0; i < count; i++) {
      const hi = i === count - 1 ? 1 : (i + 1 + .32 * (rand() - .5)) / count;
      const t0 = lo + .002, t1 = hi - .002, depth = .035 + .083 * rand();
      const tone = .3 + rand() * .3;
      const l = face(t0, start, depth), r = face(t1, start, depth);
      const lb = face(t0, end, depth), rb = face(t1, end, depth);
      // Its own grey only: the lamps light it (real/dressed-granite.ts).
      b.colour.setRGB(tone * 1.03, tone, tone * .95).multiplyScalar(.7 + .3 * rand());
      b.face('granite', [lb, rb, r, l], [-side * .985, .165, 0]);
      b.face('granite', [l, r, face(t1, start, 0), face(t0, start, 0)], UP);
      b.tint('#4d4a47').face('stone', [face(t0, end, 0), lb, l, face(t0, start, 0)], [0, 0, -1]);
      lo = hi;
    }
  }
}

/** The lower two rows of the Cycles bake hold four-leaf whorls and
 * branches. Bend the two halves of the upper cells towards the stem
 * so a head keeps its round profile when seen from the next bend. */
export function hakoneSpray(b: CityMeshBuilder, root: Vec3, tile: number, yaw: number, roll: number, r: number) {
  const [x, y, z] = root, saved = b.print;
  const u = (tile % 2) * .5, v = Math.floor(tile / 2) * .25;
  const c = Math.cos(yaw), s = Math.sin(yaw), a = Math.cos(roll), h = Math.sin(roll);
  const corner = (t: number, y0: number): Vec3 => {
    const side = r * (a * t - h * y0), depth = tile >= 4 ? .42 * r * Math.abs(t) : 0;
    return [x + c * side - s * depth, y + r * (h * t + a * y0), z + s * side + c * depth];
  };
  const step = tile >= 4 ? 1 : 2;
  for (let i = -1; i < 1; i += step) {
    b.print = [u + .25 * (i + 1), v, u + .25 * (i + step + 1), v + .25];
    b.face('ajisai', [corner(i, -1), corner(i + step, -1), corner(i + step, 1), corner(i, 1)], [s, 0, -c]);
  }
  b.print = saved;
}

/** Blue-purple mopheads on the shaded bank, warmed by the nearest street
 * lamp. The heads face out along their own stems, never at the camera.
 *
 * The photographed Hakone has snow on its verges, and nothing blooms blue beside snow. There the same shrub is a winter
 * one: the heads have dried to brown paper on their stems, somewhat shrunken, over a few browned leaves. */
export function hydrangea(b: CityMeshBuilder, root: Vec3, side: PeriodSide, lamp: number, seed: number) {
  const winter = isRealPicture() && photoCourse.value > .5;
  const rand = seeded(seed), size = 1.26 + rand() * .67;
  const [x, y, z] = root;
  b.plant(FLORA_KIND.bush, x, y, z, rand() * 6.28, size, .16, .37, .24, seed);
  const violet = rand() ** 2;
  for (let i = 0; i < 10; i++) {
    const angle = i * 2.4, reach = size * (.16 + Math.sqrt(i / 10) * .33);
    const dx = -side * Math.cos(angle) * reach, dz = Math.sin(angle) * reach;
    const u = x + dx, v = y + size * (.81 - .044 * i + .14 * rand()), w = z + dz;
    const warm = 1 / (1 + .069 * (lamp - dz) ** 2);
    const r = .095 + rand() * .075;
    const yaw = -side * (.46 + rand() * .67);
    const brightness = (.87 + rand() * .82) * (1 - .029 * i);
    // Tie each flower to the body of its shrub, even where we can see
    // through to the dark wall behind it. Stems taper into the florets.
    const bx = u - .4 * dx, by = y + .24 * size, bz = w - .4 * dz;
    b.tint('#58613a').face('metal', [[bx - .009, by, bz - side * .01],
      [bx + .009, by, bz + side * .01], [u, v, w]], [-side * .7, 0, -.71]);
    // The sheet paints lavender petals and green leaves: these dyes divide that out, and leave the lamp's own level.
    const level = (.045 + .36 * warm) * brightness;
    if (i < 3 && !winter) {
      b.colour.setRGB(.11 + .29 * warm, .27 + .21 * warm, .14).multiplyScalar(brightness);
      hakoneSpray(b, [(bx + u) * .5, (by + v) * .5, (bz + w) * .5], 2 + i % 2, yaw, angle * .3 - .7, .36);
    }
    for (const dir of [-1, 1]) {
      b.colour.setRGB(.14 + .68 * warm, .32 + .46 * warm, .19 + .036 * warm)
        .multiplyScalar(brightness * (dir > 0 ? .92 : .57));
      if (winter) b.colour.setRGB(1.5, .74, .42).multiplyScalar(level);
      const leaf = [[u - dx * .09 + dir * r * .42, v - r * (1.19 + .81 * rand()), w - dz * .09 + dir * r * .31],
        rand() < .5 ? 0 : 1, yaw + dir * .55, -dir * (.36 + rand() * .95), .157 + rand() * .117] as const;
      if (!winter || (i + (dir > 0 ? 1 : 0)) % 3 === 0) hakoneSpray(b, leaf[0] as Vec3, leaf[1], leaf[2], leaf[3], leaf[4]);
    }
    b.colour.setRGB(.107 + violet * .31 + warm * .345, .147 + warm * .153, .42 - warm * .055)
      .multiplyScalar(brightness);
    if (winter) b.colour.setRGB(1.1 - .24 * violet, .74 - .2 * violet, .25 - .06 * violet).multiplyScalar(level);
    hakoneSpray(b, [u, v, w], 4 + Math.floor(rand() * 4), yaw, rand() * .96 - .48, winter ? r * .84 : r);
  }
}

/** Tilted blocks break the hillside above and in front of the retaining
 * wall. Their chipped upper faces catch the sky, darker joints hold moss. */
function outcrop(b: CityMeshBuilder, point: Point, edge: number, lamp: number, p: number, rise: number) {
  const rand = seeded(hashInts(5371, p));
  for (let k = 0; k < 5; k++) {
    const back = k < 3, t = back ? (k + .42 * rand() + .24) / 3 : .23 + .47 * (k - 3);
    const [x, y, z] = point(t, back ? edge + .46 : edge - .81, 0);
    const h = (back ? 1.44 + rise * (1.92 + 2.36 * rand()) : .46 + rand() * 1.45);
    const radius = .69 + .54 * rand(), lean = (rand() - .5) * .66;
    const pool = 1 / (1 + .072 * (4 * t - lamp) ** 2);
    const angle = rand() * Math.PI;
    const ring = (i: number, a: number): Vec3 => {
      const u = Math.cos(a), w = Math.sin(a), r = radius * (.8 + .28 * rand());
      if (!i) return [x + u * r, y - .56, z + w * r];
      const level = i === 1 ? .48 + .25 * rand() : .87 + .17 * rand();
      const reach = r * (i === 1 ? 1.06 : .76);
      return [x + .22 * level + u * reach, y + h * level, z + w * reach + level * lean];
    };
    const n = 6, step = Math.PI * 2 / n;
    const layers = [0, 1, 2].map(i => Array.from({ length: n }, (_, j) => ring(i, angle + j * step)));
    const peak: Vec3 = [x + .23, y + h * 1.09, z + lean];
    for (let j = 0; j < n; j++) {
      const next = (j + 1) % n, a = angle + step * (j + .5);
      const u = Math.cos(a), w = Math.sin(a);
      const shade = .46 + .69 * rand();
      for (let i = 0; i < 2; i++) {
        const lo = layers[i], hi = layers[i + 1];
        b.colour.setRGB(.4, .39, .375).multiplyScalar(shade * (i ? 1 : .67));
        const normal: Vec3 = [u, i ? .17 : -.09, w];
        b.face('granite', [lo[j], lo[next], hi[next]], normal);
        b.colour.multiplyScalar(.59 + rand() * .49);
        b.face('granite', [lo[j], hi[next], hi[j]], normal);
      }
      b.colour.setRGB(.2, .25, .1).multiplyScalar(shade);
      const a0 = layers[2][j], a1 = layers[2][next];
      b.face('granite', [a0, a1, peak], [u * .45, .9, w * .45]);
      // The fronds droop over the rim. Keep the paired leaflets on the
      // road-facing side and use the same random sequence for each rock.
      for (let i = 0; i < 4; i++) {
        const t = rand(), len = .13 + rand() * .41;
        const tip: Vec3 = [a0[0] + t * (a1[0] - a0[0]), a0[1] + t * (a1[1] - a0[1]), a0[2] + t * (a1[2] - a0[2])];
        const leaf = (r: number, s: number, h: number): Vec3 =>
          [tip[0] + r * u - s * w, tip[1] + h, tip[2] + r * w + s * u];
        const light = .26 + rand(), sway = .21 - rand() * .42;
        if (u > .35 || i > 1) continue;
        b.colour.setRGB(.125 + .42 * pool, .25 + .19 * pool, .14).multiplyScalar(light);
        hakoneSpray(b, leaf(.21, sway * .5, -.34 * len), i + 2,
          Math.atan2(u, -w), Math.PI + sway * 2.7, .17 + len * .47);
      }
    }
  }
}

/** Patch sizes vary independently on the two banks. The uphill rock
 * exposures and the flowering gullies trade places over several bends. */
export function forestUnderstory(b: CityMeshBuilder, point: Point, edge: number, lamp: number, p: number, side: PeriodSide) {
  const rise = Math.sin(p * .028) * .48 + Math.sin(p * .055 - 1) * .23 + .29;
  if (side > 0 && rise > .38) outcrop(b, point, edge, lamp, p, rise);
  const bank = Math.floor((p + side * 13) / 28);
  const rand = seeded(hashInts(p, side, 5937));
  const blooming = (p > 1740 && p < 2200) || hashInts(bank, side, 571) % 10 < 5;
  if (!blooming || (side > 0 && rise > .63)) return;
  for (const t of [.25, .75]) {
    if (rand() < .17) continue;
    const root = point(t, 3.25 + rand() * .63, .01);
    hydrangea(b, root, side, lamp - 4 * t, hashInts(p + 4 * t, side, 832));
  }
}
