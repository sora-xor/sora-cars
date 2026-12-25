import { Vector3 } from 'three';
import { tozanCoach } from './deyama';
import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { OHIRADAI, ohiradaiPlatforms, poseAt, seeded, type PeriodCityCourse, type PeriodCityLayout } from './layout';
import { isRealPicture } from '../graphics';
import { REAL_VENDING_FRONTS, realTilePrint } from '../real/city';
import { shopTileIndex, shopTilePrint } from './shop-tiles';
import { shopPools } from './shop-light';
import { siteBoard } from './signs';

const floor = .45, rail = -5.7, platform = 1, timber = '#67463a', fascia = '#e6d8bd', copper = '#6a9386';

/** The road keeps climbing past the little level entrance building. Take the
 * apron down to the actual kerb cut, including the metre of taper either side. */
function entrance(b: CityMeshBuilder, course: PeriodCityCourse) {
  const at = poseAt(course, OHIRADAI.p), c = Math.cos(at.heading), s = Math.sin(at.heading);
  b.frame(at.x, at.y, at.z, at.heading + Math.PI / 2);
  const half = OHIRADAI.approach! / 2;
  const edge = (x: number, lift = 0): Vec3 => {
    const a = poseAt(course, OHIRADAI.p - x), d = a.width + .36;
    const dx = a.x + Math.cos(a.heading) * d - at.x, dz = a.z - Math.sin(a.heading) * d - at.z;
    const kerb = Math.min(1, Math.max(0, Math.abs(x) - half));
    return [-s * dx - c * dz, a.y - at.y + .007 + .18 * kerb + lift, c * dx - s * dz];
  };
  const cuts = [-8, -half - 1, -half, 0, half, half + 1, 8];
  for (let i = 1; i < cuts.length; i++) {
    const l = cuts[i - 1]!, r = cuts[i]!;
    b.tint('#99918a').face('ground', [edge(l), edge(r), [r, floor, 6.8], [l, floor, 6.8]], [0, 1, -.14]);
    if (shopPools.value) {
      // The illuminated apron follows the same twists as the kerb.
      b.print = [.5 + l / 16, 0, .5 + r / 16, 1];
      b.colour.setRGB(.31, 1.2, 2.4);
      b.face('pool', [[l, floor + .01, 6.8], [r, floor + .01, 6.8], edge(r, .01), edge(l, .01)], [0, 1, -.14]);
    }
  }
  for (const x of [-8, 8]) b.tint('#726f65').face('stone', [edge(x), [x, floor, 6.8],
    [x, -1.5, 6.8], edge(x, -1.5)], [Math.sign(x), 0, 0]);
  b.tint('#777065').box('stone', -8, 8, -4, floor, 6.8, 13, 'ft');
  b.tint('#aaa397').flat('ground', -8, 8, 6.8, 13, floor);
  if (shopPools.value) {
    b.print = [0, 0, 1, 1];
    b.colour.setRGB(.31, 0, 1.2);
    b.flat('pool', -8, 8, 8, 6.8, floor + .01);
  }

  // The May 1986 frontage had a pair of vending machines left of the
  // passage and the local inn bureau on the right beneath its own sign.
  b.tint('#ded7bf').box('floodlit', 1.25, 5.28, floor, 3.69, 9.73, 12.65);
  b.box('floodlit', -5.46, -1.27, floor, 3.69, 8.82, 12.65);
  b.box('floodlit', -1.27, 1.25, 2.99, 3.69, 9.73, 12.65);
  b.box('floodlit', 4.44, 5.28, floor, 3.69, 8.82, 9.73);
  b.box('floodlit', 1.25, 2.03, floor, 3.69, 8.82, 9.73);
  b.box('floodlit', 1.25, 5.28, 2.91, 3.69, 8.82, 9.73);
  b.tint('#544d47').box('metal', 2.03, 4.44, 2.35, 2.91, 9.25, 9.73);
  b.tint('#e1dbc6').gableEnds('wall', -5.46, 5.28, 8.82, 12.65, 3.69, .74);
  b.tint(copper).gableRoof('roof', -5.46, 5.28, 8.82, 12.65, 3.69, .74, 1.05);
  for (let x = -5.86; x < 5.9; x += .55) {
    b.tint('#395b51').face('metal', [[x, 3.449, 7.77], [x + .043, 3.449, 7.77],
      [x + .043, 4.451, 10.735], [x, 4.451, 10.735]], [0, .95, -.32]);
  }
  b.tint('#42534b').box('metal', -6.1, 5.92, 3.31, 3.447, 7.75, 7.87, '');
  b.tint('#494841').cylinder('metal', 5.04, floor, 8.75, .055, 3.14, 7);
  b.colour.setRGB(.73, .57, .39);
  b.soffit(-5.46, 5.28, 7.85, 8.82, 3.37);
  b.soffit(-1.27, 1.25, 9.73, 12.65, 2.99);
  b.colour.setRGB(1.6, 1.21, .75);
  b.front('lamp', -.76, .77, 2.89, 2.97, 9.75);
  b.wallLamp(0, 2.94, 8.17, 1.1, OHIRADAI.p);
  b.wallLamp(-3.68, 2.99, 8.14, .74, OHIRADAI.p);

  // The station name sits partway up the roof. The inn sign projects
  // farther forward, its lower edge resting directly above the canopy.
  for (const x of [.26, 3.93]) b.tint('#555855').box('metal', x - .04, x + .04, 3.56, 4.68, 8.62, 8.75);
  b.tint('#a6a99d').box('metal', -.08, 4.26, 3.77, 5, 8.46, 8.66, '');
  b.print = siteBoard('ohiradai');
  b.tint('#fff4dc').front('sign', -.05, 4.23, 3.8, 4.97, 8.442);
  b.side('sign', 5.3, 9, 11.33, 2.35, 3.02, 1);
  b.tint('#28323c').box('metal', -5.38, -.82, 3.36, 4.83, 7.57, 8.51, '');
  b.print = siteBoard('ohiradaiInn');
  b.tint('#fff0d3').front('sign', -5.32, -.88, 3.42, 4.77, 7.55);

  // Recessed information window with a map, lodging lists, and ledge.
  b.tint('#423937').box('wall', -5.31, -1.46, 1.03, 2.79, 8.71, 8.83);
  b.colour.setRGB(.44, .28, .14);
  b.front('lamp', -5.24, -1.53, 1.13, 2.72, 8.69);
  b.tint('#453e3c').front('metal', -3.35, -3.28, 1.09, 2.75, 8.68);
  b.front('metal', -5.29, -1.52, 2.45, 2.51, 8.68);
  b.box('metal', -5.37, -1.39, 1.02, 1.11, 8.46, 8.83, '');
  for (const x of [-5.11, -4.33, -2.42, 4.51]) {
    const z = x > 0 ? 8.78 : 8.65;
    b.tint(fascia).front('floodlit', x, x + .49, 1.62, 2.41, z);
    b.tint('#953c2c').front('floodlit', x + .03, x + .46, 2.29, 2.35, z - .015);
    for (let j = 0; j < 5; j++)
      b.tint('#766f67').front('wall', x + .06, x + .43, 1.74 + j * .1, 1.78 + j * .1, z - .02);
  }
  for (const [i, x] of [2.65, 3.81].entries()) {
    b.tint(i ? '#b43821' : '#efe8ca').box('metal', x - .56, x + .56, floor, 2.35, 8.9, 9.73);
    b.print = isRealPicture() ? realTilePrint('vending-row', ...REAL_VENDING_FRONTS[i]!)
      : shopTilePrint(shopTileIndex('vending-row'), .48, i);
    b.colour.setRGB(2, 1, 0);
    b.front('shop', x - .55, x + .55, floor + .033, 2.33, 8.885);
  }
  b.wallLamp(3.23, 1.75, 8.61, -.91, OHIRADAI.p);
  for (const side of [-1, 1]) {
    b.plant(FLORA_KIND.pine, side * 7.13, floor, 11, side, .69, .2, .33, .16, 58 + side);
    for (let j = 0; j < 6; j++) b.plant(FLORA_KIND.bush, side * (6.35 + .54 * Math.cos(j)), floor,
      7.64 + j * .88, j, 1.52, .2, .33, .15, 31 + j);
  }
}

