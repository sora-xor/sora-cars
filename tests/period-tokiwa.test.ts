import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { acrossGorge, hakoneGround } from '../src/game/three/period-city/hakone-ground';
import { hakoneFurniture } from '../src/game/three/period-city/hakone-roadside';
import { kawazuSpray } from '../src/game/three/period-city/kawazu';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { channel, CREST, POOL, TOKIWA, TOKIWA_HALF } from '../src/game/three/period-city/tokiwa-plan';
import { yumotoGround } from '../src/game/three/period-city/yumoto-plan';
import { planRoadMarks } from '../src/game/three/real/road-marks';
import { setTerrainRelief } from '../src/game/three/terrain';

const drive = localArcadeCourse(0), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = illustratedApproach(arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths), 0);
setTerrainRelief(plan.bankAt);
const field = hakoneGround(createArcadeGroundField(course.poses, (p, side) =>
  acrossGorge(plan.crossings, p) ? { flat: true, edge: 0 } : yumotoGround(p, side), 104), course);
const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: field.heightAt });
setTerrainRelief(null);
const at = poseAt(course, TOKIWA);
function point(x: number, y: number, z: number, start = at) {
  const c = Math.cos(start.heading), s = Math.sin(start.heading);
  return new Vector3(start.x + x * c + z * s, start.y + y, start.z - x * s + z * c);
}

test('Tokiwa-bashi keeps the 7 m road on its 9 m span and leaves the falls clear of chevrons', () => {
  assert.equal(arcadePeriodScenery(0).crossings.some(c => c.kind === 'tokiwa'), false);
  const span = plan.crossings.find(c => c.kind === 'tokiwa');
  assert.equal(span?.p, 2650);
  assert.equal(span?.half, 4.5);
  assert.equal(acrossGorge(plan.crossings, TOKIWA), false);
  for (let p = TOKIWA - TOKIWA_HALF; p <= TOKIWA + TOKIWA_HALF; p += .5)
    assert.equal(poseAt(course, p).width, 3.5);
  const request = { course, districtAt: plan.districtAt, crossings: [], bridges: plan.crossings, oneWay: false };
  const generic = planRoadMarks(request), custom = planRoadMarks({ ...request, customFurniture: hakoneFurniture });
  assert.ok(generic.furniture.some(f => Math.abs(f.p - TOKIWA) < 6.5));
  assert.deepEqual(custom.furniture, generic.furniture.filter(f =>
    Math.abs(f.p - TOKIWA) >= 6.5 && (f.p < 4095 || f.p >= 4195)));
  assert.deepEqual(custom.marks, generic.marks);
});

test('water runs downhill beneath the graded deck and out between the two legs of the hairpin', t => {
  const b = new CityMeshBuilder(0, 0);
  buildOpenGround(b, layout, TOKIWA, TOKIWA + 1);
  const shapes = b.finish(), material = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => { material.dispose(); for (const mesh of shapes.values()) mesh.dispose(); });
  const water = new Mesh(shapes.get('water')!, material), slab = new Mesh(shapes.get('stone')!, material);
  const down = new Vector3(0, -1, 0);
  for (let x = 8; x >= -41; x--) {
    const { z, half, water: h } = channel(x);
    assert.ok(h <= channel(x + 1).water);
    for (const side of [-.95, 0, .95]) {
      const from = point(x, -.78, z + side * half);
      assert.equal(field.heightAt(from.x, from.z), null, 'soil in channel at ' + x);
      const hit = new Raycaster(from, down).intersectObject(water)[0];
      assert.ok(hit && Math.abs(hit.point.y - at.y - h) < .001, 'broken stream at ' + x);
      if (x <= -7) assert.ok(roadPlantingClear(course, from.x, from.z, .5), 'channel cuts through road at ' + x);
    }
  }
  for (let p = TOKIWA - 4.25; p < TOKIWA + 4.5; p += .5) {
    const start = poseAt(course, p);
    for (const x of [-3.5, -1.75, 0, 1.75, 3.5]) {
      const ray = new Raycaster(point(x, 5, 0, start), down);
      const hit = ray.intersectObject(slab)[0];
      assert.ok(hit && Math.abs(hit.point.y - start.y + .5) < .025, 'uneven deck at ' + p);
    }
  }
  // Check the faces as well as their vertices. A long edge between two
  // clear endpoints can still slice across a bend at windscreen height.
  const solids = [...shapes.values()].map(geometry => new Mesh(geometry, material));
  for (const mesh of solids) assert.ok(mesh.geometry.getAttribute('position').array.every(Number.isFinite));
  for (let p = TOKIWA - 45; p <= TOKIWA + 125; p++) {
    const start = poseAt(course, p);
    for (const x of [-3.5, -1.75, 0, 1.75, 3.5]) {
      const ray = new Raycaster(point(x, 4.55, 0, start), down, 0, 4.54);
      assert.equal(ray.intersectObjects(solids).length, 0, 'obstruction at ' + p + ', offset ' + x);
    }
  }
  assert.ok(b.flora.length > 20 * FLORA_STRIDE);
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    const kind = b.flora[i], x = b.flora[i + 1]!, z = b.flora[i + 3]!;
    assert.ok(roadPlantingClear(course, x, z, kind === FLORA_KIND.bush ? 1 : 4), 'plant reaches road');
  }
});

