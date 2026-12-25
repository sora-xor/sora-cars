import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout, type PeriodLot } from '../src/game/three/period-city/layout';
import { shopModelPath, ShopChunk, ShoppingStreet } from '../src/game/three/period-city/mise';
import { shopTileIndex, shopTilePrint } from '../src/game/three/period-city/shop-tiles';

const layout = createPeriodCityLayout({
  length: 120, circuit: false,
  poses: [0, 60, 120].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 4 })),
}, { groundHeightAt: () => null });

const lot: PeriodLot = {
  id: '1:1:40', seed: 64, typology: 'shophouse', district: 'kanda', row: 1, side: 1, p: 40,
  x: 1270, base: 8, z: -320, yaw: Math.PI / 2, rise: 0, clearance: 3, width: 6, depth: 8, storeys: 2,
  footprint: { x: 1274, z: -320, yaw: Math.PI / 2, halfX: 3, halfZ: 4 },
};
const summit = { ...layout, street: { ...layout.street, mountainWoods: 'irohazaka' as const } };

async function model(name: string) {
  const file = new URL('../public/' + shopModelPath(name), import.meta.url);
  return decodeModel(new Uint8Array(await readFile(file)).buffer);
}

function vector(v: THREE.Vector3, x: number, y: number, z: number, tolerance = .0001) {
  assert.ok(v.distanceTo(new THREE.Vector3(x, y, z)) < tolerance, v.toArray() + ' expected ' + [x, y, z]);
}

function batch(group: THREE.Group, name: string) {
  const mesh = group.getObjectByName('Shōtengai / ' + name);
  assert.ok(mesh instanceof THREE.InstancedMesh && mesh.userData.sharedGeometry, name);
  return mesh;
}

function printUniforms(paint: THREE.Material | THREE.Material[]) {
  assert.ok(paint instanceof THREE.MeshStandardMaterial && !paint.transparent);
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<typeof paint.onBeforeCompile>[0];
  paint.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  return shader.uniforms;
}

test('the baked rooms fit their apertures and the upper storeys project toward the pavement', async () => {
  for (const name of ['diner', 'books', 'shashin', 'yaoya', 'tea', 'kissa', 'sakaya', 'shutter', 'koshi', 'sash', 'chaya']) {
    const g = await model(name), p = g.getAttribute('position');
    assert.ok(g.index?.count && g.index.count % 3 === 0, name);
    for (const key of ['position', 'normal', 'color', '_finish']) {
      const a = g.getAttribute(key);
      assert.equal(a.count, p.count, name + ' ' + key);
      assert.ok(a.array.every(Number.isFinite));
    }
    const finish = g.getAttribute('_finish');
    let lit = false;
    for (let i = 0; i < p.count; i++) if (finish.getZ(i) > .5) lit = true;
    assert.ok(lit, name + ' lost its emissive surfaces');
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    if (name === 'chaya') {
      assert.ok(min.x >= -2.82 && max.x <= 2.82 && min.z >= -2 && max.z <= 2);
      assert.ok(Math.abs(max.y - 3.83) < .002);
    } else {
      const upper = name === 'koshi' || name === 'sash';
      vector(min.clone().setZ(0), -2.7, 0, 0, .002);
      vector(max.clone().setZ(0), 2.7, upper ? 2.45 : 2.6, 0, .002);
      if (upper) assert.ok(min.z < -.6 && min.z >= -.86 && max.z <= .08);
      else assert.ok(min.z >= -.071 && Math.abs(max.z - (name === 'shutter' ? .207 : 2.5)) < .002);
    }
    g.dispose();
  }
});

