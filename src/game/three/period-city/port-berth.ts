import type { CityMeshBuilder, Vec3 } from './geometry';
import { poseAt, seeded, type PeriodCityLayout } from './layout';
import { QUAY, STEP } from './open-ground';
import { face } from './valley-bank';

// Lay a line from the fairlead to the neck of the iron post. The ring's second
// axis follows the slope at that point on the sag, including the steeper ends.
function hawser(b: CityMeshBuilder, [x, y, z]: Vec3, post: Vec3, sag: number) {
  const dx = post[0] - x, dy = post[1] + .41 - y, dz = post[2] - z;
  const run = Math.hypot(dx, dz), u = dx / run, v = dz / run;
  let last: Vec3[] = [];
  for (let j = 0; j <= 9; j++) {
    const t = j / 9, slope = dy + 4 * sag * (2*t - 1);
    const length = Math.hypot(run, slope), ring: Vec3[] = [];
    const sleeve = j < 2 || j > 7;
    const radius = sleeve ? .077 : .058;
    const cx = x + t * dx, cy = y + t * dy - 4 * sag * t * (1 - t), cz = z + t * dz;
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, r = radius * Math.cos(a), h = radius * Math.sin(a) / length;
      ring.push([cx + v*r - u*slope*h, cy + run*h, cz - u*r - v*slope*h]);
    }
    if (j) {
      b.tint(sleeve ? '#74665b' : '#d3bd90');
      for (let i = 0; i < 6; i++) {
        const k = (i + 1) % 6, a = ring[i]!, c = ring[k]!;
        face(b, 'metal', [last[i]!, last[k]!, c, a], [a[0]+c[0]-2*cx, a[1]+c[1]-2*cy, a[2]+c[2]-2*cz]);
      }
    }
    last = ring;
  }
  const [px, py, pz] = post;
  b.tint('#41424b').box('metal', px-.39, px+.39, py-.06, py+.072, pz-.37, pz+.37);
  b.tint('#c59947').cylinder('metal', px, py+.09, pz, .217, .124, 8, false);
  for (const h of [.28, .408]) {
    b.tint(h === .28 ? '#998163' : '#beaa84').cylinder('metal', px, py+h, pz, .26, .103, 10);
  }
}

/** Shiokaze Maru. Use the ship's own frame for the fairleads and the quay's
 * actual bend and grade for her lines ashore. +X is the bow, -Z is shoreward. */
export function berth(b: CityMeshBuilder, layout: PeriodCityLayout, p: number, depth = 13) {
  const a = poseAt(layout.course, p), d = a.width + depth, c = Math.cos(a.heading), s = Math.sin(a.heading);
  b.frame(a.x + d*c, a.y + QUAY.level, a.z - d*s, a.heading + Math.PI/2);
  const shore = (station: number, beyond: number): Vec3 => {
    const q = poseAt(layout.course, station), r = q.width + beyond;
    const dx = q.x + r*Math.cos(q.heading) - a.x, dz = q.z - r*Math.sin(q.heading) - a.z;
    return [-dx*s - dz*c, q.y - a.y - QUAY.level, dx*c - dz*s - d];
  };

  // Every third post on the quay carries a lamp. Leave these free.
  const spacing = 2 * STEP;
  const tie = (slot: Vec3, offset: number, sag: number) => {
    let station = Math.round((p - offset) / spacing) * spacing;
    if (station % (3 * spacing) === 0) station += Math.sign(offset) * (Math.abs(offset) > 20 ? spacing : -spacing);
    if (layout.districtAt(station, 1) === 'quay') hawser(b, slot, shore(station, QUAY.edge - .9), sag);
  };
  tie([34.81, 5.7, -4.91], 46, .18);
  tie([-36.85, 4.16, -6.13], -46, .22);
  tie([21.96, 3.99, -6.82], 7, .35);
  tie([-18, 3.93, -6.91], -7, .31);

  // The ship's suspended tyres rest against pairs of rubber buffers.
  for (const station of [-29, -20, -10, .8, 13.51, 24.41]) {
    const [x, y, z] = shore(p - station, QUAY.edge);
    b.tint('#514843').box('metal', x-.92, x+.92, -.32, y+.068, z-.17, z+.22);
    for (const side of [-1, 1]) {
      const m = x + .43*side;
      b.tint('#24252c').box('metal', m-.27, m+.27, -.14, y-.08, z+.18, -7.36);
      b.tint('#c68b41').box('metal', m-.24, m+.24, y+.062, y+.118, z-.12, z+.16);
      b.tint('#34313a').cylinder('metal', m, y+.115, z, .084, .058, 6);
    }
  }

  // Shards of lamplight in the slot along the hull and in the open water
  // beneath the overhangs. Like the quay water, these follow the road grade.
  const rand = seeded(7159);
  const glints = (centre: number, width: number, reach: number, hue: Vec3) => {
    for (let i = 0; i < 21; i++) {
      const x = centre + width * (rand() - .5), t = rand();
      const [, level, edge] = shore(p - x, QUAY.edge);
      const z = edge + .16 + t * reach, y = level + QUAY.level + .067 + rand()*.038;
      const w = .12 + rand()*.92, h = .047 + rand()*.12;
      b.colour.setRGB(...hue).multiplyScalar((1 - .61*t) * (.14 + rand()**2));
      face(b, 'lamp', [[x-w,y,z], [x,y,z-h], [x+w,y,z+.06], [x+.32*w,y+.015,z+h]]);
    }
  };
  glints(-41, 9, 8, [.29, .123, .036]);
  glints(-27, 10, 1.16, [.32, .133, .032]);
  glints(-19, 6, 1.16, [.13, .159, .18]);
  glints(24, 6, 1.24, [.31, .16, .055]);
  glints(35, 5, 3.75, [.5, .285, .122]);
  glints(42, 8, 12, [.16, .204, .25]);

  // Halo centres sit at the lenses on the Blender model, clear of the hoods.
  b.beacon(-27.13, 25.17, 0, 3.3, .044, .01, .35);
  b.beacon(-20.56, 14.79, -6.8, 2.7, .039, .008, .38);
  b.beacon(-21.19, 16.04, -4.88, 3.1, 2.12, 1.03, .58);
  b.beacon(-28.56, 16.13, -5.57, 2.67, 1.77, .96, .52);
  b.beacon(34.88, 17.36, 0, 2.75, 1.89, 1.3, .41);
  for (const sign of [-1, 1]) {
    b.beacon(34.88, 15.15, 1.91*sign, 2.53, .025, .008, .26);
    b.beacon(35.1, 14.42, 2.25*sign, 3.35, 2.05, .94, .55);
    for (const [x, z] of [[-18.55, -1.4], [25.03, 1.4]] as const) {
      b.beacon(x+.266*sign, 19.09, z-1.13, 2.68, 1.8, .92, .42);
    }
  }
  b.beacon(-18.55, 21.6, -1.4, 2.9, .027, .007, .31);
  b.beacon(25.03, 21.6, 1.4, 2.9, .027, .007, .31);
  b.frame(0, 0, 0, 0);
}
