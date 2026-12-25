import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { CARVER, KIYOTAKI_SHRINE, PUMP_DRIVE, SHIROGAKE, SHRINE_WALK } from './kiyotaki-sites';
import { kiyotakiShrine } from './kiyotaki-shrine';
import { hashInts, periodCityPlantingClear, poseAt, seeded, type PeriodCityLayout, type PeriodSide } from './layout';
import { nikkoCarver } from './nikko-carver';
import { shirogake } from './shirogake';
import { face, rock } from './valley-bank';
import { MOUNTAIN_BLOSSOM } from './yasukawa-plan';

// The valley drops away on the left. Leave openings between stands there,
// with a second, darker line of sugi up the opposite bank. Seed by road
// station so that thinning one stand cannot shift any of the others.
function woods(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number, side: PeriodSide): void {
  const start = Math.max(from, side > 0 ? 4060 : 4500);
  const end = Math.min(to, 5420), summer = layout.course.storySummer;
  for (let p = Math.ceil(start / 6) * 6; p < end; p += 6) {
    if (p > 4536 && p < 4598) continue; // The cut and its banks own the roots here.
    const random = seeded(hashInts(p, side, 119120));
    const at = poseAt(layout.course, p), c = Math.cos(at.heading), s = Math.sin(at.heading);
    const point = (depth: number, along: number, margin: number) => {
      const offset = side * (at.width + depth);
      const x = at.x + c * offset + s * along, z = at.z - s * offset + c * along;
      const y = layout.vegetationGroundHeightAt(x, z);
      if (y === null || !periodCityPlantingClear(layout, x, z, margin)) return;
      return [x, y - .08, z] as const;
    };
    const cherry = MOUNTAIN_BLOSSOM.some(([a, b]) => a <= p && p < b);
    const stand = Math.sin(p * .046 + side * 1.7) + .57 * Math.cos(p * .119);
    const cliff = side < 0 && Math.abs(p - SHIROGAKE) <= 43;
    const sightline = side < 0 && (p > SHIROGAKE - 88 && p < SHIROGAKE ||
      p > KIYOTAKI_SHRINE - 55 && p < KIYOTAKI_SHRINE);
    if (!cliff) {
      for (const layer of [0, 1, 2]) {
        const flowering = cherry && (layer === 0 || layer === 1 && random() < .55);
        if (!flowering && (layer === 0 && sightline || stand + random() < (side > 0 ? .32 : -.18) + .15 * layer)) continue;
        const root = point([4.1, 10, 18][layer]! + random() * (layer === 2 ? 9 : 4), random() * 4 - 2, 1.5);
        if (!root) continue;
        const turn = random() * 6.28, seed = Math.floor(10000 * random());
        if (flowering && !summer) {
          const blush = random();
          b.plant(FLORA_KIND.sakura, ...root, turn, 1.21 + random() * .57, 1.29, .5 + .33 * blush, .73 + .23 * blush, seed);
        } else if (!flowering && random() < .29 + layer * .23) {
          b.plant(FLORA_KIND.cedar, ...root, turn, .86 + random() * .54, .06, .14, .09, seed);
        } else {
          const beech = random() < .2 && !summer;
          b.plant(beech ? FLORA_KIND.beech : FLORA_KIND.maple, ...root, turn, .79 + random() * .65, .2, .36, .1, seed);
        }
      }
    }

    // Broken stone shows through low clumps on the cut side. Along the
    // water the lower plants leave sightlines over the rail to the hills.
    const depth = 3.6 + random() * (cliff ? .45 : 4.6);
    if (random() < (cliff ? .64 : side < 0 ? .38 : .16)) {
      const r = .53 + random() * .95, centre = point(depth, 0, r);
      if (centre) rock(b, centre, r, r * (.57 + .54 * random()), random() > .32, random, .52);
    }
    const drift = !summer && (cherry || Math.cos(p * .074 - side) > .83);
    for (let j = 0; j < (drift ? 6 : 3); j++) {
      const root = point(Math.max(2.6, depth + random() * 3.3 - 1.65), random() * 6 - 3, .52);
      if (!root) continue;
      const yaw = random() * 6.28, seed = Math.floor(10000 * random());
      if (drift && j > 2) {
        b.plant(FLORA_KIND.bush, ...root, yaw, .75 + random() * .78, .96, .11 + random() * .22, cherry ? .36 : .052, seed);
      } else {
        b.plant(FLORA_KIND.bush, ...root, yaw, .97 + random() * 1.73, .094 + random() * .09, .24, .063, seed);
      }
    }
  }
}

