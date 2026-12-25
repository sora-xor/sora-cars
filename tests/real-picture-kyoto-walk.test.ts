import assert from 'node:assert/strict';
import test from 'node:test';
import { publishedStreetBundle } from './helpers/published-street';
import { periodStreetTrack } from '../src/game/street/period-road';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { hairpinCorrection, streetLens } from '../src/game/three/real/chase';
import { BEACON_STRIDE } from '../src/game/three/period-city/far-lights';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CHION, NIJO, NISHI, kyotoOpening } from '../src/game/three/period-city/kyoto-sites';
import { createPeriodCityLayout, poseAt, type PeriodOpenRun } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { SIGN_REGIONS } from '../src/game/three/period-city/signs';
import { streetScene } from '../src/game/three/period-city/street-scenes';

const id = 'kyoto-1986', track = periodStreetTrack(publishedStreetBundle(id).track);
const course = {
  circuit: true, length: track.lengthMm / 1000,
  poses: track.samples.map(s => ({ p: s.progressMm! / 1000, x: -s.eastMm! / 1000, z: s.northMm! / 1000,
    y: s.elevationMm! / 1000, heading: -s.headingMicroturn! * Math.PI * 2 / 1e6, width: s.halfWidthMm! / 1000 })),
};
const open: PeriodOpenRun[] = [
  { district: 'park', side: -1, start: 3536, end: 3760 },
  { district: 'moat', side: -1, start: 9344, end: 10060 },
  { district: 'temple', side: -1, start: 11936, end: 12516 },
];

function city(summer: boolean, real: boolean) {
  const scene = streetScene(id, summer, real)!;
  return createPeriodCityLayout({ ...course, storySummer: summer }, { real, open, districtAt: () => 'forest',
    groundHeightAt: () => null, landmarks: scene.landmarks, street: scene.street, crossings: scene.crossings });
}
const autumn = city(false, true), summer = city(true, true), classic = city(false, false);

test('the outside chase clears the banner and maple on the turn into the Heian approach', () => {
  // Use the swept path of the eye. At the tightest part of the turn the
  // car is still in its lane while an uncorrected camera crosses the rail.
  for (const distance of [streetLens(0, 0, 0, 0, id).distance, streetLens(1, 0, 0, 0, id).distance + .6, 11.7]) {
    let outside = false;
    for (let p = 5940; p < 5990; p += .25) {
      const car = poseAt(course, p), behind = poseAt(course, p - distance);
      const x = car.x + 3.45 * Math.cos(car.heading) - distance * Math.sin(car.heading);
      const z = car.z - 3.45 * Math.sin(car.heading) - distance * Math.cos(car.heading);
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
    b.signs = SIGN_REGIONS.kyoto;
    buildOpenGround(b, layout, from, to);
    const meshes = b.finish();
    const counts = new Map<string, number>(), lamps: string[] = [];
    for (const [key, mesh] of meshes) {
      const pos = mesh.getAttribute('position');
      assert.ok(pos.array.every(Number.isFinite));
      counts.set(key, pos.count);
      if (key === 'lamp') for (let i = 0; i < pos.count; i++)
        lamps.push([pos.getX(i), pos.getY(i), pos.getZ(i)].join('/'));
      if (mode === 'real') for (let i = 0; i < pos.count; i++) {
        const margin = key === 'pool' ? .15 : 1.1;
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

test('Kyoto gates and lanterns keep their positions and clear the street as the road streams', () => {
  for (const [start, seam, end] of [[3600, 3680, 3760], [9760, 9840, 9920], [12160, 12240, 12400]]) {
    const all = build(start, end), left = build(start, seam), right = build(seam, end);
    assert.ok(all.lamps.length > 0);
    assert.deepEqual(all.lamps, [...left.lamps, ...right.lamps].sort());
    for (const [key, count] of all.counts)
      assert.equal(count, (left.counts.get(key) ?? 0) + (right.counts.get(key) ?? 0), key);
  }
  for (const p of [NIJO.gate, NIJO.turret, CHION, NISHI.gate, NISHI.amida])
    assert.ok(kyotoOpening(p - 36, -1) && kyotoOpening(p, -1, true));
});

test('Shijō and Marutamachi have different parapets and keep the river open on both sides', () => {
  const spans = [3012, 7548].map(p => {
    const crossing = build(p, p + 1);
    assert.equal(crossing.counts.get('water'), 8);
    assert.equal(crossing.counts.get('sign'), 16);
    assert.ok(crossing.beacons >= 12);
    assert.ok(crossing.flora.length > 0);
    assert.deepEqual(build(p, p + 1, classic, 'pixel'), build(p, p + 1, classic, 'clean'));
    return crossing.counts.get('metal');
  });
  assert.notEqual(spans[0], spans[1]);
});

test('summer keeps the approaches green and the original temple stays in the classic pictures', () => {
  const reds = (values: number[]) => values.some((v, i) =>
    i % FLORA_STRIDE === 0 && v === FLORA_KIND.maple && values[i + 6]! > .8);
  for (const [start, end] of [[3580, 3760], [9660, 9920], [12032, 12384]]) {
    assert.ok(reds(build(start, end).flora));
    assert.ok(!reds(build(start, end, summer).flora));
  }
  assert.ok(classic.landmarks.some(l => l.kind === 'nandaimon'));
  for (const layout of [autumn, summer]) {
    assert.ok(layout.landmarks.some(l => l.kind === 'nishi-goei-gate' && l.p === NISHI.gate));
    assert.ok(layout.landmarks.some(l => l.kind === 'nishi-amida-gate' && l.p === NISHI.amida));
  }
});

test('the two west-bank buildings face the river and stay back from the footpaths', () => {
  for (const layout of [autumn, summer]) {
    const cafe = layout.landmarks.find(l => l.kind === 'kamo-cafe')!;
    const inn = layout.landmarks.find(l => l.kind === (layout === summer ? 'kamo-inn-summer' : 'kamo-inn'))!;
    assert.equal(cafe.side, 1);
    assert.equal(inn.side, -1);
    const end = 7548 + 30;
    for (const l of [cafe, inn]) {
      assert.ok(l.p - l.length / 2 > end + 2);
      const side = build(l.p, l.p + 1, layout);
      assert.ok(side.counts.has('painted') && side.counts.has('lamp'));
      assert.ok(kyotoOpening(l.p, l.side));
    }
  }
  assert.ok(!classic.landmarks.some(l => l.kind.startsWith('kamo-')));
});
