import { MathUtils, Vector3 } from 'three';
import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { mountainDeckSection, poseAt, seeded, type PeriodCityCourse, type PeriodCityLayout, type PeriodCrossing } from './layout';
import { beam, post } from './road-structures';
import { roadPlantingClear } from './planting';
import { rock } from './valley-bank';

// In the bridge frame x runs downstream and z points up the road. The
// broad bed of the Daiya gives way to a narrow tributary in the side gorge.
function channel(site: PeriodCrossing) {
  const daiya = site.mountainSpans === 1;
  const level = daiya ? -8.6 : -11, wet = daiya ? 10 : 3.4;
  const centre = (x: number) => Math.sin(x * .084) * (daiya ? 4 : 2) + x * .08;
  const width = (x: number) => wet * (1 + .15 * Math.sin(.19 * x + .6));
  const surface = (x: number) => level - x * (daiya ? .012 : .035);
  return { centre, width, surface };
}

/** Use the same channel for mesh vertices, ground queries and the stream.
 * The water overlaps the banks and ends below the hillside at both ends. */
export function mountainChannels(course: PeriodCityCourse, crossings: readonly PeriodCrossing[]) {
  return crossings.filter(site => site.mountainSpans).map(site => {
    const at = poseAt(course, site.p), c = Math.cos(at.heading), s = Math.sin(at.heading);
    const { centre, width, surface } = channel(site);
    return (wx: number, wz: number, height: number) => {
      const dx = wx - at.x, dz = wz - at.z;
      if (Math.abs(dx) > site.span + 16 || Math.abs(dz) > site.span + 16) return height;
      const x = c * dx - s * dz, z = s * dx + c * dz;
      if (Math.abs(x) >= site.span || Math.abs(z) > 55) return height;
      const edge = Math.abs(z - centre(x)) - width(x);
      const bed = at.y + surface(x) - 2.4;
      const bank = MathUtils.smoothstep(edge, -2, site.mountainSpans === 1 ? 15 : 29);
      const end = MathUtils.smoothstep(Math.abs(x), site.span * .69, site.span * .95);
      return MathUtils.lerp(Math.min(height, bed), height, Math.max(end, bank));
    };
  });
}

function stream(b: CityMeshBuilder, layout: PeriodCityLayout, site: PeriodCrossing, grade: number) {
  const { centre, width, surface } = channel(site), random = seeded(site.p);
  // The current breaks into short streaks around the rocks. Keep the
  // underside of the bridge in shadow and the glints close to the water.
  const ripple = seeded(site.p + 1);
  function riffle(x: number, z: number, foam: boolean) {
    if (Math.abs(x) < 5) return;
    for (let i = 0; i < 5; i++) {
      const px = x + ripple() * 1.6, pz = z + (ripple() - .5) * (foam ? .38 : 1.1);
      const h = surface(px) + .025 + ripple() * .045;
      const w = .025 + ripple() * .09, length = .3 + ripple() * (foam ? 1.1 : 2.1);
      const value = (foam ? .28 : .07) * (.5 + ripple() * .8);
      b.colour.setRGB(value * .74, value, value * 1.13);
      b.face('metal', [[px, h, pz], [px + .21, h + .024, pz - w],
        [px + length, surface(px + length) + .032, pz + w], [px + .18, h, pz + w]], [0, 1, 0]);
    }
  }
  const steps = Math.ceil(site.span / 2);
  function edge(x: number, sign: number): Vec3 {
    return [x, surface(x), centre(x) + sign * (width(x) + 15)];
  }
  for (let i = 0; i < steps; i++) {
    const x = site.span * (2 * i / steps - 1), next = site.span * (2 * (i + 1) / steps - 1);
    b.tint('#ffffff').face('water', [edge(x, -1), edge(next, -1), edge(next, 1), edge(x, 1)], [0, 1, 0]);
    if (Math.abs(x) > site.span * .77) continue;
    for (let j = 0; j < 3; j++) {
      riffle(x, centre(x) + (ripple() - .5) * width(x) * 1.6, false);
    }
    for (const side of [-1, 1]) {
      // Cluster broken stones at the shallows, leaving the main current open.
      const reach = width(x), shoal = .65 + .35 * Math.sin(x * .18 + side);
      for (let k = 0; k < 4; k++) {
        const px = x + random() * 4 - 2;
        const z = centre(px) + side * (reach * (1 - shoal * random() ** 2) + random() * 5);
        const size = .3 + random() ** 2 * 1.65;
        rock(b, [px, surface(px) - .09, z], size, size * (.42 + random() * .4), k === 0, random, .32);
        if (size > .8) riffle(px, z - side * size, true);
      }
    }
  }

  // Use the excavated hillside height, with dry margins on both sides of the
  // water. In the steepest channels the opposite bank folds back towards the road.
  const trees = seeded(site.p + 1964);
  for (const side of [-1, 1]) for (let x = -site.span + 3; x < site.span - 2; x += 3.1 + trees() * 2) {
    for (let j = 0; j < 3; j++) {
      const px = x + trees() * 3 - 1.5, turn = Math.abs(px) > site.span * .8;
      const z = centre(px) + side * ((turn ? 0 : width(px) + 3) + 5.5 * j + trees() * 4);
      if (Math.abs(z) > site.half! - 1 || Math.abs(px) < 10) continue;
      const v = b.world(new Vector3(px, 0, z)), h = layout.vegetationGroundHeightAt(v.x, v.z);
      if (h === null || !Number.isFinite(h) || h - grade < surface(px) + 1 ||
          !roadPlantingClear(layout.course, v.x, v.z, 5)) continue;
      const cedar = trees() < .5;
      const colour: Vec3 = cedar ? [.053, .16, .087] : layout.course.storySummer ? [.15, .34, .095] : [.77, .065 + trees() * .28, .025];
      b.plant(cedar ? FLORA_KIND.cedar : FLORA_KIND.maple, px, h - grade - .44, z, trees() * Math.PI * 2,
        .68 + trees() * .51, ...colour, Math.floor(trees() * 1000));
      b.plant(FLORA_KIND.bush, px, h - grade - .1, z, trees() * Math.PI * 2, 1.4 + trees(), .17, .22, .06, j);
    }
  }
}

