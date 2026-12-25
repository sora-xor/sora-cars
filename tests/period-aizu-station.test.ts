import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { periodStreetTrack } from '../src/game/street/period-road';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { aizuStationSquare, createPeriodCityLayout, periodCityPlantingClear } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { realBearing, streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

test('Aizu station faces the start across a reserved square with a clear exit in both road editions', () => {
  const track = publishedStreetBundle('aizu-wakamatsu-1986').track;
  const scene = streetScene(track.id)!, site = scene.street!.aizuStation!;
  assert.deepEqual(site, realBearing(scene.distant.find(item => item.land)!.land!.origin, 37.5079, 139.9304));
  for (const road of [track, periodStreetTrack(track)]) {
    const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
      y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
    const start = poses[0]!, square = aizuStationSquare(start);
    const c = Math.cos(square.yaw), s = Math.sin(square.yaw);
    const course = { poses, circuit: false, length: poses.at(-1)!.p };
    const layout = createPeriodCityLayout(course, {
      street: scene.street, groundHeightAt: () => start.y, districtAt: () => 'town',
    });
    assert.ok(!periodCityPlantingClear(layout, site.x, site.z, .1));
    const b = new CityMeshBuilder(start.x, start.z), summer = new CityMeshBuilder(start.x, start.z);
    buildOpenGround(b, layout, -layout.chunkLength, 0);
    assert.equal(b.triangles, 0);
    buildOpenGround(b, layout, 0, layout.chunkLength);
    buildOpenGround(summer, { ...layout, street: streetScene(track.id, true, true)!.street! }, 0, layout.chunkLength);
    assert.equal(summer.flora.length, b.flora.length);
    let maples = 0;
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      assert.deepEqual(summer.flora.slice(i, i + 6), b.flora.slice(i, i + 6));
      if (b.flora[i] === FLORA_KIND.maple) {
        assert.ok(summer.flora[i + 6]! < b.flora[i + 6]!);
        maples++;
      }
      const x = b.flora[i + 1]!, z = b.flora[i + 3]!;
      assert.ok(roadPlantingClear(course, x + start.x, z + start.z, 3));
      assert.ok(x * c - z * s > start.width + 3, 'also clear of the approach beyond the grid');
    }
    assert.ok(maples > 0);
    const pieces = b.finish(), material = new MeshBasicMaterial();
    for (const [key, geometry] of pieces) {
      const p = geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const dx = p.getX(i) + start.x - square.x, dz = p.getZ(i) + start.z - square.z;
        assert.ok(Math.abs(dx * c - dz * s) <= square.halfX + .001 && Math.abs(dx * s + dz * c) <= square.halfZ + .001,
          key + ' outside the reserved square');
      }
    }
    const meshes = [...pieces.values()].map(geometry => new Mesh(geometry, material));
    // From the driver's eye at the grid, the first surface on the line
    // to the named entrance should be the sign on the hall itself.
    const origin = new Vector3(0, start.y + 1.4, 0);
    const toDoor = new Vector3(site.x - start.x, start.y + 6.7, site.z - start.z).sub(origin);
    const length = toDoor.length();
    const ray = new Raycaster(origin, toDoor.normalize());
    const hit = ray.intersectObjects(meshes)[0];
    assert.ok(hit?.object instanceof Mesh && hit.object.geometry === pieces.get('sign'));
    assert.ok(Math.abs(hit.distance - length) < 2);
    ray.ray.direction.set(0, -1, 0);
    for (const x of [-start.width + .5, 0, start.width - .5]) for (const z of [.1, 7, 20, 23, 31, 43, 52, 64, 95, 120, 151, 173]) {
      ray.ray.origin.set(x * c + z * s, start.y + 20, z * c - x * s);
      const pavement = ray.intersectObjects(meshes)[0];
      assert.ok(pavement && Math.abs(pavement.point.y - start.y) < .04, 'exit at ' + x + ',' + z);
    }
    for (const geometry of pieces.values()) geometry.dispose();
    material.dispose();
  }
});
