import { FLORA_KIND } from './flora';
import type { CityMeshBuilder } from './geometry';
import { UMAGAESHI } from './iroha-sites';
import { type PeriodCityCourse, poseAt, seeded } from './layout';
import { paintedFront, paintedSide } from './painted-shops';
import { signPrint, siteBoard, verticalIndex } from './signs';
import { irohaCoach } from './station-bus';
import { paperLamp } from './town-eaves';
import { umagaeshiStop } from './umagaeshi-stop';
import { face, rock } from './valley-bank';

/** Timber dining house and a smaller shop with their kitchen ends to the approach. */
function roadsideHouse(b: CityMeshBuilder, soba: boolean): void {
  const w = soba ? 5.4 : 4.2, d = soba ? 8 : 6, eave = soba ? 6.4 : 3.75, rise = soba ? 2.4 : 1.65;
  const beam = '#452c24', tile = soba ? '#3d434b' : '#813c31';
  b.tint('#6d6862').box('stone', -w - .2, w + .2, -2.7, .19, -1.65, d + .11);
  b.tint('#8e664a').box('wall', -w, w, .19, 3.5, 0, d);
  if (soba) b.tint('#dcc39a').box('wall', -w, w, 3.5, eave, 0, d);
  b.tint('#ddb988').gableEnds('wall', -w, w, 0, d, eave, rise);
  b.tint(tile).gableRoof('roof', -w, w, 0, d, eave, rise, .84);
  b.tint('#403632').box('wall', -w - .87, w + .87, eave - .53, eave - .32, -.86, -.68);
  b.tint('#66605a').box('roof', -w - .94, w + .94, eave + rise - .06, eave + rise + .16, d / 2 - .19, d / 2 + .19);
  const vent = w - 1.7;
  b.tint('#765d4a').box('stone', vent, vent + .76, eave, eave + rise + .84, d * .64, d * .64 + .67);
  b.tint(beam).box('metal', vent - .12, vent + .88, eave + rise + .82, eave + rise + .96, d * .64 - .1, d * .64 + .77);
  for (let i = 0; i <= 6; i++) {
    const u = w * (i / 3 - 1);
    b.tint(beam).box('wall', u - .073, u + .073, .19, eave, -.16, .035);
    if (i === 6) break;
    paintedFront(b, i === 2 ? 'noren' : i === 3 ? 'counter' : 'tea', u, u + w / 3, i === 2 ? .23 : .85, 2.7, -.03, 1.55);
    if (soba) paintedFront(b, i % 3 ? 'shoji' : 'slats', u, u + w / 3, 3.95, 5.68, -.03, 1.37);
  }
  for (let i = 0; i <= 4; i++) {
    const z = d * i / 4;
    b.tint(beam).box('wall', -w - .15, -w + .04, .19, eave + (2 - Math.abs(i - 2)) * rise / 2, z - .08, z + .08);
    if (i === 4) break;
    paintedSide(b, soba ? 'dining' : 'tea', -w - .04, z, z + d / 4, .86, 2.68, -1, 1.7);
    if (soba) paintedSide(b, 'shoji', -w - .03, z, z + d / 4, 3.95, 5.68, -1, 1.6);
  }
  for (const h of soba ? [.74, 2.57, 3.38, 3.8, 5.6, 6.21] : [.74, 2.57, 3.36]) {
    b.tint(beam).box('wall', -w - .19, w + .16, h, h + .14, -.18, .02);
    b.box('wall', -w - .19, -w + .03, h, h + .14, -.17, d + .17);
  }
  if (soba) {
    face(b.tint('#52454a'), 'roof', [[-w - .66, 3.42, .15], [w + .63, 3.42, .15],
      [w + .63, 2.9, -1.68], [-w - .66, 2.9, -1.68]]);
    b.tint(beam).box('wall', -w - .67, w + .65, 2.72, 2.91, -1.68, -1.49);
    for (let i = 0; i <= 4; i++)
      b.box('wall', i * 2.7 - w - .08, i * 2.7 - w + .08, .19, 2.81, -1.53, -1.37);
  }
  for (const sign of [false, true]) {
    const x = sign ? w - .75 : .75 - w;
    paperLamp(b, x, 2.78, soba ? -1.53 : -.6, sign || soba, 1.14);
  }
  const print = b.print;
  b.tint('#3e2720').box('wall', -w - .33, -w - .15, .83, soba ? 5.25 : 3.11, .3, 1.5);
  b.print = signPrint('vertical', verticalIndex(soba ? 'そば' : 'みやげ'));
  b.tint('#fff3d7').side('sign', -w - .35, .35, 1.45, .89, soba ? 5.19 : 3.05, -1);
  if (soba) {
    b.tint(beam).box('wall', -2.19, 2.19, 2.34, 3.46, -1.79, -1.66);
    b.print = siteBoard('nikkoSoba');
    b.tint('#ffeed7').front('sign', -2.1, 2.1, 2.42, 3.38, -1.8);
  }
  b.print = print;
}

