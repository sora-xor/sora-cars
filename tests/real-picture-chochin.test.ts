import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { distantChochin } from '../src/game/three/period-city/chochin';

const source = new URL('../public/assets/models/omote/chochin.glb', import.meta.url);

function close(a: number, b: number, epsilon = .002) {
  assert.ok(Math.abs(a - b) < epsilon, a + ' ≠ ' + b);
}

function checkStencil(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position'), surface = g.getAttribute('_surface'), paint = g.getAttribute('color');
  const paper = new THREE.Color(0xfff4df), finish = g.getAttribute('_finish');
  const halves = [new THREE.Box2(), new THREE.Box2()];
  for (let i = 0; i < g.index!.count; i += 3) {
    const ids = [0, 1, 2].map(j => g.index!.getX(i + j));
    if (!ids.some(k => surface.getZ(k) === 7)) continue;
    // Choose the half by the triangle, including both copies of a side seam.
    const front = ids.reduce((z, k) => z + p.getZ(k), 0) < 0;
    const side = front ? 1 : -1;
    for (const k of ids) {
      const u = surface.getX(k), v = surface.getY(k);
      assert.equal(surface.getZ(k), 7);
      assert.ok(u >= 0 && u <= 1 && v >= 0 && v <= 1);
      assert.ok(p.getZ(k) * side <= 1e-6);
      close(u, Math.atan2(Math.abs(p.getZ(k)), side * p.getX(k)) / Math.PI);
      close(v, .5 + p.getY(k) / .56);
      close(paint.getX(k), paper.r);
      close(paint.getY(k), paper.g);
      close(paint.getZ(k), paper.b);
      close(finish.getZ(k), 1.22);
      halves[Number(front)].expandByPoint(new THREE.Vector2(u, v));
    }
  }
  for (const half of halves) {
    close(half.min.x, 0); close(half.max.x, 1);
    close(half.min.y, 0); close(half.max.y, 1);
  }
}

test('both paper lanterns keep full upright stencils around the front and back', async () => {
  const near = await decodeModel(new Uint8Array(await readFile(source)).buffer);
  const far = distantChochin();
  checkStencil(near);
  checkStencil(far);
  assert.ok(far.index!.count / 3 < 160 && near.index!.count > far.index!.count);
  for (const key of Object.keys(near.attributes)) {
    assert.equal(far.getAttribute(key).itemSize, near.getAttribute(key).itemSize);
    assert.equal(far.getAttribute(key).count, far.getAttribute('position').count);
    assert.ok(far.getAttribute(key).array.every(Number.isFinite));
  }
  near.computeBoundingBox(); far.computeBoundingBox();
  for (const corner of ['min', 'max'] as const) for (const axis of ['x', 'y', 'z'] as const) {
    close(far.boundingBox![corner][axis], near.boundingBox![corner][axis], .004);
  }
  near.dispose(); far.dispose();
});

test('distant lacquer caps and stem remain dark and align with the suspension', () => {
  const g = distantChochin(), p = g.getAttribute('position'), finish = g.getAttribute('_finish');
  const caps = [new THREE.Box3(), new THREE.Box3()];
  for (let i = 0; i < p.count; i++) {
    if (g.getAttribute('_surface').getZ(i) === 7) continue;
    assert.equal(finish.getZ(i), 0);
    caps[Number(p.getY(i) > 0)].expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i));
  }
  close(caps[0].min.y, -.326); close(caps[0].max.y, -.273);
  close(caps[1].min.y, .273); close(caps[1].max.y, .405);
  for (const cap of caps) close(cap.max.x, .127);
  g.dispose();
});
