import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { hatsuishi } from '../src/game/three/period-city/hatsuishi';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { siteBoard } from '../src/game/three/period-city/signs';

const drive = localArcadeCourse(2), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = arcadePeriodScenery(2, drive.roadRevision, drive.periodWidths);
const ground = createArcadeGroundField(course.poses, () => ({ edge: Infinity, flat: false }));
const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: ground.heightAt });

test('Hatsuishi reserves both shops on the left and the bowl stone on the right, only in the reconstruction', () => {
  for (const [p, side, half] of [[1253, 1, 11.5], [1486, 1, 16], [1486, -1, 8]]) {
    assert.ok(!layout.lots.some(l => l.side === side && l.row === 1 && Math.abs(l.p - p) < half));
  }
  assert.ok(layout.street.approaches?.some(a => a.p === 1489 && a.side === -1 && a.approach === 4.5));
  const b = new CityMeshBuilder(0, 0);
  hatsuishi(b, { ...layout, street: arcadePeriodScenery(2).street! }, 0, 1700);
  assert.equal(b.triangles, 0);
});

test('the shop signs, eaves and park are clear of the asphalt and stream once across chunk cuts', t => {
  const whole = new CityMeshBuilder(0, 0), split = new CityMeshBuilder(0, 0);
  hatsuishi(whole, layout, 1200, 1600);
  const cuts = [1200, 1253, 1260, 1475.58, 1486, 1496.42, 1600];
  for (let i = 1; i < cuts.length; i++) hatsuishi(split, layout, cuts[i - 1]!, cuts[i]!);
  assert.deepEqual(split.flora, whole.flora);
  assert.deepEqual(split.wallLamps, whole.wallLamps);
  assert.ok(whole.flora.length > 0);
  for (let i = 0; i < whole.flora.length; i += FLORA_STRIDE) {
    const radius = whole.flora[i] === FLORA_KIND.bush ? 1.25 : 4;
    assert.ok(roadPlantingClear(course, whole.flora[i + 1]!, whole.flora[i + 3]!, radius));
  }
  const meshes = whole.finish(), other = split.finish();
  t.after(() => { for (const m of [...meshes.values(), ...other.values()]) m.dispose(); });
  for (const [key, mesh] of meshes) {
    const pos = mesh.getAttribute('position');
    assert.deepEqual(pos.array, other.get(key)!.getAttribute('position').array);
    assert.ok(pos.array.every(Number.isFinite));
    for (let i = 0; i < pos.count; i++)
      assert.ok(roadPlantingClear(course, pos.getX(i), pos.getZ(i), .16), key + ' over asphalt');
  }
  const uv = meshes.get('sign')!.getAttribute('uv');
  for (const name of ['mitsuyama', 'hatsuishi', 'sakeManju', 'yuzawaya'] as const) {
    const [u, v, r, top] = siteBoard(name);
    let count = 0;
    for (let i = 0; i < uv.count; i++) {
      if (uv.getX(i) >= u - 1e-6 && uv.getX(i) <= r + 1e-6 && uv.getY(i) >= v - 1e-6 && uv.getY(i) <= top + 1e-6) count++;
    }
    assert.equal(count, 4 * (name === 'mitsuyama' ? 7 : name === 'sakeManju' ? 6 : 1), name);
  }
});

test('the car park ramp joins the lowered kerb and clears the Hatsuishi boulder', t => {
  const b = new CityMeshBuilder(0, 0);
  hatsuishi(b, layout, 1486, 1487);
  const meshes = b.finish(), material = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => { for (const mesh of meshes.values()) mesh.dispose(); material.dispose(); });
  const asphalt = new Mesh(meshes.get('ground')!, material), solids = [...meshes].filter(([key]) => key !== 'ground')
    .map(([, geometry]) => new Mesh(geometry, material));
  const at = poseAt(course, 1486), down = new Vector3(0, -1, 0);
  for (const p of [1487.3, 1489, 1490.7]) {
    const a = poseAt(course, p);
    for (let d = .45; d < 11; d += .35) {
      const x = a.x - Math.cos(a.heading) * (a.width + d), z = a.z + Math.sin(a.heading) * (a.width + d);
      const ray = new Raycaster(new Vector3(x, a.y + 3, z), down, 0, 4);
      const hit = ray.intersectObject(asphalt)[0];
      assert.ok(hit && hit.point.y > ground.heightAt(x, z)!);
      if (d < .5) assert.ok(Math.abs(hit.point.y - a.y) < .06);
      if (d > 5.2) assert.ok(Math.abs(hit.point.y - at.y - .43) < .01);
      ray.far = hit.distance - .05;
      assert.equal(ray.intersectObjects(solids).length, 0);
    }
  }
});
