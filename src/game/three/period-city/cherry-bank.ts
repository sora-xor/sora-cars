import { SANNAI } from './sannai';
import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { hashInts, periodCityPlantingClear, poseAt, seeded, type PeriodCityLayout, type PeriodSide } from './layout';
import { roadPlantingClear } from './planting';

type Random = () => number;

/** Broken flecks of sun on the top of a hedge. On the shaded bank mostly
 * moss green, in the openings between trees a few brighter gold leaves. */
function leafTips(b: CityMeshBuilder, x: number, y: number, z: number, size: number, light: number, random: Random) {
  for (let i = 0; i < 9; i++) {
    const a = random() * 6.28, r = random() * .38, c = Math.cos(a), s = Math.sin(a);
    // Follow the top of the mound so the light stays off its lower leaves.
    const cx = x + size * r * c, cz = z + size * r * s;
    const cy = y + size * (.69 - r * r + .044 * random()), w = .068 + .066 * random(), h = (random() - .26) * .09;
    const shade = light * (.48 + 1.18 * random());
    b.colour.setRGB(shade, shade * (.47 + .34 * random()), shade * .116);
    b.face('lamp', [[cx - w*c, cy - h, cz - w*s], [cx + .046*s, cy - .047, cz - .046*c],
      [cx + w*c, cy + h, cz + w*s], [cx - .046*s, cy + .047, cz + .046*c]], [-s*.71, .7, c*.71]);
  }
}

/** Cross sections at fixed stations let neighbouring chunks agree on the
 * height, pitch and setback of the old stone walls beyond the footpath. */
function edge(layout: PeriodCityLayout, p: number, side: PeriodSide) {
  const at = poseAt(layout.course, p);
  const beyond = 8.22 + 1.17 * Math.cos(p * .046 + 3 * side) + .34 * Math.sin(p * .114);
  const dx = side * Math.cos(at.heading), dz = -side * Math.sin(at.heading);
  const x = at.x + dx * (at.width + beyond), z = at.z + dz * (at.width + beyond);
  const ground = layout.groundHeightAt(x, z);
  if (ground === null || Math.abs(ground - at.y) > .72) return null;
  const height = 1.28 + .3 * Math.sin(p * .073 + side) + .17 * Math.cos(p * .215);
  return { x, z, dx, dz, ground, height };
}

export function cherryBanks(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number, crossings: readonly number[]) {
  if (layout.street.nikkoStations) return;
  b.frame(0, 0, 0, 0);
  const course = layout.course;
  for (let p = Math.ceil(Math.max(from,1748) / 4) * 4; p < Math.min(to, course.length + 9); p += 4) {
    if (crossings.some(v => Math.abs(v - p - 2) < 9)
      || layout.crossings.some(c => Math.abs(c.p - p - 2) < (c.half ?? 12) + 8)) continue;
    for (const side of [-1,1] as const) {
      if (side === -1 && Math.abs(p + 2 - SANNAI) < 8) continue;
      const district = layout.districtAt(p + 2, side);
      if (district !== 'forest' && district !== 'rural') continue;
      if (layout.landmarks.some(l => l.side === side && Math.abs(l.p - p - 2) < l.length / 2 + 7)) continue;
      const a = edge(layout, p, side), c = edge(layout, p + 4, side);
      if (!a || !c) continue;
      const x = (a.x + c.x) * .5, z = (a.z + c.z) * .5;
      const radius = Math.hypot(a.x - c.x, a.z - c.z) * .5 + 1.58;
      if (!roadPlantingClear(course,x,z,radius) || !periodCityPlantingClear(layout,x,z,radius)) continue;
      const rand = seeded(hashInts(p, side, 169));
      const up: Vec3 = [0,1,0], front: Vec3 = [-a.dx, .13, -a.dz];
      const point = (t: number, h: number, recess: number): Vec3 => {
        const d = recess + .19 * h;
        return [a.x + t * (c.x - a.x) + d * a.dx + t * d * (c.dx - a.dx),
          a.ground + t * (c.ground - a.ground) + (a.height + t * (c.height - a.height)) * h,
          a.z + t * (c.z - a.z) + d * a.dz + t * d * (c.dz - a.dz)];
      };
      const sun = .5 + .5 * Math.sin(.19 * p + side * 3.1);
      const enclosed = Math.sin(.048 * p + side * 2.4) > -.61;
      if (enclosed) {
        // A continuous dark backing behind three staggered courses. Uneven
        // widths and a raised cap break the straight highlight along the top.
        const panel = (s: number, t: number, lo: number, hi: number, d: number) =>
          b.face('granite',[point(s,lo,d),point(t,lo,d),point(t,hi,d),point(s,hi,d)],front);
        b.tint('#2e2737');
        panel(0,1,-.21,1,.045);
        b.face('granite',[point(0,-.21,.68),point(1,-.21,.68),point(1,1,.68),point(0,1,.68)],[a.dx,0,a.dz]);
        for (const s of [0,1]) b.face('granite',[point(s,-.21,0),point(s,-.21,.68),point(s,1,.68),point(s,1,0)],
          [(2*s-1)*side*-a.dz,0,(2*s-1)*side*a.dx]);
        for (let row = 0; row < 3; row++) {
          const n = row === 1 ? 6 : 5;
          let prev = 0;
          for (let i = 0; i < n; i++) {
            const t = i === n - 1 ? 1 : (i + .77 + .44 * rand()) / n;
            const v = .037 + .048 * rand() + .052 * sun;
            b.colour.setRGB(v * (1 + .38 * sun), v * .84, v * 1.09);
            panel(prev+.003,t-.003, row === 0 ? -.2 : row / 3 + .011, (row+1) / 3 -.011, -.052 * rand());
            prev = t;
          }
        }
        b.tint('#887968');
        panel(0,1,.98,1.08,-.09);
        b.face('granite',[point(0,1.08,-.09),point(1,1.08,-.09),point(1,1.08,.71),point(0,1.08,.71)],up);
      }
      // A second line of woodland beyond the masonry. Gaps between
      // groups let the lower slopes appear behind the flowering avenue.
      const stand = Math.sin(p * .092 + side);
      if (stand > -.55 && rand() < .56) {
        const d = 4 + 4 * rand(), tx = x + a.dx * d, tz = z + a.dz * d;
        const ground = layout.vegetationGroundHeightAt(tx,tz);
        if (ground !== null && roadPlantingClear(course,tx,tz,2.1) && periodCityPlantingClear(layout,tx,tz,2.1))
          b.plant(FLORA_KIND.maple,tx,ground-.06,tz,rand()*6.28,1.14+rand()*.69,.26,.43,.19,0);
      }
      for (let k = 0; k < 3; k++) {
        const size = 1.36 + 1.23 * rand() + .45 * stand;
        const [u, y, w] = point((k+.16+.65*rand())/3,0,enclosed ? .93 : .11);
        const warm = .36 + .65 * sun;
        b.plant(FLORA_KIND.bush,u,y-.06,w,rand()*6.28,size,warm,.54+.33*sun,.14,k);
        if (rand() < .8) leafTips(b,u,y-.06,w,size,.083+.78*sun*sun,rand);
      }
    }
  }
}
