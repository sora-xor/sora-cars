import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as THREE from 'three';
import { casterKind } from '../src/game/three/real/light-casters';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { CityBlock } from '../src/game/three/period-city/city-block';
import { FrontageCards, FrontageInstances } from '../src/game/three/period-city/frontage-mesh';
import { ShopChunk } from '../src/game/three/period-city/mise';
import { FLORA_KIND } from '../src/game/three/period-city/flora';
import { Komichi } from '../src/game/three/period-city/komichi';
import { waysideVisibility } from '../src/game/three/period-city/wayside-visibility';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { JoineryLibrary } from '../src/game/three/period-city/joinery-batch';
import { fitJoineryLight, joineryFinish } from '../src/game/three/period-city/joinery-light';
import { focalPixels, prepareStreetDetail, prepareStreetInstances, simplifierReady,
  streetLevel, streetTriangles, useStreetInstances } from '../src/game/three/period-city/street-detail';

async function fitting() {
  await simplifierReady;
  const data = await readFile(new URL('../public/assets/models/ajiro/marumado.glb', import.meta.url));
  const shape = await decodeModel(new Uint8Array(data).buffer);
  fitJoineryLight(shape, 'marumado');
  return shape;
}
const renderer = (height = 810) => ({ getRenderTarget: () => ({ height, width: height }) }) as THREE.WebGLRenderer;
const camera = () => new THREE.PerspectiveCamera(55, 1, .1, 500);
const scene = new THREE.Scene(), group = new THREE.Group();

test('empty shop and sign draws exit before shader setup while retaining the next camera’s complete bounds', t => {
  const shape = new THREE.BoxGeometry(), paint = new THREE.MeshStandardMaterial();
  const mesh = new FrontageInstances(shape, paint, 1), cards = new FrontageCards(new THREE.PlaneGeometry(), paint);
  t.after(() => { mesh.dispose(); shape.dispose(); cards.geometry.dispose(); paint.dispose(); });
  const cam = camera(), view = new THREE.Frustum().setFromProjectionMatrix(cam.projectionMatrix);
  mesh.position.z = cards.position.z = -12;
  mesh.updateMatrixWorld(true);
  cards.updateMatrixWorld(true);
  mesh.computeBoundingSphere();
  const full = mesh.boundingSphere!.clone();
  for (const close of [false, true, false, true]) {
    mesh.count = close ? 1 : 0;
    cards.geometry.setDrawRange(0, close ? 0 : cards.geometry.index!.count);
    assert.equal(mesh.intersectsFrustum(view), close);
    assert.equal(cards.intersectsFrustum(view), !close);
    assert.ok(mesh.visible && cards.visible);
    assert.ok(mesh.boundingSphere!.equals(full));
  }
  cam.rotation.y = Math.PI;
  cam.updateMatrixWorld(true);
  view.setFromProjectionMatrix(cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse));
  cards.geometry.setDrawRange(0, cards.geometry.index!.count);
  assert.equal(mesh.intersectsFrustum(view), false);
  assert.equal(cards.intersectsFrustum(view), false);
});

test('a static city block reuses its world frame until a move or a streamed attachment', () => {
  const street = new THREE.Group(), block = new CityBlock(), shop = new THREE.Object3D();
  street.position.x = 13;
  block.position.x = 17;
  shop.position.x = 5;
  street.add(block);
  block.add(shop);
  let walks = 0;
  const update = shop.updateMatrixWorld.bind(shop);
  shop.updateMatrixWorld = force => { ++walks; update(force); };
  block.holdPlacements();
  for (let i = 0; i < 12; i++) street.updateMatrixWorld(true);
  assert.equal(walks, 1);
  assert.equal(shop.matrixWorld.elements[12], 35);
  street.position.x = -5;
  street.updateMatrixWorld(true);
  assert.equal(shop.matrixWorld.elements[12], 17);
  const late = new THREE.Object3D();
  block.add(late);
  street.updateMatrixWorld(true);
  assert.equal(late.matrixWorld.elements[12], 12);
  const other = new THREE.Group();
  other.add(block);
  other.updateMatrixWorld(true);
  assert.equal(late.matrixWorld.elements[12], 17);
  const station = new CityBlock(), train = new THREE.Object3D();
  station.add(train);
  station.updateMatrixWorld(true);
  train.position.z = 42;
  station.updateMatrixWorld(true);
  assert.equal(train.matrixWorld.elements[14], 42);
});

