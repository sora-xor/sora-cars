import * as THREE from 'three';
import { isRealPicture } from '../graphics';
import type { CityMeshBuilder } from './geometry';
import { nikkoFrontage } from './yasukawa-plan';
import { cherryWalk, onCherryWalk } from './cherry-walk';
import { cherryBough } from './boughs';
import { FLORA_KIND } from './flora';
import { hashInts, periodCityPlantingClear, poseAt, seeded, type PeriodCityLayout } from './layout';
import { roadPlantingClear } from './planting';
import { SIGN_REGIONS } from './signs';
import { APPROACH_LAMP_GAP, approachPlantStation, streetCrossings } from './street';

/** Small pools of light at ground level, underneath the inn's eaves. Four uprights,
 * paper panels, bronze caps and a square stone pedestal share the chunk materials. */
function gardenLight(b: CityMeshBuilder, x: number, y: number, z: number): void {
  b.tint('#675c58').box('stone', x - .235, x + .235, y, y + .38, z - .235, z + .235);
  b.tint('#322627').box('metal', x - .20, x + .20, y + .38, y + .44, z - .20, z + .20);
  b.colour.setRGB(1.65, .54, .106);
  b.box('lamp', x - .16, x + .16, y + .44, y + .84, z - .16, z + .16, 'bt');
  b.tint('#362321');
  for (const dx of [-.17, .17]) for (const dz of [-.17, .17]) {
    b.box('metal', x + dx - .02, x + dx + .02, y + .43, y + .86, z + dz - .02, z + dz + .02, 'bt');
  }
  b.box('metal', x - .225, x + .225, y + .84, y + .9, z - .225, z + .225);
  b.box('metal', x - .16, x + .16, y + .9, y + .95, z - .16, z + .16);
  b.beacon(x, y + .66, z, 1.65, .44, .11, .28);
}

/** Street gardens between the shop lamps. Use a separate station stream so moving
 * between chunks never changes the tree at a given place or the shop behind it. */
export function streetGardens(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number): void {
  cherryWalk(b,layout,from,to);
  const course = layout.course, crossings = streetCrossings(layout);
  const station = layout.landmarks.some(l => l.kind === 'nikko-station');
  const lo = course.circuit ? 0 : course.poses[0]!.p;
  const hi = course.circuit ? course.length : course.poses.at(-1)!.p;
  // The 16 m shop row and 22 m road lamps occasionally coincide. Give each
  // adjusted planter to the chunk containing its final position.
  const start = Math.max(from, lo), end = Math.min(to, hi);
  const gap = layout.street.riverside || layout.street.nikkoStations ? APPROACH_LAMP_GAP : 0;
  for (let k = Math.ceil((start - gap - 8) / 16); k * 16 + 8 < end + gap; k++) {
    const p = gap ? approachPlantStation(k * 16 + 8) : k * 16 + 8;
    if (p < start || p >= end) continue;
    if (crossings.some(v => Math.abs(v - p) < 6) || layout.crossings.some(v => Math.abs(v.p - p) < (v.half ?? 12) + 2)) continue;
    const pose = poseAt(course, p);
    b.frame(pose.x, pose.y, pose.z, pose.heading);
    for (const side of [-1, 1] as const) {
      if (layout.street.hakone1986 && side === 1 && Math.abs(p - 4457) < 6) continue;
      const district = layout.districtAt(p, side), inn = district === 'onsen';
      // 'nikko' also describes autumn shop streets in Aizu, Kyoto and Nara.
      // Station cherries and flowering groves are placed by their route plans.
      if (station && p < 360 || layout.street.nikkoStations && nikkoFrontage(p, side)) continue;
      const town = district === 'town' || district === 'kanda';
      if (!inn && !town && district !== 'nikko') continue;
      const pick = seeded(hashInts(k, side, 4316));
      // The shops have occasional planters throughout the year. Keep the same
      // sites in summer, when the cherries have finished flowering.
      const garden = pick();
      // The riverside clearings begin beyond Hatsuishi. A route-wide style flag
      // must not continue those rows down the whole shopping street.
      const avenue = (layout.street.nikkoStations || layout.street.riverside === 'nikko') && onCherryWalk(layout, p) && !course.storySummer;
      // Gaps in the shop row give way to more closely spaced trees past the town.
      const chance = avenue ? (district === 'nikko' ? .32 : .58) : (inn ? .77 : town ? .31 : .12);
      if (garden > chance) continue;
      const cherry = avenue ? garden < chance * .87
        : station && !course.storySummer && district === 'nikko' && garden < .04;
      const x = side * (pose.width + 1.36);
      const site = b.world(new THREE.Vector3(x, 0, 0)), ground = layout.groundHeightAt(site.x, site.z);
      if (ground === null || Math.abs(ground - pose.y) > .35 ||
          !periodCityPlantingClear(layout, site.x, site.z, 1.12) || !roadPlantingClear(course, site.x, site.z, 1.12)) continue;
      const y = ground - pose.y;
      b.tint('#514543').box('stone', x - .42, x + .42, y - .12, y + .29, -.94, .94);
      b.tint('#927b69').box('stone', x - .45, x + .45, y + .29, y + .36, -.975, .975);
      b.tint('#261c21').flat('ground', x - .39, x + .39, -.91, .91, y + .362);
      const angle = pick() * 2 * Math.PI, scale = .83 + pick() * .32;
      // The photographed oak and maple share a planting type, selected by their foliage tint.
      const autumn = !!layout.street.autumn && !course.storySummer;
      if (cherry) {
        b.plant(FLORA_KIND.sakura, x, y + .3, 0, angle, Math.min(1,scale), 1.17,.64,.83, k);
        cherryBough(b,x,side,p);
      } else if (b.signs === SIGN_REGIONS.nara && pose.width < 3 && town) {
        // On the narrow climb a full crown crosses the chase camera.
        // Keep the stone planter and a low, rounded azalea instead.
        b.plant(FLORA_KIND.bush, x, y + .32, 0, angle, scale * 1.44, autumn ? .49 : .13, .26, .059, k);
      } else if (b.signs === SIGN_REGIONS.kyoto && (
        layout.street.buildings?.some(run => run.character === 'gion' && p >= run.from && p < run.to)
        || layout.street.realBlocks?.some(block => side === block.side && p >= block.from && p < block.to))) {
        // Low evergreen centres leave the inn signs and display windows
        // visible between the separately planted street trees.
        b.plant(FLORA_KIND.bush, x, y + .32, 0, angle, scale * 1.28, .18, .37, .12, k);
      } else {
        // The clipped planter oaks at Yumoto sit below the first balcony.
        // Keep their roots, the two shrubs and the garden lamps in place.
        const clipped = inn && isRealPicture() && layout.street.buildings?.some(
          block => block.character === 'yumoto' && p >= block.from && p < block.to);
        b.plant(FLORA_KIND.maple, x, y + .3, 0, angle, clipped ? scale * .745 : scale,
          autumn ? 1 : .36, autumn ? .44 : .74, .24, (k + 2 * side) & 1);
      }
      for (const dz of [-.59, .59]) {
        b.plant(FLORA_KIND.bush, x, y + .32, dz, pick() * Math.PI, .66 + pick() * .18, .16, .34, .17, k + side);
      }
      if (inn && pick() < .75) gardenLight(b, x, y + .36, -.69);
    }
  }
}
