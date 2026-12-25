import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { PedestrianRails } from '../src/game/three/infrastructure';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { Wayside } from '../src/game/three/period-city/wayside';

test('illuminated signs follow the inn and roof frames and share a mesh across the opening street', async t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  setPicture('real');
  const drive = localArcadeCourse(0);
  const layout = createPeriodCityLayout({ length: drive.finish, circuit: false, poses: courseDrawing(drive) },
    { ...arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths), real: true, groundHeightAt: () => 0 });
  const released: string[] = [];
  const batch = new Wayside({ ...layout, landmarks: [] }, 'hakone', { value: 1 }, async name => {
    if (name !== 'onsen' && name !== 'ryokan') return new THREE.BufferGeometry();
    const file = new URL('../public/assets/models/senroku/' + name + '.glb', import.meta.url);
    const g = await decodeModel(new Uint8Array(await readFile(file)).buffer);
    g.addEventListener('dispose', () => released.push(name));
    return g;
  });
  const b = new CityMeshBuilder(-17, 73);
  assert.equal(batch.chunk(b), undefined);
  assert.equal(b.innSign, undefined);
  await batch.ready;
  const chunk = batch.chunk(b)!;
  const lots = layout.lots.filter(l => l.row === 1 && !l.roadFront && l.p >= 0 && l.p < 400);
  for (const lot of lots) buildLot(b, lot, []);
  const group = new THREE.Group();
  chunk.finish(group, 0, 400);
  for (const kind of ['onsen', 'ryokan']) {
    const mesh = group.getObjectByName('Wayside / ' + kind) as THREE.InstancedMesh;
    assert.ok(mesh?.isInstancedMesh && mesh.count >= 2, kind);
    assert.ok(mesh.geometry.index && mesh.geometry.index.count / 3 < 4500);
    const g = mesh.geometry, finish = g.getAttribute('_finish');
    assert.ok(Array.from({ length: finish.count }, (_, i) => finish.getZ(i)).some(v => v > 3.7));
    g.computeBoundingBox();
    const bounds = g.boundingBox!, matrix = new THREE.Matrix4();
    const anchors = new Set<number>();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      assert.ok(matrix.determinant() > .75);
      const world = new THREE.Vector3().setFromMatrixPosition(matrix).add(new THREE.Vector3(b.originX, 0, b.originZ));
      const owner = lots.find(l => {
        const pos = world.clone().sub(new THREE.Vector3(l.x,l.base,l.z)).applyAxisAngle(new THREE.Vector3(0,1,0),-l.yaw);
        return Math.abs(pos.z - (kind === 'onsen' ? 1.32 : 0)) < .002 &&
          Math.abs(pos.x - l.side * (l.width / 2 - (kind === 'onsen' ? 1.24 : .58))) < .002;
      });
      assert.ok(owner);
      if (kind === 'ryokan') {
        assert.equal(owner.typology, 'ryokan');
        assert.ok(-bounds.min.z * matrix.getMaxScaleOnAxis() < owner.clearance);
      } else {
        assert.equal(owner.district, 'onsen');
        assert.ok([...anchors].every(p => Math.abs(p - owner.p) >= 82));
      }
      anchors.add(owner.p);
    }
    mesh.dispose();
  }
  assert.deepEqual(released, []);
  batch.dispose();
  assert.deepEqual(released.sort(), ['onsen','ryokan']);
});

test('pipe rails and posts change enamel together at a district boundary and on refill', () => {
  const rails = new PedestrianRails(3, () => {});
  const paint = (i: number, district: string) =>
    rails.add(new THREE.Vector3(0,.7,5*i), new THREE.Vector3(0,.7,5*i+5), 0, false, district);
  const colour = (m: THREE.InstancedMesh, i: number) => {
    const c = new THREE.Color();
    m.getColorAt(i, c);
    return c;
  };
  rails.begin();
  paint(0,'town'); paint(1,'onsen'); paint(2,'kanda');
  rails.end();
  const pale = colour(rails.rails,0);
  assert.ok(pale.r > colour(rails.rails,1).r * 5);
  for (let i = 0; i < 6; i++) assert.deepEqual(colour(rails.posts,i), colour(rails.rails,i >> 1));
  rails.begin(); paint(0,'nikko'); paint(1,'office'); rails.end();
  assert.deepEqual(colour(rails.posts,2), pale);
  for (const m of [rails.rails, rails.posts]) { m.geometry.dispose(); m.dispose(); }
  rails.material.dispose();
});
