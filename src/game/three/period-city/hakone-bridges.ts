import { isRealPicture } from '../graphics';
import { weathered } from '../real/cast-concrete';
import { span, type Section } from './bridge-section';
import { FLORA_KIND } from './flora';
import { PAPER_LIGHT, ROUND_LAMP, type CityMeshBuilder, type Vec3 } from './geometry';
import { poseAt, seeded, type PeriodCityLayout, type PeriodCityPose, type PeriodCrossing } from './layout';
import { roadPlantingClear } from './planting';
import { siteBoard } from './signs';
import { face, rock } from './valley-bank';
import { riverSection } from './yumoto-river';

const SIDES = [-1, 1] as const;
const CONCRETE = '#c3bdb0', EDGE = '#dfd7c5', SOOT = '#817c71', BRONZE = '#594e3f';
/** A neutral grey in the ground material is asphalt on the photographed courses (real/worn-asphalt.ts). */
const TARMAC = '#6f6e70';

/** Work from each actual kerb. Even the inside of a tight bend must clear the full width of the pavement. */
function at(a: PeriodCityPose, x: number, y: number): Vec3 {
  return [a.x + Math.cos(a.heading) * x, a.y + y, a.z - Math.sin(a.heading) * x];
}

function frame(b: CityMeshBuilder, a: PeriodCityPose, x: number): void {
  const [wx, wy, wz] = at(a, x, 0);
  b.frame(wx, wy, wz, a.heading);
}

function opal(b: CityMeshBuilder, y: number): void {
  b.tint(BRONZE).cylinder('metal', 0, y - .08, 0, .22, .2);
  const saved = b.animation;
  b.animation = [ROUND_LAMP, 0];
  b.colour.setRGB(2.35, 1.74, 1.03);
  const point = (i: number, j: number): Vec3 => {
    const a = i * Math.PI / 5, h = j * Math.PI / 7, r = .38 * Math.cos(h);
    return [r * Math.cos(a), y + .41 + .38 * Math.sin(h), r * Math.sin(a)];
  };
  for (let i = 0; i < 10; i++) {
    for (let j = -3; j < 3; j++) {
      const n = point(i + .5, j + .5);
      face(b, 'lamp', [point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)], [n[0], n[1] - y - .41, n[2]]);
    }
  }
  b.animation = saved;
  b.tint(BRONZE).cylinder('metal', 0, y + .768, 0, .126, .058);
  b.beacon(0, y + .41, 0, 2.1, 1.55, .8, .92);
}

function lantern(b: CityMeshBuilder, y: number): void {
  b.tint(BRONZE).box('metal', -.33, .33, y, y + .11, -.33, .33);
  b.colour.setRGB(2.35, 1.55, .76);
  // Four opal panes round one bulb: shaded from the bulb to the rails like the street's other paper lamps.
  b.paperLight(PAPER_LIGHT.andon, () => b.box('lamp', -.26, .26, y + .11, y + .8, -.26, .26));
  b.tint(BRONZE);
  for (const x of [-.26, .26]) for (const z of [-.26, .26])
    b.box('metal', x - .035, x + .035, y + .1, y + .82, z - .035, z + .035);
  b.box('metal', -.3, .3, y + .62, y + .66, -.3, .3);
  b.box('metal', -.43, .43, y + .79, y + .87, -.43, .43, '');
  for (const side of SIDES) for (const axis of [true, false]) {
    const corner = (x: number): Vec3 => [axis ? x : .43 * side, y + .87, axis ? .43 * side : x];
    face(b, 'metal', [corner(-.43), corner(.43), [0, y + 1.14, 0]]);
  }
  b.cylinder('metal', 0, y + 1.08, 0, .06, .19, 6);
  b.beacon(0, y + .44, 0, 2.1, 1.4, .69, .84);
}