/** Two bikes stand at the drinks recess, one by the inn window. Local Z
 * follows each bike, with both tyres on the level section of the apron. */
function motorbikes(b: CityMeshBuilder, course: PeriodCityCourse) {
  const a = poseAt(course, OHIRADAI.p), yaw = a.heading + Math.PI / 2;
  for (const [x, turn, paint] of [[2.71, -.5, '#b13723'], [4.19, -.39, '#deceb6'], [-2.48, .43, '#bc4330']] as const) {
    const z = 7.79, c = Math.cos(yaw), s = Math.sin(yaw);
    b.frame(a.x + x * c + z * s, a.y + floor, a.z - x * s + z * c, yaw + turn);
    const chrome = '#bab7ac', rubber = '#211e21';
    for (const axle of [-.66, .66]) {
      const rim = (x: number, i: number, r: number): Vec3 => [x, .302 + r * Math.cos(i * Math.PI / 6), axle + r * Math.sin(i * Math.PI / 6)];
      for (let i = 0; i < 12; i++) {
        b.tint(rubber).face('metal', [rim(-.056, i, .3), rim(.056, i, .3), rim(.056, i + 1, .3), rim(-.056, i + 1, .3)],
          [0, Math.cos((i + .5) * Math.PI / 6), Math.sin((i + .5) * Math.PI / 6)]);
        for (const x of [-.056, .056]) {
          const outside: Vec3 = [Math.sign(x), 0, 0];
          b.face('metal', [rim(x, i, .3), rim(x, i + 1, .3), rim(x, i + 1, .22), rim(x, i, .22)], outside);
          b.tint(chrome).face('metal', [rim(x, i, .22), rim(x, i + 1, .22), rim(x, i + 1, .19), rim(x, i, .19)], outside);
          b.tint(rubber);
        }
      }
    }
    b.tint('#434242').box('metal', -.18, .18, .29, .64, -.18, .31, '');
    b.tint(chrome).box('metal', -.095, .095, .27, .36, -.69, -.12, '');
    b.box('metal', -.095, .095, .27, .94, .57, .69, '');
    b.box('metal', -.36, .36, .91, .964, .48, .59, '');
    b.tint(paint).box('floodlit', -.19, .19, .56, .84, .01, .6, '');
    b.box('floodlit', -.17, .17, .56, .69, -.87, .06, '');
    b.tint(rubber).box('metal', -.2, .2, .69, .79, -.84, .03, '');
    b.tint('#ac251d').front('floodlit', -.12, .12, .59, .68, -.88);
    b.tint(fascia).front('floodlit', -.098, .098, .44, .57, -.87);
    for (const dx of [-.2, .2]) {
      b.tint(chrome).box('metal', dx - .04, dx + .04, .28, .36, -.83, .15, '');
      b.cylinder('metal', dx, .94, .54, .014, .2, 5);
      b.box('metal', dx - .057, dx + .057, 1.1, 1.18, .51, .57);
    }
  }
}

