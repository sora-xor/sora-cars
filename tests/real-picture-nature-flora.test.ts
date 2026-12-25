import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { cullStaticBatch } from '../src/game/three/real/batch-cull';

test('cedar stands keep their needle colour across chunk boundaries, planting order and detail changes', async t => {
  const { floraTreeMeshes, FLORA_KIND } = await import('../src/game/three/period-city/flora');
  const picture = getPicture();
  t.after(() => setPicture(picture));
  setPicture('real');
  // Hold the form and individual seed constant so only the stand varies.
  const positions = Array.from({ length: 65 }, (_, k) => (k - 32) * 2);
  function stand(xs: number[], originX: number, originZ: number, level: 0 | 1, green = .32) {
    const rows = xs.flatMap(x => [FLORA_KIND.cedar, x - originX, 4, -12 - originZ, .25, 1, .15, green, .09, 17]);
    const parts = floraTreeMeshes(rows, level, false, { originX, originZ });
    t.after(() => { for (const mesh of parts) mesh.dispose(); });
    assert.equal(parts.length, 2, 'one shared draw each for bark and needles');
    const crown = parts.find(mesh => mesh.name.endsWith('sugi crown'))!;
    const bark = parts.find(mesh => mesh.name.endsWith('sugi bark'))!;
    assert.equal(crown.count, xs.length);
    assert.equal(bark.instanceColor, null);
    assert.deepEqual(bark.instanceMatrix.array, crown.instanceMatrix.array);
    assert.ok((crown.material as THREE.MeshStandardMaterial).vertexColors && crown.instanceColor);
    return xs.map((_, index) => {
      const c = new THREE.Color();
      crown.getColorAt(index, c);
      return c.r / c.b;
    });
  }
  const hues = stand(positions, 0, 0, 0);
  assert.deepEqual(stand([...positions].reverse(), -72, 41, 1).reverse(), hues);
  assert.ok(Math.max(...hues) - Math.min(...hues) > .16, 'the stand changes along the road');
  assert.ok(hues.every((h, i) => i === 0 || Math.abs(h - hues[i - 1]!) < .11), 'no colour steps');
  assert.ok(stand([0], 0, 0, 0, .12)[0]! < stand([0], 0, 0, 0, .68)[0]!, 'retain the planted greens');
});

test('real picture: the period city\'s flora shows the photographed mountain atlas, every card inside one cell', async () => {
  setPicture('real');
  const { floraMeshes, FLORA_KIND, FLORA_STRIDE } = await import('../src/game/three/period-city/flora');
  const kinds = Object.values(FLORA_KIND);
  const data: number[] = [];
  kinds.forEach((kind, i) => { const row = new Array(FLORA_STRIDE).fill(0); row[0] = kind; row[1] = i * 4; row[5] = 1; row[6] = .95; row[7] = .15; row[8] = .03; row[9] = i; data.push(...row); });
  const meshes = floraMeshes(data);
  const leaves = meshes.find(mesh => mesh.name === 'Period flora leaves')!;
  assert.equal((leaves.material as THREE.Material).name, 'r26-flora-crown');
  // The shadow pass cuts the same photographed leaves.
  assert.equal((leaves.customDepthMaterial as THREE.MeshDepthMaterial).map, (leaves.material as THREE.MeshStandardMaterial).map);
  const uv = leaves.geometry.getAttribute('uv');
  for (let q = 0; q + 3 < uv.count; q += 4) {
    const us = [0, 1, 2, 3].map(k => uv.getX(q + k)), vs = [0, 1, 2, 3].map(k => uv.getY(q + k));
    const column = Math.floor(Math.min(...us) * 4), row = Math.floor(Math.min(...vs) * 4);
    // A card spans (nearly) one whole 512-texel cell of the 2048 atlas, never two.
    assert.ok(Math.max(...us) <= (column + 1) / 4 && Math.max(...vs) <= (row + 1) / 4, `card ${q / 4} straddles cells`);
    assert.ok(Math.max(...us) - Math.min(...us) > .24 && Math.max(...vs) - Math.min(...vs) > .24, `card ${q / 4} spans its cell`);
  }
});

