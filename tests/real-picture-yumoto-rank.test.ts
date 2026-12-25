import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { Wayside } from '../src/game/three/period-city/wayside';
import { yumotoStation } from '../src/game/three/period-city/yumoto-station';

function stationLayout() {
  const drive = localArcadeCourse(0);
  const course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
  const plan = arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths);
  return createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: () => 0 });
}

test('Yumoto shares the night fleet and phone glass, turns both entrances to the road and keeps the loading island open', async t => {
  const picture = getPicture();
  setPicture('real');
  t.after(() => setPicture(picture));
  const layout = stationLayout();
  const site = layout.landmarks.find(l => l.kind === 'yumoto-station')!;
  const at = poseAt(layout.course, site.p);
  const releases: string[] = [];
  const wayside = new Wayside(layout, 'hakone', { value: 1 }, async name => {
    if (name !== 'yoru' && name !== 'denwa') return new THREE.BufferGeometry();
    const bytes = await readFile(new URL('../public/assets/models/yakou/' + name + '.glb', import.meta.url));
    const geo = await decodeModel(Uint8Array.from(bytes).buffer);
    geo.addEventListener('dispose', () => releases.push(name));
    return geo;
  });
  const b = new CityMeshBuilder(-19, 65);
  assert.equal(wayside.chunk(b), undefined);
  await wayside.ready;
  const chunk = wayside.chunk(b)!;
  const group = new THREE.Group();
  yumotoStation(b, layout.course, site);
  chunk.finish(group, 0, layout.chunkLength);
  const vertical = new THREE.Vector3(0, 1, 0);
  for (const key of ['yoru', 'denwa']) {
    const cab = key === 'yoru';
    const mesh = group.getObjectByName('Wayside / ' + key) as THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material[]>;
    assert.ok(mesh?.isInstancedMesh);
    assert.equal(mesh.count, cab ? 4 : 2);
    const [body, panes] = mesh.material;
    assert.ok(!body!.transparent && panes!.transparent && !panes!.depthWrite);
    panes!.addEventListener('dispose', () => releases.push(key + '-glass'));
    const g = mesh.geometry;
    const f = g.getAttribute('_finish');
    assert.equal(g.groups.length, 2);
    let peak = 0;
    for (const { start, count, materialIndex } of g.groups) {
      assert.ok(count > 0);
      for (let i = start; i < start + count; i++) {
        const j = g.index!.getX(i);
        assert.equal(f.getX(j) < 0 && f.getY(j) < 0, materialIndex === 1);
        peak = Math.max(peak, f.getZ(j));
      }
    }
    assert.ok(peak > 3);
    g.computeBoundingBox();
    const box = g.boundingBox!;
    assert.ok(Math.abs(box.min.y) < .005 && box.max.y < (cab ? 1.7 : 2.65));
    const matrix = new THREE.Matrix4();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      assert.ok(Math.abs(matrix.determinant() - 1) < 1e-5);
      const position = new THREE.Vector3().setFromMatrixPosition(matrix)
        .add(new THREE.Vector3(b.originX - at.x, -at.y - .2, b.originZ - at.z))
        .applyAxisAngle(vertical, Math.PI / 2 - at.heading);
      position.z -= at.width;
      const front = new THREE.Vector3(0,0,1).transformDirection(matrix).applyAxisAngle(vertical, Math.PI / 2 - at.heading);
      if (cab) {
        position.sub(new THREE.Vector3(-2,0,13.9)).applyAxisAngle(vertical, Math.PI / 2 - .2);
        front.applyAxisAngle(vertical, Math.PI / 2 - .2);
        assert.ok(front.z > .999);
        assert.ok(position.x + box.max.x < 2.94 && position.x + box.min.x > .19);
        assert.ok(Math.abs(position.z + 6.7 + i * 5.7) < .01);
        assert.ok(box.max.z - box.min.z < 4.5);
      } else {
        assert.ok(front.z < -.999);
        assert.ok(Math.abs(position.x + 31.6 - i * 8) < .01);
        assert.ok(position.z - box.max.z > 4.12 && position.z - box.min.z < 5.6);
        assert.ok(Math.abs(position.y - .07) < .01);
      }
    }
    mesh.dispose();
  }
  wayside.dispose();
  assert.deepEqual(releases.sort(), ['denwa','denwa-glass','yoru','yoru-glass']);
});

test('a damaged station asset is released and leaves the procedural taxi rank available', async t => {
  const layout = stationLayout();
  const warn = t.mock.method(console, 'warn', () => {});
  let released = false;
  const wayside = new Wayside(layout, 'hakone', { value: 1 }, async name => {
    const g = new THREE.BufferGeometry();
    if (name === 'yoru') g.addEventListener('dispose', () => { released = true; });
    return g;
  });
  t.after(() => wayside.dispose());
  await wayside.ready;
  const b = new CityMeshBuilder(0, 0);
  assert.ok(wayside.chunk(b));
  assert.ok(released && warn.mock.calls.some(call => call.arguments[1] === 'yoru'));
  assert.equal(b.eveningCab, undefined);
  assert.equal(b.callBox, undefined);
});