function bench(b: CityMeshBuilder, x: number, y: number, z: number) {
  for (const u of [x - .72, x + .72]) b.tint('#716865').box('stone', u - .07, u + .07, y, y + .4, z - .24, z + .24);
  b.tint('#aa7856').box('floodlit', x - .92, x + .92, y + .4, y + .47, z - .24, z + .24);
}

/** Stairs through the middle of the hall, with a short level landing halfway. */
function stairs(b: CityMeshBuilder) {
  const rise = (floor - rail - platform) / 30;
  for (let flight = 0; flight < 2; flight++) {
    const y = floor - flight * 15 * rise, z = 13 + flight * 5.5;
    for (let i = 0; i < 15; i++) {
      const h = y - i * rise, d = z + .3 * i;
      b.tint('#978e84').box('stone', -1.05, 1.05, -9, h, d, d + .3, 'bf');
    }
    b.box('stone', -1.05, 1.05, -9, y - 15 * rise, z + 4.5, z + 5.5, 'bf');
    for (const side of [-1, 1] as const) {
      const x = side, bottom = y - 15 * rise;
      for (let i = 0; i <= 15; i += 5) {
        const h = y - i * rise;
        b.tint('#4c4842').cylinder('metal', x, h - .12, z + i * .3, .042, 1.04, 6);
      }
      for (const h of [.45, .92]) {
        b.face('metal', [[x, y + h, z], [x, y + h + .06, z], [x, bottom + h + .06, z + 4.5],
          [x, bottom + h, z + 4.5]], [side, 0, 0]);
        b.box('metal', x - .03, x + .03, bottom + h, bottom + h + .06, z + 4.5, z + 5.5);
      }
    }
  }
}

