import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { stockBuild } from '../src/game/car-builds';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { createPeriodCar } from '../src/game/three/period-cars/model';
import { PART, bodyFrame } from '../src/game/three/period-cars/shell';
import { engineGrille, loadLouvres } from '../src/game/three/real/car-louvres';

test('Kakeru grilles follow the pressed lid, share one load, and come off with the panel', async t => {
  const before = getPicture();
  t.after(() => setPicture(before));
  setPicture('real');
  const parts: string[] = [];
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async (path: string) => {
    if (path.startsWith('/missing/')) return new Response(null, { status: 404 });
    parts.push(path);
    return new Response(new Uint8Array(await readFile(new URL('../public' + path, import.meta.url))));
  });
  const name = 'Kakeru engine grille';
  const make = (parked = false) => {
    const model = createPeriodCar('kakeru', stockBuild(0, 'kakeru'), {}, { dissolve() {}, night: () => () => {}, parked });
    t.after(() => model.dispose!());
    return model;
  };
  await loadLouvres('/missing/');
  assert.equal(engineGrille(), undefined);
  assert.equal(make().group.getObjectByName(name), undefined);
  await Promise.all([loadLouvres('/'), loadLouvres('/')]);
  assert.deepEqual(parts, ['/assets/models/akatsuki/louvres.glb']);
  const grille = engineGrille()!, frame = bodyFrame(BODY_SPECS.kakeru);
  const p = grille.getAttribute('position');
  assert.ok(grille.index && grille.index.count / 3 < 6000);
  for (const key of ['color', 'normal', '_finish']) assert.equal(grille.getAttribute(key).count, p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), lift = p.getY(i) - frame.top(z, x);
    assert.ok(Math.abs(x) < .55 && z > -1.5 && z < -.93);
    assert.ok(lift > -.008 && lift < .021, 'fits the crown within stamping height');
  }
  const car = make(), mesh = car.group.getObjectByName(name) as THREE.Mesh;
  assert.equal(mesh.geometry, grille);
  assert.equal(mesh.userData.part, PART.trunk);
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
    const z = -.986 - i*.069 - .015, x = side*.29;
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 1.5, z), new THREE.Vector3(0, -1, 0)).intersectObject(mesh)[0];
    assert.ok(hit && hit.point.y > frame.top(z, x) + .018, 'rolled lip stands proud of the paint');
  }
  car.setDamage!(1 << PART.trunk);
  assert.equal(mesh.visible, false);
  const broken = car.breakPart!(PART.trunk)!;
  const thrown = broken.object.children.find(o => (o as THREE.Mesh).material === mesh.material) as THREE.Mesh;
  assert.notEqual(thrown.geometry, grille);
  assert.equal(thrown.geometry.index!.count, grille.index.count);
  car.setDamage!(0);
  assert.equal(mesh.visible, true);
  assert.equal(make(true).group.getObjectByName(name), undefined);
  setPicture('pixel');
  assert.equal(make().group.getObjectByName(name), undefined);
});
