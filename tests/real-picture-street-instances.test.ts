import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { TreeLens } from '../src/game/three/period-city/tree-prefix';
import { StreetInstances, streetInstanceSources } from '../src/game/three/period-city/street-instances';
import { natureUniforms, realFloraTrees, placeFloraTrees, type RealFloraTree } from '../src/game/three/real/nature-trees';
import { createBoxedSignature, markStaticCaster } from '../src/game/three/real/shadows';

const scene = new THREE.Scene(), group = new THREE.Group(), renderer = {} as THREE.WebGLRenderer;
const cam = () => new THREE.PerspectiveCamera(56,16/9,.15,1000);
const frustum = (camera: THREE.Camera) => {
  camera.updateMatrixWorld(true);
  return new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse));
};
const tint = new THREE.Color(), placement = new THREE.Matrix4();

test('bark bounds keep a windblown, widened twig without applying the root width to its tip', t => {
  const geometry = new THREE.BufferGeometry(), material = new THREE.MeshBasicMaterial();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0,0,0, -4,20,0, 0,20,0], 3));
  geometry.setAttribute('natureBarkRadius', new THREE.Float32BufferAttribute([.55,.9, .08,.9, .02,.9], 2));
  const mesh = new THREE.InstancedMesh(geometry, material, 16);
  const lens = new TreeLens(), camera = new THREE.OrthographicCamera(-5,5,25,-1,.1,300);
  const wind = natureUniforms.natureWind, saved = wind.value;
  t.after(() => {
    wind.value = saved;
    lens.end();
    mesh.dispose(); geometry.dispose(); material.dispose();
  });
  wind.value = 4;
  // At .3 pixels the .08 m twig can grow by .187 m along -X, plus
  // .346 m of sway. Only the closer row can reach the right edge.
  for (let i = 0; i < 16; i++)
    mesh.setMatrixAt(i, placement.makeTranslation(i % 2 ? 9.51 : 10.55, 0, -15 - 10 * i));
  mesh.computeBoundingSphere();
  const block = new THREE.Group();
  block.add(mesh);
  streetInstanceSources(block, [mesh]);
  camera.updateMatrixWorld();
  lens.select(mesh, camera);
  assert.equal(mesh.count, 8);
  for (let i = 0; i < mesh.count; i++) assert.equal(mesh.instanceMatrix.array[16*i+12], Math.fround(9.51));
  lens.end();
  assert.equal(mesh.count, 16);
  wind.value = 4.1;
  lens.select(mesh, camera);
  assert.equal(mesh.count, 16, 'out-of-envelope wind keeps the entire stand');
});

