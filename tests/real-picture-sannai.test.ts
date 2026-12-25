import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { bakedEnamel, decodeModel } from '../src/game/three/period-city/baked-model';
import { daiya, upperDaiya } from '../src/game/three/period-city/daiya';
import { daiyaBanks, NIKKO_BASHI, SACRED } from '../src/game/three/period-city/daiya-plan';
import { Shida } from '../src/game/three/period-city/shida';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import type { RoadModel } from '../src/game/three/period-city/roads-plan';
import { sannaiWood } from '../src/game/three/period-city/sannai-wood';
import { shinkyoBridge } from '../src/game/three/period-city/shinkyo';
import { taroSugi } from '../src/game/three/period-city/taro-sugi';
import { Wayside } from '../src/game/three/period-city/wayside';
import { shadowCasterBatches, StreamPrograms } from '../src/game/three/shader-warmup';

const d = localArcadeCourse(2);
const course = { poses: courseDrawing(d), length: d.finish, circuit: false };
const plan = arcadePeriodScenery(2, d.roadRevision, d.periodWidths);
const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: () => 0 });
const cedar = plan.landmarks.find(l => l.kind === 'taro-sugi')!;
const a = poseAt(course, cedar.p);

async function load(name: RoadModel) {
  if (!['jinjaodo', 'ishimon', 'tarosugi', 'daiya', 'daiya-bed', 'shinkyo', 'shida', 'root-bed'].includes(name))
    return new THREE.BufferGeometry();
  const raw = await readFile(new URL('../public/assets/models/roads/' + name + '.glb', import.meta.url));
  return decodeModel(new Uint8Array(raw).buffer);
}

test('the grid warms the bridge and shrine programs, including the waving fern shadow, before streaming', async t => {
  const models = new Wayside(layout, 'nikko', { value: 0 }, load);
  const grid = new THREE.Group(), actual = new THREE.Group();
  const b = new CityMeshBuilder(a.x, a.z);
  t.after(() => {
    actual.children.forEach(m => (m as THREE.InstancedMesh).dispose());
    b.finish().forEach(g => g.dispose());
    models.dispose();
  });
  assert.equal(models.prepare(grid), false);
  await models.ready;
  assert.ok(models.prepare(grid) && models.prepare(grid));
  assert.equal(grid.children.length, 1);
  const warm = grid.children[0]!;
  assert.equal(warm.visible, false);
  assert.ok(warm.userData.soraWarm);
  const chunk = models.chunk(b)!;
  daiya(b,layout);
  taroSugi(b,course,cedar);
  chunk.finish(actual, Math.floor(cedar.p/layout.chunkLength), layout.chunkLength);
  const programs = new StreamPrograms();
  const draws = programs.collect(grid);
  assert.ok(draws.some(m => m.name.includes('shinkyo')));
  assert.ok(draws.some(m => m.name.includes('shida') && m.customDepthMaterial));
  assert.ok(shadowCasterBatches(grid,programs.depth).length);
  assert.ok(actual.children.length >= 7);
  assert.deepEqual(programs.collect(actual), []);
  assert.deepEqual(shadowCasterBatches(actual,programs.depth), []);
  models.dispose();
  assert.equal(grid.children.length, 0);
});

test('the cedar keeps the geometric normal on straw, paper and invalid bark projections', async t => {
  const geo = await load('tarosugi'), finish = geo.getAttribute('_finish'), order = geo.getIndex()!;
  t.after(() => geo.dispose());
  // The projection mask must stay flat for a whole triangle. Check the
  // compressed export too, since one mesh carries all three materials.
  const surfaces = new Set<string>();
  for (let i = 0; i < order.count; i += 3) {
    const a = order.getX(i), bark = finish.getY(a) >= .75;
    surfaces.add(bark ? 'bark' : finish.getZ(a) > 0 ? 'paper' : 'straw');
    assert.equal(finish.getY(order.getX(i + 1)) >= .75, bark);
    assert.equal(finish.getY(order.getX(i + 2)) >= .75, bark);
  }
  assert.deepEqual(surfaces, new Set(['bark', 'paper', 'straw']));
  const material = sannaiWood(bakedEnamel({ value: 0 }), 'tarosugi');
  const texture = new THREE.Texture();
  material.map = material.normalMap = texture;
  t.after(() => { texture.dispose(); material.dispose(); });
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  // Sampling needs derivatives before the branch. Multiplying a bad
  // tangent by a zero mask still sends NaNs into the HDR bloom pyramid.
  const code = shader.fragmentShader;
  assert.ok(code.includes('woodMask = step(.75, vFinish.y)'));
  const sample = code.indexOf('texture2D(normalMap,');
  const guard = code.indexOf('if (woodMask > .5)');
  assert.ok(sample >= 0 && guard > sample);
  const wood = code.slice(guard, code.indexOf('}', guard));
  assert.ok(wood.includes('tbn * grainNormal'));
  assert.match(wood, /if \(lengthSq > [^&]+&& lengthSq < [^)]+\)\s*normal = relief/);
});