/** The two original pier-head designs. The lit opal globe belongs only to Asahi. */
function endPost(b: CityMeshBuilder, a: PeriodCityPose, x: number, end: -1 | 1, asahi: boolean): void {
  frame(b, a, x);
  const h = asahi ? 2.8 : 2.35;
  b.tint(SOOT).box('granite', -.72, .72, -.48, .48, -.78, .78);
  weathered(b, EDGE).box('wall', -.66, .66, .48, .61, -.72, .72);
  weathered(b, CONCRETE).box('floodlit', -.53, .53, .61, h, -.61, .61);
  for (const side of SIDES) {
    weathered(b, EDGE).box('wall', side * .5 - .082, side * .5 + .082, .61, h, -.67, .67);
    if (asahi) for (const offset of [-.28, 0, .28])
      b.tint(SOOT).box('wall', side * .53 - .024, side * .53 + .024, .82, h - .15, offset - .056, offset + .056);
  }
  const centre = h * .62;
  b.tint('#ab9068').box('metal', -.49, .49, centre - .23, centre + .23, -.69, .69);
  const previous = b.print;
  const [u, v, u1, v1] = siteBoard(asahi ? 'asahiBashi' : 'chitoseBashi');
  const inset = (u1 - u) * (asahi ? .21 : .13);
  b.print = [u + inset, v, u1 - inset, v1];
  b.tint('#fff2db').front('sign', -.45, .45, centre - .193, centre + .193, end * .696, end);
  b.print = previous;
  b.tint(SOOT).box('granite', -.62, .62, h - .08, h + .075, -.73, .73, '');
  weathered(b, EDGE).box('wall', -.68, .68, h + .075, h + .22, -.78, .78, '');
  weathered(b, CONCRETE).box('wall', -.48, .48, h + .22, h + .36, -.54, .54);
  if (asahi) opal(b, h + .36);
  else lantern(b, h + .36);
  b.wallLamp(-Math.sign(x) * .92, h + .45, 0, .88, a.p);
  b.frame(0, 0, 0, 0);
}

/** Granite-faced abutments and bearing shelves, stepped down past the waterline. */
function abutment(b: CityMeshBuilder, a: PeriodCityPose, end: number, left: number, right: number): void {
  frame(b, a, 0);
  const wall = (colour: string, bottom: number, top: number, inset: number, z: number) => {
    b.tint(colour).box('granite', left + inset, right - inset, bottom, top, end < 0 ? -5 : z, end < 0 ? -z : 5, '');
  };
  wall('#736f68', -11, -5.6, -.3, -.45);
  wall('#716d68', -5.6, -1.27, 0, -.08);
  // Alternating courses return around the corners, including the dark band at high water.
  const block = (right - left) / 7;
  for (let row = 0; row < 6; row++) {
    const y = -5.6 + row * .72;
    for (let i = 0; i < 7 + row % 2; i++) {
      const x = left + (i - .5 * (row % 2)) * block;
      b.tint(row ? (row * 3 + i) % 5 === 0 ? '#aaa494' : '#c1b9a8' : '#918b7e');
      b.box('granite', Math.max(left, x) + .016, Math.min(right, x + block) - .016, y + .018, y + .711,
        end < 0 ? -.12 : -.185, end < 0 ? .185 : .12, '');
    }
  }
  wall('#cac3b3', -1.27, -.92, -.1, -.24);
  wall('#797667', -.92, -.18, .06, .05);
  b.frame(0, 0, 0, 0);
}

