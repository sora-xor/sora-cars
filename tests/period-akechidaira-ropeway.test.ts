import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, DoubleSide, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { periodStreetTrack } from '../src/game/street/period-road';
import { setPicture } from '../src/game/three/graphics';
import { buildRopeway, PANORAMA_RISE_SCALE, shuttlePosition } from '../src/game/three/period-city/akechidaira-ropeway';
import { CityMeshBuilder, type CityMaterialKey } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout, periodCityPlantingClear } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { realBearing, streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

test('the two cars stop at both decks and repeat after the same round trip, including on a seek', () => {
  for (const seconds of [-62, -55, 0, 73, 118, 143, 166, 274, 300, 356]) {
    const p = shuttlePosition(seconds);
    assert.ok(0 <= p && p <= 1);
    assert.equal(shuttlePosition(seconds + 420), p);
    assert.ok(Math.abs(shuttlePosition(seconds + 210) + p - 1) < 1e-10);
  }
  assert.equal(shuttlePosition(-62), 0);
  assert.equal(shuttlePosition(118), 1);
  assert.equal(shuttlePosition(143), 1);
  assert.equal(shuttlePosition(28), .5);
});

test('the observation ridge clears the last bends and the cars stay on their own cables above the slope', () => {
  setPicture('real');
  const original = publishedStreetBundle('irohazaka-1986').track;
  const scene = streetScene(original.id)!, top = scene.street!.akechidairaSummit!, base = scene.street!.akechidaira!;
  assert.deepEqual(top, realBearing(scene.distant.find(item => item.land)!.land!.origin, 36.737346, 139.514484));
  assert.ok(Math.abs(Math.hypot(top.x - base.x, top.z - base.z, 86) - 300) < .5);
  for (const track of [original, periodStreetTrack(original)]) for (const panorama of [false, true]) {
    const poses = track.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, y: s.elevationMm / 1000,
      z: s.northMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
    const end = poses.at(-1)!, course = { poses, circuit: false, length: end.p };
    const layout = createPeriodCityLayout(course, { street: scene.street, districtAt: () => 'forest', groundHeightAt: () => end.y });
    const b = new CityMeshBuilder(end.x, end.z), group = new Group();
    const material = new MeshBasicMaterial({ side: DoubleSide });
    const move = buildRopeway(b, layout, group,
      { metal: material, glass: material } as Record<CityMaterialKey, MeshBasicMaterial>, material, panorama)!;
    const hill = group.getObjectByName('Akechidaira observation ridge') as Mesh;
    const vertices = hill.geometry.getAttribute('position');
    for (let i = 0; i < vertices.count; i++) {
      if (vertices.getY(i) < end.y - 4) continue;
      assert.ok(roadPlantingClear(course, end.x + vertices.getX(i), end.z + vertices.getZ(i), 12));
    }
    const cabins = group.children.filter(o => o.name === 'Akechidaira ropeway cabin');
    assert.equal(cabins.length, 2);
    assert.equal(b.wires.length, 2 * 32 * 6);
    const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
    // Check the actual rendered faces, including the low skirt that used
    // to pierce the asphalt at 6,810 m on the grade below the station.
    let samples = 0;
    for (const pose of poses) {
      if (pose.p < end.p - 750) continue;
      for (const lane of [-1, -.5, 0, .5, 1]) {
        down.ray.origin.set(pose.x - end.x + Math.cos(pose.heading) * pose.width * lane, end.y + 180,
          pose.z - end.z - Math.sin(pose.heading) * pose.width * lane);
        const hit = down.intersectObject(hill)[0];
        if (!hit) continue;
        samples++;
        assert.ok(hit.point.y < pose.y - .12, `road clearance at ${pose.p}, lane ${lane}`);
      }
    }
    assert.ok(samples > 10);
    for (let sec = -62; sec <= 118; sec += 2) {
      move(sec);
      const t = shuttlePosition(sec);
      cabins.forEach((car, i) => {
        const u = (i ? 1 - t : t) * 32, k = Math.min(31, Math.floor(u)), offset = (32 * i + k) * 6;
        const onLine = new Vector3().fromArray(b.wires, offset).lerp(new Vector3().fromArray(b.wires, offset + 3), u - k);
        assert.ok(car.position.distanceTo(onLine) < 1e-6);
        assert.ok(!periodCityPlantingClear(layout, car.position.x + end.x, car.position.z + end.z, 2));
        const box = new Box3().setFromObject(car);
        down.ray.origin.copy(car.position);
        const ground = down.intersectObject(hill)[0];
        if (ground) assert.ok(ground.point.y < box.min.y - .5, 'the cabin clears the headland');
      });
      assert.ok(cabins[0]!.position.distanceTo(cabins[1]!.position) > 4.5);
    }
    const rise = 86 * (panorama ? PANORAMA_RISE_SCALE : 1);
    assert.ok(Math.abs(cabins[0]!.position.y - cabins[1]!.position.y - rise) < 1e-6);
    group.traverse(mesh => {
      if (mesh instanceof Mesh && !mesh.userData.sharedGeometry) mesh.geometry.dispose();
    });
    material.dispose();
  }
});
