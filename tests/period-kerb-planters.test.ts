import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { periodStreetTrack } from '../src/game/street/period-road';
import { hallTreeGaps, kerbCrossingClear, plantingSite } from '../src/game/three/period-planting';
import { poseAt, type PeriodLot } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { createRealStreetTree, setKerbTree } from '../src/game/three/real/nature-trees';
import { publishedStreetBundle } from './helpers/published-street';

test('Kanda’s staggered kerb trees leave a gap only at the matching hall entrance', () => {
  const track = periodStreetTrack(publishedStreetBundle('tokyo-1986').track);
  const lap = track.lengthMm / 1000, step = lap / Math.ceil(lap / 15);
  const hall: PeriodLot = {
    id: 'kanda', seed: 1, district: 'kanda', typology: 'pachinko', row: 1, side: 1,
    p: 6406.6584, x: -286, z: -449.91, yaw: 0, width: 11.64, depth: 12, clearance: 5.78,
    storeys: 3, base: 8.22, rise: 0, footprint: { x: -286, z: -443.91, yaw: 0, halfX: 5.82, halfZ: 6 },
  };
  const gap = hallTreeGaps([hall], lap);
  const tree = (i: number) => i * step + 7.5 + plantingSite(i, 1, 'avenue').shift * 1.2;
  assert.equal(gap(tree(427), 1), true);
  assert.equal(gap(tree(427), -1), false);
  for (const i of [426, 428]) assert.equal(gap(tree(i), 1), false);
  for (const sign of [-1, 1]) {
    assert.equal(gap(hall.p + sign * 2.2, 1), true);
    assert.equal(gap(hall.p + sign * 2.3, 1), false);
  }
  for (const other of [{ ...hall, width: 10 }, { ...hall, typology: 'shophouse' }, { ...hall, row: 2 }] as const)
    assert.equal(hallTreeGaps([other])(tree(427), 1), false);
  const start = { ...hall, p: .6 };
  assert.equal(hallTreeGaps([start], lap)(lap - .9, 1), true);
  assert.equal(hallTreeGaps([start])(lap - .9, 1), false);
});

test('bare kerb trees and flowering trees leave the signal and zebra landings clear', () => {
  assert.equal(kerbCrossingClear([6584], 6587.02, .9), false);
  assert.equal(kerbCrossingClear([3248], 3246.4, .85), false);
  assert.equal(kerbCrossingClear([0], 6999, .85, 7000), false);
  assert.equal(kerbCrossingClear([3248], 3253.1, .85), true);
});

test('the Tokyo and Kyoto kerb beds keep concrete, soil and clipped hedge along the pavement', () => {
  const tree = createRealStreetTree(3, ['keyaki']);
  const bed = tree.children.find(child => child.userData.kerbPlanter)!;
  for (const [id, stations, crossings] of [
    ['tokyo-1986', [179.9, 187.62, 6587.02, 6856.41], [6584, 6856]],
    ['kyoto-1986', [36.58, 629.06, 1701.53, 1708.27, 5178.75, 5208.77, 11481.63], [1704, 11480]],
  ] as const) {
    const track = periodStreetTrack(publishedStreetBundle(id).track);
    const poses = track.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
      y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * 2 * Math.PI / 1e6 }));
    const course = { length: track.lengthMm / 1000, circuit: track.topology === 'circuit', poses };
    const step = course.circuit ? course.length / Math.ceil(course.length / 15) : 15;
    const clear = (x: number, z: number, radius: number) => roadPlantingClear(course, x, z, radius);
    let checked = 0;
    for (const approx of stations) {
      const slot = Math.round(approx * 2 / step);
      const station = Math.floor(slot / 2), side = slot % 2 ? 1 : -1;
      const site = plantingSite(station, side, 'avenue');
      const p = station * step + (side > 0 ? 7.5 : 0) + site.shift * 1.2;
      assert.ok(Math.abs(p - approx) < .02, `${id} at ${approx}`);
      const at = poseAt(course, p), c = Math.cos(at.heading), s = Math.sin(at.heading);
      tree.position.set(at.x + side * (at.width + 1.15) * c, at.y, at.z - side * (at.width + 1.15) * s);
      tree.rotation.y = at.heading + site.yaw;
      tree.scale.setScalar(.61 + .2 * site.growth);
      const fits = setKerbTree(tree, 'keyaki', site.yaw, p, crossings, clear);
      if (crossings.some(start => p >= start - 3 && p <= start + 5)) {
        assert.ok(!fits, 'leave the signal and tactile paving clear');
        continue;
      }
      if (!fits) {
        assert.ok(approx === 5178.75 || approx === 5208.77, 'keep the straight avenue');
        continue;
      }
      tree.updateMatrixWorld(true);
      assert.ok(bed.visible);
      const point = new THREE.Vector3();
      let reach = 0;
      for (const mesh of bed.children as THREE.Mesh[]) {
        const vertices = mesh.geometry.getAttribute('position');
        for (let i = 0; i < vertices.count; i++) {
          point.fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld);
          const x = point.x - tree.position.x, z = point.z - tree.position.z;
          assert.ok(clear(point.x, point.z, 0), `${mesh.name} clips the road at ${p}`);
          assert.ok(Math.abs(x * c - z * s) < .54, 'narrow axis across the pavement');
          reach = Math.max(reach, Math.abs(x * s + z * c));
        }
      }
      assert.ok(reach > 1.5, 'full hedge length preserved');
      checked++;
    }
    assert.ok(checked >= 2);
  }
});
