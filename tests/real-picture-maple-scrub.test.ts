import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { GroundCover, type GroundSite } from '../src/game/three/real/nature-ground';
import { mapleScrub } from '../src/game/three/real/nature-trees';

test('the whole maple thicket fits the reserved radius and only uses maple foliage', () => {
  const shrub = mapleScrub();
  const position = shrub.getAttribute('position'), uv = shrub.getAttribute('uv');
  assert.ok(position.count >= 60 && shrub.index!.count <= 180);
  for (let i = 0; i < position.count; i++) {
    assert.ok(Math.hypot(position.getX(i), position.getZ(i)) < .69);
    assert.ok(uv.getY(i) > .5 && uv.getY(i) < .75);
  }
  shrub.dispose();
});

test('thickets grow on wooded autumn banks, clear the return leg and disappear in summer', () => {
  const site: GroundSite = {
    length: 120, circuit: false, from: 0, to: 120, season: 'autumn',
    pose: p => ({ x: 0, y: 0, z: p, heading: 0, width: 5 }),
    groundAt: x => .13 * x, cover: (_p, side) => side < 0 ? 'wood' : 'open',
    clear: (x, _z, radius) => Math.abs(x + 13) > 2 + radius,
  };
  const cover = new GroundCover();
  const camera = new THREE.Vector3(0, 2, 50);
  cover.setCourse(site);
  cover.place(50, camera);
  const scrub = cover.group.getObjectByName('Ground cover maple thickets');
  assert.ok(scrub instanceof THREE.InstancedMesh && scrub.count > 20);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < scrub.count; i++) {
    scrub.getMatrixAt(i, matrix);
    const x = matrix.elements[12]!;
    const radius = .69 * matrix.getMaxScaleOnAxis();
    assert.ok(x + radius < -5 && Math.abs(x + 13) > 2 + radius);
  }
  cover.setCourse({ ...site, season: 'summer' });
  cover.place(50, camera);
  assert.equal(cover.group.getObjectByName('Ground cover maple thickets'), undefined);
});
