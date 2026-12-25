import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial } from 'three';
import { createArcadeGround, createArcadeGroundField, type ArcadeGroundPose } from '../src/game/three/arcade-ground';
import { pavedFrontage } from '../src/game/three/urban-paving';

const poses: ArcadeGroundPose[] = Array.from({ length: 26 }, (_, i) =>
  ({ x: 0, y: 2, z: i * 5, heading: 0, width: 6, p: i * 5 }));
const plain = () => ({ flat: false, edge: Infinity });
const paved = (p: number, side: -1 | 1) => ({ ...plain(), paved: side < 0 && p < 80 });

test('only the built-up frontage takes concrete on either side of a road', () => {
  for (const district of ['office', 'onsen', 'quay', 'nikko', 'town'] as const) assert.ok(pavedFrontage(district));
  for (const district of ['park', 'ravine', 'temple', 'forest', 'shrine'] as const) assert.ok(!pavedFrontage(district));
  const field = createArcadeGroundField(poses, paved);
  assert.equal(field.sample(-10, 30).pavingDistance, 10);
  assert.equal(field.sample(10, 30).pavingDistance, undefined);
  assert.equal(field.sample(-10, 90).pavingDistance, undefined);
  assert.equal(field.sample(-6.1, 30).pavingDistance, 6.1);
});

test('welded arcade aprons keep their terrain geometry, bank material and original draws', t => {
  const strip = new MeshBasicMaterial(), bank = new MeshBasicMaterial(), road = new MeshBasicMaterial();
  road.userData.urbanPaving = { soilDistance: 22 };
  const base = createArcadeGround(poses, createArcadeGroundField(poses, plain), { strip, bank });
  const town = createArcadeGround(poses, createArcadeGroundField(poses, paved), { strip: road, bank });
  t.after(() => {
    for (const mesh of [...base.children, ...town.children] as Mesh[]) mesh.geometry.dispose();
    strip.dispose(); road.dispose(); bank.dispose();
  });
  assert.equal(base.children.length, town.children.length);
  let concrete = 0, soil = 0;
  for (const [i, mesh] of (town.children as Mesh[]).entries()) {
    const old = (base.children[i] as Mesh).geometry;
    const { geometry } = mesh;
    assert.equal(old.getAttribute('roadDistance'), undefined);
    assert.deepEqual(geometry.index?.array, old.index?.array);
    for (const key of Object.keys(old.attributes)) {
      assert.deepEqual(geometry.getAttribute(key).array, old.getAttribute(key).array);
    }
    const d = geometry.getAttribute('roadDistance'), position = geometry.getAttribute('position');
    if (mesh.material === bank) { assert.equal(d, undefined); continue; }
    assert.equal(d.count, position.count);
    for (let k = 0; k < d.count; k++) {
      const x = position.getX(k), z = position.getZ(k);
      assert.ok(d.getX(k) >= 0 && d.getX(k) <= 22);
      if (x > 0 || z > 85) { assert.equal(d.getX(k), 22); soil++; }
      if (x < -6 && x > -15 && z > 5 && z < 70) {
        assert.ok(Math.abs(d.getX(k) + x) < .001); concrete++;
      }
    }
  }
  assert.ok(soil > 0 && concrete > 0);
});
