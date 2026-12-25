import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WALL_PATTERN } from './geometry';
import { seeded } from './layout';
import { paintedFront, paintedSide } from './painted-shops';
import { face, rock } from './valley-bank';

const SIDES = [-1, 1] as const;
const RED = '#ce4221', BROWN = '#552d20', CEDAR = '#a35630', GOLD = '#e8b461';
const SLATE = '#394346', MOSS = '#73775b', STONE = '#94897d';
const LANDING = .86, RISE = .18, FLIGHT = 12 * RISE, COURT = LANDING + 2 * FLIGHT;

/** The rice-straw rope has a thick middle, tapered bindings and folded white shide. */
function shimenawa(b: CityMeshBuilder): void {
  const height = (x: number) => 4.81 + .043 * x * x;
  const strand = (i: number, j: number): Vec3 => {
    const x = i * .34, r = .156 - Math.abs(i) * .006, a = (i * .54 + j) * Math.PI / 3;
    return [x, height(x) + Math.sin(a) * r, 2.91 + Math.cos(a) * r];
  };
  for (let i = -12; i < 12; i++) for (let j = 0; j < 6; j++) {
    const a = strand(i, j), c = strand(i + 1, j), d = strand(i + 1, j + 1), e = strand(i, j + 1);
    const outward: Vec3 = [0, a[1] - height(a[0]), a[2] - 2.91];
    b.tint(j % 2 ? '#d4b475' : '#9c743f');
    face(b, 'wall', [a, c, d], outward);
    face(b, 'wall', [a, d, e], outward);
  }
  for (let i = -2; i <= 2; i++) {
    const x = 1.47 * i;
    const edge = (j: number, offset: number): Vec3 =>
      [x + offset + (j % 2 ? .15 : -.06), height(x) - j * .21, 2.89 - (j % 2 ? .16 : .02)];
    for (let j = 0; j < 4; j++) {
      const sheet = [edge(j, -.13), edge(j, .13), edge(j + 1, .13), edge(j + 1, -.13)];
      for (const s of SIDES) face(b.tint(j % 2 ? '#fff8dc' : '#dbd8cf'), 'floodlit', sheet, [0, 0, s]);
    }
  }
}

