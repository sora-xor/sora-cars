import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { periodCityPlantingClear, poseAt, seeded, type PeriodCityLayout } from './layout';
import { face } from './valley-bank';

/** A small enamel parking lamp with a broad opal diffuser. */
export function parkingLamp(b: CityMeshBuilder, x: number, y: number, z: number): void {
  const at = y + 4.35;
  b.tint('#a09782').cylinder('stone', x, y, z, .26, .45, 8);
  b.tint('#4c4841').cylinder('metal', x, y + .4, z, .081, 3.88, 8);
  b.tint('#544e44').cylinder('metal', x, at - .16, z, .21, .23, 8);
  b.colour.setRGB(1.23, .68, .27);
  b.cylinder('lamp', x, at, z, .239, .32, 10);
  b.tint('#4b524d').cylinder('metal', x, at + .315, z, .52, .09, 10);
  b.cylinder('metal', x, at + .404, z, .31, .11, 10);
  b.beacon(x, at + .16, z, 1.62, .85, .29, .77);
}

/** A low timber shelter on the level end of the turnout, between the sign and
 * the first parking space. Its open sides preserve the view toward the valley. */
export function viewpoint(b: CityMeshBuilder, summer: boolean): void {
  const x = -16.84, z = 7.36, beam = '#543827';
  b.tint('#a9957e').box('stone', x - 2.25, x + 2.25, -.8, .15, z - 1.88, z + 1.88);
  b.tint('#817569').box('stone', x - 1.52, x + 1.52, -.32, .075, z - 2.23, z - 1.86);
  for (const s of [-1, 1]) {
    const u = x + s * 1.82, v = z + s * 1.37;
    for (const t of [-1, 1]) {
      const w = z + t * 1.37;
      b.tint('#a69a82').box('stone', u - .22, u + .22, .15, .48, w - .22, w + .22);
      b.tint(beam).box('wall', u - .12, u + .12, .48, 2.76, w - .12, w + .12);
      b.tint('#a4754d').box('wall', u - .27, u + .27, 2.39, 2.56, w - .22, w + .22);
    }
    for (const h of [.52, 1.05]) b.tint(beam).box('wall', u - .07, u + .07, h, h + .09, z - 1.43, z + 1.43);
    b.tint(beam).box('wall', x - 2.3, x + 2.3, 2.55, 2.73, v - .1, v + .1);
    b.box('wall', u - .12, u + .12, 2.6, 2.81, z - 1.98, z + 1.98);
    b.box('wall', x - 2.52, x + 2.52, 2.66, 2.82, z + s * 2.08 - .08, z + s * 2.08 + .08);
    b.box('wall', x + 2.46 * s - .08, x + 2.46 * s + .08, 2.66, 2.82, z - 2.1, z + 2.1);
    // Bench slats and matching back rest.
    b.tint('#755037').box('wall', x + s - .09, x + s + .09, .15, .58, z + .47, z + 1.12);
    const ridge: Vec3 = [x + s * .65, 4.17, z];
    b.tint('#425058');
    face(b, 'roof', [[x - 2.54, 2.8, z + s * 2.16], [x + 2.54, 2.8, z + s * 2.16],
      [x + .65, 4.17, z], [x - .65, 4.17, z]]);
    face(b, 'roof', [[x + s * 2.54, 2.8, z - 2.16], [x + s * 2.54, 2.8, z + 2.16], ridge]);
    for (let k = 1; k <= 12; k++) {
      const f = k / 13, u = x - 2.53 + f * 5.06, v = x - .64 + f * 1.28;
      face(b.tint('#576363'), 'roof', [[u, 2.82, z + s * 2.16], [u + .045, 2.82, z + s * 2.16],
        [v + .045, 4.18, z], [v, 4.18, z]]);
    }
  }
  for (let i = 0; i < 4; i++) {
    const v = z + .46 + i * .178;
    b.tint('#a76b43').box('wall', x - 1.47, x + 1.47, .58, .65, v, v + .15);
  }
  b.tint('#40484e').box('metal', x - .83, x + .83, 4.1, 4.32, z - .12, z + .12);
  b.tint(beam).box('wall', x - 1.83, x + 1.83, .94, 1.11, z + 1.15, z + 1.28);
  b.colour.setRGB(2.26, 1.14, .48);
  b.box('lamp', x - .81, x + .81, 2.45, 2.57, z - .55, z - .33, '');
  b.beacon(x, 2.45, z - .45, 1.68, .88, .34, .52);
  // The viewing scope has a cast pedestal and a pair of short eyepieces.
  b.tint('#656966').cylinder('metal', -8.1, -.98, 7.46, .255, .17);
  b.tint('#969a94').cylinder('metal', -8.1, -.81, 7.46, .088, 1.24);
  b.tint('#495054').box('metal', -8.31, -7.89, .37, .69, 7.29, 7.64);
  b.tint('#c7c6b6').box('metal', -8.32, -7.88, .62, .85, 7.27, 7.81);
  for (const x of [-8.21, -7.99]) b.tint('#353535').box('metal', x - .05, x + .05, .65, .77, 7.14, 7.29);
  parkingLamp(b, -12.74, -.43, 7.85);
  parkingLamp(b, -31.14, .01, 10.86);
  for (const [u, y, v] of [[-10.68, -.67, 6.92], [-32.8, .17, 3.68]] as const) {
    b.tint('#776957').box('stone', u - 1.31, u + 1.31, -.96, y + .4, v - .72, v + .72);
    b.tint('#403d33').flat('ground', u - 1.22, u + 1.22, v - .61, v + .61, y + .417);
    b.plant(FLORA_KIND.maple, u, y + .38, v, .9, u > -20 ? .38 : .68, summer ? .17 : .94, summer ? .39 : .14, .045, -u * 100);
    for (let k = -2; k <= 2; k++)
      b.plant(FLORA_KIND.bush, u + k * .48, y + .38, v - .32, k * 2.37, .67, .29, .41, .084, 505 + k);
  }
}

/** These crowns are seen over the railing on the upper leg as well as from
 * below. Stream them with the upper turnout to keep both views populated.
 * Root each trunk on the valley slope opposite the retaining wall. */
export function overlookTrees(b: CityMeshBuilder, layout: PeriodCityLayout): void {
  b.frame(0, 0, 0, 0);
  for (let p = 4744; p < 4803; p += 4) {
    const rand = seeded(p * 41), at = poseAt(layout.course, p);
    const cedar = p % 12 === 0, d = at.width + 6.5 + rand() * 5;
    const x = at.x - d * Math.cos(at.heading), z = at.z + d * Math.sin(at.heading);
    const y = layout.vegetationGroundHeightAt(x, z);
    if (y === null || !periodCityPlantingClear(layout, x, z, 2.5)) continue;
    const summer = !!layout.course.storySummer;
    if (cedar) b.plant(FLORA_KIND.cedar, x, y - .4, z, rand() * 6, .79 + .17 * rand(), .11, .2, .13, p);
    else b.plant(FLORA_KIND.maple, x, y - .42, z, rand() * 6, 1.72 + .39 * rand(),
      summer ? .21 : .73, summer ? .49 : .08 + .29 * rand(), .058, p);
  }
}
