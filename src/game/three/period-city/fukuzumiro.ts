import { Color } from 'three';
import { parkedCar } from './buildings';
import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { poseAt, seeded, type PeriodCityLayout, type PeriodLandmark } from './layout';
import { flowerBox } from './mountain-shops';
import { shopPools } from './shop-light';
import { siteBoard } from './signs';
import { RIVER_GARDEN } from './tonosawa-plan';
import { paperLamp } from './town-eaves';
import { face, rock } from './valley-bank';

/** Fukuzumirō, just over Chitose-bashi. Local +X returns towards the bridge,
 * +Z runs inland from the left edge of the asphalt to the Hayakawa.
 * See world/research/arcade/hakone-route-1.md for references and estimates. */
const timber = '#482f24', cedar = '#926046', slate = '#505253', plaster = '#e4d7bc';
const door = 9;
type Random = () => number;

/** Each wing has its own ridge, some across the road and some along it. */
function hip(b: CityMeshBuilder, x0: number, x1: number, z0: number, z1: number, y: number, colour: string) {
  const along = x1 - x0 >= z1 - z0, w = Math.min(x1 - x0, z1 - z0), h = y + .19 * w;
  const a: Vec3 = [x0, y, z0], c: Vec3 = [x1, y, z0], d: Vec3 = [x1, y, z1], e: Vec3 = [x0, y, z1];
  const u: Vec3 = [x0 + w * (along ? .4 : .5), h, z0 + w * (along ? .5 : .4)];
  const v: Vec3 = [x1 - w * (along ? .4 : .5), h, z1 - w * (along ? .5 : .4)];
  b.tint(timber).box('wall', x0, x1, y - .15, y, z0, z1, 't');
  b.tint(colour);
  face(b, 'roof', along ? [a, c, v, u] : [a, c, u]);
  face(b, 'roof', along ? [c, d, v] : [c, d, v, u]);
  face(b, 'roof', along ? [d, e, u, v] : [d, e, v]);
  face(b, 'roof', along ? [e, a, u] : [e, a, u, v]);
  b.box('metal', u[0] - .14, v[0] + .14, h - .06, h + .16, u[2] - .14, v[2] + .14);
}

/** Narrow bays of sliding screens, behind projecting timber balustrades. */
function gallery(b: CityMeshBuilder, rand: Random, x0: number, x1: number, z: number, y: number, side: 1 | -1) {
  const n = Math.round((x1 - x0) / 1.82), bay = (x1 - x0) / n;
  const strip = (x: number, w: number, a: number, c: number, outset: number) =>
    b.front('wall', x, x + w, y + a, y + c, z + side * outset, side);
  for (let i = 0; i < n; i++) {
    const x = x0 + i * bay;
    const room = rand();
    b.window = [room, room > .85 ? WINDOW_KIND.dark : WINDOW_KIND.home];
    b.tint('#edddbc').front('glass', x + .08, x + bay - .08, y + .47, y + 2.51, z + side * .045, side);
    b.tint(timber);
    strip(x, .11, .06, 2.84, .18);
    strip(x + bay / 2 - .024, .048, .47, 2.51, .09);
    strip(x, bay, 2.14, 2.21, .11);
    for (let j = 0; j < 4; j++) strip(x + bay * j / 4, .048, .18, .91, .63);
  }
  const edge = z + side * .72;
  b.tint(timber).box('wall', x0, x1, y, y + .18, Math.min(edge, z), Math.max(edge, z), '');
  b.tint('#774632').box('wall', x0, x1, y + .88, y + .99, edge - .09, edge + .09, '');
  b.tint(slate);
  face(b, 'roof', [[x0, y + 2.98, z], [x1, y + 2.98, z], [x1, y + 2.76, edge], [x0, y + 2.76, edge]]);
}

/** The building reads as a low white inn on Route 1. Behind it, the
 * galleries descend into the bank and the baths join the western wing. */
