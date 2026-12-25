import assert from 'node:assert/strict';
import test from 'node:test';
import { arcadeFramePoint, SHINKO_1986 } from '../src/game/arcade-geography';
import { arcadeDriveCourse, courseHeading } from '../src/game/drive/course';
import { periodStreetTrack } from '../src/game/street/period-road';
import { streetSampleIndexAtPosition } from '../src/game/street/track';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { KOFUKUJI_HALLS, kofukujiHalls, kofukujiPlace, type KofukujiHall } from '../src/game/three/period-city/kofukuji-halls';
import { buildLandmark, type PeriodLandmarkKind } from '../src/game/three/period-city/landmarks';
import { tollCanopy } from '../src/game/three/period-city/nara-roadside';
import { ARCADE_1986_LANDMARKS, arcadeDistrictAt, arcadePeriodScenery, createPeriodCityLayout, landmarkFootprint, poseAt, seeded, TOKYO_1986_CROSSINGS,
  TOKYO_1986_LANDMARKS, TOKYO_1986_STREET, tokyoDistrictAt, type PeriodCityCourse, type PeriodCityOptions, type PeriodCityPose, type PeriodFootprint, type PeriodLandmark, type PeriodLot } from '../src/game/three/period-city/layout';
import { streetCrossings } from '../src/game/three/period-city/street';
import { realBearing, streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

/**
 * The buildings the 1986 accuracy check had left out. Coordinates are OpenStreetMap's outline centres, or read off the
 * GSI aerial survey of 1984-86 where the map has none (world/research/routes/*.md, world/research/arcade).
 */
function published(route: 'nara-1986' | 'tokyo-1986' | 'kyoto-1986', lanes = false): { course: PeriodCityCourse; sector: (p: number) => number } {
  const raw = publishedStreetBundle(route).track, track = lanes ? periodStreetTrack(raw) : raw;
  const poses = track.samples.map(s => ({ p: s.progressMm! / 1000, x: -s.eastMm! / 1000, z: s.northMm! / 1000, y: s.elevationMm! / 1000,
    heading: -s.headingMicroturn! * Math.PI * 2 / 1e6, width: s.halfWidthMm! / 1000 }));
  return { course: { length: track.lengthMm / 1000, circuit: track.topology === 'circuit', poses },
    sector: p => track.samples[streetSampleIndexAtPosition(track, p * 1000)]!.sector! };
}
const nara = published('nara-1986'), tokyo = published('tokyo-1986'), kyoto = published('kyoto-1986');
// Races now run on the 1986 lane widths; older recorded ones keep the published road.
const naraLanes = published('nara-1986', true), tokyoLanes = published('tokyo-1986', true), kyotoLanes = published('kyoto-1986', true);
const onLanes = new Map([[nara.course, naraLanes.course], [tokyo.course, tokyoLanes.course], [kyoto.course, kyotoLanes.course]]);
const NARA = { lat: 34.6819736, lon: 135.8189031 }, TOKYO = { lat: 35.69587, lon: 139.75312 }, KYOTO = { lat: 34.9871862, lon: 135.758451 };

const inside = (f: PeriodFootprint, x: number, z: number, margin = 0) => {
  const dx = x - f.x, dz = z - f.z, c = Math.cos(f.yaw), s = Math.sin(f.yaw);
  return Math.abs(dx * c - dz * s) < f.halfX + margin && Math.abs(dx * s + dz * c) < f.halfZ + margin;
};
const clearOfRoad = (f: PeriodFootprint, course: PeriodCityCourse, name: string) => {
  for (const pose of course.poses) for (const side of [-1, 0, 1]) {
    const l = side * pose.width;
    assert.ok(!inside(f, pose.x + Math.cos(pose.heading) * l, pose.z - Math.sin(pose.heading) * l, .5), `${name} is clear of the road at ${pose.p}`);
  }
};
const bounds = (kind: PeriodLandmarkKind) => {
  const b = new CityMeshBuilder(0, 0), low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  buildLandmark(b, kind, seeded(1986));
  for (const mesh of b.finish().values()) {
    mesh.computeBoundingBox();
    const { min, max } = mesh.boundingBox!;
    [min.x, min.y, min.z].forEach((v, i) => { low[i] = Math.min(low[i]!, v); });
    [max.x, max.y, max.z].forEach((v, i) => { high[i] = Math.max(high[i]!, v); });
    mesh.dispose();
  }
  return { low, high, triangles: b.triangles };
};

const naraLandmarks = streetScene('nara-1986', false, true)!.landmarks, kyotoLandmarks = streetScene('kyoto-1986', false, true)!.landmarks;
/** Each site: its landmark, side, surveyed centre, and the height and triangles it may reach. */
const SITES: readonly { kind: PeriodLandmarkKind; course: PeriodCityCourse; list: readonly PeriodLandmark[]; side: 1 | -1; at: { x: number; z: number }; low: number; high: number; most: number }[] = [
  { kind: 'nara-bronze-hall', course: nara.course, list: naraLandmarks, side: -1, at: realBearing(NARA, 34.683262, 135.836669), low: 9, high: 13, most: 300 },
  { kind: 'nara-new-hall', course: nara.course, list: naraLandmarks, side: -1, at: realBearing(NARA, 34.683, 135.8379), low: 10, high: 14, most: 700 },
  { kind: 'parliamentary-museum', course: tokyo.course, list: TOKYO_1986_LANDMARKS, side: 1, at: realBearing(TOKYO, 35.678449, 139.746938), low: 12, high: 16, most: 1800 },
  { kind: 'foreign-ministry', course: tokyo.course, list: TOKYO_1986_LANDMARKS, side: 1, at: realBearing(TOKYO, 35.674094, 139.749171), low: 30, high: 38, most: 7000 },
  { kind: 'foreign-ministry-court', course: tokyo.course, list: TOKYO_1986_LANDMARKS, side: 1, at: realBearing(TOKYO, 35.674255, 139.750182), low: 30, high: 38, most: 12000 },
  { kind: 'finance-ministry', course: tokyo.course, list: TOKYO_1986_LANDMARKS, side: -1, at: realBearing(TOKYO, 35.6726, 139.749), low: 21, high: 27, most: 9000 },
  // The pagoda, the shrine, the rest house and its car park; then the shrine and the post office in Kyoto.
  { kind: 'sanjunoto', course: nara.course, list: naraLandmarks, side: 1, at: realBearing(NARA, 34.68225, 135.82968), low: 18, high: 21, most: 6000 },
  { kind: 'uneme-shrine', course: nara.course, list: naraLandmarks, side: -1, at: realBearing(NARA, 34.68185, 135.83021), low: 3, high: 6, most: 6000 },
  { kind: 'kikusuiro', course: nara.course, list: naraLandmarks, side: -1, at: realBearing(NARA, 34.68177, 135.834259), low: 13, high: 16, most: 9000 },
  { kind: 'jikkokudai', course: nara.course, list: naraLandmarks, side: 1, at: realBearing(NARA, 34.69283, 135.85033), low: 4, high: 7, most: 2500 },
  { kind: 'jikkokudai-yard', course: nara.course, list: naraLandmarks, side: 1, at: realBearing(NARA, 34.692568, 135.850396), low: .8, high: 2, most: 6000 },
  { kind: 'kumano-shrine', course: kyoto.course, list: kyotoLandmarks, side: -1, at: realBearing(KYOTO, 35.01776, 135.77811), low: 5, high: 8, most: 9000 },
  { kind: 'kyoto-post-office', course: kyoto.course, list: kyotoLandmarks, side: -1, at: realBearing(KYOTO, 34.98665, 135.75675), low: 38, high: 42, most: 12000 },
];

test('each site left out of the 1986 check now stands where it did, clear of the road', () => {
  for (const site of SITES) for (const course of [site.course, onLanes.get(site.course)!]) {
    const mark = site.list.find(l => l.kind === site.kind)!, f = landmarkFootprint(course, mark);
    assert.equal(mark.side, site.side, site.kind);
    assert.ok(inside(f, site.at.x, site.at.z), `${site.kind} covers its surveyed centre`);
    clearOfRoad(f, course, site.kind);
  }
});

test('each new building fits the ground reserved for it in every picture', () => {
  const previous = getPicture();
  try {
    for (const picture of ['real', 'clean', 'pixel'] as const) for (const site of [...SITES,
      { kind: 'doll-museum' as const, list: ARCADE_1986_LANDMARKS[1]!, low: 28, high: 33, most: 2500 },
      { kind: 'star-hotel' as const, list: ARCADE_1986_LANDMARKS[1]!, low: 35, high: 41, most: 7500 },
      { kind: 'tenkai' as const, list: ARCADE_1986_LANDMARKS[2]!, low: 4, high: 5.5, most: 1500 }]) {
      setPicture(picture);
      const mark = site.list.find(l => l.kind === site.kind)!, { low, high, triangles } = bounds(site.kind);
      assert.ok([...low, ...high].every(Number.isFinite) && triangles < site.most, `${site.kind}: ${triangles} triangles`);
      assert.ok(low[0]! >= -mark.length / 2 - .9 && high[0]! <= mark.length / 2 + .9, `${site.kind} length ${low[0]} to ${high[0]}`);
      assert.ok(low[2]! >= -.9 && high[2]! <= mark.depth + 1, `${site.kind} depth ${low[2]} to ${high[2]}`);
      assert.ok(high[1]! > site.low && high[1]! < site.high, `${site.kind} is ${high[1]} m high`);
    }
  } finally { setPicture(previous); }
});

test('Tenkai stands on one uncut rock: no face reaches the edge of a block, where both pictures draw a joint', () => {
  const b = new CityMeshBuilder(0, 0);
  buildLandmark(b, 'tenkai', seeded(1986));
  const uv = b.finish().get('granite')!.getAttribute('uv');
  assert.ok(uv.count > 200);
  for (let i = 0; i < uv.count; i++) assert.ok(uv.getX(i) > .4 && uv.getX(i) < .7 && uv.getY(i) > .6 && uv.getY(i) < .8, `corner ${i}: ${uv.getX(i)}, ${uv.getY(i)}`);
});

test('the Doll Museum stands on its real corner by Yamashita-bashi', () => {
  const run = arcadeDriveCourse(1);
  let x = 0, z = 0, best = { p: 0, lateral: 0, d: Infinity };
  const real = arcadeFramePoint(1, 35.44322, 139.65205);
  for (let p = 0; p < 4000; p++) {
    const h = courseHeading(run, p), d = Math.hypot(real.left - x, real.ahead - z);
    if (d < best.d) best = { p, lateral: (real.left - x) * Math.cos(h) + (real.ahead - z) * Math.sin(h), d };
    x -= Math.sin(h); z += Math.cos(h);
  }
  const mark = ARCADE_1986_LANDMARKS[1]!.find(l => l.kind === 'doll-museum')!;
  assert.equal(mark.side, Math.sign(best.lateral));
  assert.ok(Math.abs(best.p - mark.p) < mark.length / 2, `surveyed at ${best.p}`);
  assert.ok(Math.abs(best.lateral) > 6 + mark.clearance && Math.abs(best.lateral) < 6 + mark.clearance + mark.depth);
  assert.equal(arcadeDistrictAt(1, mark.p, mark.side), 'office');
  // The building stands back from the road behind its own court, so nothing generated may stand in front of it.
  assert.ok(mark.clearance < 5);
});

const HALLS: Readonly<Record<KofukujiHall, readonly [number, number]>> = {
  tokondo: [34.682906, 135.832214], temporary: [34.683222, 135.831156], lecture: [34.683606, 135.831157],
  treasure: [34.683533, 135.832533], hokuendo: [34.683452, 135.829912],
};

test("Kōfuku-ji's halls stand on their surveyed sites behind the pagoda, on the temple's level ground", () => {
  const { course } = nara, road = poseAt(course, 1221).y;
  assert.deepEqual(Object.keys(HALLS).sort(), Object.keys(KOFUKUJI_HALLS).sort());
  for (const [hall, [lat, lon]] of Object.entries(HALLS) as [KofukujiHall, readonly [number, number]][]) {
    const place = kofukujiPlace(course, hall), real = realBearing(NARA, lat, lon), site = KOFUKUJI_HALLS[hall];
    // The temporary hall's centre is read off the aerial: the map draws the larger hall finished in 2018.
    assert.ok(Math.hypot(place.x - real.x, place.z - real.z) < 4, `${hall} is ${Math.hypot(place.x - real.x, place.z - real.z)} m from its survey`);
    assert.ok(place.y > road + 1 && place.y < road + 3, `${hall} stands at ${place.y}`);
    clearOfRoad({ x: place.x, z: place.z, yaw: place.yaw, halfX: site.width / 2 + 4, halfZ: site.depth / 2 + 4 }, course, hall);
  }
  const b = new CityMeshBuilder(0, 0);
  kofukujiHalls(b, course);
  let top = -Infinity;
  for (const mesh of b.finish().values()) {
    const p = mesh.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      top = Math.max(top, p.getY(i));
      assert.ok(p.getZ(i) > 45, 'nothing stands forward of the terrace bank');
    }
    mesh.dispose();
  }
  assert.ok(top < road + 22 && top > road + 15, `the halls reach ${top - road} m, far below the pagoda`);
  assert.ok(b.triangles < 9000, `${b.triangles} triangles`);
});

