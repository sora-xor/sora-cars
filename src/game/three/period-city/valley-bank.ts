import { REAR_BRIDGE } from './valley-bridge';
import { paperLamp } from './town-eaves';
import { FLORA_KIND } from './flora';
import { PAPER_LIGHT, type CityMaterialKey, type CityMeshBuilder, type Vec3 } from './geometry';
import { hashInts, poseAt, seeded, type PeriodCityLayout } from './layout';

type Random = () => number;
type Point = (p: number, beyond: number, height: number) => Vec3;
const UP: Vec3 = [0, 1, 0];
const WATER = -7;

/** A sheared stone face, lit using its actual slope. The builder sets the winding. */
export function face(b: CityMeshBuilder, key: CityMaterialKey, points: readonly Vec3[], toward: Vec3 = UP): void {
  const a = points[0]!, c = points[1]!, d = points.at(-1)!;
  const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2];
  const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
  const norm = Math.hypot(x, y, z);
  if (norm < 1e-6) return;
  const sign = x * toward[0] + y * toward[1] + z * toward[2] < 0 ? -1 : 1;
  b.face(key, points, [x * sign / norm, y * sign / norm, z * sign / norm]);
}

/** Broken basalt with a dark waterline, fractured shoulder and a tilted cap. */
export function rock(b: CityMeshBuilder, centre: Vec3, radius: number, rise: number, moss: boolean, rand: Random,
  light = 1, model?: CityMeshBuilder['daiyaBoulder']): void {
  const n = radius > 1 ? 6 : 5, turn = rand() * 6.28, length = .65 + .68 * rand();
  if (model) {
    // Advance the seeded stream through the same shift, outline, palette
    // and face tints. Foam and all later boulders keep their positions.
    for (let i = 0; i < 3 + 5 * n; i++) rand();
    model(centre, radius, rise, turn, length);
    return;
  }
  const shift = radius * (rand() - .5) * .66;
  const low: Vec3[] = [], high: Vec3[] = [];
  const [x, y, z] = centre;
  const peak: Vec3 = [x + shift, y + rise, z - shift * .6];
  for (let i = 0; i < n; i++) {
    const a = turn + Math.PI * 2 * (i + rand() * .26) / n;
    const r = radius * (.83 + rand() * .36), dx = r * Math.sin(a), dz = length * r * Math.cos(a);
    low.push([x + dx, y - .57 * rise, z + dz]);
    high.push([x + dx * .73 + shift, y + rise * (.49 + rand() * .43), z + dz * .73 - shift * .6]);
  }
  const stone = rand() < .55 ? 0x958d91 : 0x797c8a, shade = light * (.61 + rand() * .76);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = low[i]!, c = low[j]!, d = high[j]!, e = high[i]!;
    b.colour.set(stone).multiplyScalar(shade * (.45 + rand() * .62));
    face(b, 'granite', [a, c, d, e], [a[0] - x, 0, a[2] - z]);
    b.colour.set(moss ? 0x94a352 : 0xb6b1b2).multiplyScalar(shade * (.72 + rand() * .76));
    face(b, 'granite', [e, d, peak]);
  }
}

