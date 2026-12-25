import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { fixtureStation } from '../src/game/three/period-city/fixtures';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder, type Vec3 } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityPlantingClear, poseAt } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach, riverside } from '../src/game/three/period-city/riverside';
import { streetCrossings } from '../src/game/three/period-city/street';
import { yumotoGround } from '../src/game/three/period-city/yumoto-plan';
import { riverSection } from '../src/game/three/period-city/yumoto-river';

const drive = localArcadeCourse(0), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const base = arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths), plan = illustratedApproach(base, 0);
const field = createArcadeGroundField(course.poses, (p, side) =>
  plan.crossings.some(c => Math.abs(p - c.p) < (c.half ?? 12) + 3.5) ? { flat: true, edge: 0 } : yumotoGround(p, side), 104);
const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: field.heightAt });

test('the Hayakawa flows left of the start, behind the shops and into the Asahi channel without folded banks', () => {
  const area = (a: Vec3, b: Vec3, v: Vec3) => (v[2] - a[2]) * (b[0] - a[0]) - (v[0] - a[0]) * (b[2] - a[2]);
  assert.deepEqual(plan.landmarks, base.landmarks);
  assert.ok(layout.lots.some(l => l.side === 1 && l.p > 32 && l.p < 55));
  assert.ok(!layout.lots.some(l => l.side === 1 && l.p < 30));
  assert.ok(riverSection(course, 270).offset > 3 * riverSection(course, 0).offset);
  for (let p = -100; p < 435; p += 5) {
    const a = riverSection(course, p), b = riverSection(course, p + 5);
    for (const i of [0, 1]) {
      assert.ok(area(a.water(0), a.water(1), b.water(i)) > 0 && area(b.water(0), b.water(1), a.water(i)) < 0, 'fold at ' + p);
      assert.ok(a.water(i)[1] < b.water(i)[1]);
    }
    for (let i = 1; i < 20; i++) {
      const [x, y, z] = a.water(i / 20), height = field.heightAt(x, z);
      assert.ok(height === null || height < y, 'terrain in the river at ' + p);
    }
  }
  const at = poseAt(course, 435), seam = riverSection(course, 435);
  for (const i of [0, 1]) {
    const width = at.width + 18 + 40 * i;
    const [x, y, z] = seam.water(i);
    assert.ok(Math.hypot(x - at.x - width * Math.cos(at.heading), z - at.z + width * Math.sin(at.heading), y - at.y + 7) < .0001);
  }
});

test('Ajisai footbridge and bus stand have clear approaches and no crossing, trees or street poles through them', () => {
  const sites = layout.landmarks.filter(l => l.kind === 'yumoto-bus' || l.kind === 'ajisai-bridge');
  assert.equal(sites.length, 2);
  for (const site of sites) {
    assert.equal(site.side, 1);
    assert.ok(streetCrossings(layout).every(p => Math.abs(p + 2 - site.p) > site.approach! / 2 + 2));
    for (let dp = -site.approach! / 2 + .25; dp < site.approach! / 2; dp += 1.5) {
      const p = site.p + dp, at = poseAt(course, p);
      assert.equal(fixtureStation(p, 1, [], plan.crossings, layout.landmarks), null);
      for (let d = 1; d < site.clearance + 10; d += 2) {
        assert.ok(!periodCityPlantingClear(layout, at.x + (at.width + d) * Math.cos(at.heading),
          at.z - (at.width + d) * Math.sin(at.heading), .8));
      }
    }
  }
});

