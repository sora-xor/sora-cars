import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { bodyTemplate, NO_PART, PART, type BodyTemplate } from '../src/game/three/period-cars/shell';

function probe(body: BodyTemplate, side: number, material: THREE.MeshBasicMaterial) {
  const meshes = body.pieces.map(p => new THREE.Mesh(p.geometry, material));
  const ray = new THREE.Raycaster(new THREE.Vector3(2 * side, 0, 0), new THREE.Vector3(-side, 0, 0));
  return (y: number, z: number) => {
    ray.ray.origin.set(2 * side, y, z);
    const hit = ray.intersectObjects(meshes, false)[0];
    assert.ok(hit, `${body.id} side ${side} at y=${y}, z=${z}`);
    const piece = body.pieces[meshes.findIndex(m => m === hit.object)]!;
    return { x: side * hit.point.x, material: piece.material, part: piece.part };
  };
}

test('both wheel tubs return to the rocker with no skin projecting inside the folded lip', () => {
  const material = new THREE.MeshBasicMaterial();
  for (const { id, wheels: w } of Object.values(BODY_SPECS)) {
    const body = bodyTemplate(id, true, true), parked = bodyTemplate(id, true);
    assert.deepEqual(body.pieces.map(p => [p.material, p.part]), parked.pieces.map(p => [p.material, p.part]));
    assert.equal(body.breakage[PART.trunk], parked.breakage[PART.trunk]);
    assert.ok(body.pieces.reduce((n, p) => n + p.geometry.index!.count / 3, 0) < 24000, id);
    for (const side of [1, -1]) {
      const aim = probe(body, side, material);
      for (const axle of [w.front, w.rear]) {
        // Include both near-tangent chords where the old openings
        // sometimes left a sliver of rocker in front of the liner.
        for (const angle of [3, 12, 41, 90, 139, 168, 177]) {
          const a = angle * Math.PI / 180;
          const at = (r: number) => aim(w.radius + .02 + r * Math.sin(a), axle + r * Math.cos(a));
          const clear = at(w.arch - .011), lip = at(w.arch - .005);
          assert.equal(clear.material, 'under', id);
          assert.ok(lip.x - clear.x > .04, id);
          assert.equal(lip.material, 'paint', id);
          assert.equal(lip.part, NO_PART, id);
        }
        for (const end of [-1, 1]) {
          const leg = aim(body.frame.sill + .037, axle + end * (w.arch - .004));
          assert.equal(leg.material, 'paint', id);
        }
      }
    }
  }
  material.dispose();
});

test('the metal paddle sits above the recessed cup and the key slot detaches with the front door', () => {
  const material = new THREE.MeshBasicMaterial();
  for (const { id, panels } of Object.values(BODY_SPECS)) {
    const body = bodyTemplate(id, true, true), parked = bodyTemplate(id, true);
    for (const side of [1, -1]) {
      const aim = probe(body, side, material);
      const part = side > 0 ? PART.doorLeft : PART.doorRight;
      assert.notEqual(body.breakage[part], parked.breakage[part]);
      const chrome = body.pieces.find(p => p.material === 'chrome' && p.part === part)!;
      const detached = body.breakage[part]!.pieces.find(p => p.material === 'chrome')!;
      assert.equal(chrome.geometry.index!.count, detached.geometry.index!.count);
      for (const [i, [rear]] of panels.doors.entries()) {
        const z = rear + .12, y = body.frame.belt(z) - .07;
        const paddle = aim(y + .008, z), cup = aim(y - .014, z);
        assert.equal(paddle.part, part);
        assert.equal(paddle.material, 'chrome', id);
        assert.equal(cup.part, part);
        assert.equal(cup.material, 'trim', id);
        assert.ok(paddle.x - cup.x > .01, id);
        if (!i) {
          assert.equal(aim(y, z - .097).material, 'trim', id);
          assert.equal(aim(y, z - .093).material, 'chrome', id);
        }
      }
    }
  }
  material.dispose();
});

test('both midship intakes have four crowned vanes fixed to the quarter panel', () => {
  const material = new THREE.MeshBasicMaterial();
  const body = bodyTemplate('kakeru', true, true);
  const { z: [z0, z1], y: [y0, y1] } = BODY_SPECS.kakeru.vent!;
  for (const side of [1, -1]) {
    const aim = probe(body, side, material);
    for (let i = 1; i < 5; i++) {
      const y = y0 + (y1 - y0) * i / 5, z = (z0 + z1) / 2 + .004;
      const blade = aim(y - .001, z), backing = aim(y + .02, z);
      assert.equal(blade.material, 'paint');
      assert.equal(blade.part, NO_PART);
      assert.equal(backing.material, 'trim');
      assert.ok(blade.x - backing.x > .01);
      assert.ok(blade.x - aim(y - .001, z1 - .02).x > .004);
    }
  }
  material.dispose();
});