test('six merchants share a print sheet, with separate light samples and upright labels on the stock', async () => {
  const file = await readFile(new URL('../public/assets/models/mise/hinagata.webp', import.meta.url));
  assert.equal(file.toString('ascii', 8, 16), 'WEBPVP8 ');
  assert.equal(file.readUInt16LE(26), 8 * 256);
  assert.equal(file.readUInt16LE(28), 10 * 256);

  const cells = (first: number, count: number) => Array.from({ length: count }, (_, i) => first + i);
  const merchants = [
    ['books', 'bookshop', cells(0, 33)],
    ['shashin', 'cameras', cells(33, 12)],
    ['tea', 'tea', [...cells(45, 6), ...cells(64, 4)]],
    ['diner', 'oden', cells(51, 6)],
    ['yaoya', 'greengrocer', [...cells(57, 7), ...cells(74, 6)]],
    ['kissa', 'kissaten', cells(68, 6)],
  ] as const;
  const sheet = new THREE.Texture();
  const shops = new ShoppingStreet(layout, { value: 1 }, async key =>
    merchants.some(([name]) => name === key) ? model(key) : new THREE.BoxGeometry(),
    undefined, undefined, undefined, undefined, undefined, async () => sheet);
  await shops.ready;
  const b = new CityMeshBuilder(0, 0), group = new THREE.Group(), far = new THREE.MeshBasicMaterial();
  const chunk = shops.chunk(b)!;
  b.frame(0, 0, 0, 0);
  for (const [i, [, trade]] of merchants.entries()) {
    b.print = shopTilePrint(shopTileIndex(trade));
    assert.ok(chunk.room(lot, trade, i * 4, i * 4 + 4, 2.6, .12));
  }
  const draw = chunk.finish(group, far)!;
  draw(new THREE.Vector3(12, 1, -4));
  const paint = batch(group, 'books').material, uniforms = printUniforms(paint);
  assert.equal(uniforms.omPrint.value, sheet);
  assert.equal(uniforms.omHasPrint.value, 1);
  for (const [name, , expected] of merchants) {
    const mesh = batch(group, name);
    assert.equal(mesh.count, 1);
    assert.equal(mesh.material, paint, name);
    const g = mesh.geometry, p = g.getAttribute('position'), surface = g.getAttribute('_surface');
    assert.equal(surface.count, p.count);
    assert.ok(surface.array.every(Number.isFinite));
    const labels = new Set<number>(), tile = new Int16Array(p.count).fill(-1);
    let warm = false, cool = false;
    for (let i = 0; i < p.count; i++) {
      if (surface.getZ(i) !== 5) {
        warm ||= surface.getX(i) > .01;
        cool ||= surface.getY(i) > .01;
        continue;
      }
      const u = surface.getX(i) * 8, v = (1 - surface.getY(i)) * 10;
      for (const t of [u, v]) assert.ok(t % 1 > .04 && t % 1 < .96, name + ' print gutter');
      tile[i] = 8 * Math.floor(v) + Math.floor(u);
      labels.add(tile[i]);
    }
    assert.deepEqual(labels, new Set(expected), name);
    assert.equal(warm, name !== 'yaoya' && name !== 'shashin', name + ' tungsten');
    assert.equal(cool, name !== 'kissa', name + ' fluorescent');
    // Viewed from the road (-Z), the driver's right runs toward -X.
    const index = g.index!, triangle = new THREE.Triangle(), normal = new THREE.Vector3();
    for (let k = 0; k < index.count; k += 3) {
      const a = index.getX(k), b = index.getX(k + 1), c = index.getX(k + 2);
      triangle.a.fromBufferAttribute(p, a);
      triangle.b.fromBufferAttribute(p, b);
      triangle.c.fromBufferAttribute(p, c);
      assert.ok(triangle.getArea() > 0, name + ' collapsed triangle after compression');
      assert.ok(tile[a] === tile[b] && tile[b] === tile[c], name + ' mixed print cells');
      if (tile[a] < 0) continue;
      assert.ok(triangle.getNormal(normal).z < 0, name + ' back-facing label');
      for (const j of [b, c]) {
        assert.ok((surface.getX(j) - surface.getX(a)) * (p.getX(j) - p.getX(a)) <= 1e-6, name + ' mirrored');
        assert.ok((surface.getY(j) - surface.getY(a)) * (p.getY(j) - p.getY(a)) >= -1e-6, name + ' inverted');
      }
    }
    mesh.dispose();
  }
  (group.getObjectByName('Shōtengai / distant fronts') as THREE.Mesh).geometry.dispose();
  far.dispose();
  shops.dispose();
  assert.equal(uniforms.omHasPrint.value, 0);
});

