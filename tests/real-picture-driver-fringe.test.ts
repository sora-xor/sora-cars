import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { driverStrands } from '../src/game/three/real/driver-strands';

function closeCut(slot: number) {
  const mesh = driverStrands(slot).levels[0]!.object as THREE.Mesh;
  const geometry = mesh.geometry;
  const p = geometry.getAttribute('position');
  return {
    point: (i: number) => new THREE.Vector3().fromBufferAttribute(p,i),
    lay: geometry.getAttribute('soraLay'),
    uv: geometry.getAttribute('uv'),
  };
}

test('the outer forelocks narrow to a point across all four cuts', () => {
  for (let slot=0;slot<4;slot++) {
    const {point,lay,uv} = closeCut(slot);
    let tips = 0;
    for (let i=0;i<lay.count;i++) {
      const key = lay.getW(i);
      if (key<0 || key>=3.5 || key-Math.round(key)<.21) continue;
      if (uv.getY(i)!==1 || uv.getX(i)!==0) continue;
      // Each outer sweep ends with two facets. Measure the complete
      // support across both of them, before the material thins it.
      assert.equal(uv.getX(i+2),1);
      assert.equal(lay.getW(i+2),key);
      const a = point(i), b = point(i+2);
      const tip = a.clone().lerp(b,.5);
      if (tip.z<-.138 || Math.abs(tip.x+.3528)>.066) continue;
      assert.ok(a.distanceTo(b)<.0012);
      tips++;
    }
    assert.ok(tips>=40);
  }
});

test('individual hairs over the brow end in short, fine arcs', () => {
  for (let slot=0;slot<4;slot++) {
    const {point,lay,uv} = closeCut(slot);
    const centre = (i: number) => point(i).lerp(point(i+1),.5);
    const lengths: number[] = [], angles: number[] = [];
    for (let i=0;i<lay.count;i++) {
      if (lay.getW(i)<3.5 || lay.getW(i)>4 || uv.getX(i)!==1) continue;
      const tip = centre(i);
      if (tip.z>-.157 && Math.abs(tip.x+.3528)<.084 && tip.y<1.13) {
        const end = tip.sub(centre(i-2));
        assert.ok(point(i).distanceTo(point(i+1))<.000055);
        lengths.push(end.length());
        angles.push(end.angleTo(centre(i-2).sub(centre(i-4))));
      }
      i++;
    }
    assert.ok(lengths.length>=400);
    assert.ok(Math.max(...lengths)<.0125);
    const median = Math.floor(lengths.length/2);
    assert.ok(lengths.sort((a,b)=>a-b)[median]!<.006);
    assert.ok(angles.sort((a,b)=>a-b)[median]!<THREE.MathUtils.degToRad(11));
  }
});
