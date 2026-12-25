import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { loadLampInserts, rearLampCluster } from '../src/game/three/real/car-kohaku';
import { rearLampOptics } from '../src/game/three/real/car-layer';

test('Kohaku reflector inserts share the rear surround draw without obscuring either brake lamp', async t => {
  const surround = await decodeModel(new Uint8Array(await readFile(new URL(
    '../public/assets/models/motor/tail.glb', import.meta.url))).buffer);
  const requests: string[] = [];
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    requests.push(url);
    if (requests.length === 1) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(await readFile(new URL('../public' + url, import.meta.url))));
  });
  await loadLampInserts('/');
  assert.equal(rearLampCluster(surround, false), surround);
  await Promise.all(Array.from({ length: 8 }, () => loadLampInserts('/')));
  assert.deepEqual(requests, Array(2).fill('/assets/models/kohaku/inserts.glb'));

  const clear = rearLampCluster(surround, false), smoked = rearLampCluster(surround, true);
  assert.notEqual(clear, surround);
  assert.notEqual(clear, smoked);
  assert.equal(clear, rearLampCluster(surround, false));
  assert.equal(smoked, rearLampCluster(surround, true));
  assert.deepEqual(clear.groups, []);
  const start = surround.getAttribute('position').count, position = clear.getAttribute('position');
  const a = clear.getAttribute('color'), b = smoked.getAttribute('color'), finish = clear.getAttribute('_finish');
  for (const attr of [position, a, b, finish, clear.getAttribute('normal')]) {
    assert.equal(attr.count, position.count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  const added = clear.index!.count - surround.index!.count;
  assert.ok(added > 0 && added / 3 < 4500);
  const triangle = new THREE.Triangle();
  for (let j = surround.index!.count; j < clear.index!.count; j += 3) {
    triangle.a.fromBufferAttribute(position, clear.index!.getX(j));
    triangle.b.fromBufferAttribute(position, clear.index!.getX(j + 1));
    triangle.c.fromBufferAttribute(position, clear.index!.getX(j + 2));
    assert.ok(triangle.getArea() > 0, 'mesh compression preserves small cuts');
  }
  for (let i = 0; i < position.count; i++) {
    if (i < start || finish.getX(i) > .5) assert.equal(a.getX(i), b.getX(i), 'untinted frame and screws');
    if (i < start) continue;
    if (finish.getX(i) <= .5 && a.getX(i) > .04) assert.ok(b.getX(i) < .52 * a.getX(i));
    const x = Math.abs(position.getX(i)), y = position.getY(i), z = position.getZ(i);
    assert.ok(x >= .30 && x < .73 && y > .61 && y < .745 && z > -2.04 && z < -1.92);
  }

  const mesh = new THREE.Mesh(clear, new THREE.MeshBasicMaterial());
  t.after(() => mesh.material.dispose());
  const optics = rearLampOptics('coupe', false);
  const hit = (x: number, y: number, rise = 0) => new THREE.Raycaster(
    new THREE.Vector3(x, y + rise, -3), new THREE.Vector3(0, -rise, 1).normalize(),
  ).intersectObject(mesh)[0];
  for (const sign of [-1, 1]) {
    // The measured covers span |x|=.289…734, y=.610…745 in metres.
    for (const u of [optics.x, optics.y]) {
      for (const offset of [-.03, 0, .03]) for (const rise of [0, .36]) {
        assert.equal(hit(sign * (.289 + .445 * u + offset), .61 + .135 * optics.z, rise), undefined);
      }
    }
    assert.ok(hit(sign * .463, .703), 'divider between filaments');
    assert.equal(hit(sign * .463, .638), undefined, 'clear reversing window');
    assert.equal(hit(sign * .679, .693), undefined, 'open indicator');
    assert.ok(hit(sign * .609, .688), 'countersunk fastener');
    const inner = hit(sign * .366, .646), outer = hit(sign * .708, .646);
    assert.ok(inner && outer && outer.point.z - inner.point.z > .04, 'reflectors follow the rolled corner');
  }
});
