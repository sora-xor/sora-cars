import assert from 'node:assert/strict';
import test from 'node:test';
import { publishedStreetBundle } from './helpers/published-street';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout, periodCityPlantingClear, periodCityRouteFrame } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';

const { track } = publishedStreetBundle('aizu-wakamatsu-1986');
const course = {
  circuit: false, length: track.lengthMm / 1000,
  poses: track.samples.map(s => ({ p: s.progressMm! / 1000, x: -s.eastMm! / 1000, z: s.northMm! / 1000,
    y: s.elevationMm! / 1000, heading: -s.headingMicroturn! * Math.PI * 2 / 1e6, width: s.halfWidthMm! / 1000 })),
};
const layout = createPeriodCityLayout(course, {
  real: true, groundHeightAt: () => null, districtAt: () => 'forest',
  open: [{ district: 'park', side: -1, start: 4488, end: 5160 }],
  landmarks: [{ kind: 'fukushima-museum', side: -1, p: 4600, clearance: 42, length: 132, depth: 130, approach: 16 }],
});
const frame = periodCityRouteFrame(course, 70);

function build(picture: Picture, from = 4672, to = 5160) {
  const previous = getPicture(), b = new CityMeshBuilder(0, 0);
  try {
    setPicture(picture);
    buildOpenGround(b, layout, from, to);
    const meshes = b.finish(), lamps: number[] = [], courts = new Set<number>();
    if (picture === 'real' && from >= 4672) {
      for (const [key, mesh] of meshes) {
        const vertices = mesh.getAttribute('position');
        for (let i = 0; i < vertices.count; i++) {
          const x = vertices.getX(i), z = vertices.getZ(i), place = frame(x, z)!;
          assert.ok(place.side === -1 && place.beyond > (key === 'ground' ? 1.6 : 4.5), 'the promenade stays behind the kerb');
          if (key === 'wall') {
            assert.ok(place.beyond > 13 && place.beyond < 51);
            assert.ok(!periodCityPlantingClear(layout, x, z, .2), 'reserve the playing surface against the pooled trees');
            courts.add(Math.round(place.p / 100));
          }
          if (key === 'lamp' && place.beyond > 12) lamps.push(x, vertices.getY(i), z);
        }
      }
      for (let i = 0; i < b.flora.length; i += 10) {
        const { p, beyond } = frame(b.flora[i + 1]!, b.flora[i + 3]!)!;
        if (Math.abs(p - 4812) < 27 || Math.abs(p - 4912) < 27) assert.ok(beyond < 10 || beyond > 53);
      }
    }
    const ground = Array.from(meshes.get('ground')!.getAttribute('position').array);
    for (const mesh of meshes.values()) mesh.dispose();
    return { lamps, courts, ground, flora: b.flora, triangles: b.triangles };
  } finally { setPicture(previous); }
}

test('Sannomaru has two clear groups of courts and pairs of floodlight towers beside the promenade', () => {
  const all = build('real'), left = build('real', 4672, 4812), right = build('real', 4812);
  assert.deepEqual(all.courts, new Set([48, 49]));
  assert.equal(all.lamps.length, 2 * 4 * 6 * 4 * 3);
  assert.ok(all.triangles < 16000);
  assert.deepEqual(all.lamps, left.lamps.concat(right.lamps));
  assert.deepEqual(all.flora, left.flora.concat(right.flora));
  assert.deepEqual(all.ground, left.ground.concat(right.ground));
});

test('the new courts are Real only and leave the museum approach unchanged', () => {
  assert.deepEqual(build('clean'), build('pixel'));
  assert.deepEqual(build('real', 4632, 4672), build('pixel', 4632, 4672));
});
