import assert from 'node:assert/strict';
import test from 'node:test';
import { periodStreetTrack } from '../src/game/street/period-road';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { landmarkFootprint, seeded } from '../src/game/three/period-city/layout';
import { FAR_LAND_METRES_PER_DEGREE } from '../src/game/three/period-city/far-land';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

const id = 'aizu-wakamatsu-1986';
const pins = [
  { kind: 'koriyama-bank', side: 1, lat: 37.498758, lon: 139.927732 },
  { kind: 'takiya-office', side: -1, lat: 37.498987, lon: 139.926813 },
] as const;

test('the two former banks follow Ōmachi and Nanokamachi, clear of both widths through the turn', () => {
  const track = publishedStreetBundle(id).track;
  const origin = { lat: track.originE7[1] / 1e7, lon: track.originE7[0] / 1e7 };
  for (const road of [track, periodStreetTrack(track)]) {
    const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
      y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
    const course = { length: track.lengthMm / 1000, circuit: false, poses };
    for (const pin of pins) {
      const site = streetScene(id)!.landmarks.find(l => l.kind === pin.kind)!;
      assert.equal(site.side, pin.side);
      // Use the compiler’s projection for these door positions, as for the Kyoto canal.
      const f = landmarkFootprint(course, site);
      const x = (origin.lon - pin.lon) * FAR_LAND_METRES_PER_DEGREE * Math.cos(origin.lat * Math.PI / 180);
      const z = (pin.lat - origin.lat) * FAR_LAND_METRES_PER_DEGREE;
      const metres = Math.hypot(f.x - x, f.z - z);
      assert.ok(metres < 8, pin.kind + ' offset ' + metres);
      for (const pose of poses) {
        const dx = pose.x - f.x, dz = pose.z - f.z;
        const u = dx * Math.cos(f.yaw) - dz * Math.sin(f.yaw), v = dz * Math.cos(f.yaw) + dx * Math.sin(f.yaw);
        assert.ok(Math.abs(u) > f.halfX + pose.width + 1 || Math.abs(v) > f.halfZ + pose.width + 1, pin.kind + ' at ' + pose.p);
      }
    }
  }
});

test('the corner bank and Takiya’s six Ionic columns fit their sites without modern shop signs', () => {
  for (const pin of pins) {
    const site = streetScene(id)!.landmarks.find(l => l.kind === pin.kind)!;
    const b = new CityMeshBuilder(0, 0);
    buildLandmark(b, pin.kind, seeded(1986));
    const meshes = b.finish();
    assert.ok(meshes.has('glass') && meshes.has('stone') && !meshes.has('sign'));
    if (pin.kind === 'takiya-office') {
      const stone = meshes.get('stone')!.getAttribute('position'), columns = new Set<number>();
      for (let i = 0; i < stone.count; i++) {
        if (Math.abs(stone.getY(i) - .64) < .001 && stone.getZ(i) < 1.4)
          columns.add(Math.round((stone.getX(i) + 3) / 2.22 + 2.5));
      }
      assert.equal(columns.size, 6);
    }
    for (const geometry of meshes.values()) {
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      assert.ok(min.x >= -site.length / 2 && max.x <= site.length / 2 && min.z >= 0 && max.z <= site.depth);
      geometry.dispose();
    }
  }
});
