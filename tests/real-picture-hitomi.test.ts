import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { PORTRAIT_BIT } from '../src/game/three/period-city/hitomi';
import { SPRITE_LADDER_ROWS } from '../src/game/three/period-city/street-sprites';
import { StreetWalkers } from '../src/game/three/period-city/walkers';

async function readFace() {
  const bytes = await readFile(new URL('../public/assets/models/hitomi/face.glb', import.meta.url));
  return decodeModel(new Uint8Array(bytes).buffer);
}

test('Hitomi preserves the mouth rim and has independent upper and lower eyelids', async t => {
  const face = await readFace();
  t.after(() => face.dispose());
  const p = face.getAttribute('position'), motion = face.getAttribute('_finish');
  const normal = face.getAttribute('normal');
  let drop = 0, lift = 0, nose = 0;
  const rims = new Set<number>();
  assert.ok(face.index!.count > 18000 && p.count > 3000);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) + 1.578, z = p.getZ(i);
    assert.ok(Number.isFinite(normal.getZ(i)));
    if (z > .133) { nose++; assert.ok(normal.getZ(i) > .72); }
    if (Math.abs(x) < .0001 && Math.abs(y - 1.51) < .0004 && z > .1149) {
      rims.add(Math.round(motion.getX(i) * 10000));
    }
    if (Math.abs(Math.abs(x) - .032) < .005 && y > 1.56 && y < 1.59 && z > .098) {
      drop = Math.min(motion.getY(i), drop);
      lift = Math.max(motion.getY(i), lift);
    }
  }
  assert.ok(nose > 0 && drop < -.006 && lift > .001);
  assert.deepEqual(rims, new Set([-139, 25]));
  // A full blink compresses each strip over the pupil. Reversing even
  // one triangle shows the wrong side of the eyelid under shop lights.
  const closed = (i: number) => p.getY(i) + motion.getY(i);
  let checked = 0;
  for (let i = 0; i < face.index!.count; i += 3) {
    const a = face.index!.getX(i), b = face.index!.getX(i + 1), c = face.index!.getX(i + 2);
    // The lash fibres project out of the eye plane and pivot past it.
    if (motion.getZ(a) < 0) continue;
    if (Math.abs(Math.abs(p.getX(a)) - .032) > .014 || Math.abs(p.getY(a)) > .008 || p.getZ(a) < .098) continue;
    const area = (p.getX(b) - p.getX(a)) * (closed(c) - closed(a)) - (p.getX(c) - p.getX(a)) * (closed(b) - closed(a));
    assert.ok(area > 0, 'closing the lid maintains winding');
    checked++;
  }
  assert.ok(checked >= 200);
});

test('close facial detail follows the lid crease, wing of the nose and rolled lips', async t => {
  const face = await readFace();
  t.after(() => face.dispose());
  const p = face.getAttribute('position'), motion = face.getAttribute('_finish');
  const skin: THREE.Vector3[] = [];
  for (let i = 0; i < p.count; i++) {
    if (motion.getZ(i) < 0 || p.getZ(i) < .08) continue;
    skin.push(new THREE.Vector3(p.getX(i) * 1000, 1578 + p.getY(i) * 1000, p.getZ(i) * 1000));
  }
  const section = (l: number, r: number, low: number, high: number) =>
    skin.filter(({ x, y }) => x > l && x < r && y > low && y < high);
  assert.ok(section(-20, 20, 1503, 1519).length >= 240);
  const projection = (samples: THREE.Vector3[]) => {
    assert.ok(samples.length);
    return Math.max(...samples.map(p => p.z));
  };
  const tip = projection(section(-4,4,1542,1547));
  const upper = projection(section(-2,2,1512,1516));
  const lower = projection(section(-2,2,1503,1508));
  assert.ok(upper > lower + 2 && upper < lower + 5, 'tubercle rolls forward over the lower lip');
  for (const side of [-1, 1]) {
    const span = (l: number, r: number, low: number, high: number) =>
      side < 0 ? section(-r, -l, low, high) : section(l, r, low, high);
    assert.ok(span(16, 48, 1570, 1589).length >= 250);
    assert.ok(span(4, 18, 1533, 1543).length >= 90);
    const at = (x: number, y: number) => {
      const points = span(x - .35, x + .35, y - .35, y + .35);
      assert.equal(points.length, 1);
      return points[0]!.z;
    };
    assert.ok(at(32, 1584) > at(32, 1587) + 2.5, 'lid projects beyond its crease');
    assert.ok(at(13.3, 1537) > at(8.5, 1537) + 4, 'nostril curves into the wing');
    assert.ok(at(6.1, 1505) > at(1.6, 1505) + .8, 'lower lip has a raised pad on either side');
    assert.ok(at(1.7, 1513.25) > at(6.4, 1513.25) + 2, 'central upper lip projects over the seam');
    const wing = projection(span(12.5,16,1539,1543));
    assert.ok(tip - wing > 8 && tip - wing < 13, 'the alar wing sits behind the rounded tip');
  }
});