function arch(b: CityMeshBuilder, layout: PeriodCityLayout, p: number, half: number, side: number, asahi: boolean): void {
  const bays = asahi ? 10 : 8, rise = asahi ? 6.92 : 4.82, depth = asahi ? .96 : .82;
  const offset = asahi ? 1.87 : 1.24;
  const skew = asahi ? side * (poseAt(layout.course, p).width + offset) * Math.tan(Math.PI / 18) : 0;
  const pose = (t: number) => poseAt(layout.course, p + skew + (2 * t - 1) * half);
  const crown = (t: number) => 1.12 + rise * 4 * t * (1 - t);
  // The warm wash on the concrete fades with height above the deck.
  const datum = pose(.5).y;
  b.frame(0, datum, 0, 0);
  const beam = (t: number, h: number): Section => {
    const a = pose(t);
    return (x, y) => at(a, side * (a.width + offset + x), y + h - datum);
  };
  for (let i = 0; i < 2 * bays; i++) {
    const t = i / (2 * bays), u = (i + 1) / (2 * bays);
    const a = beam(t, crown(t)), c = beam(u, crown(u));
    span(weathered(b, '#aaa395'), 'floodlit', a, c, -.38, .38, -depth, 0);
    span(weathered(b, EDGE), 'wall', a, c, -.415, .415, -.14, .025);
    const foot = beam(t, 0), next = beam(u, 0);
    span(b.tint(SOOT), 'wall', foot, next, -.46, .46, -.9, .41);
    span(weathered(b, '#958f82'), 'floodlit', foot, next, -.385, .385, .41, 1.04);
    span(weathered(b, EDGE), 'wall', foot, next, -.43, .43, 1.04, 1.17);
    // Fillets close the spandrels next to the lantern piers at Chitose.
    if (!asahi && (i < 2 || i >= 2 * bays - 2)) {
      const flare = (r: number): Section => {
        const y = 1.14 + 1.19 * Math.max(0, 1 - Math.min(r, 1 - r) * 8) ** 2;
        return (x, h) => beam(r, 0)(x, .85 + h * (y - .85));
      };
      span(weathered(b, CONCRETE), 'floodlit', flare(t), flare(u), -.35, .35, 0, 1);
    }
    if (i && i % 2 === 0) {
      const place = pose(t), high = crown(t) - depth;
      frame(b, place, side * (place.width + offset));
      weathered(b, '#a1998d').box('floodlit', -.21, .21, 1.15, high + .29, -.175, .175);
      weathered(b, CONCRETE).box('wall', -.275, .275, high - .24, high + .23, -.26, .26);
      b.box('wall', -.275, .275, 1.17, 1.37, -.26, .26);
      b.frame(0, datum, 0, 0);
    }
  }
  for (const end of SIDES) {
    const a = pose(end < 0 ? 0 : 1);
    endPost(b, a, side * (a.width + offset), end, asahi);
  }
}

/** The parallel 1967 steel through box-girder. Its roadway widens into the two lowered pavements. */
function shinAsahi(b: CityMeshBuilder, layout: PeriodCityLayout, p: number): void {
  const near = 3.9, far = 11.55, real = isRealPicture(), snow = b.snow;
  const deck = (d: number): Section => {
    const a = poseAt(layout.course, p + d);
    const t = Math.min(1, Math.max(0, (Math.abs(d) - 21) / 22));
    return (x, y) => at(a, -(a.width + x * (1 - t) + .48 * t), y);
  };
  const colour = '#789888', trim = '#9bb3a4';
  const stations = [-43, -39, -35, -31, -27, -23, -21, -18, -15, -12, -9, -6, -3, 0,
    3, 6, 9, 12, 15, 18, 21, 23, 27, 31, 35, 39, 43];
  for (let i = 1; i < stations.length; i++) {
    const start = stations[i - 1]!, stop = stations[i]!, a = deck(start), c = deck(stop);
    const bridge = Math.max(Math.abs(start), Math.abs(stop)) <= 21;
    span(b.tint('#49474a'), 'wall', a, c, near + .15, far - .15, -.49, real ? -.004 : .024);
    // Traffic keeps this lane as bare as the road it joins, so no snow lies on it.
    if (real) {
      b.snow = 0;
      const top = [a(near + .15, .024), c(near + .15, .024), c(far - .15, .024), a(far - .15, .024)];
      face(b.tint(TARMAC), 'ground', start === stations[0] ? top.slice(0, 3) : top);
    }
    if (!bridge) {
      const apron = (d: number): Vec3 => {
        const h = poseAt(layout.course, p + d);
        return at(h, -h.width - .35, .008);
      };
      face(b.tint(real ? TARMAC : '#49474a'), real ? 'ground' : 'wall', [a(near + .15, .024), apron(start), apron(stop), c(near + .15, .024)]);
    }
    if (Math.max(Math.abs(start), Math.abs(stop)) <= 39)
      for (const x of [near + .94, far - 1.04])
        face(b.tint('#dfdac8'), 'wall', [a(x, .043), c(x, .043), c(x + .12, .043), a(x + .12, .043)]);
    b.snow = snow;
    if (!bridge) continue;
    const cross = poseAt(layout.course, p + start);
    frame(b, cross, -(cross.width + (near + far) / 2));
    b.tint('#4d695e').box('metal', -3.5, 3.5, -.93, -.36, -.17, .17, '');
    b.frame(0, 0, 0, 0);
    for (const x of [near + .32, far - .32]) {
      span(b.tint(colour), 'metal', a, c, x - .32, x + .32, -1.23, .99);
      for (const y of [-1.31, .97]) span(b.tint(trim), 'metal', a, c, x - .39, x + .39, y, y + .105);
      const h = poseAt(layout.course, p + start);
      frame(b, h, -(h.width + x));
      b.tint('#547662').box('metal', -.36, .36, -1.23, .97, -.054, .054);
      b.tint('#e4d1a5').box('metal', -.38, .38, .66, .77, -.065, .065);
      b.frame(0, 0, 0, 0);
    }
  }
  for (const end of SIDES) {
    const a = poseAt(layout.course, p + 21 * end);
    abutment(b, a, end, -a.width - far - .65, -a.width - near + .9);
    for (const x of [near + .32, far - .32]) {
      frame(b, a, -(a.width + x));
      weathered(b, CONCRETE).box('granite', -.49, .49, -.48, 1.19, -.46, .46);
      weathered(b, EDGE).box('wall', -.52, .52, 1.19, 1.32, -.49, .49);
      b.frame(0, 0, 0, 0);
    }
  }
}