test('screen-space ranges retain the source indices and cannot exceed half a target pixel', async t => {
  const g = await fitting(), source = g.index!;
  t.after(() => g.dispose());
  const detail = prepareStreetDetail(g)!;
  assert.ok(detail.levels.length > 2);
  assert.equal(g.index, source);
  assert.deepEqual(detail.packed.array.slice(0, source.count), source.array);
  assert.ok(detail.packed.array.every(i => i < g.attributes.position!.count));
  const cam = camera();
  for (const height of [128, 224, 810, 2160]) {
    const focal = focalPixels(renderer(height), cam);
    for (const depth of [4, 20, 54, 125, 330]) {
      const level = streetLevel(detail.levels, depth, focal);
      assert.ok(level.error * focal <= depth * .5);
      assert.ok(level.start + level.count <= detail.packed.count && level.count % 3 === 0);
    }
  }
  assert.equal(streetLevel(detail.levels, 4, focalPixels(renderer(), cam)).count, source.count);
  assert.ok(streetLevel(detail.levels, 150, focalPixels(renderer(), cam)).count < source.count / 3);
});

test('directional joinery ranges only remove backfaces, including reflected placements and shadow side reversal', t => {
  const shape = new THREE.BoxGeometry(1,1,1,4,4,4);
  shape.clearGroups();
  shape.setAttribute('joineryLight',new THREE.Float32BufferAttribute(shape.attributes.position!.count*4,4));
  const mat = new THREE.MeshStandardMaterial(), shadow = new THREE.MeshDepthMaterial({side: THREE.BackSide});
  const library = new JoineryLibrary(new Map([['marumado',shape]]),mat);
  const cam = camera(), sun = new THREE.OrthographicCamera(-4,4,4,-4,.1,100);
  const r = renderer(), original = shape.index!.array, position = shape.attributes.position!;
  t.after(()=>{library.dispose();shape.dispose();mat.dispose();shadow.dispose();});
  for (const sign of [-1,1]) {
    const matrix = new THREE.Matrix4().makeScale(1.4*sign,.8,1);
    const batch = library.build([{name:'marumado',placements:[{matrix}]}]);
    t.after(()=>batch.dispose());
    const f = batch as unknown as {_multiDrawStarts:Int32Array;_multiDrawCounts:Int32Array};
    const indices = batch.geometry.index!.array;
    const point = (i:number)=>new THREE.Vector3().fromBufferAttribute(position,original[i]!).applyMatrix4(matrix);
    for (const eye of [new THREE.Vector3(0,0,40),new THREE.Vector3(0,0,-40),new THREE.Vector3(40,40,40)]) {
      for (const lens of [cam,sun]) {
        lens.position.copy(eye);
        lens.lookAt(0,0,0);
        lens.updateMatrixWorld();
        if (lens===sun) batch.onBeforeShadow(r,scene,cam,sun,batch.geometry,shadow,group);
        else batch.onBeforeRender(r,scene,cam,batch.geometry,mat,group);
        const offset = f._multiDrawStarts[0]!/indices.BYTES_PER_ELEMENT, count=f._multiDrawCounts[0]!;
        assert.ok(count < original.length);
        const drawn = new Set<string>();
        for(let i=offset;i<offset+count;i+=3) drawn.add(indices.slice(i,i+3).join());
        for(let i=0;i<original.length;i+=3) {
          if (drawn.has(original.slice(i,i+3).join())) continue;
          const a=point(i), normal=point(i+1).sub(a).cross(point(i+2).sub(a));
          const direction = lens===sun ? eye : eye.clone().sub(a);
          assert.ok(normal.dot(direction)*(lens===sun?-1:1)<0);
        }
      }
    }
    mat.side=THREE.DoubleSide;
    batch.onBeforeRender(r,scene,cam,batch.geometry,mat,group);
    assert.equal(f._multiDrawCounts[0],original.length);
    mat.side=THREE.FrontSide;
  }
});