function riversideWings(b: CityMeshBuilder, rand: Random) {
  b.shoji = true;
  const wing = (a: number, c: number, z0: number, z1: number, floors: number, roof: string) => {
    b.tint('#766758').box('stone', a, c, -8, -2.66, z0, z1);
    const top = floors * 2.97 + .24;
    b.tint('#775140').box('wall', a, c, -2.67, top, z0, z1);
    for (let i = 0; i < floors; i++) {
      const y = .24 + 2.97 * i;
      gallery(b, rand, a + .11, c - .11, z1, y, 1);
      if (i > 0) gallery(b, rand, a + .11, c - .11, z0, y, -1);
      else if (a < -7) {
        // A band of high windows above the garden wall, with close timber slats.
        for (let x = a + .61; x + 2 < c; x += 2.58) {
          b.window = [rand(), WINDOW_KIND.lobby];
          b.tint('#caa475').front('glass', x, x + 1.95, 1.74, 2.76, z0 - .04);
          for (let j = 0; j < 12; j++) b.tint(timber).front('wall', x + j * .17, x + j * .17 + .08, 1.72, 2.79, z0 - .1);
        }
      }
      for (const s of [-1, 1] as const) {
        const x = (s > 0 ? c : a) + s * .03;
        for (let z = z0 + .42; z < z1 - 1.7; z += 2.7) {
          const room = rand();
          b.window = [room, room > .74 ? WINDOW_KIND.dark : WINDOW_KIND.home];
          b.tint('#cebc9a').side('glass', x, z, z + 1.54, y + .6, y + 2.36, s);
          b.tint(timber).side('wall', x + .05 * s, z + .74, z + .8, y + .6, y + 2.36, s);
        }
      }
    }
    for (let x = a + .44; x < c - 1.9; x += 2.6) {
      b.window = [rand(), WINDOW_KIND.lobby];
      b.tint('#997f60').front('glass', x, x + 1.65, -2.04, -.46, z1 + .04, 1);
    }
    hip(b, a - .72, c + .72, z0 - .82, z1 + .92, top, roof);
  };
  wing(-6.9, 12.7, 16.8, 28.1, 2, slate);
  wing(-25.4, -6.8, 10.6, 23.4, 2, '#506360');
  wing(-26.2, -9.5, 25.3, 35.86, 3, '#595659');
  wing(-40.6, -26.1, 8.2, 32.65, 3, '#4e5356');
  // Low connectors and an enclosed garden between the long wings.
  b.tint('#74503a').box('wall', -19.5, -15.6, -8, 3.1, 23.35, 25.33);
  b.tint('#606060').box('roof', -19.9, -15.2, 3.05, 3.29, 23.37, 25.31, '');
  b.tint('#656b4a').box('ground', -26.19, -7, -8, -.03, 23.38, 25.35);
  b.shoji = false;
}

/** Three-dimensional karahafu with tile rolls and two raised bargeboards.
 * The gable has a convex crown, concave shoulders and slightly upturned ends. */
function porch(b: CityMeshBuilder) {
  const crown = (u: number) => 3.43 + 1.28 * Math.cos(u * Math.PI / 2) ** 3 + .17 * u ** 8;
  const front = 3.08, width = 3.07;
  for (let i = -12; i < 12; i++) {
    const a = door + i * width / 12, c = door + (i + 1) * width / 12;
    const y = crown(i / 12), h = crown((i + 1) / 12);
    b.tint(slate);
    face(b, 'roof', [[a, y, front], [c, h, front], [c, h + .27, 7.65], [a, y + .27, 7.65]]);
    b.tint('#66615a').box('metal', a - .034, a + .034, y - .035, y + .05, front - .15, front + .46, '');
    const band = (dy: number, thickness: number, z: number, tone: string) => {
      b.tint(tone).face('floodlit', [[a, y + dy, z], [c, h + dy, z], [c, h + dy - thickness, z],
        [a, y + dy - thickness, z]], [0, 0, -1]);
    };
    band(0, .39, front, '#66422e');
    band(-.06, .038, front - .022, '#cfa86b');
    band(-.31, .075, front - .018, '#ac724d');
    b.tint(timber).face('wall', [[a, y - .35, front + .16], [c, h - .35, front + .16],
      [c, 2.82, front + .16], [a, 2.82, front + .16]], [0, 0, -1]);
  }
  b.tint('#816247').box('floodlit', door - 2.69, door + 2.69, 2.66, 2.95, 3.2, 7.61, '');
  b.tint(timber).box('wall', door - 1.05, door + 1.05, 2.77, 3.55, 3.06, 3.27, '');
  b.print = siteBoard('fukuzumiro');
  b.tint('#e4c595').front('sign', door - .97, door + .97, 2.86, 3.47, 3.04);
  for (const s of [-1, 1]) {
    const x = door + s * 2.34;
    b.tint('#908579').cylinder('stone', x, -.08, 3.8, .24, .42, 8);
    b.tint(cedar).cylinder('floodlit', x, .32, 3.8, .165, 2.38, 10);
    for (let j = 0; j < 3; j++) {
      const w = .25 + j * .125, h = 2.22 + j * .15;
      b.tint(j === 1 ? cedar : timber).box('floodlit', x - w, x + w, h, h + .15, 3.34 - .05 * j, 4.25, '');
    }
    // Scroll profile on either side of the inn's wooden tablet.
    for (let i = 0; i < 9; i++) {
      const p = door + s * (1.16 + i * .132), y = 3.17 + .086 * Math.sin(i * 1.32);
      b.tint('#bc8652').front('floodlit', p - .09, p + .09, y - .085, y + .058, 3.18);
    }
    paperLamp(b, x - s * .58, 2.72, 4.04, false, .59);
  }
  b.colour.setRGB(.56, .38, .18);
  b.soffit(door - 2.25, door + 2.25, 3.61, 7.55, 2.64);
}