/** The shelter and the bus stand on two level sections of the uphill pull-off. */
export function umagaeshi(b: CityMeshBuilder, course: PeriodCityCourse): void {
  const frame = (p: number, setback: number, rise: number, turn = 0) => {
    const at = poseAt(course, p), yaw = at.heading - Math.PI / 2, d = at.width + setback;
    b.frame(at.x + d * Math.sin(yaw), at.y + rise, at.z + d * Math.cos(yaw), yaw + turn);
  };
  const base = poseAt(course, UMAGAESHI).y;
  frame(UMAGAESHI, 0, 0);
  const entrance = poseAt(course, 17).y - base + .29;
  const levels = [[17, entrance], [26, .055], [32, .44], [37, .54], [41, 1.04], [51, 1.04], [55, 1.67], [64, 2.41]] as const;
  for (let i = 1; i < levels.length; i++) {
    const [p, a] = levels[i - 1]!, [q, c] = levels[i]!, x = p - UMAGAESHI, u = q - UMAGAESHI;
    const y = poseAt(course, p).y - base + .176, h = poseAt(course, q).y - base + .176;
    b.tint('#79746f');
    face(b, 'ground', [[x, y, 1.59], [u, h, 1.59], [x, a, 2.77]]);
    face(b, 'ground', [[x, a, 2.77], [u, h, 1.59], [u, c, 2.77]]);
    face(b, 'ground', [[x, a, 2.77], [u, c, 2.77], [u, c, 11], [x, a, 11]]);
    face(b.tint('#625f56'), 'stone', [[x, a, 11], [u, c, 11], [u, -2.5, 11], [x, -2.5, 11]], [0, 0, 1]);
    face(b.tint('#e4d7b3'), 'wall', [[x, a + .016, 2.81], [u, c + .016, 2.81], [u, c + .016, 2.91], [x, a + .016, 2.91]]);
  }
  // The first ramp starts 15 m downhill from the shelter. Close the two
  // short cross sections right up to the path, including the sloping lip.
  for (const i of [0, levels.length - 1]) {
    const [p, h] = levels[i]!, x = p - UMAGAESHI, y = poseAt(course, p).y - base + .176;
    const normal = i ? 1 : -1;
    b.tint('#716c62').side('stone', x, 2.77, 11, -2.4, h, normal);
    b.face('stone', [[x, y, 1.59], [x, h, 2.77], [x, -2.4, 2.77], [x, -2.4, 1.59]], [normal, 0, 0]);
  }
  b.tint('#8e8375').box('wall', -15.25, -14.92, entrance, entrance + .13, 2.75, 11.1);
  for (let i = 0; i < 9; i++)
    b.plant(FLORA_KIND.bush, -15.49, entrance - .33, 2.9 + i * .91, i * .87, 1.34 + .41 * Math.sin(i), .29, .4, .091, 311 + i);
  frame(UMAGAESHI, 6.2, .55, .24);
  b.tint('#777369').box('stone', -4.8, 4.74, -2, 0, -.44, 5.3);
  umagaeshiStop(b);
  frame(UMAGAESHI, 4.54, 1.04 - .33);
  irohaCoach(b, 13, 0);
  frame(49, 10.75, .76, .24);
  roadsideHouse(b, true);
  frame(60.5, 6.9, .85, .22);
  roadsideHouse(b, false);
  const rand = seeded(1932);
  for (const p of [18, 24, 38, 53, 65]) {
    frame(p, p === 38 ? 14 : 9.4, p < 24 ? .48 : .53);
    const red = !course.storySummer && p !== 18;
    b.plant(FLORA_KIND.maple, 0, -.55, 0, rand() * 6, .72 + rand() * .22, red ? .88 : .18, red ? .12 : .45, .048, p);
    for (let k = 0; k < 5; k++) {
      const x = rand() * 3 - 1.5, z = rand() * 2 - 1.35;
      rock(b, [x, -.35, z], .48 + .33 * rand(), .57 + .32 * rand(), true, rand);
      b.plant(FLORA_KIND.bush, x + .48, .02, z, rand() * 6, .63 + .72 * rand(), .26, .38, .1, 1986 + k);
    }
  }
}