test('the footbridge crosses the open channel on foot, with the hotel beyond the opposite bank', t => {
  const b = new CityMeshBuilder(0, 0), at = poseAt(course, 10);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => material.dispose());
  buildOpenGround(b, layout, 9, 10);
  assert.equal(b.triangles, 0);
  buildOpenGround(b, layout, 10, 11);
  riverside(b, layout, -100, 435);
  const shapes = b.finish();
  for (const geometry of shapes.values()) t.after(() => geometry.dispose());
  const deck = new Mesh(shapes.get('stone')!, material), stream = new Mesh(shapes.get('water')!, material);
  const roof = shapes.get('roof')!.getAttribute('position');
  for (let i = 0; i < roof.count; i++) assert.ok(roof.getX(i) > 93, 'hotel on the wrong bank');
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    const x = b.flora[i + 1]!, z = b.flora[i + 3]!;
    assert.ok(roadPlantingClear(course, x, z, b.flora[i] === FLORA_KIND.bush ? 1 : 4));
  }
  for (const dx of [-1.2, 0, 1.2]) for (let d = 6; d < 96; d++) {
    const ray = new Raycaster(new Vector3(at.x + d * Math.cos(at.heading) - dx * Math.sin(at.heading), 4,
      at.z - d * Math.sin(at.heading) - dx * Math.cos(at.heading)), new Vector3(0, -1, 0));
    const h = ray.intersectObject(deck)[0]?.point.y;
    assert.ok(h !== undefined && Math.abs(h - at.y) < .16, 'interrupted path at ' + d);
    if (d > 32 && d < 92) assert.ok((ray.intersectObject(stream)[0]?.point.y ?? 0) < h - 6);
  }
  const path = new Mesh(shapes.get('ground')!, material);
  const landing = new Vector3(at.x + 96 * Math.cos(at.heading), 1, at.z - 96 * Math.sin(at.heading));
  const lobby = new Vector3(144 - 40 * Math.cos(1.03) - 5 * Math.sin(1.03), 1,
    -18 + 40 * Math.sin(1.03) - 5 * Math.cos(1.03));
  let last = at.y + .102;
  for (let i = 0; i <= 48; i++) {
    const here = landing.clone().lerp(lobby, i / 48);
    const hits = new Raycaster(here, new Vector3(0, -1, 0)).intersectObject(path);
    const top = hits[0]?.point.y;
    assert.ok(top !== undefined && top >= last - .01 && top < last + .02, 'uneven terrace at ' + i);
    last = top;
  }
  assert.ok(last > .2);
});

test('the river and trees are identical across arbitrary chunk boundaries', t => {
  const all = new CityMeshBuilder(0, 0), split = new CityMeshBuilder(0, 0);
  riverside(all, layout, -100, 436);
  const boundaries = [-100, -43, 0, 65, 222, 399, 435, 436];
  for (let j = 1; j < boundaries.length; j++) riverside(split, layout, boundaries[j - 1]!, boundaries[j]!);
  assert.deepEqual(split.flora, all.flora);
  assert.equal(split.triangles, all.triangles);
  const full = all.finish(), partial = split.finish();
  for (const g of [...full.values(), ...partial.values()]) t.after(() => g.dispose());
  assert.equal(full.get('water')!.getAttribute('position').count, 107 * 4);
  for (const [key, mesh] of full)
    assert.deepEqual(mesh.getAttribute('position').array, partial.get(key)!.getAttribute('position').array);
});

test('the covered boarding island and parked bus fit between the kerb and the river wall', t => {
  const site = layout.landmarks.find(l => l.kind === 'yumoto-bus')!;
  const b = new CityMeshBuilder(0, 0), at = poseAt(course, site.p);
  buildOpenGround(b, layout, site.p, site.p + 1);
  const geometry = b.finish();
  for (const [kind, shape] of geometry) {
    t.after(() => shape.dispose());
    const pos = shape.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      assert.ok(roadPlantingClear(course, x, z, 1.35), kind + ' spills into Route 1');
      assert.ok((x - at.x) * Math.cos(at.heading) - (z - at.z) * Math.sin(at.heading) < at.width + 17);
    }
  }
  const material = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => material.dispose());
  const island = new Mesh(geometry.get('stone')!, material), shelters = new Mesh(geometry.get('metal')!, material);
  for (const x of [-.68, 4.44]) for (const d of [10.57, 11.35, 12.18]) {
    const ray = new Raycaster(new Vector3(at.x + d * Math.cos(at.heading) - x * Math.sin(at.heading), at.y + 2.1,
      at.z - d * Math.sin(at.heading) - x * Math.cos(at.heading)), new Vector3(0, -1, 0));
    const y = ray.intersectObject(island)[0]?.point.y;
    assert.ok(y !== undefined && Math.abs(y - at.y - .19) < .001);
    assert.equal(ray.intersectObject(shelters).length, 0, 'both doors have room to board');
  }
});