/** White masonry and the timber-framed second floor of the entrance wing. */
function entranceHall(b: CityMeshBuilder, rand: Random) {
  b.tint('#736757').box('stone', -.7, 14.2, -8, .17, 7.6, 16.9);
  b.pattern = WALL_PATTERN.tile;
  b.tint(plaster).box('wall', -.7, 14.2, .16, 6.2, 7.6, 16.9);
  b.pattern = WALL_PATTERN.plain;
  hip(b, -1.57, 14.93, 6.51, 17.67, 6.2, slate);
  // Sliding doors and a transom behind the porch.
  for (let j = -3; j < 3; j++) {
    const x = door + j * .87;
    b.window = [.78, WINDOW_KIND.hall];
    b.tint('#fbe3b0').front('glass', x + .052, x + .81, .26, 2.52, 7.55);
    b.tint(cedar).box('floodlit', x - .043, x + .048, .14, 2.61, 7.44, 7.58);
  }
  b.tint(timber);
  for (const y of [.29, 2.18]) b.box('wall', door - 2.66, door + 2.65, y, y + .1, 7.43, 7.63);
  b.box('wall', -.82, 14.31, 2.86, 3.18, 7.31, 17);
  b.shoji = true;
  for (let i = 0; i < 8; i++) {
    const x = -.5 + i * 1.8;
    for (const y of i < 3 ? [.28, 3.2] : [3.2]) {
      b.window = [.32 + rand() * .66, i === 6 || i === 1 && y > 3 ? WINDOW_KIND.dark : WINDOW_KIND.home];
      b.tint('#eddabb').front('glass', x + .09, x + 1.71, y + .48, y + 2.3, 7.53);
      b.tint(timber).box('wall', x - .06, x + .06, y, y + 2.96, 7.33, 7.61);
      for (let j = 1; j < 4; j++) b.front('wall', x + j * .45, x + j * .45 + .04, y + .48, y + 2.3, 7.46);
      b.front('wall', x, x + 1.8, y + 1.95, y + 2.02, 7.43);
    }
  }
  b.tint('#844634').box('wall', -.54, 14.05, 4.01, 4.1, 6.95, 7.05, '');
  for (let i = 0; i <= 58; i++)
    b.front('wall', -.5 + i * .25, -.443 + i * .25, 3.21, 4.05, 7);
  b.tint(cedar).box('wall', -.7, 14.11, 3.15, 3.29, 6.95, 7.61, '');
  // The east side is the first elevation seen over Chitose-bashi.
  for (const y of [.28, 3.2]) for (let j = 0; j < 4; j++) {
    const z = 8.22 + 2.08 * j;
    b.window = [.2 + rand() * .8, WINDOW_KIND.home];
    b.tint('#eed9b3').side('glass', 14.24, z, z + 1.66, y + .68, y + 2.32, 1);
    b.tint(timber).side('wall', 14.32, z + .78, z + .86, y + .64, y + 2.37, 1);
    b.box('wall', 14.18, 14.52, y + 2.32, y + 2.43, z - .15, z + 1.82, '');
  }
  b.shoji = false;
  porch(b);
}

