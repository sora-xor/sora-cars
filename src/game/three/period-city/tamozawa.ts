import { Vector3 } from 'three';
import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { seeded, type PeriodCityLayout } from './layout';
import { rock } from './valley-bank';

/** The steel bridge on Route 120, 1971. The river crosses under the deck
 * and bends away behind wooded gravel bars on either side of the road. */
export function tamozawaBridge(b: CityMeshBuilder, layout: PeriodCityLayout, grade: number, edge: number,
  half: number, level: number, left: number, right: number): void {
  const random = seeded(1971), outer = edge + 1.26;
  b.tint('#ffffff').flat('water', -right, left, -half, half, level);
  b.tint('#756e64').box('stone', -edge, edge, -.56, -.19, -half, half);
  for (const end of [-1, 1]) {
    const z = end * (half + 2);
    b.box('stone', -outer, outer, level - .4, -.17, z - 2, z + 2);
  }
  // Tamozawa's road bridge has a shallow steel girder below each kerb.
  // Keep the outer rails behind the lamps on the walk.
  for (const side of [-1, 1]) {
    const x = side * (edge + .6);
    b.tint('#91897d').box('stone', x - .66, x + .66, -.42, .22, -half, half);
    b.tint('#3d514e').box('metal', x - .33, x + .33, -1.48, -.42, -half, half);
    for (const y of [.61, .94, 1.28]) b.tint('#8ba39c').box('metal', x - .055, x + .055, y, y + .08, -half, half);
    for (let i = -8; i <= 8; i++) {
      const z = i * half / 8;
      if (Math.abs(i) === 8) b.tint('#aaa497').box('stone', x - .29, x + .29, -.48, 1.53, z - .34, z + .34);
      else b.tint('#597c74').box('metal', x - .08, x + .08, .2, 1.29, z - .07, z + .07);
    }
  }

  const grove = (x: number, y: number, z: number) => {
    const evergreen = random() < .45;
    b.plant(evergreen ? FLORA_KIND.cedar : FLORA_KIND.maple, x, y - .25, z, random() * 6.28,
      .52 + random() * .45, evergreen ? .06 : .18, .21 + random() * .11, .08, Math.floor(random() * 10000));
    b.plant(FLORA_KIND.bush, x, y, z, random() * 6.28, .9 + random(), .14, .25, .09, Math.floor(random() * 10000));
  };
  for (const side of [-1, 1]) {
    const reach = side > 0 ? left : right;
    // The terrain cut follows the bends of the road. Stitch the straight
    // stonework to the actual valley height, overlapping the cut on each bank.
    const steps = Math.ceil((reach - outer) / 3.5);
    for (const end of [-1, 1]) {
      let prev: Vec3[] = [];
      for (let i = 0; i <= steps; i++) {
        const x = side * (outer + i * (reach - outer) / steps);
        const lip = half + 1.8, row: Vec3[] = [[x, level - .25, end * half], [x, -.06, end * lip]];
        for (const offset of [6, 13, 22]) {
          const z = end * (half + offset), v = b.world(new Vector3(x, 0, z));
          const h = (layout.groundHeightAt(v.x, v.z) ?? grade) - grade;
          row.push([x, Math.max(-6, Math.min(16, h)) - offset * .035, z]);
        }
        if (i) {
          for (let j = 1; j < row.length; j++) {
            b.tint(j === 1 ? '#777564' : '#5b6439').face(j === 1 ? 'stone' : 'ground',
              [prev[j - 1]!, row[j - 1]!, row[j]!, prev[j]!], j === 1 ? [0, .26, -.966 * end] : [0, 1, 0]);
          }
          // Irregular shoals intrude into the stream below the retaining wall.
          const inset = 2 + Math.sin(i * .6 + end) * 1.7 + random() * 1.4;
          if (i < steps - 2) for (let k = 0; k < 3; k++) {
            const size = .42 + random() * 1.4;
            rock(b, [x + random() * 3 - 1.5, level, end * (half - inset * random())], size, size * .65, k === 0, random);
          }
          if (i > 1 && i < steps - 2 && random() < .68) grove(x, -.14, end * (lip + .12));
        }
        prev = row;
      }
    }
    // Let a low, wooded spit run out from one bank and hide the water's far edge.
    let prev: Vec3[] = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12, z = (2 * t - 1) * (half + 4);
      const toe = reach - 48 + 35 * t ** 1.6 + random() * 2;
      const crest = .45 + 1.7 * Math.cos(4 * t) ** 2;
      const row: Vec3[] = [[side * toe, level - .6, z], [side * (toe + 3), level + .85, z],
        [side * (toe + 7), level + 2.2, z], [side * (reach - 3), crest, z], [side * reach, crest + 1, z]];
      if (i) for (let j = 1; j < row.length; j++) {
        b.tint(j === 1 ? '#89836e' : '#56643e').face(j === 1 ? 'stone' : 'ground',
          [prev[j - 1]!, row[j - 1]!, row[j]!, prev[j]!], [-.55 * side, .84, 0]);
      }
      if (i > 0 && i < 12) {
        grove(side * (reach - 3), crest, z);
        grove(side * (toe + 7), level + 2.2, z);
        rock(b, [side * (toe + 1), level, z], 1.6 + random(), .8 + random(), true, random);
        if (i < 9) {
          const t = random() * .6 + .2;
          grove(side * (toe + 7 + t * (reach - toe - 10)), (level + 2.2) * (1 - t) + crest * t, z);
        }
      }
      prev = row;
    }
  }
}
