import { Color } from 'three';
import { isRealPicture } from '../graphics';
import { parkedCar } from './buildings';
import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WINDOW_KIND } from './geometry';
import { poseAt, type PeriodCityCourse, type PeriodLandmark } from './layout';
import { shopTileIndex, shopTilePrint } from './shop-tiles';
import { counterNoren } from './noren';
import { siteBoard } from './signs';
import { yumotoCurve, yumotoRailway } from './yumoto-railway';
import { taxiLanterns } from './yumoto-inn';

const cream = '#f2ebd4', steel = '#36424a', canvas = '#1b594a', blue = '#89b4d6', asphalt = '#756f6c';

/** The souvenir arcade had three scalloped bays under a common green cover. */
function arcade(b: CityMeshBuilder): void {
  for (let bay = 0; bay < 3; bay++) {
    const x = -10 + bay * 2.5;
    const edge = (i: number, lift = 0): Vec3 => [x + i * .3125, 2.39 + .58 * Math.sin(i * Math.PI / 8) + lift, -2.74];
    for (let i = 0; i < 8; i++) {
      const u = x + i * .3125;
      const points = [edge(i), edge(i + 1), [u + .3125, 3.55, -.28], [u, 3.55, -.28]] as const;
      const dx = (edge(i)[1] - edge(i + 1)[1]) / .3125, scale = Math.hypot(dx, 1, .31);
      b.tint('#17725b').face('floodlit', points, [dx / scale, 1 / scale, -.31 / scale]);
      b.tint('#183f36').face('metal', points, [-dx / scale, -1 / scale, .31 / scale]);
      b.tint(cream).face('floodlit', [edge(i), edge(i + 1), edge(i + 1, .075), edge(i, .075)], [0, 0, -1]);
    }
  }
  for (const x of [-10, -7.5, -5, -2.5])
    b.tint(cream).cylinder('metal', x, 0, -2.71, .042, 2.43, 6);
  for (const side of [-1, 1] as const) {
    const x = side < 0 ? -10 : -2.5;
    b.tint(canvas).face('floodlit', [[x, 2.39, -2.74], [x, 2.39, -.28], [x, 3.55, -.28]], [side, 0, 0]);
  }
  b.tint(cream).box('metal', -8.94, -3.26, 3.63, 4.66, -.52, -.32);
  b.print = siteBoard('yumotoShops');
  b.tint('#fffdf6').front('sign', -8.9, -3.3, 3.67, 4.62, -.538);
}

/** Look into the at-grade concourse from the taxi square. The left of
 * the entrance in that view (+X) is the coffee shop beside the tracks. */