function stoneLantern(b: CityMeshBuilder, x: number, z: number) {
  b.tint('#968978').box('stone', x - .36, x + .36, -.7, .24, z - .36, z + .36);
  b.cylinder('stone', x, .24, z, .18, .8, 8);
  b.box('stone', x - .32, x + .32, .98, 1.1, z - .32, z + .32);
  b.colour.setRGB(1.6, .98, .33);
  b.box('lamp', x - .17, x + .17, 1.1, 1.51, z - .17, z + .17, 'bt');
  b.beacon(x, 1.31, z, 1.3, .55, .19, .39);
  for (const s of [-1, 1]) for (const t of [-1, 1]) {
    const u = x + s * .19, v = z + t * .19;
    b.tint('#756b5e').box('stone', u - .05, u + .05, 1.09, 1.52, v - .05, v + .05);
  }
  b.tint('#747954').cylinder('stone', x, 1.5, z, .5, .13, 6);
  b.cylinder('stone', x, 1.63, z, .31, .1, 6);
  b.cylinder('stone', x, 1.73, z, .105, .21, 6);
}

/** The steep outside edge of the bend rises by almost half a metre here.
 * Let the apron pick up the actual kerb profile before levelling at the doors. */
function ramp(b: CityMeshBuilder, layout: PeriodCityLayout, site: PeriodLandmark,
  centre: number, half: number, left: number, right: number, level: number, front: number) {
  const at = poseAt(layout.course, site.p), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const kerb = (x: number): Vec3 => {
    const a = poseAt(layout.course, site.p - x), d = a.width + .365;
    const dx = a.x + d * Math.cos(a.heading) - at.x, dz = a.z - d * Math.sin(a.heading) - at.z;
    const h = .18 * Math.min(1, Math.max(0, Math.abs(x - centre) - half));
    return [-s * dx - c * dz, a.y - at.y + .009 + h, c * dx - s * dz - at.width];
  };
  const edges = [left, centre - half - 1, centre - half, centre, centre + half, centre + half + 1, right];
  for (let i = 1; i < edges.length; i++) {
    const a = edges[i - 1]!, d = edges[i]!;
    b.tint('#a28f7d');
    face(b, 'ground', [kerb(a), kerb(d), [d, level, front], [a, level, front]]);
  }
  for (const x of [left, right]) {
    const [u, y, z] = kerb(x);
    face(b.tint('#797365'), 'ground', [[u, y, z], [x, level, front], [x, -1.7, front], [u, -1.7, z]],
      [Math.sign(x - centre), 0, 0]);
  }
}

function approach(b: CityMeshBuilder, layout: PeriodCityLayout, site: PeriodLandmark) {
  ramp(b, layout, site, -site.approachOffset!, site.approach! / 2, 4.2, 13.8, .04, 3.24);
  b.tint('#8e7f6d').box('stone', 4.2, 13.8, -1.7, .04, 3.24, 7.62, 't');
  b.tint('#baab92').flat('ground', 4.2, 13.8, 3.24, 7.62, .04);
  b.tint('#baac92').box('stone', door - 2.83, door + 2.83, .04, .16, 6.94, 7.64);
  for (const s of [-1, 1]) {
    stoneLantern(b, door + s * 4.04, 3.87);
    b.wallLamp(door + s * 1.76, 2.35, 4.04, .84, site.p - door);
  }
  if (shopPools.value) {
    b.print = [0, 0, 1, 1];
    b.colour.setRGB(.54, 0, 3.69);
    b.flat('pool', door - 3.19, door + 3.19, 6.94, 3.25, .056);
  }
}