export function mountainBridge(b: CityMeshBuilder, layout: PeriodCityLayout, site: PeriodCrossing): void {
  const at = poseAt(layout.course, site.p), half = site.half!, spans = site.mountainSpans!;
  const start = site.p - half, length = 2 * half;
  const outer = at.width + mountainDeckSection([site], site.p, at.width).kerb;
  b.frame(at.x, at.y, at.z, at.heading);
  stream(b, layout, site, at.y);
  // Follow the changing tangent on Ōya-bashi and the 6% grade of Chichinoki-bashi.
  // Put each support in the road's frame at its own station.
  const girder = spans === 1 ? 2.25 : 1.65;
  for (let i = 0; i <= spans; i++) {
    const a = poseAt(layout.course, start + length * i / spans);
    b.frame(a.x, a.y, a.z, a.heading);
    if (i === 0 || i === spans) {
      b.tint('#878377').box('wall', -outer, outer, -14, -.24, -1.1, 1.1, 'b');
      for (const side of [-1, 1]) {
        const x = side * (outer - .12);
        b.tint('#aaa597').box('wall', x - .2, x + .2, -.55, 1.22, -.35, .35);
        b.tint('#bfb9a8').box('wall', x - .22, x + .22, 1.22, 1.31, -.37, .37);
      }
    } else {
      b.tint('#827e72').box('wall', -3.9, 3.9, -17, -girder - .8, -.85, .85, 'b');
      b.tint('#a19c8e').box('wall', -outer + .35, outer - .35, -girder - .85, -girder, -1.22, 1.22);
    }
  }
  b.frame(0, 0, 0, 0);
  const count = Math.ceil(length / 2.1);
  for (let i = 0; i < count; i++) {
    const p = start + length * i / count, q = start + length * (i + 1) / count;
    b.tint('#8f887c');
    beam(b, layout, 'wall', p, q, -outer, outer, -.55, -.03);
    for (const side of [-1, 1]) {
      const x = side * (outer - .12), web = side * (outer - 1);
      b.tint('#435f5b');
      beam(b, layout, 'metal', p, q, web - .09, web + .09, -girder, -.54);
      beam(b, layout, 'metal', p, q, web - .33, web + .33, -girder, -girder + .14);
      // The tapered kerb carries the posts and meets the slab below.
      b.tint('#a0b3ab');
      if (i) post(b, layout, 'metal', p, x, .063, .14, 1.1);
      for (const y of [.47, .74, 1.04]) beam(b, layout, 'metal', p, q, x - .055, x + .055, y, y + .08);
    }
  }
}
