import assert from 'node:assert/strict';
import test from 'node:test';
import { periodStreetTrack } from '../src/game/street/period-road';
import { streetSampleIndexAtPosition } from '../src/game/street/track';
import { FAR_LAND_METRES_PER_DEGREE } from '../src/game/three/period-city/far-land';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { createPeriodCityLayout, crossingFootprint, landmarkFootprint, seeded, type PeriodFootprint }
  from '../src/game/three/period-city/layout';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

const route = 'kyoto-1986';
const site = streetScene(route)!.landmarks.find(l => l.kind === 'toka-saikan')!;

function separated(a: PeriodFootprint, b: PeriodFootprint) {
  const extent = (f: PeriodFootprint, angle: number) =>
    Math.abs(Math.cos(f.yaw - angle)) * f.halfX + Math.abs(Math.sin(f.yaw - angle)) * f.halfZ;
  return [a.yaw, b.yaw, a.yaw + Math.PI / 2, b.yaw + Math.PI / 2].some(angle =>
    Math.abs((a.x - b.x) * Math.cos(angle) - (a.z - b.z) * Math.sin(angle)) > extent(a, angle) + extent(b, angle));
}

test('Tōka Saikan stands on the southwest bridgehead, off the river and Shijō in both layouts', () => {
  const source = publishedStreetBundle(route).track;
  assert.equal(site.side, -1);
  for (const summer of [false, true]) for (const real of [false, true]) {
    assert.deepEqual(streetScene(route, summer, real)!.landmarks.filter(l => l.kind === 'toka-saikan'), [site]);
  }
  for (const road of [source, periodStreetTrack(source)]) {
    const scene = streetScene(route, false, true)!;
    const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
      y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
    const course = { length: road.lengthMm / 1000, circuit: true, poses };
    const layout = createPeriodCityLayout(course, { ...scene, real: true, groundHeightAt: () => 0, districtAt: (p, side) => {
      const s = road.samples[streetSampleIndexAtPosition(road, p * 1000)]!;
      return side < 0 ? scene.districts[s.sector]!.right : scene.districts[s.sector]!.left;
    } });
    const f = landmarkFootprint(course, site);
    const lat = road.originE7[1] / 1e7, lon = road.originE7[0] / 1e7;
    const x = (lon - 135.77099) * FAR_LAND_METRES_PER_DEGREE * Math.cos(lat * Math.PI / 180);
    const z = (35.00358 - lat) * FAR_LAND_METRES_PER_DEGREE;
    assert.ok(Math.hypot(f.x - x, f.z - z) < 5);
    assert.ok(scene.crossings.every(c => separated(f, crossingFootprint(course, c))));
    assert.ok(layout.lots.every(l => separated(f, l.footprint)));
    for (const a of poses) {
      const dx = a.x - f.x, dz = a.z - f.z;
      const u = dx * Math.cos(f.yaw) - dz * Math.sin(f.yaw), v = dz * Math.cos(f.yaw) + dx * Math.sin(f.yaw);
      assert.ok(Math.abs(u) > f.halfX + a.width || Math.abs(v) > f.halfZ + a.width, 'road at ' + a.p);
    }
  }
});

test('the restaurant keeps its angled river wall, arched portal, open terrace and rooftop tower inside the plot', () => {
  const b = new CityMeshBuilder(0, 0);
  buildLandmark(b, 'toka-saikan', seeded(1926));
  const meshes = b.finish();
  const glass = meshes.get('glass')!.getAttribute('position');
  let near = -Infinity, far = -Infinity;
  for (let i = 0; i < glass.count; i++) {
    if (glass.getZ(i) < 6) near = Math.max(near, glass.getX(i));
    if (glass.getZ(i) > 24) far = Math.max(far, glass.getX(i));
  }
  assert.ok(near - far > 4 && near - far < 6);
  assert.ok(meshes.has('lamp'));
  for (const [key, g] of meshes) {
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    assert.ok(min.x >= -site.length / 2 && max.x <= site.length / 2 && min.z >= 0 && max.z <= site.depth, key);
    if (key === 'roof') assert.ok(min.y > 15 && max.y > 26 && max.y < 28);
    if (key === 'stone') assert.ok(min.z < 1 && max.y > 24);
    g.dispose();
  }
});
