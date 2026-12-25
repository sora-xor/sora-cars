import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { fixtureStation } from '../src/game/three/period-city/fixtures';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityPlantingClear, poseAt } from '../src/game/three/period-city/layout';
import { OHIRADAI_LANE, ohiradaiVillage } from '../src/game/three/period-city/ohiradai-village';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { setTerrainRelief } from '../src/game/three/terrain';

const drive = localArcadeCourse(0), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = illustratedApproach(arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths), 0);
setTerrainRelief(plan.bankAt);
const ground = createArcadeGroundField(course.poses, () => ({ flat: false, edge: Infinity }));
const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: ground.heightAt });
setTerrainRelief(null);
const p = OHIRADAI_LANE, at = poseAt(course, p), c = Math.cos(at.heading), s = Math.sin(at.heading);
const point = (x: number, z: number) =>
  new Vector3(at.x + c * (at.width + z) - s * x, at.y + 18, at.z - s * (at.width + z) - c * x);

test('Ōhiradai has small houses and inns in both rows above the station and an opening for the village lane', () => {
  const old = arcadePeriodScenery(0).street;
  assert.equal(old?.buildings?.find(b => b.character === 'ohiradai'), undefined);
  const village = layout.lots.filter(l => l.p >= 4385 && l.p < 4620);
  for (const row of [1, 2]) {
    const lots = village.filter(l => l.row === row);
    assert.ok(lots.length > 0);
    assert.ok(lots.every(l => l.storeys <= 3 && ['house', 'shophouse', 'machiya', 'ryokan', 'parking'].includes(l.typology)));
  }
  assert.ok(village.some(l => l.typology === 'ryokan'));
  assert.ok(village.some(l => l.typology === 'house'));
  const drives = layout.street.approaches!;
  assert.ok(drives.some(site => site.p === p && site.side === 1 && site.approach === 7));
  for (const delta of [-3.3, 0, 3.3]) assert.equal(fixtureStation(p + delta, 1, [], plan.crossings, drives), null);
  for (const z of [4, 14, 24, 36, 49]) {
    const v = point(0, z);
    assert.ok(!periodCityPlantingClear(layout, v.x, v.z, .1));
  }
});

test('the shop, welcome sign and planted terraces leave the climbing lane and the whole of Route 1 clear', t => {
  const b = new CityMeshBuilder(0, 0);
  ohiradaiVillage(b, layout, p - 1, p);
  ohiradaiVillage(b, { ...layout, street: { ...layout.street, hakone1986: undefined } }, p, p + 1);
  assert.equal(b.triangles, 0);
  ohiradaiVillage(b, layout, p, p + 1);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const shapes = b.finish();
  t.after(() => { material.dispose(); for (const g of shapes.values()) g.dispose(); });
  for (const [key, mesh] of shapes) {
    const pos = mesh.getAttribute('position');
    const margin = key === 'ground' || key === 'stone' || key === 'pool' ? .29 : .9;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      assert.ok(roadPlantingClear(course, x, z, margin), key + ' reaches Route 1');
      assert.ok(!periodCityPlantingClear(layout, x, z, .05), key + ' outside the reserved site');
    }
  }
  const surfaces = [...shapes].filter(([key]) => key !== 'pool').map(([, g]) => new Mesh(g, material));
  const top = (v: Vector3) => new Raycaster(v, new Vector3(0, -1, 0)).intersectObjects(surfaces)[0]!.point.y;
  for (const x of [-2, 0, 2]) {
    let prev = top(point(x, .55));
    assert.ok(Math.abs(prev - poseAt(course, p - x).y) < .08);
    for (let z = 1; z <= 38; z += .5) {
      const v = point(x, z), height = top(v);
      assert.ok(height >= prev - .01 && height - prev < .08, 'obstruction at ' + x + ', ' + z);
      if (z > 2) assert.ok(height > ground.heightAt(v.x, v.z)!);
      prev = height;
    }
    assert.ok(prev - at.y > 2.7);
  }
  assert.ok(top(point(-3.97, 4.85)) > at.y + 6, 'welcome sign on the uphill corner');
  assert.ok(top(point(12, 9)) > at.y + 6, 'two-storey shop across the lane');
  assert.ok(b.flora.length > 20 * FLORA_STRIDE);
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    const x = b.flora[i + 1]!, y = b.flora[i + 2]!, z = b.flora[i + 3]!;
    assert.ok(roadPlantingClear(course, x, z, 4));
    const surface = Math.max(ground.heightAt(x, z)!, new Raycaster(new Vector3(x, at.y + 20, z),
      new Vector3(0, -1, 0)).intersectObjects(surfaces)[0]?.point.y ?? -Infinity);
    assert.ok(y - surface < .05 && y - surface > -.75, 'root through a roof or above ground');
  }
});
