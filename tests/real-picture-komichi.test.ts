import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { FLORA_KIND } from '../src/game/three/period-city/flora';
import { Komichi } from '../src/game/three/period-city/komichi';
import { SPRITE_LADDER_ROWS } from '../src/game/three/period-city/street-sprites';
import { measureTrunk } from '../src/game/three/period-city/trunk-section';
import { StreetWalkers } from '../src/game/three/period-city/walkers';
import { createRealStreetTree, setStreetSpecies } from '../src/game/three/real/nature-trees';

async function read(name: string, signal: AbortSignal) {
  const path = new URL('../public/assets/models/komichi/' + name + '.glb', import.meta.url);
  const bytes = await readFile(path, { signal });
  return decodeModel(new Uint8Array(bytes).buffer);
}

test('the sailor blouse carries continuous shading across the chest folds', async t => {
  const signal = new AbortController().signal;
  for (const key of ['sailor', 'sailor-rain']) {
    const mesh = await read(key, signal);
    t.after(() => mesh.dispose());
    const p = mesh.getAttribute('position'), n = mesh.getAttribute('normal');
    const cloth = mesh.getAttribute('_finish'), c = mesh.getAttribute('color');
    const chest = (i: number) => cloth.getX(i) === 0 && Math.floor(cloth.getZ(i) / 8) === 2 &&
      p.getY(i) > 1.102 && p.getY(i) < 1.341 && p.getZ(i) > .05 && Math.abs(p.getX(i)) > .04;
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    let triangles = 0;
    for (let i = 0; i < mesh.index!.count; i += 3) {
      const tri = [0,1,2].map(k => mesh.index!.getX(i + k));
      if (!tri.every(chest)) continue;
      triangles++;
      for (let k = 0; k < 3; k++) {
        const u = tri[k]!, v = tri[(k+1)%3]!;
        a.fromBufferAttribute(n,u);
        b.fromBufferAttribute(n,v);
        assert.ok(a.dot(b) > .65, key + ' smooth crease normals');
        assert.ok(Math.abs(c.getX(u)-c.getX(v)) < .4, key + ' continuous baked shadow');
      }
    }
    assert.ok(triangles > 500, key + ' sampled folds');
  }
});

test('the tucked blouse clears the skirt and the yukata has a lined opening below the wrist', async t => {
  const signal = new AbortController().signal;
  for (const weather of ['', '-rain']) {
    const blouse = await read('sailor' + weather, signal);
    const robe = await read('yukata' + weather, signal);
    t.after(() => { blouse.dispose(); robe.dispose(); });

    const p = blouse.getAttribute('position'), f = blouse.getAttribute('_finish');
    let tucked = 0;
    for (let i = 0; i < p.count; i++) {
      if (f.getX(i) !== 0 || Math.floor(f.getZ(i) / 8) !== 2 || p.getY(i) >= 1.021) continue;
      // The skirt moves with a different joint. Leave some ease inside
      // its 163 × 135 mm waist radii, including the outermost gather.
      assert.ok(Math.hypot(p.getX(i) / .163, p.getZ(i) / .135) < .97, 'white hem inside the waistband');
      tucked++;
    }
    assert.ok(tucked > 0);

    const sleeve = robe.getAttribute('position'), finish = robe.getAttribute('_finish');
    let cotton = Infinity, lining = Infinity;
    for (let i = 0; i < sleeve.count; i++) {
      if (finish.getX(i) !== -2) continue;
      const layer = Math.floor(finish.getZ(i) / 8);
      if (layer === 25) cotton = Math.min(cotton,sleeve.getY(i));
      if (layer === -1) lining = Math.min(lining,sleeve.getY(i));
    }
    assert.ok(cotton > .6 && cotton < .71, 'hanging sleeve below the hand');
    assert.ok(lining >= cotton && lining - cotton < .02, 'facing returns inside the printed cuff');
  }
});

