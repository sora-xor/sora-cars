import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { hakoneGround } from '../src/game/three/period-city/hakone-ground';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityPlantingClear, poseAt } from '../src/game/three/period-city/layout';
import { ohiradaiUpper } from '../src/game/three/period-city/ohiradai-upper';
import { SENNINDAI, sennindaiRail } from '../src/game/three/period-city/ohiradai-upper-plan';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { setTerrainRelief } from '../src/game/three/terrain';

const drive = localArcadeCourse(0), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = illustratedApproach(arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths), 0);
setTerrainRelief(plan.bankAt);
const field = hakoneGround(createArcadeGroundField(course.poses, () => ({ edge: Infinity, flat: false }), 104), course);
const layout = createPeriodCityLayout(course, { ...plan, groundHeightAt: field.heightAt, real: true });
setTerrainRelief(null);
const at = poseAt(course, SENNINDAI);
function point(t: number, offset: number, height: number) {
  const { x, h, z, yaw } = sennindaiRail(t);
  const u = x + offset * Math.cos(yaw), v = z - offset * Math.sin(yaw);
  return new Vector3(at.x + u * Math.cos(at.heading) + v * Math.sin(at.heading), at.y + h + height,
    at.z - u * Math.sin(at.heading) + v * Math.cos(at.heading));
}

test('the Sennindai loop is level between two grades and keeps hillside growth out of both tracks', () => {
  assert.ok(sennindaiRail(-75).h < sennindaiRail(-54).h);
  assert.ok(sennindaiRail(75).h > sennindaiRail(47).h);
  for (let t = -54; t <= 47; t++) {
    const rail = sennindaiRail(t);
    assert.equal(rail.h, sennindaiRail(0).h);
    if (Math.abs(t) <= 26) assert.ok(rail.gap >= 3.8);
    for (const x of [-1.4, 0, rail.gap, rail.gap + 1.4]) {
      const p = point(t, x, 0);
      const y = field.heightAt(p.x, p.z);
      assert.ok(y !== null && y < p.y - 1, 'ground in railway at ' + t);
      assert.equal(periodCityPlantingClear(layout, p.x, p.z, 1), false);
    }
  }
});

test('the waiting Bernina leaves a clear passing track and no branches or structures in the driving lanes', t => {
  const b = new CityMeshBuilder(0, 0);
  ohiradaiUpper(b, layout, SENNINDAI - 200, SENNINDAI);
  assert.equal(b.triangles, 0);
  ohiradaiUpper(b, layout, SENNINDAI, SENNINDAI + 1);
  const shapes = b.finish(), material = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => { material.dispose(); for (const mesh of shapes.values()) mesh.dispose(); });
  const meshes = [...shapes.values()].map(geometry => new Mesh(geometry, material));
  const down = new Vector3(0, -1, 0);
  for (const mesh of meshes) {
    const vertices = mesh.geometry.getAttribute('position');
    for (let i = 0; i < vertices.count; i++)
      assert.ok(roadPlantingClear(course, vertices.getX(i), vertices.getZ(i), .5), 'over road at vertex ' + i);
  }
  const tracks: Vector3[] = [];
  for (let t = -88; t <= 76; t += .5) {
    tracks.push(point(t, 0, 0));
    if (sennindaiRail(t).gap > 0) tracks.push(point(t, sennindaiRail(t).gap, 0));
  }
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    const kind = b.flora[i], small = kind === FLORA_KIND.bush || kind === FLORA_KIND.susuki;
    const x = b.flora[i + 1]!, z = b.flora[i + 3]!, scale = b.flora[i + 5]!;
    assert.ok(roadPlantingClear(course, x, z, small ? 1.35 : 4));
    const reach = small ? 1.35 + .68 * scale : 4;
    for (const pos of tracks)
      assert.ok((x - pos.x) ** 2 + (z - pos.z) ** 2 > reach ** 2, 'growth in railway at plant ' + i);
  }
  assert.ok(b.flora.length > 150 * FLORA_STRIDE);
  for (let t = -28; t <= 23; t++) {
    for (const x of [-1.25, 0, 1.25]) {
      const ray = new Raycaster(point(t, sennindaiRail(t).gap + x, 3.9), down, 0, 3.8);
      assert.equal(ray.intersectObjects(meshes).length, 0, 'obstruction on uphill track at ' + t + ', ' + x);
    }
  }
  for (const t of [-15, -1]) {
    const ray = new Raycaster(point(t, 0, 3.9), down, 0, 3.8);
    assert.ok(ray.intersectObjects(meshes).length, 'no coach at ' + t);
  }
});