// A flat forecourt cut into a hill has a much higher plinth at its downhill
// corner. Match the four ramp sections to the dropped kerb and close
// the sides of the ramp. The shrine path meets the same kerb at an angle.
function apron(b: CityMeshBuilder, layout: PeriodCityLayout, p: number, side: PeriodSide, width: number,
  x: number, y: number, z: number, yaw: number, landing: number): void {
  let previous: { edge: Vec3; top: Vec3 } | undefined;
  for (let i = 0; i <= 4; i++) {
    const t = i / 4 - .5;
    const at = poseAt(layout.course, p + t * width), d = side * (at.width + .44);
    const kerb: Vec3 = [at.x + d * Math.cos(at.heading), at.y + .012, at.z - d * Math.sin(at.heading)];
    const u = -side * t * landing;
    const end: Vec3 = [x + u * Math.cos(yaw), y, z - u * Math.sin(yaw)];
    b.tint('#83807b');
    if (previous) {
      face(b, 'stone', [previous.edge, previous.top, end]);
      face(b, 'stone', [previous.edge, end, kerb]);
    }
    if (i === 0 || i === 4) {
      face(b.tint('#656361'), 'stone', [kerb, end,
        [end[0], end[1] - 1.4, end[2]], [kerb[0], kerb[1] - .3, kerb[2]]],
        [t * Math.sin(at.heading), 0, t * Math.cos(at.heading)]);
    }
    previous = { edge: kerb, top: end };
  }
}

export function kiyotakiRoad(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number): void {
  const contains = (p: number) => from <= p && p < to && p < layout.course.length;
  const site = (p: number, setback: number, rise = 0, turn = 0) => {
    const at = poseAt(layout.course, p), yaw = at.heading - Math.PI / 2, d = at.width + setback;
    const x = at.x + d * Math.sin(yaw), z = at.z + d * Math.cos(yaw);
    b.frame(x, at.y + rise, z, yaw + turn);
    return { x, y: at.y + rise, z, yaw: yaw + turn };
  };
  if (contains(CARVER)) {
    site(CARVER, 4.5, .54, .26);
    nikkoCarver(b);
  }
  if (contains(SHIROGAKE)) {
    site(SHIROGAKE, 6);
    shirogake(b, !!layout.course.storySummer);
  }
  if (contains(KIYOTAKI_SHRINE)) {
    const landing = site(KIYOTAKI_SHRINE, 6.7, 0, .3);
    kiyotakiShrine(b, !!layout.course.storySummer);
    b.frame(0, 0, 0, 0);
    apron(b, layout, SHRINE_WALK.p, SHRINE_WALK.side, SHRINE_WALK.approach,
      landing.x, landing.y + .04, landing.z, landing.yaw, 6.38);
  } else b.frame(0, 0, 0, 0);
  const first = Math.floor(Math.max(0, from) / layout.chunkLength), end = Math.min(to, layout.course.length);
  for (let key = first; key * layout.chunkLength < end; key++) {
    for (const lot of layout.chunks.get(key) ?? []) if (lot.nikkoPumps && contains(lot.p)) {
      apron(b, layout, lot.p, lot.side, PUMP_DRIVE, lot.x, lot.base + lot.rise + .102, lot.z, lot.yaw, PUMP_DRIVE + 1);
    }
  }
  for (const side of [-1, 1] as const) woods(b, layout, from, to, side);
}
