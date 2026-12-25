import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { setPicture } from '../src/game/three/graphics';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import type { PeriodLot } from '../src/game/three/period-city/layout';
import { ShopChunk } from '../src/game/three/period-city/mise';
import { buildingFinish, displayGlass } from '../src/game/three/period-city/omote';
import { shopTileIndex, shopTilePrint } from '../src/game/three/period-city/shop-tiles';
import { townEaves } from '../src/game/three/period-city/town-eaves';
import { useRealLocalProbe, releaseRealLocalProbe } from '../src/game/three/real/frame';

const lot: PeriodLot = {
  id: '1:1:300', seed: 137, typology: 'office', district: 'kanda', row: 1, side: 1, p: 300,
  x: 540, base: 3, z: -740, yaw: Math.PI / 2, rise: 0, clearance: 3, width: 8, depth: 8, storeys: 3,
  footprint: { x: 544, z: -740, yaw: Math.PI / 2, halfX: 4, halfZ: 4 },
};

const trades = {
  lobby: ['lifts', 'hotel', 'reception'], counter: ['bank', 'travel', 'securities', 'post'],
  atelier: ['mannequins', 'showroom'], electronics: ['electronics'], records: ['records'], barber: ['barber'],
  clocks: ['clocks'], pharmacy: ['pharmacy'], bunko: ['books'], lounge: ['lounge'],
  soba: ['soba'], sushi: ['sushi'], yakitori: ['yakitori'],
  ceramics: ['pottery', 'souvenirs'], inn: ['inn', 'ochaya', 'ryotei', 'townhouse'], kimono: ['kimono'],
} as const;

type Model = keyof typeof trades | 'denwa' | 'chochin' | 'kanban' | 'genkan' | 'tenant' | 'kawara' | 'azalea' | 'aspidistra' | 'bonsai' | 'jitensha';
const rooms = Object.keys(trades) as (keyof typeof trades)[];
const height = (name: Model) => ['lobby', 'counter', 'atelier', 'bunko', 'lounge'].includes(name) ? 3.6 : 2.6;

async function model(name: Model) {
  const bytes = await readFile(new URL('../public/assets/models/omote/' + name + '.glb', import.meta.url));
  const geometry = await decodeModel(new Uint8Array(bytes).buffer);
  geometry.computeBoundingBox();
  return geometry;
}

function mesh(group: THREE.Group, key: Model | 'glazing') {
  const object = group.getObjectByName((key === 'glazing' ? 'Omotedōri / ' : 'Shōtengai / ') + key);
  assert.ok(object instanceof THREE.InstancedMesh, key + ' missing');
  return object;
}

function at(instance: THREE.InstancedMesh, index = 0) {
  assert.ok(index < instance.count, instance.name);
  const matrix = new THREE.Matrix4();
  instance.getMatrixAt(index, matrix);
  return matrix;
}

function close(actual: number, expected: number, tolerance = .002) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' ≠ ' + expected);
}

test('buildings and fittings carry indexed triangles, paint, PBR finishes and two lighting channels', async () => {
  const names: Model[] = [...rooms, 'genkan', 'tenant', 'kawara', 'jitensha'];
  for (const name of names) {
    const geometry = await model(name);
    const n = geometry.getAttribute('position').count;
    assert.ok(geometry.index && geometry.index.count > 0 && geometry.index.count % 3 === 0, name);
    assert.ok(geometry.index.array.every(i => i >= 0 && i < n));
    for (const attr of ['position', 'normal', 'color', '_finish', '_surface']) {
      const a = geometry.getAttribute(attr);
      assert.ok(a && a.count === n, name + ' ' + attr);
      assert.equal(a.itemSize, attr === 'color' ? 4 : 3);
      assert.ok(a.array.every(Number.isFinite), name + ' ' + attr);
    }
    const surface = geometry.getAttribute('_surface');
    let warm = 0, cool = 0;
    for (let i = 0; i < n; i++) {
      const kind = surface.getZ(i);
      assert.ok(Number.isInteger(kind) && kind >= 0 && kind <= 6, name);
      assert.ok(surface.getX(i) >= 0 && surface.getY(i) >= 0, name);
      // UVs are checked separately. They cannot satisfy an illumination test.
      if (kind >= 5) continue;
      warm = Math.max(warm, surface.getX(i));
      cool = Math.max(cool, surface.getY(i));
    }
    if (name !== 'kawara') {
      if (['counter', 'barber', 'electronics', 'records', 'pharmacy', 'bunko'].includes(name)) assert.ok(cool > 0, name);
      else assert.ok(warm > 0, name);
    }
    if (name in trades) {
      const { min, max } = geometry.boundingBox!;
      close(min.x, -2.7); close(max.x, 2.7);
      close(min.y, 0); close(max.y, height(name));
      assert.ok(min.z >= -.07 && min.z <= 0, name);
      close(max.z, 2.5);
    }
    geometry.dispose();
  }
});