// The water surface carries the sky. Short, interleaved facets above it catch the blue-green
// light of the shallow bed, then break into white fans around the rocks. All in road metres.
export function rapid(b: CityMeshBuilder, point: Point, p: number, x: number, width: number, length: number,
  drift: number, white: boolean, rand: Random, moonlight = false): void {
  const h = WATER + (white ? .105 : .025) + rand() * .052;
  const count = white ? 4 : 3;
  let a = point(p, x - width * .11, h), c = point(p, x + width * .11, h);
  for (let i = 1; i <= count; i++) {
    const t = i / count, pos = p - length * t;
    const ox = x + drift * Math.sin(t * 1.9) + width * (rand() - .5) * .49;
    const w = width * (.025 + Math.sin(t * Math.PI) * (.4 + rand() * .53));
    const crest = h + (white ? .21 : .055) * rand() * (1 - t);
    const d = point(pos, ox + w, crest), e = point(pos, ox - w, crest);
    if (moonlight) b.colour.setRGB(.014, .032, .066).multiplyScalar(.36 + 1.12 * rand());
    else if (white) b.colour.setRGB(.75, 1.49, 1.78).multiplyScalar(.6 + 1.45 * rand());
    else b.colour.setRGB(.012, .62, .67).multiplyScalar(.5 + 1.13 * rand());
    face(b, moonlight ? 'lamp' : 'metal', [a, c, d, e]);
    if (white && i < count) {
      if (moonlight) b.colour.setRGB(.056, .09, .15);
      else b.colour.setRGB(2.4, 3.1, 3.25);
      const edge = rand() < .5 ? e : d;
      face(b, moonlight ? 'lamp' : 'metal', [edge, point(pos, ox + w * 1.75, crest + .047), point(pos - .33, ox + w * 1.51, crest)]);
    }
    a = e; c = d;
  }
}

// Broken reflections below the inns share their night lighting and disappear at daybreak.
function shojiGlints(b: CityMeshBuilder, point: Point, p: number, rand: Random): void {
  for (let i = 0; i < 82; i++) {
    const x = 13 + rand() * 15;
    const z = p + (rand() - .5) * (x - 5);
    const w = .09 + rand() * .52, h = WATER + .1 + rand() * .04;
    b.colour.setRGB(.24, .084, .012).multiplyScalar((x - 10) / 20 * (.17 + rand() * rand() * 2.2));
    face(b, 'lamp', [point(z, x - w, h), point(z + .13, x, h),
      point(z - .03, x + w * 1.2, h + .018), point(z - .14 - rand() * .47, x - w * .8, h)]);
  }
}

/** A cross-section of the gorge in metres beyond the verge and above the local road. */
function bank(p: number, nikko: boolean): [number, number][] {
  const curl = Math.sin(p * .091) + .42 * Math.sin(p * .39);
  const ridge = Math.cos(p * .072 + .6) + .52 * Math.sin(p * .23);
  const rise = nikko ? .51 + .49 * Math.max(0, Math.min(1, (p + 58) / 66)) : .12;
  return [
    [.52, -.06], [1.25, -2.1], [2.3, -4.8], [4.6 + curl, -6.18], [6.7 + curl, -7.85],
    [29.7 + curl, -7.88], [31.3 + curl, -5.5 + .6 * ridge], [33.3 + .53 * curl, -2.1 + .47 * ridge],
    [37, -.4], [42.5, .62 + ridge], [50, (4.5 + ridge * 1.9) * rise], [63, (8.7 + ridge * 2.1) * rise],
    [75, (13.6 + 3.7 * ridge) * rise], [85, (18 + 3 * ridge) * rise],
  ];
}

/** Hakone's ryokan sit on the stone river wall. At a shallow viewing angle
 * the short end is often all that is visible, so the galleries turn the corner. */
