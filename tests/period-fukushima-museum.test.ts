import assert from 'node:assert/strict';
import test from 'node:test';
import { periodStreetTrack } from '../src/game/street/period-road';
import { streetSampleIndexAtPosition } from '../src/game/street/track';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { createPeriodCityLayout, landmarkFootprint, periodCityPlantingClear, seeded } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { realBearing, streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

const scene = streetScene('aizu-wakamatsu-1986')!;
const site = scene.landmarks.find(l => l.kind === 'fukushima-museum')!;

test('Fukushima Museum has low eaves and two unequal wings around a south-facing garden', () => {
  const b = new CityMeshBuilder(0, 0);
  buildLandmark(b, 'fukushima-museum', seeded(1986));
  const meshes = b.finish(), roof = meshes.get('roof')!.getAttribute('position');
  let east = 0, west = 0, eaves = Infinity;
  for (let i = 0; i < roof.count; i++) {
    const x = roof.getX(i), z = roof.getZ(i);
    if (x > 0) east = Math.max(east, z);
    else west = Math.max(west, z);
    if (z < 7) eaves = Math.min(eaves, roof.getY(i));
    if (z > 70) assert.ok(Math.abs(x) > 18);
  }
  assert.ok(east > 120 && west > 95 && west < 105 && eaves < 7);
  for (const mesh of meshes.values()) {
    mesh.computeBoundingBox();
    const { min, max } = mesh.boundingBox!;
    assert.ok(min.x >= -site.length / 2 && max.x <= site.length / 2 && min.z >= 0 && max.z <= site.depth);
    mesh.dispose();
  }
});

test('The Sannomaru approach clears the moat, both road widths and planting, with standards in autumn alone', () => {
  const track = publishedStreetBundle('aizu-wakamatsu-1986').track;
  for (const road of [track, periodStreetTrack(track)]) {
    const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, y: s.elevationMm / 1000,
      z: s.northMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
    const course = { poses, length: road.lengthMm / 1000, circuit: false };
    const layout = createPeriodCityLayout(course, { ...scene, real: true, groundHeightAt: () => 0,
      districtAt: (p, side) => {
        const district = scene.districts[road.samples[streetSampleIndexAtPosition(road, p * 1000)]!.sector]!;
        return scene.overrides?.find(o => o.side === side && p >= o.from && p < o.to)?.district ??
          (side === 1 ? district.left : district.right);
      } });
    const f = landmarkFootprint(course, site), c = Math.cos(f.yaw), s = Math.sin(f.yaw);
    // Compare the front eaves to the north frontage, not to the museum's map label.
    const pin = realBearing({ lon: road.originE7[0] / 1e7, lat: road.originE7[1] / 1e7 }, 37.48919, 139.93475);
    assert.ok(Math.hypot(f.x - s * (f.halfZ - 5.5) - pin.x, f.z - c * (f.halfZ - 5.5) - pin.z) < 7);
    for (let x = -f.halfX; x <= f.halfX; x += 2) {
      assert.equal(layout.districtAt(site.p + x, site.side), 'park');
      for (let z = -f.halfZ - site.clearance + 5; z <= f.halfZ; z += 2) {
        const wx = f.x + x * c + z * s, wz = f.z + z * c - x * s;
        assert.ok(roadPlantingClear(course, wx, wz, 2));
        assert.ok(!periodCityPlantingClear(layout, wx, wz, .5));
      }
    }
    for (const storySummer of [true, false]) {
      const b = new CityMeshBuilder(0, 0);
      buildOpenGround(b, { ...layout, course: { ...course, storySummer } }, site.p, site.p + 1);
      const meshes = b.finish(), walls = meshes.get('wall')!.getAttribute('position');
      const flags = new Set<string>();
      for (let i = 0; i < walls.count; i++) {
        const x = walls.getX(i) - f.x, z = walls.getZ(i) - f.z;
        const depth = x * s + z * c + f.halfZ + site.clearance;
        if (depth <= 0 || depth > site.clearance) continue;
        assert.ok(depth > 4 && Math.abs(x * c - z * s) < site.approach! / 2);
        flags.add([Math.sign(x * c - z * s), Math.floor(depth / 10)].join('/'));
      }
      assert.equal(flags.size, storySummer ? 0 : 8);
      for (const mesh of meshes.values()) mesh.dispose();
    }
  }
});