test('a turned street swaps each distant print for the matching room and preserves the other panels', async () => {
  const books = await model('books'), sash = await model('sash');
  const b = new CityMeshBuilder(1260, -330), group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial();
  const chunk = new ShopChunk(b, new Map([['books', books], ['sash', sash]]), material);
  b.frame(lot.x, lot.base, lot.z, lot.yaw);
  b.print = shopTilePrint(shopTileIndex('bookshop'));
  b.colour.setRGB(.2, .7, .3);
  assert.ok(chunk.room(lot, 'bookshop', -2, 2, 2.5, .12));
  chunk.upper(lot, 'sash', 3, 2.45, 5.4);
  b.frame(lot.x, lot.base, lot.z + 160, 0);
  b.print = shopTilePrint(shopTileIndex('stationery'));
  assert.ok(chunk.room(lot, 'stationery', -3, 3, 2.6, .12));
  const draw = chunk.finish(group, material)!;
  const front = batch(group, 'books'), upper = batch(group, 'sash');
  const distant = group.getObjectByName('Shōtengai / distant fronts');
  assert.ok(distant instanceof THREE.Mesh);
  const g: THREE.BufferGeometry = distant.geometry;
  const index = g.index!, original = index.array.slice();
  assert.equal(index.count, 12);
  vector(new THREE.Vector3().fromBufferAttribute(g.getAttribute('position'), 0), 10.12, 8, 8);
  vector(new THREE.Vector3().fromBufferAttribute(g.getAttribute('normal'), 0), -1, 0, 0);
  vector(new THREE.Vector3().fromBufferAttribute(g.getAttribute('color'), 0), .2, .7, .3);
  const eye = (distance: number) => draw(new THREE.Vector3(lot.x - distance, lot.base, lot.z));
  assert.equal(eye(85), 0);
  assert.equal(front.count, 0);
  const detailed = eye(35);
  assert.equal(detailed, (books.index!.count + sash.index!.count) / 3 - 2);
  assert.equal(front.count, 1);
  assert.equal(upper.count, 1);
  assert.equal(g.drawRange.count, 6);
  assert.deepEqual(index.array.slice(0, 6), original.slice(6));
  const matrix = new THREE.Matrix4();
  front.getMatrixAt(0, matrix);
  vector(new THREE.Vector3(2.7, 2.6, 0).applyMatrix4(matrix), 10.048, 10.5, 8);
  vector(new THREE.Vector3(0, 0, 2.5).applyMatrix4(matrix), 12.548, 8.008, 10);
  upper.getMatrixAt(0, matrix);
  vector(new THREE.Vector3(0, 0, -.8).applyMatrix4(matrix), 9.198, 11, 10);
  const version = front.instanceMatrix.version;
  eye(60);
  assert.equal(upper.count, 0);
  assert.equal(front.count, 1);
  assert.equal(front.instanceMatrix.version, version);
  assert.equal(eye(70), 0);
  assert.equal(g.drawRange.count, 12);
  assert.deepEqual(index.array, original);
  draw(new THREE.Vector3(lot.x, lot.base, lot.z + 152));
  assert.equal(front.count, 1);
  front.getMatrixAt(0, matrix);
  vector(new THREE.Vector3(2.7, 2.6, 0).applyMatrix4(matrix), 13, 10.6, 170.048);
  assert.deepEqual(index.array.slice(0, 6), original.slice(0, 6));
  front.dispose(); upper.dispose(); g.dispose(); books.dispose(); sash.dispose(); material.dispose();
});

