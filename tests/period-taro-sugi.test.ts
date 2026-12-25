import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { floraTreeMeshes } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, poseAt } from '../src/game/three/period-city/layout';
import { clearRoadFlora, roadPlantingClear } from '../src/game/three/period-city/planting';
import { taroSugi } from '../src/game/three/period-city/taro-sugi';

const drive = localArcadeCourse(2), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = arcadePeriodScenery(2, drive.roadRevision, drive.periodWidths);
const cedar = plan.landmarks.find(l => l.kind === 'taro-sugi')!, a = poseAt(course, cedar.p);

test('Tarō-sugi retains its 43 m crown at the narrow bend and all low growth stays off Route 120', t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  setPicture('real');
  assert.equal(a.width * 2, 5.7);
  const b = new CityMeshBuilder(a.x, a.z);
  taroSugi(b, course, cedar);
  const count = b.flora.length;
  clearRoadFlora(course, b);
  assert.equal(b.flora.length, count);
  const trees = floraTreeMeshes(b.flora), matrix = new Matrix4(), vertex = new Vector3();
  t.after(() => { for (const tree of trees) tree.dispose(); });
  assert.equal(trees.length, 2);
  for (const tree of trees) {
    assert.equal(tree.count, 1);
    assert.match(tree.name, /sugi/);
    tree.getMatrixAt(0, matrix);
    const vertices = tree.geometry.getAttribute('position');
    let lowest = Infinity, highest = -Infinity;
    for (let i = 0; i < vertices.count; i++) {
      vertex.fromBufferAttribute(vertices, i).applyMatrix4(matrix);
      const h = vertex.y - a.y - .37;
      if (h < 8) assert.ok(roadPlantingClear(course, vertex.x + a.x, vertex.z + a.z, 1.7));
      lowest = Math.min(h, lowest);
      highest = Math.max(h, highest);
    }
    if (tree.name.endsWith('crown')) {
      assert.ok(lowest > 8);
      assert.ok(Math.abs(highest - 43) < .1);
    }
  }
  for (const g of b.finish().values()) {
    const vertices = g.getAttribute('position');
    for (let i = 0; i < vertices.count; i++)
      assert.ok(roadPlantingClear(course, vertices.getX(i) + a.x, vertices.getZ(i) + a.z, 1.7));
    g.dispose();
  }
});

test('Jinjaōdō has a clear flight of steps through the stone torii to the offering box', t => {
  const b = new CityMeshBuilder(0, 0), material = new MeshBasicMaterial({ side: DoubleSide });
  taroSugi(b, course, cedar);
  const parts = [...b.finish().values()].map(g => new Mesh(g, material));
  t.after(() => { material.dispose(); for (const m of parts) m.geometry.dispose(); });
  const down = new Vector3(0, -1, 0);
  for (const x of [4.4, 5.1, 5.8]) {
    let floor = 0;
    for (let i = 0; i <= 30; i++) {
      const z = a.width + 2.22 + i * .1;
      const point = new Vector3(a.x + x * Math.sin(a.heading) - z * Math.cos(a.heading),
        a.y + floor + 2, a.z + x * Math.cos(a.heading) + z * Math.sin(a.heading));
      const hit = new Raycaster(point, down, 0, 2.02).intersectObjects(parts)[0];
      assert.ok(hit && hit.distance >= 1.84, 'gap or obstruction at ' + [x, z]);
      floor = hit.point.y - a.y;
    }
    assert.ok(floor > 1);
  }
});
