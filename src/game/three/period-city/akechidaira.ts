import { Color } from 'three';
import { isRealPicture } from '../graphics';
import { akechidairaFront } from './akechidaira-front';
import { parkedCar } from './buildings';
import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WINDOW_KIND } from './geometry';
import { parkingLamp } from './iroha-lookout';
import { akechidairaApron, periodCityPlantingClear, seeded, type PeriodCityLayout, type PeriodCityPose } from './layout';
import { siteBoard } from './signs';
import { irohaCoach } from './station-bus';

/** The former funicular station used as a drive-in, beside the lower ropeway station.
 * Estimated massing from the site notes in world/research/routes/irohazaka-1986.md.
 * The frontage faces the car park. Its origin is the centre of the old building. */
function restHouse(b: CityMeshBuilder): void {
  const print = b.print, pane = b.window;
  const cream = '#e2d5ba', red = '#a33b2c', sash = '#483d37';
  b.tint('#696359').box('stone', -17.6, 17.6, -3, .13, -11, 8.8);
  b.tint(cream).box('wall', -17, 8, .13, 7.2, -8, 8);
  b.gableEnds('wall', -17, 8, -8, 8, 7.2, 3.6);
  b.tint(red).gableRoof('roof', -17, 8, -8, 8, 7.2, 3.6, .8);
  b.tint('#70332d').box('metal', -17.5, 8.5, 7.02, 7.2, -8.8, -8.58, '');
  b.box('metal', -17.5, 8.5, 10.7, 10.9, -.16, .16);
  b.tint('#b29e88').box('stone', -15, -13.9, 9.2, 11.7, 1.2, 2.2);
  b.tint(sash).box('metal', -15.12, -13.78, 11.7, 11.93, 1.08, 2.32);
  // Dining room over the shop and recessed double doors. Deep eaves shelter the bus queue.
  for (let i = 0; i < 8; i++) {
    const x = -15 + 3 * i, door = i === 3 || i === 4;
    for (const upstairs of [true, false]) {
      const y = upstairs ? 4.46 : door ? .13 : .68, top = upstairs ? 6.56 : 3.12;
      b.window = [(i * .37 + (upstairs ? .12 : .6)) % 1, upstairs ? WINDOW_KIND.hall : WINDOW_KIND.shop];
      b.tint('#624b37').front('glass', x - 1.31, x + 1.31, y, top, -8.04);
      b.tint(sash).front('wall', x - .05, x + .05, y, top, -8.09);
      b.front('wall', x - 1.32, x + 1.32, top - .53, top - .43, -8.09);
    }
    if (i % 2 === 0) b.tint('#928675').box('stone', x - 1.6, x - 1.38, .13, 3.25, -10.55, -10.34);
  }
  b.tint('#753932').box('metal', -17.4, 8.35, 3.25, 3.66, -10.88, -7.98);
  b.tint('#ffce85').soffit(-17.35, 8.3, -10.82, -8.1, 3.23);
  // A low projecting name board, carried on the roof, overlooking the approach.
  for (const x of [-8, -1]) b.tint(sash).box('metal', x - .1, x + .1, 7.12, 10, -8.46, -8.22);
  b.tint(red).box('metal', -9.25, .25, 8, 10.44, -8.7, -8.25, '');
  b.print = siteBoard('akechidaira');
  b.tint('#fff5dc').front('sign', -9.08, .08, 8.14, 10.3, -8.73);
  // The adjoining ropeway entrance. The older railway down to Umagaeshi was already closed.
  b.tint('#b7b6a8').box('wall', 8, 17, .13, 5.4, -6, 7.8);
  b.tint('#465762').box('roof', 7.9, 17.48, 5.32, 5.75, -7.16, 8, '');
  b.window = [.54, WINDOW_KIND.lobby];
  b.tint('#574d41').front('glass', 8.64, 16.32, .13, 3.3, -6.05);
  for (const x of [9, 10.8, 12.5, 14.2, 16]) b.tint(sash).front('metal', x - .07, x + .07, .13, 3.3, -6.1);
  b.print = siteBoard('ropeway');
  b.tint('#fff8ed').front('sign', 8.7, 16.25, 3.43, 5.15, -6.08);
  b.print = print;
  b.window = pane;
}

/** The route's moving forest pools stop at the last sample. Continue the woods
 * along the cut, keeping the centre of the ridge open behind the rest house. */
function forestEdge(b: CityMeshBuilder, layout: PeriodCityLayout, end: PeriodCityPose, yaw: number): void {
  const random = seeded(1933), c = Math.cos(yaw), s = Math.sin(yaw);
  for (const side of [-1, 1]) for (let row = 0; row < 3; row++) {
    for (let z = 9 + random() * 5; z < 98; z += 5 + random() * 6) {
      const x = side * (22 + 9 * row + random() * 5);
      const wx = end.x + c * x + s * z, wz = end.z - s * x + c * z;
      const y = layout.vegetationGroundHeightAt(wx, wz);
      if (y === null || !periodCityPlantingClear(layout, wx, wz, 3.5)) continue;
      const scale = .75 + .49 * random(), turn = random() * Math.PI * 2, seed = Math.floor(random() * 10000);
      if (random() < .18) b.plant(FLORA_KIND.cedar, x, y - end.y - .4, z, turn, scale, .05, .1, .06, seed);
      else {
        const autumn = random() < .86 && layout.street.autumn, gold = .06 + random() * .36;
        b.plant(FLORA_KIND.maple, x, y - end.y - .4, z, turn, scale,
          autumn ? .86 : .26, autumn ? gold : .43, .07, seed);
      }
    }
  }
}