function hall(b: CityMeshBuilder): void {
  b.tint('#cdc4b5').box('wall', -10, 10, 0, 3.56, 0, 18, 'bft');
  for (const x of [-2.5, 3] as const)
    b.tint('#b8a894').side('wall', x, 0, 4, 0, 3.56, x < 0 ? 1 : -1);
  b.tint(blue).box('floodlit', -10.26, 10.26, 3.5, 5.21, -.36, 18.18, '');
  b.tint('#58768f').box('metal', -10.31, 10.31, 5.21, 5.29, -.39, 18.21);
  for (let y = 3.61; y < 5.21; y += .16) {
    b.tint('#547697').front('floodlit', -10.26, 10.26, y, y + .033, -.378);
    b.side('floodlit', -10.278, -.36, 18.18, y, y + .033, -1);
  }
  // Set the nameboard up on iron feet, clear of the corrugated fascia.
  for (const x of [-1.5, 1.1, 3.7]) b.tint(steel).box('metal', x - .06, x + .06, 5.28, 6.52, .18, .31);
  b.tint('#daddd8').box('metal', -2.15, 4.35, 5.41, 6.79, -.02, .18, '');
  b.print = siteBoard('yumotoStation');
  b.tint('#fffbed').front('sign', -2.12, 4.32, 5.45, 6.75, -.035);
  b.side('sign', -10.303, 4.58, 10.22, 3.83, 4.97, -1);

  const shop = (name: string, a: number, d: number, z: number, side = false) => {
    const real = isRealPicture();
    if (real) {
      b.print = shopTilePrint(shopTileIndex(name));
      b.colour.setRGB(.13, 1.24, 0);
    } else {
      b.window = [.28, WINDOW_KIND.hall];
      b.tint('#584940');
    }
    if (side) b.side(real ? 'shop' : 'glass', z, a, d, .13, 2.89, -1);
    else b.front(real ? 'shop' : 'glass', a, d, .13, 2.89, z);
  };
  for (const [a, d] of [[-10, -2.5], [3, 10]] as const)
    b.tint('#ebd5aa').front('wall', a, d, 0, 3.56, 0);
  for (const [i, name] of ['souvenirs', 'buns', 'tea'].entries())
    shop(name, -9.94 + i * 2.5, -7.56 + i * 2.5, -.038);
  if (isRealPicture()) counterNoren(b, -6.25, 2.78, -.038, '甘味');
  shop('kissaten', 3.14, 9.88, -.04);
  for (let i = 0; i <= 4; i++) {
    const x = 3.08 + i * 1.71;
    b.tint('#973828').box('metal', x - .058, x + .058, 0, 2.95, -.106, 0);
  }
  for (const [i, name] of ['wagashi', 'souvenirs', 'travel', 'soba'].entries())
    shop(name, .18 + i * 4.48, 4.35 + i * 4.48, -10.04, true);
  b.tint('#d6d0bf').box('metal', -11.34, -10, 2.89, 3.16, 0, 18);
  b.tint(canvas).box('floodlit', -11.37, -11.3, 2.81, 3.13, 0, 18);
  b.colour.setRGB(.79, .65, .44);
  b.soffit(-11.28, -10.07, .08, 17.94, 2.87);
  for (let i = 0; i <= 4; i++) {
    const z = .1 + i * 4.45;
    b.tint(cream).box('metal', -11.21, -11.07, 0, 2.93, z - .072, z + .072);
  }

  arcade(b);
  // Cream stripes on green canvas over the café.
  for (let i = 0; i < 30; i++) {
    const x = 3 + i * 7 / 30, u = x + 7 / 30;
    b.tint(i % 2 ? cream : canvas).face('floodlit', [[x, 2.51, -1.72], [u, 2.51, -1.72],
      [u, 3.31, -.15], [x, 3.31, -.15]], [0, .89, -.45]);
  }
  b.tint(canvas).box('floodlit', 3, 10, 2.3, 2.52, -1.73, -1.67, '');
  b.tint('#d4ba83').box('floodlit', 3, 10, 3.29, 4.01, -.56, 0);
  b.print = siteBoard('yumotoCafe');
  b.tint(cream).front('sign', 4.75, 8.25, 3.29, 4.01, -.58);

  // The concourse recedes behind a folded white pelmet and manual gates.
  b.tint('#b8b5ab').front('wall', -2.5, 3, 0, 3.6, 4);
  shop('reception', -2.4, 2.9, 3.98);
  for (const x of [-1.72, -.38, .96, 2.3]) {
    b.tint('#416766').box('metal', x - .17, x + .17, 0, .87, .68, 2.07);
    b.tint('#bdc1b5').box('metal', x - .18, x + .18, .87, .97, .66, 2.09);
  }
  b.tint(steel).box('metal', -2.5, 3, 3.16, 3.42, -2.85, 4);
  for (let i = 0; i < 11; i++) {
    const x = -2.25 + .5 * i;
    b.tint(cream).face('floodlit', [[x - .25, 3.31, -2.86], [x, 3.04, -2.93],
      [x + .25, 3.31, -2.86], [x, 3.58, -2.93]], [0, 0, -1]);
  }
  b.colour.setRGB(1, .78, .56);
  b.soffit(-2.49, 2.99, -2.79, 3.97, 3.14);
  b.soffit(-9.91, -2.55, -1.26, -.08, 2.96);
  b.soffit(3.12, 9.87, -1.02, -.1, 2.81);
  b.print = [0, 0, 1, 1];
  b.colour.setRGB(.82, 0, 4.3);
  b.flat('pool', -10.4, 10.4, -4.5, .12, .04);

  // A low service eave over the windows facing the approach from Odawara.
  b.tint('#b3b3a6').box('metal', -10.02, 9.85, 2.84, 3.1, 17.98, 19.46);
  b.tint('#5d7d99').box('floodlit', -10.04, 9.88, 2.69, 3.13, 19.41, 19.52);
  for (let i = 0; i < 6; i++) {
    const x = -9.7 + i * 3.28, sill = i === 1 ? .09 : 1.13;
    b.tint(steel).front('metal', x, x + 2.87, sill, 2.47, 18.04, 1);
    b.window = [.23, WINDOW_KIND.hall];
    b.tint('#594c3d').front('glass', x + .09, x + 2.78, sill + .09, 2.4, 18.078, 1);
    for (const u of [.98, 1.89]) b.tint(steel).front('metal', x + u, x + u + .07, sill, 2.4, 18.11, 1);
    if (i % 2 === 0) {
      b.colour.setRGB(.84, .68, .47);
      b.soffit(x + .17, x + 2.61, 18.15, 19.37, 2.82);
      b.box('lamp', x + .66, x + 2.23, 2.54, 2.63, 18.09, 18.21, '');
    }
  }
}

