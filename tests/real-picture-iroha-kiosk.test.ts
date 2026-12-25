import assert from 'node:assert/strict';
import test from 'node:test';
import { periodStreetTrack } from '../src/game/street/period-road';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { irohaKiosk, TEA_STOP } from '../src/game/three/period-city/iroha-kiosk';
import { createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

test('Akechidaira tea counter clears both road widths and leaves the adjoining woodland intact', () => {
  const track = publishedStreetBundle('irohazaka-1986').track;
  const street = streetScene(track.id, false, true)!.street!;
  for (const road of [track, periodStreetTrack(track)]) {
    const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
      y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
    const course = { poses, circuit: false, length: poses.at(-1)!.p };
    const at = poseAt(course, TEA_STOP), d = at.width + 5.2;
    const x = at.x - Math.cos(at.heading) * d, z = at.z + Math.sin(at.heading) * d;
    const layout = createPeriodCityLayout(course, {
      street, groundHeightAt: () => at.y - .6, districtAt: () => 'forest',
    });
    const owner = Math.floor(TEA_STOP / layout.chunkLength);
    for (const key of [owner - 1, owner, owner + 1]) {
      const origin = poseAt(course, key * layout.chunkLength);
      const b = new CityMeshBuilder(origin.x, origin.z);
      b.frame(x, at.y, z, 0);
      for (const u of [0, 9]) b.plant(1, u, 0, 0, 0, 1, 1, 1, 1, 42);
      irohaKiosk(b, layout, key);
      assert.equal(b.flora.length, FLORA_STRIDE);
      assert.ok(Math.abs(b.flora[1]! + origin.x - (x + 9)) < .01);
      const parts = b.finish();
      if (key !== owner) { assert.equal(parts.size, 0); continue; }
      for (const material of ['stone', 'wall', 'roof', 'painted', 'lamp', 'sign'] as const) {
        const pos = parts.get(material)!.getAttribute('position');
        assert.ok(pos.count > 0);
        for (let i = 0; i < pos.count; i++) {
          assert.ok(roadPlantingClear(course, origin.x + pos.getX(i), origin.z + pos.getZ(i), 2), material);
          assert.ok(Math.abs(pos.getY(i) - at.y) < 5);
        }
      }
    }
    const elsewhere = new CityMeshBuilder(x, z);
    irohaKiosk(elsewhere, { ...layout, street: { footbridges: [], guides: [] } }, owner);
    assert.equal(elsewhere.finish().size, 0);
  }
});