function inn(b: CityMeshBuilder, position: Vec3, yaw: number, rand: Random): void {
  b.frame(...position, yaw);
  const bays = 5 + Math.floor(rand() * 6), w = bays * 1.11;
  const top = bays > 7 ? 9 : 6;
  const timber = '#402739', tile = '#605e8f';
  b.tint('#676286').box('stone', -w, w, -3.5, 0, 0, 7);
  b.tint('#a48676').box('wall', -w, w, 0, top, 0, 7);
  b.tint(tile).gableRoof('roof', -w, w, 0, 7, top, 2.25, 1.16);
  b.tint('#b9a598').gableEnds('wall', -w, w, 0, 7, top, 2.25);
  b.tint('#9587a2').box('metal', -w - 1.3, w + 1.3, top + 2.2, top + 2.45, 3.31, 3.69);
  for (const sign of [-1, 1] as const) {
    b.tint(timber).side('metal', (w + .1) * sign, 3.37, 3.63, top, top + 2.22, sign);
    b.side('metal', (w + .1) * sign, 1.3, 5.7, top + .71, top + .9, sign);
  }
  for (let floor = 0; floor < top; floor += 3) {
    const lo = floor + .45, hi = floor + 2.44;
    b.tint(timber).box('metal', -w - .71, w + .71, floor - .15, floor + .04, -1.1, 7, '');
    b.tint(tile).box('roof', -w - .94, w + .94, hi + .22, hi + .44, -1.28, 7.35, '');
    for (const sign of [-1, 1] as const) {
      for (let i = 0; i < 3; i++) {
        const z = .21 + 2.27 * i;
        b.colour.setRGB(1.56, .74, .24).multiplyScalar(rand() < .22 ? .018 : .23 + .55 * rand());
        b.paperLight(PAPER_LIGHT.shoji, () => b.side('lamp', (w + .07) * sign, z, z + 2.04, lo, hi, sign));
        b.tint(timber).side('metal', (w + .1) * sign, z + .97, z + 1.07, lo, hi, sign);
        b.side('metal', (w + .64) * sign, z - .18, z, floor, hi + .25, sign);
      }
      for (const y of [.38, .98]) b.side('metal', (w + .66) * sign, -1, 7, floor + y, floor + y + .1, sign);
    }
    for (let i = 0; i < bays; i++) {
      const x = i * 2.22 - w;
      b.colour.setRGB(1.66, .56 + rand() * .4, .175).multiplyScalar(rand() < .2 ? .014 : .32 + rand());
      b.paperLight(PAPER_LIGHT.shoji, () => b.front('lamp', x + .16, x + 2.06, lo, hi, -.07));
      b.tint(timber).front('metal', x + 1.06, x + 1.16, lo, hi, -.085);
      b.front('metal', x, x + .13, floor, hi + .28, -.96);
      for (let j = 1; j <= 4; j++) {
        const post = x + j * .444;
        b.front('metal', post, post + .065, floor, floor + .94, -.97);
      }
      if (floor === 0 && i % 2 === 0) {
        paperLamp(b, x + .44, hi + .22, -1.09, true, 1.22);
        b.beacon(x + .44, hi - .44, -1.1, 1.53, .053, .009, .63);
      }
    }
    b.tint(timber);
    for (const y of [.35, .93, 2.14]) b.front('metal', -w - .66, w + .66, floor + y, floor + y + .105, -1);
  }
  b.frame(0, 0, 0, 0);
}

/** River beside the approach to the inns. Both chunks evaluate the same profile at a seam.
 * Each stand of trees and set of rapids belongs to just one global four-metre station. */
