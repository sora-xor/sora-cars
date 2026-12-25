import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { ACTORS } from '../src/game/three/driver-actors';
import { dressDriver } from '../src/game/three/real/driver-seat';
import loft from '../src/game/three/real/driver-loft.generated.json';

function seat(slot: number) {
  const group = new THREE.Group(), camera = new THREE.PerspectiveCamera();
  const rig = dressDriver(group, slot, new THREE.Matrix4(), undefined, { value: 1 }, () => {}, true);
  const head = group.getObjectByName('Manazashi') as THREE.LOD;
  const near = head.levels[0]!.object as THREE.Mesh;
  function view(actor: number, metres: number, zoom = 1) {
    rig.setDriver(actor);
    group.updateMatrixWorld();
    head.getWorldPosition(camera.position);
    camera.position.z += metres;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    group.traverseVisible(node => { if (node instanceof THREE.LOD) node.update(camera); });
    return near.getObjectByName('Driver close hair') as THREE.Mesh<THREE.InstancedBufferGeometry>;
  }
  return { near, view, group };
}

test('the closest cut shares the seat’s filament material and caches geometry by character across swaps', () => {
  const a = seat(0), b = seat(6);
  assert.equal(a.view(-1, .4), undefined);
  const mesh = a.view(ACTORS.aki, 2);
  assert.ok(!mesh.visible);
  assert.equal(mesh.geometry, a.near.geometry, 'no close buffer built at ordinary distance');
  a.view(ACTORS.aki, .4);
  assert.ok(mesh.visible && mesh.matrixWorld.equals(a.near.matrixWorld));
  assert.equal(mesh.material, (a.near.material as THREE.Material[])[1]);
  const aki = mesh.geometry, other = b.view(ACTORS.aki, .5);
  assert.equal(other.geometry, aki);
  assert.notEqual(other.material, mesh.material);
  assert.notEqual(a.view(ACTORS.rei, .5).geometry, aki);
  assert.equal(other.geometry, aki);
  a.view(-1, .5);
  a.group.traverseVisible(node => assert.notEqual(node, mesh, 'a guest inherited the previous cut'));
  assert.equal(a.view(ACTORS.aki, .4).geometry, aki);
  assert.ok(!a.view(ACTORS.aki, 1.6, 2).visible, 'the shader fade ends in world metres, even with a long lens');
  assert.ok(a.view(ACTORS.aki, 1.3, .5).visible, 'a wide angle must not cut the fade short');
});

test('all eight cuts follow the fitted lock centres and tangents, excluding lashes, ties and the mouth', () => {
  const { near, view } = seat(2);
  const point = new THREE.Vector3(), guide = new THREE.Vector3(), tangent = new THREE.Vector3();
  const cuts = new Set<THREE.BufferGeometry>();
  for (const actor of Object.values(ACTORS)) {
    const g = view(actor, .45).geometry;
    cuts.add(g);
    const source = near.geometry, centres = source.getAttribute('position'), rails = source.getAttribute('soraLash');
    const p = g.getAttribute('position'), lay = g.getAttribute('soraLay'), ids = g.getAttribute('soraLash'), uv = g.getAttribute('uv');
    assert.ok(g.isInstancedBufferGeometry && g.index!.array instanceof Uint16Array);
    for (const a of Object.values(g.attributes)) assert.ok(a.count === p.count && a.array.every(Number.isFinite));
    const roots: number[] = [], tips: number[] = [];
    for (let j = 0; j < rails.count && rails.getW(j) > 0; j += 3) {
      if (rails.getZ(j) === 0) roots.push(j+1);
      tips[roots.length-1] = j+1;
    }
    assert.ok(roots.length * g.instanceCount >= 2000 && roots.length * g.instanceCount <= 6000);
    const stride = p.count / roots.length;
    assert.ok(Number.isInteger(stride/2) && stride >= 32);
    assert.equal(g.index!.count, roots.length * (stride-2) * 3);
    for (let i = 0; i < p.count; i += 2) {
      const lock = Math.floor(i / stride);
      point.fromBufferAttribute(p, i);
      assert.ok(g.boundingBox!.containsPoint(point) && g.boundingSphere!.containsPoint(point));
      assert.ok(point.equals(guide.fromBufferAttribute(p, i+1)));
      assert.equal(ids.getW(i), lock+1);
      assert.equal(ids.getW(i+1), lock+1);
      assert.equal(lay.getW(i), 3.625);
      assert.equal(lay.getW(i+1), lay.getW(i));
      assert.equal(uv.getY(i), -1);
      assert.equal(uv.getY(i+1), 1);
      assert.ok(Math.abs(tangent.fromBufferAttribute(lay, i).length() - 1) < .0001);
      assert.ok(tangent.equals(guide.fromBufferAttribute(lay, i+1)));
      if (i % stride === 0) assert.ok(point.distanceTo(guide.fromBufferAttribute(centres, roots[lock]!)) < 1e-6);
      if ((i+2) % stride === 0) assert.ok(point.distanceTo(guide.fromBufferAttribute(centres, tips[lock]!)) < 1e-6);
    }
  }
  assert.equal(cuts.size, 8);
});

