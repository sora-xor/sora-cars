import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { publishedStreetBundle } from './helpers/published-street';
import { periodStreetTrack } from '../src/game/street/period-road';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { hairpinCorrection, streetLens } from '../src/game/three/real/chase';
import { BEACON_STRIDE } from '../src/game/three/period-city/far-lights';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { streetGardens } from '../src/game/three/period-city/gardens';
import { BELL, DAIBUTSU_BEND, KASUGA_GATE, NANENDO, TOWER_VIEW, naraOpening } from '../src/game/three/period-city/nara-sites';
import { createPeriodCityLayout, periodCityRouteFrame, poseAt, type PeriodOpenRun } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { SIGN_REGIONS } from '../src/game/three/period-city/signs';
import { streetScene } from '../src/game/three/period-city/street-scenes';

const id = 'nara-1986', track = periodStreetTrack(publishedStreetBundle(id).track);
const course = {
  circuit: false, length: track.lengthMm / 1000,
  poses: track.samples.map(s => ({ p: s.progressMm! / 1000, x: -s.eastMm! / 1000, z: s.northMm! / 1000,
    y: s.elevationMm! / 1000, heading: -s.headingMicroturn! * Math.PI * 2 / 1e6, width: s.halfWidthMm! / 1000 })),
};
const open: PeriodOpenRun[] = [
  { district: 'temple', side: 1, start: 1048, end: 1708 },
  { district: 'park', side: -1, start: 1448, end: 2240 },
  { district: 'pond', side: -1, start: 2240, end: 2788 },
];

function city(summer: boolean, real: boolean) {
  const scene = streetScene(id, summer, real)!;
  return createPeriodCityLayout({ ...course, storySummer: summer }, { real, open, districtAt: () => 'forest',
    groundHeightAt: () => null, localsAt: () => ({ kind: 'deer', density: .15 }),
    landmarks: scene.landmarks, street: scene.street, crossings: scene.crossings });
}
const autumn = city(false, true), summer = city(true, true), classic = city(false, false);

test('the Nara chase stays inside the kerb around both tight pond turns', () => {
  // Use the swept path of the eye. At the tightest part of the turn the
  // car is still in its lane while an uncorrected camera crosses the rail.
  for (const distance of [streetLens(0, 0, 0, 0, id).distance, streetLens(1, 0, 0, 0, id).distance + .6, 11.7]) {
    let outside = false;
    for (let p = 2240; p < 2460; p += .25) {
      const car = poseAt(course, p), behind = poseAt(course, p - distance);
      const x = car.x + 1.86 * Math.cos(car.heading) - distance * Math.sin(car.heading);
      const z = car.z - 1.86 * Math.sin(car.heading) - distance * Math.cos(car.heading);
      const nx = Math.cos(behind.heading), nz = -Math.sin(behind.heading);
      const offset = (x - behind.x) * nx + (z - behind.z) * nz;
      if (offset > behind.width) outside = true;
      assert.ok(Math.abs(offset + hairpinCorrection(offset, behind.width)) < behind.width - .6);
    }
    assert.ok(outside);
  }
});

function build(from: number, to: number, layout = autumn, mode: Picture = 'real') {
  const previous = getPicture(), b = new CityMeshBuilder(0, 0);
  try {
    setPicture(mode);
    b.signs = SIGN_REGIONS.nara;
    buildOpenGround(b, layout, from, to);
    const meshes = b.finish();
    const counts = new Map<string, number>(), lamps: string[] = [];
    for (const [key, mesh] of meshes) {
      const pos = mesh.getAttribute('position');
      assert.ok(pos.array.every(Number.isFinite));
      counts.set(key, pos.count);
      if (key === 'lamp') for (let i = 0; i < pos.count; i++)
        lamps.push([pos.getX(i), pos.getY(i), pos.getZ(i)].join('/'));
      if (mode === 'real' && to <= course.length) for (let i = 0; i < pos.count; i++) {
        const margin = 1.1;
        assert.ok(roadPlantingClear(course, pos.getX(i), pos.getZ(i), margin),
          key + ' reaches the road at ' + from + ' near ' + pos.getX(i) + ', ' + pos.getZ(i));
      }
      mesh.dispose();
    }
    // Landmarks are emitted ahead of park details within each chunk.
    for (let i = 0; i < b.beacons.length; i += BEACON_STRIDE)
      lamps.push(b.beacons.slice(i, i + BEACON_STRIDE).join('/'));
    return { counts, lamps: lamps.sort(), beacons: b.beacons.length / BEACON_STRIDE, flora: b.flora };
  } finally { setPicture(previous); }
}