/** The east end narrows into a covered walk beside the platform fence. */
function eastWalk(b: CityMeshBuilder): void {
  b.tint('#afada4').box('stone', -38, -21, -1.1, .07, 2.36, 5.6);
  b.tint('#667778').box('metal', -38, -21, 2.93, 3.22, 2.28, 5.72);
  b.tint('#b4c4cb').front('floodlit', -38, -21, 2.89, 3.17, 2.24);
  b.colour.setRGB(.72, .64, .52);
  b.soffit(-37.93, -21.07, 2.32, 5.58, 2.92);
  for (let x = -37.6; x < -21; x += 4) {
    b.tint('#878a83').box('metal', x - .086, x + .086, .07, 2.98, 5.15, 5.32);
    b.box('metal', x - .075, x + .075, 2.79, 2.94, 2.31, 5.62);
    if (x + 2.6 > -21) continue;
    b.colour.setRGB(.91, .78, .59);
    b.box('lamp', x + .7, x + 2.6, 2.73, 2.8, 2.67, 2.81, '');
  }
  // Low backs and slats of the waiting benches. The planting beds are on
  // the inland side of the canopy posts, beyond the pedestrian route.
  for (const x of [-35.62, -27.62]) {
    b.tint('#6c4b30');
    for (let i = 0; i < 3; i++) {
      b.box('metal', x - 1.41, x + 1.41, .51, .57, 4.33 + i * .17, 4.48 + i * .17);
      b.box('metal', x - 1.41, x + 1.41, .66 + i * .148, .78 + i * .148, 4.79, 4.87);
    }
    for (const u of [-1.08, 1.08]) {
      b.tint(steel).box('metal', x + u, x + u + .09, .06, .55, 4.44, 4.81);
      b.box('metal', x + u, x + u + .09, .55, 1.06, 4.86, 4.94);
    }
    b.tint('#958f84').box('stone', x - 2.98, x + 2.98, -.42, .52, 6.95, 8.53);
    for (let i = -2; i <= 2; i++)
      b.plant(FLORA_KIND.bush, x + i * 1.06, .48, 7.7, i * 1.3, 1.06, .14, .32, .13, Math.round(3 * x + i + 180));
    b.plant(FLORA_KIND.maple, x, .46, 7.95, x, .48, .16, .35, .13, Math.round(6 * x + 310));
  }
}

/** The ticket hall is behind the rank on the climb. A low shelter over the
 * loading island leaves the upper galleries of the hotel in view. The posts
 * follow the back rail so neither the queue nor its doors cross the walk. */
function rankShelter(b: CityMeshBuilder): void {
  const frame = '#33424b', roof = '#27605c';
  const { print } = b;
  b.tint(roof).box('metal', 2.56, 4.88, 2.62, 2.79, -20.22, -4.2);
  b.tint(cream).box('metal', 2.53, 4.91, 2.64, 2.68, -20.24, -4.18);
  b.tint(frame).box('metal', 2.54, 2.69, 2.48, 2.62, -20.21, -4.21);
  b.colour.setRGB(.76, .52, .25);
  b.soffit(2.59, 4.86, -20.2, -4.22, 2.61);
  for (const z of [-19.8, -16, -12.2, -8.4, -4.6]) {
    b.tint(frame).box('metal', 4.32, 4.46, .14, 2.61, z - .07, z + .07);
    b.box('metal', 2.6, 4.85, 2.49, 2.61, z - .062, z + .062);
    b.tint('#dbc298').box('metal', 4.29, 4.49, .14, .52, z - .1, z + .1);
    b.colour.setRGB(.45, .25, .09);
    b.side('lamp', 4.31, z - .045, z + .045, .52, 2.48, -1);
  }
  // Enamel case with individual amber tube letters on the street face.
  const sign = -19.8;
  b.tint(frame).box('metal', 2.49, 2.72, 2.38, 3.21, sign, sign + 2.5);
  b.colour.setRGB(2.6, 1.27, .246);
  const tube = (a: number, h: number, c: number, k: number) => {
    const dz = c - a, dy = k - h, r = .039 / Math.hypot(dz, dy);
    const edge = (z: number, y: number, side: number): Vec3 =>
      [2.477, 2.52 + y + side * dz * r, sign + .22 + z - side * dy * r];
    b.face('lamp', [edge(a,h,-1), edge(c,k,-1), edge(c,k,1), edge(a,h,1)], [-1, 0, 0]);
  };
  tube(0,.51,.45,.51); tube(.225,.53,.225,0);
  tube(.51,0,.72,.55); tube(.72,.55,.93,0); tube(.58,.2,.86,.2);
  tube(1.06,0,1.46,.54); tube(1.06,.54,1.46,0);
  tube(1.66,.51,2.02,.51); tube(1.84,.52,1.84,.02); tube(1.66,.035,2.02,.035);
  b.print = [0, 0, 1, 1];
  for (const z of [-19.2, -13.5, -7.8]) {
    b.colour.setRGB(.68, .38, .145);
    b.side('lamp', 2.52, z - .96, z + 1.46, 2.52, 2.58, -1);
    b.colour.setRGB(1.64, .08, 1.68);
    b.flat('pool', 2.96, 4.42, z - 2.8, z + 2.8, .15);
    b.flat('pool', -1.77, 2.9, z - 2.8, z + 2.8, .018);
  }
  b.print = print;
}