/** Inward battered posts and a kasagi swept up at both ends, capped in dark copper. */
function gate(b: CityMeshBuilder): void {
  const z = 3.14;
  // Plain lacquer on the round timber. Keep the plaster's masonry joints off the posts.
  const lacquer = (colour = '#ff5327') => {
    b.tint(colour).colour.multiplyScalar(1.45);
    return b;
  };
  for (const s of SIDES) {
    const x = 4.28 * s;
    b.tint(STONE).box('granite', x - .81, x + .81, LANDING, 1.19, z - .81, z + .81);
    b.tint('#655c52').cylinder('granite', x, 1.19, z, .73, .22, 12);
    b.tint('#342c2a').cylinder('metal', x, 1.41, z, .59, .86, 16, false);
    b.tint('#97734a').cylinder('metal', x, 2.21, z, .597, .09, 16);
    const post = (y: number, r: number, j: number): Vec3 =>
      [x - s * .067 * (y - 2.3) + r * Math.cos(j * Math.PI / 8), y, z + r * Math.sin(j * Math.PI / 8)];
    for (let j = 0; j < 16; j++) {
      const a = post(2.3, .49, j);
      face(lacquer(j % 5 ? '#ff5327' : '#eb4824'), 'wall',
        [a, post(2.3, .49, j + 1), post(7.47, .42, j + 1), post(7.47, .42, j)], [a[0] - x, 0, a[2] - z]);
    }
    const crown = 3.94 * s;
    lacquer('#aa3219').cylinder('wall', crown, 7.24, z, .54, .17, 16);
    b.tint(BROWN).box('wall', crown - .56, crown + .56, 7.41, 7.64, z - .53, z + .53);
    const end = 5.47 * s;
    b.tint('#453934').box('metal', end - .19, end + .19, 5.69, 6.31, z - .33, z + .33, '');
    for (const off of [-.61, .61]) {
      lacquer('#aa3823').box('wall', s * 4 + off - .093, s * 4 + off + .093, 6.23, 6.56, z - .23, z + .23);
    }
  }
  lacquer().box('wall', -5.54, 5.54, 5.72, 6.28, z - .29, z + .29, '');
  b.box('wall', -.51, .51, 6.28, 7.51, z - .27, z + .27);
  // A gilt three-lozenge crest, repeated on the offering box.
  b.tint('#b57e44').box('metal', -.53, .53, 6.21, 7.55, 2.69, 2.89);
  b.tint('#252522').front('wall', -.47, .47, 6.28, 7.49, 2.67);
  crest(b, 0, 6.92, 2.65);
  for (let i = -8; i < 8; i++) {
    const point = (j: number, height: number, dz: number): Vec3 =>
      [j * .88, 7.47 + .81 * (j / 8) ** 4 + height, z + dz];
    for (const [bottom, top, width, colour] of [
      [0, .18, .51, '#a33018'], [.18, .66, .57, '#ff5327'], [.66, .99, .71, SLATE],
    ] as const) {
      const key = colour === SLATE ? 'metal' : 'wall';
      if (key === 'metal') b.tint(colour);
      else lacquer(colour);
      for (const s of SIDES) {
        const line = (j: number, y: number) => point(j, y, s * width);
        face(b, key, [line(i, bottom), line(i + 1, bottom), line(i + 1, top), line(i, top)], [0, 0, s]);
        if (i === (s < 0 ? -8 : 7)) {
          const j = s * 8;
          b.side(key, j * .88, z - width, z + width, 8.28 + bottom, 8.28 + top, s);
        }
      }
      face(b, key, [point(i, bottom, -width), point(i + 1, bottom, -width),
        point(i + 1, bottom, width), point(i, bottom, width)], [0, -1, 0]);
    }
    for (const s of SIDES) face(b.tint('#526260'), 'roof', [point(i, .99, s * .71), point(i + 1, .99, s * .71),
      point(i + 1, 1.16, 0), point(i, 1.16, 0)]);
  }
  for (const s of SIDES) {
    const x = 7.04 * s;
    b.tint(SLATE).face('metal', [[x, 9.27, z - .71], [x, 9.27, z + .71], [x, 9.44, z]], [s, 0, 0]);
    for (const h of [5.86, 6.14]) b.tint('#cb9a5c').side('metal', 5.671 * s, z - .06, z + .06, h - .06, h + .06, s);
  }
  shimenawa(b);
}

function crest(b: CityMeshBuilder, x: number, y: number, z: number): void {
  for (const j of [-1, 0, 1]) {
    const u = x + j * .205, h = y + (j ? -.15 : .15);
    b.tint(GOLD).face('floodlit', [[u, h - .185, z], [u - .196, h, z], [u, h + .185, z], [u + .196, h, z]], [0, 0, -1]);
  }
}

