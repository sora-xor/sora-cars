import { Color } from 'three';
import { isRealPicture } from '../graphics';
import { parkedCar } from './buildings';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { viewpoint } from './iroha-lookout';
import { lookoutWall } from './kurokamidaira-wall';
import { lookoutSections, poseAt, type LookoutSite, type PeriodCityCourse } from './layout';
import { siteBoard } from './signs';

/** 黒髪平 on the outside of れ. The curved verge climbs through the turnout,
 * but the parking row and the strip along the valley rail share a level pad. */
export function buildKurokamidaira(b: CityMeshBuilder, course: PeriodCityCourse, site: LookoutSite): void {
  const at = poseAt(course, site.apex), sections = lookoutSections(course, site);
  b.frame(at.x, at.y, at.z, at.heading);
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1]!, d = sections[i]!;
    const edgeA: Vec3 = [a.inner, a.y, a.z], edgeB: Vec3 = [d.inner, d.y, d.z];
    const rowA: Vec3 = [a.aisle, a.level, a.z], rowB: Vec3 = [d.aisle, d.level, d.z];
    const lipA: Vec3 = [a.outer, a.level, a.z], lipB: Vec3 = [d.outer, d.level, d.z];
    b.tint('#827f78');
    if (i > 1) {
      b.face('ground', [edgeA, rowA, edgeB], [0, 1, 0]);
      b.face('ground', [rowA, lipA, rowB], [0, 1, 0]);
    }
    if (i < sections.length - 1) {
      b.face('ground', [rowA, rowB, edgeB], [0, 1, 0]);
      b.face('ground', [lipA, lipB, rowB], [0, 1, 0]);
    }

    const dx = d.outer - a.outer, dz = d.z - a.z, length = Math.hypot(dx, dz);
    b.tint('#77746a').face('stone', [lipA, lipB, [d.outer, -30, d.z], [a.outer, -30, a.z]], [dz / length, 0, -dx / length]);
    const posts = Math.ceil(length / 2);
    for (let j = i === 1 ? 0 : 1; j <= posts; j++) {
      const t = j / posts, x = a.outer + dx * t, y = a.level + (d.level - a.level) * t, z = a.z + dz * t;
      b.tint('#574f45').box('metal', x - .04, x + .04, y, y + 1.05, z - .04, z + .04);
    }
    for (const h of [.46, .99]) {
      const u = a.level + h, v = d.level + h;
      b.tint('#746655').face('metal', [[a.outer, u, a.z], [d.outer, v, d.z],
        [d.outer, v + .06, d.z], [a.outer, u + .06, a.z]], [-dz / length, 0, dx / length]);
    }
  }

  if (isRealPicture()) lookoutWall(b, at, !!course.storySummer);
  // The bay opens up on the way out of the bend.
  b.frame(at.x, at.y + site.level, at.z, at.heading + Math.PI / 2);
  if (isRealPicture()) viewpoint(b, !!course.storySummer);
  for (let i = 0; i <= 5; i++) {
    const x = -31 + i * 2.6;
    b.tint('#d6cdb1').flat('wall', x - .05, x + .05, 5.5, 10.6, .018);
    if (i < 5) b.tint('#b9b6a6').box('stone', x + .48, x + 2.12, 0, .14, 9.75, 9.96);
  }
  parkedCar(b, -21.9, 5.8, new Color('#ede5cd'));
  parkedCar(b, -27.1, 5.7, new Color('#7e3633'));
  parkedCar(b, -29.7, 5.83, new Color('#324353'));

  b.frame(at.x, at.y, at.z, at.heading + Math.PI / 2);
  for (const x of [1.85, 4.15]) b.tint('#564034').box('wall', x - .09, x + .09, -.2, 2.4, 6.02, 6.2);
  b.tint('#6b4b31').box('wall', 1.45, 4.55, 1.27, 2.31, 5.88, 6.05);
  const print = b.print;
  b.print = siteBoard('kurokamidaira');
  // Blue is the sign material's code for paint on an unlit board.
  b.colour.setRGB(0, 0, 1);
  b.front('sign', 1.54, 4.46, 1.35, 2.23, 5.86);
  b.print = print;
  b.frame(0, 0, 0, 0);
}
