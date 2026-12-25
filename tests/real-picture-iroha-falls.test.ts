import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { irohaFalls } from '../src/game/three/period-city/iroha-falls';

test('Irohazaka cascade keeps the pool inside its bank and the plunges visible on approach', () => {
  const b = new CityMeshBuilder(0, 0);
  irohaFalls(b, false);
  const parts = b.finish(), material = new MeshBasicMaterial();
  try {
    assert.ok(b.triangles <= 4800);
    for (const [key, geometry] of parts) {
      const p = geometry.getAttribute('position');
      assert.ok(geometry.getAttribute('normal').array.every(Number.isFinite), key);
      for (let i = 0; i < p.count; i++) {
        assert.ok(Math.abs(p.getX(i)) <= 12, key);
        assert.ok(p.getZ(i) >= 0 && p.getZ(i) <= 16, key);
        assert.ok(p.getY(i) >= -3 && p.getY(i) <= 14, key);
      }
    }
    const stone = new Mesh(parts.get('granite')!, material), jets = new Mesh(parts.get('metal')!, material);
    const water = parts.get('water')!, p = water.getAttribute('position'), top = p.getY(0);
    assert.equal(p.count % 4, 0);
    for (let i = 0; i < p.count; i++) {
      assert.equal(p.getY(i), top);
      assert.equal(water.getAttribute('color').getZ(i), .75);
      if (i % 4 === 0) continue; // centre of the fan
      const ray = new Raycaster(new Vector3(p.getX(i), 16, p.getZ(i)), new Vector3(0, -1, 0));
      assert.ok(ray.intersectObject(stone)[0]?.point.y > top, 'exposed water edge');
    }

    // Sample across each stream so dark gaps between the strands are allowed.
    for (const side of [0, 32]) {
      const eye = new Vector3(side, 0, -24);
      for (const [x, y, z] of [[.62, 10, 11.58], [-1.1, 5, 8.39], [1.4, 5, 8.8], [-1.3, 2, 5.88], [1.62, 2, 6.4]]) {
        let hits = 0;
        for (let i = -10; i <= 10; i++) {
          const aim = new Vector3(x + .085 * i, y, z).sub(eye).normalize();
          const hit = new Raycaster(eye, aim).intersectObjects([stone, jets])[0];
          if (hit?.object === jets && Math.abs(hit.point.y - y) < 1) hits++;
        }
        assert.ok(hits >= 4, `hidden water at ${x}, ${y}`);
      }
    }
  } finally {
    for (const geometry of parts.values()) geometry.dispose();
    material.dispose();
  }
});

test('summer changes foliage colour while the rocks, roots and spray stay in the lot frame', () => {
  const build = (summer: boolean) => {
    const b = new CityMeshBuilder(100, 200);
    b.frame(120, 15, 205, Math.PI / 2);
    irohaFalls(b, summer);
    return { plants: b.flora, parts: b.finish() };
  };
  const autumn = build(false), summer = build(true);
  try {
    for (const [key, geometry] of autumn.parts) {
      const p = geometry.getAttribute('position');
      assert.deepEqual(p.array, summer.parts.get(key)!.getAttribute('position').array);
      for (let i = 0; i < p.count; i++) assert.ok(p.getX(i) >= 20 && p.getX(i) <= 36);
    }
    assert.equal(autumn.plants.length, summer.plants.length);
    let maples = 0;
    for (let i = 0; i < autumn.plants.length; i += FLORA_STRIDE) {
      const a = autumn.plants, s = summer.plants;
      assert.deepEqual(a.slice(i, i + 6), s.slice(i, i + 6));
      assert.equal(a[i + 9], s[i + 9]);
      if (a[i] !== FLORA_KIND.maple) continue;
      maples++;
      assert.ok(a[i + 6] > a[i + 7] && s[i + 6] < s[i + 7]);
    }
    assert.ok(maples >= 2);
  } finally {
    for (const { parts } of [summer, autumn]) for (const geometry of parts.values()) geometry.dispose();
  }
});