test('the denim zip bends continuously from the rolled hem into the collar', async t => {
  for (const key of ['blouson', 'blouson-rain']) {
    const model = await read(key, new AbortController().signal);
    t.after(() => model.dispose());
    const p = model.getAttribute('position'), f = model.getAttribute('_finish');
    const stand: THREE.Vector3[] = [];
    for (let i = 0; i < p.count; i++) {
      if (f.getX(i) !== 0 || Math.floor(f.getZ(i) / 8) !== 0 || Math.abs(p.getX(i)) > .0005) continue;
      if (p.getZ(i) > .092 && p.getY(i) < 1.34) stand.push(new THREE.Vector3().fromBufferAttribute(p, i));
    }
    stand.sort((a, b) => a.y - b.y);
    assert.ok(stand.length > 35 && stand[0]!.y < .78 && stand.at(-1)!.y > 1.32, key + ' full zip stand');
    // The stiff tape cannot buckle as sharply as the neighbouring cloth.
    for (let i = 1; i < stand.length; i++) {
      const step = stand[i]!.clone().sub(stand[i - 1]!);
      assert.ok(Math.abs(step.z) <= .7 * step.y + .0002, key + ' zip follows the chest');
    }
  }
});

test('the dry blouson opens below the pockets and the rain cut closes over the jersey', async t => {
  for (const wet of [false, true]) {
    const key = wet ? 'blouson-rain' : 'blouson';
    const model = await read(key, new AbortController().signal);
    t.after(() => model.dispose());
    const p = model.getAttribute('position'), f = model.getAttribute('_finish');
    const jersey = new THREE.Box3();
    for (let i = 0; i < p.count; i++) {
      // The undyed rib insert sits on the centre front behind the two
      // facings. Exclude the collar and placket hardware above it.
      if (f.getX(i) || Math.floor(f.getZ(i) / 8) !== -1 || f.getY(i) < .89) continue;
      if (p.getY(i) > 1.32 || p.getZ(i) < .128 || Math.abs(p.getX(i)) > .035) continue;
      jersey.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i));
    }
    assert.ok(!jersey.isEmpty() && jersey.max.y > 1.29, key);
    assert.ok(Math.abs(jersey.min.y - (wet ? 1.28 : 1.15)) < .015, key + ' slider height');
    const width = jersey.max.x - jersey.min.x;
    assert.ok(wet ? width < .025 : width > .055, key + ' separated facings');
  }
});

test('the blouson yokes wrap the chest and the lapped seams reach the waistband', async t => {
  const signal = new AbortController().signal;
  for (const key of ['blouson', 'blouson-rain']) {
    const model = await read(key, signal);
    t.after(() => model.dispose());
    const p = model.getAttribute('position'), f = model.getAttribute('_finish');
    for (const side of [-1, 1]) {
      const panel: THREE.Vector3[] = [], shell: THREE.Vector3[] = [];
      const dart = new THREE.Box3();
      for (let i = 0; i < p.count; i++) {
        if (f.getX(i) !== 0 || p.getZ(i) < .054) continue;
        const x = p.getX(i) * side, y = p.getY(i);
        const layer = Math.floor(f.getZ(i) / 8);
        if (layer === 8 && x > .026 && x < .05 && y > .81 && y < 1.132 && p.getZ(i) > .1) {
          dart.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i));
        }
        if (x <= .03 || x >= .14 || y <= 1.252 || y >= 1.32) continue;
        if (layer === 8) panel.push(new THREE.Vector3().fromBufferAttribute(p, i));
        if (layer === 0) shell.push(new THREE.Vector3().fromBufferAttribute(p, i));
      }
      const span = new THREE.Box3().setFromPoints(panel).getSize(new THREE.Vector3());
      assert.ok(span.x > .09 && span.y > .05 && span.z > .05, key + ' shaped yoke');
      const seam = dart.getSize(new THREE.Vector3());
      assert.ok(seam.y > .29 && seam.z > .013 && seam.x > .012, key + ' folded seam runs into the waist');
      // Allow one diagonal of the underlying mesh plus the turned seam.
      assert.ok(panel.every(point => shell.some(v => point.distanceTo(v) < .024)), key + ' yoke stays on the shell');
    }
  }
});

