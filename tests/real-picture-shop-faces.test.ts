import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { prepareShopDepth, prepareShopFaces, prepareStreetInstances, simplifierReady, streetTriangles,
  useStreetInstances } from '../src/game/three/period-city/street-detail';

for (const key of ['inn','kawara','soba']) test(key + ' keeps every potentially front-facing triangle for every placement', async t => {
  const bytes = await readFile(new URL('../public/assets/models/omote/' + key + '.glb', import.meta.url));
  const g = await decodeModel(new Uint8Array(bytes).buffer);
  const paint = new THREE.MeshStandardMaterial(), depth = new THREE.MeshDepthMaterial();
  const mesh = new THREE.InstancedMesh(g, paint, 2);
  t.after(() => { mesh.dispose(); paint.dispose(); depth.dispose(); g.dispose(); });
  await simplifierReady;
  const full = g.index!.array.slice();
  if (key !== 'soba') prepareStreetInstances(g, true);
  prepareShopDepth(g);
  prepareShopFaces(g);
  useStreetInstances(mesh);
  const scene = new THREE.Scene(), group = new THREE.Group(), camera = new THREE.PerspectiveCamera(60, 1.5, .1, 500);
  const renderer = { getRenderTarget: () => ({ height: 900, width: 1350 }) } as THREE.WebGLRenderer;
  const transforms = [new THREE.Matrix4(), new THREE.Matrix4().makeRotationY(.05)
    .scale(new THREE.Vector3(1.13, .92, 1)).setPosition(2.8, .1, 0)];
  function draw(side: THREE.Side) {
    paint.side = side;
    mesh.onBeforeRender(renderer, scene, camera, g, paint, group);
    const { start, count } = g.drawRange;
    const indices = g.index!.array.slice(start, start + count);
    assert.equal(mesh.count, 2);
    mesh.onAfterRender(renderer, scene, camera, g, paint, group);
    assert.deepEqual(g.drawRange, { start: 0, count: full.length });
    return indices;
  }
  for (const [x,y,z] of [[0, 1, -10], [22, 4, -8], [-24, 2, -9], [0, 5, -130]] as const) {
    transforms.forEach((m, i) => mesh.setMatrixAt(i, m));
    camera.position.set(x, y, z);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const original = draw(THREE.DoubleSide), cut = draw(THREE.FrontSide);
    if (x) assert.ok(cut.length < original.length);
    const eyes = transforms.map(m => camera.position.clone().applyMatrix4(m.clone().invert()));
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), v = new THREE.Vector3();
    const p = g.attributes.position!;
    let cursor = 0;
    for (let i = 0; i < original.length; i += 3) {
      if (cut[cursor] === original[i] && cut[cursor+1] === original[i+1] && cut[cursor+2] === original[i+2]) {
        cursor += 3;
        continue;
      }
      a.fromBufferAttribute(p, original[i]!);
      b.fromBufferAttribute(p, original[i+1]!);
      c.fromBufferAttribute(p, original[i+2]!);
      const normal = b.sub(a).cross(c.sub(a));
      for (const eye of eyes) assert.ok(normal.dot(v.subVectors(eye, a)) < 0);
    }
    assert.equal(cursor, cut.length, 'the cut is a subsequence of the original level');
    mesh.onBeforeShadow(renderer, scene, camera, camera, g, depth, group);
    assert.equal(g.drawRange.count, original.length);
    mesh.onAfterShadow(renderer, scene, camera, camera, g, depth, group);
  }
  camera.projectionMatrix.elements[0] *= -1;
  assert.deepEqual(draw(THREE.FrontSide), draw(THREE.DoubleSide), 'mirrored projection retains all faces');
  camera.updateProjectionMatrix();
  mesh.setMatrixAt(1, new THREE.Matrix4().makeRotationY(Math.PI));
  assert.deepEqual(draw(THREE.FrontSide), draw(THREE.DoubleSide), 'opposing copies require the original level');
  assert.equal(streetTriangles(g), full.length / 3);
  assert.deepEqual(g.index!.array.slice(0, full.length), full);
});