test('a large planting trims only the off-camera tail for shadows, cube faces and shared draws', t => {
  const batches = new StreetInstances(), camera = cam(), wind = natureUniforms.natureWind;
  const savedWind = wind.value;
  const build = (x: number, count: number) => {
    const block = new THREE.Group();
    block.position.set(x, 0, 0);
    const list = Array.from({ length: count }, (_, i): RealFloraTree => ({
      species: 'sugi', variant: 0, colour: new THREE.Color(.41,.67,.29),
      matrix: new THREE.Matrix4().makeRotationY(i).setPosition(0, 0, i < 5 ? -28 - 4*i : 12 + 8*i),
    }));
    const trees = realFloraTrees(list);
    block.add(...trees);
    block.updateMatrixWorld(true);
    return { block, trees, shared: streetInstanceSources(block, trees) };
  };
  const near = build(0, 1), stand = build(14, 22);
  const world = new THREE.Scene(), light = new THREE.DirectionalLight();
  world.add(stand.block, light, light.target);
  light.position.set(20, 75, 20);
  light.target.position.set(0, 0, -25);
  Object.assign(light.shadow.camera, { left: -50, right: 50, top: 60, bottom: -40, near: 1, far: 190 });
  world.updateMatrixWorld(true);
  stand.trees.forEach(markStaticCaster);
  const signature = createBoxedSignature(), original = signature(stand.trees, world, light);
  const rig = new THREE.CubeCamera(.15, 160, new THREE.WebGLCubeRenderTarget(64));
  t.after(() => {
    wind.value = savedWind;
    batches.dispose();
    rig.renderTarget.dispose();
    for (const mesh of [...near.trees, ...stand.trees]) mesh.dispose();
  });
  const sun = new THREE.OrthographicCamera(-40,40,45,-30,.1,80);
  sun.updateMatrixWorld();
  rig.coordinateSystem = THREE.WebGLCoordinateSystem;
  rig.updateCoordinateSystem();
  rig.updateMatrixWorld();
  for (const mesh of stand.trees) {
    const matrices = mesh.instanceMatrix.array.slice(), version = mesh.instanceMatrix.version;
    const mat = mesh.material as THREE.Material;
    mesh.onBeforeShadow(renderer, scene, camera, sun, mesh.geometry, mesh.customDepthMaterial!, group);
    assert.equal(mesh.count, 5);
    mesh.onAfterShadow(renderer, scene, camera, sun, mesh.geometry, mesh.customDepthMaterial!, group);
    assert.equal(mesh.count, 22);
    for (const lens of rig.children as THREE.PerspectiveCamera[]) {
      const view = frustum(lens);
      mesh.onBeforeRender(renderer, scene, lens, mesh.geometry, mat, group);
      for (let i = mesh.count; i < 22; ++i) {
        mesh.getMatrixAt(i, placement);
        const box = mesh.geometry.boundingBox!.clone().applyMatrix4(placement).translate(stand.block.position);
        assert.ok(!view.intersectsBox(box));
      }
      mesh.onAfterRender(renderer, scene, lens, mesh.geometry, mat, group);
      assert.equal(mesh.count, 22);
    }
    wind.value = 10;
    mesh.onBeforeRender(renderer, scene, camera, mesh.geometry, mat, group);
    assert.equal(mesh.count, 22);
    mesh.onAfterRender(renderer, scene, camera, mesh.geometry, mat, group);
    wind.value = savedWind;
    assert.deepEqual(mesh.instanceMatrix.array, matrices);
    assert.equal(mesh.instanceMatrix.version, version);
  }
  batches.reset();
  assert.equal(signature.settle(stand.trees, world, light), original);
  for (const row of [near, stand]) batches.add(row.shared, frustum(camera), camera.position);
  batches.finish();
  assert.equal(batches.group.children.length, 2);
  for (const mesh of batches.group.children as THREE.InstancedMesh[]) {
    const mat = mesh.material as THREE.Material;
    mesh.onBeforeRender(renderer, scene, camera, mesh.geometry, mat, group);
    assert.equal(mesh.count, 6);
    mesh.onAfterRender(renderer, scene, camera, mesh.geometry, mat, group);
    assert.equal(mesh.count, 23);
  }
  batches.reset();
  assert.equal(signature.settle(stand.trees, world, light), original);
  stand.block.position.z += 3;
  world.updateMatrixWorld(true);
  assert.notEqual(signature.settle(stand.trees, world, light), original);
  placeFloraTrees(stand.trees, stand.block.position, new THREE.Vector3(1000, 0, 0));
  for (const mesh of stand.trees) {
    const mat = mesh.material as THREE.Material;
    mesh.onBeforeRender(renderer, scene, camera, mesh.geometry, mat, group);
    assert.equal(mesh.count, 5);
    mesh.onAfterRender(renderer, scene, camera, mesh.geometry, mat, group);
    assert.equal(mesh.count, 22);
  }
});