/** A square lantern with a stepped foot, glowing lattice and mossy flared stone lid. */
function lantern(b: CityMeshBuilder, x: number, y: number, z: number, scale: number): void {
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  const block = (r: number, a: number, h: number, colour: string) =>
    b.tint(colour).box('granite', x - r * scale, x + r * scale, y + a * scale, y + h * scale, z - r * scale, z + r * scale);
  block(.48, -.07, .2, '#60564f');
  block(.37, .2, .29, STONE);
  block(.17, .29, 1.13, '#86796d');
  block(.27, 1.13, 1.24, '#685d55');
  block(.47, 1.24, 1.37, STONE);
  const edge = (i: number, r: number, h: number): Vec3 => {
    const [u, v] = corners[i % 4]!;
    return [x + u * scale * r, y + h * scale, z + v * scale * r];
  };
  b.colour.setRGB(3.4, 1.36, .31);
  b.box('lamp', x - .32 * scale, x + .32 * scale, y + 1.37 * scale, y + 1.94 * scale, z - .32 * scale, z + .32 * scale, 'bt');
  b.beacon(x, y + 1.64 * scale, z, 2.9, 1.2, .21, .34 * scale);
  // Bronze crosspieces and a small bead finial on the pair nearest the road.
  if (scale > 1.3) {
    const h = y + 1.72 * scale;
    for (const s of SIDES) {
      const u = x + s * .342 * scale, v = z + s * .342 * scale;
      b.tint('#46372c').box('metal', u - .024, u + .024, h, h + .046, z - .43, z + .43);
      b.box('metal', x - .43, x + .43, h, h + .046, v - .024, v + .024);
      b.box('metal', u - .024, u + .024, h - .48, h + .26, z - .024, z + .024, 'bt');
      b.box('metal', x - .024, x + .024, h - .48, h + .26, v - .024, v + .024, 'bt');
    }
    b.tint('#65574b').cylinder('granite', x, y + 2.49 * scale, z, .207, .16, 8);
    b.tint('#7b7563').cylinder('granite', x, y + 2.59 * scale, z, .11, .12, 8);
  }
  for (let i = 0; i < 4; i++) {
    const [u, h, v] = edge(i, .32, 1.37), r = scale * .061;
    b.tint('#574e42').box('granite', u - r, u + r, h, h + .57 * scale, v - r, v + r, 'bt');
    const a = edge(i, .64, 2.09), c = edge(i + 1, .64, 2.09);
    const valley: Vec3 = [(a[0] + c[0]) * .5, y + 1.98 * scale, (a[2] + c[2]) * .5];
    const tip = edge(i, .1, 2.32), next = edge(i + 1, .1, 2.32);
    face(b.tint(MOSS), 'granite', [a, valley, tip]);
    face(b.tint('#696b59'), 'granite', [tip, valley, next]);
    face(b.tint(MOSS), 'granite', [next, valley, c]);
    for (const end of [a, c]) {
      face(b.tint('#54463d'), 'granite', [end, valley, [x, y + 1.84 * scale, z]], [0, -1, 0]);
    }
  }
  block(.115, 2.29, 2.43, STONE);
  b.tint('#656354').cylinder('granite', x, y + 2.43 * scale, z, .092 * scale, .15 * scale, 6);
}

/** The long front slope sweeps out over the worshippers' steps. The shorter
 * back slope ends just behind the sanctuary. Form a closed, curved soffit too. */
