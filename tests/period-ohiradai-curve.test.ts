import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { hakoneGround } from '../src/game/three/period-city/hakone-ground';
import { inOhiradaiCurve } from '../src/game/three/period-city/hakone-roadside';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityPlantingClear, poseAt } from '../src/game/three/period-city/layout';
import { ohiradaiCurve } from '../src/game/three/period-city/ohiradai-curve';
import { CURVE_ANCHOR, laneX } from '../src/game/three/period-city/ohiradai-curve-plan';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { planRoadMarks } from '../src/game/three/real/road-marks';
import { setTerrainRelief } from '../src/game/three/terrain';

const drive = localArcadeCourse(0), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = illustratedApproach(arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths), 0);
setTerrainRelief(plan.bankAt);
const field = hakoneGround(createArcadeGroundField(course.poses, () => ({ edge: Infinity, flat: false }), 104), course);
const layout = createPeriodCityLayout(course, { ...plan, groundHeightAt: field.heightAt, real: true });
setTerrainRelief(null);
const at = poseAt(course, CURVE_ANCHOR);

test('only reconstructed Ōhiradai opens the lane, forest and apron at the hairpin', () => {
  const old = arcadePeriodScenery(0);
  assert.equal(old.districtAt(4150, -1), 'rural');
  assert.ok(!old.street?.approaches?.some(a => a.p === 4165));
  assert.ok(plan.street?.approaches?.some(a => a.p === 4165 && a.approach === 5.5 && a.side === -1));
  assert.ok(!layout.lots.some(l => l.p >= 4095 && l.p < 4195));
  for (let p = 4095; p < 4195; p += 2) {
    assert.equal(plan.districtAt(p, -1), 'forest');
    const a = poseAt(course, p);
    assert.equal(a.width, 3.5);
    const edge = a.width + 5;
    assert.equal(periodCityPlantingClear(layout, a.x + Math.cos(a.heading) * edge,
      a.z - Math.sin(a.heading) * edge, 1), false);
  }

  const request = { course, districtAt: plan.districtAt, crossings: [], bridges: plan.crossings, oneWay: false };
  const generic = planRoadMarks(request), custom = planRoadMarks({ ...request, customFurniture: inOhiradaiCurve });
  assert.ok(generic.furniture.some(f => f.kind === 'mirror' && inOhiradaiCurve(f.p)));
  assert.deepEqual(custom.furniture, generic.furniture.filter(f => f.p < 4095 || f.p >= 4195));
  assert.deepEqual(custom.marks, generic.marks);
});

test('the planted island, guardrail and mirror clear both legs and stream identically across the turn', t => {
  const b = new CityMeshBuilder(0, 0), chunks = new CityMeshBuilder(0, 0);
  ohiradaiCurve(b, layout, 4095, 4195);
  const cuts = [4080, 4095, 4111.5, 4145, 4150, 4165, 4166, 4189, 4210];
  for (let i = 1; i < cuts.length; i++) ohiradaiCurve(chunks, layout, cuts[i - 1]!, cuts[i]!);
  assert.deepEqual(chunks.flora, b.flora);
  assert.deepEqual(chunks.wallLamps, b.wallLamps);
  assert.ok(b.flora.length > 90 * FLORA_STRIDE);
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    const kind = b.flora[i], x = b.flora[i + 1]!, z = b.flora[i + 3]!;
    const small = kind === FLORA_KIND.bush || kind === FLORA_KIND.susuki;
    assert.ok(roadPlantingClear(course, x, z, small ? 1.5 : 4), 'plant reaches the road at ' + x + ', ' + z);
  }
  const all = b.finish(), split = chunks.finish();
  t.after(() => { for (const shape of [...all.values(), ...split.values()]) shape.dispose(); });
  for (const [name, geometry] of all) {
    const v = geometry.getAttribute('position');
    assert.deepEqual(v.array, split.get(name)!.getAttribute('position').array);
    for (let i = 0; i < v.count; i++)
      assert.ok(roadPlantingClear(course, v.getX(i), v.getZ(i), .16), name + ' over the asphalt');
  }
});

test('a vehicle-width path runs through the outer rail and down the winding drive to the roofed lodge', t => {
  const b = new CityMeshBuilder(0, 0), mat = new MeshBasicMaterial({ side: DoubleSide });
  ohiradaiCurve(b, layout, 4095, 4195);
  const shapes = b.finish();
  t.after(() => { mat.dispose(); for (const shape of shapes.values()) shape.dispose(); });
  const solid = (['metal', 'stone', 'floodlit'] as const).map(name => new Mesh(shapes.get(name)!, mat));
  const road = new Mesh(shapes.get('ground')!, mat), roof = new Mesh(shapes.get('roof')!, mat);
  const ray = (x: number, z: number, start = at) =>
    new Raycaster(new Vector3(start.x + x * Math.cos(start.heading) + z * Math.sin(start.heading), at.y + 10,
      start.z - x * Math.sin(start.heading) + z * Math.cos(start.heading)), new Vector3(0, -1, 0));
  for (const off of [-1.25, 0, 1.25]) {
    const mouth = poseAt(course, 4165 + off);
    for (let d = .5; d < 3; d += .25) {
      const r = ray(-mouth.width - d, 0, mouth);
      const y = r.intersectObject(road)[0]?.point.y;
      assert.ok(y !== undefined && Math.abs(y - mouth.y) < .18, 'step at the entrance ' + off + ', ' + d);
      assert.equal(r.intersectObjects(solid).length, 0, 'blocked entrance');
    }
    // Follow the elbow between the kerb opening and the straight. A
    // transverse obstruction here would be invisible from the main road.
    const elbow = [[-5.15, 6.8, .45, .89], [-7.86, 7.74, .47, .88],
      [-10.1, 10.84, .64, .77], [-10.3, 15, 1, 0]] as const;
    for (let j = 1; j < elbow.length; j++) for (let i = 0; i <= 10; i++) {
      const a = elbow[j - 1]!, b = elbow[j]!;
      const coord = (k: 0 | 1) => ((a[k] + a[k + 2]! * off) * (10 - i) + (b[k] + b[k + 2]! * off) * i) / 10;
      const r = ray(coord(0), coord(1));
      const y = r.intersectObject(road)[0]?.point.y;
      const ground = field.heightAt(r.ray.origin.x, r.ray.origin.z);
      assert.ok(y !== undefined && y > at.y - .08 && y < at.y + .47, 'interrupted turn at ' + j + ', ' + i);
      assert.ok(ground !== null && ground < y, 'earth in the drive at ' + j + ', ' + i + ', ' + off);
      assert.equal(r.intersectObjects(solid).length, 0, 'obstruction in bend at ' + j + ', ' + i + ', ' + off);
    }
    for (let z = 15.1; z < 43; z++) {
      const r = ray(laneX(z) + off, z);
      const y = r.intersectObject(road)[0]?.point.y;
      assert.ok(y !== undefined && y < at.y + .18 && y > at.y - .88, 'interrupted lane at ' + z);
      assert.equal(r.intersectObjects(solid).length, 0, 'blocked lane at ' + z);
    }
  }
  assert.ok(ray(-18, 62).intersectObject(roof).length);
});