test('the two street chunks share model buffers, with independent rear, forward and shadow draw lists', async t => {
  const g = await fitting(), mat = joineryFinish({ value: .8 });
  const library = new JoineryLibrary(new Map([['marumado', g]]), mat);
  const model = (z: number) => ({ matrix: new THREE.Matrix4().makeTranslation(0, 0, z), paint: '#552316' });
  const a = library.build([{ name: 'marumado', placements: [model(-5), model(112)] }]);
  const b = library.build([{ name: 'marumado', placements: [model(-130)] }]);
  t.after(() => { b.dispose(); library.dispose(); mat.dispose(); g.dispose(); });
  const cam = camera(), r = renderer();
  assert.equal(a.geometry, b.geometry);
  let disposed = false;
  b.geometry.addEventListener('dispose', () => { disposed = true; });
  const draw = (m: typeof a) => {
    cam.updateMatrixWorld();
    m.onBeforeRender(r, scene, cam, m.geometry, mat, group);
    const f = m as unknown as { _multiDrawCount: number; _multiDrawCounts: Int32Array; _multiDrawStarts: Int32Array;
      _indirectTexture: THREE.DataTexture };
    return { count: f._multiDrawCount, first: f._indirectTexture.image.data![0], indices: f._multiDrawCounts[0] };
  };
  assert.deepEqual(draw(a), { count: 1, first: 0, indices: g.index!.count });
  assert.ok(draw(b).indices < g.index!.count / 3);
  cam.rotation.y = Math.PI;
  const rear = draw(a);
  assert.equal(rear.count, 1);
  assert.equal(rear.first, 1);
  assert.ok(rear.indices < g.index!.count / 3);
  assert.equal(draw(b).count, 0);
  const sun = new THREE.OrthographicCamera(-48, 48, 48, -48, 1, 190);
  // A rear view must not remove the street-facing casters from the sun.
  a.onBeforeShadow(r, scene, cam, sun, a.geometry, mat, group);
  const shadow = a as unknown as { _multiDrawCount: number; _indirectTexture: THREE.DataTexture };
  assert.equal(shadow._multiDrawCount, 1);
  assert.equal(shadow._indirectTexture.image.data![0], 0);
  cam.rotation.y = 0;
  assert.equal(draw(a).indices, g.index!.count);
  a.dispose();
  assert.equal(disposed, false, 'eviction must leave the shared model resident');
  assert.equal(draw(b).count, 1);
});

test('an ordinary instanced fitting chooses the closest copy and resets after every shadow and camera draw', async t => {
  const g = await fitting(), mat = new THREE.MeshStandardMaterial();
  const mesh = new THREE.InstancedMesh(g, mat, 2), count = g.index!.count;
  t.after(() => { mesh.dispose(); g.dispose(); mat.dispose(); });
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, -135));
  mesh.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0, 0, -4));
  const cam = camera(), r = renderer();
  prepareStreetInstances(g);
  useStreetInstances(mesh);
  mesh.onBeforeRender(r, scene, cam, g, mat, group);
  assert.equal(g.drawRange.count, count);
  mesh.onAfterRender(r, scene, cam, g, mat, group);
  mesh.count = 1;
  mesh.onBeforeRender(r, scene, cam, g, mat, group);
  assert.ok(g.drawRange.count < count / 2);
  mesh.onAfterRender(r, scene, cam, g, mat, group);
  assert.equal(g.drawRange.count, count);
  assert.equal(streetTriangles(g), count / 3);
  const shadow = new THREE.OrthographicCamera(-48, 48, 48, -48, 1, 190);
  mesh.onBeforeShadow(r, scene, cam, shadow, g, mat, group);
  assert.ok(g.drawRange.count < count);
  mesh.onAfterShadow(r, scene, cam, shadow, g, mat, group);
  assert.equal(g.drawRange.count, count);
});

test('the actual six reflection faces project positive pixel distances and choose their own visible copies', async t => {
  const g = await fitting(), mat = new THREE.MeshStandardMaterial();
  const cube = new THREE.WebGLCubeRenderTarget(128), rig = new THREE.CubeCamera(.15, 160, cube);
  const mesh = new THREE.InstancedMesh(g, mat, 2), count = g.index!.count;
  t.after(() => { mesh.dispose(); g.dispose(); mat.dispose(); cube.dispose(); });
  rig.coordinateSystem = THREE.WebGLCoordinateSystem;
  rig.updateCoordinateSystem();
  rig.updateMatrixWorld(true);
  const r = renderer(128);
  prepareStreetInstances(g);
  useStreetInstances(mesh);
  for (const face of rig.children as THREE.PerspectiveCamera[]) {
    assert.ok(Math.abs(focalPixels(r, face) - 64) < 1e-4);
    const direction = face.getWorldDirection(new THREE.Vector3());
    mesh.setMatrixAt(0, new THREE.Matrix4().setPosition(direction.clone().multiplyScalar(30)));
    mesh.setMatrixAt(1, new THREE.Matrix4().setPosition(direction.clone().multiplyScalar(-4)));
    mesh.onBeforeRender(r, scene, face, g, mat, group);
    assert.equal(mesh.count, 1, 'the closer item is on the opposite cube face');
    assert.ok(g.drawRange.count < count / 4);
    mesh.onAfterRender(r, scene, face, g, mat, group);
    assert.equal(mesh.count, 2);
    assert.equal(g.drawRange.count, count);
  }
});

