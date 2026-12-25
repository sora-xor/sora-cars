import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import type { PeriodLot } from '../src/game/three/period-city/layout';
import { Wayside } from '../src/game/three/period-city/wayside';

function station(side: 1 | -1): PeriodLot {
  const width = side === 1 ? 18 : 26, depth = side === 1 ? 14 : 18;
  return { id: 'station', typology: 'station', row: 1, side, seed: side === 1 ? 7 : 10, district: 'town',
    storeys: 1, p: 200, x: 0, z: 0, yaw: 0, base: -.1, rise: 0, width, depth, clearance: 3.6,
    footprint: { x: 0, z: depth / 2, yaw: 0, halfX: width / 2, halfZ: depth / 2 } };
}

test('SORA service signs face the road and both approaches, the central taxi lane stays open', t => {
  const was = getPicture();
  t.after(() => setPicture(was));
  setPicture('real');
  for (const side of [-1, 1] as const) {
    const lot = station(side);
    const b = new CityMeshBuilder(0, 0), positions: number[][] = [];
    b.dispenser = (x, z) => { positions.push([x, z]); return true; };
    buildLot(b, lot, []);
    assert.equal(positions.length, 4);
    const shapes = b.finish(), faces = shapes.get('forecourt')!;
    const uv = faces.getAttribute('uv'), pos = faces.getAttribute('position'), normal = faces.getAttribute('normal');
    const signs: number[] = [];
    const skins = new Map<number, number>();
    // Cylindrical fittings have triangular caps. Each face starts at its
    // own first corner, with both triangles of a quad sharing that index.
    const elements = faces.getIndex()!;
    for (let j = 0; j < elements.count; j += 3) {
      const i = elements.getX(j);
      if (j > 0 && elements.getX(j - 3) === i) continue;
      const kind = Math.floor(uv.getX(i) / 2);
      skins.set(kind, (skins.get(kind) ?? 0) + 1);
      if (kind !== 5) continue;
      assert.equal(elements.getX(j + 3), i, 'printed signs use a complete quad');
      const aspect = (uv.getX(i + 1) - uv.getX(i)) * 1.5 / (uv.getY(i + 2) - uv.getY(i));
      const width = Math.hypot(pos.getX(i + 1) - pos.getX(i), pos.getZ(i + 1) - pos.getZ(i));
      const ratio = width / (pos.getY(i + 2) - pos.getY(i));
      assert.ok(Math.abs(ratio / aspect - 1) < .055, 'artwork stays in proportion at ' + [pos.getX(i), pos.getY(i), pos.getZ(i), ratio, aspect]);
      if (pos.getY(i) > 6) signs.push(normal.getX(i));
    }
    assert.deepEqual(signs, [-1, 1]);
    assert.equal(skins.get(0), 1);
    assert.equal(skins.get(1), 1);
    assert.equal(skins.get(side === 1 ? 3 : 4), 1, 'one office back plate');
    assert.equal(skins.get(6), 4, 'four island tops');
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const meshes = [...shapes.values()].map(g => new THREE.Mesh(g, material));
    for (const x of [-1.4, 0, 1.4]) {
      const ray = new THREE.Raycaster(new THREE.Vector3(x, 1.1, -3), new THREE.Vector3(0, 0, 1), 0, 3 + lot.depth * .75);
      assert.equal(ray.intersectObjects(meshes).length, 0);
    }
    for (const g of shapes.values()) g.dispose();
    material.dispose();
  }
});

test('the port shares only the dispenser and the shopping lamp, the pumps in a single instance batch with the original island centres', async t => {
  const was = getPicture();
  t.after(() => setPicture(was));
  setPicture('real');
  const bytes = await readFile(new URL('../public/assets/models/kyuyu/kyuyu.glb', import.meta.url));
  const pump = await decodeModel(new Uint8Array(bytes).buffer);
  assert.equal(pump.getAttribute('_surface').itemSize, 3);
  assert.ok(pump.getIndex()!.count < 60000);
  const lot = station(1);
  const course = { length: 400, circuit: false, poses: [0, 400].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 5 })) };
  const layout = { course, lots: [lot], landmarks: [], street: { footbridges: [], guides: [] } } as unknown as ConstructorParameters<typeof Wayside>[0];
  const plate = new THREE.Texture();
  let released = 0;
  plate.addEventListener('dispose', () => released++);
  const names: string[] = [];
  const assets = new Wayside(layout, 'stations', {value: .5}, async name => {
    names.push(name);
    return pump;
  }, async () => plate);
  await assets.ready;
  assert.deepEqual(names, ['suzuran', 'kyuyu']);
  const b = new CityMeshBuilder(0, 0), group = new THREE.Group();
  const batch = assets.chunk(b)!;
  buildLot(b, lot, []);
  batch.finish(group, 0, 100);
  const mesh = group.getObjectByName('Wayside / kyuyu') as THREE.InstancedMesh;
  assert.equal(mesh.count, 4);
  assert.equal(group.getObjectByName('Wayside / suzuran'), undefined, 'a station lot places no shopping lamp');
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(i, m);
    const p = new THREE.Vector3().setFromMatrixPosition(m);
    assert.ok(p.distanceTo(new THREE.Vector3((i < 2 ? -.25 : .25) * lot.width + .8, .2, (i % 2 ? .55 : .25) * lot.depth)) < .0001);
  }
  mesh.dispose();
  assets.dispose();
  assert.equal(released, 1);
});

test('an absent cabinet keeps a complete fallback and the old pictures use only their own surfaces', t => {
  const was = getPicture();
  t.after(() => setPicture(was));
  const lot = station(-1);
  const draw = (mode: 'clean' | 'pixel' | 'real', supplied: boolean) => {
    setPicture(mode);
    const b = new CityMeshBuilder(0, 0);
    b.dispenser = () => supplied;
    buildLot(b, lot, []);
    const shapes = b.finish();
    assert.equal(shapes.has('forecourt'), mode === 'real');
    for (const g of shapes.values()) g.dispose();
    return b.triangles;
  };
  assert.ok(draw('real', false) > draw('real', true) + 220);
  for (const mode of ['clean', 'pixel'] as const) assert.equal(draw(mode, false), draw(mode, true));
});