test('the sleeve head rolls forward of the upper arm in both walking and umbrella poses', async () => {
  const signal = new AbortController().signal;
  for (const cut of ['salaryman', 'office', 'trench', 'blouson', 'sailor', 'yukata', 'cardigan', 'jumper']) {
    for (const key of [cut, cut + '-rain']) {
      const model = await read(key, signal);
      const p = model.getAttribute('position'), finish = model.getAttribute('_finish');
      // Measure the centre of each cross-section on the free sleeve.
      // The elbow sits behind the shoulder as the relaxed hand falls forward.
      const arm = new THREE.Box3(), cap = new THREE.Box3(), elbow = new THREE.Box3();
      for (let i = 0; i < p.count; i++) {
        if (finish.getX(i) !== -2) continue;
        const y = p.getY(i);
        if (y > 1.036 && y < 1.106) elbow.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i));
        if (y > 1.142 && y < 1.194) arm.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i));
        if (y > 1.332 && y < 1.378) cap.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i));
      }
      model.dispose();
      assert.ok(!arm.isEmpty() && !cap.isEmpty(), key);
      const pitch = cap.getCenter(new THREE.Vector3()).z - arm.getCenter(new THREE.Vector3()).z;
      assert.ok(pitch > .01 && pitch < .04, key + ' sleeve pitch');
      if (cut !== 'yukata') {
        const width = elbow.max.x - elbow.min.x;
        assert.ok(width > .092 && width < .126, key + ' elbow fits under the sleeve');
      }
    }
  }
});

test('trouser hems slope over the shoe and the pressed crease stands proud of the shin', async t => {
  const model = await read('slacks', new AbortController().signal);
  t.after(() => model.dispose());
  const p = model.getAttribute('position'), cloth = model.getAttribute('_finish'), grain = model.getAttribute('_surface');
  for (const side of [-1, 1]) {
    let front = Infinity, back = Infinity, ridge = -Infinity, beside = -Infinity;
    for (let i = 0; i < p.count; i++) {
      if (cloth.getX(i) !== side || Math.floor(cloth.getZ(i) / 8) !== 9) continue;
      const y = p.getY(i), z = p.getZ(i);
      if (z > .06) front = Math.min(front, y);
      if (z < -.06) back = Math.min(back, y);
      if (y < .32 || y > .35 || z < .05) continue;
      const distance = Math.abs(grain.getX(i) - .5);
      if (distance < .01) ridge = Math.max(ridge, z);
      else if (distance < .08) beside = Math.max(beside, z);
    }
    assert.ok(back > .06 && front < .11 && front - back > .014, 'heel hangs lower than the laces');
    assert.ok(ridge - beside > .002 && ridge - beside < .009, 'narrow crease pressed down the front');
  }
});

