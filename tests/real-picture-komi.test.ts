import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { buildStreetTree } from '../src/game/three/real/nature-trees';

test('close branch end rings stay closed, smoothly shaded and within the tree budget', t => {
  for (const kind of ['maple', 'keyaki', 'sugi', 'ginkgo'] as const) {
    const { bark, leaves } = buildStreetTree(kind, 112, 0);
    t.after(() => { bark.dispose(); leaves.dispose(); });
    const p = bark.getAttribute('position'), radius = bark.getAttribute('natureBarkRadius');
    const n = bark.getAttribute('normal'), light = bark.getAttribute('natureBarkNormal');
    const index = bark.index!;
    assert.ok((index.count + leaves.index!.count) / 3 < 12000);

    // The rounded rows are appended after the last pole of the old tubes.
    let first = p.count;
    while (first && radius.getX(first - 1) > 0) first--;
    assert.ok(first > 0 && first < p.count, kind);
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3();
    let ends = 0, dense = 0;
    for (let i = first; i < p.count;) {
      const sides = Math.round(Math.PI / Math.acos(radius.getY(i)));
      assert.ok([6, 8, 12, 16].includes(sides));
      // A wide band is always followed by a narrower crown. Compact
      // ends take the same first turn at the original side count.
      const crown = i !== first && radius.getY(i - 1) > Math.cos(Math.PI / 10);
      if (sides > 8) dense++;
      else ends++;
      for (const key of ['position', 'normal', 'natureBarkNormal', 'tangent']) {
        const attr = bark.getAttribute(key);
        for (let k = 0; k < attr.itemSize; k++) {
          const delta = attr.getComponent(i, k) - attr.getComponent(i + sides, k);
          // The analytic radial field samples both zero and 2π.
          if (key === 'normal') assert.ok(Math.abs(delta) < 1e-7);
          else assert.equal(delta, 0, key);
        }
      }
      for (let j = i; j < i + sides; j++) {
        const outward = a.fromBufferAttribute(n, j).dot(b.fromBufferAttribute(light, j));
        assert.ok(crown ? outward > .43 && outward < .5 : outward > .77 && outward < .83);
      }
      i += sides + 1;
    }
    assert.ok(ends > 0 && ends >= dense);
    if (kind === 'maple' || kind === 'keyaki') assert.ok(dense > 20);

    // Treat the repeated UV seam vertices as a single point. Each edge
    // touching a new row needs exactly two faces with opposite winding.
    const unique = new Map<string, number>(), ids: number[] = [];
    for (let i = 0; i < p.count; i++) {
      const key = a.fromBufferAttribute(p, i).toArray().join('/');
      if (!unique.has(key)) unique.set(key, i);
      ids.push(unique.get(key)!);
    }
    const edges = new Map<string, number>();
    function edge(i: number, j: number) {
      if (i < first && j < first) return;
      const key = ids[i] + '/' + ids[j];
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
    for (let i = 0; i < index.count; i += 3) {
      const x = index.getX(i), y = index.getX(i + 1), z = index.getX(i + 2);
      if (Math.max(x, y, z) < first) continue;
      edge(x, y);
      edge(y, z);
      edge(z, x);
      a.fromBufferAttribute(p, x);
      b.fromBufferAttribute(p, y).sub(a);
      c.fromBufferAttribute(p, z).sub(a);
      d.fromBufferAttribute(n, x).add(a.fromBufferAttribute(n, y)).add(a.fromBufferAttribute(n, z));
      assert.ok(b.cross(c).dot(d) > 0, kind);
    }
    assert.ok(edges.size > 0);
    for (const [key, count] of edges) {
      assert.equal(count, 1);
      assert.equal(edges.get(key.split('/').reverse().join('/')), 1);
    }
  }
});
