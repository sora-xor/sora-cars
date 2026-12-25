import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FleetDepth, registerShadowIndex } from '../src/game/three/real/fleet-depth';

function setup() {
  const scene = new THREE.Scene(), car = new THREE.Group(), camera = new THREE.Camera();
  const geometry = new THREE.PlaneGeometry();
  const parts = Array.from({length:9}, (_,i) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: new THREE.Texture() }));
    mesh.position.x = i;
    mesh.castShadow = true;
    car.add(mesh);
    return mesh;
  });
  scene.add(car);
  scene.updateMatrixWorld(true);
  const batch = () => scene.children.at(-1) as THREE.BatchedMesh;
  return { scene, camera, car, parts, batch };
}
test('moving shadows use the exact pose, opaque winding and explicitly supplied depth indices', () => {
  const { scene, camera, car, parts, batch } = setup();
  const shell = parts[0]!;
  const reduced = new THREE.BufferAttribute(new Uint16Array([0,2,1]), 1);
  shell.onBeforeShadow = () => { throw Error('depth callback still on'); };
  registerShadowIndex(shell, reduced);
  parts[5]!.material.alphaTest = .1;
  parts[6]!.customDepthMaterial = new THREE.MeshDepthMaterial();
  parts[7]!.onBeforeShadow = () => {};
  parts[8]!.material.side = THREE.DoubleSide;
  const pack = new FleetDepth([car]);
  car.position.set(8,1,-21); car.rotation.y = .42;
  car.updateMatrixWorld();
  pack.draw(scene, camera, () => {
    assert.equal(batch().instanceCount, 5);
    assert.equal(batch().geometry.index!.count, 3+6);
    assert.equal(batch().castShadow, true);
    const actual = new THREE.Matrix4();
    for (let i=0; i<5; i++) {
      assert.equal(parts[i]!.castShadow, false);
      batch().getMatrixAt(i, actual);
      assert.deepEqual(actual.elements, parts[i]!.matrixWorld.elements.map(Math.fround));
    }
    assert.ok(parts.slice(5).every(m=>m.castShadow));
  });
  assert.equal(shell.geometry.index!.count,6);
  assert.ok(parts.every(m=>m.castShadow));
  assert.deepEqual(scene.children,[car]);
  pack.dispose();
});

