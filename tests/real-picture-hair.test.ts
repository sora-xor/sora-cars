import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { SPRITE_LADDER_ROWS } from '../src/game/three/period-city/street-sprites';
import { StreetWalkers } from '../src/game/three/period-city/walkers';

test('the forehead, fringe and cheeks share a portrait across every close outfit', () => {
  const rows = SPRITE_LADDER_ROWS.flatMap(({ layout }, i) =>
    ['walker', 'signal', 'cheer', 'rider'].includes(layout) ? [i] : []);
  const walkers = new StreetWalkers(rows.length);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), rows.length);
  const attribute = () => new THREE.InstancedBufferAttribute(new Float32Array(4 * rows.length), 4);
  const a = attribute(), b = attribute();
  rows.forEach((row, i) => { a.setX(i, row); b.setZ(i, 1); });
  walkers.update(cards, a, b, { x: 0, z: 0 }, 0, 1);
  const { mesh } = walkers, g = mesh.geometry;
  const pose = g.getAttribute('position'), cloth = g.getAttribute('garment'), uv = g.getAttribute('pattern');
  assert.ok(g.index?.array instanceof Uint16Array);
  for (const i of rows.keys()) {
    const { vertexStart, vertexCount } = mesh.getGeometryRangeAt(mesh.getGeometryIdAt(i))!;
    const base = new Set<number>(), roots = new Set<number>();
    let cheeks = 0, brow = 0;
    const ears = new Set<number>();
    for (let v = vertexStart; v < vertexStart + vertexCount; v++) {
      const layer = cloth.getW(v);
      if (layer >= 48) {
        base.add(layer);
        if (uv.getX(v) > .06 && pose.getZ(v) > .09) cheeks++;
        if (uv.getX(v) < 0 && pose.getZ(v) > .08) brow++;
      }
      if (layer >= 12 && layer < 16 && uv.getZ(v) >= .75) roots.add(uv.getZ(v) * 64);
      if (layer === 20 && uv.getX(v) === .5 && pose.getY(v) > 1.54 && pose.getY(v) < 1.56) {
        assert.ok(uv.getZ(v) < .55, 'the ear canal should be recessed behind the outer rim');
        ears.add(Math.sign(pose.getX(v)));
      }
    }
    assert.equal(base.size, 1);
    assert.deepEqual(roots, base);
    assert.ok(cheeks && brow, 'the contact shadow ends before the cheeks');
    assert.equal(ears.size, 2);
  }
  mesh.dispose();
  cards.dispose();
});