test('eight wooded blocks share matched bark and crown draws, preserving shadows, template changes and every planting', t => {
  const batches = new StreetInstances(), camera = cam();
  const blocks = Array.from({length: 8}, (_,k) => {
    const block = new THREE.Group();
    block.position.set(.27*k, .2*k, -111.07-80*k);
    const sources: RealFloraTree[] = [];
    for (const species of ['oak','sugi','beech'] as const) {
      for (const variant of [0,1]) {
        const matrix = new THREE.Matrix4().makeRotationY(k/3 + variant).setPosition(k-3, 0, 2*variant);
        sources.push({ species, variant, matrix, colour: new THREE.Color(.63,.79,k/8) });
      }
    }
    const trees = realFloraTrees(sources);
    block.add(...trees);
    return { block, trees, shared: streetInstanceSources(block,trees) };
  });
  t.after(() => {
    batches.dispose();
    for (const block of blocks) for (const tree of block.trees) tree.dispose();
  });
  const draw = () => {
    batches.reset();
    const view = frustum(camera);
    for (const row of blocks) {
      if (!row.block.visible) continue;
      placeFloraTrees(row.trees,row.block.position,camera.position);
      batches.add(row.shared,view,camera.position);
    }
    batches.finish();
    batches.group.updateMatrixWorld(true);
    return batches.group.children.filter(m => m.visible) as THREE.InstancedMesh[];
  };
  const combined = draw();
  assert.equal(blocks.flatMap(b => b.trees).length,96);
  assert.equal(combined.length,12);
  for (const mesh of combined) {
    const source = blocks[0]!.trees.find(m => mesh.geometry === m.geometry)!;
    assert.equal(mesh.material,source.material);
    assert.equal(mesh.customDepthMaterial,source.customDepthMaterial);
    assert.equal(mesh.castShadow && mesh.receiveShadow,true);
    assert.equal(mesh.count,8);
    for (let i = 0; i < mesh.count; ++i) {
      const row = blocks[i]!;
      const original = row.trees.find(m => mesh.geometry === m.geometry)!;
      assert.equal(original.visible,false);
      mesh.getMatrixAt(i,placement);
      const expected = original.instanceMatrix.array.slice();
      for (const [j, x] of row.block.position.toArray().entries()) expected[12+j] += Math.fround(x);
      assert.deepEqual(placement.elements,Array.from(expected));
      if (original.instanceColor) {
        mesh.getColorAt(i,tint);
        assert.deepEqual(tint.toArray(),Array.from(original.instanceColor.array));
      }
    }
    const sun = new THREE.OrthographicCamera(-48,48,48,-48,1,155);
    mesh.onBeforeShadow(renderer,scene,camera,sun,mesh.geometry,source.customDepthMaterial!,group);
    assert.equal(mesh.count,1,'the short shadow volume only draws the nearest row');
    mesh.onAfterShadow(renderer,scene,camera,sun,mesh.geometry,source.customDepthMaterial!,group);
    assert.equal(mesh.count,8);
    const rear = cam();
    rear.rotation.y = Math.PI;
    rear.updateMatrixWorld(true);
    mesh.onBeforeRender(renderer,scene,rear,mesh.geometry,mesh.material as THREE.Material,group);
    assert.equal(mesh.count,0);
    mesh.onAfterRender(renderer,scene,rear,mesh.geometry,mesh.material as THREE.Material,group);
    assert.equal(mesh.count,8);
  }
  const uploads = combined.map(m => m.instanceMatrix.version);
  batches.shadowView(true);
  assert.ok(combined.every(mesh => !mesh.visible));
  assert.ok(blocks.every(b => b.trees.every(mesh => mesh.visible)));
  batches.shadowView(false);
  assert.ok(combined.every(mesh => mesh.visible));
  assert.ok(blocks.every(b => b.trees.every(mesh => !mesh.visible)));
  assert.deepEqual(combined.map(m => m.instanceMatrix.version), uploads, 'shadow view does not refill grouped buffers');
  draw();
  assert.deepEqual(combined.map(m => m.instanceMatrix.version),uploads,'unchanged matrices stay resident');
  camera.position.z = -99;
  const distant = draw();
  assert.ok(blocks[0]!.trees.every(tree => tree.visible),'near templates stand alone');
  assert.ok(distant.every(m => m.count === 7));
  camera.rotation.y = Math.PI;
  assert.equal(draw().length,0);
  assert.ok(blocks.every(b => b.trees.every(tree => tree.visible)),'a camera reversal restores offscreen sources for probes');
  camera.position.z = -810;
  const reverse = draw();
  assert.equal(reverse.length,12);
  assert.ok(reverse.every(m => m.count === 8));
  blocks[4]!.block.visible = false;
  assert.ok(draw().every(m => m.count === 7),'removed rows have no remaining instances');
});

