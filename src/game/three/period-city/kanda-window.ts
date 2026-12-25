import type { CityMeshBuilder, Vec3 } from './geometry';
import { hashInts, seeded, type PeriodLot, type PeriodSide } from './layout';

/** Kanda's trade signs face along the pavement. The raised rim, enamel and
 * design are separate surfaces so the brass edge catches the street lights. */
function roundel(b: CityMeshBuilder, x: number, y: number, shop: string) {
  const face = shop === 'kissaten' ? '#632819' : shop === 'clocks' ? '#37384b' : '#164453';
  const z = -1.66;
  b.tint('#734634').box('metal', x - .09, x + .09, y + .52, y + .616, z - .25, .02, 'k');
  b.box('metal', x - .03, x + .03, y + .4, y + .526, z - .09, z + .09, 'bt');
  const n = 16;
  const rim = (i: number, s: number, r: number): Vec3 => [x + s, y + r * Math.sin(i * Math.PI * 2 / n), z + r * Math.cos(i * Math.PI * 2 / n)];
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (i * 2 + 1) / n;
    b.tint('#b28450').face('metal', [rim(i, -.086, .478), rim(i, .086, .478), rim(i + 1, .086, .478),
      rim(i + 1, -.086, .478)], [0, Math.sin(a), Math.cos(a)]);
  }
  for (const s of [-1, 1] as const) {
    const normal: Vec3 = [s, 0, 0];
    for (let i = 0; i < n; i++) {
      b.tint(face).face('lamp', [[x + s * .077, y, z], rim(i, s * .077, .447), rim(i + 1, s * .077, .447)], normal);
      b.tint('#eead64').face('lamp', [rim(i, s * .077, .443), rim(i, s * .086, .478),
        rim(i + 1, s * .086, .478), rim(i + 1, s * .077, .443)], normal);
    }
    const line = (a: number, h: number, c: number, k: number, w: number) => {
      const scale = w * .5 / Math.hypot(c - a, k - h);
      const pt = (u: number, v: number, t: number): Vec3 =>
        [x + .091 * s, y + v + (c - a) * scale * t, z - s * (u + (h - k) * scale * t)];
      b.face('lamp', [pt(a, h, -1), pt(a, h, 1), pt(c, k, 1), pt(c, k, -1)], normal);
    };
    if (shop === 'clocks') {
      b.tint('#ffdfac');
      for (let j = 0; j < 12; j++) {
        const u = Math.cos(j * Math.PI / 6), v = Math.sin(j * Math.PI / 6);
        line(.29 * u, .29 * v, .365 * u, .365 * v, .043);
      }
      line(0, 0, -.16, .1, .048);
      line(0, 0, .214, .136, .038);
    } else if (shop === 'kissaten') {
      b.tint('#ffbc70');
      for (const u of [-.127, .013]) {
        line(u, .113, u + .043, .205, .031);
        line(u + .043, .205, u, .302, .031);
      }
      b.tint('#ffeac1');
      // Tapered coffee cup, handle and saucer.
      b.face('lamp', [[x + .091 * s, y + .055, z + s * .276], [x + .091 * s, y + .055, z - s * .184],
        [x + .091 * s, y - .174, z - s * .101], [x + .091 * s, y - .174, z + s * .19]], normal);
      line(.153, .011, .297, .011, .042);
      line(.276, .011, .246, -.114, .041);
      line(.245, -.114, .108, -.114, .041);
      line(-.28, -.229, .211, -.229, .04);
    } else {
      b.tint('#a1e3f7');
      for (const t of [-1, 1]) {
        line(0, -.226, .159 * t, -.13, .052);
        line(.151 * t, -.13, .318 * t, -.13, .052);
        line(.296 * t, -.13, .296 * t, .17, .045);
        line(.303 * t, .152, .138 * t, .172, .042);
        line(.145 * t, .172, 0, .061, .048);
      }
      line(0, .091, 0, -.222, .044);
    }
  }
}