test('Komichi changes wardrobe without duplicating a walker or altering step, stature, dye or bearing', async t => {
  const names = ['salaryman', 'office-lady', 'trench', 'umbrella-office-lady', 'umbrella-salaryman', 'umbrella-trench', 'shopper', 'schoolboy', 'fan', 'tourist', 'fan-cheer'];
  const walkers = new StreetWalkers(names.length, undefined, null, null, read);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), names.length);
  const channel = () => new THREE.InstancedBufferAttribute(new Float32Array(4 * names.length), 4);
  const a = channel(), b = channel();
  names.forEach((name, i) => {
    a.setXYZW(i, SPRITE_LADDER_ROWS.findIndex(r => r.name === name), 0, 1, i * .14);
    b.setXYZW(i, i * .5, .84, 1.01, 3);
    cards.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i, .26, 0));
  });
  const update = (z: number) => walkers.update(cards, a, b, { x: 0, z }, 2.11, 1);
  const body = walkers.mesh;
  t.after(() => { cards.geometry.dispose(); cards.material.dispose(); cards.dispose(); body.dispose(); });
  await walkers.ready;
  const close = body.getObjectByName('Komichi / commuters') as THREE.BatchedMesh;
  assert.ok(close);
  assert.ok(body.geometry.index!.array instanceof Uint16Array);
  update(0);
  assert.equal(body.instanceCount, names.length);
  assert.equal(close.instanceCount, names.length - 1);
  assert.ok(body.castShadow && !close.castShadow && close.receiveShadow);
  const visibility = () => names.map((_, i) => body.getVisibleAt(i));
  const cameraPass = names.map(name => name === 'fan-cheer');
  assert.deepEqual(visibility(), cameraPass);
  const camera = new THREE.PerspectiveCamera();
  const pass = [{} as THREE.WebGLRenderer, new THREE.Scene(), camera, camera,
    body.geometry, body.customDepthMaterial!, new THREE.Group()] as const;
  body.onBeforeShadow(...pass);
  assert.ok(visibility().every(Boolean));
  let detailed = 0, casters = 0;
  for (let i = 0; i < close.instanceCount; i++) {
    const a = new THREE.Matrix4(), b = new THREE.Matrix4();
    body.getMatrixAt(i, a);
    close.getMatrixAt(i, b);
    assert.ok(a.equals(b));
    detailed += close.getGeometryRangeAt(close.getGeometryIdAt(i))!.indexCount;
    casters += body.getGeometryRangeAt(body.getGeometryIdAt(i))!.indexCount;
  }
  assert.ok(casters < .3 * detailed, 'the light sees the lighter outfit');
  body.onAfterShadow(...pass);
  assert.deepEqual(visibility(), cameraPass, 'restore the close outfits before the camera draws');
  assert.equal(Array.from(walkers.covered.array).filter(Boolean).length, names.length);
  const g = close.geometry, cloth = g.getAttribute('garment'), p = g.getAttribute('position');
  for (let i = 0; i < 6; i++) {
    const range = close.getGeometryRangeAt(close.getGeometryIdAt(i))!;
    assert.ok(range.indexCount > 27000);
    const v = Array.from({ length: range.vertexCount }, (_, k) => range.vertexStart + k);
    assert.ok(v.some(j => p.getY(j) < .01 && cloth.getY(j) > .5), 'separate heel block');
    assert.ok(v.some(j => cloth.getW(j) === 8 && cloth.getX(j) === -2));
    assert.equal(v.some(j => cloth.getW(j) === 8 && cloth.getX(j) === 2), i < 3, 'dry arm swings, umbrella sleeve stays up');
    const cut = g.getAttribute('pattern');
    const fingers = (joint: number) => v.filter(j => cloth.getW(j) === 19 && cloth.getX(j) === joint && cut.getZ(j) > 1.5);
    assert.ok(fingers(-2).length > 600, 'a continuous hand on the swinging arm');
    assert.equal(fingers(0).length > 600, i >= 3, 'only the umbrella hand stays with the shaft');
    assert.equal(fingers(2).length > 600, i < 3, 'empty right hand swings independently');
    assert.equal(v.filter(j => cloth.getW(j) === 35).length > 400, i >= 3, 'separate umbrella hardware');
    assert.equal(v.filter(j => cloth.getW(j) === 9).length > 500, !names[i].includes('office'), 'pressed wool follows both leg joints');
    assert.ok(v.every(j => Number.isInteger(cloth.getW(j)) && Math.abs(cloth.getZ(j)) <= 2));
  }
  assert.ok(walkers.feet.array.every(Number.isFinite));
  assert.ok(Math.abs(walkers.feet.getX(0) - Math.sin(2.11 * .84 * 2 * Math.PI)) < 1e-5);
  assert.ok(Math.abs(walkers.feet.getY(0) - Math.cos(2.11 * .84 * 2 * Math.PI)) < 1e-5);
  assert.ok(walkers.feet.getW(0) > walkers.feet.getW(1), 'correct lateral offsets for pumps and oxfords');
  update(38);
  body.onBeforeShadow(...pass);
  body.onAfterShadow(...pass);
  assert.ok(walkers.feet.array.every(value => value === 0), 'no stale contacts after a distance change');
  for (let i = 0; i < names.length - 1; i++) {
    assert.equal(close.getVisibleAt(i), false);
    assert.equal(body.getVisibleAt(i), true);
    const m = new THREE.Matrix4(), n = new THREE.Matrix4();
    const q = new THREE.Vector4(), r = new THREE.Vector4();
    body.getMatrixAt(i, m); close.getMatrixAt(i, n);
    body.getColorAt(i, q); close.getColorAt(i, r);
    assert.ok(m.equals(n) && q.equals(r));
  }
  update(80);
  assert.ok(walkers.covered.array.every(bit => bit === 0));
  update(0);
  walkers.clear();
  assert.equal(close.getVisibleAt(0), false);
});

