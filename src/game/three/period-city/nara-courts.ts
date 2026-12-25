import { FLORA_KIND } from './flora';
import type { CityMeshBuilder } from './geometry';
import { kasugaApproach } from './kasuga-approach';
import { kasugaLantern } from './kasuga-lantern';
import { poseAt, seeded, type PeriodCityCourse } from './layout';
import { naraBell } from './nara-bell';
import { nanendo } from './nanendo';
import { BELL, BELL_END, BELL_START, COURT_END, COURT_START, DAIBUTSU_BEND, KASUGA_GATE, NANENDO } from './nara-sites';
import { todaiji } from './todaiji';

const sides = [-1, 1] as const;

/** Broken, graduated planting. The red crowns rise out of evergreen
 * undergrowth, with a darker, taller row behind the architecture. */
function garden(b: CityMeshBuilder, course: PeriodCityCourse, seed: number) {
  const random = seeded(seed), summer = course.storySummer;
  return (x: number, z: number, y: number, scale: number, evergreen = false) => {
    const turn = random() * 6.28, variant = Math.floor(1000 * random());
    // At no scale only the undergrowth stands. The draws are the same either way, so its neighbours do not move.
    const red = evergreen ? .056 : summer ? .13 : .89 + random() * .34, green = evergreen ? .129 : summer ? .39 : .06 + random() * .34;
    if (scale) b.plant(evergreen ? FLORA_KIND.cedar : FLORA_KIND.maple, x, y, z, turn, scale, red, green, evergreen ? .068 : .028, variant);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05, r = .8 + random() * 1.38;
      b.plant(FLORA_KIND.bush, x + r * Math.cos(a), y - .08, z + r * Math.sin(a), random() * 6.28,
        1.22 + 1.47 * random(), .116 + random() * .09, .19 + random() * .13, .053, Math.floor(1000 * random()));
    }
  };
}

/** The court is level but the street climbs. Each end of the apron meets
 * the adjacent wall at the height of the pavement on that side. */
export function sarusawaCourt(b: CityMeshBuilder, course: PeriodCityCourse): void {
  const s = poseAt(course, NANENDO), yaw = s.heading + Math.PI / 2;
  const step = .17, height = 10 * step;
  const trees = garden(b, course, NANENDO);
  b.frame(s.x, s.y, s.z, yaw);
  const edge = s.width + 1.6;
  const west = poseAt(course, COURT_START).y - s.y, east = poseAt(course, COURT_END).y - s.y;
  const length = COURT_END - COURT_START, end = NANENDO - COURT_START;
  b.tint('#ab9984').face('ground', [[-12, east, edge], [end, west, edge], [end, west, edge + 21], [-12, east, edge + 17]],
    [(east - west) / length, 1, 0]);
  for (const side of sides) {
    const x = side < 0 ? -11.91 : end - .09, y = side > 0 ? west : east;
    b.tint('#98683f').box('tsuiji', x - .22, x + .22, y - .26, y + 3.32, edge + 3.14, edge + 13);
    b.tint('#77625b').box('stone', x - .29, x + .29, y - .38, y + .48, edge + 3.01, edge + 13);
    for (const h of [1.1, 1.55, 2, 2.45, 2.9]) {
      b.tint('#f1d6a1').side('wall', x - side * .241, edge + 3.14, edge + 13, y + h, y + h + .1, side < 0 ? 1 : -1);
    }
    b.tint('#403444').box('roof', x - .55, x + .55, y + 3.32, y + 3.58, edge + 2.71, edge + 13.2);
    b.tint('#544655').box('roof', x - .12, x + .12, y + 3.58, y + 3.86, edge + 2.96, edge + 13.15);
  }
  // A small pair of lanterns stands just inside the returned wall.
  for (const x of [-10, -6.4]) {
    b.frame(s.x + x * Math.cos(yaw) + (edge + 4.2) * Math.sin(yaw), s.y - x * .075,
      s.z - x * Math.sin(yaw) + (edge + 4.2) * Math.cos(yaw), yaw);
    b.tint('#807264').box('stone', -.67, .67, -.29, 0, -.67, .67);
    kasugaLantern(b, .93);
  }
  b.frame(s.x, s.y, s.z, yaw);
  // Low planting along the downhill wing, stepped to follow the slope.
  for (let i = 0; i < 5; i++) {
    const x = 8.2 + 4 * i, y = -.075 * x;
    b.tint('#7a7068').box('stone', x - 2, x + 2, y - .32, y + .56, edge + 2.7, edge + 8);
    b.tint('#a59885').box('stone', x - 2, x + 2, y + .56, y + .71, edge + 2.57, edge + 8);
    for (let j = -1; j < 2; j++) b.plant(FLORA_KIND.bush, x + 1.4 * j, y + .66, edge + 4.7 + .36 * j,
      i * .86, 1.63 + .27 * Math.sin(i + j), .17, .24, .05, i * 5 + j + 1);
  }
  // Turn the octagon toward the approach, leaving the next view of the pagoda clear.
  const distance = s.width + 16.5;
  b.frame(s.x + distance * Math.sin(yaw), s.y + height, s.z + distance * Math.cos(yaw), yaw - .52);
  b.tint('#75685f').box('stone', -14, 14, -5, -.21, -3.3, 28);
  b.tint('#b6a791').box('stone', -14.16, 14.16, -.21, -.025, -3.45, 28.12);
  for (let i = 0; i < 10; i++) {
    const z = -8.45 + i * .5, y = (i - 9) * step;
    b.tint(i % 2 ? '#8b8075' : '#84776e').box('stone', -4.5, 4.5, -2.45, y - .068, z, z + .5, 'kbt');
    b.tint('#c4b59f').box('stone', -4.54, 4.54, y - .068, y, z - .05, z + .45, 'kb');
  }
  for (const side of sides) {
    const x = 4.75 * side;
    for (let i = 0; i <= 5; i++) {
      const z = -8.57 + i, y = Math.min(0, (i - 4.5) * .34);
      b.tint('#746762').box('stone', x - .29, x + .29, -2.45, y + .28, z, z + .99);
      b.tint('#ad9c88').box('stone', x - .34, x + .34, y + .28, y + .42, z - .03, z + .98);
      if (i % 2 === 0) {
        b.tint('#9e3921').cylinder('wall', x, y + .42, z + .42, .13, .76, 8);
        b.tint('#534339').cylinder('metal', x, y + 1.18, z + .42, .17, .14, 8);
      }
    }
    kasugaLantern(b, 1.21, 6.03 * side, -2.12);
    if (side < 0) trees(-11.3, 4.1, -.08, .94);
    trees(10 * side, 23, -.09, 1.72, true);
  }
  nanendo(b);
  b.frame(0, 0, 0, 0);
}