/** The lots of a course with its 1986 sites and without them. */
function replaced(course: PeriodCityCourse, options: Omit<PeriodCityOptions, 'groundHeightAt' | 'real'>) {
  const lay = (landmarks: readonly PeriodLandmark[]) => createPeriodCityLayout(course, { ...options, landmarks, groundHeightAt: () => 0, real: true });
  const sites = options.landmarks!.filter(l => l.replaces), full = lay(options.landmarks!), empty = lay(options.landmarks!.filter(l => !l.replaces));
  const key = (l: PeriodLot) => [l.row, l.side, l.p, l.width, l.typology, l.storeys].join('/'), kept = new Set(full.lots.map(key)), old = new Set(empty.lots.map(key));
  return { sites, layout: full, gone: empty.lots.filter(l => !kept.has(key(l))), fresh: full.lots.filter(l => !old.has(key(l))) };
}

test("the ministries take only the invented blocks on their ground, on the published road and on the 1986 lanes", () => {
  for (const { course, sector } of [tokyo, tokyoLanes]) {
    const { sites, layout, gone, fresh } = replaced(course, { districtAt: (p, side) => tokyoDistrictAt(sector(p), p, side),
      crossings: TOKYO_1986_CROSSINGS, landmarks: TOKYO_1986_LANDMARKS, street: TOKYO_1986_STREET });
    assert.deepEqual(sites.map(l => l.kind).sort(), ['finance-ministry', 'foreign-ministry', 'foreign-ministry-court', 'parliamentary-museum']);
    for (const site of sites) {
      const f = landmarkFootprint(course, site);
      for (const lot of layout.lots) assert.ok(!inside(f, lot.footprint.x, lot.footprint.z), `${lot.id} stands on ${site.kind}`);
    }
    assert.ok(gone.length >= 15 && gone.length < 30, `${gone.length} blocks made way`);
    for (const lot of gone) assert.ok(sites.some(l => l.side === lot.side && Math.abs(l.p - lot.p) < (l.length + lot.width) / 2 + 1), `${lot.id} made way for nothing`);
    // One front reached 27 m into the Parliamentary Museum's corner: it keeps the part beside it.
    assert.ok(fresh.length === 1 && fresh[0]!.p < 2416 && gone.some(l => l.seed === fresh[0]!.seed), fresh.map(l => l.id).join(' '));
    // Their streets keep the zebra crossings they had.
    const crossings = streetCrossings(layout);
    assert.ok([2488, 3064, 3248].every(p => crossings.includes(p)), crossings.join(' '));
  }
});

