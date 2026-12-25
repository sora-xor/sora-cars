import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { mountainCourt, mountainHouse } from '../src/game/three/period-city/house-court';
import { courtFittings, fitCourt, fitShelf, fitShoin, isCourtFitting, type CourtFitting } from '../src/game/three/period-city/kumiko';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { Wayside } from '../src/game/three/period-city/wayside';
import { parkedSpots } from '../src/game/three/real/parked-spots';

async function part(name: CourtFitting) {
  const bytes = await readFile(new URL('../public/assets/models/kumiko/' + name + '.glb', import.meta.url));
  assert.ok(bytes.length < 145000);
  return decodeModel(new Uint8Array(bytes).buffer);
}

test('Kumiko retains open paths, recessed paper and space between shelf levels', async t => {
  let triangles = 0;
  for (const name of courtFittings) {
    const model = await part(name), material = new THREE.MeshBasicMaterial();
    t.after(() => { model.dispose(); material.dispose(); });
    const mesh = new THREE.Mesh(model, material), p = model.getAttribute('position'), index = model.index!;
    assert.ok(model.getAttribute('color') && model.getAttribute('_finish'));
    triangles += index.count / 3;
    const tri = new THREE.Triangle();
    for (let i = 0; i < index.count; i += 3) {
      tri.a.fromBufferAttribute(p, index.getX(i));
      tri.b.fromBufferAttribute(p, index.getX(i + 1));
      tri.c.fromBufferAttribute(p, index.getX(i + 2));
      assert.ok(tri.getArea() > 0, name + ' ' + i);
    }
    const face = (x: number, y: number) => new THREE.Raycaster(new THREE.Vector3(x, y, -1),
      new THREE.Vector3(0, 0, 1)).intersectObject(mesh)[0]?.point.z;
    if (name === 'yakuimon') {
      for (const x of [-.695, 0, .695]) {
        for (const y of [.12, .39, 1, 1.6, 2]) assert.equal(face(x, y), undefined);
        assert.ok(face(x, 2.26)! < -.06);
      }
      assert.ok(face(-.945, 1.03)! < -.255, 'post box');
      assert.ok(face(.944, 1.56)! < -.31, 'lantern');
    } else if (name === 'itabei') {
      assert.equal(face(0, 1.4), undefined);
      assert.ok(face(.089, 1.4)! < -.095);
    } else if (name === 'shoin') {
      assert.equal(face(0, 1.38), undefined);
      assert.ok(face(-1.047, 1.38)! < -.063);
      assert.ok(face(-.30, 1.012)! < -.15);
    } else {
      assert.equal(face(-.27, 1.251), undefined);
      assert.ok(face(-.236, .776)! < -.3);
      assert.ok(face(.469, .386)! < -.283);
    }
  }
  assert.ok(triangles < 9500);
});

for (const [track, region, p] of [[2, 'nikko', 85.4], [0, 'hakone', 165.4]] as const) {
  test('sliders and tea shelf follow the existing ground-floor openings in ' + region, async t => {
    const previous = getPicture();
    t.after(() => setPicture(previous));
    setPicture('real');
    const d = localArcadeCourse(track);
    const options = illustratedApproach(arcadePeriodScenery(track, d.roadRevision, d.periodWidths), track);
    const plan = createPeriodCityLayout({ length: d.finish, circuit: false, poses: courseDrawing(d) },
      { ...options, real: true, groundHeightAt: () => 0 });
    const target = plan.lots.find(l => mountainHouse(l) && Math.abs(l.p - p) < .2)!;
    assert.ok(target);
    const lot = { ...target, x: 0, yaw: 0, z: 0, base: 0, rise: 0 };
    assert.equal(mountainCourt(lot), region === 'nikko');
    assert.equal(mountainHouse({ ...lot, row: 2 }), false);
    assert.equal(mountainHouse({ ...lot, clearance: 2 }), false);
    const way = new Wayside({ ...plan, lots: [lot], landmarks: [] }, region, { value: .8 }, async name =>
      isCourtFitting(name) ? part(name) : new THREE.BufferGeometry());
    await way.ready;
    t.after(() => way.dispose());
    const build = () => {
      const b = new CityMeshBuilder(0, 0), group = new THREE.Group(), chunk = way.chunk(b)!;
      buildLot(b, lot, []);
      chunk.finish(group, 0, 80);
      for (const geo of b.finish().values()) geo.dispose();
      t.after(() => group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); }));
      return group;
    };
    const group = build(), gate = lot.width * .27;
    for (const name of courtFittings) {
      const model = group.getObjectByName('Wayside / ' + name) as THREE.InstancedMesh;
      if (region === 'hakone' && (name === 'yakuimon' || name === 'itabei')) {
        assert.equal(model, undefined);
        continue;
      }
      assert.ok(model?.isInstancedMesh && model.instanceColor && model.userData.sharedGeometry);
      assert.ok(name === 'itabei' ? model.count > 2 : model.count === 1);
      for (let i = 0; i < model.count; i++) {
        const m = new THREE.Matrix4();
        model.getMatrixAt(i, m);
        const centre = new THREE.Vector3().setFromMatrixPosition(m);
        const box = new THREE.Box3().setFromBufferAttribute(model.geometry.getAttribute('position') as THREE.BufferAttribute).applyMatrix4(m);
        assert.ok(Math.max(Math.abs(box.min.x), Math.abs(box.max.x)) < lot.width / 2 + .46);
        assert.ok(box.min.z > 1.55 - lot.clearance && box.max.z < 0);
        if (name === 'yakuimon') assert.ok(Math.abs(centre.x - gate) < .001);
        if (name === 'itabei') assert.ok(box.max.x < gate - .7 || box.min.x > gate + .7);
        if (name === 'shoin') assert.ok(Math.abs(centre.x - gate) < .04 && box.max.y < 2.65);
        if (name === 'chatansu') assert.ok(Math.abs(centre.x + lot.width * .18) < .001 && box.max.y < 2.65);
      }
    }
    if (region === 'nikko') {
      const yard = { ...plan, lots: [lot] };
      assert.equal(parkedSpots(yard).length, 0);
      assert.deepEqual(parkedSpots({ ...yard, lots: [{ ...lot, blockedForecourt: true }] }).map(s => s.kind), ['kei']);
    }
    const empty = new CityMeshBuilder(0, 0);
    assert.equal(fitCourt(empty, lot, gate, 2.1 - lot.clearance), false);
    assert.equal(fitShoin(empty, lot), false);
    assert.equal(fitShelf(empty, lot, -1.18, 1.18, .43, 2.24, -.19), false);
    setPicture('pixel');
    const simple = build();
    for (const name of courtFittings) assert.equal(simple.getObjectByName('Wayside / ' + name), undefined);
  });
}