export function valleyBank(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number,
  side: -1 | 1, start: number, end: number, nikko: boolean, summer = !!layout.course.storySummer): void {
  const lo = Math.max(start, from), hi = Math.min(end, to);
  if (hi <= lo) return;
  b.frame(0, 0, 0, 0);
  const spring = nikko && !summer;
  // Follow a fixed bearing where the distant ends of neighbouring road normals
  // would cross. On the outside of Nikkō’s hairpin the normals instead fan out.
  const bridge = side === 1 ? REAR_BRIDGE : 33;
  const bearing = poseAt(layout.course, side === 1 ? -39 : 33).heading;
  const bx = Math.cos(bearing), bz = Math.sin(bearing);
  const point: Point = (p, beyond, height) => {
    const pose = poseAt(layout.course, p), edge = side * (pose.width + Math.min(2, beyond));
    const offset = side * Math.max(0, beyond - 2);
    if (side === 1 && nikko && p < -39) {
      // Track the full bend through the bridge. Blend into the straight once past it.
      const sweep = Math.min(1, (-39 - p) / 13);
      const angle = bearing + sweep * (pose.heading - bearing);
      return [pose.x + edge * Math.cos(pose.heading) + offset * Math.cos(angle), pose.y + height,
        pose.z - edge * Math.sin(pose.heading) - offset * Math.sin(angle)];
    }
    return [pose.x + edge * Math.cos(pose.heading) + offset * bx, pose.y + height,
      pose.z - edge * Math.sin(pose.heading) - offset * bz];
  };
  const plant = (kind: number, xyz: Vec3, size: number, rgb: Vec3, rand: Random) => {
    b.plant(kind, ...xyz, rand() * Math.PI * 2, size, ...rgb, Math.floor(rand() * 8192));
  };
  for (let p = lo; p < hi;) {
    const q = Math.min(hi, (Math.floor(p / 2) + 1) * 2);
    const left = bank(p, nikko).map(([x, y]) => point(p, x, y));
    const right = bank(q, nikko).map(([x, y]) => point(q, x, y));
    const rand = seeded(hashInts(Math.floor(p / 2), side, 175));
    for (let i = 0; i < left.length - 1; i++) {
      const turf = i >= 8;
      b.colour.set(i < 2 ? 0x827b79 : turf ? (nikko || summer ? 0x728352 : 0x767199) : 0x818fb9);
      if (!nikko && i > 4) b.colour.multiplyScalar(1.85);
      b.colour.multiplyScalar(.72 + .56 * rand());
      const a = left[i]!, c = right[i]!, d = right[i + 1]!, e = left[i + 1]!;
      face(b, turf ? 'ground' : 'stone', [a, c, d]);
      b.colour.multiplyScalar(.82 + .29 * rand());
      face(b, turf ? 'ground' : 'stone', [a, d, e]);
    }
    b.colour.set(0xffffff);
    face(b, 'water', [point(p, 3, WATER), point(q, 3, WATER), point(q, 33, WATER), point(p, 33, WATER)]);
    p = q;
  }
  // Roll the outer end of each arm into a screen of boulders and trees.
  if (side === 1 ? lo === start : hi === end) {
    const boundary = side === 1 ? start : end;
    const rand = seeded(hashInts(boundary, side, 641));
    for (let x = 3; x < 44; x += 2.4) {
      const p = boundary + side * (1.5 + rand() * 3.4);
      rock(b, point(p, x, -4.5), Math.min(x - 1.4, 3.8 + rand()), 4.45 + rand() * 2.5, true, rand);
      if (x > 4) {
        const blossom = spring && rand() < .29;
        plant(blossom ? FLORA_KIND.sakura : FLORA_KIND.maple, point(p, x, -.71), .83 + rand() * .96,
          blossom ? [1.26, .75, .84] : [.26, .49, .14], rand);
      }
      plant(FLORA_KIND.bush, point(p + side * 1.5, x, -.36), 2.7 + rand(),
        spring ? [1.19, .48, .59] : [.19, .36, .17], rand);
    }
  }
  const inns = [-86, -61, -31, 10, 37, 61, 85, 116, 151, 178];
  if (!nikko) for (const p of inns) {
    if (p < lo || p >= hi) continue;
    const rand = seeded(hashInts(p, 692));
    inn(b, point(p, 36.8 + 2 * rand(), .26 + 1.34 * rand()), bearing + side * Math.PI / 2, rand);
    shojiGlints(b, point, p, rand);
  }
  for (let p = Math.ceil(lo / 4) * 4; p < hi; p += 4) {
    const rand = seeded(hashInts(p, side, 3709));
    const around = () => p + (rand() - .5) * 4;
    // Fractured retaining wall and jumbled rock ledges on both banks.
    for (const [x, y, r, height] of [[2.1, -5, 1.21, 2.74], [4.9, -7, 2.25, 1.94],
      [29.9, -7.4, 2.72, 3.15], [32.7, -5.4, 2.34, 3.73], [35.3, -2.9, 2.2, 2.55]] as const) {
      rock(b, point(around(), x + (rand() - .5) * r, y), r * (.76 + rand() * .56), height * (.67 + .62 * rand()), rand() < .47, rand);
    }
    for (let j = 0; j < 6; j++) {
      const x = (j < 3 ? 6.2 : 28.2) + (rand() - .5) * 4;
      rock(b, point(around(), x, WATER - .15), .31 + rand() * 1.14, .48 + rand() * .93, rand() < .22, rand);
    }
    for (let j = 0; j < 11; j++) {
      rapid(b, point, around() + 2, 6 + rand() * 23, .89 + rand() * 1.6, 2.5 + rand() * 5.4, rand() - .5, false, rand);
    }
    const riffle = Math.sin(p * .29) > -.3;
    for (let j = 0; j < (riffle ? 4 : 1); j++) {
      const x = 9 + rand() * 17, z = around(), r = .33 + rand() * 1.21;
      rock(b, point(z, x, WATER - .24), r, .42 + .74 * rand(), false, rand);
      for (const s of [-1, 1]) {
        rapid(b, point, z + r, x + s * r * .38, .24 + rand() * .37, 2.3 + rand() * 3.3, s * r, true, rand, !nikko);
        rapid(b, point, z - r, x + s * r, .09 + rand() * .19, 1.1 + rand() * 3.2, -s * r * .72, true, rand, !nikko);
      }
    }
    const clear = nikko && p >= -62 && p <= 53;
    // Low flowers at the coping leave the arch and the white water visible from a chase camera.
    if (!clear && rand() < .57) {
      plant(FLORA_KIND.bush, point(around(), 1.11, -.86), 1.14 + rand() * .78,
        summer ? [.2, .37, .05] : spring ? [1.35, .4, .59] : [.47, .29, .89], rand);
    }
    for (let j = 0; j < 4; j++) {
      const tint: Vec3 = !summer && j === 1 ? (spring ? [1.2, .53, .72] : [.92, .22, .018]) : [.29, .41, .12];
      const foot = 30 + j * 1.3;
      plant(FLORA_KIND.bush, point(around(), foot, -5.9 + j * 1.35), 2.7 + rand() * 2.9, tint, rand);
    }
    const byInn = !nikko && inns.some(at => Math.abs(at - p) < 11);
    // A four-metre step on the outer hairpin subtends up to 24 metres on the ridge.
    // Scatter extra groups along that arc so the cut stays wooded in the reverse shot.
    if (nikko && side === 1 && p < -44) {
      for (let j = 0; j < 14; j++) {
        const station = Math.max(start, around());
        const i = 8 + (j % 5), [x, y] = bank(station, true)[i]!;
        if (Math.abs(station - bridge) < 2.4 && i === 8) continue;
        // Break up the spring canopy. The cherry trees grow in small
        // stands along the water, with darker evergreens higher up.
        const blossom = spring && i < 10 && rand() < .32 + .26 * Math.cos(station * .32);
        const cedar = !blossom && i >= 10 && rand() < .46;
        const kind = blossom ? FLORA_KIND.sakura : cedar ? FLORA_KIND.cedar : FLORA_KIND.maple;
        const trunk = point(station, x + rand() * 4, y - 1.25);
        plant(kind, trunk, (cedar ? .47 : .81) + rand() * (cedar ? .48 : .69),
          blossom ? [1.12, .53 + rand() * .27, .77] : [.11, .33, .22], rand);
        plant(FLORA_KIND.bush, trunk, 3.6 + rand() * 3.6, [.15, .31, .11], rand);
      }
    }
    if (!byInn && Math.abs(p - bridge) > 4 && rand() < (nikko ? .82 : .61)) {
      plant(spring ? FLORA_KIND.sakura : FLORA_KIND.maple, point(around(), 34 + rand() * 4, -1.4),
        .54 + rand() * .79, summer ? [.14, .38, .07] : spring ? [1.19, .65 + rand() * .23, .85] : [.97, .08 + rand() * .41, .017], rand);
    }
    for (const i of [9, 10, 11, 12]) {
      if (rand() < (nikko ? .37 + .31 * Math.sin(p * .12 + i) : .93) || (byInn && i === 9)) continue;
      const station = around(), [x, y] = bank(station, nikko)[i]!;
      const conifer = nikko && side === -1 && rand() < .53 && i > 9;
      plant(conifer ? FLORA_KIND.cedar : FLORA_KIND.maple, point(station, x + rand() * 3, y - 1.08),
        (.52 + rand() * .64) * (nikko ? 1 : .7), nikko || summer ? [.16, .29, .17] : [.81, .34, .04], rand);
    }
  }
}