/** A published street with its own scene, on either road. */
function scenery(route: 'nara-1986' | 'kyoto-1986', { sector }: ReturnType<typeof published>) {
  const scene = streetScene(route, false, true)!;
  return { ...scene, districtAt: (p: number, side: -1 | 1) => scene.overrides?.find(o => o.side === side && o.from <= p && p < o.to)?.district
    ?? scene.districts[sector(p)]![side < 0 ? 'right' : 'left'] };
}

test('the pagoda, the shrines and the post office take only the invented blocks on their ground', () => {
  for (const [route, roads, kinds, least, most] of [['nara-1986', [nara, naraLanes], ['kikusuiro', 'sanjunoto', 'uneme-shrine'], 6, 60],
    ['kyoto-1986', [kyoto, kyotoLanes], ['kumano-shrine', 'kyoto-post-office'], 6, 40]] as const) for (const road of roads) {
    const { sites, layout, gone, fresh } = replaced(road.course, scenery(route, road));
    assert.deepEqual(sites.map(l => l.kind).sort(), [...kinds]);
    for (const site of sites) {
      const f = landmarkFootprint(road.course, site);
      for (const lot of layout.lots) assert.ok(!inside(f, lot.footprint.x, lot.footprint.z), `${lot.id} stands on ${site.kind}`);
    }
    assert.ok(gone.length >= least && gone.length <= most, `${route}: ${gone.length} blocks made way`);
    for (const lot of gone) assert.ok(sites.some(l => l.side === lot.side && Math.abs(l.p - lot.p) < (l.length + lot.width) / 2 + 4), `${lot.id} made way for nothing`);
    for (const lot of fresh) assert.ok(lot.row === 1 && gone.some(g => g.seed === lot.seed && lot.width < g.width), lot.id);
  }
});

