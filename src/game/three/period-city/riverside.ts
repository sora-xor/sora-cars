import { buildWhole } from './build-slices';
import type { CityMeshBuilder } from './geometry';
import { type PeriodCityLayout, type PeriodSide, type arcadePeriodScenery, poseAt, seeded, hashInts } from './layout';
import { lanternIndex, neonPrint, printSlice } from './signs';
import { FLORA_KIND } from './flora';
import { cherryBough } from './boughs';
import { gorgeInns } from './gorge-inns';
import { deyamaShelf } from './deyama-shelf';
import { ohiradaiUpper } from './ohiradai-upper';
import { hatsuishi } from './hatsuishi';
import { yasukawaSlices } from './yasukawa';
import { upperDaiyaSlices } from './daiya';
import { nishiSando } from './nishi-sando';
import { kanayaSlices } from './kanaya';
import { miyanoshita } from './miyanoshita';
import { naraya } from './naraya';
import { ohiradaiVillage } from './ohiradai-village';
import { ohiradaiCurve } from './ohiradai-curve';
import { tonosawaRiver } from './tonosawa-river';
import { yumotoRiver } from './yumoto-river';
import { valleyBank } from './valley-bank';
import { RIVER_DECKS, riverDecks } from './river-decks';
import { riverFlowers, riverLight } from './river-flowers';
import { riversideGardens } from './river-gardens';
import { REAR_BRIDGE, valleyBridge } from './valley-bridge';

const banks = {
  hakone: { start: -100, end: 210 },
  nikko: { start: -100, end: 236 },
} as const;

/** The illustrated opening has inns uphill and an open river on the driver's
 * right on archived courses. The reconstructed routes keep their own station
 * and river coordinates. Hakone still uses the forest and railway details. */
export function illustratedApproach(base: ReturnType<typeof arcadePeriodScenery>, style: number) {
  if (!base.street || base.street.nikkoStations || (style !== 0 && style !== 2)) return base;
  const riverside = style === 0 ? 'hakone' : 'nikko';
  if (base.street.hakone1986) return { ...base, street: { ...base.street, riverside,
    // Broadcast orbit over the valley beyond Yumoto, clear of the pole line.
    airship: { p: 0, forward: 438, left: 11, height: 118, yaw: -.68 },
  } as const };
  const { start, end } = banks[riverside];
  const districtAt = (p: number, side: PeriodSide) => side === (p < -17 ? 1 : -1) && p >= start && p < end
    ? 'ravine' as const : base.districtAt(p, side);
  const landmarks = base.landmarks.map(l => l.side === -1 && l.p >= start && l.p < end ? { ...l, side: 1 as const } : l);
  return { ...base, districtAt, landmarks, street: { ...base.street, riverside } as const };
}

/** Tall white racing standards on the open edge of the pass. The banner's
 * surface uses the same two-sided, wind-driven cloth as the town signs. */
function standard(b: CityMeshBuilder, layout: PeriodCityLayout, p: number, side: PeriodSide) {
  const pose = poseAt(layout.course, p), x = side * (pose.width + 1.28);
  b.frame(pose.x, pose.y, pose.z, pose.heading - .18);
  b.tint('#45424a').box('metal', x - .036, x + .036, -.09, 4.55, -.034, .034);
  b.tint('#cca46b').box('metal', x - 1.02, x + .13, 4.27, 4.325, -.035, .035);
  b.tint('#d0ac76').box('metal', x - .06, x + .06, 4.5, 4.6, -.06, .06);
  // Cut the white fabric and round crest from the existing lantern print.
  // Separate strips keep the emblem circular even on the tall, narrow flags.
  const crest = neonPrint('lantern', lanternIndex('SORA')), saved = b.print;
  const centre = 1 - 92 / 256;
  b.colour.setRGB(Math.abs(p % 17) / 17, .83, 0);
  const cloth = (lo: number, hi: number, v0: number, v1: number) => {
    b.print = printSlice(crest, v0, v1);
    b.front('flag', x - .97, x - .08, lo, hi, 0);
  };
  cloth(1.05, 2.67, .852, .87);
  cloth(2.67, 3.56, centre - .225, centre + .225);
  cloth(3.56, 4.27, .852, .87);
  b.print = saved;
}