test('the depth pack welds exact seams and omits unused vertices while preserving every ordered position', () => {
  const {scene,camera,car,parts,batch} = setup();
  const positions = new Float32Array([
    8,8,8, // prefix outside the view
    1,0,0, 1,0,0, 0,1,0, 0,0,1, 1.000001,0,0, -0,1,0, 90,90,90,
  ]).subarray(3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
  const reduced = new THREE.BufferAttribute(new Uint16Array([0,2,3, 3,5,1, 2,4,3]),1);
  for (const part of parts) {
    part.geometry = geometry as THREE.PlaneGeometry;
    registerShadowIndex(part,reduced);
  }
  const depth = new FleetDepth([car]);
  depth.draw(scene,camera,()=>{
    const g = batch().geometry;
    assert.equal(g.getAttribute('position').count,5);
    assert.equal(g.index!.count,reduced.count);
    for (let i = 0; i < reduced.count; i++) {
      const a = reduced.getX(i)*3, b = g.index!.getX(i)*3;
      assert.deepEqual(g.getAttribute('position').array.slice(b,b+3),positions.slice(a,a+3));
    }
  });
  depth.dispose();
  geometry.dispose();
});

test('a rigid panel casts once with all finishes, with independent fallback on damage and animation', () => {
  const {scene,camera,car,parts,batch} = setup();
  for (const [i,part] of parts.entries()) {
    part.position.x = 0;
    part.userData.part = Math.floor(i/3);
  }
  // Three different casters per panel, the same set on each panel.
  parts[1]!.geometry = parts[4]!.geometry = parts[7]!.geometry = new THREE.PlaneGeometry(2);
  parts[2]!.geometry = parts[5]!.geometry = parts[8]!.geometry = new THREE.PlaneGeometry(3);
  scene.updateMatrixWorld(true);
  const depth = new FleetDepth([car]);
  depth.draw(scene,camera,()=>{
    const b = batch();
    assert.equal(b.instanceCount,3);
    assert.equal(b.geometry.index!.count,18);
    for (let i=0; i<18; i++) {
      const g = parts[Math.floor(i/6)]!.geometry;
      const src = g.index!.getX(i%6)*3, dst = b.geometry.index!.getX(i)*3;
      assert.deepEqual(b.geometry.getAttribute('position').array.slice(dst,dst+3),
        g.getAttribute('position').array.slice(src,src+3));
    }
    assert.ok(parts.every(m=>!m.castShadow));
  });
  parts[1]!.visible = false;
  parts[5]!.position.x = .01;
  scene.updateMatrixWorld(true);
  depth.draw(scene,camera,()=>{
    assert.equal(batch().getVisibleAt(0),false);
    assert.equal(batch().getVisibleAt(1),false);
    assert.equal(batch().getVisibleAt(2),true);
    assert.ok(parts.slice(0,6).every(m=>m.castShadow));
    assert.ok(parts.slice(6).every(m=>!m.castShadow));
  });
  parts[1]!.visible = true;
  parts[5]!.position.x = 0;
  scene.updateMatrixWorld(true);
  depth.draw(scene,camera,()=>assert.ok(parts.every(m=>!m.castShadow)));
  assert.ok(parts.every(m=>m.castShadow));
  depth.dispose();
});

test('a scaled tyre stays separate even before the first scene matrix update', () => {
  const {scene,camera,car,parts,batch} = setup();
  for (const part of parts) {
    part.userData.part = -1;
    part.position.x = 0;
  }
  parts[0]!.scale.x = .94;
  const depth = new FleetDepth([car]);
  scene.updateMatrixWorld(true);
  depth.draw(scene,camera,()=>{
    assert.equal(batch().instanceCount,2);
    assert.ok(parts.every(part=>!part.castShadow));
    const matrix = new THREE.Matrix4();
    batch().getMatrixAt(0,matrix);
    assert.equal(matrix.elements[0],Math.fround(.94));
    batch().getMatrixAt(1,matrix);
    assert.equal(matrix.elements[0],1);
  });
  depth.dispose();
});

test('directional shadow ranges keep the exact ordered back faces for each moving part', () => {
  const {scene,camera,car,parts,batch} = setup();
  const shell = new THREE.SphereGeometry(1,40,20);
  for (const [i,part] of parts.entries()) {
    (part as THREE.Mesh).geometry = shell;
    part.rotation.set(i*.02, i*.32, -i*.01);
    part.scale.set(.96,1.08,1.02);
  }
  // An absent first slot, a frustum rejection and a squeezed object
  // ensure the multi-draw ordinal cannot stand in for an instance ID.
  parts[0]!.visible = false;
  parts[1]!.position.x = 300;
  parts[2]!.scale.y = .05;
  scene.updateMatrixWorld(true);
  const pack = new FleetDepth([car]);
  const depth = new THREE.MeshDepthMaterial({side:THREE.BackSide});
  const light = new THREE.OrthographicCamera(-48,48,60,-36,1,190);
  const perspective = new THREE.PerspectiveCamera(75,1,1,190);
  const pose = new THREE.Matrix4(), sun = new THREE.Vector3();
  function check(lens: THREE.Camera, side: THREE.Side, shorten: boolean) {
    depth.side = side;
    lens.lookAt(0,0,0);
    lens.updateMatrixWorld();
    sun.setFromMatrixColumn(lens.matrixWorld,2);
    let total = 0, sent = 0;
    pack.draw(scene,camera,()=>{
      const draw = batch();
      draw.onBeforeShadow({} as THREE.WebGLRenderer, scene, camera, lens, draw.geometry, depth, null as never);
      const runs = draw as unknown as { _multiDrawCount:number; _multiDrawCounts:Int32Array;
        _multiDrawStarts:Int32Array; _indirectTexture:{image:{data:Uint32Array}} };
      const idx = draw.geometry.index!, p = draw.geometry.getAttribute('position');
      assert.equal(runs._multiDrawCount, parts.length-2);
      const a = new THREE.Vector3(), b = a.clone(), c = a.clone();
      for (let i=0; i<runs._multiDrawCount; ++i) {
        const slot = runs._indirectTexture.image.data[i]!;
        const full = draw.getGeometryRangeAt(draw.getGeometryIdAt(slot))!;
        const count = runs._multiDrawCounts[i]!;
        let cursor = runs._multiDrawStarts[i]! / idx.array.BYTES_PER_ELEMENT;
        const end = cursor+count;
        if (!shorten || slot === 2) assert.equal(count,full.count);
        total += full.count;
        sent += count;
        draw.getMatrixAt(slot,pose);
        for (let k=full.start; k<full.start+full.count; k+=3) {
          if (cursor < end && idx.getX(cursor) === idx.getX(k) && idx.getX(cursor+1) === idx.getX(k+1)
             && idx.getX(cursor+2) === idx.getX(k+2)) { cursor+=3; continue; }
          a.fromBufferAttribute(p,idx.getX(k)).applyMatrix4(pose);
          b.fromBufferAttribute(p,idx.getX(k+1)).applyMatrix4(pose).sub(a);
          c.fromBufferAttribute(p,idx.getX(k+2)).applyMatrix4(pose).sub(a);
          assert.ok(b.cross(c).dot(sun)>0, 'every omitted face would have been culled by the depth material');
        }
        assert.equal(cursor,end);
      }
    });
    if (shorten) assert.ok(sent < total*.94, `${sent} of ${total} indices submitted`);
    else assert.equal(sent,total);
  }
  try {
    for (const bearing of [0, .34, .76, 1.73, 2.09, 3.45, 5.1]) {
      light.position.set(60*Math.cos(bearing),21,60*Math.sin(bearing));
      check(light,THREE.BackSide,true);
    }
    check(light,THREE.FrontSide,false);
    check(light,THREE.DoubleSide,false);
    light.position.set(0,60,0);
    check(light,THREE.BackSide,false);
    perspective.position.set(-52,24,-38);
    check(perspective,THREE.BackSide,false);
  } finally {
    pack.dispose(); shell.dispose(); depth.dispose();
  }
});

test('damage, hidden cars, negative scale, layer changes and replacement callbacks never leave a ghost caster', () => {
  const { scene, camera, car, parts, batch } = setup();
  const pack = new FleetDepth([car]);
  parts[0]!.geometry = new THREE.PlaneGeometry();
  parts[1]!.onAfterShadow = () => {};
  parts[2]!.visible = false;
  parts[3]!.layers.set(2);
  parts[4]!.scale.x = -1;
  parts[5]!.castShadow = false;
  parts[6]!.material.visible = false;
  parts[7]!.material = new THREE.MeshStandardMaterial();
  car.updateMatrixWorld();
  assert.throws(()=>pack.draw(scene,camera,()=>{
    for (let i=0; i<8; i++) assert.equal(batch().getVisibleAt(i),false);
    assert.equal(batch().getVisibleAt(8),true);
    assert.equal(parts[8]!.castShadow,false);
    throw Error('failed submit');
  }), /failed submit/);
  assert.equal(scene.children.length,1);
  assert.equal(parts[8]!.castShadow,true);
  assert.equal(parts[5]!.castShadow,false);
  car.visible = false;
  pack.draw(scene,camera,()=>assert.equal(batch().getVisibleAt(8),false));
  pack.dispose();
  pack.draw(scene,camera,()=>assert.deepEqual(scene.children,[car]));
});
