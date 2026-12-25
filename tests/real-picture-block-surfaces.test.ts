import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BlockSurfaces } from '../src/game/three/period-city/block-surfaces';
import { opaqueOrder } from '../src/game/three/real/opaque-order';
import { prepareBannerCloth } from '../src/game/three/real/banner-cloth';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';

test('mixed paper lamps and moving banner strips retain their packed attributes and ready-to-sort bounds', () => {
  const surfaces = new BlockSurfaces(), scene = new THREE.Scene(), city = new THREE.Group();
  scene.add(city);
  const camera = new THREE.PerspectiveCamera(70,1,.1,100);
  const material = new THREE.MeshStandardMaterial();
  const strips: number[] = [];
  for (let i=0; i<5; ++i) {
    const root = new THREE.Group();
    root.position.set(i-2,0,-7);
    const b = new CityMeshBuilder(0,0);
    b.face('flag', [[0,0,0],[.6,0,0],[.6,1,0],[0,1,0]], [0,0,1]);
    const flag = b.finish().get('flag')!;
    prepareBannerCloth(flag);
    strips.push(...flag.attributes.cityCloth!.array);
    const lamp = new THREE.PlaneGeometry(1,1,128,128);
    lamp.computeBoundingSphere();
    if (i===1) lamp.setAttribute('cityPaper', new THREE.Uint8BufferAttribute(
      new Uint8Array(lamp.attributes.position!.count).fill(7),1));
    const light = new THREE.Mesh(lamp,material), banner = new THREE.Mesh(flag,material);
    root.add(light,banner);
    city.add(root);
    surfaces.add(i,root,new Map<'lamp'|'flag',THREE.Mesh<THREE.BufferGeometry,THREE.Material>>(
      [['lamp',light],['flag',banner]]));
  }
  surfaces.prepare(true);
  scene.updateMatrixWorld(true);
  surfaces.begin(scene,camera);
  const lamp = (scene.getObjectByName('Street blocks / lamp') as THREE.Mesh).geometry;
  const flag = (scene.getObjectByName('Street blocks / flag') as THREE.Mesh).geometry;
  assert.ok(lamp.boundingSphere && flag.boundingSphere);
  assert.deepEqual([...flag.attributes.cityCloth!.array],strips);
  assert.ok(lamp.index!.array instanceof Uint32Array);
  const count = 129*129;
  assert.ok(lamp.index!.array.includes(5*count-1));
  assert.ok(lamp.attributes.cityPaper!.array instanceof Uint8Array);
  assert.ok(lamp.attributes.cityPaper!.array.every((stamp,i)=>stamp===(i>=count && i<2*count ? 7 : 0)));
  surfaces.end(scene);
  for (let i=0; i<5; ++i) surfaces.remove(i);
});

test('backwards streaming keeps facade coordinates, UVs, offsets and visibility across partial sectors', () => {
  const surfaces = new BlockSurfaces(), scene = new THREE.Scene(), city = new THREE.Group();
  scene.add(city);
  const camera = new THREE.PerspectiveCamera(70,1,.1,100);
  const material = new THREE.MeshStandardMaterial();
  const chunks = Array.from({length:5},(_,i)=>{
    const root = new THREE.Group(), surface = new THREE.Mesh(new THREE.PlaneGeometry(),material);
    surface.geometry.computeBoundingSphere();
    root.position.set(i-2,0,-7);
    root.add(surface);
    city.add(root);
    return {root,surface};
  });
  for (const i of [3,2,1,0,4]) {
    const {root,surface} = chunks[i]!;
    surfaces.add(i,root,new Map([['wall',surface]]));
  }
  surfaces.prepare(true);
  city.position.x = .3;
  scene.updateMatrixWorld(true);
  surfaces.begin(scene,camera);
  assert.equal(scene.children.length,2);
  const combined = scene.children[1] as THREE.Mesh;
  assert.equal(combined.geometry.drawRange.count,30);
  assert.ok(chunks.every(({surface})=>!surface.visible));
  for (const [i,{surface}] of chunks.entries()) {
    const point = new THREE.Vector3().fromBufferAttribute(surface.geometry.attributes.position!,0).applyMatrix4(surface.matrixWorld);
    const actual = new THREE.Vector3().fromBufferAttribute(combined.geometry.attributes.position!,4*i).applyMatrix4(combined.matrixWorld);
    assert.ok(point.distanceTo(actual)<1e-6);
    assert.equal(surface.geometry.attributes.uv!.getY(0),combined.geometry.attributes.uv!.getY(4*i));
  }
  surfaces.end(scene);
  assert.deepEqual(scene.children,[city]);
  assert.ok(chunks.every(({surface})=>surface.visible));
  chunks[0]!.root.visible = false;
  chunks[4]!.surface.visible = false;
  surfaces.begin(scene,camera);
  assert.deepEqual(combined.geometry.drawRange,{start:6,count:18});
  surfaces.end(scene);
  chunks[2]!.root.visible = false;
  surfaces.begin(scene,camera);
  assert.equal(scene.children.length,1);
  surfaces.end(scene);
  assert.equal(chunks[4]!.surface.visible,false);
  let disposed = 0;
  combined.geometry.addEventListener('dispose',()=>disposed++);
  surfaces.remove(3);
  assert.equal(disposed,1);
  surfaces.prepare(true);
  surfaces.begin(scene,camera);
  assert.equal(scene.children.length,1);
  surfaces.end(scene);
});

test('opaque program order respects layer priority and separates RGB and RGBA attributes', () => {
  const sorter = opaqueOrder({properties:{get:()=>({currentProgram:{id:42}})}} as unknown as THREE.WebGLRenderer);
  const material = new THREE.MeshStandardMaterial({vertexColors:true});
  const make = (size: number, renderOrder = 0) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(3*size),size));
    return {object:new THREE.Mesh(geometry,material),geometry,material,renderOrder,groupOrder:0,materialVariant:0,z:0,id:1,group:null};
  };
  assert.ok(sorter(make(4,-1),make(3))<0);
  assert.ok(sorter(make(4),make(3))>0);
  assert.equal(sorter(make(3),make(3)),0);
});
