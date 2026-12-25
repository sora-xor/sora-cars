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

const scene = streetScene('tokyo-1986')!;
const kind = 'otemachi-weather';
const site = scene.landmarks.find(l => l.kind === kind)!;

test('Ōtemachi retains the 1982 eight-storey east wing and the rooftop observation towers', () => {
  const b = new CityMeshBuilder(0, 0);
  buildLandmark(b, kind, seeded(1986));
  const meshes = b.finish();
  const windows = meshes.get('glass')!.getAttribute('position'), east = new Set<number>();
  for (let i = 0; i < windows.count; i++) if (windows.getZ(i) > 40) east.add(windows.getY(i));
  assert.equal(east.size, 16); // sill and head at each floor
  for (const [key, mesh] of meshes) {
    mesh.computeBoundingBox();
    const { min, max } = mesh.boundingBox!;
    assert.ok(min.x >= -site.length / 2 && max.x <= site.length / 2 && min.z >= 0 && max.z <= site.depth);
    if (key === 'wall') assert.ok(max.y > 40 && max.y < 42);
    if (key === 'metal') assert.ok(max.y > 50 && max.y < 54);
    mesh.dispose();
  }
});

function apart(a: PeriodFootprint, b: PeriodFootprint) {
  const extent = (f: PeriodFootprint, yaw: number) =>
    f.halfX * Math.abs(Math.cos(f.yaw - yaw)) + f.halfZ * Math.abs(Math.sin(f.yaw - yaw));
  return [a.yaw, b.yaw, a.yaw + Math.PI / 2, b.yaw + Math.PI / 2].some(yaw =>
    Math.abs((a.x - b.x) * Math.cos(yaw) - (a.z - b.z) * Math.sin(yaw)) > extent(a, yaw) + extent(b, yaw));
}

test('The meteorological headquarters faces the moat before Takebashi and clears neighbouring lots and both roads', () => {
  assert.ok(site.side === -1 && site.p > scene.landmarks.find(l => l.kind === 'mitsui-bussan')!.p &&
    site.p < scene.landmarks.find(l => l.kind === 'palace-side')!.p);
  assert.deepEqual(streetScene('tokyo-1986', true, true)!.landmarks.find(l => l.kind === site.kind), site);
  const track = publishedStreetBundle('tokyo-1986').track;
  for (const road of [track, periodStreetTrack(track)]) {
    const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, y: s.elevationMm / 1000,
      z: s.northMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
    const course = { poses, length: road.lengthMm / 1000, circuit: true };
    const layout = createPeriodCityLayout(course, { ...scene, real: true, groundHeightAt: () => 0,
      districtAt: (p, side) => tokyoDistrictAt(road.samples[streetSampleIndexAtPosition(road, p * 1000)]!.sector, p, side) });
    const f = landmarkFootprint(course, site);
    assert.equal(layout.districtAt(site.p, 1), 'moat');
    assert.ok(scene.landmarks.every(l => l === site || apart(landmarkFootprint(course, l), f)));
    assert.ok(layout.lots.every(l => apart(l.footprint, f)));
    assert.ok(!periodCityPlantingClear(layout, f.x, f.z, 1));
    for (let x = -f.halfX; x <= f.halfX; x++) for (let z = -f.halfZ; z <= f.halfZ; z++) {
      assert.ok(roadPlantingClear(course, f.x + x * Math.cos(f.yaw) + z * Math.sin(f.yaw),
        f.z + z * Math.cos(f.yaw) - x * Math.sin(f.yaw), 2.5));
    }
  }
});
