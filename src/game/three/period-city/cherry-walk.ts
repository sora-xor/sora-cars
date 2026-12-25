import { SANNAI, sannai } from './sannai';
import { cherryBough } from './boughs';
import { cherryBanks } from './cherry-bank';
import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { hashInts, periodCityPlantingClear, poseAt, seeded, type PeriodCityLayout } from './layout';
import { roadPlantingClear } from './planting';
import { APPROACH_LAMP_GAP, approachPlantStation, streetCrossings } from './street';

/** Exposed, buttressed roots with a ring of grass and windblown flowers.
 * In the cutscene the verge has scattered pink highlights below the dark trunks. */
function rootFlare(b: CityMeshBuilder, x: number, scale: number, pick: () => number) {
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + pick() * .53, c = Math.cos(a), s = Math.sin(a);
    const reach = .73 + .39 * pick();
    const p = (r: number, h: number, w: number): Vec3 => [x + scale * (r*c - w*s), h*scale, scale * (r*s + w*c)];
    const top = p(.23,.67,0), knee = p(.54,.21,0), toe = p(reach,-.015,0);
    for (const sign of [-1,1]) {
      const n: Vec3 = [.59*c - sign*.59*s,.55,.59*s + sign*.59*c];
      b.tint(n[2] > .4 ? '#693e36' : '#31222a');
      const mid = p(.57,-.056,.16*sign);
      b.face('metal',[top, p(.27,-.11,.23*sign), mid, knee],n);
      b.face('metal',[mid,toe,knee],n);
    }
  }
  for (let k = 0; k < 5; k++) {
    const a = k * 2.4 + .7 * pick(), c = Math.cos(a), s = Math.sin(a);
    const u = x + .74*c, w = .97*s;
    b.plant(FLORA_KIND.grass,u,-.04,w,a,.58 + .5*pick(),.37,.51,.11,k);
    // Fold each blade along its midrib. A hairline of reflected amber on
    // the tips separates the smaller plants from the shadow of the crown.
    const beam = .026 + .17 * pick() ** 2;
    for (let leaf = 0; leaf < 10; leaf++) {
      const phi = leaf * 2.4 + a, vx = Math.cos(phi), vz = Math.sin(phi);
      const length = .13 + .41 * pick(), h = .53 - .42 * length + .13 * pick();
      const tip: Vec3 = [u + vx * length, h - .06, w + vz * length];
      const rib: Vec3 = [u + vx * length * .54, h, w + vz * length * .54];
      for (const side of [-1, 1]) {
        const value = beam * (side > 0 ? 1 : .17) * (.46 + pick());
        b.colour.setRGB(value, value * (.65 + .42 * pick()), value * .19);
        b.face('lamp', [[u, .035, w], [rib[0] - side * vz * .059, h - .078, rib[2] + side * vx * .059],
          tip, rib], [-vz * side, .35, vx * side]);
      }
    }
    for (let j = 0; j < 7; j++) {
      const dx = u + pick() * .68 - .34, dz = w + pick() * 1.08 - .54;
      const size = .059 + pick() * .069, y = .22 + .27 * pick();
      const corner = (i: number, l: number): Vec3 =>
        [dx + size*(i*c-l*.7*s),y+l*size*.71,dz+size*(i*s+l*.7*c)];
      b.colour.setRGB(.69 + .61*pick(),.18 + .67*pick(),1);
      b.face('flower',[corner(-1,-1),corner(1,-1),corner(1,1),corner(-1,1)],[-.71*s,.7,.71*c]);
    }
  }
}

/** Shinkyō's illustrated approach joins the first grove. Farther west,
 * leave breaks between groves for the bridge and the houses in Hanaishi. */
export function onCherryWalk(layout: PeriodCityLayout, p: number): boolean {
  const groves = layout.street.blossom;
  if (layout.street.nikkoStations) return false;
  return p >= 1748 && (!groves || groves.some(([from, to], i) => (i === 0 || p >= from) && p < to));
}

/** Only the primary avenue. The road and the streamed tree geometry
 * share the same clearance tests, including the stagger at the lamps. */
export function* avenueTrees(layout: PeriodCityLayout, from: number, to: number) {
  if (layout.street.nikkoStations || layout.street.riverside !== 'nikko' || layout.course.storySummer || to < 1748) return;
  const course = layout.course, crossings = streetCrossings(layout);
  for (let i = Math.floor((Math.max(1748,from)-9-APPROACH_LAMP_GAP)/12); i*12+3 < Math.min(to,course.length+15)+APPROACH_LAMP_GAP; i++) {
    for (const side of [-1,1] as const) {
      const pick = seeded(hashInts(i,side,8421)), station = i * 12 + 3 + 5.1 * pick();
      // The wide parts of both clearings already put the roots behind the lamp row.
      const clearing = Math.max(0, Math.min(1, (station-1930)/100, (2480-station)/72),
        Math.min(1, (station-4680)/110, (5290-station)/95));
      const offset = 2.12 + 2.03 * clearing + 1.03*pick();
      const p = offset < 3.4 ? approachPlantStation(station) : station;
      if (p < from || p >= to || !onCherryWalk(layout, p) || p > course.length + 15) continue;
      if (side === -1 && p > SANNAI - 38 && p < SANNAI + 12) continue;
      const district = layout.districtAt(p,side);
      if (district !== 'forest' && district !== 'park' && district !== 'rural') continue;
      if (crossings.some(v => Math.abs(p-v) < 6)
          || layout.crossings.some(c => Math.abs(p-c.p) < (c.half ?? 12)+5)
          || layout.landmarks.some(l => l.side === side && Math.abs(p-l.p) < l.length/2+4)) continue;
      const a = poseAt(course,p), x = side * (a.width + offset);
      const wx = a.x + Math.cos(a.heading)*x, wz = a.z - Math.sin(a.heading)*x;
      const ground = layout.groundHeightAt(wx,wz);
      if (ground === null || Math.abs(ground-a.y) > .57 ||
        !roadPlantingClear(course,wx,wz,1.64) || !periodCityPlantingClear(layout,wx,wz,1.66)) continue;
      const scale = .946 - .114 * clearing + .302 * pick();
      yield { i, side, p, a, x, ground, scale, pick, clearing, wx, wz };
    }
  }
}

/** A double avenue in the mountain clearings. Each location owns its own seed
 * and chunk by its actual position, including the small stagger between rows. */
export function cherryWalk(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  if (layout.street.nikkoStations || layout.street.riverside !== 'nikko' || layout.course.storySummer || to < 1748) return;
  cherryBanks(b,layout,from,to,streetCrossings(layout));
  sannai(b,layout,from,to);
  for (const { i, side, p, a, x, ground, scale, pick, clearing } of avenueTrees(layout, from, to)) {
    b.frame(a.x,ground,a.z,a.heading);
    const light = .9 + .24*pick();
    // The bends in the two trunk shapes catch the light at different
    // heights. Cluster deep rose and pale flowers along the avenue.
    const flush = .5 + .5 * Math.cos(p*.08 + side*2.4);
    b.plant(FLORA_KIND.sakura,x,0,0,6.283*pick(),scale,light,
      .69+.39*flush+.17*pick(),.8+.24*flush+.14*pick(),pick() < .52 ? 0 : 1);
    rootFlare(b,x,scale,pick);
    cherryBough(b,x,side,i,14,(.82 + .31*pick()) * (1 - clearing * .29));
  }
  b.frame(0,0,0,0);
}