function shrineRoof(b: CityMeshBuilder): void {
  const ridge = 24, width = 5.72;
  const spans = [-width, -4.94, -3.78, 0, 3.78, 4.94, width];
  const peak = 12.48;
  for (const side of SIDES) {
    const run = side < 0 ? -5.32 : 3.9;
    const point = (x: number, t: number, depth = 0): Vec3 =>
      [x, peak - 3.27 * (1.57 * t - .57 * t * t) + .59 * t * (x / width) ** 6 - depth, ridge + t * run];
    for (let j = 0; j < 6; j++) {
      const a = j / 6, c = (j + 1) / 6;
      for (let i = 0; i < spans.length - 1; i++) {
        const x = spans[i]!, u = spans[i + 1]!;
        face(b.tint('#426961'), 'roof', [point(x, a), point(u, a), point(u, c), point(x, c)]);
        face(b.tint(BROWN), 'wall', [point(x, a, .42), point(u, a, .42), point(u, c, .42), point(x, c, .42)], [0, -1, 0]);
        if (j === 5) {
          for (const [top, low, colour] of [[0, .13, '#395253'], [.13, .34, CEDAR], [.34, .42, GOLD]] as const) {
            face(b.tint(colour), 'wall', [point(x, 1, top), point(u, 1, top), point(u, 1, low), point(x, 1, low)], [0, 0, side]);
          }
        }
      }
      for (const s of SIDES) {
        const x = width * s;
        for (const [top, low, colour] of [[0, .14, SLATE], [.14, .55, '#9f411f'], [.55, .63, GOLD]] as const) {
          face(b.tint(colour), 'wall', [point(x, a, top), point(x, c, top), point(x, c, low), point(x, a, low)], [s, 0, 0]);
        }
        // The timber gable sits back behind the projecting verge boards.
        const wall = s * 3.35;
        if (j < 3) face(b.tint('#e5bf8d'), 'wall', [point(wall, a, .4), point(wall, c, .4),
          [wall, 9.42, ridge + run * c], [wall, 9.42, ridge + run * a]], [s, 0, 0]);
      }
    }
    // A thin golden end to each exposed rafter below the deep eave.
    for (let i = -11; i <= 11; i++) {
      const x = i * .46, [, y, z] = point(x, 1, .41), v = z - side * .52;
      b.tint('#7c3723').box('wall', x - .079, x + .079, y - .17, y + .05, Math.min(v, z), Math.max(v, z), 't');
      b.tint('#edca83').front('wall', x - .065, x + .065, y - .154, y - .028, z + side * .013, side);
    }
  }
  b.tint(SLATE).box('metal', -5.93, 5.93, 12.16, 12.72, ridge - .23, ridge + .23, '');
  for (let i = -2; i <= 2; i++) {
    const x = i * 1.61;
    b.tint(CEDAR).box('wall', x - .162, x + .162, 12.71, 13.01, ridge - .92, ridge + .92, '');
    for (const s of SIDES) b.tint(GOLD).front('metal', x - .159, x + .159, 12.72, 13, ridge + s * .924, s);
  }
  // Chigi cross at the ridge ends, with gilt shoes catching the last light.
  for (const s of SIDES) for (const tilt of SIDES) {
    const x = s * 5.07 + tilt * .102;
    const tip = (a: number, t: number, r: number): Vec3 => [x + a * .1, 12.57 + t * 1.58, ridge + (t + r * .165) * tilt];
    for (const [a, c, colour] of [[-.54, .8, '#a45b30'], [.8, 1, GOLD]] as const) {
      for (const k of SIDES) {
        face(b.tint(colour), 'wall', [tip(k, a, -1), tip(k, a, 1), tip(k, c, 1), tip(k, c, -1)], [k, 0, 0]);
        face(b, 'wall', [tip(-1, a, k), tip(1, a, k), tip(1, c, k), tip(-1, c, k)], [0, 0, tilt * k]);
      }
    }
    face(b.tint(GOLD), 'metal', [tip(-1, 1, -1), tip(1, 1, -1), tip(1, 1, 1), tip(-1, 1, 1)]);
  }
}

