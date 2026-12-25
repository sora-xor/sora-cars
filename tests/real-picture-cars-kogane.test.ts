import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { loadExtractors, withExtractors } from '../src/game/three/real/car-kogane';
import { loadLampInserts, rearLampCluster } from '../src/game/three/real/car-kohaku';

async function asset(path: string) {
  return new Uint8Array(await readFile(new URL('../public' + path, import.meta.url))).buffer;
}

test('Kogane seats both vaned pressings between the rear glazing channels and the quarter windows', async t => {
  const pair = await decodeModel(await asset('/assets/models/kogane/extractors.glb'));
  pair.translate(0, 0, -1.424);
  const mesh = new THREE.Mesh(pair, new THREE.MeshBasicMaterial());
  t.after(() => { mesh.material.dispose(); pair.dispose(); });
  const { position, normal, color, _finish } = pair.attributes, index = pair.index!;
  assert.ok(index && index.count / 3 < 4600);
  for (const attr of [position, normal, color, _finish]) {
    assert.equal(attr.count, position.count);
    assert.ok(attr.array.every(Number.isFinite));
  }
  const triangle = new THREE.Triangle(), n = new THREE.Vector3(), provided = new THREE.Vector3();
  for (let i = 0; i < index.count; i += 3) {
    triangle.a.fromBufferAttribute(position, index.getX(i));
    triangle.b.fromBufferAttribute(position, index.getX(i+1));
    triangle.c.fromBufferAttribute(position, index.getX(i+2));
    assert.ok(triangle.getNormal(n).dot(provided.fromBufferAttribute(normal, index.getX(i))) > 0,
      'compression preserves the bevels and the small screw heads');
  }
  // The outer edge of the Urushi reveal lies ~38 mm inboard of the
  // mounting line. The window reveal on the opposite side lies further out.
  const centre = (aft: number) => .614 + .158 * (aft - 1.5);
  const height = (aft: number) => 1.011 - .388 * (aft - 1.5) - .037 * (aft - 1.5) ** 2;
  for (let i = 0; i < position.count; i++) {
    const aft = -position.getZ(i), rise = position.getY(i) - height(aft);
    assert.ok(aft > 1.21 && aft < 1.64, 'clear of both roof and deck spoilers');
    assert.ok(Math.abs(Math.abs(position.getX(i)) - centre(aft)) < .028);
    assert.ok(rise > -.008 && rise < .018);
  }
  for (const side of [-1,1]) {
    const lift = (aft: number) => {
      const origin = new THREE.Vector3(side * centre(aft), 1.5, -aft);
      const hit = new THREE.Raycaster(origin, new THREE.Vector3(0,-1,0)).intersectObject(mesh)[0];
      assert.ok(hit);
      return hit.point.y - height(aft);
    };
    for (const [start, count] of [[1.266,6],[1.460,4]]) {
      for (let i = 0; i < count; i++) {
        const blade = start + i * .03;
        assert.ok(lift(blade + .014) > .013);
        // The last vane meets the retaining clip or enamel pin.
        if (i + 1 < count) assert.ok(lift(blade + .017) < .006, 'dark recess under the folded lip');
      }
    }
  }
});

test('both rear lamp tints share their draw with the pair and retain the original paint on damage', async t => {
  const tail = await decodeModel(await asset('/assets/models/motor/tail.glb'));
  const requests: string[] = [];
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async (path: string) => {
    requests.push(path);
    if (requests.length === 1) return new Response(null, { status: 404 });
    return new Response(await asset(path));
  });
  await loadExtractors('/');
  assert.equal(withExtractors(tail, 0, false), tail);
  await Promise.all(Array.from({ length: 8 }, () => loadExtractors('/')));
  assert.deepEqual(requests, Array(2).fill('/assets/models/kogane/extractors.glb'));
  await loadLampInserts('/');
  const clear = rearLampCluster(tail, false), smoked = rearLampCluster(tail, true);
  const a = withExtractors(clear, 0, false), b = withExtractors(smoked, 0, false);
  t.after(() => { for (const geometry of [a,b,clear,smoked,tail]) geometry.dispose(); });
  assert.notEqual(a, clear);
  assert.notEqual(b, smoked);
  assert.notEqual(a, b);
  assert.equal(withExtractors(clear, 1 << 5, false), a, 'losing the number plate leaves the vents in place');
  assert.equal(withExtractors(clear, 1 << 7, false), clear, 'the hatch takes part of the mounting strip');
  assert.equal(withExtractors(smoked, 0, true), smoked, 'custom louvre rails have priority');
  assert.equal(withExtractors(clear, 0, false), a, 'repair reuses the fitted assembly');
  assert.deepEqual(a.groups, []);
  for (const [name, attr] of Object.entries(clear.attributes)) {
    const at = attr.count * attr.itemSize;
    assert.deepEqual(a.attributes[name].array.slice(0, at), attr.array);
    assert.deepEqual(b.attributes[name].array.slice(0, at), smoked.attributes[name].array);
    assert.deepEqual(a.attributes[name].array.slice(at), b.attributes[name].array.slice(at),
      'smoked lenses leave the baked paint and unlit enamel unchanged');
  }
});