test('near planting follows the leaning stem, returns pooled beds and restores the original distant batch', async t => {
  const green = new Komichi(read);
  await green.ready;
  assert.equal(green.group.children.length, 5);
  const asset = (key: string) => green.group.getObjectByName('Komichi / ' + key) as THREE.InstancedMesh;
  const tree = createRealStreetTree(12, ['ginkgo'], 1);
  tree.scale.setScalar(.72);
  tree.position.set(15, 1.5, 7);
  setStreetSpecies(tree, 'ginkgo', 1.2);
  tree.updateMatrixWorld(true);
  const bed = tree.children.find(o => o.userData.kerbPlanter)!;
  const trunk = tree.children.find(o => o.userData.streetSpecies) as THREE.LOD;
  const profile = measureTrunk((trunk.levels[0].object.children[0] as THREE.Mesh).geometry)!;
  const chunk = new THREE.Group();
  chunk.position.set(10,0,1);
  const old = new THREE.BatchedMesh(4, 32, 40, new THREE.MeshBasicMaterial());
  const geometry = new THREE.BoxGeometry();
  const id = old.addGeometry(geometry);
  t.after(() => { green.dispose(); old.dispose(); geometry.dispose(); });
  for (const kind of [FLORA_KIND.susuki, FLORA_KIND.bush, FLORA_KIND.sward]) {
    const pos = new THREE.Vector3(kind, 1.51, 2);
    const slot = old.addInstance(id);
    old.setMatrixAt(slot, new THREE.Matrix4().setPosition(pos));
    old.setColorAt(slot, new THREE.Color(.41,.13,.04));
    green.plant(chunk, old, slot, kind, pos);
  }
  const frame = (camera: THREE.Vector3) => {
    green.begin(); green.visit(chunk, camera); green.place(camera, [tree]);
  };
  frame(tree.position);
  assert.equal(asset('tsutsuji').count, 5);
  assert.equal(asset('susuki').count, 1);
  assert.equal(asset('michikusa').count, 1);
  assert.equal(asset('shichu').count, 1);
  assert.equal(bed.children[2].visible, false);
  assert.equal(old.getVisibleAt(1), false);
  const support = new THREE.Matrix4();
  asset('shichu').getMatrixAt(0, support);
  const collar = new THREE.Vector3(0,1.1,0).applyMatrix4(support);
  const expected = new THREE.Vector3(profile.tie.x,1.85,profile.tie.z).applyMatrix4(trunk.matrixWorld);
  assert.ok(collar.distanceTo(expected) < .0001);
  frame(new THREE.Vector3(63, 0, 10));
  assert.ok(green.group.children.every(m => !m.visible));
  assert.ok(bed.children[2].visible);
  assert.ok(old.getVisibleAt(1));
  setStreetSpecies(tree, 'ginkgo');
  frame(tree.position);
  assert.equal(asset('nebari').count, 1);
  assert.equal(asset('shichu').count, 0);
  assert.equal(asset('michikusa').count, 4);
  green.group.visible = false;
  frame(tree.position);
  assert.ok(old.getVisibleAt(0) && old.getVisibleAt(2));
});