/** Leaded glass over a timber door. The warm and dark triangles alternate
 * below the transom, with two pendants set just in front of the panes. */
function coffeeHouse(b: CityMeshBuilder, x0: number, x1: number, top: number, z: number) {
  const y = top - .36, n = Math.max(6, Math.ceil((x1 - x0) / .41));
  b.tint('#45211c').box('metal', x0, x1, y - .068, y, z - .172, z, 'k');
  for (let i = 0; i < n; i++) {
    const x = x0 + (x1 - x0) * i / n, w = (x1 - x0) / n;
    b.tint('#273637').front('lamp', x, x + w, y, top, z);
    b.tint(i % 2 ? '#af4623' : '#ec9b4f').face('lamp', [[x + .024, y + .165, z - .013],
      [x + .5 * w, y + .331, z - .013], [x + w - .024, y + .165, z - .013], [x + w * .5, y + .016, z - .013]], [0, 0, -1]);
  }
  for (const x of [x0 + .54, x1 - .54]) {
    b.tint('#432b26').cylinder('metal', x, y - .326, z - .128, .017, .296, 5);
    b.tint('#f8b351').cylinder('lamp', x, y - .56, z - .128, .118, .244, 8);
    b.tint('#733929').cylinder('metal', x, y - .358, z - .128, .16, .064, 8);
  }
}

/** A shallow case on the approach side of the pane. Spines use
 * the light of the bookshop, with cream price slips along the shelf edges. */
function books(b: CityMeshBuilder, x: number, z: number, side: PeriodSide, seed: number) {
  const rand = seeded(seed), widths = [.086, .121, .094, .078, .105, .137, .091, .117, .094, .124, .087];
  const covers = ['#a3472a', '#834225', '#516389', '#9f8475', '#51694e', '#b89962', '#994d4f', '#77698b'];
  b.tint('#553426').box('metal', x - .68, x + .68, .24, 1.68, z - .22, z, 'bk');
  for (let i = 0; i < 4; i++) {
    const y = .24 + i * .354;
    b.tint('#ce923f').box('metal', x - .68, x + .68, y, y + .036, z - .324, z - .22, 'k');
    let edge = x - .57;
    for (const w of widths) {
      const h = .218 + rand() * .094;
      b.tint(covers[Math.floor(rand() * covers.length)]!).front('lamp', edge, edge + w - .009, y + .036, y + .036 + h, z - .308);
      if (rand() > .56) b.tint('#e3ca85').front('lamp', edge + .01, edge + w - .02, y + .07, y + .109, z - .316);
      edge += w;
    }
    const px = x + side * .685;
    b.tint('#bb9751').side('lamp', px, z - .213, z - .018, y + .068, y + .29, side);
    b.tint('#ffdb96').front('lamp', x + .29, x + .53, y - .04, y + .032, z - .331);
  }
}

/** A florist's stepped stand. Wrapping paper catches the cool light from
 * the window around the dark stems and the buds above it. */
function flowers(b: CityMeshBuilder, x: number, z: number, seed: number) {
  const rand = seeded(seed), petals = ['#ed726c', '#eca539', '#b778a7', '#fbdbb7', '#b54257'];
  b.tint('#385752').box('metal', x - 1.18, x + 1.18, .24, .61, z - .36, z, 'bk');
  b.tint('#6ca695').front('lamp', x - 1.18, x + 1.18, .54, .6, z - .368);
  for (let i = 0; i < 5; i++) {
    const dx = x + (i - 2) * .452, y = .92 + rand() * .18;
    b.tint('#41603d').cylinder('metal', dx, .61, z - .16, .145, y - .61, 6);
    for (let j = 0; j < 6; j++) {
      const a = j * Math.PI / 3;
      const edge = (t: number, h: number): Vec3 => [dx + .221 * Math.cos(t), y + h, z - .16 + .147 * Math.sin(t)];
      const base: Vec3 = [dx, y - .154, z - .16];
      b.tint(j % 2 ? '#acaa8b' : '#7a7d67').face('lamp',
        [base, edge(a, .197), edge(a + Math.PI / 3, .168)], [Math.cos(a), -.46, Math.sin(a)]);
      const [u, v, w] = edge(a, .203 + rand() * .156);
      b.tint('#425a2b').face('lamp', [base, [u - .063, v, w], [u + .06, v, w]], [0, 0, -1]);
      b.tint(petals[(seed + i) % petals.length]!).face('lamp', [[u - .088, v, w], [u, v + .096, w - .018],
        [u + .092, v, w], [u, v - .093, w - .017]], [0, .4, -.915]);
    }
  }
}

