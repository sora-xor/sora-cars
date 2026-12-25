import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { stockBuild } from '../src/game/car-builds';
import { TAILPIPE } from '../src/game/three/real/car-brightwork';
import { loadCoupeTrim } from '../src/game/three/real/car-hatch';

test('bumper hardware shares the sleeve draw and leaves custom exhausts and lower paint intact', async t => {
  const paths: string[] = [];
  let stale = true;
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async (path: string) => {
    paths.push(path);
    if (stale && path.endsWith('valance.glb')) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(await readFile(new URL('../public' + path, import.meta.url))));
  });
  const build = stockBuild(0, 'hachiroku');
  for (const custom of [{ exhaust: 'sport' }, { exhaust: 'takeyari' }, { lower: 'body' }] as const) {
    const kit = await loadCoupeTrim('/', { ...build, ...custom, spoiler: 'wing' });
    assert.equal(kit.hatch, undefined);
    assert.equal(kit.valance, undefined);
  }
  assert.equal(paths.length, 0);
  const stock = await loadCoupeTrim('/', build);
  assert.ok(stock.hatch && !stock.valance, 'a missing bumper still allows the spoiler to load');
  stale = false;
  const fleet = await Promise.all(Array.from({ length: 8 }, () => loadCoupeTrim('/')));
  const model = fleet[0].valance;
  assert.ok(model && fleet.every(item => item.valance === model && item.hatch === stock.hatch));
  assert.equal(paths.filter(path => path.endsWith('/senroku/valance.glb')).length, 2);
  assert.equal(paths.length, 3);
  const wing = await loadCoupeTrim('/', { ...build, spoiler: 'wing' });
  assert.equal(wing.valance, model);
  assert.equal(wing.hatch, undefined);

  const p = model.getAttribute('position'), finish = model.getAttribute('_finish');
  for (const data of [p, finish, model.getAttribute('color'), model.getAttribute('normal')]) {
    assert.equal(data.count, p.count);
    assert.ok(data.array.every(Number.isFinite));
  }
  assert.ok(model.index && model.index.count / 3 <= 3000);
  const triangle = new THREE.Triangle();
  for (let j = 0; j < model.index.count; j += 3) {
    triangle.a.fromBufferAttribute(p, model.index.getX(j));
    triangle.b.fromBufferAttribute(p, model.index.getX(j + 1));
    triangle.c.fromBufferAttribute(p, model.index.getX(j + 2));
    assert.ok(triangle.getArea() > 0, 'all compressed faces retain area');
  }
  model.computeBoundingBox();
  const limits = new THREE.Box3(new THREE.Vector3(-.78, .13, -2.11), new THREE.Vector3(.78, .494, -1.74));
  assert.ok(limits.containsBox(model.boundingBox!), 'stays clear of the wheels, lights, plate and road');

  // Probe both a low garage view and the normal chase slope. The rolled
  // sleeve wraps an existing pipe and leaves an opening for the boost flame.
  const material = new THREE.MeshBasicMaterial();
  t.after(() => material.dispose());
  const mesh = new THREE.Mesh(model, material);
  for (const slope of [0, .32]) {
    const hit = (x: number, y: number, z: number) => new THREE.Raycaster(
      new THREE.Vector3(x, y + slope, z - 1), new THREE.Vector3(0, -slope, 1).normalize(),
    ).intersectObject(mesh)[0];
    const [x, y, z] = TAILPIPE;
    assert.equal(hit(x, y, z), undefined, 'open bore');
    assert.ok(hit(x + .043, y, z), 'rolled sleeve');
    for (const side of [-1, 1]) {
      const reflector = hit(.611 * side, .45, -2.10);
      assert.ok(reflector?.face && finish.getZ(reflector.face.a) > .1, 'visible reflector facets');
      assert.equal(hit(.688 * side, .18, -1.84), undefined, 'original mud flap stays visible');
    }
    assert.ok(hit(.408, .23, -1.954), 'clamp nut');
    assert.ok(hit(.54, .24, -1.814), 'silencer flange');
    assert.ok(hit(-.339, .20, -1.99), 'tie-down loop');
  }
});
