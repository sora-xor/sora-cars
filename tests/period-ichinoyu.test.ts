import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { fixtureStation } from '../src/game/three/period-city/fixtures';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder, REAL_HOUSE_MOOD } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityPlantingClear, poseAt } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { siteBoard } from '../src/game/three/period-city/signs';

const drive = localArcadeCourse(0), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths);
const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: () => 31 });
const site = plan.landmarks.find(l => l.kind === 'ichinoyu')!, at = poseAt(course, site.p);
const s = Math.sin(at.heading), c = Math.cos(at.heading);
const local = (x: number, z: number) => ({
  x: s * (x - at.x) + c * (z - at.z),
  z: -c * (x - at.x) + s * (z - at.z) - at.width - site.clearance,
});

test('the reconstructed Ichinoyu reserves the right bank and a clear path up to its entrance', t => {
  const previous = arcadePeriodScenery(0).landmarks.find(l => l.kind === 'ichinoyu')!;
  assert.equal(previous.p, 1100);
  assert.equal(previous.approach, undefined);
  assert.equal(site.side, -1);
  assert.equal(site.p, 1095);
  const b = new CityMeshBuilder(0, 0), material = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => material.dispose());
  buildOpenGround(b, layout, site.p, site.p + 1);
  const meshes = b.finish();
  for (const [key, geom] of meshes) {
    t.after(() => geom.dispose());
    const pos = geom.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), point = local(x, z);
      const paving = key === 'stone' || key === 'ground' || key === 'pool';
      assert.ok(roadPlantingClear(course, x, z, paving ? .35 : 1.66), key + ' in the road');
      assert.ok(Math.abs(point.x) < site.length / 2 && point.z <= site.depth, key + ' outside reservation');
      assert.ok(Number.isFinite(pos.getY(i)));
    }
  }
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE)
    assert.ok(roadPlantingClear(course, b.flora[i + 1]!, b.flora[i + 3]!, 4));
  const walk = new Mesh(meshes.get('ground')!, material);
  for (const dp of [-2, -1, 0, 1, 2]) {
    const p: number = site.p + dp;
    const a = poseAt(course, p);
    assert.equal(fixtureStation(p, -1, [], plan.crossings, plan.landmarks), null);
    for (const d of [.56, 1.05, 1.8]) {
      const x = a.x - (a.width + d) * Math.cos(a.heading), z = a.z + (a.width + d) * Math.sin(a.heading);
      const h = new Raycaster(new Vector3(x, a.y + 2, z), new Vector3(0, -1, 0)).intersectObject(walk)[0]?.point.y;
      assert.ok(h !== undefined && h >= a.y && h <= a.y + (d < 1 ? .052 : .27));
      assert.ok(!periodCityPlantingClear(layout, x, z, .35));
    }
  }
});

test('Ichinoyu steps back above the corner lightbox and stands on a deep river wall', t => {
  const b = new CityMeshBuilder(0, 0);
  buildOpenGround(b, layout, site.p - 1, site.p);
  assert.equal(b.triangles, 0);
  const { pattern, print, window, shoji, shojiMood } = b;
  buildOpenGround(b, layout, site.p, site.p + 1);
  assert.deepEqual({ pattern: b.pattern, print: b.print, window: b.window, shoji: b.shoji, shojiMood: b.shojiMood },
    { pattern, print, window, shoji, shojiMood });
  const meshes = b.finish();
  for (const geometry of meshes.values()) t.after(() => geometry.dispose());
  const glass = meshes.get('glass')!.getAttribute('position');
  const windows = meshes.get('glass')!.getAttribute('cityWindow');
  const tiers = new Set<number>(), moods = new Set<number>();
  for (let i = 0; i < glass.count; i++) {
    const { x, z } = local(glass.getX(i), glass.getZ(i)), y = glass.getY(i) - at.y;
    if (z < 2.5) tiers.add(Math.floor(y / 3));
    if (y > 4) moods.add(Math.floor(windows.getY(i) / REAL_HOUSE_MOOD));
    if (x < -11 && z < 4) assert.ok(y < 6, 'lower corner by the bridge');
  }
  assert.deepEqual([...tiers].sort(), [0, 1, 2, 3]);
  assert.deepEqual([...moods].sort(), [1, 2]);
  const stone = meshes.get('stone')!.getAttribute('position');
  let end = 0;
  for (let i = 0; i < stone.count; i++) {
    const { x, z } = local(stone.getX(i), stone.getZ(i));
    if (x < -13.3 && stone.getY(i) < at.y - 8) end = Math.max(end, z);
  }
  assert.ok(end > 29);
  const signs = meshes.get('sign')!, uv = signs.getAttribute('uv'), pos = signs.getAttribute('position');
  const [u0, v0, u1, v1] = siteBoard('ichinoyuCorner');
  const letters: number[] = [];
  for (let i = 0; i < uv.count; i += 4) {
    if (uv.getX(i) < u0 || uv.getX(i) > u1 || uv.getY(i) < v0 - .00001 || uv.getY(i) > v1 + .00001) continue;
    assert.ok(local(pos.getX(i), pos.getZ(i)).x < -11);
    letters.push(pos.getY(i));
  }
  assert.equal(letters.length, 3);
  assert.ok(letters[0]! > letters[1]! && letters[1]! > letters[2]!);
});