test('a trade selects its own shop or lobby and the surrounding structure limits its size', () => {
  const b = new CityMeshBuilder(0, 0), stub = new THREE.BoxGeometry(), paint = new THREE.MeshBasicMaterial();
  b.frame(0, 0, 0, 0);
  for (const name of rooms) {
    const chunk = new ShopChunk(b, new Map([[name, stub]]), paint);
    const trade = trades[name][0], h = height(name);
    assert.equal(chunk.room(lot, trade, -2, 2, h === 3.6 ? 2.6 : 3.6, .12), false, name);
    assert.equal(chunk.room(lot, trade, -1.5, 1.5, h, .12), false);
    assert.equal(chunk.room(lot, trade, -4, 4, h, .12), false);
    assert.equal(chunk.room({ ...lot, depth: 2 }, trade, -2, 2, h, .12), false);
    assert.equal(chunk.room({ ...lot, realSign: 'hotel' }, trade, -2, 2, h, .12), false);
    assert.equal(chunk.room(lot, name === 'barber' ? 'bank' : 'barber', -2, 2, h, .12), false);
    for (const id of trades[name]) {
      b.print = shopTilePrint(shopTileIndex(id));
      assert.ok(chunk.room(lot, id, -2, 2, h, .12), id);
    }
  }
  stub.dispose(); paint.dispose();
});

test('a second-storey roof follows the rise of the building and covers the full eaves without a gap', async () => {
  const b = new CityMeshBuilder(0, 0), group = new THREE.Group(), tile = await model('kawara');
  const paint = new THREE.MeshBasicMaterial();
  const chunk = new ShopChunk(b, new Map([['kawara', tile]]), paint);
  const width = 7.92, run = 4.6, rise = 1.87;
  b.frame(0, 0, 0, 0);
  chunk.eaves({ ...lot, row: 2 }, width, 5.1, .6, rise, run);
  chunk.eaves(lot, width, 15, .6, rise, run);
  chunk.eaves(lot, 1.5, 5.1, .6, rise, run);
  chunk.eaves(lot, width, 5.1, .6, rise, run);
  const draw = chunk.finish(group, paint)!;
  draw(new THREE.Vector3(0, 1, -8));
  const roof = mesh(group, 'kawara');
  assert.equal(roof.count, 3);
  for (let i = 0; i < roof.count; i++) {
    const matrix = at(roof, i);
    const lower = new THREE.Vector3(-1.2, 0, 0).applyMatrix4(matrix);
    const upper = new THREE.Vector3(1.2, 0, .7).applyMatrix4(matrix);
    close(lower.x, width * (i / roof.count - .5));
    close(upper.x, width * ((i + 1) / roof.count - .5));
    close(lower.y, 5.114); close(lower.z, -.625);
    assert.ok(upper.y > lower.y && upper.z > lower.z);
    close((upper.y - lower.y) / (upper.z - lower.z), rise / run);
  }
  draw(new THREE.Vector3(0, 1, -50));
  assert.equal(roof.count, 0);
  roof.dispose(); tile.dispose(); paint.dispose();
});