test('the Nara courts stay clear of the asphalt and stream exactly once across cell boundaries', () => {
  for (const [start, seam, end] of [[1048, 1120, 1200], [1360, 1440, 1520], [1520, 1600, 1680], [2320, 2400, 2480]]) {
    const all = build(start, end), left = build(start, seam), right = build(seam, end);
    assert.ok(all.beacons > 8);
    assert.deepEqual(all.lamps, [...left.lamps, ...right.lamps].sort());
    for (const [key, count] of all.counts)
      assert.equal(count, (left.counts.get(key) ?? 0) + (right.counts.get(key) ?? 0), key);
    for (let i = 0; i < all.flora.length; i += FLORA_STRIDE) {
      assert.ok(roadPlantingClear(course, all.flora[i + 1]!, all.flora[i + 3]!, 1));
    }
  }
  assert.ok(naraOpening(NANENDO - 44, 1));
  for (const site of [KASUGA_GATE, DAIBUTSU_BEND]) assert.ok(naraOpening(site, -1, true));
});

test('the bell is already visible over the garden as the car reaches the end of the plaster wall', () => {
  const before = getPicture(), material = new MeshBasicMaterial();
  try {
    setPicture('real');
    const b = new CityMeshBuilder(0, 0);
    buildOpenGround(b, autumn, 1520, 1680);
    const geometry = b.finish();
    const court = [...geometry.values()].map(g => new Mesh(g, material));
    // Fixed world target at the centre of the bronze casting. Include
    // the preceding chunk so the wall and its tiled coping can occlude it.
    const bell = new Vector3(-1428, 101, 179.7);
    for (const p of [1560, 1564, 1571]) {
      const car = poseAt(course, p);
      const eye = new Vector3(car.x, car.y + 2.7, car.z);
      const hit = new Raycaster(eye, bell.clone().sub(eye).normalize()).intersectObjects<Mesh>(court)[0]!;
      assert.ok(hit.object.geometry === geometry.get('metal'), 'bell hidden at ' + p);
      assert.ok(hit.point.distanceTo(bell) < 1.63);
    }
    for (const g of geometry.values()) g.dispose();
  } finally {
    material.dispose();
    setPicture(before);
  }
});

test('the Prefectural Office tower shows over the bell court from the right-hand lane', () => {
  // The middle of the tower near its top, in the lot's own frame: x runs back along the road, z into the lot.
  const site = streetScene(id, false, true)!.landmarks.find(l => l.kind === 'nara-prefecture')!;
  const lot = poseAt(course, site.p), back = 27, inward = lot.width + site.clearance + 159;
  const tower = new Vector3(lot.x + Math.cos(lot.heading) * inward + Math.sin(lot.heading) * back, lot.y + 36,
    lot.z - Math.sin(lot.heading) * inward + Math.cos(lot.heading) * back);
  const before = getPicture(), material = new MeshBasicMaterial();
  try {
    setPicture('real');
    const b = new CityMeshBuilder(0, 0);
    buildOpenGround(b, autumn, 1520, 1680);
    const geometry = [...b.finish().values()], built = geometry.map(g => new Mesh(g, material));
    // The chase camera as drawn: 2.1 m over the road, 9 m behind the car. In the left lane the wall's roof hides the tower.
    for (let lane = -.6, p = 1522; p <= 1554; p += 4) {
      const car = poseAt(course, p);
      const eye = new Vector3(car.x + Math.cos(car.heading) * lane, car.y + 2.1, car.z - Math.sin(car.heading) * lane);
      const line = tower.clone().sub(eye), far = line.length(), level = Math.hypot(line.x, line.z);
      assert.equal(new Raycaster(eye, line.clone().normalize(), 0, far).intersectObjects(built).length, 0, 'tower walled off at ' + p);
      for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
        const [kind, x, , z, , scale] = b.flora.slice(i, i + 6) as [number, number, number, number, number, number];
        if ((kind !== FLORA_KIND.maple && kind !== FLORA_KIND.cedar) || scale < .7) continue;
        const dx = x - eye.x, dz = z - eye.z, along = (dx * line.x + dz * line.z) / level;
        if (along > 0 && along < level) assert.ok(Math.abs(dx * line.z - dz * line.x) / level > 3.5 * scale, 'tower behind a tree at ' + p);
      }
    }
    for (const g of geometry) g.dispose();
  } finally {
    material.dispose();
    setPicture(before);
  }
  // Only this gap is thinned: the wood stands again on both sides of it.
  const { near, far } = TOWER_VIEW;
  for (const [{ from, to }, deep] of [[near, false], [far, true]] as const) {
    assert.ok(naraOpening(from + 1, 1, deep) && naraOpening(to - 1, 1, deep));
    assert.ok(!naraOpening(from - 1, 1, deep) && !naraOpening(to + 1, 1, deep));
    assert.ok(!naraOpening((from + to) / 2, -1, deep));
  }
});

