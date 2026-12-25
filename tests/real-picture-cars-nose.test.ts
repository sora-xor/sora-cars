import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { loadCoupeNose } from '../src/game/three/real/car-nose';

test('a single front fitting bake follows the bumper, both pop-ups and the rally bar', async t => {
  const paths: string[] = [];
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    paths.push(url);
    if (paths.length === 1) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(await readFile(new URL('../public' + url, import.meta.url))));
  });
  assert.equal(await loadCoupeNose('/'), undefined);
  const fleet = await Promise.all(Array.from({ length: 8 }, () => loadCoupeNose('/')));
  const nose = fleet[0];
  assert.ok(nose && fleet.every(other => other === nose));
  assert.deepEqual(paths, Array(2).fill('/assets/models/akari/nose.glb'));

  const stock = nose.attached(0, false)!;
  const p = stock.getAttribute('position');
  for (const attribute of [p, stock.getAttribute('color'), stock.getAttribute('normal'), stock.getAttribute('_finish')]) {
    assert.equal(attribute.count, p.count);
    assert.ok(attribute.array.every(Number.isFinite));
  }
  assert.ok(stock.index && stock.index.count / 3 <= 4500);
  const triangle = new THREE.Triangle();
  for (let j = 0; j < stock.index.count; j += 3) {
    triangle.a.fromBufferAttribute(p, stock.index.getX(j));
    triangle.b.fromBufferAttribute(p, stock.index.getX(j + 1));
    triangle.c.fromBufferAttribute(p, stock.index.getX(j + 2));
    assert.ok(triangle.getArea() > 0, 'compressed triangle retains area');
  }

  const material = new THREE.MeshBasicMaterial();
  t.after(() => material.dispose());
  const hit = (geometry: THREE.BufferGeometry, x: number, y: number) =>
    new THREE.Raycaster(new THREE.Vector3(x, y, 3), new THREE.Vector3(0, 0, -1))
      .intersectObject(new THREE.Mesh(geometry, material))[0];

  for (const rally of [false, true]) {
    const entire: THREE.BufferGeometry = nose.attached(0, rally)!;
    assert.equal(nose.attached(1 << 4, rally), entire, 'bonnet leaves without disturbing the lamps');
    assert.equal(nose.attached(14, rally), undefined);
    assert.equal(nose.piece(0, rally), undefined);
    const bumper: THREE.BufferGeometry = nose.piece(1, rally)!;
    assert.equal(nose.attached(12, rally), bumper);
    const left: THREE.BufferGeometry = nose.piece(2, rally)!;
    const right: THREE.BufferGeometry = nose.piece(3, rally)!;
    assert.equal(entire.index!.count, bumper.index!.count + left.index!.count + right.index!.count);
    assert.equal(nose.attached(2, rally), nose.attached(2, false));
    for (const side of [1, -1]) {
      const lamp = side > 0 ? left : right;
      assert.equal(lamp.getAttribute('position'), p, 'each damage state references the same vertex data');
      assert.ok(hit(lamp, side * .631, .695), 'aiming screw');
      assert.ok(hit(lamp, side * .512, .771), 'retainer');
      assert.equal(hit(lamp, -side * .512, .771), undefined);
      for (const x of [.442, .512, .582]) assert.equal(hit(lamp, side * x, .695), undefined, 'clear lens');
      assert.equal(hit(bumper, side * .523, .474), undefined, 'amber lens');
      assert.equal(!!hit(bumper, side * .440, .474), !rally, 'rally bracket replaces indicator screws');
      const slat = hit(bumper, side * .381, .302), radiator = hit(bumper, side * .381, .315);
      assert.ok(slat && radiator && slat.point.z - radiator.point.z > .009, 'recessed radiator behind the louvre');
      assert.equal(hit(bumper, side * .169, .333), undefined, 'clear number plate');
    }
  }
});