test('leaving during streaming releases the models that arrive later', async () => {
  const signals: AbortSignal[] = [];
  let released = 0;
  const load = async (_: string, signal: AbortSignal) => {
    signals.push(signal);
    const mesh = new THREE.BoxGeometry();
    mesh.addEventListener('dispose', () => released++);
    return mesh;
  };
  const city = new Komichi(load);
  const people = new StreetWalkers(2, undefined, null, null, load);
  city.dispose(); people.mesh.dispose();
  await Promise.all([city.ready, people.ready]);
  assert.ok(signals.every(s => s.aborted));
  assert.equal(signals.length, 30); // Five verge models, fifteen commuter pieces, six visitor cuts and four knits.
  assert.equal(released, signals.length);
  assert.equal(city.group.children.length, 0);
  assert.equal(people.mesh.children.length, 0);
});

test('a crowded verge keeps the nearest plants and hands every other slot back to the distance mesh', async t => {
  const green = new Komichi(read);
  await green.ready;
  const hedge = green.group.getObjectByName('Komichi / tsutsuji') as THREE.InstancedMesh;
  const limit = hedge.instanceMatrix.count;
  const old = new THREE.BatchedMesh(limit + 5, 32, 40, new THREE.MeshBasicMaterial());
  const geometry = new THREE.BoxGeometry();
  const id = old.addGeometry(geometry);
  const chunk = new THREE.Group();
  t.after(() => { green.dispose(); old.dispose(); geometry.dispose(); });
  for (let i = 0; i < limit + 5; i++) {
    const p = new THREE.Vector3(.5*i, 0, 1), slot = old.addInstance(id);
    old.setMatrixAt(slot, new THREE.Matrix4().setPosition(p));
    old.setColorAt(slot, new THREE.Color(.2,.4,.12));
    green.plant(chunk, old, slot, FLORA_KIND.bush, p);
  }
  for (const fromLeft of [true, false, true]) {
    const camera = new THREE.Vector3(fromLeft ? 0 : 20, 1.6, 0);
    green.begin(); green.visit(chunk, camera); green.place(camera);
    assert.equal(hedge.count, limit);
    for (let i = 0; i < limit + 5; i++) assert.equal(old.getVisibleAt(i), fromLeft ? i >= limit : i < 5);
  }
  green.begin(); green.place(new THREE.Vector3());
  assert.equal(hedge.count, 0);
  for (let i = 0; i < limit + 5; i++) assert.equal(old.getVisibleAt(i), true);
});

test('a missing close model never removes the original pedestrian or plant', async t => {
  t.mock.method(console, 'warn', () => undefined);
  const unavailable = async () => { throw new Error('offline'); };
  const city = new Komichi(unavailable);
  const people = new StreetWalkers(1, undefined, null, null, unavailable);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), 1);
  const slot = new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 1, .11]), 4);
  t.after(() => {
    city.dispose(); people.mesh.dispose();
    cards.geometry.dispose(); cards.material.dispose(); cards.dispose();
  });
  await Promise.all([city.ready, people.ready]);
  people.update(cards, slot, slot, { x: 0, z: 0 }, 3, 1);
  assert.equal(people.mesh.getVisibleAt(0), true);
  assert.equal(people.covered.getX(0), 1);
  const tree = createRealStreetTree(3, ['ginkgo'], .83);
  setStreetSpecies(tree, 'ginkgo', .1);
  tree.updateMatrixWorld(true);
  city.begin(); city.place(tree.position, [tree]);
  const bed = tree.children.find(o => o.userData.kerbPlanter)!;
  assert.equal(bed.children[2].visible, true);
});

