import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { stockBuild } from '../src/game/car-builds';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { createPeriodCar } from '../src/game/three/period-cars/model';
import { NO_PART, PART, bodyFrame } from '../src/game/three/period-cars/shell';
import { loadHatch } from '../src/game/three/real/car-hatch';
import { engineGrille } from '../src/game/three/real/car-louvres';
import { engineCover, lampCarriers, loadCoupeCoachwork, loadKakeruTrim } from '../src/game/three/real/car-urushi';

async function asset(path: string) {
  return new Uint8Array(await readFile(new URL('../public' + path, import.meta.url))).buffer;
}

test('Urushi pressings clear the glass, animated lamp apertures, Kakeru lettering and registration plate', async t => {
  const material = new THREE.MeshBasicMaterial();
  t.after(() => material.dispose());
  async function hardware(name: string, aft: number, budget: number) {
    const g = await decodeModel(await asset('/assets/models/urushi/' + name + '.glb'));
    t.after(() => g.dispose());
    g.translate(0, 0, -aft);
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), index = g.index;
    assert.ok(index && index.count <= budget * 3);
    for (const attr of [p, n, g.getAttribute('color'), g.getAttribute('_finish')]) {
      assert.equal(attr.count, p.count);
      assert.ok(attr.array.every(Number.isFinite));
    }
    const triangle = new THREE.Triangle(), a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let i = 0; i < index.count; i += 3) {
      triangle.a.fromBufferAttribute(p, index.getX(i));
      triangle.b.fromBufferAttribute(p, index.getX(i+1));
      triangle.c.fromBufferAttribute(p, index.getX(i+2));
      assert.ok(triangle.getNormal(a).dot(b.fromBufferAttribute(n, index.getX(i))) > 0,
        name + ' has no collapsed or reversed triangles after compression');
    }
    return new THREE.Mesh(g, material);
  }
  const hatch = await hardware('reveal', 1.4, 1800);
  const lid = await hardware('returns', 1.4, 1700);
  const rear = await hardware('carriers', 1.95, 4800);
  const above = (mesh: THREE.Mesh, x: number, aft: number) => new THREE.Raycaster(
    new THREE.Vector3(x, 1.5, -aft), new THREE.Vector3(0, -1, 0)).intersectObject(mesh)[0];
  const behind = (x: number, y: number) => new THREE.Raycaster(
    new THREE.Vector3(x, y, -3), new THREE.Vector3(0, 0, 1)).intersectObject(rear)[0];

  const frame = bodyFrame(BODY_SPECS.kakeru);
  for (const s of [-1, 1]) {
    for (const [x, y, z] of [[.5, 1.06, 1.178], [.555, 1.42, 1.042], [.593, 1.66, .948]]) {
      const h = above(hatch, x*s, y)?.point.y;
      assert.ok(h && h > z && h < z + .01, 'rolled bead just above the measured coupe quarter');
      assert.equal(above(hatch, (x-.05)*s, y), undefined, 'club strip and glass stay clear');
    }
    for (const x of [.234, .31, .45375, .63725]) {
      for (const y of [.703, .75, .797]) assert.equal(behind(x*s, y), undefined, 'live lens');
      assert.ok(behind(x*s, .686), 'cut heel of each lens');
    }
    assert.ok(behind(.54*s, .826), 'upper mounting screw');
    assert.ok(behind(.103*s, .522), 'plate illuminator');
    assert.equal(behind(.103*s, .448), undefined);
    assert.equal(behind(.132*s, .748), undefined);
    for (const [x, aft] of [[.583, .9], [.618, 1.85], [.4, 1.527]]) {
      const hit = above(lid, x*s, aft);
      assert.ok(hit && Math.abs(hit.point.y - frame.top(-aft, x*s) - .0027) < .001);
    }
  }
  assert.ok(above(hatch, 0, .982), 'roof washer');
  assert.equal(above(hatch, -.198, 1.747), undefined, 'parked rear wiper saddle');
  assert.ok(behind(0, .589), 'lock cylinder');
});

test('Urushi shares downloads, retains stock hardware on failure and separates the lid from the fixed lamps', async t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  setPicture('real');
  const requests: string[] = [];
  let missing = true;
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async (path: string) => {
    requests.push(path);
    if (missing && path.includes('/urushi/')) return new Response(null, { status: 404 });
    return new Response(await asset(path));
  });
  const coupe = stockBuild(0, 'hachiroku');
  const wing = await loadCoupeCoachwork('/', { ...coupe, spoiler: 'wing', exhaust: 'sport' });
  assert.equal(wing.hatch, undefined);
  assert.deepEqual(requests, []);
  const [stock] = await Promise.all([loadCoupeCoachwork('/'), loadKakeruTrim('/')]);
  const hatch = await loadHatch('/'), grille = engineGrille();
  assert.ok(hatch && grille);
  assert.equal(stock.hatch, hatch);
  assert.equal(engineCover(), grille);
  assert.equal(lampCarriers(false), undefined);
  missing = false;
  requests.length = 0;
  const fleet = await Promise.all(Array.from({ length: 8 }, () => Promise.all([loadCoupeCoachwork('/'), loadKakeruTrim('/')])));
  assert.deepEqual(requests.sort(), ['carriers', 'returns', 'reveal'].map(n => '/assets/models/urushi/' + n + '.glb'));
  assert.ok(fleet.every(([c]) => c.hatch === fleet[0][0].hatch && c.hatch!.index!.count > hatch.index!.count));
  const lid = engineCover(), clear = lampCarriers(false), tint = lampCarriers(true);
  assert.ok(lid && clear && tint && clear !== tint && lid.index!.count > grille.index!.count);
  assert.equal(lampCarriers(true), tint);
  const finish = clear.getAttribute('_finish'), original = clear.getAttribute('color'), dark = tint.getAttribute('color');
  let prisms = 0, bulbs = 0;
  for (let i = 0; i < finish.count; i++) {
    const glow = finish.getZ(i);
    if (glow > 0 && glow < 1) {
      assert.ok(dark.getX(i) < original.getX(i));
      prisms++;
    } else {
      assert.equal(dark.getX(i), original.getX(i));
      if (glow >= 1) bulbs++;
    }
  }
  assert.ok(prisms > 200 && bulbs > 20);
  const make = (parked = false) => {
    const car = createPeriodCar('kakeru', { ...stockBuild(0, 'kakeru'), tails: 'smoked' }, {},
      { dissolve() {}, night: () => () => {}, parked });
    t.after(() => car.dispose!());
    return car;
  };
  const car = make();
  const cover = car.group.getObjectByName('Kakeru engine grille') as THREE.Mesh;
  const fixed = car.group.getObjectByName('Kakeru lamp carriers') as THREE.Mesh;
  assert.equal(fixed.geometry, tint);
  assert.equal(fixed.userData.part, NO_PART);
  assert.equal(cover.geometry, lid);
  car.setDamage!(1 << PART.trunk);
  assert.ok(!cover.visible && fixed.visible);
  const broken = car.breakPart!(PART.trunk)!;
  const trim = broken.object.children.filter(m => (m as THREE.Mesh).material === cover.material) as THREE.Mesh[];
  assert.equal(trim.length, 1);
  assert.equal(trim[0].geometry.index!.count, lid.index!.count);
  assert.equal(make(true).group.getObjectByName(fixed.name), undefined);
  setPicture('pixel');
  assert.equal(make().group.getObjectByName(fixed.name), undefined);
});