/** Beyond the timing line the drive fans out and rises to a flat turning area.
 * Follow the actual end cross-section, including the narrower archived course.
 * The graded approach and stone sides clear the shared six-metre hillside mesh. */
export function buildAkechidaira(b: CityMeshBuilder, layout: PeriodCityLayout, end: PeriodCityPose, station: { x: number; z: number }): void {
  const { yaw, halfZ } = akechidairaApron(end, station);
  const length = 2 * halfZ, level = 1.25, apron = 24, half = 16;
  b.frame(end.x, end.y, end.z, yaw);
  forestEdge(b, layout, end, yaw);
  if (isRealPicture()) {
    // Silver grass and low autumn colour on the shoulder of the rising fan.
    // Follow the hillside under the trees and keep the coach turn unobstructed.
    const rand = seeded(7169), c = Math.cos(yaw), s = Math.sin(yaw);
    for (const side of [-1, 1]) for (let i = 0; i < 54; i++) {
      const z = 3.5 + rand() * 36, x = side * (12.2 + Math.min(z, apron) * .42 + rand() * 6);
      const y = layout.vegetationGroundHeightAt(end.x + c * x + s * z, end.z - s * x + c * z);
      if (y === null) continue;
      const grass = i % 4 === 0, red = !layout.course.storySummer && i % 3 === 0;
      b.plant(grass ? FLORA_KIND.susuki : FLORA_KIND.bush, x, y - end.y - .18, z,
        rand() * 6.28, 1.08 + rand() * 1.38, grass ? .69 : red ? .74 : .31,
        grass ? .52 : red ? .14 : .37, grass ? .29 : .068, i * 26);
    }
  }
  const mouth = (side: number): Vec3 => [side * end.width * Math.cos(end.heading - yaw), 0,
    -side * end.width * Math.sin(end.heading - yaw)];
  const left = mouth(1), right = mouth(-1), topLeft: Vec3 = [half, level, apron], topRight: Vec3 = [-half, level, apron];
  const asphalt = '#989591';
  b.tint(asphalt).face('ground', [left, right, topRight], [0, 1, -.05]);
  b.face('ground', [left, topRight, topLeft], [0, 1, -.05]);
  for (const side of [-1, 1]) {
    const a = mouth(side), c = side < 0 ? topRight : topLeft;
    b.tint('#827c73').face('stone', [a, c, [c[0], -2, c[2]], [a[0], -2, a[2]]], [side, 0, -.46]);
    const edge = (t: number, inset: number): Vec3 => [a[0] + (c[0] - a[0]) * t - side * inset,
      level * t + .035, a[2] + (apron - a[2]) * t];
    b.tint('#ddd6be').face('wall', [edge(0, .47), edge(0, .62), edge(1, .62), edge(1, .47)], [0, 1, -.05]);
    for (let k = 1; k <= 5; k++) {
      const [x, y, z] = edge(k / 6, .14);
      b.tint('#b9b6a9').cylinder('metal', x, y - .1, z, .064, .88, 6);
      b.tint('#392e29').cylinder('metal', x, y + .56, z, .069, .16, 6);
      b.tint('#db732e').cylinder('metal', x, y + .61, z, .074, .09, 6);
      if (isRealPicture()) {
        b.colour.setRGB(.91, .45, .1);
        b.cylinder('lamp', x, y + .81, z, .085, .078, 6);
      }
    }
  }
  b.box('stone', -half, half, -2, level, apron, length, 'btf');
  b.tint(asphalt).flat('ground', -half, half, apron, length, level);
  // Leave the central aisle and the turning head open. No fee gates or private parking boards.
  for (const side of [-1, 1]) {
    const x = side * (half - .25);
    for (let z = apron; z <= length - 12; z += 3) b.tint('#89867b').box('metal', x - .06, x + .06, level, level + .94, z, z + .12);
    for (const y of [.45, .87]) b.tint('#b9b5a9').box('metal', x - .06, x + .06, level + y, level + y + .09, apron, length - 12);
    const bay = yaw + side * Math.PI / 2;
    b.frame(end.x, end.y + level, end.z, bay);
    const coach = isRealPicture() && side < 0;
    if (isRealPicture()) {
      for (const p of [25.6, 54.1, 61.5]) parkingLamp(b, -side * p, 0, 14.94);
      b.tint('#8c8579').box('stone', side > 0 ? -62 : 25, side > 0 ? -25 : 62, 0, .18, 15.22, 15.66);
    }
    b.tint('#d2cdb8').flat('wall', side > 0 ? -53 : 27, side > 0 ? -27 : 53, 9.9, 10, .024);
    for (let i = 0; i <= 10; i++) {
      if (coach && i > 0 && i < 5) continue;
      const x = -side * (27 + 2.6 * i);
      b.tint('#d2cdb8').flat('wall', x - .05, x + .05, 10, 15, .024);
    }
    if (coach) {
      b.frame(end.x, end.y + level - .33, end.z, bay);
      irohaCoach(b, 33.5, 12.7);
      b.frame(end.x, end.y + level, end.z, bay);
    }
    const cars = coach ? [5, 7, 9] : side === 1 ? [1, 3, 4, 8] : [0, 1, 5, 7, 9];
    const paint = ['#d7c9ab', '#e8e2d3', '#496172', '#79342d', '#46484b'];
    for (const i of cars) parkedCar(b, -side * (28.3 + 2.6 * i), 10.36, new Color(paint[(i + 1 + side) % paint.length]!));
    b.frame(end.x, end.y, end.z, yaw);
  }
  b.frame(station.x, end.y + level, station.z, yaw);
  restHouse(b);
  if (isRealPicture()) akechidairaFront(b);
  b.frame(0, 0, 0, 0);
}