test('picture switch between races: the flora draws each picture\'s own plants, never the other\'s', async () => {
  const { floraMeshes, FLORA_KIND, FLORA_STRIDE } = await import('../src/game/three/period-city/flora');
  const row = new Array(FLORA_STRIDE).fill(0); row[0] = FLORA_KIND.bush; row[5] = 1; row[6] = .95; row[7] = .15; row[8] = .03;
  const leavesOf = () => floraMeshes(row).find(mesh => mesh.name === 'Period flora leaves')!;
  setPicture('real');
  const real = leavesOf();
  setPicture('pixel');
  const pixel = leavesOf();
  setPicture('clean');
  const clean = leavesOf();
  setPicture('real');
  const again = leavesOf();
  assert.equal((real.material as THREE.Material).name, 'r26-flora-crown');
  assert.equal((pixel.material as THREE.Material).name, 'period-flora-leaves');
  assert.equal(clean.material, pixel.material, 'pixel and clean share the painted plants');
  assert.equal(again.material, real.material);
  // The painted cards keep the painted atlas's coordinates (the real remap never reaches them).
  assert.notDeepEqual(Array.from(pixel.geometry.getAttribute('uv').array), Array.from(real.geometry.getAttribute('uv').array));
  // A real bush carries three smaller leaf clusters for each painted pad; the painted bush is as it was.
  assert.equal(real.geometry.getAttribute('position').count, pixel.geometry.getAttribute('position').count * 3);
  setPicture('pixel');
});

test('real picture: the period city\'s maples and cedars are the photographed trees, at the painted height, tinted per tree', async () => {
  const { floraMeshes, floraTreeMeshes, FLORA_KIND, FLORA_STRIDE } = await import('../src/game/three/period-city/flora');
  const rows: number[] = [];
  const plant = (kind: number, x: number, tint: readonly number[]) => { const row = new Array(FLORA_STRIDE).fill(0);
    row[0] = kind; row[1] = x; row[5] = 1; row[6] = tint[0]; row[7] = tint[1]; row[8] = tint[2]; row[9] = x; rows.push(...row); };
  plant(FLORA_KIND.maple, 0, [.95, .052, .04]); plant(FLORA_KIND.maple, 8, [.88, .47, .09]); plant(FLORA_KIND.maple, 16, [.26, .36, .12]);
  plant(FLORA_KIND.cedar, 24, [.05, .1, .06]); plant(FLORA_KIND.bush, 32, [.9, .3, .05]); plant(FLORA_KIND.pine, 40, [.1, .2, .09]);
  setPicture('pixel');
  assert.deepEqual(floraTreeMeshes(rows), [], 'the painted pictures keep their painted plants');
  assert.equal(floraMeshes(rows)[0]!.instanceCount, 6);
  setPicture('real');
  assert.equal(floraMeshes(rows)[0]!.instanceCount, 1, 'only the bush stays a painted-card plant');
  const trees = floraTreeMeshes(rows);
  const names = trees.map(mesh => mesh.name).sort();
  assert.ok(names.includes('Period flora r26 maple crown') && names.includes('Period flora r26 oak crown') && names.includes('Period flora r26 sugi bark'), names.join());
  // Round 27: the castle moats' black pines are the real picture's own pines (cloud pads of needles), at the painted 8-11 m.
  assert.ok(names.includes('Period flora r26 pine crown') && names.includes('Period flora r26 pine bark'), names.join());
  for (const mesh of trees) {
    assert.ok(mesh.castShadow && mesh.customDepthMaterial && mesh.userData.sharedGeometry);
    mesh.computeBoundingBox();
    const height = mesh.boundingBox!.max.y - mesh.boundingBox!.min.y;
    // A maple's crown (every colour variant's) tops out at the painted 6.5 m tree's height, its leaves 3.8 m deep or more.
    if (/maple crown/.test(mesh.name)) assert.ok(height > 3.8 && height < 7.5 && mesh.boundingBox!.max.y > 5.9 && mesh.boundingBox!.max.y < 7.5, `maple ${height}, top ${mesh.boundingBox!.max.y}`);
    // A cedar tops out at 20-26 m, its crown over the upper two thirds of the trunk (round 27: a bare lower trunk).
    if (/pine crown/.test(mesh.name)) assert.ok(mesh.boundingBox!.max.y > 8 && mesh.boundingBox!.max.y < 11.5, `pine top ${mesh.boundingBox!.max.y}`);
    if (/sugi crown/.test(mesh.name)) assert.ok(height > 12 && mesh.boundingBox!.max.y > 20 && mesh.boundingBox!.max.y < 26, `sugi ${height}, top ${mesh.boundingBox!.max.y}`);
  }
  // A crimson maple turns its photographs redder than a gold one (instance colour on the crown).
  const maples = trees.filter(mesh => mesh.name === 'Period flora r26 maple crown');
  const colours = maples.flatMap(mesh => Array.from({ length: mesh.count }, (_, n) => { const c = new THREE.Color(); mesh.getColorAt(n, c); return c; }));
  assert.equal(colours.length, 2);
  const [crimson, gold] = colours.sort((a, b) => a.g - b.g) as [THREE.Color, THREE.Color];
  assert.ok(crimson.g / crimson.r < gold.g / gold.r);
  setPicture('pixel');
});