/** The taxis face the ticket gates. The roof globes, belt trim, side
 * markers and running lights pick out each dark body from the road. */
function rankLights(b: CityMeshBuilder, z: number): void {
  b.colour.setRGB(.26, .145, .061);
  b.side('lamp', .701, z + .32, z + 4.17, .69, .716, -1);
  b.side('lamp', .862, z + 1.54, z + 2.74, 1.32, 1.36, -1);
  for (const x of [.94, 2.16]) {
    b.colour.setRGB(1.8, .014, .002);
    b.front('lamp', x - .156, x + .156, .536, .679, z + .004);
    b.colour.setRGB(1.18, .76, .4);
    b.front('lamp', x - .155, x + .155, .532, .644, z + 4.4, 1);
  }
  b.colour.setRGB(2.15, .035, .012);
  b.side('lamp', .706, z + .055, z + .23, .55, .68, -1);
  b.colour.setRGB(1.6, .25, .02);
  b.side('lamp', .706, z + 4.08, z + 4.31, .55, .67, -1);
}

/** The taxi queue points into the square. Its loading island leaves a
 * continuous walking route from the café past the ticket gates. */
function taxis(b: CityMeshBuilder): void {
  b.tint('#b9b1a2').box('stone', -11.45, 10.36, -.02, .14, -3.26, 18.24);
  b.tint('#d4cfc0').box('stone', 2.94, 4.66, -.02, .14, -25.8, -3.26);
  b.tint(cream);
  for (let z = -25.65; z < -3.3; z += 2.2)
    b.cylinder('metal', 4.47, .14, z, .044, .84, 6);
  for (const h of [.51, .93]) b.box('metal', 4.43, 4.51, h, h + .056, -25.65, -3.25, '');
  const black = new Color('#232933');
  const fleet = ['#1c493d', '#1b3555', '#98603e', '#183f43'];
  if (isRealPicture()) rankShelter(b);
  b.tint(cream).flat('wall', .05, .19, -26.25, -4.1, .022);
  for (const [i, z] of [-8.9, -14.6, -20.3, -26].entries()) {
    b.tint(cream).flat('wall', .18, 2.79, z - .22, z - .1, .022);
    if (b.eveningCab) {
      // The nose follows local +Z. Keep the shadow inside the tyre patches.
      b.eveningCab(1.55, z + 2.2, fleet[i]!);
      b.tint('#211f26').flat('metal', .765, 2.335, z + .24, z + 4.15, .014);
      continue;
    }
    parkedCar(b, 1.55, z, black);
    if (isRealPicture()) rankLights(b, z);
    b.tint('#c1b48c').side('metal', .706, z + .45, z + 4.01, .68, .72, -1);
    b.tint('#d7d5ce').box('metal', 1.25, 1.85, 1.36, 1.4, z + 1.96, z + 2.23);
    b.colour.setRGB(1.32, 1.04, .71);
    b.box('lamp', 1.31, 1.79, 1.39, 1.56, z + 2, z + 2.19);
  }
}