test('daytime shops restore their cropped atlas tiles at distance and closed shutters add no light', async () => {
  const shops = new ShoppingStreet(layout, { value: 0 }, model);
  await shops.ready;
  const b = new CityMeshBuilder(0, 0), group = new THREE.Group(), material = new THREE.MeshBasicMaterial();
  const chunk = shops.chunk(b)!;
  b.frame(0, 0, 0, 0);
  for (const [trade, x] of [['shutter', -2], ['kissaten', 2]] as const) {
    b.print = shopTilePrint(shopTileIndex(trade), .8, .25);
    b.front('shop', x - 2, x + 2, 0, 2.6, .12);
    assert.ok(chunk.room(lot, trade, x - 2, x + 2, 2.6, .12));
    if (trade === 'shutter') assert.equal(b.wallLamps.length, 0);
  }
  assert.ok(b.wallLamps.length);
  const draw = chunk.finish(group, material)!;
  const distant = group.getObjectByName('Shōtengai / distant fronts');
  assert.ok(distant instanceof THREE.Mesh && distant.material === material);
  draw(new THREE.Vector3(0, 0, -10));
  assert.equal(distant.geometry.drawRange.count, 0);
  assert.equal(draw(new THREE.Vector3(0, 0, -100)), 0);
  assert.equal(distant.geometry.drawRange.count, 12);
  const painted = b.finish().get('shop')!;
  assert.deepEqual(distant.geometry.getAttribute('uv').array, painted.getAttribute('uv').array);
  batch(group, 'kissa').dispose(); batch(group, 'shutter').dispose();
  distant.geometry.dispose(); painted.dispose(); material.dispose(); shops.dispose();
});

test('unavailable trades, reserved facades and narrow lots keep their original painted fronts', () => {
  const b = new CityMeshBuilder(0, 0), material = new THREE.MeshBasicMaterial();
  const room = new THREE.BoxGeometry();
  const chunk = new ShopChunk(b, new Map([['books', room]]), material);
  for (const trade of ['cameras', 'bank', 'inn']) assert.equal(chunk.room(lot, trade, -2, 2, 2.6, .12), false);
  for (const override of [{ row: 2 }, { realSign: 'hotel' }, { style: 'glass-boutique' }, { depth: 2.2 }] as const)
    assert.equal(chunk.room({ ...lot, ...override }, 'bookshop', -2, 2, 2.6, .12), false);
  assert.equal(chunk.room(lot, 'bookshop', -1, 1, 2.6, .12), false);
  b.mute = true;
  assert.equal(chunk.room(lot, 'bookshop', -2, 2, 2.6, .12), false);
  assert.equal(chunk.finish(new THREE.Group(), material), undefined);
  assert.equal(b.wallLamps.length, 0);
  room.dispose(); material.dispose();
});

test('office slats and their pull cords sit in the reveal, clear of the original pane and mullion', async () => {
  const b = new CityMeshBuilder(0, 0), group = new THREE.Group(), material = new THREE.MeshBasicMaterial();
  const blind = await model('blind'), chunk = new ShopChunk(b, new Map([['blind', blind]]), material);
  b.frame(0, 0, 0, 0);
  chunk.blind(3, 4, 2.4, 1.8);
  chunk.blind(-2, 7, .9, 1.8);
  const draw = chunk.finish(group, material)!;
  draw(new THREE.Vector3(0, 3, -3));
  const blinds = batch(group, 'blind'), matrix = new THREE.Matrix4();
  assert.equal(blinds.count, 1);
  blinds.getMatrixAt(0, matrix);
  const { min, max } = new THREE.Box3().setFromBufferAttribute(blind.getAttribute('position') as THREE.BufferAttribute).applyMatrix4(matrix);
  assert.ok(min.x >= 1.799 && max.x <= 4.201 && min.y >= 4 && max.y <= 5.801);
  // The end of the lock handle protrudes by 22 mm.
  assert.ok(min.z >= -.023 && max.z < .11);
  draw(new THREE.Vector3(0, 3, -50));
  assert.equal(blinds.count, 0);
  blinds.dispose(); blind.dispose(); material.dispose();
});