/** The two side platforms join behind the stop blocks. The track continues
 * east, diverging from Route 1 as the road curves south above the station. */
function platforms(b: CityMeshBuilder) {
  b.tint('#726e66').box('stone', -60, 7, -29, -.32, -1, 13);
  for (const [left, right] of [[-1, 2.4], [9.1, 12.2]] as const) {
    b.tint('#aca89f').box('stone', -44, 6, -.32, platform, left, right);
    const lip = left < 0 ? right - .11 : left;
    b.tint(fascia).flat('wall', -44, 6, lip, lip + .11, platform + .013);
  }
  b.tint('#aca89f').box('stone', 3, 6, -.32, platform, 2.4, 9.1);
  for (const z of [3.9, 7.6]) {
    for (let x = -59.7; x < 2; x += .73) b.tint('#584a40').flat('wall', x, x + .23, z - 1.15, z + 1.15, -.29);
    for (const s of [z - .718, z + .718]) {
      b.tint('#8a827c').box('metal', -60, 2.1, -.29, 0, s - .05, s + .05);
      b.tint('#4b4844').box('metal', 1.78, 2.1, 0, .89, s - .09, s + .09);
    }
    b.tint('#6f5442').box('wall', 1.72, 2.1, .84, 1.12, z - 1.12, z + 1.12);
    b.tint('#ba4735').front('metal', 1.74, 2.08, .88, 1.08, z - 1.13);
    b.tint('#464341').box('metal', -60, 2.1, 4.96, 4.994, z - .017, z + .017, '');
  }
  for (const x of [-57, -37, -17, 2]) {
    for (const z of [1.32, 10.23]) b.tint('#736f67').cylinder('metal', x, -.32, z, .102, 6.8, 8);
    b.box('metal', x - .064, x + .064, 6.08, 6.29, 1.16, 10.4, '');
    for (const z of [3.9, 7.6]) b.box('metal', x - .03, x + .03, 4.99, 6.08, z - .03, z + .03);
  }
  // The May 1986 platform photograph shows a short pitched shelter
  // opposite the stairs and uncovered benches farther down the platform.
  b.tint(copper).gableRoof('roof', -24, -13, 9.23, 12, 4.05, .55, .24);
  b.tint('#79918a').box('wall', -24, -13, platform, 4.05, 11.82, 12);
  b.colour.setRGB(.84, .63, .37);
  b.soffit(-24, -13, 9.23, 12, 3.91);
  for (const x of [-23.6, -13.4]) {
    b.tint(timber).box('wall', x - .11, x + .11, platform, 3.92, 11.48, 11.7);
    b.box('wall', x - .09, x + .09, 3.69, 3.91, 9.48, 11.95, '');
    b.colour.setRGB(1.58, 1.17, .78);
    b.front('lamp', x - .75, x + .75, 3.61, 3.71, 9.31);
  }
  for (const x of [-32, -29.8, -27.6, -21.3, -18.5, -15.7]) bench(b, x, platform, 11.02);
  b.print = siteBoard('ohiradai');
  b.tint('#4d4438').box('metal', -20, -17, 2.31, 3.17, 11.33, 11.48);
  b.tint(fascia).front('sign', -19.92, -17.08, 2.4, 3.11, 11.31);
  b.tint('#cabba0').box('wall', -36, -29, platform, 3.84, -.83, 1.47);
  b.gableEnds('wall', -36, -29, -.83, 1.47, 3.84, .71);
  b.tint(copper).gableRoof('roof', -36, -29, -.83, 1.47, 3.84, .71);
  for (let x = -35; x < -29; x++) {
    b.colour.setRGB(.53, .36, .19);
    b.front('lamp', x - .35, x + .48, 2.04, 3.34, 1.49, 1);
    if (x < -31) b.front('lamp', x - .35, x + .48, 2.14, 3.28, -.85);
  }
  b.tint('#795645').front('wall', -30.9, -29.72, 1.01, 3.31, -.85);
  b.colour.setRGB(.29, .22, .14);
  b.front('lamp', -30.74, -29.89, 2.21, 3.2, -.87);
}