test('a projecting town canopy carries the tile strip on its outer edge and keeps the old roof when unavailable', () => {
  const b = new CityMeshBuilder(0, 0), group = new THREE.Group();
  const paint = new THREE.MeshBasicMaterial(), tile = new THREE.BoxGeometry();
  const shop = { ...lot, typology: 'machiya' as const };
  b.frame(0, 0, 0, 0);
  b.frontage = new ShopChunk(b, new Map([['kawara', tile]]), paint);
  townEaves(b, shop, 2);
  b.frontage.finish(group, paint)!(new THREE.Vector3(0, 1, -6));
  const roof = mesh(group, 'kawara'), first = at(roof);
  close(first.elements[14], -1.625);
  close(first.elements[13], 2.96 + .08 + .014);
  const fallback = new CityMeshBuilder(0, 0);
  fallback.frame(0, 0, 0, 0);
  fallback.frontage = new ShopChunk(fallback, new Map(), paint);
  townEaves(fallback, shop, 2);
  assert.ok(fallback.triangles > b.triangles);
  assert.equal(fallback.frontage.finish(group, paint), undefined);
  roof.dispose(); tile.dispose(); paint.dispose();
});

test('the home step projects toward the street and the tenant vestibule recedes inside its opening', async () => {
  const genkan = await model('genkan'), tenant = await model('tenant');
  const b = new CityMeshBuilder(0, 0), group = new THREE.Group(), paint = new THREE.MeshBasicMaterial();
  const chunk = new ShopChunk(b, new Map([['genkan', genkan], ['tenant', tenant]]), paint);
  b.frame(0, 0, 0, 0);
  const x = lot.width * .27;
  chunk.entry({ ...lot, width: 4.8 }, x);
  chunk.entry({ ...lot, clearance: 1.6 }, x);
  chunk.vestibule({ ...lot, row: 2 }, 0, 2.6);
  chunk.vestibule({ ...lot, style: 'glass-shops' }, 0, 2.6);
  chunk.entry({ ...lot, typology: 'house' }, x);
  chunk.vestibule({ ...lot, typology: 'zakkyo' }, -1.4, 3.1);
  const draw = chunk.finish(group, paint)!;
  draw(new THREE.Vector3(0, 1.2, -11));
  const home = mesh(group, 'genkan'), office = mesh(group, 'tenant');
  assert.equal(home.count, 1); assert.equal(office.count, 1);
  const stoop = genkan.boundingBox!.clone().applyMatrix4(at(home));
  assert.ok(stoop.min.x > 0 && stoop.max.x < lot.width / 2);
  assert.ok(stoop.min.z < -.6 && stoop.min.z > -.65 && stoop.max.z <= .001);
  const bay = tenant.boundingBox!.clone().applyMatrix4(at(office));
  close(bay.min.x, -2.05); close(bay.max.x, -.75);
  close(bay.min.y, 0); close(bay.max.y, 3.1);
  assert.ok(bay.min.z > -.03 && bay.max.z > .72 && bay.max.z < .76);
  draw(new THREE.Vector3(0, 1, -58));
  assert.equal(home.count, 0); assert.equal(office.count, 0);
  home.dispose(); office.dispose(); tenant.dispose(); genkan.dispose(); paint.dispose();
});