function sanctuary(b: CityMeshBuilder): void {
  b.tint('#66564a').box('stone', -4.26, 4.26, COURT, 5.84, 20.04, 26.6);
  b.tint(BROWN).box('wall', -4.42, 4.42, 5.84, 6.19, 19.95, 26.7, '');
  for (let i = 0; i < 5; i++) {
    const z = 18.45 + i * .3;
    b.tint(CEDAR).box('wall', -1.68, 1.68, COURT, 6.19 - .202 * (4 - i), z, z + .3, 'bk');
  }
  b.tint(BROWN).box('wall', -3.35, 3.35, 6.19, 9.99, 21.34, 25.95);
  for (const s of SIDES) {
    const x = 2.28 * s;
    paintedFront(b, 'shoji', x - 1, x + 1, 6.58, 9.3, 21.29, 1.35);
    paintedFront(b, 'slats', s < 0 ? -1.24 : 0, s < 0 ? 0 : 1.24, 6.19, 9.3, 21.29);
    for (let i = 0; i < 3; i++) {
      const z = 21.36 + 1.52 * i;
      paintedSide(b, i % 2 ? 'shoji' : 'slats', s * 3.38, z, z + 1.52, 6.68, 9.6, s, 1.26);
    }
    for (const z of [21.39, 22.87, 24.39, 25.94]) {
      const u = s * 3.39;
      b.tint(CEDAR).box('wall', u - .126, u + .126, 6.19, 10, z - .118, z + .118);
    }
    const u = s * 3.43;
    b.tint('#922e18').box('floodlit', u - .16, u + .16, 9.55, 9.81, 20.97, 26.34, '');
    b.box('floodlit', u - .12, u + .12, 10.29, 10.49, 21.73, 25.71, '');
    b.tint(BROWN).box('wall', u - .13, u + .13, 9.8, 12.08, 23.86, 24.14);
    for (const p of [1.27, 3.35]) {
      const post = s * p;
      b.tint('#ae4426').box('floodlit', post - .153, post + .153, 6.19, 9.61, 20.06, 20.38);
      b.tint('#3a302d').box('metal', post - .174, post + .174, 6.19, 6.56, 20.04, 20.4);
      b.tint(CEDAR).box('wall', post - .32, post + .32, 9.06, 9.38, 19.65, 21.4, '');
      b.tint(GOLD).front('metal', post - .26, post + .26, 9.12, 9.32, 19.632);
    }
    // Low rail on the veranda, wrapping around the end seen from the road.
    for (const z of [20.18, 22.16, 24.14, 26.12]) {
      const post = 4.14 * s;
      b.tint(RED).box('floodlit', post - .094, post + .094, 6.19, 7.19, z - .092, z + .092);
    }
    for (const h of [6.52, 6.98]) {
      b.box('floodlit', 4.14 * s - .07, 4.14 * s + .07, h, h + .094, 20.02, 26.35);
      b.box('floodlit', 3 * s - 1.23, 3 * s + 1.23, h, h + .094, 20.07, 20.21);
    }
  }
  b.tint(CEDAR).box('wall', -4.26, 4.26, 8.87, 9.15, 19.9, 20.49, '');
  b.tint(BROWN).box('wall', -1.15, 1.15, 6.19, 7.02, 19.86, 20.71);
  b.tint(CEDAR).box('wall', -1.23, 1.23, 6.97, 7.12, 19.82, 20.75);
  crest(b, 0, 6.62, 19.84);
  b.tint('#c39a54').cylinder('wall', 0, 7.08, 20.44, .061, 1.94, 8);
  b.tint('#99733c').cylinder('metal', 0, 8.43, 20.44, .218, .41, 8);
  shrineRoof(b);
}

/** Two flights cut into a planted bank. Model the cheek stones along the
 * actual rake so that oblique views see the treads against the verge. */
