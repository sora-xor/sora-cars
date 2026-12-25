import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { PedestrianRails } from '../src/game/three/infrastructure';
import { blockSurface, BlockSurface, BlockSurfaces } from '../src/game/three/period-city/block-surfaces';

test('a probe can see the row behind the driver and the main camera restores its own packed range', () => {
  const scene = new THREE.Scene(), city = new THREE.Group(), blocks = new BlockSurfaces();
  const material = new THREE.MeshStandardMaterial();
  scene.add(city);
  for (let i=0; i<5; ++i) {
    const root = new THREE.Group();
    root.position.z = 20*(i-2);
    const g = new THREE.BoxGeometry(3,3,3); g.clearGroups();
    g.computeBoundingBox(); g.computeBoundingSphere();
    const mesh = blockSurface('wall',g,material);
    root.add(mesh);
    if (i===2) root.visible=false;
    city.add(root);
    blocks.add(i,root,new Map([['wall',mesh]]));
  }
  scene.updateMatrixWorld(true); blocks.prepare(true);
  const camera = new THREE.PerspectiveCamera(60,1,.15,100);
  for (const angle of [0,Math.PI,0]) {
    camera.rotation.y = angle; camera.updateMatrixWorld();
    blocks.begin(scene,camera);
    const packed = scene.children[1] as THREE.Mesh;
    assert.deepEqual(packed.geometry.drawRange,{start:angle===0?0:108,count:72});
    blocks.end(scene);
    assert.deepEqual(scene.children,[city]);
    assert.ok(city.children.every(root=>root.children[0]!.visible));
  }
});

test('a long wall above the camera is culled, including rotated, translated and intersecting bounds', () => {
  const g = new THREE.BoxGeometry(80,.5,.5); g.computeBoundingBox(); g.computeBoundingSphere();
  const camera = new THREE.PerspectiveCamera(60,1,.1,100);
  const view = new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix);
  const wall = blockSurface('wall',g,new THREE.MeshBasicMaterial());
  assert.ok(wall instanceof BlockSurface);
  wall.position.set(0,15,-6); wall.updateMatrixWorld();
  assert.ok(view.intersectsObject(wall));
  assert.equal(wall.intersectsFrustum(view),false);
  wall.rotation.z = Math.PI/2; wall.updateMatrixWorld();
  assert.ok(wall.intersectsFrustum(view));
  wall.position.x = 20; wall.updateMatrixWorld();
  assert.equal(wall.intersectsFrustum(view),false);
  wall.position.x = 3.6; wall.updateMatrixWorld();
  assert.ok(wall.intersectsFrustum(view));
});

test('rail subsets contain all visible runs in each view and restore the full static shadow signature', () => {
  const rail = new PedestrianRails(90,()=>{});
  const camera = new THREE.PerspectiveCamera(90,1,.1,65), shadow = new THREE.OrthographicCamera(-20,20,20,-20,.1,100);
  rail.begin();
  for (let i=0; i<80; i++) rail.add(new THREE.Vector3(4,.7,-5*i),new THREE.Vector3(4,.7,-5*(i+1)),0);
  rail.end();
  for (const mesh of [rail.rails,rail.posts]) {
    const n = mesh.count, version = mesh.instanceMatrix.version;
    for (const cam of [camera,shadow]) {
      for (const z of [0,-240,-390,120]) {
        cam.position.z=z; cam.updateMatrixWorld();
        const f=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
        const args = [{} as THREE.WebGLRenderer,new THREE.Scene(),camera,mesh.geometry,rail.material,null!] as const;
        if (cam===camera) mesh.onBeforeRender(...args);
        else mesh.onBeforeShadow(args[0],args[1],camera,shadow,mesh.geometry,rail.material,null!);
        if (!z) assert.ok(mesh.count>0 && mesh.count<=n/2);
        for (let i=mesh.count;i<n;++i) {
          const m = new THREE.Matrix4(); mesh.getMatrixAt(i,m);
          assert.equal(f.intersectsSphere(mesh.geometry.boundingSphere!.clone().applyMatrix4(m)),false);
        }
        if (cam===camera) mesh.onAfterRender(...args);
        else mesh.onAfterShadow(args[0],args[1],camera,shadow,mesh.geometry,rail.material,null!);
        assert.equal(mesh.count,n); assert.equal(mesh.instanceMatrix.version,version);
      }
    }
  }
});

test('the first frame registers downstream river shaders and the distant service station prints exactly once', async () => {
  const { PeriodCity } = await import('../src/game/three/period-city');
  const { materialTextures, StreamPrograms } = await import('../src/game/three/shader-warmup');
  const group = new THREE.Group(), forecourt = new THREE.MeshStandardMaterial();
  const textures = [new THREE.Texture(),new THREE.Texture()];
  const materials = { forecourt, granite:new THREE.ShaderMaterial(), water:new THREE.MeshStandardMaterial() };
  forecourt.userData.warmTextures = textures;
  let loaded = false;
  forecourt.userData.ready = Promise.resolve().then(()=>{ loaded = true; });
  const layout = { street:{riverside:'nikko'}, lots:[{typology:'station',row:1}] };
  const city = Object.assign(Object.create(PeriodCity.prototype),{ group, materials, layout, people:{} }) as InstanceType<typeof PeriodCity>;
  assert.ok(city.preparePrintedFronts() && city.preparePrintedFronts());
  assert.equal(group.children.length,1);
  assert.equal(group.children[0]!.visible,false);
  assert.deepEqual(materialTextures(group,new THREE.Sphere(new THREE.Vector3(4000,0,0),1)),textures);
  assert.equal(loaded,false);
  await city.courseArtReady;
  assert.ok(loaded);
  const warmed = new StreamPrograms();
  assert.equal(warmed.collect(group).length,3);
  const next = new THREE.Group();
  const geometry = new THREE.PlaneGeometry();
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(12,3));
  for (const m of Object.values(materials)) next.add(new THREE.Mesh(geometry,m));
  assert.equal(warmed.collect(next).length,0);
});