test('a crowded azalea bed can draw its forward plants alone without losing rear tints or casters', async t => {
  const green = new Komichi(async name => {
    const bytes = await readFile(new URL('../public/assets/models/komichi/' + name + '.glb', import.meta.url));
    return decodeModel(new Uint8Array(bytes).buffer);
  });
  await green.ready;
  const cam = camera(), r = renderer(), chunk = new THREE.Group();
  const shrub = green.group.getObjectByName('Komichi / tsutsuji') as THREE.InstancedMesh;
  const g = shrub.geometry, mat = shrub.material as THREE.Material;
  const paint = new THREE.MeshBasicMaterial(), plane = new THREE.PlaneGeometry();
  const old = new THREE.BatchedMesh(32, 4, 6, paint), id = old.addGeometry(plane);
  t.after(() => { green.dispose(); old.dispose(); paint.dispose(); plane.dispose(); });
  for (let i = 0; i < 32; ++i) {
    const point = new THREE.Vector3(i % 4, 0, i % 2 ? 4 + i / 8 : -17 - i / 8);
    const slot = old.addInstance(id);
    old.setMatrixAt(slot, new THREE.Matrix4().setPosition(point));
    old.setColorAt(slot, new THREE.Color(i % 2 ? .4 : .7, .1, .1));
    green.plant(chunk, old, slot, FLORA_KIND.bush, point);
  }
  const view = new THREE.Frustum().setFromProjectionMatrix(cam.projectionMatrix);
  green.begin(view); green.visit(chunk, cam.position); green.place(cam.position);
  const matrix = new THREE.Matrix4(), tint = new THREE.Color();
  const count = g.index!.count;
  const slots = shrub.instanceMatrix.array.slice();
  assert.equal(shrub.count, 32);
  shrub.onBeforeRender(r, scene, cam, g, mat, group);
  assert.equal(shrub.count, 16);
  assert.ok(g.drawRange.count < count);
  for (let i = 0; i < 32; i++) {
    shrub.getMatrixAt(i, matrix); shrub.getColorAt(i, tint);
    assert.equal(matrix.elements[14] < 0, i < 16);
    assert.ok(Math.abs(tint.r - (i < 16 ? .7 : .4)) < 1e-5);
  }
  shrub.onAfterRender(r, scene, cam, g, mat, group);
  assert.equal(shrub.count, 32);
  cam.rotation.y = Math.PI;
  cam.updateMatrixWorld(true);
  shrub.onBeforeRender(r, scene, cam, g, mat, group);
  assert.equal(shrub.count, 32);
  assert.equal(g.drawRange.count, count, 'near rear plants keep their original detail');
  shrub.onAfterRender(r, scene, cam, g, mat, group);
  const sun = new THREE.OrthographicCamera(-48, 48, 48, -48, 1, 190);
  sun.position.z = 45;
  sun.updateMatrixWorld(true);
  shrub.onBeforeShadow(r, scene, cam, sun, g, mat, group);
  assert.equal(shrub.count, 32);
  shrub.onAfterShadow(r, scene, cam, sun, g, mat, group);
  assert.deepEqual(shrub.instanceMatrix.array, slots);
});