test('compacted kerbside slots keep their own count, tint and streaming state without reallocating geometry', t => {
  const batches = new StreetInstances(), camera = cam(), geometry = new THREE.BoxGeometry(), mat = new THREE.MeshStandardMaterial();
  const sources = Array.from({length: 3}, (_, i) => {
    const block = new THREE.Group(), mesh = new THREE.InstancedMesh(geometry,mat,40);
    block.position.z = -24-i*40;
    mesh.name = 'Kasumi / distant ajisai';
    mesh.setMatrixAt(0,new THREE.Matrix4().makeTranslation(i,0,0));
    mesh.setColorAt(0,new THREE.Color(1,.54,.2));
    mesh.count = 1;
    mesh.computeBoundingSphere();
    block.add(mesh);
    return mesh;
  });
  const skipped = new THREE.InstancedMesh(geometry,mat,1);
  skipped.name = 'Wayside / pole';
  skipped.onBeforeRender = () => {};
  sources[0]!.parent!.add(skipped);
  let disposed = false;
  geometry.addEventListener('dispose', () => { disposed = true; });
  t.after(() => {
    for (const mesh of sources) mesh.dispose();
    skipped.dispose(); geometry.dispose(); mat.dispose();
  });
  const collect = () => {
    batches.reset();
    for (const mesh of sources) batches.add(streetInstanceSources(mesh.parent as THREE.Group,[]),frustum(camera),camera.position);
    batches.finish();
    return batches.group.children[0] as THREE.InstancedMesh;
  };
  sources[2]!.visible = false;
  const merged = collect();
  assert.equal(merged.count,2);
  assert.ok(skipped.visible);
  sources[1]!.setColorAt(0,new THREE.Color(.2,.13,.91));
  sources[1]!.instanceColor!.needsUpdate = true;
  sources[2]!.visible = true;
  assert.equal(collect().count,3);
  merged.getColorAt(1,tint);
  assert.ok(Math.abs(tint.b-.91) < 1e-6);
  sources[1]!.count = 0;
  assert.equal(collect().count,2);
  batches.dispose();
  assert.ok(sources.every(m => m.visible));
  assert.equal(disposed,false);
});

test('shared template batches keep live casters apart from static instances', t => {
  const batches = new StreetInstances(), camera = cam(), geometry = new THREE.BoxGeometry(), paint = new THREE.MeshBasicMaterial();
  const meshes = [true,false,true].map(moving => {
    const parent = new THREE.Group(), mesh = new THREE.InstancedMesh(geometry,paint,1);
    parent.position.z = -10;
    mesh.castShadow = true;
    if (moving) mesh.userData.realMoving = true;
    parent.add(mesh);
    return mesh;
  });
  t.after(()=>{
    batches.dispose();
    for (const mesh of meshes) mesh.dispose();
    geometry.dispose(); paint.dispose();
  });
  batches.add(meshes,frustum(camera),camera.position);
  batches.finish();
  assert.deepEqual(meshes.map(mesh=>mesh.visible),[false,true,false]);
  assert.equal(batches.group.children.length,1);
  const merged = batches.group.children[0] as THREE.InstancedMesh;
  assert.equal(merged.count,2);
  assert.ok(merged.userData.realMoving && merged.castShadow);
});