test('the glass stays in the turned storefront and follows its interior through distance transitions', async () => {
  const night = { value: 1 }, solids = buildingFinish(night), glass = displayGlass(night);
  const b = new CityMeshBuilder(530, -756), group = new THREE.Group(), paint = new THREE.MeshBasicMaterial();
  const lobby = await model('lobby'), inn = await model('inn');
  const chunk = new ShopChunk(b, new Map([['lobby', lobby], ['inn', inn]]), paint, solids, glass);
  b.frame(lot.x, lot.base, lot.z, lot.yaw);
  b.print = shopTilePrint(shopTileIndex('reception'), .8, .1);
  assert.ok(chunk.room(lot, 'reception', -1, 5, 4.2, .3));
  b.frame(lot.x, lot.base, lot.z + 125, 0);
  b.print = shopTilePrint(shopTileIndex('inn'));
  assert.ok(chunk.room(lot, 'inn', -2, 2, 2.45, .02));

  const draw = chunk.finish(group, paint)!;
  const panes = mesh(group, 'glazing'), elevators = mesh(group, 'lobby'), townhouse = mesh(group, 'inn');
  const distant = group.getObjectByName('Shōtengai / distant fronts');
  assert.ok(distant instanceof THREE.Mesh && distant.material === paint);
  const cards: THREE.BufferGeometry = distant.geometry;
  const all = cards.index!.array.slice();
  assert.equal(elevators.material, solids);
  assert.equal(panes.material, glass);
  assert.ok(glass.transparent && !glass.depthWrite);
  assert.equal(panes.count, 0);
  const approach = (distance: number) => draw(new THREE.Vector3(lot.x - distance, lot.base, lot.z - 2));
  assert.equal(approach(75), 0);
  const triangles = approach(35);
  assert.equal(elevators.count, 1); assert.equal(townhouse.count, 0);
  assert.equal(panes.count, 3);
  assert.equal(triangles, lobby.index!.count / 3 - 2 + panes.count * 2);
  assert.equal(cards.drawRange.count, 6);
  assert.deepEqual(cards.index!.array.slice(0, 6), all.slice(6));
  const bounds = lobby.boundingBox!.clone().applyMatrix4(at(elevators));
  close(bounds.min.z, 11); close(bounds.max.z, 17); close(bounds.max.y, 7.2);
  const normal = new THREE.Vector3().fromBufferAttribute(panes.geometry.getAttribute('normal'), 0);
  for (let i = 0; i < panes.count; i++) {
    const pose = at(panes, i);
    const extent = new THREE.Box3().setFromObject(new THREE.Mesh(panes.geometry, glass)).applyMatrix4(pose);
    assert.ok(bounds.containsBox(extent));
    close(normal.clone().transformDirection(pose).x, -1);
    // Pane lies just inside the bronze jambs. The rear wall is 2.5 metres deeper.
    close(extent.min.x, 10.25, .012);
  }
  const version = panes.instanceMatrix.version;
  assert.equal(approach(60), triangles);
  assert.equal(panes.instanceMatrix.version, version);
  assert.equal(approach(70), 0);
  assert.equal(panes.count, 0);
  assert.equal(cards.drawRange.count, 12);
  assert.deepEqual(cards.index!.array, all);
  draw(new THREE.Vector3(lot.x, lot.base, lot.z + 118));
  assert.equal(townhouse.count, 1); assert.equal(elevators.count, 0);
  assert.equal(panes.count, 0);
  assert.deepEqual(cards.index!.array.slice(0, 6), all.slice(0, 6));
  let released = 0;
  panes.geometry.addEventListener('dispose', () => released++);
  panes.dispose();
  assert.equal(released, 1);
  cards.dispose(); elevators.dispose(); townhouse.dispose(); lobby.dispose(); inn.dispose();
  paint.dispose(); glass.dispose(); solids.dispose();
});

test('the finish and plate glass share the changing night level without rebuilding their programs', () => {
  const night = { value: 0 };
  for (const material of [buildingFinish(night), displayGlass(night)]) {
    const { vertexShader, fragmentShader } = THREE.ShaderLib.standard;
    const shader = { uniforms: {}, vertexShader, fragmentShader } as Parameters<typeof material.onBeforeCompile>[0];
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    assert.equal(shader.uniforms.omNight, night);
    night.value = 1;
    assert.equal(shader.uniforms.omNight!.value, 1);
    if (material.transparent) {
      assert.match(shader.fragmentShader, /textureCubeUV/);
      assert.match(shader.fragmentShader, /diffuseColor\.a/);
      // The same gasket width in metres on a narrow door and a full-width display.
      assert.ok(shader.vertexShader.includes('omSize = vec2(length(frame[0].xyz),length(frame[1].xyz))'));
      assert.ok(shader.fragmentShader.includes('min(omUv,1.-omUv) * omSize'));
      assert.ok(shader.fragmentShader.includes('2. * f / (1. + f)'));
      assert.ok(shader.fragmentShader.includes('ripple.x * acrossPane + ripple.y * up'));
    } else {
      assert.match(shader.vertexShader, /_surface/);
      assert.match(shader.fragmentShader, /totalEmissiveRadiance/);
    }
    night.value = 0;
    material.dispose();
  }
});