test('real picture: a painted card splits into smaller cards inside it (realSplitCards)', async () => {
  const { realSplitCards } = await import('../src/game/three/real/nature-trees');
  const g = new THREE.BufferGeometry();
  // One card 2 m across (flora.ts card(): c - a - b, c + a - b, c + a + b, c - a + b), with a spray value.
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([.1, .2, .3, .2, .3, .4, .1, .4], 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(1), 3));
  g.setAttribute('leafCentre', new THREE.Float32BufferAttribute(new Array(16).fill(.25), 4));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const split = realSplitCards(g, 3, .5, 1);
  assert.equal(split.getAttribute('position').count, 12);
  assert.equal(split.index!.count, 18);
  const p = split.getAttribute('position'), uv = split.getAttribute('uv');
  for (let q = 0; q < 3; q++) {
    const xs = [0, 1, 2, 3].map(k => p.getX(q * 4 + k)), zs = [0, 1, 2, 3].map(k => p.getZ(q * 4 + k));
    assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - 1) < 1e-6 && Math.abs(Math.max(...zs) - Math.min(...zs) - 1) < 1e-6, 'half the size');
    assert.ok(Math.min(...xs) >= -1 - 1e-6 && Math.max(...xs) <= 1 + 1e-6, 'inside the painted card');
    assert.deepEqual([0, 1, 2, 3].map(k => [uv.getX(q * 4 + k), uv.getY(q * 4 + k)].map(v => +v.toFixed(4))), [[.1, .2], [.3, .2], [.3, .4], [.1, .4]]);
  }
  assert.equal(split.getAttribute('leafCentre').getW(5), .25);
});