test('condenser fans face outward on both returns and awning lights stay beneath the cloth', async () => {
  const b = new CityMeshBuilder(0, 0), group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial(), unit = await model('unit'), light = await model('light');
  const chunk = new ShopChunk(b, new Map([['unit', unit], ['light', light]]), material);
  b.frame(0, 0, 0, 0);
  for (const side of [-1, 1]) chunk.condenser(side * 3, 4, 1, side);
  const depth = .8, drop = depth * 1.3, top = 3.2;
  chunk.light(0, top, 6.6, depth, drop);
  chunk.light(0, top, 1.7, depth, drop);
  const draw = chunk.finish(group, material)!;
  draw(new THREE.Vector3(0, 3, -3));
  const units = batch(group, 'unit'), lamps = batch(group, 'light');
  assert.equal(units.count, 2);
  assert.equal(lamps.count, 2);
  const matrix = new THREE.Matrix4();
  for (const i of [0, 1]) {
    const side = 2 * i - 1;
    units.getMatrixAt(i, matrix);
    vector(new THREE.Vector3(0, 0, -.35).applyMatrix4(matrix), side * 3.35, 4, 1);
    lamps.getMatrixAt(i, matrix);
    const p = new THREE.Vector3(), vertices = light.getAttribute('position');
    assert.ok(Math.abs(matrix.elements[12]! - side * 1.65) < .0001);
    let clearance = Infinity;
    for (let j = 0; j < vertices.count; j++) {
      p.fromBufferAttribute(vertices, j).applyMatrix4(matrix);
      assert.ok(p.z < 0 && p.z > -depth);
      clearance = Math.min(clearance, top + p.z * drop / depth - p.y);
    }
    // The tips of the hangers meet the lining without piercing the outer face.
    assert.ok(clearance > .015 && clearance <= .03);
  }
  assert.equal(draw(new THREE.Vector3(0, 3, -80)), 0);
  assert.equal(units.count, 0);
  assert.equal(lamps.count, 0);
  units.dispose(); lamps.dispose(); unit.dispose(); light.dispose(); material.dispose();
});

test('the pass loads just its fittings and keeps both halves of the tea stand on the distant approach', async () => {
  const requested: string[] = [], released: string[] = [];
  const labels = new THREE.Texture();
  const shops = new ShoppingStreet(summit, { value: 0 }, async name => {
    requested.push(name);
    const g = await model(name);
    g.addEventListener('dispose', () => released.push(name));
    return g;
  }, undefined, undefined, undefined, undefined, undefined, async () => labels);
  const b = new CityMeshBuilder(0, 0), group = new THREE.Group();
  assert.equal(shops.chunk(b), undefined);
  await shops.ready;
  assert.deepEqual(requested.sort(), ['aspidistra', 'azalea', 'bonsai', 'chaya', 'chochin', 'genkan', 'jitensha', 'kanban', 'kawara', 'koshi', 'nanten', 'tea', 'unit']);
  const chunk = shops.chunk(b)!;
  assert.ok(chunk.summit());
  const material = new THREE.MeshBasicMaterial();
  const draw = chunk.finish(group, material)!;
  assert.ok(draw(new THREE.Vector3(0, 5, -280)) > 0);
  const house = batch(group, 'chaya'), tea = batch(group, 'tea');
  assert.equal(printUniforms(tea.material).omPrint.value, labels);
  assert.equal(house.count, 1);
  assert.equal(tea.count, 1);
  const matrix = new THREE.Matrix4();
  tea.getMatrixAt(0, matrix);
  vector(new THREE.Vector3(2.7, 2.6, 0).applyMatrix4(matrix), 2.245, 2.676, -1.5);
  house.dispose(); tea.dispose(); material.dispose();
  assert.equal(released.length, 0);
  shops.dispose();
  assert.deepEqual(released.sort(), requested);
  assert.equal(shops.chunk(b), undefined);
});