test('interleaved villa trees keep their original order and tint for each camera and restore the sun planting', t => {
  const lens = new TreeLens(), camera = cam(), rear = cam(), batches = new StreetInstances();
  rear.rotation.y = Math.PI;
  const rows = [0, 5].map(x => {
    const block = new THREE.Group();
    block.position.x = x;
    const trees = realFloraTrees(Array.from({length: 24}, (_, i) => ({
      species: 'sugi', variant: 0, colour: new THREE.Color(i / 30, .77, .24),
      matrix: new THREE.Matrix4().makeRotationY(i).setPosition(0, 0, (i % 2 ? -1 : 1) * (75 + i)),
    })));
    block.add(...trees); block.updateMatrixWorld(true);
    return {block, trees, shared:streetInstanceSources(block, trees)};
  });
  t.after(() => { batches.dispose(); for (const row of rows) for (const tree of row.trees) tree.dispose(); });
  const world = new THREE.Scene(), light = new THREE.DirectionalLight();
  world.add(rows[0]!.block,light,light.target);
  light.position.set(0, 10, 0);
  light.target.position.set(0, 10, -90);
  const sun = light.shadow.camera;
  Object.assign(sun, { left: -50, right: 50, bottom: -50, top: 50, near: 1, far: 180 });
  sun.updateProjectionMatrix();
  world.updateMatrixWorld(true);
  light.shadow.updateMatrices(light);
  const source = rows[0]!.trees;
  source.forEach(markStaticCaster);
  const signature = createBoxedSignature(), before = signature(source, world, light);
  for (const tree of source) {
    lens.select(tree, sun);
    tree.onBeforeShadow(renderer, scene, camera, sun, tree.geometry, tree.customDepthMaterial!, group);
    assert.equal(tree.count, 12);
    for (let i = 0; i < tree.count; ++i) assert.ok(tree.instanceMatrix.array[16*i+14]! < 0);
    tree.onAfterShadow(renderer, scene, camera, sun, tree.geometry, tree.customDepthMaterial!, group);
  }
  lens.end();
  assert.equal(signature.settle(source, world, light), before);
  for (const view of [camera, rear, camera]) {
    view.updateMatrixWorld();
    for (const tree of source) {
      const original = tree.instanceMatrix.array, colours = tree.instanceColor?.array;
      try {
        lens.select(tree, view);
        tree.onBeforeRender(renderer, scene, view, tree.geometry, tree.material as THREE.Material, group);
        assert.equal(tree.count, 12);
        for (let i = 0; i < tree.count; i++) {
          const slot = 2*i + (view === camera ? 1 : 0);
          assert.deepEqual(tree.instanceMatrix.array.slice(i*16,i*16+16), original.slice(slot*16,slot*16+16));
          if (colours) assert.equal(tree.instanceColor!.getX(i), colours[slot*3]);
        }
        tree.onAfterRender(renderer, scene, view, tree.geometry, tree.material as THREE.Material, group);
      } finally { lens.end(); }
      assert.equal(tree.count, 24);
      assert.equal(tree.instanceMatrix.array, original);
      assert.equal(tree.instanceColor?.array, colours);
    }
  }
  assert.equal(signature.settle(source, world, light), before);
  for (const row of rows) batches.add(row.shared, frustum(camera), camera.position);
  batches.finish();
  batches.group.updateMatrixWorld(true);
  batches.selectTrees(lens, camera);
  for (const tree of batches.group.children as THREE.InstancedMesh[]) {
    tree.onBeforeRender(renderer, scene, camera, tree.geometry, tree.material as THREE.Material, group);
    assert.equal(tree.count, 24);
    for (let i = 0; i < tree.count; ++i) assert.ok(tree.instanceMatrix.array[16*i+14]! < 0);
  }
  lens.end();
  for (const tree of batches.group.children as THREE.InstancedMesh[]) assert.equal(tree.count, 48);
});