for (const [atlas, kind, rows] of [['printshop', 5, 4], ['sleeves', 6, 5]] as const)
test(atlas + ' designs stay inside their padded cells and no triangle mixes paper and light samples', async () => {
  const bytes = await readFile(new URL('../public/assets/models/omote/' + atlas + '.webp', import.meta.url));
  assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  const designs = new Set<number>();
  for (const name of [...rooms, 'tenant'] as const) {
    if (['sushi','soba','yakitori'].includes(name)) continue; // Separate menu sheet.
    const g = await model(name);
    const a = g.getAttribute('_surface'), index = g.index!;
    let papers = 0;
    for (let k = 0; k < index.count; k += 3) {
      if (a.getZ(index.getX(k)) !== kind) continue;
      let cell = -1;
      for (let c = k; c < k + 3; c++) {
        const i = index.getX(c), x = a.getX(i) * 4, y = (1 - a.getY(i)) * rows;
        assert.equal(a.getZ(i), kind, name);
        assert.ok(x > 0 && x < 4 && y > 0 && y < rows);
        for (const s of [x, y]) assert.ok(s % 1 >= .02 && s % 1 <= .98, name);
        const id = Math.floor(x) + Math.floor(y) * 4;
        if (cell >= 0) assert.equal(cell, id);
        cell = id;
      }
      designs.add(cell);
      papers++;
    }
    const printed = kind === 5 ? !['bunko', 'lounge'].includes(name) :
      ['records', 'electronics', 'bunko', 'lounge', 'clocks', 'pharmacy'].includes(name);
    assert.equal(papers > 0, printed, name);
    g.dispose();
  }
  assert.equal(designs.size, 4 * rows);
});

test('planters sit on grade, clear the doorway and disappear before the distant storefront takes over', async () => {
  const b = new CityMeshBuilder(0, 0), paint = new THREE.MeshStandardMaterial(), group = new THREE.Group();
  b.frame(0, 0, 0, 0);
  const names = ['azalea', 'aspidistra', 'bonsai'] as const;
  const pots = await Promise.all(names.map(name => model(name)));
  const entry = await model('genkan');
  const chunk = new ShopChunk(b, new Map<Model, THREE.BufferGeometry>([
    ['genkan', entry], ...names.map((name, i) => [name, pots[i]!] as const),
  ]), paint);
  for (const [i, g] of pots.entries()) {
    assert.ok(g.index!.count < 4500 * 3);
    const { min, max } = g.boundingBox!;
    close(min.y, 0, .008);
    assert.ok(max.y > .6 && max.y < .95);
    chunk.entry({ ...lot, seed: i * 512, typology: 'house' }, 0);
  }
  const draw = chunk.finish(group, paint)!;
  draw(new THREE.Vector3(0, 1.6, -8));
  for (const [i, name] of names.entries()) {
    const pot = mesh(group, name);
    assert.equal(pot.count, 1);
    const box = pots[i]!.boundingBox!.clone().applyMatrix4(at(pot));
    assert.ok(box.min.x > .71 && box.max.z < 0 && box.min.z > -.7);
  }
  draw(new THREE.Vector3(0, 1.6, -39));
  assert.equal(mesh(group, 'genkan').count, 3);
  for (const name of names) assert.equal(mesh(group, name).count, 0);
  for (const child of group.children) if (child instanceof THREE.InstancedMesh) child.dispose();
  for (const g of [entry, ...pots]) g.dispose();
  paint.dispose();
});

test('display glass uses the completed street capture in the main view only and releases it on a course change', () => {
  const mat = displayGlass({ value: 1 }), texture = new THREE.Texture();
  const local = () => ({ texture, position: new THREE.Vector3(4, 5, 6), radius: 24 });
  const sh = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<typeof mat.onBeforeCompile>[0];
  const renderer = {} as THREE.WebGLRenderer;
  mat.onBeforeCompile(sh, renderer);
  const scene = new THREE.Scene(), panel = new THREE.PlaneGeometry();
  const render = (camera: THREE.Camera) => mat.onBeforeRender(renderer, scene, camera, panel, new THREE.Mesh(panel, mat), new THREE.Group());
  const cam = new THREE.PerspectiveCamera(), cube = new THREE.WebGLCubeRenderTarget(16);
  useRealLocalProbe(local);
  try {
    render(cam);
    assert.equal(sh.uniforms.omProbe!.value, texture);
    assert.deepEqual(sh.uniforms.omCentreRadius!.value.toArray(), [4, 5, 6, 24]);
    render(new THREE.CubeCamera(.1, 10, cube).children[0] as THREE.Camera);
    assert.equal(sh.uniforms.omProbe!.value, null);
    assert.equal(sh.uniforms.omCentreRadius!.value.w, 0);
  } finally { releaseRealLocalProbe(local); }
  render(cam);
  assert.equal(sh.uniforms.omProbe!.value, null);
  panel.dispose(); cube.dispose(); mat.dispose(); texture.dispose();
});

