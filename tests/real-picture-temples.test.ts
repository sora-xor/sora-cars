import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { sweptHair } from '../src/game/three/real/car-driver';

test('the comb stays continuous between forehead and ear at both limits of head motion', () => {
  for (let cut=0; cut<4; cut++) {
    const g = sweptHair(!!(cut&1),!!(cut&2),true);
    const p = g.getAttribute('position'), uv = g.getAttribute('uv'), lay = g.getAttribute('soraLay');
    // Only count the continuous interior. A floating lock silhouetted
    // against the window must not mask a hole in the temple.
    const inside = Array.from(g.index!.array).filter(i => {
      const key = lay.getW(i);
      return key-Math.round(key) >= .32;
    });
    g.setIndex(inside);
    const rest = p.clone();
    const mesh = new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));
    for (const tilt of [-1,0,1]) {
      // Reproduce the tip lag in driver-look at the reaction limits.
      for (const i of new Set(inside)) {
        const z = rest.getZ(i);
        const bend = uv.getY(i)**2*(.28+.72*THREE.MathUtils.smoothstep(z,-.196,-.115));
        p.setXYZ(i,rest.getX(i)+tilt*.0032*bend,rest.getY(i)+tilt*.35*.0022*bend,z-tilt*.0022*bend);
      }
      g.computeBoundingSphere();
      for (const side of [-1,1]) for (const y of [1.07,1.08,1.09,1.10]) {
        const at = `cut ${cut}, side ${side}, height ${y}, tilt ${tilt}`;
        // From the front the comb should meet the cheek silhouette.
        for (const x of [.072,.075]) {
          const origin = new THREE.Vector3(-.3528+side*x,y,0);
          const ray = new THREE.Raycaster(origin,new THREE.Vector3(0,0,-1),.13,.166);
          assert.ok(ray.intersectObject(mesh).length,`gap above cheek at ${x}, ${at}`);
        }
        // Keep the lay close to the scalp in profile, clear of the ear.
        for (const z of [-.165,-.175]) {
          const origin = new THREE.Vector3(-.3528+side*.14,y,z);
          const ray = new THREE.Raycaster(origin,new THREE.Vector3(-side,0,0),.052,.066);
          assert.ok(ray.intersectObject(mesh).length,`loose sideburn at ${z}, ${at}`);
        }
      }
    }
    mesh.material.dispose();
    g.dispose();
  }
});

test('raised sideburn locks taper to individual points and turn in towards the cheek', () => {
  for (let cut=0; cut<4; cut++) {
    const g = sweptHair(!!(cut&1),!!(cut&2),true);
    const p = g.getAttribute('position'), uv = g.getAttribute('uv'), lay = g.getAttribute('soraLay');
    const tips = [0,0];
    for (let i=0; i<p.count; i++) {
      const key = lay.getW(i), layer = key-Math.round(key);
      if (layer<.21 || layer>=.32 || uv.getX(i)!==0 || uv.getY(i)!==1) continue;
      const a = new THREE.Vector3().fromBufferAttribute(p,i);
      if (a.y>1.067 || a.z<-.192 || a.z>-.147) continue;
      const b = new THREE.Vector3().fromBufferAttribute(p,i+2);
      assert.equal(uv.getX(i+2),1);
      assert.ok(a.distanceTo(b)<.0012);
      assert.ok(Math.abs(a.x+.3528)<.082);
      tips[a.x<-.3528 ? 0 : 1]++;
    }
    assert.ok(Math.min(...tips)>=10);
    g.dispose();
  }
});
