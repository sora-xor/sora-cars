import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { setPicture } from '../src/game/three/graphics';
import { arasawa } from '../src/game/three/period-city/arasawa';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { acrossGorge } from '../src/game/three/period-city/hakone-ground';
import { kiyotakiRoad } from '../src/game/three/period-city/kiyotaki-road';
import { CARVER, KIYOTAKI_SHRINE, PUMP_DRIVE, SHIROGAKE, SHRINE_WALK } from '../src/game/three/period-city/kiyotaki-sites';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityPlantingClear, poseAt } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { parkedSpots } from '../src/game/three/real/parked-spots';
import { setTerrainRelief } from '../src/game/three/terrain';

const drive = localArcadeCourse(2);
const course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = arcadePeriodScenery(2, drive.roadRevision, drive.periodWidths);
setTerrainRelief(plan.bankAt);
const field = createArcadeGroundField(course.poses, p =>
  acrossGorge(plan.crossings, p) ? { flat: true, edge: 0 } : { flat: false, edge: Infinity });
setTerrainRelief(null);
const make = (real: boolean) => createPeriodCityLayout(course, { ...plan, groundHeightAt: field.heightAt, real });
const layout = make(true);

test('the Hanaishi workshop replaces only its plot and all four pump drives stay open', () => {
  const other = make(false);
  const downstream = (city: typeof layout) => city.lots.filter(l => l.p > CARVER + 45).map(l => [l.id, l.typology]);
  assert.deepEqual(downstream(layout), downstream(other));
  const at = poseAt(course, CARVER), d = at.width + 7;
  assert.ok(!periodCityPlantingClear(layout, at.x - d * Math.cos(at.heading), at.z + d * Math.sin(at.heading), 1));
  const petrol = layout.lots.filter(l => l.nikkoPumps), parked = parkedSpots(layout);
  assert.equal(petrol.length, 4);
  assert.ok(!other.lots.some(l => l.nikkoPumps));
  assert.deepEqual(other.street.approaches, plan.street?.approaches);
  assert.ok(layout.street.approaches?.includes(SHRINE_WALK));
  for (const lot of petrol) {
    assert.ok(layout.street.approaches?.some(a => a.p === lot.p && a.side === lot.side && a.approach === PUMP_DRIVE));
    for (const car of parked.filter(car => car.p === lot.p)) {
      const z = (car.x - lot.x) * Math.sin(lot.yaw) + (car.z - lot.z) * Math.cos(lot.yaw);
      assert.ok(z > 2.3 && z < lot.depth / 2);
      assert.ok(Math.abs(car.y - lot.base - lot.rise - .102) < 1e-5);
    }
  }
});

test('late groves and landmarks belong to one streaming chunk and stay off the racing surface', () => {
  setPicture('real');
  const sample = (from: number, to: number, summer = false) => {
    const b = new CityMeshBuilder(0, 0);
    kiyotakiRoad(b, { ...layout, course: { ...course, storySummer: summer } }, from, to);
    const plants: string[] = [];
    let bloom = 0;
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      assert.ok(roadPlantingClear(course, b.flora[i + 1]!, b.flora[i + 3]!, 1));
      if (b.flora[i] === FLORA_KIND.sakura) bloom++;
      plants.push(b.flora.slice(i, i + FLORA_STRIDE).join(','));
    }
    for (const [key, geo] of b.finish()) {
      const v = geo.getAttribute('position');
      for (let i = 0; i < v.count; i++)
        assert.ok(roadPlantingClear(course, v.getX(i), v.getZ(i), .24), key + ' near ' + from);
      geo.dispose();
    }
    return { plants, bloom, triangles: b.triangles };
  };
  const all = sample(2600, 5420);
  const cuts = [2600, CARVER, 4080, 4674, 4901, SHIROGAKE, 5184, KIYOTAKI_SHRINE, 5420];
  const chunks = cuts.slice(1).map((to, i) => sample(cuts[i]!, to));
  assert.equal(chunks.reduce((n, c) => n + c.triangles, 0), all.triangles);
  assert.deepEqual(chunks.flatMap(c => c.plants).sort(), all.plants.sort());
  assert.ok(all.bloom > 45 && all.plants.length < 3500);
  assert.equal(sample(4000, 5420, true).bloom, 0);
});

test('only Real on the local alignment adds the cliff and the approach', () => {
  for (const picture of ['clean', 'pixel', 'real'] as const) {
    setPicture(picture);
    for (const local of [true, false]) {
      const b = new CityMeshBuilder(0, 0);
      buildOpenGround(b, local ? layout : { ...layout, street: { ...layout.street, nikkoStations: undefined } }, 5000, 5300);
      assert.equal(b.triangles > 8000, local && picture === 'real');
      for (const g of b.finish().values()) g.dispose();
    }
  }
});

test('the Arasawa banks tie both sides of the gorge into the hillside above the rapids', () => {
  setPicture('real');
  const crossing = layout.crossings.find(c => c.p === 4567)!;
  const at = poseAt(course, crossing.p), b = new CityMeshBuilder(at.x, at.z);
  arasawa(b, layout, crossing);
  const geometry = b.finish(), material = new MeshBasicMaterial({ side: DoubleSide });
  const bank = (['granite', 'ground', 'stone'] as const).map(key => new Mesh(geometry.get(key)!, material));
  const c = Math.cos(at.heading), s = Math.sin(at.heading);
  const v = (x: number, y: number, z: number) => new Vector3(x * c + z * s, at.y + y, z * c - x * s);
  assert.ok(geometry.has('water') && geometry.has('metal') && geometry.has('lamp'));
  for (const x of [-75, -55, -37, -29, -18, 33, 45, 58, 68]) for (const end of [-1, 1]) {
    const foot = v(x, 0, end * 29), y = field.heightAt(foot.x + at.x, foot.z + at.z);
    assert.notEqual(y, null);
    const ray = new Raycaster(v(x, 45, end * 24), new Vector3(0, -1, 0));
    const hit = ray.intersectObjects(bank, false)[0];
    assert.ok(hit && hit.point.y > y! - 1.5, 'open cut at ' + [x, end]);
  }
  assert.ok(b.triangles < 12000);
  for (const g of geometry.values()) g.dispose();
  material.dispose();
});