function garden(b: CityMeshBuilder, rand: Random) {
  // A stone terrace fills the corner between Chitose's abutment and the
  // entrance. Its low parapet turns away with the edge of the river.
  let near = 17.92;
  for (const [x, a, c] of [[17.92, 3.26, 9.1], [18.71, 9.1, 12.51], [19.7, 12.51, 16.95]] as const) {
    b.tint('#756c60').box('stone', 13.74, x, -8, -.42, a, c, 't');
    b.tint('#707446').flat('ground', 13.74, x, a, c, -.42);
    b.tint('#73695f').box('stone', x, x + .27, -8, .31, a, c);
    b.tint('#aa9784').box('stone', x - .05, x + .32, .3, .43, a, c, '');
    if (near < x) {
      b.tint('#73695f').box('stone', near, x, -.44, .31, a, a + .27);
      b.tint('#aa9784').box('stone', near - .05, x - .05, .3, .43, a, a + .32, '');
    }
    near = x;
  }
  for (let i = 0; i < 4; i++)
    b.plant(FLORA_KIND.bush, 14.42 + .93 * i, -.43, 3.98, i * 1.92, 1.56, .22, .36, .1, 78 + i);
  b.plant(FLORA_KIND.pine, 16.84, -.54, 6.62, 1.5, .62, .13, .28, .14, 95);
  b.plant(FLORA_KIND.maple, 17.68, -.54, 13.85, .1, .85, .23, .39, .15, 96);
  // Japanese maple and low mossy stones beside the entrance. Keep the
  // trunk back from the footway and the crown out of the through lane.
  b.tint('#666344').box('ground', -.66, 4.19, -1.34, .26, 2.96, 7.57);
  b.plant(FLORA_KIND.maple, 1.5, .19, 5.22, .3, .82, .24, .42, .15, 41);
  for (let i = 0; i < 6; i++) {
    const x = -.14 + i * .72;
    rock(b, [x, .26, 3.38], .37 + .21 * rand(), .36 + .21 * rand(), true, rand);
    b.plant(FLORA_KIND.bush, x, .25, 4.24, i * 1.88, .75 + .47 * rand(), .19, .37, .13, 8 + i);
  }
  // The bend draws away from the west wing, leaving a walled garden.
  b.tint('#615f48').box('ground', -42.7, -12, -8, 1.52, 2.74, 10.55);
  b.tint('#756b62').box('stone', -42.8, -11.87, .09, 2.03, 2.7, 3.44);
  for (let j = 0; j < 5; j++) {
    const x = -15.23 - 6.22 * j;
    b.plant(j % 2 ? FLORA_KIND.pine : FLORA_KIND.maple, x, 1.36, 5.18, j * 1.17,
      .64 + .15 * rand(), .2, .4, .14, 51 + j);
  }
  for (let j = 0; j < 24; j++)
    b.plant(FLORA_KIND.bush, -12.9 - j * 1.24, 1.41, 4.04, 2.36 * j, 1.42 + rand() * .36, .17, .3, .12, j);
  // Stagger the low, stone-faced terraces along the triangular outer verge.
  for (let i = 0; i < 5; i++) {
    const x = -27.7 - i * 2.75, z = -.96 - i * 1.44, y = 1.67 + i * .1;
    b.tint('#877a6b').box('stone', x - 1.38, x + 1.38, .21, y, z, 2.77);
    b.tint('#62633f').flat('ground', x - 1.28, x + 1.28, z + .12, 2.74, y + .014);
    if (i === 1 || i === 4)
      b.plant(FLORA_KIND.pine, x, y - .09, z + 2.05, i, .83, .18, .34, .13, 83 + i);
    for (let j = -1; j < 2; j++) {
      if (j || i % 2) rock(b, [x + j * .81, y, z + .46], .45, .3 + .29 * rand(), true, rand);
      b.plant(FLORA_KIND.bush, x + j * .81, y, z + 1.17, i + j, 1.2, .26, .39, .09, 92 + j);
    }
    if (i % 2 === 0) flowerBox(b, x, y, z + .29, false, 19 + i);
  }
}

/** Clumps of evergreen planting leave open views of the stream from the
 * galleries. Turn the low rock beds with each setback of the river façade. */