export function hakoneBridge(b: CityMeshBuilder, layout: PeriodCityLayout, p: number, half: number, asahi: boolean): void {
  b.frame(0, 0, 0, 0);
  // The road renderer supplies the driving surface and both footways. Add the
  // slab underneath, including the soffit and the outer ledge under the ties.
  const slab = (d: number): Section => {
    const a = poseAt(layout.course, p + d);
    return (x, y) => at(a, x * (a.width + (asahi ? 2.55 : 1.96)), y);
  };
  for (let d = -half - 3; d < half + 3; d += 2)
    span(weathered(b, CONCRETE), 'wall', slab(d), slab(d + 2), -1, 1, -.75, -.054);
  for (const end of SIDES) {
    const a = poseAt(layout.course, p + (half - 1) * end), edge = a.width + (asahi ? 2.92 : 2.48);
    abutment(b, a, end, -edge, edge);
  }
  for (const side of SIDES) arch(b, layout, p, half, side, asahi);
  if (asahi) shinAsahi(b, layout, p);
}

/** Bank stations in the bridge frame. The road cuts diagonally across the
 * valley. Its exposed terrain fans out on the outside of each bend, so one
 * rectangle in the crossing footprint cannot close the channel. */
type Bank = readonly [x: number, near: number, far: number];
const ASAHI: readonly Bank[] = [
  [-72, -6, -4], [-53, -8, -1], [-37, -11, 5], [-25, -14, 10], [-18, -16, 12],
  [-8, -17, 16], [0, -19, 20], [8, -21, 22], [15, -25, 23],
  [24, -23, 20], [36, -23, 15], [48, -24, 9], [60, -25, 2],
];
const CHITOSE: readonly Bank[] = [
  [-83, -4, 19], [-63, -10, 19], [-48, -14, 21], [-33, -15, 20], [-18, -14, 19],
  [-10, -13, 17], [-4, -12, 15], [3, -11, 12], [10, -9, 8],
];