test('the lower lip clears the chin and the cheek rolls back in three-quarter view', async t => {
  const face = await readFace();
  t.after(() => face.dispose());
  const p = face.getAttribute('position');
  for (const side of [-1, 1]) {
    let cheek = 0, chin = 0, lip = 0;
    for (let i = 0; i < p.count; i++) {
      const x = side * p.getX(i), y = p.getY(i) + 1.578, z = p.getZ(i);
      if (x < 0) continue;
      if (x < .02 && y > 1.472 && y < 1.494) chin = Math.max(chin, z);
      if (x < .012 && y > 1.502 && y < 1.508) lip = Math.max(lip, z);
      // Projecting onto an oblique axis catches an isolated peak
      // anywhere on the cheekbone, even between sampling columns.
      if (x > .025 && x < .061 && y > 1.538 && y < 1.562) cheek = Math.max(cheek, z + .78*x);
    }
    assert.ok(lip - chin > .003 && lip - chin < .009);
    assert.ok(cheek > .134 && cheek < .142);
  }
});

test('the open scalp rim recedes under the crown without narrowing the exposed forehead', async t => {
  const face = await readFace();
  t.after(() => face.dispose());
  const p = face.getAttribute('position');
  let crown = 0, temple = 0, forehead = 0;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + 1.578;
    if (y > 1.659) {
      crown++;
      assert.ok(Math.abs(p.getX(i)) < .053 && p.getZ(i) < .085);
    }
    if (Math.abs(y - 1.62) < .001) {
      temple = Math.max(temple, Math.abs(p.getX(i)));
      forehead = Math.max(forehead, p.getZ(i));
    }
  }
  assert.ok(crown > 8 && temple > .073 && forehead > .11);
});

test('the chin rolls back under the jaw and the temple paint varies across the turn', async t => {
  const face = await readFace();
  t.after(() => face.dispose());
  const p = face.getAttribute('position'), skin = face.getAttribute('color');
  const under: number[] = [], shades = new Set<number>();
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i)), y = p.getY(i) + 1.578, z = p.getZ(i);
    if (x < .001 && y < 1.464 && z > .07) under.push(z);
    if (x > .054 && y > 1.48 && y < 1.57 && z > .02 && z < .08) {
      shades.add(Math.round(255 * skin.getX(i)));
    }
  }
  assert.ok(under.length >= 3 && Math.max(...under) - Math.min(...under) > .014);
  assert.ok(shades.size > 12, 'shade smoothly through the edge of the print');
});

test('the arc behind each ear stays continuous from the hinge to the hairline', async t => {
  const face = await readFace();
  t.after(() => face.dispose());
  const p = face.getAttribute('position'), n = face.getAttribute('normal');
  for (const side of [-1, 1]) {
    // The exposed strip directly behind the ear used to lose a whole
    // column of control points at mid-height, creating a visible shelf.
    const arc: number[] = [];
    for (let i = 0; i < p.count; i++) {
      if (side*p.getX(i) > .06 && p.getZ(i) > -.015 && p.getZ(i) < 0
        && p.getY(i) > -.048 && p.getY(i) < .013) arc.push(i);
    }
    arc.sort((a, b) => p.getY(a) - p.getY(b));
    assert.ok(arc.length > 0 && p.getY(arc[0]!) < -.045 && p.getY(arc.at(-1)!) > .009);
    for (const [i, v] of arc.entries()) {
      assert.ok(n.getY(v) > -.7 && n.getY(v) < .05, 'no horizontal ledge');
      if (i) assert.ok(p.getY(v) - p.getY(arc[i - 1]!) < .005);
    }
  }
});

