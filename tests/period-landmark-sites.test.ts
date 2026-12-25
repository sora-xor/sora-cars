import assert from 'node:assert/strict';
import test from 'node:test';
import { periodStreetTrack } from '../src/game/street/period-road';
import { streetSampleIndexAtPosition } from '../src/game/street/track';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { createPeriodCityLayout, landmarkFootprint, periodCityPlantingClear, seeded, type PeriodFootprint }
  from '../src/game/three/period-city/layout';
import { realBearing, streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

const kyoto = [
  { kind: 'daimaru', side: 1, lat: 35.004282, lon: 135.7620201 },
  { kind: 'miyako-hotel', side: -1, lat: 35.0090283, lon: 135.7878348 },
] as const;
const aizu = [
  { kind: 'shirokiya', side: -1, lat: 37.498993, lon: 139.926521 },
  { kind: 'mitsutaya', side: 1, lat: 37.49878, lon: 139.925165 },
] as const;

test('Daimaru and Miyako Hotel retain their footprints through both seasons, including the road-facing details', () => {
  for (const pin of kyoto) {
    const site = streetScene('kyoto-1986')!.landmarks.find(l => l.kind === pin.kind)!;
    assert.equal(site.side, pin.side);
    for (const summer of [true, false]) for (const real of [true, false]) {
      const sites = streetScene('kyoto-1986', summer, real)!.landmarks.filter(l => l.kind === pin.kind);
      assert.deepEqual(sites, [site]);
    }
    const b = new CityMeshBuilder(0, 0);
    buildLandmark(b, pin.kind, seeded(1986));
    const meshes = b.finish();
    assert.ok(meshes.has('lamp') && meshes.has('glass') && meshes.has('metal'));
    let height = 0;
    for (const geometry of meshes.values()) {
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      assert.ok(min.x >= -site.length / 2 && max.x <= site.length / 2 && min.z >= 0 && max.z <= site.depth);
      height = Math.max(height, max.y);
      geometry.dispose();
    }
    // The raised street-side terrace at Keage sits about 8 m above the road.
    const buildingHeight = height - (pin.kind === 'miyako-hotel' ? 8 : 0);
    assert.ok(buildingHeight > 27 && buildingHeight < 33);
  }
});

test('Aizu’s lacquer store and miso shop fit their sites and have their own storeys and name boards', () => {
  const scene = streetScene('aizu-wakamatsu-1986')!;
  for (const pin of aizu) {
    const site = scene.landmarks.find(l => l.kind === pin.kind)!;
    assert.equal(site.side, pin.side);
    const b = new CityMeshBuilder(0, 0);
    buildLandmark(b, pin.kind, seeded(1986));
    const meshes = b.finish();
    assert.ok(meshes.has('sign') && meshes.has('glass') && meshes.has('roof'));
    let height = 0;
    for (const geometry of meshes.values()) {
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      assert.ok(min.x >= -site.length / 2 && max.x <= site.length / 2 && min.z >= 0 && max.z <= site.depth && min.y >= -.3);
      height = Math.max(height, max.y);
      geometry.dispose();
    }
    assert.ok(pin.kind === 'shirokiya' ? height > 11 && height < 13 : height > 7 && height < 9);
  }
});

// Project onto all four axes of a pair of oriented footprints independently of the planner.
function apart(a: PeriodFootprint, b: PeriodFootprint) {
  const extent = (f: PeriodFootprint, yaw: number) =>
    f.halfX * Math.abs(Math.cos(f.yaw - yaw)) + f.halfZ * Math.abs(Math.sin(f.yaw - yaw));
  return [a.yaw, b.yaw, a.yaw + Math.PI / 2, b.yaw + Math.PI / 2].some(yaw =>
    Math.abs((a.x - b.x) * Math.cos(yaw) - (a.z - b.z) * Math.sin(yaw)) > extent(a, yaw) + extent(b, yaw));
}

for (const [route, pins] of [['kyoto-1986', kyoto], ['aizu-wakamatsu-1986', aizu]] as const)
test(`${route} sites align with the mapped blocks and clear all roads and lots at both road widths`, () => {
  const scene = streetScene(route, false, true)!;
  const track = publishedStreetBundle(route).track;
  for (const road of [track, periodStreetTrack(track)]) {
    const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, y: s.elevationMm / 1000,
      z: s.northMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
    const course = { length: road.lengthMm / 1000, circuit: road.topology === 'circuit', poses };
    const layout = createPeriodCityLayout(course, {
      street: scene.street, real: true, groundHeightAt: () => 0, crossings: scene.crossings, landmarks: scene.landmarks,
      districtAt: (p, side) => {
        const sector = road.samples[streetSampleIndexAtPosition(road, p * 1000)]!.sector;
        const district = scene.districts[sector]!;
        return side < 0 ? district.right : district.left;
      },
    });
    for (const pin of pins) {
      const site = scene.landmarks.find(l => l.kind === pin.kind)!;
      const f = landmarkFootprint(course, site);
      const at = realBearing({ lon: road.originE7[0] / 1e7, lat: road.originE7[1] / 1e7 }, pin.lat, pin.lon);
      assert.ok(Math.hypot(f.x - at.x, f.z - at.z) < 8);
      assert.equal(periodCityPlantingClear(layout, f.x, f.z, 1), false);
      assert.ok(layout.lots.every(l => apart(l.footprint, f)));
      assert.ok(scene.landmarks.every(l => l === site || apart(landmarkFootprint(course, l), f)));
      for (let i = 1; i < poses.length; i++) {
        const a = poses[i - 1]!, b = poses[i]!, dx = b.x - a.x, dz = b.z - a.z;
        // A rectangle enclosing both road edges and their join, including a 1 m verge.
        const radius = Math.max(a.width, b.width) + 1;
        assert.ok(apart(f, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, yaw: Math.atan2(-dz, dx),
          halfX: Math.hypot(dx, dz) / 2 + radius, halfZ: radius }), pin.kind + ' at ' + a.p);
      }
    }
    if (route === 'kyoto-1986') {
      const shijo = layout.lots.filter(l => l.character === 'shijo');
      assert.ok(shijo.length > 100 && shijo.every(l => l.storeys <= 8));
    } else {
      const town = layout.lots.filter(l => l.character === 'aizuTown');
      assert.ok(town.length > 100 && town.every(l => l.storeys <= 3));
    }
  }
});
