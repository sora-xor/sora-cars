import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { buildLot } from '../src/game/three/period-city/buildings';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { acrossGorge, hakoneGround } from '../src/game/three/period-city/hakone-ground';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { miyanoshita } from '../src/game/three/period-city/miyanoshita';
import { MIYA, MIYA_FORK, PLATFORM, stationLane } from '../src/game/three/period-city/miyanoshita-plan';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { yumotoGround } from '../src/game/three/period-city/yumoto-plan';
import { setTerrainRelief } from '../src/game/three/terrain';

const drive = localArcadeCourse(0), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = illustratedApproach(arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths), 0);
setTerrainRelief(plan.bankAt);
const field = hakoneGround(createArcadeGroundField(course.poses, (p, side) =>
  acrossGorge(plan.crossings, p) ? { flat: true, edge: 0 } : yumotoGround(p, side), 104), course);
const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: field.heightAt });
setTerrainRelief(null);

const at = poseAt(course, MIYA);
function position(x: number, y: number, z: number, a = at) {
  const c = Math.cos(a.heading), s = Math.sin(a.heading);
  return new Vector3(a.x + x * c + z * s, a.y + y, a.z - x * s + z * c);
}

test('Miyanoshita opens its two turns only on the local reconstruction and preserves both road widths', () => {
  assert.equal(at.p, 6000);
  assert.equal(at.width, 4);
  assert.equal(poseAt(course, 5600).width, 3.5);
  assert.equal(plan.districtAt(5775, -1), 'forest');
  assert.equal(plan.districtAt(5960, 1), 'onsen');
  assert.ok(!layout.lots.some(l => l.side === 1 && l.p > 5840 && l.p <= 6005));
  assert.ok(!layout.lots.some(l => l.side === -1 && l.p > 5905 && l.p < 5996));
  for (const [p, side, width] of [[MIYA, 1, 7], [MIYA_FORK, -1, 14]]) {
    assert.ok(plan.street?.approaches?.some(a => a.p === p && a.side === side && a.approach === width));
    assert.ok(!arcadePeriodScenery(0).street?.approaches?.some(a => a.p === p));
  }
  const b = new CityMeshBuilder(0, 0);
  miyanoshita(b, { ...layout, street: { ...layout.street, hakone1986: undefined } }, 5400, 6500);
  assert.equal(b.triangles, 0);
});

test('the small hotels behind the shops keep their wall signs below the roofline', () => {
  const inns = layout.lots.filter(l => l.character === 'miyanoshita' && l.row > 1 && l.typology === 'hotel');
  assert.ok(inns.length > 0);
  for (const lot of inns) {
    const b = new CityMeshBuilder(0, 0);
    buildLot(b, lot, []);
    const meshes = b.finish();
    try {
      const wall = meshes.get('wall'), signs = meshes.get('sign');
      assert.ok(wall && signs);
      wall.computeBoundingBox();
      signs.computeBoundingBox();
      assert.ok(signs.boundingBox!.max.y < wall.boundingBox!.max.y, 'rooftop ad at ' + lot.p);
    } finally {
      for (const mesh of meshes.values()) mesh.dispose();
    }
  }
});

test('station, shopfronts and fork keep all plants, eaves and signs off Route 1 and stream once each', t => {
  const all = new CityMeshBuilder(0, 0), parts = new CityMeshBuilder(0, 0);
  miyanoshita(all, layout, 5800, 6500);
  const cuts = [5800, 5848, 5889, 5928, 5941, 5959, 5974, 5989, MIYA, MIYA + .1, MIYA_FORK, 6500];
  for (let i = 1; i < cuts.length; i++) miyanoshita(parts, layout, cuts[i - 1]!, cuts[i]!);
  assert.deepEqual(parts.flora, all.flora);
  assert.deepEqual(parts.wallLamps, all.wallLamps);
  for (let i = 0; i < all.flora.length; i += FLORA_STRIDE) {
    const kind = all.flora[i], x = all.flora[i + 1]!, z = all.flora[i + 3]!;
    assert.ok(roadPlantingClear(course, x, z, kind === FLORA_KIND.bush ? 1 : 4), 'root at ' + x + ', ' + z);
  }
  const shapes = all.finish(), split = parts.finish();
  t.after(() => { for (const shape of [...shapes.values(), ...split.values()]) shape.dispose(); });
  for (const [name, shape] of shapes) {
    const pos = shape.getAttribute('position');
    assert.deepEqual(pos.array, split.get(name)!.getAttribute('position').array);
    assert.ok(pos.array.every(Number.isFinite));
    for (let i = 0; i < pos.count; i++) assert.ok(roadPlantingClear(course, pos.getX(i), pos.getZ(i), .1),
      name + ' over asphalt at ' + pos.getX(i) + ', ' + pos.getZ(i));
  }
});

test('a continuous clear path rises around the station elbow and reaches both platforms', t => {
  const b = new CityMeshBuilder(0, 0), material = new MeshBasicMaterial({ side: DoubleSide });
  miyanoshita(b, layout, 5800, 6500);
  const shapes = b.finish();
  t.after(() => { material.dispose(); for (const shape of shapes.values()) shape.dispose(); });
  const solids = [...shapes].filter(([key]) => !['ground', 'pool', 'lamp'].includes(key))
    .map(([, shape]) => new Mesh(shape, material));
  const path = new Mesh(shapes.get('ground')!, material);
  const down = new Vector3(0, -1, 0);
  function clear(v: Vector3, name: string) {
    const ray = new Raycaster(v.clone().add(new Vector3(0, 2.9, 0)), down, 0, 3.2);
    const hit = ray.intersectObject(path)[0];
    assert.ok(hit && Math.abs(hit.point.y - v.y) < .15, 'missing road at ' + name);
    const ground = field.heightAt(v.x, v.z);
    assert.ok(ground !== null && ground < hit.point.y, 'soil through ' + name + ' at ' + ground);
    ray.far = hit.distance - .07;
    assert.equal(ray.intersectObjects(solids).length, 0, 'blocked ' + name);
  }
  for (const d of [-1.15, 0, 1.15]) {
    for (let x = 4.6; x < 8; x += .5) clear(position(x, (x - 4.36) * .038, d), 'mouth ' + x);
    for (let i = 0; i <= 16; i++) {
      const t = Math.PI * i / 32;
      clear(position(8 + Math.sin(t) * (6 + d), .14 + .028 * i, -6 + Math.cos(t) * (6 + d)), 'elbow ' + i);
    }
    for (let z = -11; z >= -124; z -= 2) {
      const lane = stationLane(z);
      clear(position(lane.x + d, lane.y, z), 'access ' + d + ', ' + z);
    }
    const junction = poseAt(course, MIYA_FORK);
    for (let i = 0; i < 12; i++) clear(position(-11 - 4 * i + .5 * d, .04 + i * .12,
      2.6 + i * 2.4 + d * .866, junction), 'Route 138 ' + i);
  }
  for (const x of [39.4, 51.5]) for (const z of [-74, -88, -104]) {
    const hit = new Raycaster(position(x, PLATFORM + .4, z), down, 0, .5).intersectObjects(solids)[0];
    assert.ok(hit && Math.abs(hit.point.y - at.y - PLATFORM) < .04, 'unlevel platform');
  }
});