test('late decoders release their geometry on a course change before the first frame', async () => {
  let cancelled = 0, released = 0;
  const shops = new ShoppingStreet(layout, { value: 1 }, async (_, signal) => {
    signal.addEventListener('abort', () => cancelled++);
    const g = new THREE.BoxGeometry();
    g.addEventListener('dispose', () => released++);
    return g;
  });
  shops.dispose();
  await shops.ready;
  assert.ok(cancelled > 0);
  assert.equal(released, cancelled);
  assert.equal(shops.chunk(new CityMeshBuilder(0, 0)), undefined);
});

test('the merchant keeps all sixteen prints and its curved bottle finishes in one opaque batch', async () => {
  const g = await model('sakaya'), pos = g.getAttribute('position'), uv = g.getAttribute('_surface');
  assert.ok(g.index && g.index.count / 3 < 35000 && pos.count < 43000);
  assert.equal(uv.count, pos.count);
  const plates = new Set<number>(), surfaces = new Set<number>();
  for (let i = 0; i < uv.count; i++) {
    const kind = uv.getZ(i);
    surfaces.add(kind);
    if (kind !== 5) continue;
    const x = uv.getX(i)*4, y = (1-uv.getY(i))*4;
    for (const v of [x,y]) assert.ok(v >= 0 && v < 4 && v % 1 > .03 && v % 1 < .97);
    const plate = Math.floor(y)*4 + Math.floor(x);
    plates.add(plate);
    if (pos.getX(i) < -.9 && pos.getZ(i) > .64 && pos.getZ(i) < .98) {
      assert.equal(plate, 15, 'the beer fridge has a sake label');
    }
  }
  assert.equal(plates.size, 16);
  for (const code of [-1,-2,-3,-4]) assert.ok(surfaces.has(code));
  const labels = new THREE.Texture();
  const shops = new ShoppingStreet(layout, { value: 1 }, async name => name === 'sakaya' ? g : new THREE.BoxGeometry(),
    undefined, undefined, undefined, async () => labels);
  await shops.ready;
  const group = new THREE.Group(), b = new CityMeshBuilder(0, 0);
  const chunk = shops.chunk(b)!;
  b.frame(0, 0, 0, 0);
  b.print = shopTilePrint(shopTileIndex('sake'));
  // Narrow pavement keeps the separately batched planter out of this count.
  assert.ok(chunk.room({ ...lot, clearance: 1.9 }, 'sake', -2.7, 2.7, 2.6, .12));
  const far = new THREE.MeshBasicMaterial(), draw = chunk.finish(group, far)!;
  assert.equal(draw(new THREE.Vector3(0, 1, -4)), g.index.count / 3 - 2);
  const mesh = batch(group, 'sakaya'), uniforms = printUniforms(mesh.material);
  assert.equal(uniforms.omPrint.value, labels);
  assert.equal(uniforms.omHasPrint.value, 1);
  assert.equal(draw(new THREE.Vector3(0, 1, -80)), 0);
  mesh.dispose(); far.dispose(); shops.dispose();
  assert.equal(uniforms.omHasPrint.value, 0);
});

test('the street owns six colour atlases and releases late textures even after a course switch', async () => {
  for (const early of [false, true]) {
    const atlases = Array.from({ length: 6 }, () => new THREE.Texture());
    let disposed = 0, requests = 0;
    for (const texture of atlases) texture.addEventListener('dispose', () => disposed++);
    const read = async () => atlases[requests++];
    const shops = new ShoppingStreet(layout, { value: 1 }, async () => new THREE.BoxGeometry(),
      read, read, read, read, read, read);
    if (early) shops.dispose();
    await shops.ready;
    assert.equal(requests, atlases.length);
    if (!early) {
      for (const texture of atlases) {
        assert.equal(texture.colorSpace, THREE.SRGBColorSpace);
        assert.equal(texture.anisotropy, 4);
      }
      assert.equal(disposed, 0);
      shops.dispose();
    }
    assert.equal(disposed, atlases.length);
  }
});