test('real picture: the period city\'s plants take the lamps\' direct light and the street\'s spill as the ground does, and cut out after the normal map', async () => {
  setPicture('real');
  const { realFloraMaterials } = await import('../src/game/three/real/nature-trees');
  const { foliage } = realFloraMaterials();
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader, defines: {} };
  foliage.onBeforeCompile(shader as never, undefined as never);
  // The ground's world bounce (world-gi.ts): its lamp heads and shop fronts, a wider wrap for leaves.
  assert.ok(shader.uniforms.soraGiEmitters && shader.uniforms.soraGiLevel);
  assert.match(shader.fragmentShader, /soraGiLamps\(soraGiWorld, soraGiNormal, 0\.6000\) \* 1\.0000/);
  assert.match(shader.fragmentShader, /soraGiShops\(/);
  assert.doesNotMatch(shader.fragmentShader, /vNatureLamp\b/);
  // The lamps' direct light, as LIGHT's pools light the road: candela over the distance squared, the lamp profile (a
  // batwing, or the pool's cone over a skirt), the pool's 30 m reach, through the leaf's Lambert reflectance.
  assert.ok(shader.uniforms.natureFloraLamp && shader.uniforms.natureLampProfile && shader.uniforms.natureLampCone);
  assert.match(shader.vertexShader, /vNatureFloraLamp = natureFloraLampLight\(/);
  assert.match(shader.vertexShader, /relative = d2 \/ 900\.0/);
  assert.match(shader.vertexShader, /shape \* edge \* edge \/ max\(\.01, d2\)/);
  assert.match(shader.fragmentShader, /outgoingLight \+= vNatureFloraLamp \* BRDF_Lambert\(diffuseColor\.rgb\)/);
  assert.match(foliage.customProgramCacheKey(), /r26-flora-crown-v10.*r26-flora-v1/);
  // At the lamps' tuned level the plants take its 520 cd; by day none.
  const { updateRealNature, natureUniforms } = await import('../src/game/three/real/nature-trees');
  const camera = new THREE.PerspectiveCamera();
  updateRealNature(0, camera, [], new THREE.Color(1, .6, .3), 1, 0);
  assert.equal(natureUniforms.natureFloraLamp.value.x, 520);
  updateRealNature(0, camera, [], new THREE.Color(1, .6, .3), 0, 0);
  assert.equal(natureUniforms.natureFloraLamp.value.x, 0);
  const decide = shader.fragmentShader.indexOf('natureDrop = natureAlpha < natureCut;');
  const normal = shader.fragmentShader.indexOf('#include <normal_fragment_maps>'), drop = shader.fragmentShader.indexOf('if (natureDrop) discard;');
  assert.ok(decide > 0 && normal > decide && drop > normal, 'decide, then the normal map, then discard');
  setPicture('pixel');
});

/** A batch of `count` plants of two shapes scattered over 400 m (seeded), its frame moved off the origin. */
function plantedBatch(count: number): THREE.BatchedMesh {
  const a = new THREE.BoxGeometry(1, 3, 1), b = new THREE.SphereGeometry(1.5, 6, 4);
  const batch = new THREE.BatchedMesh(count, 2000, 6000, new THREE.MeshBasicMaterial());
  const ids = [batch.addGeometry(a), batch.addGeometry(b)], matrix = new THREE.Matrix4();
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < count; i++) {
    const id = batch.addInstance(ids[i % 2]!);
    batch.setMatrixAt(id, matrix.compose(new THREE.Vector3(random() * 400 - 200, random() * 4, random() * 400 - 200),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * 6), new THREE.Vector3().setScalar(.5 + random())));
  }
  batch.position.set(30, 0, -12); batch.updateMatrixWorld(true);
  return batch;
}

/** What a batch draws after its culling for `camera`: start, count and instance of each draw, in instance order. */
function drawn(batch: THREE.BatchedMesh, camera: THREE.Camera): string[] {
  batch.onBeforeRender(null as unknown as THREE.WebGLRenderer, null as unknown as THREE.Scene, camera, batch.geometry, batch.material as THREE.Material, null as unknown as THREE.Group);
  const fields = batch as unknown as { _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount: number; _indirectTexture: THREE.DataTexture };
  const indirect = fields._indirectTexture.image.data as unknown as Uint32Array, out: string[] = [];
  for (let k = 0; k < fields._multiDrawCount; k++) out.push(`${indirect[k]}:${fields._multiDrawStarts[k]}:${fields._multiDrawCounts[k]}`);
  return out.sort();
}

test('static batch culling: the same plants drawn as three\'s own culling, for every view (sixth pass)', () => {
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, .1, 600), sun = new THREE.OrthographicCamera(-80, 80, 80, -80, 1, 400);
  const views: [THREE.Camera, THREE.Vector3, THREE.Vector3][] = [
    [camera, new THREE.Vector3(0, 2, 0), new THREE.Vector3(0, 2, -10)], [camera, new THREE.Vector3(40, 3, 60), new THREE.Vector3(-20, 0, 0)],
    [camera, new THREE.Vector3(-150, 1.5, 120), new THREE.Vector3(0, 1, 0)], [sun, new THREE.Vector3(60, 200, 40), new THREE.Vector3(0, 0, 0)]];
  for (const [view, at, look] of views) {
    view.position.copy(at); view.lookAt(look); view.updateMatrixWorld(true);
    const theirs = drawn(plantedBatch(900), view), ours = drawn(cullStaticBatch(plantedBatch(900)), view);
    assert.ok(theirs.length > 20 && theirs.length < 900, `a view that culls some (${theirs.length})`);
    assert.deepEqual(ours, theirs);
  }
});

