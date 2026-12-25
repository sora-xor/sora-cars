import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { BEACON_STRIDE } from '../src/game/three/period-city/far-lights';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { nishiGate } from '../src/game/three/period-city/nishi-gates';

test('both Nishi Honganji gates meet the wall and leave a continuous path through the centre', () => {
  for (const small of [false,true]) {
    const b = new CityMeshBuilder(0,0);
    const animation = b.animation, print = b.print;
    nishiGate(b,small);
    assert.equal(b.animation,animation);
    assert.equal(b.print,print);
    assert.ok(b.triangles < 4500);
    const material = new MeshBasicMaterial({ side:DoubleSide });
    const pieces = [...b.finish().values()].map(geometry=>new Mesh(geometry,material));
    try {
      const span = small ? 11.35 : 15.2, depth = small ? 14 : 16;
      const peak = small ? 13.25 : 16.35;
      let height = 0;
      for (const {geometry} of pieces) {
        const position = geometry.getAttribute('position');
        assert.ok(position.array.every(Number.isFinite));
        geometry.computeBoundingBox();
        const {min,max} = geometry.boundingBox!;
        assert.ok(min.x >= -span && max.x <= span && min.z >= 0 && max.z <= depth);
        height = Math.max(height,max.y);
      }
      assert.ok(Math.abs(height-peak) < .001);
      const hit = (x: number,y: number) =>
        new Raycaster(new Vector3(x,y,-1),new Vector3(0,0,1)).intersectObjects(pieces)[0];
      const opening = small ? 1.97 : 2.5;
      for (const x of [-opening,0,opening]) {
        for (const y of [1.1,2.2,3.9,4.45]) assert.equal(hit(x,y),undefined);
        for (let y=small ? 4.7 : 6.3; y<peak-.64; y+=.12)
          assert.ok(hit(x,y),'sky through the roof at '+[small,x,y]);
      }
      const outer = small ? 7.6 : 9.25;
      for (const x of [-outer,outer]) assert.ok(hit(x,2),'wall post');
      const tread = (z: number) =>
        new Raycaster(new Vector3(0,2,z),new Vector3(0,-1,0)).intersectObjects(pieces)[0]!.point.y;
      const steps = small ? 5 : 6;
      for (let i=0; i<steps; i++) {
        const z = .21+.42*i;
        assert.ok(Math.abs(tread(z)-.16*(i+1))<.001);
        assert.ok(Math.abs(tread(z)-tread(depth-z))<.001);
      }
      assert.ok(Math.abs(tread(depth/2)-steps*.16)<.001);
    } finally {
      for (const piece of pieces) piece.geometry.dispose();
      material.dispose();
    }
  }
});

test('the hanging lights follow the gate frame and the eave corners rise clear of the central bays', () => {
  for (const small of [false,true]) {
    const b = new CityMeshBuilder(120,-60);
    b.frame(170,12,-80,Math.PI/2);
    nishiGate(b,small);
    assert.equal(b.beacons.length,4*BEACON_STRIDE);
    const offsets: number[] = [];
    for (let i=0; i<b.beacons.length; i+=BEACON_STRIDE) {
      const [x,y,z] = b.beacons.slice(i,i+3);
      assert.ok(x>52 && x<56 && y>15 && y<20);
      offsets.push(Math.round((z+20)*100));
    }
    const a = small ? 887 : 1052, c = small ? 515 : 630;
    assert.deepEqual(offsets.sort((a,b)=>a-b),[-a,-c,c,a]);
    const meshes = b.finish();
    try {
      const p = meshes.get('roof')!.getAttribute('position');
      let front = Infinity, left = Infinity, right = Infinity;
      for (let i=0; i<p.count; i++) {
        const x = -(p.getZ(i)+20), z = p.getX(i)-50, y = p.getY(i);
        if (Math.abs(z-(small ? .76 : .75))>.01) continue;
        if (Math.abs(x)<.01) front = Math.min(front,y);
        if (x<-(small ? 11 : 14.9)) left = Math.min(left,y);
        if (x>(small ? 11 : 14.9)) right = Math.min(right,y);
      }
      assert.ok(Number.isFinite(left) && Number.isFinite(right));
      assert.ok(left>front+.68 && right>front+.68);
    } finally { for (const mesh of meshes.values()) mesh.dispose(); }
  }
});