test('the parked bicycle stays clear of the stoop, rests on its tyres and drops out at distance', async () => {
  const b = new CityMeshBuilder(0, 0), frame = await model('jitensha'), entry = await model('genkan');
  const paint = new THREE.MeshStandardMaterial(), group = new THREE.Group();
  b.frame(0, 0, 0, 0);
  assert.equal(new ShopChunk(b, new Map(), paint).bicycle(0, -.45, new THREE.Color()), false);
  const chunk = new ShopChunk(b, new Map([['jitensha', frame], ['genkan', entry]]), paint);
  chunk.entry({ ...lot, typology: 'house', character: 'hamlet', width: 10, clearance: 5 }, 2.7);
  const draw = chunk.finish(group, paint)!;
  draw(new THREE.Vector3(1, 1, -8));
  const bike = mesh(group, 'jitensha'), door = mesh(group, 'genkan');
  assert.equal(bike.count, 1);
  assert.ok(frame.index!.count <= 3 * 10000);
  const box = frame.boundingBox!.clone().applyMatrix4(at(bike));
  const step = entry.boundingBox!.clone().applyMatrix4(at(door));
  assert.ok(box.max.x < step.min.x && box.max.z < -.87);
  close(box.min.y, 0, .005);
  draw(new THREE.Vector3(0, 1, -58));
  assert.equal(bike.count, 0);
  bike.dispose(); door.dispose(); frame.dispose(); entry.dispose(); paint.dispose();
});

test('parked bikes avoid overlapping each other and the actual sliding door on a rotated shop', () => {
  const b = new CityMeshBuilder(0, 0), paint = new THREE.MeshBasicMaterial();
  const group = new THREE.Group(), stub = new THREE.BoxGeometry();
  const chunk = new ShopChunk(b, new Map([['clocks', stub], ['jitensha', stub]]), paint);
  b.frame(9, 0, -7, Math.PI / 2);
  b.print = shopTilePrint(shopTileIndex('clocks'));
  assert.ok(chunk.room(lot, 'clocks', -2.7, 2.7, 2.6, .12));
  assert.equal(chunk.fittedRooms, 1);
  for (const x of [-1.366, 1, 1.32]) assert.ok(chunk.bicycle(x, -.46, new THREE.Color()));
  const draw = chunk.finish(group, paint)!;
  draw(new THREE.Vector3(1, 1, -8));
  const bike = mesh(group, 'jitensha');
  assert.equal(bike.count, 1);
  close(at(bike).elements[14]!, -8);
  bike.dispose(); mesh(group, 'clocks').dispose();
  (group.getObjectByName('Shōtengai / distant fronts') as THREE.Mesh).geometry.dispose();
  stub.dispose(); paint.dispose();
});

test('window cards use their own four menu cells and the milk board rests on four rubber shoes', async () => {
  for (const [i, name] of (['soba', 'yakitori', 'sushi', 'kanban'] as const).entries()) {
    const g = await model(name), a = g.getAttribute('_surface'), positions = g.getAttribute('position');
    const prints = new THREE.Box2(), feet = new THREE.Box2();
    for (let k = 0; k < a.count; k++) {
      if (a.getZ(k) === 5) prints.expandByPoint(new THREE.Vector2(a.getX(k)*4-i, (1-a.getY(k))*4-3));
      if (positions.getY(k) < .005) feet.expandByPoint(new THREE.Vector2(positions.getX(k), positions.getZ(k)));
    }
    for (const axis of ['x', 'y'] as const) {
      close(prints.min[axis], 16.5/512);
      close(prints.max[axis], 1-16.5/512);
    }
    if (name === 'kanban') {
      assert.ok(feet.min.x < -.25 && feet.max.x > .25 && feet.min.y < -.25 && feet.max.y > .25);
      close(g.boundingBox!.min.y, 0);
    }
    g.dispose();
  }
});