test('static batch culling: nothing done and nothing uploaded while the camera holds still; a new view culls anew (sixth pass)', () => {
  const camera = new THREE.PerspectiveCamera(50, 16 / 9, .1, 600);
  camera.position.set(0, 2, 0); camera.lookAt(0, 2, -10); camera.updateMatrixWorld(true);
  const batch = cullStaticBatch(plantedBatch(600)), texture = (batch as unknown as { _indirectTexture: THREE.DataTexture })._indirectTexture;
  const first = drawn(batch, camera), version = texture.version;
  for (let i = 0; i < 5; i++) assert.deepEqual(drawn(batch, camera), first);
  assert.equal(texture.version, version, 'the indirect texture is not uploaded again for the same view');
  camera.position.set(0, 2, 1e-4); camera.updateMatrixWorld(true);
  assert.deepEqual(drawn(batch, camera), first, 'a hair\'s move draws the same plants');
  assert.equal(texture.version, version, 'and uploads nothing');
  camera.lookAt(10, 2, 0); camera.updateMatrixWorld(true);
  assert.notDeepEqual(drawn(batch, camera), first);
  assert.ok(texture.version > version, 'a new set drawn is uploaded');
  // A plant hidden after the batch was set is measured again.
  const shown = drawn(batch, camera), hide = Number(shown[0]!.split(':')[0]);
  batch.setVisibleAt(hide, false);
  assert.ok(!drawn(batch, camera).some(item => item.startsWith(`${hide}:`)));
});

test('visibility swaps refresh static spheres in place, even across a wireframe fallback', () => {
  const count = 256, batch = cullStaticBatch(plantedBatch(count)), reference = plantedBatch(count);
  const camera = new THREE.PerspectiveCamera(70, 1.5, .1, 600);
  const Float64 = globalThis.Float64Array;
  let allocations = 0;
  try {
    globalThis.Float64Array = new Proxy(Float64, {
      construct(target, args) {
        if (args[0] === count * 4) allocations++;
        return Reflect.construct(target, args);
      },
    });
    const first = drawn(batch, camera), id = Number(first[0]!.split(':')[0]);
    assert.deepEqual(first, drawn(reference, camera));
    for (const visible of [false, true, false, true]) {
      batch.setVisibleAt(id, visible);
      reference.setVisibleAt(id, visible);
      if (!visible) {
        (batch.material as THREE.MeshBasicMaterial).wireframe = true;
        drawn(batch, camera);
        (batch.material as THREE.MeshBasicMaterial).wireframe = false;
      }
      assert.deepEqual(drawn(batch, camera), drawn(reference, camera));
    }
    batch.setGeometryIdAt(id, 1 - id % 2);
    reference.setGeometryIdAt(id, 1 - id % 2);
    assert.deepEqual(drawn(batch, camera), drawn(reference, camera));
    assert.equal(allocations, 1, 'one sphere array for the lifetime of a fixed-size batch');
  } finally { globalThis.Float64Array = Float64; }
});

test('the real picture\'s flora batches cull once per view; the painted pictures\' keep three\'s own culling (sixth pass)', async () => {
  const { floraMeshes, FLORA_KIND, FLORA_STRIDE } = await import('../src/game/three/period-city/flora');
  const data: number[] = [];
  for (let i = 0; i < 12; i++) { const row = new Array(FLORA_STRIDE).fill(0); row[0] = FLORA_KIND.bush; row[1] = i * 3; row[5] = 1; row[6] = .5; row[7] = .4; row[8] = .2; row[9] = i; data.push(...row); }
  try {
    setPicture('real');
    for (const mesh of floraMeshes(data)) {
      assert.equal(mesh.sortObjects, false, mesh.name);
      assert.ok(Object.prototype.hasOwnProperty.call(mesh, 'onBeforeRender'), `${mesh.name}: its own culling`);
    }
    setPicture('pixel');
    for (const mesh of floraMeshes(data)) {
      assert.equal(mesh.sortObjects, true, mesh.name);
      assert.ok(!Object.prototype.hasOwnProperty.call(mesh, 'onBeforeRender'), `${mesh.name}: three's culling`);
    }
  } finally { setPicture('pixel'); }
});