/** Flat station forecourt, joined to Route 1 along the changing grade. */
function square(b: CityMeshBuilder, course: PeriodCityCourse, site: PeriodLandmark): void {
  const at = poseAt(course, site.p), c = Math.cos(at.heading), s = Math.sin(at.heading);
  const half = site.approach! / 2;
  b.tint('#61584f').box('stone', -31.8, 31.8, -2, 0, 2.4, 40.8, 'ftb');
  // The taxis keep the square and its mouth as bare as the road.
  const snow = b.snow, bare = isRealPicture() ? 0 : snow;
  b.snow = bare;
  b.tint(asphalt).flat('ground', -31.8, 31.8, 2.4, 27.79, 0);
  b.snow = snow;
  const kerb = (x: number, drive: boolean): Vec3 => {
    const t = poseAt(course, site.p + x), d = t.width + (drive ? .36 : 1.53);
    const dx = t.x - Math.cos(t.heading) * d - at.x, dz = t.z + Math.sin(t.heading) * d - at.z;
    return [dz * c + dx * s, t.y - at.y - (drive ? .184 : .03), dz * s - dx * c - at.width];
  };
  for (const [x, u] of [[-31.8, -19], [-19, -half], [-half, half], [half, 18], [18, 31.8]] as const) {
    const drive = x === -half;
    b.snow = drive ? bare : snow;
    b.tint(drive ? asphalt : '#b9b1a2').face('ground', [kerb(x, drive), kerb(u, drive),
      [u, 0, 2.4], [x, 0, 2.4]], [0, 1, 0]);
  }
  b.snow = snow;
  for (const x of [-28, -24, 7, 12, 17, 22, 27]) {
    b.tint('#968d81').box('stone', x - 1.49, x + 1.49, -.08, .44, 2.41, 3.24);
    b.tint('#473932').flat('ground', x - 1.4, x + 1.4, 2.49, 3.16, .454);
    for (const u of [-.94, 0, .94])
      b.plant(FLORA_KIND.bush, x + u, .39, 2.8, x + u, .76, .18, .34, .11, Math.round((x + u) * 5 + 200));
  }
  // The narrow railway office and rail fence beyond the taxi rank.
  b.tint('#d6d1c1').box('wall', 2.5, 6.5, 0, 2.92, 22.8, 27);
  b.tint('#565853').gableRoof('roof', 2.22, 6.78, 22.5, 27.27, 2.88, .65);
  b.tint(cream).gableEnds('wall', 2.5, 6.5, 22.8, 27, 2.88, .65);
  b.window = [.32, WINDOW_KIND.hall];
  b.tint('#594c3d').front('glass', 2.89, 4.5, 1.12, 2.34, 22.77);
  b.tint(steel).front('metal', 5, 5.97, 0, 2.34, 22.77);
  b.tint(cream).front('lamp', 5.04, 5.93, 2.37, 2.45, 22.74);
  for (let x = 7; x < 32; x += 2)
    b.tint('#5d4334').box('metal', x - .07, x + .07, -.03, 1.37, 26.48, 26.62);
  for (const h of [.38, .79, 1.2]) b.box('metal', 6.5, 31.8, h, h + .085, 26.48, 26.57);
}

export function yumotoStation(b: CityMeshBuilder, course: PeriodCityCourse, site: PeriodLandmark): void {
  const { print, window } = b;
  const at = poseAt(course, site.p), s = Math.sin(at.heading), c = Math.cos(at.heading), level = at.y + .2;
  // Local +X follows the street uphill, +Z runs inland from the road edge.
  const frame = (x: number, z: number, h: number, turn = 0) =>
    b.frame(at.x + s * x - c * (at.width + z), level + h, at.z + c * x + s * (at.width + z), at.heading - Math.PI / 2 + turn);
  yumotoRailway(b, course, level);
  frame(0, 0, 0);
  yumotoCurve(b, course, at);
  square(b, course, site);
  if (isRealPicture()) taxiLanterns(b, site.p);
  eastWalk(b);
  // In the empty bays between the platform benches, against the back
  // rail of the covered walk. The doors fold inward, clear of the beds.
  if (b.callBox) for (const x of [-31.6, -23.6]) {
    b.callBox(x, .07, 4.73);
    b.wallLamp(x, 2.22, 4.18, .75, site.p + x);
  }
  for (let i = 0; i < 13; i++) {
    const cedar = i % 4 !== 1;
    b.plant(cedar ? FLORA_KIND.cedar : FLORA_KIND.maple, -26 + 4.52 * i, -.05, 38 + .85 * Math.sin(i * 7),
      i * .57, .82 + .14 * Math.sin(i * 2.4), cedar ? .094 : .18, cedar ? .244 : .33, .088, 147 + i);
  }
  // The 1974 entrance faced up the line across the forecourt, oblique
  // to the road. The arcade wraps around the street-facing end wall.
  frame(-2, 13.9, 0, -Math.PI / 2 + .2);
  taxis(b);
  frame(-2, 13.9, .14, -Math.PI / 2 + .2);
  hall(b);
  b.print = print;
  b.window = window;
  b.frame(0, 0, 0, 0);
}