test('both faces of the near planting carry a range of sky visibility and preserve their material tags', async () => {
  for (const key of ['tsutsuji', 'michikusa', 'susuki', 'nebari']) {
    const mesh = await read(key, new AbortController().signal);
    try {
      const type = mesh.getAttribute('_finish'), uv = mesh.getAttribute('_surface');
      const tags = new Set<number>();
      let low = 1, high = 0;
      for (let i = 0; i < type.count; i++) {
        const part = type.getZ(i);
        tags.add(part);
        if (part !== 1 && part !== 2) continue;
        const sky = uv.getZ(i);
        assert.ok(sky >= 0 && sky <= 1, key);
        low = Math.min(low, sky);
        high = Math.max(high, sky);
      }
      assert.ok(high - low > .12, key + ' has shaded and exposed leaves');
      assert.ok(tags.has(1));
      if (key === 'nebari') assert.ok(tags.has(4) && tags.has(5));
      if (key === 'tsutsuji' || key === 'susuki') assert.ok(tags.has(2));
    } finally {
      mesh.dispose();
    }
  }
});

test('an isolated missing wrist mesh preserves that hand and the other detailed accessories', async t => {
  t.mock.method(console, 'warn', () => undefined);
  const walkers = new StreetWalkers(1, undefined, null, null, async (name, signal) => {
    if (name === 'carrying') throw Error('one unavailable model');
    return read(name, signal);
  });
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), 1);
  t.after(() => { cards.geometry.dispose(); cards.material.dispose(); cards.dispose(); walkers.mesh.dispose(); });
  await walkers.ready;
  const row = SPRITE_LADDER_ROWS.findIndex(r => r.name === 'umbrella-salaryman');
  const a = new THREE.InstancedBufferAttribute(new Float32Array([row, 0, 0, .26]), 4);
  const b = new THREE.InstancedBufferAttribute(new Float32Array([0, .75, 1, 0]), 4);
  walkers.update(cards, a, b, { x: 0, z: 3 }, 0, 1);
  const close = walkers.mesh.getObjectByName('Komichi / commuters') as THREE.BatchedMesh;
  const cloth = close.geometry.getAttribute('garment'), p = close.geometry.getAttribute('position');
  const range = close.getGeometryRangeAt(close.getGeometryIdAt(0))!;
  let left = 0, right = 0, frame = 0;
  for (let i = range.vertexStart; i < range.vertexStart + range.vertexCount; i++) {
    if (cloth.getW(i) === 35) frame++;
    if (cloth.getW(i) !== 19) continue;
    if (cloth.getX(i) === -2 && p.getY(i) < .86) left++;
    if (cloth.getX(i) === 0 && p.getY(i) < 1.23) right++;
  }
  assert.ok(left > 20 && left < 250, 'original hand remains on the bag');
  assert.ok(right > 900 && frame > 400, 'articulated grip and hardware remain');
});