test('eyelashes move with the lids and remain separate from the skin in both poses', async t => {
  const face = await readFace();
  t.after(() => face.dispose());
  const p = face.getAttribute('position'), motion = face.getAttribute('_finish');
  const indices = face.index!, count = [0, 0];
  for (let i = 0; i < indices.count; i += 3) {
    const tri = [0, 1, 2].map(j => indices.getX(i + j));
    const fibres = tri.filter(v => motion.getZ(v) < 0);
    if (!fibres.length) continue;
    assert.equal(fibres.length, 3);
    const side = p.getX(tri[0]!) > 0 ? 1 : 0;
    count[side] = count[side]! + 1;
    for (const v of tri) {
      assert.equal(motion.getX(v), 0);
      assert.ok(Math.abs(motion.getY(v)) > 0 && p.getZ(v) > .083);
    }
    for (const blink of [0, .5, 1]) {
      const [a, b, c] = tri.map(v => new THREE.Vector3(p.getX(v), p.getY(v) + blink * motion.getY(v), p.getZ(v)));
      assert.ok(new THREE.Triangle(a!, b!, c!).getArea() > 1e-9);
    }
  }
  assert.ok(count[0]! > 90);
  assert.equal(count[0], count[1]);
});

test('five independent casts shade the brow while leaving the nose exposed', async t => {
  const face = await readFace();
  t.after(() => face.dispose());
  const p = face.getAttribute('position'), masks = face.getAttribute('_surface'), motion = face.getAttribute('_finish');
  const casts = Array.from({ length: 5 }, () => [] as number[]);
  let creases = 0, exposed = 0;
  for (let i = 0; i < p.count; i++) {
    if (motion.getZ(i) < 0) continue;
    assert.ok(motion.getZ(i) <= 1);
    if (motion.getZ(i) > .1 && p.getZ(i) > .09) creases++;
    const values = [masks.getX(i), masks.getY(i), masks.getZ(i)];
    assert.ok(values.every(v => Number.isInteger(v) && v >= 0 && v <= 4095));
    assert.ok(values[2]! < 64);
    if (p.getZ(i) > .129) {
      assert.deepEqual(values, [0, 0, 0]);
      exposed++;
    }
    if (p.getY(i) > .022 && p.getZ(i) > .088) {
      casts.forEach((cast, j) => cast.push((values[j >> 1]! >> (6 * (j & 1))) & 63));
    }
  }
  assert.ok(exposed > 0 && creases > 40);
  assert.ok(casts.every(cast => Math.max(...cast) > 30));
  assert.equal(new Set(casts.map(cast => cast.join(','))).size, 5);
});

