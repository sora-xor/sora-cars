import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { periodStreetTrack } from '../src/game/street/period-road';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout, periodCityPlantingClear, poseAt } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { buildStreet } from '../src/game/three/period-city/street';
import { realBearing, streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

test('Kurokamidaira fits between both roads by the survey pin and leaves the uphill woods intact', () => {
  const track = publishedStreetBundle('irohazaka-1986').track;
  const scene = streetScene(track.id)!, site = scene.street!.kurokamidaira!, p = site.apex;
  const pin = realBearing(scene.distant.find(item => item.land)!.land!.origin, 36.728147, 139.521067);
  assert.deepEqual(streetScene(track.id, true, true)!.street!.kurokamidaira, site);
  for (const road of [track, periodStreetTrack(track)]) {
    const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
      y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
    const course = { poses, circuit: false, length: poses.at(-1)!.p }, at = poseAt(course, p);
    const layout = createPeriodCityLayout(course, {
      street: scene.street, groundHeightAt: () => at.y - 2, districtAt: () => 'forest',
    });
    const builder = new CityMeshBuilder(at.x, at.z);
    buildOpenGround(builder, layout, p - 1, p);
    assert.equal(builder.triangles, 0);
    buildOpenGround(builder, layout, p, p + 1);
    const pieces = builder.finish();
    for (const key of ['sign', 'metal', 'stone', 'ground'] as const) assert.ok(pieces.has(key), key);
    for (const part of pieces.values()) {
      const v = part.getAttribute('position');
      for (let i = 0; i < v.count; i++) {
        const x = v.getX(i) + at.x, z = v.getZ(i) + at.z;
        assert.ok(roadPlantingClear(course, x, z, 1.4), `structure reaches road at ${x},${z}`);
        assert.equal(layout.vegetationGroundHeightAt(x, z), null);
      }
    }

    const material = new MeshBasicMaterial(), apron = new Mesh(pieces.get('ground')!, material);
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
    const checkPaving = (x: number, z: number) => {
      assert.equal(periodCityPlantingClear(layout, x, z, .25), false);
      ray.ray.origin.set(x - at.x, at.y + 5, z - at.z);
      const hit = ray.intersectObject(apron)[0];
      assert.ok(hit, 'gap in apron');
      return hit.point.y;
    };
    const c = Math.cos(at.heading), s = Math.sin(at.heading);
    // The pin itself projects onto the lower switchback. The wall stands
    // just uphill of that road's walkway.
    checkPaving(pin.x - 2.5 * c, pin.z + 2.5 * s);
    for (let z = 18; z <= 31; z += .5) for (const x of [5.5, 8, 10.6]) {
      const height = checkPaving(at.x + c * x + s * z, at.z - s * x + c * z);
      assert.ok(Math.abs(height - at.y - site.level) < .001, 'unlevel parking row');
    }
    for (const x of [-12, 32]) assert.equal(layout.vegetationGroundHeightAt(at.x + c * x, at.z - s * x), at.y - 2);
    // A tree under the pad can put its crown through the parking row.
    // Exercise the actual autumn wood generators on both levels of the bend.
    const street = new CityMeshBuilder(at.x, at.z);
    buildStreet(street, layout, 4720, 4810);
    buildStreet(street, layout, 4960, 5050);
    let trees = 0;
    for (let i = 0; i < street.flora.length; i += FLORA_STRIDE) {
      if (street.flora[i] !== FLORA_KIND.maple && street.flora[i] !== FLORA_KIND.cedar) continue;
      const x = at.x + street.flora[i + 1]!, z = at.z + street.flora[i + 3]!;
      assert.ok(periodCityPlantingClear(layout, x, z, 1.5));
      trees++;
    }
    assert.ok(trees > 0);
    for (const geometry of pieces.values()) geometry.dispose();
    material.dispose();
  }
});