test('only the shop batches swapping near fittings inside the light box require live shadows', t => {
  const block = new THREE.Group(), builder = new CityMeshBuilder(0, 0);
  const paint = new THREE.MeshStandardMaterial(), shape = new THREE.BoxGeometry();
  const shop = new ShopChunk(builder, new Map([['denwa',shape],['chochin',shape],['satsuki',shape]]),
    paint, paint, undefined, paint, shape);
  const frame = new THREE.InstancedMesh(shape, paint, 1);
  t.after(() => {
    for (const child of block.children) if (child instanceof THREE.InstancedMesh) child.dispose();
    frame.dispose(); shape.dispose(); paint.dispose();
  });
  assert.equal(waysideVisibility('chochin', frame, block.position), undefined);
  shop.lantern(2, 1, 0, 3, 1);
  shop.garden(3, 0, 0, true, 5);
  shop.phone(-4, 0);
  const draw = shop.finish(block, paint)!;
  draw(new THREE.Vector3());
  const item = (name: string) => block.getObjectByName('Shōtengai / ' + name) as THREE.InstancedMesh;
  for (const key of ['chochin','satsuki']) {
    assert.equal(casterKind(item(key), new Set()), 'moving');
    assert.ok(item(key) instanceof FrontageInstances);
    assert.equal(item(key).count, 1);
  }
  assert.equal(casterKind(item('denwa'), new Set()), 'static');
  draw(new THREE.Vector3(0, 1, 95));
  assert.equal(item('chochin').count, 0);
  assert.equal(item('satsuki').count, 0);
  assert.equal(item('denwa').count, 1);
});

test('joinery draws adjacent copies together, preserving holes, per-instance paint, shadow views and GL fallback', async t => {
  const g = await fitting(), mat = joineryFinish({ value: .7 });
  const library = new JoineryLibrary(new Map([['marumado', g]]), mat);
  const placements = [-4,-4,6,-5,-5,-5,-130].map((z,i) => ({
    matrix: new THREE.Matrix4().makeTranslation(0,0,z), paint: i%2 ? '#468088' : '#552316',
  }));
  const mesh = library.build([{name:'marumado', placements}]);
  t.after(() => { mesh.dispose(); library.dispose(); mat.dispose(); g.dispose(); });
  const f = mesh as unknown as { _multiDrawCount: number; _multiDrawCounts: Int32Array; _multiDrawStarts: Int32Array;
    _indirectTexture: THREE.DataTexture };
  let plain = 0;
  const calls: number[][] = [];
  const api: WEBGL_multi_draw = {
    multiDrawArraysWEBGL() {}, multiDrawArraysInstancedWEBGL() {},
    multiDrawElementsWEBGL() { plain++; },
    multiDrawElementsInstancedWEBGL(_mode, counts, _from, _type, starts, _offset, copies, _first, draws) {
      const ids = f._indirectTexture.image.data as unknown as Uint32Array;
      assert.ok(copies instanceof Int32Array && starts instanceof Int32Array && counts instanceof Int32Array);
      const expanded: number[] = [];
      for (let i=0; i<draws; ++i) {
        for (let j=0; j<copies[i]!; ++j) {
          assert.equal(starts[i], f._multiDrawStarts[expanded.length]);
          assert.equal(counts[i], f._multiDrawCounts[expanded.length]);
          expanded.push(ids[i]! + j);
        }
      }
      assert.equal(expanded.length, f._multiDrawCount);
      calls.push(expanded, Array.from(copies).slice(0,draws));
    },
  };
  const r = Object.assign(renderer(), {extensions: {get: (name:string) => name === 'WEBGL_multi_draw' ? api : undefined}});
  const cam = camera();
  mesh.onBeforeRender(r, scene, cam, mesh.geometry, mat, group);
  const ext = r.extensions.get('WEBGL_multi_draw') as WEBGL_multi_draw;
  const submit = () => ext.multiDrawElementsWEBGL(4,f._multiDrawCounts,0,5125,f._multiDrawStarts,0,f._multiDrawCount);
  submit();
  assert.deepEqual(calls, [[0,1,3,4,5,6], [2,3,1]]);
  const sun = new THREE.OrthographicCamera(-48,48,48,-48,.1,90);
  mesh.onBeforeShadow(r,scene,cam,sun,mesh.geometry,mesh.customDepthMaterial!,group);
  submit();
  assert.deepEqual(calls.slice(-2), [[0,1,3,4,5], [2,3]]);
  ext.multiDrawElementsWEBGL(4,f._multiDrawCounts,0,5125,f._multiDrawStarts.slice(),0,1);
  mesh.onBeforeRender(renderer(),scene,cam,mesh.geometry,mat,group);
  assert.deepEqual(Array.from(f._indirectTexture.image.data!).slice(0,6), [0,1,3,4,5,6]);
  submit();
  assert.equal(plain,2);
  for (const material of [mesh.customDepthMaterial!,mat]) {
    const source = material === mat ? THREE.ShaderLib.standard : THREE.ShaderLib.depth;
    const shader = { vertexShader: source.vertexShader, fragmentShader: source.fragmentShader, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, r);
    assert.match(shader.vertexShader, /uint\(gl_InstanceID\)/);
  }
});