test('a cut without lift data keeps its individual light tiles and strand seeds', () => {
  const { view, near } = seat(6);
  const fitted = view(ACTORS.aki, .48).geometry;
  near.geometry = near.geometry.clone();
  // Three shares the metadata object when cloning a BufferGeometry.
  near.geometry.userData = {};
  const plain = view(ACTORS.aki, .48).geometry;
  assert.notEqual(plain, fitted);
  assert.deepEqual(plain.getAttribute('soraLash').array, fitted.getAttribute('soraLash').array);
  const bends = plain.getAttribute('soraBend');
  for (let i=0; i<bends.count; i++) assert.equal(bends.getW(i), 0);
});

test('the Blender lift and edge tangents stay registered through seat changes and keep the ends attached', () => {
  const { view, near } = seat(6);
  const d = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const actor of [2,0,7,5,3,4,1,6]) {
    const g = view(actor, .48).geometry;
    const p = g.getAttribute('position'), span = g.getAttribute('soraLash');
    const bends = g.getAttribute('soraBend'), profiles = loft[actor]!;
    assert.equal(near.geometry.userData.actor, actor);
    assert.equal(near.geometry.getAttribute('soraBend'),undefined);
    assert.ok(bends.normalized && bends.array instanceof Int16Array);
    assert.equal(span.getW(p.count-1), profiles.length);
    const stride = p.count / profiles.length;
    assert.equal(stride % 2,0);
    for (let start=0; start<p.count; start+=stride) {
      const profile = profiles[start/stride]!;
      assert.equal(profile.length,7);
      assert.ok(profile.every(v=>Number.isInteger(v) && v>=0 && v<=64));
      assert.equal(bends.getW(start),0);
      assert.equal(bends.getW(start+stride-2),0);
      assert.ok(Math.abs(64*bends.getW(start+stride/2-1)-profile[3]!) < .002);
      for (let i=start; i<start+stride; i+=2) {
        const lo=Math.max(start,i-2), hi=Math.min(start+stride-2,i+2);
        const dist=a.fromBufferAttribute(p,hi).distanceTo(b.fromBufferAttribute(p,lo));
        d.subVectors(a.fromBufferAttribute(span,hi),b.fromBufferAttribute(span,lo))
          .divideScalar(Math.max(.0001,dist)*2).clampScalar(-1,1);
        assert.ok(a.fromBufferAttribute(bends,i).distanceTo(d)<.00004);
        assert.ok(a.equals(b.fromBufferAttribute(bends,i+1)));
        assert.equal(bends.getW(i),bends.getW(i+1));
      }
    }
  }
});