function stationGarden(b: CityMeshBuilder, layout: PeriodCityLayout) {
  // Trees beyond the outer platform have their own bed on the retaining wall.
  // On the road side the gardens follow the unlevelled mountainside.
  const random = seeded(1919);
  for (let i = 0; i < 14; i++) {
    const x = -58 + 4.8 * i + random() * 1.2, kind = random() < .55 ? FLORA_KIND.cedar : FLORA_KIND.maple;
    b.plant(kind, x, -.32, 12.65, i, .74 + random() * .42, .16, .3, .13, 102 + i);
    for (let j = 0; j < 3; j++) b.plant(FLORA_KIND.bush, x + j * 1.04 - .9, -.32, 12.54, j, 1.3, .15, .32, .1, 66 + i + j);
  }
  for (let x = -58; x < -8; x += 1.6) {
    for (const row of [-14, -9, -4]) {
      const u = x + random(), z = row + random() * 1.65;
      const pt = b.world(new Vector3(u, 0, z)), ground = layout.vegetationGroundHeightAt(pt.x, pt.z);
      if (ground === null) continue;
      const h = ground - pt.y, seed = Math.floor(random() * 1024);
      b.plant(FLORA_KIND.bush, u, h, z, random() * 6, .94 + random() * .78, .17, .33, .1, seed);
      // Frame the end of the rail cutting with sugi. Low shrubs keep both
      // coaches visible from the road between the porch and the bend.
      if (u < -42 && random() < .49 || u > -13 && row === -9 && random() < .32) {
        const tree = random() < .53 ? FLORA_KIND.cedar : FLORA_KIND.maple;
        b.plant(tree, u, h - .11, z, seed, .67 + random() * .51, .13, .31, .13, seed);
      }
    }
  }
}

export function buildOhiradai(b: CityMeshBuilder, layout: PeriodCityLayout) {
  const print = b.print, { course } = layout;
  entrance(b, course);
  stairs(b);
  motorbikes(b, course);
  const site = ohiradaiPlatforms(course), y = poseAt(course, OHIRADAI.p).y + rail;
  const frame = (x: number, z: number) => {
    const c = Math.cos(site.yaw), s = Math.sin(site.yaw);
    b.frame(site.x + c * (x + 26) + s * z, y, site.z - s * (x + 26) + c * z, site.yaw);
  };
  frame(0, 0);
  platforms(b);
  stationGarden(b, layout);
  for (const end of [-1, 1] as const) {
    frame(-17 + 7.14 * end, 3.9);
    tozanCoach(b, end);
  }
  b.print = print;
  b.frame(0, 0, 0, 0);
}
