import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { ACTORS } from '../src/game/three/driver-actors';
import { driverStrands } from '../src/game/three/real/driver-strands';

test('the close sideburns join the swept hair and release individual tapered hairs above the ear', () => {
  for (const actor of Object.values(ACTORS)) {
    const cut = driverStrands(0,actor);
    const g = (cut.levels[0]!.object as THREE.Mesh).geometry;
    const p = g.getAttribute('position'), lay = g.getAttribute('soraLay');
    const uv = g.getAttribute('uv'), radius = g.getAttribute('soraRadius');
    const travel = g.getAttribute('soraTravel');
    const centre = (i:number)=>new THREE.Vector3().fromBufferAttribute(p,i)
      .lerp(new THREE.Vector3().fromBufferAttribute(p,i+1),.5);
    const backing = (i:number)=>lay.getW(i)>1.32 && lay.getW(i)<1.41;
    const panels:number[]=[];
    for (let j=0; j<g.groups[0]!.count; j+=3) {
      const a=g.index!.getX(j);
      if (backing(a)) panels.push(a,g.index!.getX(j+1),g.index!.getX(j+2));
    }
    const shell=new THREE.BufferGeometry().setAttribute('position',p).setIndex(panels);
    const mesh=new THREE.Mesh(shell,new THREE.MeshBasicMaterial());
    for (const side of [-1,1]) {
      // Sight across the thin area between the rear bank and the
      // frontmost lock. A single stray hair cannot cover this gap.
      for (const y of [1.081,1.091,1.101]) for (const z of [-.15,-.16,-.17]) {
        const ray=new THREE.Raycaster(new THREE.Vector3(-.3528+side*.14,y,z),
          new THREE.Vector3(-side,0,0),0,.082);
        assert.ok(ray.intersectObject(mesh).length,`exposed temple on ${actor} at ${side}, ${y}, ${z}`);
      }
      let count=0;
      const heights=new Set<number>();
      for (let i=0;i<p.count;i++) {
        if (lay.getW(i)!==3.875 || uv.getX(i)!==0 || radius.getX(i)>0) continue;
        const root=centre(i);
        if ((root.x+.3528)*side<.046) continue;
        let prev=root;
        for (let k=i+2; ; k+=2) {
          const next=centre(k);
          assert.equal(lay.getW(k),3.875);
          assert.equal(radius.getX(k),-radius.getX(k+1));
          assert.ok(Math.abs(radius.getX(k))<Math.abs(radius.getX(k-2)));
          assert.ok(travel.getX(k)>travel.getX(k-2) && travel.getX(k)<=1);
          assert.ok(next.y<prev.y && side*(next.x+.3528)>.049);
          if (uv.getX(k)===1) {
            heights.add(Math.round(1000*next.y));
            break;
          }
          prev=next;
        }
        count++;
      }
      assert.ok(count>=56 && heights.size>18,`sparse or blunt ends on ${actor}, side ${side}`);
    }
  }
});