test('the carved cedar, straw, streamers, torii and hall clear the narrowest part of Route 120', async t => {
  const models = new Wayside(layout, 'nikko', { value: 0 }, load);
  const b = new CityMeshBuilder(a.x, a.z), group = new THREE.Group();
  t.after(() => { group.children.forEach(m => (m as THREE.InstancedMesh).dispose()); models.dispose(); });
  assert.equal(models.chunk(b), undefined);
  await models.ready;
  const chunk = models.chunk(b)!;
  taroSugi(b, course, cedar);
  chunk.finish(group, Math.floor(cedar.p / layout.chunkLength), layout.chunkLength);
  const vertex = new THREE.Vector3(), matrix = new THREE.Matrix4();
  for (const name of ['tarosugi', 'jinjaodo', 'ishimon']) {
    const mesh = group.getObjectByName('Wayside / ' + name) as THREE.InstancedMesh;
    assert.equal(mesh.count, 1);
    assert.ok(mesh.geometry.index && mesh.geometry.index.count < 54000);
    mesh.getMatrixAt(0, matrix);
    const pos = mesh.geometry.getAttribute('position');
    let min = Infinity, max = -Infinity;
    for (let i = 0; i < pos.count; ++i) {
      vertex.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      assert.ok(roadPlantingClear(course, a.x + vertex.x, a.z + vertex.z, 1.7), name);
      min = Math.min(min, vertex.y - a.y);
      max = Math.max(max, vertex.y - a.y);
    }
    if (name === 'tarosugi') assert.ok(min < .1 && max > 7);
    else if (name === 'ishimon') assert.ok(min < .1 && max > 3.6);
    else assert.ok(Math.abs(min - 1.026) < .01 && max > 3.9);
  }
  const parts = b.finish();
  assert.ok(parts.has('sign'), 'the plaque and the cedar nameboard are still printed');
  parts.forEach(g => g.dispose());
});

