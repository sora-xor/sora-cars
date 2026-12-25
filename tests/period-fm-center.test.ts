import assert from 'node:assert/strict';
import test from 'node:test';
import { periodStreetTrack } from '../src/game/street/period-road';
import { streetSampleIndexAtPosition } from '../src/game/street/track';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { createPeriodCityLayout, landmarkFootprint, periodCityPlantingClear, seeded, tokyoDistrictAt, type PeriodFootprint }
  from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

const tokyo = streetScene('tokyo-1986')!;
const site = tokyo.landmarks.find(l => l.kind === 'fm-center')!;

test('FM Center has ten glazed levels above its entrance, an angled corner and an unlettered roof below the mast', () => {
  const builder = new CityMeshBuilder(0, 0);
  assert.equal(site.kind, 'fm-center');
  buildLandmark(builder, site.kind, seeded(1986));
  const meshes = builder.finish(), glass = meshes.get('glass')!;
  const normals = glass.getAttribute('normal'), positions = glass.getAttribute('position');
  const upper = new Set<number>();
  for (let i = 0; i < normals.count; i++) {
    if (normals.getX(i) < -.6 && normals.getZ(i) < -.6) upper.add(positions.getY(i));
  }
  assert.equal(upper.size, 20); // top and bottom of each row
  assert.equal(meshes.has('sign'), false);
  for (const [key, geometry] of meshes) {
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    assert.ok(min.x >= -site.length / 2 && max.x <= site.length / 2 && min.z >= 0 && max.z <= site.depth);
    if (key === 'wall') assert.ok(max.y > 39 && max.y < 51);
    if (key === 'metal') assert.ok(max.y > 60 && max.y < 75);
    geometry.dispose();
  }
});

function separated(a: PeriodFootprint, b: PeriodFootprint) {
  const reach = (f: PeriodFootprint, yaw: number) =>
    f.halfX * Math.abs(Math.cos(f.yaw - yaw)) + f.halfZ * Math.abs(Math.sin(f.yaw - yaw));
  return [a.yaw, b.yaw, a.yaw + Math.PI / 2, b.yaw + Math.PI / 2].some(yaw =>
    Math.abs((a.x - b.x) * Math.cos(yaw) - (a.z - b.z) * Math.sin(yaw)) > reach(a, yaw) + reach(b, yaw));
}

test('FM Center sits just beyond Hanzōmon on the outer side, clear of all streets, buildings and trees', () => {
  const gate = tokyo.landmarks.find(l => l.kind === 'hanzo-gate')!;
  assert.ok(site.side === -1 && site.p > gate.p && site.p - gate.p < 50);
  assert.deepEqual(streetScene('tokyo-1986', true, true)!.landmarks.find(l => l.kind === site.kind), site);
  const track = publishedStreetBundle('tokyo-1986').track;
  for (const road of [track, periodStreetTrack(track)]) {
    const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, y: s.elevationMm / 1000,
      z: s.northMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
    const course = { poses, length: road.lengthMm / 1000, circuit: true };
    const layout = createPeriodCityLayout(course, { ...tokyo, real: true, groundHeightAt: () => 0,
      districtAt: (p, side) => tokyoDistrictAt(road.samples[streetSampleIndexAtPosition(road, p * 1000)]!.sector, p, side) });
    const f = landmarkFootprint(course, site);
    assert.ok(tokyo.landmarks.every(l => l === site || separated(landmarkFootprint(course, l), f)));
    assert.ok(layout.lots.every(l => separated(l.footprint, f)));
    assert.ok(!periodCityPlantingClear(layout, f.x, f.z, 1));
    for (let x = -f.halfX; x <= f.halfX; x++) for (let z = -f.halfZ; z <= f.halfZ; z++) {
      assert.ok(roadPlantingClear(course, f.x + x * Math.cos(f.yaw) + z * Math.sin(f.yaw),
        f.z + z * Math.cos(f.yaw) - x * Math.sin(f.yaw), 2.5));
    }
  }
});
