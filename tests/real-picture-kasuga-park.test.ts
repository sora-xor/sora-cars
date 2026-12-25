import assert from 'node:assert/strict';
import test from 'node:test';
import { publishedStreetBundle } from './helpers/published-street';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout, periodCityPlantingClear, periodCityRouteFrame } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';

const { track } = publishedStreetBundle('nara-1986');
const course = {
  circuit: false, length: track.lengthMm / 1000,
  poses: track.samples.map(s => ({ p: s.progressMm! / 1000, x: -s.eastMm! / 1000, z: s.northMm! / 1000,
    y: s.elevationMm! / 1000, heading: -s.headingMicroturn! * Math.PI * 2 / 1e6, width: s.halfWidthMm! / 1000 })),
};
const run = { district: 'park', side: -1, start: 1448, end: 2240 } as const;
const layout = createPeriodCityLayout(course, {
  real: true, groundHeightAt: () => null, districtAt: () => 'forest', open: [run],
  landmarks: [{ kind: 'kasuga-torii', side: -1, p: 1448, clearance: 11, length: 11, depth: 3 }],
});
const frame = periodCityRouteFrame(course, 68);

function build(picture: Picture, from = 1760, to = 2020, kasuga = true) {
  const old = getPicture(), b = new CityMeshBuilder(0, 0);
  try {
    setPicture(picture);
    buildOpenGround(b, kasuga ? layout : { ...layout, landmarks: [] }, from, to);
    const meshes = b.finish();
    for (const [key, mesh] of meshes) {
      if (key !== 'ground') {
        const p = mesh.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          const here = frame(p.getX(i), p.getZ(i))!;
          assert.ok(here.side === -1 && here.beyond > 3.45, 'keep the grazing strip clear');
          if (key === 'roof') assert.ok(!periodCityPlantingClear(layout, p.getX(i), p.getZ(i), .2));
        }
      }
      mesh.dispose();
    }
    for (let i = 0; i < b.flora.length; i += 10) {
      const here = frame(b.flora[i + 1]!, b.flora[i + 3]!)!;
      assert.ok(here.side === -1 && here.beyond > 4 && here.beyond < 48, 'plants stay inside the lawn');
    }
    return { roof: Array.from(meshes.get('roof')?.getAttribute('position').array ?? []),
      lamps: Array.from(meshes.get('lamp')?.getAttribute('position').array ?? []),
      ground: Array.from(meshes.get('ground')!.getAttribute('position').array), flora: b.flora, triangles: b.triangles };
  } finally { setPicture(old); }
}

test('Kasuga footpaths, plantings, lanterns and resting shelters keep clear of the deer and survive chunk splits', () => {
  const park = build('real'), start = build('real', 1760, 1913), end = build('real', 1913, 2020);
  assert.ok(park.triangles < 8000);
  for (const key of ['lamps', 'roof', 'flora'] as const) {
    assert.ok(park[key].length > 0);
    assert.deepEqual(park[key], [...start[key], ...end[key]]);
  }
  assert.deepEqual(park.ground, [...build('real', 1760, 1840).ground, ...build('real', 1840, 2020).ground]);
});

test('parks outside Kasuga keep their hedge, as do Clean and Pixel', () => {
  const original = build('pixel');
  assert.deepEqual(build('clean'), original);
  assert.deepEqual(build('real', 1760, 2020, false), original);
  assert.equal(original.roof.length, 0);
  assert.ok(build('real').ground.length > original.ground.length);
});
