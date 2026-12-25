import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { FineHair } from '../src/game/three/period-city/kinu';

test('the five crowns separate without adding vertices, detaching roots or widening ribbons', async t => {
  const data = await readFile(new URL('../public/assets/models/kinu/filaments.glb', import.meta.url));
  const model = await decodeModel(new Uint8Array(data).buffer);
  const material = new THREE.MeshStandardMaterial();
  const host = new THREE.BatchedMesh(1,1,1,material);
  t.after(() => { host.dispose(); material.dispose(); model.dispose(); });
  await new FineHair().prepare(host, [], [], async () => model.clone(), null);
  const batch = host.getObjectByName('Kinu / fine hair') as THREE.BatchedMesh;
  const p = model.getAttribute('position'), tag = model.getAttribute('_finish');
  const uv = model.getAttribute('_surface'), fitted = batch.geometry.getAttribute('position');
  assert.equal(fitted.count,p.count);
  assert.equal(batch.geometry.index!.count,model.index!.count);
  const cuts = Array.from({ length:5 }, (_,id) => ({
    next:batch.getGeometryRangeAt(id)!.vertexStart, original:0, raised:0,
  }));
  const point = new THREE.Vector3(), offset = new THREE.Vector3(), opposite = new THREE.Vector3();
  const last = new THREE.Vector3(), direction = new THREE.Vector3(), along = new THREE.Vector3();
  let bends = 0, tight = 0;
  for (let i=0; i<p.count; i++) {
    const cut = cuts[tag.getX(i)];
    if (!cut) continue;
    const j = cut.next++;
    point.fromBufferAttribute(fitted,j);
    offset.fromBufferAttribute(p,i);
    offset.y += 1.578;
    const t = uv.getY(i);
    if (tag.getZ(i)!==0 || offset.y<=1.641 || t===0 || t===1)
      assert.ok(offset.distanceTo(point)<.0000002, 'keep the underlying cut, temples and both anchors');
    if (tag.getZ(i)!==0) continue;
    cut.original = Math.max(cut.original,offset.y);
    cut.raised = Math.max(cut.raised,point.y);
    assert.ok(offset.distanceTo(point)<.0096);
    if (uv.getZ(i)>0) continue;
    if (uv.getZ(i)<0) {
      offset.sub(opposite.fromBufferAttribute(p,i+1));
      offset.y -= 1.578;
      opposite.fromBufferAttribute(fitted,j+1);
      assert.ok(offset.add(opposite).distanceTo(point)<.0000002, 'equal lift on both edges');
      point.lerp(opposite,.5);
    }
    if (t===0) direction.set(0,0,0);
    else {
      along.subVectors(point,last);
      if (last.y>1.641 && direction.lengthSq()>0) {
        const angle = THREE.MathUtils.radToDeg(along.angleTo(direction));
        assert.ok(angle<28, 'no elbow at the part');
        bends++;
        if (angle>20) tight++;
      }
      direction.copy(along);
    }
    last.copy(point);
  }
  assert.ok(tight < bends*.001, 'the comb shares tight turns across adjacent knots');
  for (const cut of cuts) assert.ok(cut.raised>cut.original+.001 && cut.raised<1.72);
});