for (const detailed of [true, false]) {
  test(`the ${detailed ? 'carved' : 'fallback'} torii supports its lintel and seven steps meet the hall landing`, async t => {
    const warn = t.mock.method(console, 'warn', () => {});
    const models = new Wayside(layout, 'nikko', { value: 0 }, async name => {
      if (!detailed && name === 'ishimon') throw Error('offline');
      return load(name);
    });
    const b = new CityMeshBuilder(a.x, a.z), group = new THREE.Group();
    await models.ready;
    const chunk = models.chunk(b)!;
    taroSugi(b, course, cedar);
    chunk.finish(group, Math.floor(cedar.p / layout.chunkLength), layout.chunkLength);
    const parts = b.finish(), landing = new THREE.Mesh(parts.get('granite')!, new THREE.MeshBasicMaterial());
    t.after(() => {
      group.children.forEach(m => (m as THREE.InstancedMesh).dispose());
      landing.material.dispose();
      parts.forEach(g => g.dispose());
      models.dispose();
    });
    const gate = group.getObjectByName('Wayside / ishimon') as THREE.InstancedMesh | undefined;
    assert.equal(gate?.count ?? 0, detailed ? 1 : 0);
    assert.equal(warn.mock.callCount(), detailed ? 0 : 1);
    assert.ok(group.getObjectByName('Wayside / jinjaodo'));
    const stone = gate ?? landing, yaw = a.heading - Math.PI / 2;
    const up = THREE.Object3D.DEFAULT_UP, down = up.clone().negate();
    const at = (x: number, y: number, z: number) =>
      new THREE.Vector3(5.1 + x, a.y + y, a.width + 2.49 + z).applyAxisAngle(up, yaw);

    // Look through each bearing from the road. The old capitals ended
    // about 5 cm below the curved lintel, even with solid-looking bounds.
    const inward = new THREE.Vector3(0, 0, 1).applyAxisAngle(up, yaw);
    for (const pillar of [-1.26, 1.26]) for (const dx of [-.13, 0, .13]) {
      for (let mm = 3235; mm <= 3390; mm += 5) {
        const y = mm / 1000;
        const ray = new THREE.Raycaster(at(pillar + dx, y, -.5), inward, 0, 1);
        assert.ok(ray.intersectObject(stone).length, 'open joint at ' + [pillar + dx, y]);
      }
    }
    for (const x of [-.7, 0, .7]) {
      let floor = .04;
      for (let i = 0; i < 7; i++) for (const run of [.04, .16, .267]) {
        const z = .59 + i * .32 + run;
        const ray = new THREE.Raycaster(at(x, floor + 2, z), down, 0, 2.02);
        const hit = ray.intersectObject(stone)[0];
        assert.ok(hit && hit.distance >= 1.84, 'gap or obstruction at ' + [x, z]);
        floor = hit.point.y - a.y;
        const expected = i === 6 ? 1.027 : .116 + i * .152;
        assert.ok(Math.abs(floor - expected) < .004, 'tread ' + (i + 1));
        if (gate) assert.equal(ray.intersectObject(landing).length, 0, 'duplicate procedural steps');
      }
      // The platform remains in the procedural granite batch in both modes.
      const end = new THREE.Raycaster(at(x, 2, 2.792), down);
      const hit = end.intersectObject(landing)[0];
      assert.ok(hit && Math.abs(hit.point.y - a.y - 1.027) < .001);
      // The middle of each carved tread is worn down by about 3 mm.
      assert.ok(Math.abs(hit.point.y - a.y - floor) < .004, 'uneven landing at ' + x);
      if (gate) assert.equal(end.intersectObject(gate).length, 0, 'tread overlaps the landing');
    }
  });
}

test('cedar litter follows the stone mound and the windblown fern tips clear the road, footpath and coping', async t => {
  const models = new Wayside(layout, 'nikko', { value: 0 }, load);
  await models.ready;
  t.after(() => models.dispose());
  const p = new THREE.Vector3(), frame = new THREE.Matrix4();
  for (const river of [false, true]) {
    const origin = river ? poseAt(course, NIKKO_BASHI) : a;
    const b = new CityMeshBuilder(origin.x, origin.z), group = new THREE.Group();
    const chunk = models.chunk(b)!;
    if (river) daiya(b, layout);
    else taroSugi(b, course, cedar);
    chunk.finish(group, Math.floor((river ? NIKKO_BASHI : cedar.p) / layout.chunkLength), layout.chunkLength);
    t.after(() => {
      group.children.forEach(m => (m as THREE.InstancedMesh).dispose());
      b.finish().forEach(g => g.dispose());
    });
    const bed = group.getObjectByName('Wayside / root-bed') as THREE.InstancedMesh | undefined;
    assert.equal(bed?.count ?? 0, river ? 0 : 1);
    if (bed) {
      const v = bed.geometry.getAttribute('position');
      assert.ok(bed.geometry.index!.count / 3 < 7500);
      bed.getMatrixAt(0, frame);
      for (let i = 0; i < v.count; ++i) {
        p.fromBufferAttribute(v, i);
        const r = Math.hypot(p.x / 2.93, p.z / 2.54);
        assert.ok(r < .95 && Math.abs(p.y - (.37 - .24 * r)) < .06);
        p.applyMatrix4(frame);
        assert.ok(roadPlantingClear(course, origin.x + p.x, origin.z + p.z, 1.7));
      }
    }
    const f = group.getObjectByName('Wayside / shida') as THREE.InstancedMesh;
    assert.equal(f.count, river ? 28 : 11);
    assert.ok(f.material instanceof Shida && f.customDepthMaterial === f.material.depth);
    const vertices = f.geometry.getAttribute('position'), uv = f.geometry.getAttribute('_surface');
    assert.ok(f.geometry.index!.count / 3 <= 3000);
    assert.equal(vertices.count, uv.count);
    assert.ok(uv.array.every(Number.isFinite));
    const local = new THREE.Vector3();
    for (let i = 0; i < f.count; ++i) {
      f.getMatrixAt(i, frame);
      // Test the transformed mesh, including the overhang of the outer
      // fronds and a further 6 cm for their movement in the wind.
      for (let j = 0; j < vertices.count; ++j) {
        p.fromBufferAttribute(vertices, j).applyMatrix4(frame);
        assert.ok(roadPlantingClear(course, origin.x + p.x, origin.z + p.z, 1.76));
        if (!river) continue;
        local.copy(p).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -origin.heading);
        const lip = daiyaBanks(local.x).south - local.z;
        assert.ok(lip > (local.x < 50 ? 3.55 : 2.5) + .06, 'clearance at ' + [local.x, lip]);
      }
    }
  }
});