/** Ribbed bronze eyebrow over the tailors' windows and jewel-coloured
 * shop hoods across the street, with smaller highlights on the folded lip. */
function canopy(b: CityMeshBuilder, x0: number, x1: number, top: number, boutique: boolean, seed: number) {
  const end = boutique ? -1.37 : -1.19, y = top - .15;
  const colour = boutique ? '#533529' : ['#305861', '#943b26', '#573844', '#215953'][seed % 4]!;
  b.tint(colour).box('metal', x0, x1, y - .16, y + .08, end, 0, 'k');
  b.tint(boutique ? '#9a6031' : colour).front('lamp', x0, x1, y - .125, y + .025, end - .012);
  for (const a of [y - .135, y + .014]) b.tint('#f7c182').front('lamp', x0, x1, a, a + .019, end - .015);
  b.tint(boutique ? '#ffcc8a' : '#bee8fb').soffit(x0 + .05, x1 - .05, end + .11, -.07, y - .178);
  for (const x of [x0 + .073, x1 - .073]) {
    b.tint('#8b6344').box('metal', x - .041, x + .041, y - .229, y - .16, end, 0, 'k');
    b.box('metal', x - .032, x + .032, .24, y - .16, .015, .385, 'btk');
    b.tint('#bf9254').front('lamp', x - .019, x + .019, .24, y - .165, .003);
  }
  const count = boutique ? 14 : 7;
  for (let i = 0; i < count; i++) {
    const x = x0 + (x1 - x0) * (i + .5) / count;
    b.tint(boutique ? '#dca660' : '#f9cf99').front('lamp', x - .028, x + .028, y - .081, y - .033, end - .025);
  }
}

/** Each shelf and light follows its own painted bay. Shopfronts have only
 * 12 cm of reveal, while the two office blocks have 40 cm down to the glass.
 * Stay clear of vending machines, railings and the routes of the crowd. */
export function kandaWindow(b: CityMeshBuilder, lot: PeriodLot, trade: string, x0: number, x1: number,
  top: number, screen: number) {
  if (lot.clearance < 2.8 || x1 - x0 < 2.94 || top < 2.32 || screen > .41 || trade === 'shutter') return;
  const block = lot.style === 'glass-shops' || lot.style === 'glass-boutique';
  const cafe = trade === 'kissaten', book = trade === 'bookshop' || trade === 'books';
  if (!block && !cafe && !book && trade !== 'clocks' && trade !== 'flowers') return;
  const seed = hashInts(lot.seed, Math.round(x0 * 100), 1986) >>> 0;
  const z = screen - .041, side = lot.side, middle = .5 * (x0 + x1);
  const { r, g, b: blue } = b.colour;
  if (block) canopy(b, x0, x1, top, lot.style === 'glass-boutique', seed);
  if (cafe) coffeeHouse(b, x0, x1, top, z);
  if (book) books(b, middle + side * (.5 * (x1 - x0) - .84), z, side, seed);
  if (trade === 'flowers') flowers(b, middle, z, seed);
  if (!block && (cafe || trade === 'bookshop' || trade === 'clocks'))
    roundel(b, middle + side * (.5 * (x1 - x0) - .85), Math.max(2.87, top + .29), trade);
  b.colour.setRGB(r, g, blue);
}