/** Follow the continuation of Sanjō straight through the bend. The street
 * turns away, giving a view through both gates as the car swings north. */
export function kasugaCourt(b: CityMeshBuilder, course: PeriodCityCourse): void {
  const turn = poseAt(course, KASUGA_GATE), approach = poseAt(course, KASUGA_GATE - 28);
  b.frame(poseAt(course, KASUGA_GATE + 16).x - 17.5, turn.y + .17, approach.z + 2.3, -Math.PI / 2);
  const trees = garden(b, course, KASUGA_GATE);
  b.tint('#847b50').box('ground', -23, 21, -5.5, -.25, -9.8, 49);
  b.tint('#a39480').box('stone', -6.2, 6.2, -.49, -.088, -10.6, -3);
  b.tint('#bdaf96').box('stone', -6.39, 6.39, -.25, -.01, -4.56, -3);
  for (const side of sides) {
    for (let i = 0; i < 8; i++) {
      trees(side * (9 + (i * 7 % 5)), i * 5.58 - 1.4, -.28, 1.32 + (i % 4) * .23, i % 3 === 2);
    }
    for (let i = 0; i < 4; i++) trees(side * (2.5 + i * 5), 41 + (i % 2) * 3, -.32, 1.48 + .18 * i, i !== 2);
  }
  trees(17, -2.7, -.29, 1.51);
  trees(18.2, 12, -.29, 1.84, true);
  trees(17.2, 24, -.29, 2.01);
  kasugaApproach(b, !!course.storySummer);
  b.frame(0, 0, 0, 0);
}

/** A compressed view across Daibutsu-ike. Keep the original far skyline
 * from the mountain, but seat the near hall just above the eastern shore. */