test('close faces follow supporters, ordinary pedestrians and cyclists through distance changes', async t => {
  const names = ['fan-cheer', 'denim', 'rider-housewife', 'tourist'];
  const walkers = new StreetWalkers(names.length, undefined, null, readFace);
  const mesh = walkers.mesh;
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), names.length);
  t.after(() => { cards.geometry.dispose(); cards.material.dispose(); cards.dispose(); });
  const channel = () => new THREE.InstancedBufferAttribute(new Float32Array(4 * names.length), 4);
  const a = channel(), b = channel();
  names.forEach((name, i) => {
    const row = SPRITE_LADDER_ROWS.findIndex(r => r.name === name);
    assert.ok(row >= 0);
    a.setXYZW(i, row, 0, i === 1 ? 1 : 0, .12);
    b.setXYZW(i, .5, .8, 1, 8191 - i);
    cards.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i === 3 ? 41 : i, 0, 0));
  });
  const update = (x: number) => walkers.update(cards, a, b, { x, z: 0 }, 1, 1);
  const pose = (m: THREE.BatchedMesh, i: number) => {
    const value = new THREE.Vector4();
    m.getColorAt(i, value);
    return value;
  };
  update(0);
  assert.equal(pose(mesh, 0).w, 8191);
  await walkers.ready;
  update(0);
  const faces = mesh.getObjectByName('Hitomi / street portraits') as THREE.BatchedMesh;
  assert.ok(faces && faces.isBatchedMesh);
  assert.equal(faces.material, mesh.material);
  assert.equal(faces.customDepthMaterial, mesh.customDepthMaterial);
  assert.equal(faces.instanceCount, 3);
  assert.ok(faces.geometry.index!.array instanceof Uint16Array);
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(mesh.getMatrixAt(i, new THREE.Matrix4()), faces.getMatrixAt(i, new THREE.Matrix4()));
    const head = pose(faces, i), body = pose(mesh, i);
    assert.equal(body.w, 8191 - i + PORTRAIT_BIT);
    body.w -= PORTRAIT_BIT;
    assert.deepEqual(head, body);
    const range = faces.getGeometryRangeAt(faces.getGeometryIdAt(i))!;
    const cloth = faces.geometry.getAttribute('garment');
    assert.equal(cloth.getX(range.vertexStart), i === 2 ? 7 : 0);
    // Primary locks and fine flyaways are separate so the close cut
    // can replace just the larger sections without losing strand tips.
    const pattern = faces.geometry.getAttribute('pattern');
    const banks = new Set<number>();
    const pos = faces.geometry.getAttribute('position'), seam = new Set<number>();
    for (let v = range.vertexStart; v < range.vertexStart + range.vertexCount; v++) {
      if (Math.abs(pos.getX(v)) < .0001 && Math.abs(pos.getY(v) - 1.51) < .00045 && pos.getZ(v) > .1149)
        seam.add(pos.getY(v));
      if (cloth.getW(v) < 12 || cloth.getW(v) > 15) continue;
      assert.equal(cloth.getX(v), i === 2 ? 7 : 0);
      assert.ok(pattern.getX(v) >= 0 && pattern.getX(v) <= 1);
      assert.ok(pattern.getY(v) >= 0 && pattern.getY(v) <= 1);
      banks.add(Math.floor(-pattern.getZ(v)));
    }
    assert.equal(seam.size, i === 0 ? 2 : 1, 'only the moving cheer mouth keeps the opening');
    assert.deepEqual(banks, i === 0 ? new Set([1,3,5,7]) : new Set([1,5]));
    assert.equal(cloth.getZ(range.vertexStart), i === 0 ? 2 : 0);
    assert.ok(cloth.getW(range.vertexStart) >= 48);
  }
  assert.equal(pose(mesh, 3).w, 8188);
  update(41);
  assert.equal(pose(mesh, 3).w, 8188 + PORTRAIT_BIT);
  assert.equal(pose(faces, 0).w, 8188);
  assert.ok(!faces.getVisibleAt(1) && !faces.getVisibleAt(2));
  walkers.clear();
  assert.equal(faces.getVisibleAt(0), false);
  mesh.dispose();
  assert.equal(faces.parent, null);
});

test('leaving before the portrait loads cancels the request and leaves no extra batch', async () => {
  const walkers = new StreetWalkers(1, undefined, null, signal => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('unloaded')), { once: true });
  }));
  walkers.mesh.dispose();
  await walkers.ready;
  assert.equal(walkers.mesh.children.length, 0);
});

test('a malformed portrait leaves the original face visible and releases the decoded buffer', async t => {
  const warning = t.mock.method(console, 'warn', () => undefined);
  const damaged = new THREE.BufferGeometry();
  let disposed = false;
  damaged.addEventListener('dispose', () => { disposed = true; });
  const walkers = new StreetWalkers(1, undefined, null, async () => damaged);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), 1);
  t.after(() => { walkers.mesh.dispose(); cards.geometry.dispose(); cards.material.dispose(); cards.dispose(); });
  await walkers.ready;
  assert.ok(disposed);
  assert.equal(warning.mock.callCount(), 1);
  const row = SPRITE_LADDER_ROWS.findIndex(r => r.name === 'fan-cheer');
  const a = new THREE.InstancedBufferAttribute(new Float32Array([row, 0, 0, 0]), 4);
  const b = new THREE.InstancedBufferAttribute(new Float32Array([0, 1, 1, 7]), 4);
  walkers.update(cards, a, b, { x: 0, z: 0 }, 0, 1);
  const pose = new THREE.Vector4();
  walkers.mesh.getColorAt(0, pose);
  assert.equal(pose.w, 7);
  assert.ok(walkers.mesh.getVisibleAt(0));
  assert.equal(walkers.mesh.children.length, 0);
});
