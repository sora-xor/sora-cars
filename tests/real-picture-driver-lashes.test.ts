import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { ACTORS } from '../src/game/three/driver-actors';
import { dressDriver } from '../src/game/three/real/driver-seat';
import { fineLashes } from '../src/game/three/real/driver-strands';
import blink from '../src/game/three/real/ubuge.generated.json';

test('the secondary rows stay attached to the Blender follicles while the cast changes curl and reach', () => {
  const profiles = new Set<number>();
  for (const actor of Object.values(ACTORS)) {
    const geometry = fineLashes(actor);
    const p = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
    const roots = geometry.getAttribute('soraLash'), tangent = geometry.getAttribute('soraLay');
    const radius = geometry.getAttribute('soraRadius');
    const centre = (i:number)=>new THREE.Vector3().fromBufferAttribute(p,i)
      .lerp(new THREE.Vector3().fromBufferAttribute(p,i+1),.5);
    const counts = [0,0,0,0];
    let length = 0;
    assert.equal(p.count,108*18);
    assert.equal(geometry.index!.count,108*8*6);
    assert.ok(geometry.index!.array instanceof Uint16Array);
    for (const [k,row] of blink.fine.entries()) {
      const i=k*18, root=centre(i);
      const [kind, , ,dy,dz,arc,x,y,z]=row;
      const side=x!<0 ? 0 : 2;
      counts[side+kind!-6]!++;
      const anchor = new THREE.Vector3(x!,y!,z!).multiplyScalar(.000001)
        .add(new THREE.Vector3(-.3528,1.0858,0));
      assert.ok(root.distanceTo(anchor)<1.5e-7);
      for (let j=0;j<9;j++) {
        const at=i+j*2, lever=centre(at).sub(root);
        assert.equal(tangent.getW(at),kind!+.125);
        assert.equal(uv.getX(at),j/8);
        assert.ok(Math.abs(uv.getY(at)*1e6-dy!)<.001);
        assert.equal(roots.getZ(at),dz);
        assert.equal(roots.getW(at),arc);
        assert.ok(Math.abs(lever.y*1e6-roots.getX(at))<.75);
        assert.ok(Math.abs(lever.z*1e6-roots.getY(at))<.75);
        assert.equal(radius.getX(at),-radius.getX(at+1));
        if (!j) continue;
        assert.ok(Math.abs(radius.getX(at))<Math.abs(radius.getX(at-2)));
        assert.ok(lever.z>0);
        assert.ok(kind===6 ? lever.y>0 : lever.y<0);
        length+=centre(at).distanceTo(centre(at-2));
      }
    }
    assert.deepEqual(counts,[39,15,39,15]);
    profiles.add(length);
  }
  assert.equal(profiles.size,Object.keys(ACTORS).length);
});

test('the fine row shares the seat material and disappears outside the close cut and on guest swaps', () => {
  const group=new THREE.Group(), camera=new THREE.PerspectiveCamera();
  const seat=dressDriver(group,0,new THREE.Matrix4(),undefined,{value:1},()=>{},true);
  const head=group.getObjectByName('Manazashi') as THREE.LOD;
  const near=head.levels[0]!.object as THREE.Mesh;
  const view=(actor:number, distance:number)=>{
    seat.setDriver(actor);
    group.updateMatrixWorld();
    head.getWorldPosition(camera.position);
    camera.position.z+=distance;
    camera.updateMatrixWorld();
    const rows:THREE.Mesh[]=[];
    group.traverseVisible(o=>{
      if (o instanceof THREE.LOD) o.update(camera);
      if (o instanceof THREE.Mesh && o.name==='Driver fine lashes') rows.push(o);
    });
    return rows;
  };
  assert.equal(view(-1,.4).length,0);
  for (const actor of [ACTORS.ren,ACTORS.rei,ACTORS.aki]) {
    assert.equal(view(actor,1.12).length,0);
    const rows=view(actor,.4);
    assert.equal(rows.length,1);
    const row=rows[0]!;
    assert.equal(row.geometry,fineLashes(actor));
    assert.equal(row.material,(near.material as THREE.Material[])[1]);
    assert.ok(row.matrixWorld.equals(near.matrixWorld));
    assert.equal(view(-1,.4).length,0);
  }
});