test('visitor cuts keep their prints, uniform skirts, umbrella pose and luggage in the close batch', async t => {
  const guests = ['yukata-woman', 'umbrella-yukata-man', 'maiko', 'umbrella-maiko',
    'schoolgirl', 'umbrella-schoolgirl', 'sukeban', 'denim', 'umbrella-denim', 'tourist', 'tourist', 'tourist'];
  const walkers = new StreetWalkers(guests.length, undefined, null, null, read);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), guests.length);
  t.after(() => { cards.geometry.dispose(); cards.material.dispose(); cards.dispose(); walkers.mesh.dispose(); });
  const channel = () => new THREE.InstancedBufferAttribute(new Float32Array(4 * guests.length), 4);
  const a = channel(), b = channel();
  guests.forEach((name, i) => {
    a.setXYZW(i, SPRITE_LADDER_ROWS.findIndex(row => row.name === name), 0, 1, (i % 3) * .4);
    b.setXYZW(i, 0, .85, 1, name.includes('denim') ? 5 : 0);
    cards.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i, 0, 0));
  });
  await walkers.ready;
  walkers.update(cards, a, b, { x: 0, z: 0 }, 1.25, 1);
  const batch = walkers.mesh.getObjectByName('Komichi / commuters') as THREE.BatchedMesh;
  const cloth = batch.geometry.getAttribute('garment'), p = batch.geometry.getAttribute('position');
  const kit = new Set<number>();
  guests.forEach((name, i) => {
    const id = batch.getGeometryIdAt(i);
    const range = batch.getGeometryRangeAt(id)!;
    const print = name.includes('maiko') ? 27 : name.includes('yukata-man') ? 26 : name.includes('yukata') ? 25 : 8;
    let left = 0, right = 0, raised = 0, skirt = 0, hem = Infinity, collar = 0, slacks = 0;
    const neck = new Set<number>();
    const pockets = [new THREE.Box3(), new THREE.Box3()] as const;
    for (let j = range.vertexStart; j < range.vertexStart + range.vertexCount; j++) {
      const patch = cloth.getW(j), joint = cloth.getX(j);
      if (patch === 10) { skirt++; hem = Math.min(hem, p.getY(j)); }
      if (patch === 9 && Math.abs(joint) === 1) slacks++;
      if (patch === -1 && p.getY(j) > 1.32 && p.getY(j) < 1.45) collar++;
      // The jersey returns inside the neck all the way around. The
      // yukata instead leaves space under the cotton at the nape.
      if (patch === -1 && joint === 0 && p.getY(j) > 1.416 && p.getY(j) < 1.445) {
        const x = p.getX(j), z = p.getZ(j) - .01;
        if (Math.hypot(x, z) < .058)
          neck.add(Math.floor((Math.atan2(x, z) + Math.PI) * 4 / Math.PI) % 8);
      }
      if (patch !== print) continue;
      if (patch === 8 && joint === 0 && p.getY(j) > .88 && p.getY(j) < 1.03 && p.getZ(j) > .06) {
        const pos = new THREE.Vector3().fromBufferAttribute(p,j);
        pockets[pos.x > 0 ? 1 : 0].expandByPoint(pos);
      }
      if (joint === -2) left++;
      if (joint === 2) right++;
      if (joint === 0 && p.getX(j) > .085 && p.getZ(j) > .15) raised++;
    }
    if (print >= 25) {
      // Only count triangles that reach the crowd draw. The narrower
      // sash omits the bow and cord, even when it shares the same GLB.
      const sash = new THREE.Box3();
      let knot = 0, bow = 0;
      const index = batch.geometry.getIndex()!;
      for (let k = range.indexStart; k < range.indexStart + range.indexCount; k++) {
        const v = index.getX(k);
        if (cloth.getW(v) !== -1 || cloth.getX(v) !== 0) continue;
        const h = p.getY(v), z = p.getZ(v), x = Math.abs(p.getX(v));
        if (h < .88 || h > 1.154) continue;
        if (x < .09 && z > .135) sash.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, v));
        if (x < .035 && z > .166 && h > 1.032 && h < 1.09) knot++;
        if (x < .13 && z < -.196) bow++;
      }
      const wide = print !== 26;
      assert.ok(sash.min.y < (wide ? .989 : .92) && sash.max.y > (wide ? 1.138 : .989), name + ' fitted obi');
      assert.equal(sash.max.y > 1.03, wide, name + ' waist height');
      assert.equal(knot > 100 && bow > 100, wide, name + ' braid and back knot');
    }
    if (print === 8) assert.equal(neck.size, 8, name + ' jersey meets the neck on every side');
    assert.ok(left > 800 && collar > 100, name + ' articulated sleeve and rolled collar');
    if (name.startsWith('umbrella-')) assert.ok(right === 0 && raised > 8, name + ' wrist reaches the grip');
    else assert.ok(right > 800, name + ' unencumbered right arm');
    if (/schoolgirl|sukeban/.test(name)) {
      assert.ok(skirt > 100);
      assert.ok(Math.abs(hem - (name === 'sukeban' ? .216 : .5)) < .001);
    }
    if (/denim|tourist/.test(name)) {
      assert.ok(slacks > 1000, name + ' wears the close trouser cut');
      for (const pocket of pockets) {
        const size = pocket.getSize(new THREE.Vector3());
        assert.ok(size.y > .11 && size.x > .065 && size.z > .02, name + ' sloping pocket welt');
      }
    }
    if (name === 'tourist') kit.add(id);
  });
  assert.equal(kit.size, 3);
});
