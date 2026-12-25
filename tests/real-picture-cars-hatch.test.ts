import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { loadHatch } from '../src/game/three/real/car-hatch';

test('the moulded spoiler shares a download, retries a missing file and clears the glass, lights and wiper', async t => {
  const requests: string[] = [];
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    requests.push(url);
    if (requests.length === 1) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(await readFile(new URL('../public' + url, import.meta.url))));
  });
  assert.equal(await loadHatch('/'), undefined);
  const fleet = await Promise.all(Array.from({ length: 8 }, () => loadHatch('/')));
  const model = fleet[0];
  assert.ok(model && fleet.every(item => item === model));
  assert.deepEqual(requests, Array(2).fill('/assets/models/showa/hatch.glb'));
  assert.ok(model.index && model.index.count / 3 < 2400);
  const position = model.getAttribute('position');
  for (const name of ['normal', 'color', '_finish']) {
    const data: THREE.BufferAttribute | THREE.InterleavedBufferAttribute = model.getAttribute(name);
    assert.equal(data.count, position.count);
    assert.ok(data.array.every(Number.isFinite));
  }
  // Measured from the body in the detailed coupe's local frame. The wiper
  // sits on the right half of the deck and ends at 1.85 m behind the origin.
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    assert.ok(Math.abs(x) < .70 && y > .78 && y < .98 && z < -1.76 && z > -2);
    if (Math.abs(x) < .31) assert.ok(z < -1.858);
  }
  const mesh = new THREE.Mesh(model, new THREE.MeshBasicMaterial());
  const hit = (x: number, y: number) => new THREE.Raycaster(
    new THREE.Vector3(x, y, -3), new THREE.Vector3(0, 0, 1),
  ).intersectObject(mesh).length > 0;
  for (const x of [-.55, -.25, 0, .25, .55]) {
    assert.ok(hit(x, .941), 'the trailing edge should read as one continuous arc');
    assert.equal(hit(x, .71), false, 'visible lamp and registration');
  }
  assert.ok(hit(0, .862) && hit(.451, .821), 'barrel and stamped nameplate');
  mesh.material.dispose();
});
