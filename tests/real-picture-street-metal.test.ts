import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { prepareStreetMetal } from '../src/game/three/period-city/street-metal';

const origin = new THREE.Vector3(245,0,-127);
const course = {length:1000, circuit:false, poses:[0,300,600,1000].map(p=>({
  p,x:origin.x+.00001*p*p,y:p*.005,z:origin.z+600-p,width:4,heading:0,
}))};

function railings(n: number) {
  const b = new CityMeshBuilder(origin.x, origin.z);
  b.frame(origin.x,3,origin.z,0);
  for (let i=0; i<n; i++) {
    const x = i%2 ? -9 : 9, z = -i * 80/n;
    b.box('metal',x,x+.03,0,1.4,z,z+.03,'');
  }
  return b;
}

test('the steel approach keeps every potentially visible triangle in order and restores the full shadow range', t=>{
  const g = railings(480).finish().get('metal')!, index = g.index!.array, pos = g.attributes.position!;
  const mat = new THREE.MeshStandardMaterial(), mesh = new THREE.Mesh(g,mat);
  mesh.position.copy(origin);
  mesh.updateMatrixWorld();
  t.after(()=>{g.dispose(); mat.dispose();});
  const steps = [...prepareStreetMetal(mesh,course,600,origin)];
  assert.ok(steps.length);
  const packed = g.index!.array;
  assert.deepEqual(packed.slice(0,index.length),index);
  const cam = new THREE.PerspectiveCamera(60,1,.1,1000);
  const renderer = {} as THREE.WebGLRenderer, scene = new THREE.Scene(), group = new THREE.Group();
  const draw = (camera:THREE.Camera) => {
    camera.updateMatrixWorld();
    mesh.onBeforeRender(renderer,scene,camera,g,mat,group);
    const { start,count } = g.drawRange;
    mesh.onAfterRender(renderer,scene,camera,g,mat,group);
    assert.deepEqual(g.drawRange,{start:0,count:index.length});
    return {start,count};
  };
  const eye = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const z of [50, 107, 334, 550]) {
    cam.position.copy(origin).add(new THREE.Vector3(2,4,z));
    eye.subVectors(cam.position,origin);
    const {start,count} = draw(cam);
    assert.equal(start,index.length);
    assert.ok(count < .88*index.length);
    let cursor = start;
    for (let i=0;i<index.length;i+=3) {
      if (index[i]===packed[cursor] && index[i+1]===packed[cursor+1] && index[i+2]===packed[cursor+2]) {
        cursor+=3; continue;
      }
      a.fromBufferAttribute(pos,index[i]!);
      b.fromBufferAttribute(pos,index[i+1]!).sub(a);
      c.fromBufferAttribute(pos,index[i+2]!).sub(a);
      assert.ok(b.cross(c).dot(c.subVectors(eye,a)) < 0,'only backfaces can be absent');
    }
    assert.equal(cursor,start+count);
  }
  const full = {start:0,count:index.length};
  cam.position.x+=22;
  assert.deepEqual(draw(cam),full,'roadside camera');
  cam.position.x-=22;
  mat.side=THREE.DoubleSide;
  assert.deepEqual(draw(cam),full,'two sided override');
  mat.side=THREE.FrontSide;
  cam.projectionMatrix.elements[0] *= -1;
  assert.deepEqual(draw(cam),full,'mirrored projection');
  assert.deepEqual(draw(new THREE.OrthographicCamera()),full);
});

test('a long metal stream yields before publication and matches the full build',()=>{
  const steps = [...railings(2900).finishSlices()];
  assert.ok(steps.length>5);
  assert.ok(steps.slice(0,-1).every(s=>s===null));
  const g = steps.at(-1)![1], whole = railings(2900).finish().get('metal')!;
  assert.ok(g.index!.array instanceof Uint32Array);
  assert.deepEqual(g.index!.array,whole.index!.array);
  for (const key of Object.keys(whole.attributes)) assert.deepEqual(g.attributes[key]!.array,whole.attributes[key]!.array);
  const box = g.boundingBox!.clone(), sphere = g.boundingSphere!.clone();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  assert.ok(g.boundingBox!.equals(box) && g.boundingSphere!.equals(sphere));
  g.dispose(); whole.dispose();
});