test('adjacent tufts keep their per-vertex colour and matrix slots through culls, shadow cameras and overrides', async t => {
  const picture = getPicture();
  setPicture('real');
  t.after(() => setPicture(picture));
  const { floraMeshes, FLORA_KIND, FLORA_STRIDE } = await import('../src/game/three/period-city/flora');
  const data: number[] = [];
  for (let i = 0; i < 120; i++) {
    const row = new Array(FLORA_STRIDE).fill(0);
    row[0] = FLORA_KIND.grass;
    row[1] = i % 15 === 7 ? 350 : (i % 8) - 4;
    row[3] = -10 - i / 3;
    row[5] = 1;
    row[6] = i / 120;
    row[9] = i;
    data.push(...row);
  }
  const [batch] = floraMeshes(data) as [THREE.BatchedMesh];
  const beauty = batch.material as THREE.Material, depth = batch.customDepthMaterial!;
  const slots = batch.geometry.getAttribute('soraPlantSlot'), index = batch.geometry.index!;
  const camera = new THREE.PerspectiveCamera(80, 1, .1, 100);
  const fields = batch as unknown as { _multiDrawStarts: Int32Array; _multiDrawCounts: Int32Array; _multiDrawCount: number };
  const read = (m: THREE.Material) => {
    batch.onBeforeRender(null!, null!, camera, batch.geometry, m, null!);
    const ids: number[] = [];
    for (let k = 0; k < fields._multiDrawCount; k++) {
      const start = fields._multiDrawStarts[k]! / index.array.BYTES_PER_ELEMENT;
      for (let j = 0; j < fields._multiDrawCounts[k]!; j++) ids.push(slots.getX(index.getX(start + j)) - 1);
    }
    return ids;
  };
  const visible = Array.from({length:120}, (_,i)=>i).filter(i=>i%15!==7);
  const standard = new THREE.MeshBasicMaterial();
  const indirect = (batch as unknown as { _indirectTexture: THREE.DataTexture })._indirectTexture;
  const first = read(beauty);
  assert.ok(indirect.version > 0, 'the first joined draw must allocate the active unsigned integer sampler');
  const uploaded = indirect.version;
  camera.position.z = .1;
  camera.updateMatrixWorld();
  assert.deepEqual(read(depth), first);
  assert.equal(indirect.version, uploaded, 'a joined shadow draw reuses the same sampler');
  const original = read(standard);
  assert.deepEqual(first, original);
  assert.equal(fields._multiDrawCount, visible.length);
  assert.deepEqual([...new Set(original)], visible);
  for (const m of [beauty, depth]) {
    assert.deepEqual(read(m), original);
    assert.equal(fields._multiDrawCount, 9);
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, defines: {} };
    m.onBeforeCompile(shader as never, null!);
    assert.match(shader.vertexShader, /return soraPlantSlot - 1\.;/);
  }
  batch.setVisibleAt(21,false);
  const trimmed = original.filter(i => i !== 21);
  assert.deepEqual(read(depth), trimmed);
  assert.deepEqual(read(standard), trimmed);
  assert.equal(fields._multiDrawCount, visible.length - 1);
  assert.deepEqual(read(beauty), trimmed);
  const shared = floraMeshes(Array.from({length:40},()=>data).flat())[0]!;
  assert.equal(shared.geometry.getAttribute('soraPlantSlot').getX(0), 0);
  assert.ok(shared.geometry.attributes.position.count < slots.count);
  standard.dispose();
  batch.dispose();
  shared.dispose();
});
