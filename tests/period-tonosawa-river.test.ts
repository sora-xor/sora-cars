import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { acrossGorge, hakoneGround } from '../src/game/three/period-city/hakone-ground';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { TAMANOO, tonosawaReaches, type Shore } from '../src/game/three/period-city/tonosawa-plan';
import { tonosawaRiver } from '../src/game/three/period-city/tonosawa-river';
import { yumotoGround } from '../src/game/three/period-city/yumoto-plan';
import { setTerrainRelief } from '../src/game/three/terrain';

const drive = localArcadeCourse(0), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = illustratedApproach(arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths), 0);
const bridge = poseAt(course, TAMANOO), chitose = poseAt(course, 970);
const path = tonosawaReaches(bridge, chitose);
setTerrainRelief(plan.bankAt);
const field = hakoneGround(createArcadeGroundField(course.poses, (p, side) =>
  acrossGorge(plan.crossings, p)
    ? { flat: true, edge: 0 } : yumotoGround(p, side), 104), course);
const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: field.heightAt });
function world(x: number, z: number, at = bridge) {
  const c = Math.cos(at.heading), s = Math.sin(at.heading);
  return [at.x + c * x + s * z, at.z - s * x + c * z] as const;
}

test('the river joins Chitose and flows under Tamanoo without folds or soil in the channel', () => {
  assert.deepEqual(arcadePeriodScenery(0).crossings.map(c => c.p), [490, 970]);
  assert.deepEqual(plan.crossings.map(c => c.p), [490, 970, 1072, 2650]);
  const first = path[0]!;
  for (const bank of [1, 2] as const) {
    const [x, z] = world(first[bank][0], first[bank][1]);
    const [u, v] = world(10, bank === 1 ? 8 : -9, chitose);
    assert.ok(Math.hypot(x - u, z - v, bridge.y + first[3] - chitose.y + 7) < .00001);
  }
  const cross = (a: Shore, b: Shore, c: Shore) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 1; i < path.length; i++) {
    const [p, a, b, h] = path[i - 1]!, [, c, d, k] = path[i]!;
    assert.ok(h <= k);
    for (const side of [a, b]) assert.ok(cross(c, d, side) < 0, 'fold near ' + p);
    for (const side of [c, d]) assert.ok(cross(a, b, side) > 0, 'fold near ' + p);
    for (let u = 0; u <= 12; u++) for (let v = 0; v <= 12; v++) {
      const coord = (j: 0 | 1) => ((a[j] * (12 - u) + b[j] * u) * (12 - v) + (c[j] * (12 - u) + d[j] * u) * v) / 144;
      const [x, z] = world(coord(0), coord(1));
      assert.equal(field.heightAt(x, z), null, 'earth in the river at ' + p);
      if (p !== 1067) assert.ok(roadPlantingClear(course, x, z, .1), 'water under an unbridged road at ' + p);
    }
  }
});

test('Fukuzumirō stands on a level terrace behind the climbing road', () => {
  const at = poseAt(course, 1004);
  for (let along = -12; along <= 40; along += 2) for (let d = 21; d <= (along < 9.5 ? 33 : 39); d += 2) {
    const h = field.heightAt(...world(at.width + d, along, at));
    assert.ok(h !== null && Math.abs(h - at.y + .21) < .001, 'garden at ' + along + ', ' + d + ' height ' + h);
  }
});

test('Tamanoo carries the full rising carriageway above a clear arch with both banks closed at the abutments', t => {
  const b = new CityMeshBuilder(0, 0);
  buildOpenGround(b, layout, 1072, 1073);
  tonosawaRiver(b, layout, 1055, 1082);
  const shapes = b.finish(), material = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => { material.dispose(); for (const geometry of shapes.values()) geometry.dispose(); });
  const deck = new Mesh(shapes.get('stone')!, material), water = new Mesh(shapes.get('water')!, material);
  const parapet = new Mesh(shapes.get('floodlit')!, material);
  for (let dp = -12.9; dp <= 12.9; dp += .3) {
    const at = poseAt(course, TAMANOO + dp);
    assert.equal(at.width, 4);
    for (let d = -4; d <= 4; d++) {
      const [x, z] = world(d, 0, at);
      const ray = new Raycaster(new Vector3(x, at.y + 2, z), new Vector3(0, -1, 0));
      const y = ray.intersectObject(deck)[0]?.point.y;
      assert.ok(y !== undefined && y < at.y && y > at.y - .5, 'deck elevation at ' + dp + ', ' + d);
      assert.equal(ray.intersectObject(parapet).length, 0);
      if (Math.abs(dp) < 9.6) {
        const channel = new Raycaster(new Vector3(x, at.y - 6, z), new Vector3(0, -1, 0));
        assert.equal(channel.intersectObject(deck).length, 0);
        assert.ok(Math.abs(channel.intersectObject(water)[0]!.point.y - bridge.y + 8.8) < .001);
      }
    }
  }
  // Through the central roundel a passenger sees the river. A little
  // farther along, the concrete and its short side wall must be solid.
  for (const sign of [-1, 1]) {
    const [x, z] = world(0, 0), [u, v] = world(sign, 0);
    for (const along of [0, .22, .65]) {
      const [wx, wz] = world(0, along);
      const ray = new Raycaster(new Vector3(wx, bridge.y + .76, wz), new Vector3(u - x, 0, v - z), 0, 6);
      assert.equal(ray.intersectObject(parapet).length > 0, along === .22);
    }
    const [wx, wz] = world(sign * 5.55, -.5);
    const ray = new Raycaster(new Vector3(wx, bridge.y + .76, wz), new Vector3(Math.sin(bridge.heading),
      0, Math.cos(bridge.heading)), 0, .3);
    assert.ok(ray.intersectObject(parapet).length > 0);
  }
  for (const sign of [-1, 1]) for (let d = -6.5; d < 6.5; d += .025) {
    const [x, z] = world(d, 0), [u, v] = world(d, sign * 16);
    const ray = new Raycaster(new Vector3(x, bridge.y - 7, z), new Vector3(u - x, 0, v - z).normalize(), 0, 15);
    assert.ok(ray.intersectObject(deck).length, 'open bank at ' + d);
  }
});

test('streaming the bends preserves every river strip and keeps the trees clear of the road', t => {
  const full = new CityMeshBuilder(0, 0), split = new CityMeshBuilder(0, 0);
  tonosawaRiver(full, layout, 970, 1520);
  const ends = [970, 971, 1001, 1067, 1072, 1148, 1159, 1212, 1290, 1349, 1401, 1520];
  for (let i = 1; i < ends.length; i++) tonosawaRiver(split, layout, ends[i - 1]!, ends[i]!);
  assert.deepEqual(split.flora, full.flora);
  assert.ok(full.flora.length > 300 * FLORA_STRIDE);
  for (let i = 0; i < full.flora.length; i += FLORA_STRIDE) {
    const kind = full.flora[i], x = full.flora[i + 1]!, z = full.flora[i + 3]!;
    assert.ok(roadPlantingClear(course, x, z, kind === FLORA_KIND.bush || kind === FLORA_KIND.susuki ? 1 : 4));
  }
  const a = full.finish(), b = split.finish();
  t.after(() => { for (const geometry of [...a.values(), ...b.values()]) geometry.dispose(); });
  assert.equal(a.get('water')!.getAttribute('position').count, (path.length - 1) * 4);
  for (const [kind, mesh] of a)
    assert.deepEqual(mesh.getAttribute('position').array, b.get(kind)!.getAttribute('position').array);
});