test('the six-metre cascade lands at both ledges and the pool, with spray inside the culling bounds', t => {
  const { geometry } = kawazuSpray(course, at, { value: 0 }, { value: 0 });
  t.after(() => geometry.dispose());
  assert.equal(CREST - POOL, 6);
  const starts = geometry.getAttribute('position'), motion = geometry.getAttribute('motion');
  const ends = new Map([[CREST, 3.36], [3.36, 1.5], [1.5, POOL], [POOL, POOL]]);
  const stages = new Set<number>();
  for (let i = 0; i < starts.count; i++) {
    const y = starts.getY(i), time = motion.getW(i);
    const start = [...ends.keys()].find(value => Math.abs(y - value) < .001);
    assert.ok(start !== undefined && time > 0);
    stages.add(start);
    for (const ratio of [0, .5, 1]) {
      const elapsed = time * ratio;
      const pos = new Vector3(starts.getX(i) + motion.getX(i) * ratio,
        y + motion.getY(i) * elapsed - 4.905 * elapsed ** 2, starts.getZ(i) + motion.getZ(i) * ratio);
      if (ratio === 1) assert.ok(Math.abs(pos.y - ends.get(start)!) < .001);
      assert.ok(pos.x > 5.31 && geometry.boundingSphere!.containsPoint(pos), 'spray out of bounds at ' + i);
    }
  }
  assert.deepEqual(stages, new Set(ends.keys()));
});

test('Kawazu spray enters the pre-race compile once, already in the future block’s frame', async t => {
  const { Group, MeshStandardMaterial, Points } = await import('three');
  const { PeriodCity } = await import('../src/game/three/period-city');
  const { getPicture, setPicture } = await import('../src/game/three/graphics');
  const picture = getPicture();
  t.after(() => setPicture(picture));
  setPicture('real');
  const key = Math.floor(TOKIWA / layout.chunkLength);
  const origin = layout.chunks.get(key)?.[0] ?? { x: 0, z: 0 };
  const group = new Group(), material = new MeshStandardMaterial();
  const materials = { water: material, ajisai: material, granite: material, forecourt: material };
  const city = Object.assign(Object.create(PeriodCity.prototype), { layout, group, materials, chunks: new Map() }) as InstanceType<typeof PeriodCity>;
  assert.ok(city.preparePrintedFronts() && city.preparePrintedFronts());
  const effects = group.getObjectsByProperty('name', 'Kawazu Falls');
  assert.equal(effects.length, 1);
  const spray = effects[0]!;
  assert.ok(spray instanceof Points);
  assert.equal(spray.parent!.visible, false);
  assert.deepEqual(spray.position.toArray(), [at.x - origin.x, at.y, at.z - origin.z]);
  spray.geometry.dispose();
  material.dispose();
});