export function hayakawa(b: CityMeshBuilder, layout: PeriodCityLayout, c: PeriodCrossing): void {
  const a = poseAt(layout.course, c.p), asahi = layout.street.arches?.some(arch => arch.p === c.p && arch.beside);
  const rows = asahi ? ASAHI : CHITOSE, mouth = asahi ? riverSection(layout.course, 435) : undefined;
  const level = mouth ? mouth.water(0)[1] - a.y : -7;
  const rand = seeded(c.p + 1986), cos = Math.cos(a.heading), sin = Math.sin(a.heading);
  b.frame(a.x, a.y, a.z, a.heading);
  const world = (x: number, z: number) => [a.x + x * cos + z * sin, a.z - x * sin + z * cos] as const;
  const water = (x: number, z: number): Vec3 => [x, level, z];
  function shrubs([x, y, z]: Vec3, tall: boolean) {
    if (!roadPlantingClear(layout.course, ...world(x, z), 4.6)) return;
    b.plant(FLORA_KIND.bush, x, y - .34, z, rand() * 6, 2.6 + rand() * 2.8, .17, .33, .12, rand());
    if (tall) {
      const cedar = rand() < .58;
      b.plant(cedar ? FLORA_KIND.cedar : FLORA_KIND.maple, x, y - .92, z, rand() * 6,
        .6 + rand() * .56, cedar ? .1 : .28, .29 + rand() * .13, .15, rand());
    }
  }
  for (let j = 1; j < rows.length; j++) {
    const [x0, n0, f0] = rows[j - 1]!, [x1, n1, f1] = rows[j]!;
    face(b.tint('#ffffff'), 'water', [water(x0, n0), water(x1, n1), water(x1, f1), water(x0, f0)]);
    for (const side of SIDES) {
      if (asahi && side < 0 && x0 >= 15) continue; // The downstream bend joins here.
      function section(x: number, z: number): Vec3[] {
        // At Chitose the uphill road turns sharply back alongside the river.
        // Keep the return shelf beneath the inside of the bend on both banks.
        const urban = asahi ? x >= -19 && x <= 15 : x >= -9 && x <= 18;
        const outside = (asahi ? x : -x) > 12;
        // Carry the forest shoulder well under the neighbouring terrain grid.
        const depth = urban ? 11 : outside ? 12 + Math.abs(x) * (side < 0 ? .54 : .91) : 15;
        const height = urban ? (side < 0 ? -1.2 : .24) : Math.min(16, Math.max(1, Math.abs(x) * .28 - 3));
        const ledge = urban ? .58 : 4.5, crest = urban ? 1.65 : 8;
        return [[x, level - .68, z], [x, level + .68, z + side * ledge],
          [x, height, z + side * crest], [x, height + (urban ? -.8 : 2.3), z + side * depth]];
      }
      const l = section(x0, side < 0 ? n0 : f0), r = section(x1, side < 0 ? n1 : f1);
      for (let i = 0; i < 3; i++) {
        const key = i < 2 ? 'stone' : 'ground';
        face(b.tint(i === 0 ? '#666966' : i === 1 ? '#989389' : '#707749'), key,
          [l[i]!, l[i + 1]!, r[i + 1]!, r[i]!], [0, 1, -side]);
      }
      const inner = asahi ? -21 : -9;
      if (x0 < inner || x0 >= (asahi ? 15 : 10)) {
        const count = Math.ceil((x1 - x0) / 3);
        for (let k = 0; k < count; k++) {
          const t = (k + rand() * .8) / count;
          const mix = (i: number, rift: number): Vec3 => {
            const v = l[i]!, w = r[i]!;
            return [v[0] + t * (w[0] - v[0]), v[1] + t * (w[1] - v[1]), v[2] + t * (w[2] - v[2]) + side * rift];
          };
          shrubs(mix(2, 1), true);
          if (k % 2 === 0) shrubs(mix(2, 4.5), true);
          rock(b, mix(1, -.74), .75 + rand() * 2, .61 + rand() * 1.27, rand() > .35, rand);
        }
      }
    }
    // Broken water at the shoals. A few silver slivers on the downstream side
    // of each rock catch the light while the larger surface reflects the sky.
    for (let i = 0; i < (x1 - x0) * .58; i++) {
      const t = rand(), x = x0 + t * (x1 - x0);
      const z = i % 2 ? n0 + t * (n1 - n0) + rand() * 3.6 : f0 + t * (f1 - f0) - rand() * 4;
      const r = .26 + rand() * 1.06;
      rock(b, [x, level - .07, z], r, r * (.5 + .57 * rand()), rand() < .27, rand);
      for (const side of SIDES) {
        const f = z + side * r * .7, y = level + .06 + .04 * rand(), dx = (asahi ? 1 : -1) * r;
        b.colour.setRGB(.18, .42, .49);
        face(b, 'metal', [[x - dx, y, f], [x, y + .13, f + side * .26], [x + dx * 2.8, y, f], [x, y, f - side * .07]]);
      }
    }
  }
  // Out of sight of the road the water hooks around the next headland.
  // Stagger both spurs so that a low view under the soffit ends on the
  // wooded slope, even between the terrain grid and the far end of the bed.
  for (const side of SIDES) {
    if (!asahi && side > 0) continue; // Tōnosawa continues upstream here.
    const [x, n, f] = side < 0 ? rows[0]! : rows.at(-1)!;
    const width = asahi && side > 0 ? 57 : 30, centre = (n + f) / 2;
    const bend = (t: number): Vec3[] => {
      const z = centre + width * t;
      const shore = x - side * (3 + 14 * t * t + 2 * Math.cos(z * .37));
      const hill = Math.abs(x) < 50 ? 3 : 9;
      return [[shore, level - 1.35, z], [shore + 3 * side, level + 1.3 + rand(), z],
        [x + side * 4, hill + 1.2 * Math.sin(z * .25), z], [x + side * 30, hill + 9, z]];
    };
    let l = bend(-.65);
    for (let j = -6; j <= 8; j++) {
      const r = bend(j * .1);
      for (let i = 0; i < 3; i++)
        face(b.tint(i === 0 ? '#63675e' : i === 1 ? '#797769' : '#4d6145'), i < 2 ? 'stone' : 'ground',
          [l[i]!, l[i + 1]!, r[i + 1]!, r[i]!], [-side, 1, 0]);
      shrubs(l[2]!, true);
      shrubs(l[1]!, j % 2 === 0);
      const [x0, , z] = l[0]!;
      if (rand() < .69) {
        rock(b, [x0, level - .1, z], 1.2 + 2 * rand(), 1.4 + 1.7 * rand(), true, rand);
        rock(b, [x0 - side * (2 + rand() * 2), level, z - .9], .55 + rand(), .45 + rand(), false, rand);
      }
      l = r;
    }
  }
  if (mouth) {
    // The Yumoto wall ends obliquely to the crossing. Share both end points
    // and the water elevation so no strip of the valley floor shines through.
    const local = ([x, y, z]: Vec3): Vec3 => [(x - a.x) * cos - (z - a.z) * sin, y - a.y,
      (x - a.x) * sin + (z - a.z) * cos];
    const near = local(mouth.water(0)), far = local(mouth.water(1)), elbow = water(15, -25);
    const bend = [elbow, water(24, -23), water(36, -23), water(48, -24), water(60, -25)];
    for (let j = 1; j < bend.length; j++)
      face(b.tint('#ffffff'), 'water', [far, bend[j - 1]!, bend[j]!]);
    face(b, 'water', [near, elbow, far]);
    const bank = (d: number, h: number): Vec3 => [elbow[0] + d, -.72 + h, elbow[2]];
    face(b.tint('#847975'), 'stone', [near, elbow, bank(0, 0), local(mouth.near(0, 0))], [1, 0, 0]);
    face(b.tint('#c6bbac'), 'stone', [local(mouth.near(0, -.32)), bank(0, -.32), bank(.04, .12),
      local(mouth.near(.0432, .12))], [1, 0, 0]);
    face(b, 'stone', [local(mouth.near(.0432, .12)), bank(.04, .12), bank(-.54, .12), local(mouth.near(-.54, .12))]);
    face(b.tint('#a8a39a'), 'ground', [local(mouth.near(0, -.024)), bank(0, -.024), bank(-5, -.024), local(mouth.near(-8, -.024))]);
    face(b.tint('#847975'), 'stone', [far, bend.at(-1)!, [60, 1, -25], local(mouth.south(0, 0))], [-1, 0, 0]);
  }
  b.frame(0, 0, 0, 0);
}
