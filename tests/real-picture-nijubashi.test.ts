import assert from 'node:assert/strict';
import test from 'node:test';
import { BEACON_STRIDE } from '../src/game/three/period-city/far-lights';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { MOAT, moatWidth } from '../src/game/three/period-city/layout';
import { palaceBridge } from '../src/game/three/period-city/nijubashi';

test('the stone bridge keeps two open vaults above the high water of Uchibori', () => {
  for (const wall of [MOAT.water + moatWidth(4060), MOAT.water + 6, MOAT.water + 48]) {
    const b = new CityMeshBuilder(0,0);
    palaceBridge(b,wall);
    const meshes = b.finish(), arches = [false,false];
    let springing = false;
    assert.ok(b.triangles < 4500);
    assert.deepEqual([...meshes.keys()].sort(),['granite','lamp','metal']);
    for (const [key,mesh] of meshes) {
      const p = mesh.getAttribute('position'), normal = mesh.getAttribute('normal');
      assert.ok(p.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
      for (let i=0; i<p.count; i++) {
        const t = (p.getZ(i) - MOAT.bank)/(wall - MOAT.bank);
        assert.ok(Math.abs(p.getX(i)) < 4 && t >= -.0001 && t <= 1.0001);
        if (key !== 'granite') continue;
        const y = p.getY(i) - .05; // the road-edge frame sits 5 cm below grade
        if (y < -.82) springing = true;
        if (Math.abs(t-.28)<.075 || Math.abs(t-.72)<.075) {
          assert.ok(y > .1, 'leave the central span over the water open');
          if (normal.getY(i) < -.5) arches[t < .5 ? 0 : 1] = true;
        }
      }
      mesh.dispose();
    }
    assert.ok(springing && arches.every(Boolean));
  }
});

test('three pairs of palace lamps follow the crowned deck in the chunk frame', () => {
  const b = new CityMeshBuilder(500,600);
  b.frame(510,3,590,Math.PI/2);
  palaceBridge(b,MOAT.water + moatWidth(4060));
  assert.equal(b.beacons.length,6*BEACON_STRIDE);
  for (let i=0; i<b.beacons.length; i+=2*BEACON_STRIDE) {
    const [x,y,z] = b.beacons.slice(i,i+3), partner = i + BEACON_STRIDE;
    assert.equal(x,b.beacons[partner]);
    assert.equal(y,b.beacons[partner+1]);
    assert.ok(Math.abs(z+b.beacons[partner+2]+20)<.001);
    assert.ok(z > -7 && b.beacons[partner+2] < -13);
    if (i > 0) assert.ok(x > b.beacons[i-2*BEACON_STRIDE]);
  }
  assert.ok(b.beacons[1+2*BEACON_STRIDE] > b.beacons[1]+.8);
});
