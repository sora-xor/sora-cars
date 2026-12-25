import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { periodStreetTrack } from '../src/game/street/period-road';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { akechidairaApron, createPeriodCityLayout, periodCityPlantingClear } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { realBearing, streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

test('Akechidaira meets both finish widths and keeps planting and parked cars off the approach', () => {
  const track = publishedStreetBundle('irohazaka-1986').track;
  const scene = streetScene(track.id)!;
  const site = scene.street!.akechidaira!;
  assert.deepEqual(site, realBearing(scene.distant.find(item => item.land)!.land!.origin, 36.737194, 139.517698));
  assert.deepEqual(streetScene(track.id, true, true)!.street!.akechidaira, site);
  for (const road of [track, periodStreetTrack(track)]) {
    const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
      y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
    const end = poses.at(-1)!, apron = akechidairaApron(end, site);
    const course = { poses, circuit: false, length: end.p };
    const layout = createPeriodCityLayout(course, {
      street: scene.street, groundHeightAt: () => end.y, districtAt: () => 'forest',
    });
    assert.ok(Math.hypot(end.x - site.x, end.z - site.z) > 75 && Math.hypot(end.x - site.x, end.z - site.z) < 78);
    const builder = new CityMeshBuilder(end.x, end.z);
    const start = Math.floor(end.p / layout.chunkLength) * layout.chunkLength;
    buildOpenGround(builder, layout, start - layout.chunkLength, start);
    assert.equal(builder.triangles, 0);
    buildOpenGround(builder, layout, start, start + layout.chunkLength);
    const c = Math.cos(apron.yaw), s = Math.sin(apron.yaw);
    assert.ok(builder.flora.length > 30 * FLORA_STRIDE);
    const summer = new CityMeshBuilder(end.x, end.z);
    buildOpenGround(summer, { ...layout, street: streetScene(track.id, true, true)!.street! }, start, start + layout.chunkLength);
    assert.equal(summer.flora.length, builder.flora.length);
    for (let i = 0; i < builder.flora.length; i += FLORA_STRIDE) {
      assert.deepEqual(summer.flora.slice(i, i + 6), builder.flora.slice(i, i + 6));
      const dx = builder.flora[i + 1]!, dz = builder.flora[i + 3]!;
      assert.ok(Math.abs(dx * c - dz * s) > apron.halfX + 3);
      assert.ok(roadPlantingClear(course, end.x + dx, end.z + dz, 3));
    }
    const pieces = builder.finish();
    for (const part of ['sign', 'roof', 'glass', 'metal', 'lamp', 'ground'] as const) assert.ok(pieces.has(part), part);
    const material = new MeshBasicMaterial();
    const meshes = [...pieces.values()].map(geometry => new Mesh(geometry, material));
    // Cast through the actual triangles down the centre aisle, including the
    // point at which the uphill fan meets the level parking area.
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
    for (let z = 1; z < 64; z += .5) for (const x of [-2, 0, 2]) {
      const dx = x * c + z * s, dz = z * c - x * s;
      assert.equal(periodCityPlantingClear(layout, end.x + dx, end.z + dz, .25), false);
      ray.ray.origin.set(dx, end.y + 20, dz);
      const hit = ray.intersectObjects(meshes)[0];
      assert.ok(hit?.object instanceof Mesh && hit.object.geometry === pieces.get('ground'), `aisle ${x},${z}`);
    }
    // The two corners must match the actual road ribbon before the apron turns.
    const vertices = pieces.get('ground')!.getAttribute('position');
    for (const side of [-1, 1]) {
      const x = side * end.width * Math.cos(end.heading), z = -side * end.width * Math.sin(end.heading);
      let distance = Infinity;
      for (let i = 0; i < vertices.count; i++) distance = Math.min(distance,
        Math.hypot(vertices.getX(i) - x, vertices.getY(i) - end.y, vertices.getZ(i) - z));
      assert.ok(distance < .001);
    }
    for (const geometry of pieces.values()) geometry.dispose();
    material.dispose();
  }
});