test('streaming the river meshes preserves the location of every foam streak on both reaches', async t => {
  const models = new Wayside(layout, 'nikko', { value: 0 }, load);
  await models.ready;
  t.after(() => models.dispose());
  for (const p of [1760, 2040]) {
    const base = new CityMeshBuilder(a.x, a.z), b = new CityMeshBuilder(a.x, a.z);
    const group = new THREE.Group(), chunk = models.chunk(b)!;
    // Compare the foam batches alone. The fallback bridge would append
    // its metal fittings to the same stream as the river highlights.
    base.sacredBridge = () => {};
    for (const builder of [base, b]) {
      if (p === 1760) daiya(builder, layout);
      else upperDaiya(builder, layout, p, p + 10);
    }
    chunk.finish(group, Math.floor(p / layout.chunkLength), layout.chunkLength);
    const bed = group.getObjectByName('Wayside / daiya-bed') as THREE.InstancedMesh;
    const crag = group.getObjectByName('Wayside / daiya') as THREE.InstancedMesh;
    assert.ok(bed.count > 100 && crag.count > 10);
    assert.equal(bed.material, crag.material);
    assert.ok(bed.geometry.index!.count < 600 && crag.geometry.index!.count < 1800);
    const old = base.finish(), current = b.finish();
    for (const stream of ['water', 'metal'] as const) {
      assert.deepEqual(current.get(stream)!.attributes.position.array, old.get(stream)!.attributes.position.array);
    }
    group.children.forEach(m => (m as THREE.InstancedMesh).dispose());
    for (const parts of [old, current]) parts.forEach(g => g.dispose());
  }
});

test('missing cedar geometry leaves the full procedural trunk and rope beside the detailed hall', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const models = new Wayside(layout, 'nikko', { value: 0 }, async name => {
    if (name === 'tarosugi') throw Error('offline');
    return load(name);
  });
  t.after(() => models.dispose());
  await models.ready;
  const b = new CityMeshBuilder(a.x, a.z);
  models.chunk(b);
  assert.equal(warn.mock.callCount(), 1);
  assert.equal(b.cedarBaseModel, undefined);
  assert.ok(b.hallModel);
  taroSugi(b, course, cedar);
  assert.ok(b.triangles > 500);
  b.finish().forEach(g => g.dispose());
});

test('a missing Shinkyō mesh keeps every procedural bridge batch alongside the detailed river', async t => {
  const warn = t.mock.method(console, 'warn', () => {});
  const models = new Wayside(layout, 'nikko', { value: 0 }, async name => {
    if (name === 'shinkyo') throw Error('offline');
    return load(name);
  });
  t.after(() => models.dispose());
  await models.ready;
  const fallback = new CityMeshBuilder(0, 0), expected = new CityMeshBuilder(0, 0);
  models.chunk(fallback);
  assert.equal(warn.mock.callCount(), 1);
  assert.equal(fallback.sacredBridge, undefined);
  assert.ok(fallback.daiyaBoulder);
  shinkyoBridge(fallback);
  shinkyoBridge(expected);
  const parts = fallback.finish(), old = expected.finish();
  t.after(() => { for (const meshes of [parts, old]) meshes.forEach(g => g.dispose()); });
  assert.ok(parts.has('floodlit'));
  assert.deepEqual([...parts.keys()], [...old.keys()]);
  for (const [name, mesh] of old) {
    assert.deepEqual(parts.get(name)!.attributes.position.array, mesh.attributes.position.array);
  }
});