function riverGarden(b: CityMeshBuilder, rand: Random, p: number) {
  for (const [x0, x1, z0, z1, lamp] of RIVER_GARDEN) {
    b.tint('#6a7451').box('ground', x0, x1, -1.32, -.09, z0, z1);
    b.tint('#716456').box('stone', x0, x1, -.74, .04, z1 - .18, z1);
    b.tint('#9e9380').flat('ground', x0, x1, z0, z0 + 1.45, -.073);
    stoneLantern(b, lamp, z1 - 1.53);
    b.wallLamp(lamp, 1.33, z1 - 1.53, .54, p - lamp);
    for (let x = x0 + .86; x < x1 - .5; x += 1.1 + rand() * .74) {
      if (Math.abs(x - lamp) < 1.22) continue;
      const z = z1 - .92 - rand() * (z1 - z0 - 3);
      rock(b, [x, -.12, z - .28], .45 + rand() * .56, .25 + .58 * rand(), true, rand);
      b.plant(FLORA_KIND.bush, x + .41, -.19, z, 6 * rand(), .84 + 1.12 * rand(), .23, .4, .18, x);
    }
  }
  b.plant(FLORA_KIND.maple, -38.27, -.24, 37.71, .64, .82, .28, .4, .14, 88);
  b.plant(FLORA_KIND.pine, -22.72, -.24, 38.29, 2, .65, .14, .27, .13, 47);
  b.plant(FLORA_KIND.maple, -.18, -.24, 32.54, .52, .72, .24, .44, .19, 81);
}

/** Open timber carriage shelter under a shallow sheet-metal roof. */
function shelter(b: CityMeshBuilder, layout: PeriodCityLayout, site: PeriodLandmark) {
  const drive = layout.street.approaches?.find(l => l.side === 1 && l.p === 1010);
  if (drive) ramp(b, layout, site, site.p - drive.p, drive.approach! / 2, -11.8, -.86, .62, 3.93);
  b.tint('#978674').box('stone', -11.8, -.86, -1.8, .62, 3.93, 10.87);
  for (const x of [-11.58, -1.22]) for (const z of [4.3, 9.83])
    b.tint(cedar).box('wall', x - .09, x + .09, .62, 3.53, z - .09, z + .09);
  b.tint(timber).box('wall', -11.91, -.79, 3.38, 3.57, 3.86, 10.61, '');
  b.tint('#5a6460').gableRoof('roof', -11.84, -.86, 3.78, 10.31, 3.56, .72);
  b.tint('#967456').gableEnds('wall', -11.84, -.86, 3.78, 10.31, 3.56, .72);
  b.colour.setRGB(.61, .51, .4);
  b.soffit(-11.46, -1.09, 4.01, 9.69, 3.37);
  for (const x of [-9.6, -6.3, -3]) {
    b.tint('#e3dcc5').flat('floodlit', x - 1.27, x - 1.19, 4.38, 9.76, .637);
    b.colour.setRGB(1.05, .93, .77);
    b.box('lamp', x - .81, x + .81, 3.27, 3.36, 4.27, 4.4, '');
    b.wallLamp(x, 3.23, 4.34, -.63, site.p - x);
  }
  if (!drive) return;
  const a = poseAt(layout.course, site.p);
  b.frame(a.x + Math.cos(a.heading) * a.width, a.y + .62, a.z - Math.sin(a.heading) * a.width, a.heading + Math.PI / 2);
  parkedCar(b, -9.23, 5.05, new Color('#d6c7a6'));
}

export function fukuzumiro(b: CityMeshBuilder, layout: PeriodCityLayout, site: PeriodLandmark) {
  const a = poseAt(layout.course, site.p), rand = seeded(1887);
  const { print, pattern, shoji, shojiMood, window } = b;
  b.frame(a.x + Math.cos(a.heading) * a.width, a.y, a.z - Math.sin(a.heading) * a.width, a.heading + Math.PI / 2);
  b.pattern = WALL_PATTERN.plain;
  b.shojiMood = 2;
  riversideWings(b, rand);
  entranceHall(b, rand);
  approach(b, layout, site);
  garden(b, rand);
  riverGarden(b, rand, site.p);
  shelter(b, layout, site);
  b.print = print;
  b.pattern = pattern;
  b.shoji = shoji;
  b.shojiMood = shojiMood;
  b.window = window;
  b.frame(0, 0, 0, 0);
}