test("the driveway's toll gate roofs both lanes, its posts and booth outside the kerbs", () => {
  const gate = streetScene('nara-1986', false, true)!.street!.arches!.find(a => a.kind === 'toll-canopy')!, real = realBearing(NARA, 34.69314, 135.84043);
  for (const { course } of [nara, naraLanes]) {
    const at = poseAt(course, gate.p), b = new CityMeshBuilder(0, 0);
    assert.ok(Math.hypot(at.x - real.x, at.z - real.z) < 12, 'it stands where the aerial shows the roof');
    tollCanopy(b, at.width);
    for (const mesh of b.finish().values()) {
      const p = mesh.getAttribute('position');
      for (let i = 0; i < p.count; i++) assert.ok(Math.abs(p.getX(i)) > at.width + .8 || p.getY(i) > 4.5, `clear of the lanes at ${p.getX(i)}, ${p.getY(i)}`);
      mesh.dispose();
    }
    assert.ok(b.triangles < 600);
  }
});

test("Yokohama's streets keep their blocks round the Star Hotel and the Doll Museum, on both of the course's roads", () => {
  for (const [revision, widths] of [[undefined, undefined], [SHINKO_1986, true]] as const) {
    const run = arcadeDriveCourse(1, revision, widths), scene = arcadePeriodScenery(1, revision, widths), poses: PeriodCityPose[] = [];
    for (let p = 0, x = 0, z = 0; p <= 4000; p += 2) {
      const heading = courseHeading(run, p);
      poses.push({ p, x, z, y: 0, heading, width: 6 });
      x += Math.sin(heading) * 2; z += Math.cos(heading) * 2;
    }
    const course = { length: 4000, circuit: false, poses };
    const { sites, gone, fresh } = replaced(course, { districtAt: scene.districtAt, crossings: scene.crossings, landmarks: scene.landmarks, street: scene.street });
    assert.deepEqual(sites.map(l => l.kind), ['star-hotel', 'doll-museum']);
    // Where the road bends, a block behind the front row can reach the hotel's deep plot from farther along.
    const onSite = ({ footprint: f }: PeriodLot) => sites.some(l => {
      const site = landmarkFootprint(course, l), c = Math.cos(f.yaw), s = Math.sin(f.yaw);
      for (let u = -1; u <= 1; u += .1) for (let v = -1; v <= 1; v += .1) if (inside(site, f.x + u * f.halfX * c + v * f.halfZ * s, f.z - u * f.halfX * s + v * f.halfZ * c, .5)) return true;
      return false;
    });
    const near = (lot: PeriodLot, by: number) => sites.some(l => lot.p + lot.width / 2 > l.p - l.length / 2 - by && lot.p - lot.width / 2 < l.p + l.length / 2 + by);
    assert.ok(gone.length >= 5 && gone.length <= 14, `${gone.length} blocks made way`);
    for (const lot of gone) assert.ok(lot.side === -1 && onSite(lot), `${lot.id} made way for nothing`);
    // A front that overhung either site keeps the part beside it.
    for (const lot of fresh) assert.ok(lot.row === 1 && gone.some(g => g.seed === lot.seed && lot.width < g.width) && !near(lot, 0), lot.id);
  }
});