export const riverside = buildWhole(riversideSlices);
export function* riversideSlices(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  const place = layout.street.riverside;
  if (layout.street.nikkoStations) {
    hatsuishi(b, layout, from, to);
    yield* kanayaSlices(b, layout, from, to);
    yield* yasukawaSlices(b, layout, from, to);
    yield* upperDaiyaSlices(b, layout, from, to);
    nishiSando(b, layout, from, to);
    return;
  }
  if (layout.street.hakone1986) {
    yumotoRiver(b, layout, from, to);
    tonosawaRiver(b, layout, from, to);
    deyamaShelf(b, layout, from, to);
    ohiradaiCurve(b, layout, from, to);
    ohiradaiVillage(b, layout, from, to);
    ohiradaiUpper(b, layout, from, to);
    miyanoshita(b, layout, from, to);
    naraya(b, layout, from, to);
    return;
  }
  if (!place) return;
  const { start, end } = banks[place];
  if (from >= end || to <= start) return;
  const nikko = place === 'nikko';
  edgeDetails(b, layout, from, to, start, end, nikko);
  riversideGardens(b, layout, from, to, nikko);
  // The channel passes diagonally under the start. Cut opposite verges before
  // and after the crossing so the shopfronts face both stretches of river.
  valleyBank(b, layout, from, to, 1, start, -17, nikko);
  valleyBank(b, layout, from, to, -1, -17, end, nikko);
  gorgeInns(b, layout, from, to);
  if (!nikko) riverDecks(b, layout, from, to);
  if (nikko) {
    valleyBridge(b, layout, from, to, REAR_BRIDGE, 1);
    valleyBridge(b, layout, from, to, 33, -1);
  }
  const flags = nikko ? [-85, -68, 62, 82, 108, 164, 189, 212] : [-86, -63, -49, -37, -27, 22, 61, 97, 123, 165, 192];
  for (const p of flags) if (p >= from && p < to) standard(b, layout, p, p < -17 ? 1 : -1);
  // Closer crowns on the inn side frame the open channel. Place them clear
  // of the edge of the road and of the paper lanterns at the 16 m stations.
  if (nikko && !layout.course.storySummer) {
    for (const station of [-54, -35, -22, -10, 5, 23, 45, 72, 99, 136, 172, 202]) {
      // Keep the large rear crown's pattern, just beyond the lamp at −22 m.
      const rear = station === -22, p = rear ? -20 : station;
      if (p < from || p >= to) continue;
      const a = poseAt(layout.course, p), side = p < -17 ? -1 : 1;
      b.frame(a.x, a.y, a.z, a.heading);
      const x = side * (a.width + 1.76);
      b.plant(FLORA_KIND.sakura, x, -.035, 0, station * 1.63, 1.08, 1.2, .57, .81, station);
      cherryBough(b, x, side, station, rear ? 44 : 26, rear ? 1.22 : 1);
      b.tint('#96828c').box('granite', x - .42, x + .42, -.15, .25, -.66, .66);
    }
  }
  b.frame(0, 0, 0, 0);
}

/** Dressed granite along the Daiya instead of the steel barrier. The rails
 * use the chord between consecutive posts, including on the station bend. */
function edgeDetails(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number,
  start: number, end: number, nikko: boolean): void {
  const spacing = nikko ? 2.5 : 5;
  for (let p = Math.ceil(Math.max(from, start) / spacing) * spacing; p < Math.min(to, end); p += spacing) {
    const side = p < -15 ? 1 : -1;
    const a = poseAt(layout.course, p), c = poseAt(layout.course, p + spacing);
    const ax = a.x + side * (a.width + .65) * Math.cos(a.heading), az = a.z - side * (a.width + .65) * Math.sin(a.heading);
    const dx = c.x + side * (c.width + .65) * Math.cos(c.heading) - ax, dz = c.z - side * (c.width + .65) * Math.sin(c.heading) - az;
    const random = seeded(hashInts(p * 2, side, 991));
    b.frame(ax, a.y, az, Math.atan2(dx, dz));
    // Leave room next to the fans for their umbrellas and the platform steps.
    if (!nikko && RIVER_DECKS.some(at => Math.abs(p + .9 - at) < 4.05)) continue;
    if (nikko) {
      b.tint('#ac9897').box('granite', -.16, .16, -.08, .91, -.16, .16);
      b.tint('#bfa89b').box('granite', -.18, .18, .91, .97, -.18, .18);
      b.tint('#94807a').box('granite', -.19, .19, -.1, .22, -.19, .19);
      const span = Math.hypot(dx, dz), lift = (c.y - a.y) / 2;
      for (const h of [.16, .67]) {
        b.tint(h < .5 ? '#827076' : '#ae9998').box('granite', -.105, .105, h + lift, h + lift + .18, .14, span - .14);
      }
      for (let j = 0; j < 4; j++) {
        const z = span * j / 4;
        b.tint(j % 3 === 0 ? '#675d6a' : '#84747b').box('granite', -.13, .13, -.22, .15 + lift, z, z + span / 4 - .01);
      }
    } else if (p % 15 === 0) {
      riverLight(b, side);
    }
    if (p % 5 === 0 && random() > .23) riverFlowers(b, side, nikko && !layout.course.storySummer, random);
  }
}