export function daibutsuCourt(b: CityMeshBuilder, course: PeriodCityCourse): void {
  const shore = poseAt(course, DAIBUTSU_BEND + 7), sight = poseAt(course, DAIBUTSU_BEND - 33);
  b.frame(shore.x - 63, shore.y + 1.96, sight.z, -1.65);
  const trees = garden(b, course, DAIBUTSU_BEND);
  b.tint('#726662').box('stone', -51, 51, -10, -.35, -9.89, 64);
  b.tint('#bbaa95').box('stone', -51.3, 51.3, -.35, -.01, -10.16, 64.22);
  for (let i = 0; i < 9; i++) {
    const z = -14.45 + .5 * i, y = (i - 8) * .165;
    b.tint(i % 2 ? '#90837a' : '#ac9e91').box('stone', -10, 10, -4, y, z, z + .5, 'bk');
  }
  // Roofed walks continue the line of the stone terrace. Keep the
  // central bays open to the entrance and vary the grove behind each end.
  for (const side of sides) {
    const left = side < 0 ? -50 : 17, right = left + 33;
    b.tint('#553930').box('wall', left, right, 0, .43, -8, -3);
    b.tint('#422629').box('wall', left - .64, right + .64, 3.42, 3.83, -8.66, -2.34, '');
    b.tint('#454050').gableRoof('roof', left, right, -8, -3, 4.19, 1.39, 1.1);
    b.tint('#625459').box('roof', left - .76, right + .76, 5.52, 5.79, -5.68, -5.32);
    for (let i = 0; i <= 10; i++) {
      const x = left + i * 3.3;
      b.tint('#b03f22').cylinder('wall', x, .42, -7.71, .16, 3.14, 6, false);
      b.tint('#cc663d').box('wall', x - .36, x + .36, 3.06, 3.42, -8.04, -7.38);
      b.tint('#b3a593').cylinder('stone', x, .43, -7.71, .25, .23, 6);
      if (i === 10) continue;
      b.tint('#70291c').box('wall', x, x + 3.3, 1.26, 1.44, -7.8, -7.62);
      if (i % 2 === 0) {
        b.colour.setRGB(4.31, 1.62, .32);
        b.cylinder('lamp', x + 1.65, 2.39, -7.88, .28, .92, 8);
        b.beacon(x + 1.65, 2.85, -7.88, 2.51, 1.04, .27, .48);
      }
    }
    for (const x of [12.8, 26.2]) kasugaLantern(b, 1.85, x * side, -7.25);
    for (let i = 0; i < 6; i++) {
      trees(side * (34 + i % 3 * 3.5), -4 + i * 9, -.08, 2.17 + .4 * (i % 3), i % 2 === 1);
      trees(side * (46 + i % 2 * 2), -6 + i * 9, -.08, 1.62 + i * .18, i % 3 === 0);
    }
  }
  // Fill the triangular shore between the angled terrace and the town.
  b.tint('#665f43').box('ground', 49.8, 71, -8, -1.88, -11.5, 21);
  for (let i = 0; i < 5; i++) {
    const x = 53.8 + i * 3.28;
    trees(x, -7.8 + (i % 2) * 2.66, -1.93, 1.23 + .33 * (i % 3), i === 3);
  }
  todaiji(b);
  b.frame(0, 0, 0, 0);
}

/** A small side court above the deer lawn. Break the wall on the
 * approaching side first so the bronze bell is seen between the posts. */
export function bellCourt(b: CityMeshBuilder, course: PeriodCityCourse): void {
  const s = poseAt(course, BELL), yaw = s.heading + Math.PI / 2, d = s.width + 11.4;
  const trees = garden(b, course, BELL);
  b.frame(s.x, s.y, s.z, yaw);
  const y0 = poseAt(course, BELL_START).y - s.y, y1 = poseAt(course, BELL_END).y - s.y;
  const low = BELL - BELL_END, high = BELL - BELL_START, slope = (y0 - y1) / (high - low);
  const edge = s.width + 1.58;
  b.tint('#a9a179').face('ground', [[low, y1, edge], [high, y0, edge], [high, y0, edge + 28], [low, y1, edge + 28]],
    [-slope, 1, 0]);
  for (const [start, end] of [[low, -4], [8, 16], [16, 24], [24, 32], [32, high]]) {
    const y = y1 + (end - low) * slope;
    b.tint('#716355').box('stone', start, end, y - 1.1, y + .68, edge + 2.8, edge + 5);
    b.tint('#948271').box('stone', start, end, y + .68, y + .8, edge + 2.71, edge + 5.1);
    for (let x = start + .65; x < end; x += 1.35) b.plant(FLORA_KIND.bush, x, y + .72, edge + 3.97,
      x * .92, 1.29 + .34 * Math.cos(x), .13, .25, .06, Math.round((x + 20) * 10));
  }
  trees(-9, d - 3.2, y1, 1.65);
  // Undergrowth only, and young trees behind, on the line to the Prefectural Office's tower (TOWER_VIEW).
  trees(18, d + 4, y0 * .38, 0);
  trees(29, d + 1, y0 * .64, 0);
  trees(37, d - 2, y0 * .84, 0, true);
  for (let i = 0; i < 8; i++) trees(35 - 6 * i, d + 15, slope * (35 - 6 * i) - .19,
    (1.28 + .13 * (i % 4)) * (i < 7 ? i % 2 ? .34 : .19 : 1), i % 2 === 0);
  b.frame(s.x + d * Math.sin(yaw), s.y + 1.31, s.z + d * Math.cos(yaw), yaw - .76);
  b.tint('#756d69').box('stone', -7, 7, -3, -.15, -.58, 13.4);
  b.tint('#a99886').box('stone', -7.08, 7.08, -.15, 0, -.67, 13.54);
  for (let i = 0; i < 7; i++) b.tint(i % 2 ? '#ad9f92' : '#96877e')
    .box('stone', -2.85, 2.85, -1.67, -.16 * (7 - i), -4.17 + .5 * i, -3.67 + .5 * i, 'bk');
  for (const x of [-4.8, 4.8]) kasugaLantern(b, 1.02, x, .29);
  naraBell(b);
  b.frame(0, 0, 0, 0);
}
