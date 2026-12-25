import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { Shigure } from '../src/game/three/real/shigure';
import { realLight } from '../src/game/three/real/light-state';

test('the broadcast hull, tungsten windows, beacons and counter-rotating propellers share one flight mesh', async () => {
  const bytes = await readFile(new URL('../public/assets/models/shigure/shigure.glb', import.meta.url));
  const geometry = await decodeModel(new Uint8Array(bytes).buffer);
  const group = new THREE.Group(), fallback = new THREE.Group(), ink = new THREE.Texture();
  group.add(fallback);
  let releases = 0;
  geometry.addEventListener('dispose', () => releases++);
  ink.addEventListener('dispose', () => assert.fail('only the sky can release the shared transfer'));
  const ship = new Shigure(group, ink, async () => geometry);
  assert.ok(group.children[0].visible);
  ship.update(8, 1, false);
  await ship.ready;
  const visible: THREE.Object3D[] = [];
  group.traverseVisible(o => visible.push(o));
  assert.ok(!visible.includes(fallback));
  const model = visible.find(o => o instanceof THREE.Mesh);
  assert.ok(model instanceof THREE.Mesh && model.material instanceof THREE.ShaderMaterial);
  assert.equal(model.material.uniforms.transfer.value, ink);
  assert.equal(model.material.fog, true);
  assert.equal(model.material.uniforms.sunlight.value, realLight.key.direction);
  assert.notEqual(model.material.uniforms.fogColor.value, THREE.UniformsLib.fog.fogColor.value);
  assert.match(model.material.vertexShader, /#include <fog_vertex>/);
  assert.match(model.material.fragmentShader, /#include <fog_fragment>/);
  assert.deepEqual(model.material.uniforms.flight.value.toArray(), [8, 1, 0]);
  model.material.addEventListener('dispose', () => releases++);
  const { position, _finish: finish } = geometry.attributes;
  const hubs = new Map<number, number>(), lamps = new Set<number>();
  let envelope = 0;
  for (let i = 0; i < position.count; i++) {
    if (finish.getX(i) < 0) envelope++;
    if (finish.getZ(i) > 0) lamps.add(Math.round(10 * finish.getZ(i)));
    if (finish.getY(i) >= 0) continue;
    const y = position.getY(i), z = position.getZ(i);
    const radius = Math.hypot(y + 8.66, Math.abs(z) - 3.24);
    hubs.set(Math.sign(z), Math.max(hubs.get(Math.sign(z)) ?? 0, radius));
  }
  assert.deepEqual(new Set(hubs.keys()), new Set([-1, 1]));
  for (const radius of hubs.values()) assert.ok(radius > 2.21 && radius < 2.3);
  assert.deepEqual(lamps, new Set([14, 23, 60, 90]));
  assert.ok(envelope > 1800 && geometry.index!.count / 3 < 10000);
  ship.dispose();
  ship.dispose();
  assert.equal(releases, 2);
  assert.equal(model.parent, null);
});

test('a missing flight model leaves the original airship visible', async () => {
  const parent = new THREE.Group(), fallback = new THREE.Group();
  parent.add(fallback);
  const ship = new Shigure(parent, new THREE.Texture(), async () => { throw Error('offline'); });
  await ship.ready;
  assert.equal(parent.children[0], fallback);
  assert.ok(fallback.visible);
  ship.dispose();
});

test('a late decode cannot attach the airship to a retired course', async () => {
  const parent = new THREE.Group();
  let released = false;
  const ship = new Shigure(parent, new THREE.Texture(), async signal => {
    await Promise.resolve();
    assert.ok(signal.aborted);
    const geometry = new THREE.BufferGeometry();
    geometry.addEventListener('dispose', () => { released = true; });
    return geometry;
  });
  ship.dispose();
  await ship.ready;
  assert.ok(released);
  assert.equal(parent.children.length, 0);
});