test('moving the New Grand and the Marine Tower to their mapped places moves no other plot', () => {
  for (const [revision, widths] of [[undefined, undefined], [SHINKO_1986, true]] as const) {
    const run = arcadeDriveCourse(1, revision, widths), scene = arcadePeriodScenery(1, revision, widths), poses: PeriodCityPose[] = [];
    for (let p = 0, x = 0, z = 0; p <= run.finish; p += 2) {
      const heading = courseHeading(run, p);
      poses.push({ p, x, z, y: 0, heading, width: 6 });
      x += Math.sin(heading) * 2; z += Math.cos(heading) * 2;
    }
    const course = { length: run.finish, circuit: false, poses };
    const lay = (landmarks: readonly PeriodLandmark[]) => createPeriodCityLayout(course, { ...scene, landmarks, groundHeightAt: () => 0, real: true }).lots;
    const moved = scene.landmarks.filter(l => l.laidOutAt !== undefined), before = scene.landmarks.filter(l => !l.replaces).map(({ laidOutAt, ...l }) => ({ ...l, p: laidOutAt ?? l.p }));
    assert.deepEqual(moved.map(l => l.kind).sort(), ['marine-tower', 'new-grand']);
    const from = Math.min(...moved.map(l => l.p - l.length)) - 40, to = scene.landmarks.find(l => l.kind === 'doll-museum')!.p + 60;
    const elsewhere = (lots: readonly PeriodLot[]) => lots.filter(l => l.side > 0 || l.p < from || l.p > to).map(l => `${l.id} ${l.width} ${l.typology}`);
    assert.deepEqual(elsewhere(lay(scene.landmarks)), elsewhere(lay(before)));
    const grounds = moved.map(l => landmarkFootprint(course, l));
    for (const { id, footprint: f } of lay(scene.landmarks)) assert.ok(!grounds.some(g => inside(g, f.x, f.z)), `${id} stands on a hotel or the tower`);
  }
});