test('the telephone pad supports the frame and all five panes turn with it even with no shop cards', async () => {
  const b = new CityMeshBuilder(0, 0), g = await model('denwa'), paint = new THREE.MeshBasicMaterial();
  b.frame(1, 0, 2, Math.PI/2);
  close(g.boundingBox!.min.y, .12);
  close(g.boundingBox!.max.y, 2.35);
  const chunk = new ShopChunk(b, new Map([['denwa', g]]), paint, paint, paint);
  assert.ok(chunk.phone(0, 0));
  assert.ok(chunk.obstructed(0, .45, .1));
  const group = new THREE.Group(), draw = chunk.finish(group, paint)!;
  const expected = g.index!.count / 3 + 10;
  assert.equal(draw(new THREE.Vector3(12,1,28)), expected);
  const panes = mesh(group, 'glazing');
  assert.equal(panes.count, 5);
  const normals = new Map<string,number>();
  for (let i = 0; i < 5; i++) {
    const n = new THREE.Vector3(0,0,-1).transformDirection(at(panes,i)).toArray().map(Math.round).join();
    normals.set(n, (normals.get(n) ?? 0) + 1);
  }
  assert.equal(normals.get('-1,0,0'), 2);
  assert.equal(normals.get('1,0,0'), 1);
  assert.equal(normals.get('0,0,1'), 1);
  assert.equal(normals.get('0,0,-1'), 1);
  assert.equal(draw(new THREE.Vector3(12,1,29)), expected);
  mesh(group, 'denwa').dispose(); panes.dispose(); g.dispose(); paint.dispose();
});

test('the string hangs clear of the awning fabric and above the walking line', () => {
  const mat = new THREE.MeshBasicMaterial();
  setPicture('real');
  try {
    for (const seed of [3, 4, 7]) {
      const b = new CityMeshBuilder(0, 0);
      const shop = b.frontage = new ShopChunk(b, new Map(), mat);
      const row: { y: number; z: number; scale: number }[] = [];
      shop.lantern = (_x, y, z, _stencil, scale, bracket) => {
        if (!bracket) row.push({ y, z, scale });
        return true;
      };
      buildLot(b, { ...lot, seed, typology: 'shophouse', x: 0, base: 0, z: 0, yaw: 0 }, []);
      const parts = b.finish();
      const awning = parts.get('awning')!;
      awning.computeBoundingBox();
      const hem = awning.boundingBox!.min;
      assert.equal(row.length, 11);
      for (const { y, z, scale } of row) {
        // The plinth lifts the lot by 100 mm above its local origin.
        close(y + .405 * scale + .1, hem.y + .26);
        assert.ok(z + .199 * scale < hem.z - .03);
        assert.ok(y - .329 * scale > 2.05);
      }
      for (const part of parts.values()) part.dispose();
    }
  } finally {
    mat.dispose();
    setPicture('pixel');
  }
});

test('two lanterns exchange near and far batches without losing the position or the trade stencil', async () => {
  const { distantChochin } = await import('../src/game/three/period-city/chochin');
  const b = new CityMeshBuilder(120,-20), group = new THREE.Group(), paint = new THREE.MeshBasicMaterial();
  const lamp = await model('chochin'), far = distantChochin();
  const chunk = new ShopChunk(b, new Map([['chochin', lamp]]), paint, paint, undefined, paint, far);
  b.frame(121,0,-19,0);
  assert.ok(chunk.lantern(0, 2.4, -.3, 6, 1));
  assert.ok(chunk.lantern(64, 2.4, -.3, 9, .8));
  const draw = chunk.finish(group,paint)!;
  const near = mesh(group,'chochin'), distant = group.getObjectByName('Shōtengai / distant paper lanterns');
  assert.ok(distant instanceof THREE.InstancedMesh);
  assert.equal(draw(new THREE.Vector3(320,2,-20)), 2*far.index!.count/3);
  assert.equal(distant.count, 2);
  for (const [dx, local, other] of [[0,6,9],[64,9,6],[31,9,6],[0,6,9]] as const) {
    const n = draw(new THREE.Vector3(121+dx,2,-20));
    assert.equal(n, (lamp.index!.count + far.index!.count)/3);
    assert.equal(near.count, 1); assert.equal(distant.count, 1);
    assert.equal(near.instanceColor!.getX(0), local); assert.equal(distant.instanceColor!.getX(0), other);
    close(at(near).elements[12], local === 6 ? 1 : 65);
  }
  near.dispose(); distant.dispose(); paint.dispose(); lamp.dispose(); far.dispose();
});
