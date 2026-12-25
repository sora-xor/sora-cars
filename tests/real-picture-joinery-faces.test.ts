import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { JoineryLibrary } from '../src/game/three/period-city/joinery-batch';
import { joineryFaces, visibleFaces, type FacedLevel } from '../src/game/three/period-city/joinery-faces';

test('a run of opposite storefronts keeps the original order, including overlapping copies', t => {
  const g = new THREE.BoxGeometry(1,1,1,4,4,4);
  g.clearGroups();
  g.setAttribute('joineryLight', new THREE.Float32BufferAttribute(g.attributes.position!.count * 4,4));
  const mat = new THREE.MeshStandardMaterial();
  const library = new JoineryLibrary(new Map([['marumado',g]]),mat);
  const placements = [-1,1,-1,1,-1,1].map((sign,i) => ({
    matrix: new THREE.Matrix4().makeRotationY(sign*Math.PI/2).setPosition(6*sign,0,-60),
    paint: i < 2 ? '#924a21' : '#2f8052',
  }));
  const mesh = library.build([{name:'marumado', placements}]);
  t.after(()=>{mesh.dispose();library.dispose();mat.dispose();g.dispose();});
  const r = {
    getRenderTarget: () => ({height:810,width:1440}),
    extensions: {get: () => ({
      multiDrawElementsInstancedWEBGL() {}, multiDrawElementsWEBGL() {},
      multiDrawArraysWEBGL() {}, multiDrawArraysInstancedWEBGL() {},
    })},
  } as unknown as THREE.WebGLRenderer;
  const fields = mesh as unknown as {
    runs: {length:number; copies:Int32Array};
    _multiDrawCount:number; _multiDrawCounts:Int32Array; _indirectTexture:THREE.DataTexture;
  };
  const camera = new THREE.PerspectiveCamera(55,16/9,.1,500);
  const scene = new THREE.Scene(), group = new THREE.Group();
  mesh.onBeforeRender(r,scene,camera,mesh.geometry,mat,group);
  assert.equal(fields._multiDrawCount,placements.length);
  assert.equal(fields.runs.length,1);
  assert.equal(fields.runs.copies[0],placements.length);
  assert.equal(fields._indirectTexture.image.data![0],0);
  assert.ok(fields._multiDrawCounts[0]! < g.index!.count);
  const matrix = new THREE.Matrix4(), colour = new THREE.Color();
  for (const [i,p] of placements.entries()) {
    mesh.getMatrixAt(i,matrix);
    mesh.getColorAt(i,colour);
    assert.deepEqual(matrix.elements,p.matrix.elements.map(Math.fround));
    assert.equal(colour.getHexString(),p.paint.slice(1));
  }
});

test('oblique, grazing, reflected and rear eye directions retain every facing triangle in source order', t => {
  const geometries = [
    new THREE.BoxGeometry(3,1.4,.5,4,4,4),
    new THREE.BoxGeometry(3,1.4,.5,6,6,6),
    new THREE.SphereGeometry(1,24,18),
  ];
  t.after(()=>{for (const g of geometries) g.dispose();});
  const identity = new THREE.Matrix4(), eye = new THREE.Vector3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const g of geometries) {
    g.computeBoundingSphere();
    const idx = g.index!, pos = g.attributes.position!, radius = g.boundingSphere!.radius;
    const detail: FacedLevel = {start:0,count:idx.count,error:0};
    const {chunks,size} = joineryFaces(pos,idx,[detail]);
    const all = new Uint32Array(size);
    all.set(idx.array);
    let end = idx.count;
    for (const chunk of chunks) { all.set(chunk,end); end+=chunk.length; }
    let cuts = 0;
    for (const side of [THREE.FrontSide, THREE.BackSide] as const) for (const sign of [-1,1])
      for (const y of [-17,0,3,20]) for (const z of [-45,-28,-2,-1.6,-.1,0,2,28]) {
        eye.set(sign*40,y,z);
        const range = visibleFaces(detail,identity,eye,false,radius,side,true);
        if (range.count === detail.count) continue;
        cuts++;
        let cursor = range.start;
        for (let i=0; i<idx.count; i+=3) {
          if (cursor<range.start+range.count && all[i]===all[cursor] && all[i+1]===all[cursor+1] && all[i+2]===all[cursor+2]) {
            cursor+=3;
            continue;
          }
          a.fromBufferAttribute(pos,all[i]!);
          b.fromBufferAttribute(pos,all[i+1]!).sub(a);
          c.fromBufferAttribute(pos,all[i+2]!).sub(a);
          const facing = b.cross(c).dot(c.subVectors(eye,a));
          assert.ok(side===THREE.FrontSide ? facing < 0 : facing > 0);
        }
        assert.equal(cursor,range.start+range.count);
      }
    assert.ok(cuts);
    assert.equal(visibleFaces(detail,identity,eye,false,radius,THREE.DoubleSide,true),detail);
  }
});