test('warm autumn foliage turns green in summer while the lanterns and old picture modes stay consistent', () => {
  const reds = (values: number[]) => values.some((v, i) =>
    i % FLORA_STRIDE === 0 && v === FLORA_KIND.maple && values[i + 6]! > .8);
  for (const p of [NANENDO, KASUGA_GATE, BELL, DAIBUTSU_BEND, course.length]) {
    const warm = build(p, p + 1), green = build(p, p + 1, summer);
    assert.ok(reds(warm.flora));
    assert.ok(!reds(green.flora));
    assert.deepEqual(warm.lamps, green.lamps);
    assert.ok(warm.beacons > 0);
    const old = build(p, p + 1, classic, 'pixel');
    assert.deepEqual(old, build(p, p + 1, classic, 'clean'));
    assert.ok(warm.beacons > old.beacons);
  }
});

test('both inn gates illuminate their own walks without projecting over the road', () => {
  for (const [p, lanterns] of [[4135, 16], [4220, 12]]) {
    const lights = build(p, p + 1), old = build(p, p + 1, classic, 'pixel');
    assert.equal(lights.beacons - old.beacons, lanterns);
    assert.deepEqual(lights.lamps, build(p, p + 1, summer).lamps);
  }
});

test('the kerb planters along both narrow town stretches keep low centres', () => {
  const previous = getPicture();
  try {
    setPicture('real');
    const frame = periodCityRouteFrame(course, 10);
    for (const [from, to] of [[2300, 2400], [3000, 3040]]) {
      const b = new CityMeshBuilder(0, 0);
      b.signs = SIGN_REGIONS.nara;
      streetGardens(b, { ...autumn, districtAt: (_, side) => side === 1 ? 'town' : 'forest',
        groundHeightAt: (x, z) => poseAt(course, frame(x, z)!.p).y }, from, to);
      assert.ok(b.flora.length >= FLORA_STRIDE * 3);
      for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) assert.equal(b.flora[i], FLORA_KIND.bush);
    }
  } finally { setPicture(previous); }
});

test('the Wakakusa lookout meets the final road sample on both edges and lies beyond the finish', () => {
  const end = course.poses.at(-1)!, b = new CityMeshBuilder(end.x, end.z);
  const before = getPicture();
  try {
    setPicture('real');
    buildOpenGround(b, autumn, end.p, end.p + 1);
    const mesh = b.finish(), c = Math.cos(end.heading), s = Math.sin(end.heading);
    const corners = new Set<number>();
    for (const [key, geometry] of mesh) {
      const pos = geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), z = pos.getZ(i), ahead = x * s + z * c;
        if (ahead < -.001) {
          assert.ok(key === 'ground' || key === 'granite');
          assert.ok(roadPlantingClear(course, end.x + x, end.z + z, 1));
        }
        if (key === 'ground' && Math.abs(ahead) < .001) {
          assert.ok(pos.getY(i) < end.y + .001, 'the lawn cannot form a step above the road');
          if (pos.getY(i) < end.y - .001) continue;
          const across = x * c - z * s;
          if (Math.abs(Math.abs(across) - end.width) < .001) corners.add(Math.sign(across));
        }
      }
      geometry.dispose();
    }
    assert.deepEqual(corners, new Set([-1, 1]));
    assert.ok(mesh.has('painted') && mesh.has('sign') && mesh.has('lamp'));
  } finally { setPicture(before); }
});
