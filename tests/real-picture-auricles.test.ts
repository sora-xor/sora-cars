import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster } from 'three';
import { fitAuricles } from '../src/game/three/period-city/auricle';
import { decodeModel } from '../src/game/three/period-city/baked-model';

test('both ear roots tuck into the cheek and the lower helix rolls into a full lobe', async t => {
  const bytes = await readFile(new URL('../public/assets/models/nagisa/groom.glb', import.meta.url));
  const groom = await decodeModel(new Uint8Array(bytes).buffer);
  t.after(() => groom.dispose());
  const face = await readFile(new URL('../public/assets/models/hitomi/face.glb', import.meta.url));
  const head = new Mesh(await decodeModel(new Uint8Array(face).buffer), new MeshBasicMaterial({ side: DoubleSide }));
  t.after(() => { head.geometry.dispose(); head.material.dispose(); });
  const probe = new Raycaster();
  const p = groom.getAttribute('position'), n = groom.getAttribute('normal'), comb = n.clone();
  const tags = groom.getAttribute('_finish'), uv = groom.getAttribute('_surface'), ink = groom.getAttribute('color');
  fitAuricles(groom, 5);
  const ears = [];
  for (let i = 0; i < p.count; i++) {
    if (tags.getX(i) !== 5) {
      // The five cuts in this mesh have hand-combed normals.
      assert.ok(n.getX(i) === comb.getX(i) && n.getY(i) === comb.getY(i) && n.getZ(i) === comb.getZ(i));
      continue;
    }
    const u = (uv.getX(i) - .5) / .468, v = (.5 - uv.getY(i)) / .49;
    ears.push({ i, u, v, r: Math.hypot(u, v), x: 1000 * p.getX(i), y: 1000 * p.getY(i), light: ink.getX(i) });
  }
  for (const side of [-1, 1]) {
    // Follow the crest before it turns over onto the back of the ear.
    const crest = ears.filter(a => side * a.x > 0 && a.r > .85 && a.r < .9);
    const root = crest.filter(a => a.u > .8 && Math.abs(a.v) < .18);
    const rim = crest.filter(a => a.u < -.8 && Math.abs(a.v) < .18);
    assert.ok(root.length >= 3 && rim.length >= 3);
    // Probe the actual rest head. Its surface should hide the attachment
    // without poking back through the recessed floor of the canal.
    function clearance(i: number) {
      probe.ray.origin.fromBufferAttribute(p, i).setX(.15 * side);
      probe.ray.direction.set(-side, 0, 0);
      const hit = probe.intersectObject(head)[0];
      assert.ok(hit);
      return side * (p.getX(i) - hit.point.x);
    }
    assert.ok(root.every(a => clearance(a.i) < -.001), 'the attachment must sit under the temple');
    const canal = ears.filter(a => side * a.x > 0 && Math.hypot(a.u - .16, a.v + .13) < .092);
    assert.ok(canal.length >= 3 && canal.every(a => clearance(a.i) > .0005), 'clear the canal');
    assert.ok(Math.min(...root.map(a => a.light)) > .7 * Math.max(...rim.map(a => a.light)),
      'the attachment must not form a dark seam');
    const low = Math.min(...crest.map(a => a.y));
    const base = crest.filter(a => a.y < low + .5).map(a => side * a.x);
    assert.ok(Math.max(...base) - Math.min(...base) > 2.3, 'the lobe needs a broad base in front view');
  }
});