function approach(b: CityMeshBuilder, summer: boolean): void {
  const random = seeded(52501986), verge = seeded(119120);
  for (let i = 0; i < 4; i++) {
    const z = i * .43;
    b.tint(i % 2 ? '#a69885' : STONE).box('granite', -3.26, 3.26, -1.16, (i + 1) * LANDING / 4, z, z + .43, 'bk');
  }
  b.tint('#716351').box('stone', -5.54, 5.54, -1.2, LANDING, 1.72, 5.46);
  b.tint('#897b67').box('stone', -4.7, 4.7, -1.2, LANDING + FLIGHT, 10.62, 12.6);
  b.tint('#736958').box('stone', -7.37, 7.37, -1.2, COURT, 17.76, 27.52);
  for (const start of [5.46, 12.6]) {
    const base = start === 5.46 ? LANDING : LANDING + FLIGHT;
    for (let i = 0; i < 12; i++) {
      const z = start + .43 * i, y = base + RISE * (i + 1);
      b.tint(i % 3 ? '#a99d88' : '#bdb398').box('granite', -2.42, 2.42, -.74, y, z, z + .43, 'bklr');
      b.tint('#7e7467').front('granite', -2.42, 2.42, y - RISE, y - .041, z - .008);
    }
    for (const s of SIDES) {
      const edge = (x: number, j: number, offset: number): Vec3 =>
        [s * x, base + .274 + j * FLIGHT + offset, start + 5.16 * j];
      face(b.tint(STONE), 'granite', [edge(2.38, 0, 0), edge(2.71, 0, 0), edge(2.71, 1, 0), edge(2.38, 1, 0)]);
      for (const k of SIDES) {
        const x = k < 0 ? 2.38 : 2.71;
        face(b.tint('#71685e'), 'granite', [edge(x, 0, 0), edge(x, 1, 0), edge(x, 1, -.71), edge(x, 0, -.71)], [s * k, 0, 0]);
      }
    }
  }
  for (const s of SIDES) {
    const x = s * 6.33;
    b.tint('#716453').box('stone', x - .92, x + .92, -1.1, .49, .87, 2.71);
    lantern(b, x, .49, 1.79, 1.38);
    lantern(b, s * 3.44, LANDING + FLIGHT, 11.61, 1.11);
    lantern(b, s * 3.09, COURT, 18.66, .91);
    const slope = (z: number) => LANDING + RISE * (Math.min(12, Math.max(0, (z - 5.46) / .43))
      + Math.min(12, Math.max(0, (z - 12.6) / .43)));
    const bank = (x: number, z: number): Vec3 => {
      const depth = (x - 2.56) / 10.82;
      return [s * x, slope(z) - .035 - depth * (slope(z) + 1.6), z];
    };
    face(b.tint('#726149'), 'stone', [bank(2.56, 5.46), bank(13.38, 5.46), [s * 2.56, -1.6, 5.46]], [0, 0, -1]);
    for (const [a, c] of [[5.46, 10.62], [10.62, 12.6], [12.6, 17.76], [17.76, 27.48]]) {
      b.colour.setRGB(summer ? .53 : 1.29, 1.24, .51);
      face(b, 'ground', [bank(2.56, a), bank(13.38, a), bank(2.56, c)]);
      face(b, 'ground', [bank(13.38, a), bank(13.38, c), bank(2.56, c)]);
    }
    for (let i = 0; i < 12; i++) {
      const px = 3.5 + random() * 2.14, z = 5.98 + i * .98;
      const [u, y, v] = bank(px, z), w = .64 + .5 * random();
      rock(b, [u, y - .21, v], w, w * .86, i % 4 !== 0, random);
      b.plant(FLORA_KIND.bush, u + s * .38, y, v, i, 1.48 + random(), summer ? .12 : .26, .37, .079, i + 31);
    }
    for (let i = 0; i < 9; i++) {
      const px = s * (7.74 + random() * 5.53), z = 3 + random() * 11;
      b.plant(i % 3 ? FLORA_KIND.bush : FLORA_KIND.susuki, px, -.28, z, i, 1.28 + random() * .89,
        summer ? .17 : .39, .36, .072, 721 + i);
    }
    for (let i = 0; i < 4; i++) {
      b.plant(FLORA_KIND.cedar, s * (8.43 + random() * 5.22), -.81, 17.9 + i * 3.18,
        random() * 6.28, .89 + random() * .55, .086, .236, .15, 82 + i);
    }
    for (const z of [14.46, 23.19]) b.plant(FLORA_KIND.maple, s * (7.31 + random() * 2.71),
      z < 16 ? -.58 : .28, z, random() * 6.28, .85 + random() * .27, summer ? .12 : .87, summer ? .42 : .19, .069, 14 + s);
    // Low drifts of azaleas in the lee of the lanterns. Leave the stairs clear.
    for (const [px, pz] of [[4.52, .93], [8.71, 2.3], [10.38, 4.92]]) {
      for (let i = -1; i <= 1; i++) {
        const r = .42 + verge() * .31;
        rock(b, [s * (px + i * .61), -.13, pz + verge() * .69 - .35], r, r * .92, true, verge, .81);
      }
      b.plant(FLORA_KIND.bush, s * px, .18, pz, px, 1.59 + .7 * verge(),
        summer ? .09 : .93, summer ? .33 : .12, summer ? .075 : .26, Math.floor(px * 130));
    }
    for (let i = 0; i < 7; i++) {
      const z = 6.2 + 1.9 * i, x = 6.4 + 1.4 * verge();
      const [u, y, v] = bank(x, z);
      rock(b, [u, y - .15, v], 1.01 + verge() * .6, .85 + .53 * verge(), true, verge, .69);
    }
  }
}

/** A fictional roadside sanctuary in the Kiyotaki cedar woods. */
export function kiyotakiShrine(b: CityMeshBuilder, summer: boolean): void {
  const { pattern, animation } = b;
  b.pattern = WALL_PATTERN.plain;
  b.animation = [0, 3];
  approach(b, summer);
  gate(b);
  sanctuary(b);
  b.pattern = pattern;
  b.animation = animation;
}