test('Shinkyō spans the original landings and keeps its six-metre path on the Shōwa arc', async t => {
  const models = new Wayside(layout, 'nikko', { value: 0 }, load);
  await models.ready;
  const origin = poseAt(course, NIKKO_BASHI);
  const b = new CityMeshBuilder(origin.x, origin.z), group = new THREE.Group();
  const chunk = models.chunk(b)!;
  daiya(b, layout);
  chunk.finish(group, Math.floor(NIKKO_BASHI / layout.chunkLength), layout.chunkLength);
  const span = group.getObjectByName('Wayside / shinkyo') as THREE.InstancedMesh;
  t.after(() => {
    group.children.forEach(m => (m as THREE.InstancedMesh).dispose());
    b.finish().forEach(g => g.dispose());
    models.dispose();
  });
  assert.equal(span.count, 1);
  assert.ok(span.geometry.index!.count <= 54000 * 3);
  const frame = new THREE.Matrix4();
  span.getMatrixAt(0, frame);
  for (const z of [-14, 14]) {
    const expected = new THREE.Vector3(0, 0, z).applyAxisAngle(new THREE.Vector3(0, 1, 0), SACRED.turn)
      .add(new THREE.Vector3(SACRED.x, origin.y + .18, SACRED.z))
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), origin.heading);
    assert.ok(expected.distanceTo(new THREE.Vector3(0, 0, z).applyMatrix4(frame)) < .001);
  }
  const mesh = new THREE.Mesh(span.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  t.after(() => mesh.material.dispose());
  const elevation = (z: number) => Math.sqrt(58.782 ** 2 - z ** 2) - Math.sqrt(58.782 ** 2 - 14 ** 2);
  const pos = mesh.geometry.getAttribute('position'), tips = new Set<string>();
  const finish = mesh.geometry.getAttribute('_finish');
  const boardEnds = new Set<number>();
  for (let i = 0; i < pos.count; ++i) {
    const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i);
    assert.ok(Math.abs(x) <= 3.701 && Math.abs(z) <= 14.001);
    // The scan covers fourteen courses in four metres. Check that the
    // exported finish mask selects just the transverse boards and that
    // every joint lines up with a seam in the scan.
    if (Math.abs(finish.getY(i) - .59) < .005 && finish.getX(i) < .1) {
      const station = Math.round(z * 3.5);
      boardEnds.add(station);
      assert.ok(Math.abs(z - station / 3.5) < .001);
      assert.ok(Math.abs(y - elevation(z) + .0755) < .077);
    }
    // Each tiny crown ends in a 2 mm diameter cap. Group each cap's
    // twenty corners by rail side and station, independent of compression.
    if (y - elevation(z) > 1.9) {
      assert.ok(finish.getX(i) > .58 && finish.getZ(i) > .1, 'oxidised metal on the finial');
      tips.add(Math.sign(x) + '/' + Math.round(z * 10));
    }
    if (Math.abs(x) < 2.999) assert.ok(y < elevation(z) + .002);
  }
  assert.equal(tips.size, 10);
  assert.equal(boardEnds.size, 99);
  const down = new THREE.Vector3(0, -1, 0);
  for (const x of [-3, 0, 3]) for (let z = -13.99; z <= 14; z += .47) {
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 4, z), down).intersectObject(mesh)[0];
    assert.ok(hit && Math.abs(hit.point.y - elevation(z)) < .002, 'gap or obstruction at ' + [x, z]);
  }
  const beams = (y: number, z: number) => new THREE.Raycaster(new THREE.Vector3(-5, y, z),
    new THREE.Vector3(1, 0, 0)).intersectObject(mesh).filter(h => h.face!.normal.x < -.9);
  assert.equal(beams(.52, .71).length, 3);
  for (const z of [-8.1, 8.1]) assert.equal(beams(-3.12, z).length, 2);
  for (let z = -7; z <= 7; z++) assert.equal(beams(-3.12, z).length, 0);
});
