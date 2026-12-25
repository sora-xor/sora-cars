import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { limitRoadDraw } from '../src/game/three/real/probe-ranges';
import { realThinWire } from '../src/game/three/real/thin-wires';

const scene = new THREE.Scene(), renderer = {} as THREE.WebGLRenderer;
function ribbon(indexed: boolean) {
  // Two parallel streets joined by a tight bend. A side view can see both.
  const p: number[] = [], indices: number[] = [];
  for (let i = 0; i < 1024; ++i) {
    const x = i < 512 ? -9 : 9, z = 2 * Math.abs(i - 512) - 512;
    const base = p.length / 3;
    p.push(x-3,0,z, x+3,0,z, x+3,0,z+2);
    if (indexed) {
      p.push(x-3,0,z+2);
      indices.push(base,base+1,base+2, base,base+2,base+3);
    } else p.push(x-3,0,z, x+3,0,z+2, x-3,0,z+2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  if (indexed) g.setIndex(indices);
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial());
  mesh.position.set(6900,75,-3300); mesh.rotation.y = -.44;
  mesh.updateMatrixWorld();
  limitRoadDraw(mesh, indexed);
  return mesh;
}

test('cube faces, off-axis street, rear and sun views retain every intersecting road triangle and restore pass ranges', () => {
  const cube = new THREE.CubeCamera(.15,160,new THREE.WebGLCubeRenderTarget(128));
  cube.coordinateSystem = THREE.WebGLCoordinateSystem; cube.updateCoordinateSystem();
  const lens = new THREE.PerspectiveCamera(68,1.6,.15,150);
  lens.setViewOffset(1440,900,530,50,770,800);
  const rear = new THREE.PerspectiveCamera(40,2.4,.15,180);
  rear.rotation.y = Math.PI;
  const sun = new THREE.OrthographicCamera(-25,30,33,-33,1,120);
  sun.position.y = 50; sun.rotation.x = -Math.PI/2;
  const mount = new THREE.Group();
  mount.position.set(6900,76,-3300); mount.rotation.y = -.44;
  mount.add(cube,lens,rear,sun); mount.updateMatrixWorld(true);
  const views = [...cube.children as THREE.Camera[], lens, rear, sun];
  for (const indexed of [false,true]) {
    const mesh = ribbon(indexed), g = mesh.geometry, p = g.attributes.position;
    const before = p.array.slice(), materialVersion = mesh.material.version;
    let skipped = 0, hitViews = 0;
    for (const camera of views) {
      const clip = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld);
      const frustum = new THREE.Frustum().setFromProjectionMatrix(clip);
      const full = { start: 33, count: 6000 };
      g.setDrawRange(full.start,full.count);
      const draw = [renderer,scene,camera,g,mesh.material,null!] as const;
      const depth = [renderer,scene,lens,sun,g,mesh.material,null!] as const;
      if (camera === sun) mesh.onBeforeShadow(...depth);
      else mesh.onBeforeRender(...draw);
      const {start,count} = g.drawRange;
      assert.equal(start % 3,0); assert.equal(count % 3,0);
      if (count) {
        hitViews++;
        assert.ok(start >= full.start && start + count <= full.start + full.count);
      }
      const box = new THREE.Box3(), point = new THREE.Vector3();
      for (let at = full.start; at < full.start + full.count; at += 3) {
        if (at >= start && at < start+count) continue;
        box.makeEmpty();
        for (let i = at; i < at+3; ++i) box.expandByPoint(point.fromBufferAttribute(p,g.index?.getX(i) ?? i));
        assert.equal(frustum.intersectsBox(box),false);
        skipped++;
      }
      if (camera === sun) mesh.onAfterShadow(...depth);
      else mesh.onAfterRender(...draw);
      assert.deepEqual(g.drawRange,full);
    }
    assert.ok(hitViews >= 7 && skipped > views.length * 1000, JSON.stringify({indexed,hitViews,skipped}));
    assert.deepEqual(p.array,before); assert.equal(mesh.material.version,materialVersion);
    mesh.material.dispose(); g.dispose();
  }
  cube.renderTarget.dispose();
});

test('a wire expanded into the face at the edge survives, and a subsequent depth draw recovers after an interruption', () => {
  const g = new THREE.BufferGeometry(), positions = new Float32Array(300 * 9);
  for (let i = 0; i < positions.length; i += 9)
    positions.set([80.35,0,-80, 80.4,.01,-80, 80.4,-.01,-80], i);
  g.setAttribute('position',new THREE.BufferAttribute(positions,3));
  g.setIndex(Array.from({length:900}, (_,i)=>i));
  const mesh = new THREE.Mesh(g,new THREE.MeshStandardMaterial());
  limitRoadDraw(mesh,true);
  const camera = new THREE.PerspectiveCamera(90,1,.15,160);
  const oldHeight = realThinWire.height.value;
  const draw = [renderer,scene,camera,g,mesh.material,null!] as const;
  const depth = [renderer,scene,camera,camera,g,mesh.material,null!] as const;
  try {
    realThinWire.height.value = 128;
    mesh.onBeforeRender(...draw);
    assert.equal(g.drawRange.count,900);
    mesh.onBeforeShadow(...depth);
    assert.equal(g.drawRange.count,0);
    mesh.onAfterShadow(...depth);
    assert.deepEqual(g.drawRange,{start:0,count:Infinity});
    // Replacing positions invalidates the precomputed bounds.
    g.attributes.position.needsUpdate = true;
    mesh.onBeforeShadow(...depth);
    assert.equal(g.drawRange.count,Infinity);
    mesh.onAfterShadow(...depth);
  } finally { realThinWire.height.value = oldHeight; mesh.material.dispose(); g.dispose(); }
});
