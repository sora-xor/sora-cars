import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { castleGate } from '../src/game/three/period-city/aizu-gate';
import { BEACON_STRIDE } from '../src/game/three/period-city/far-lights';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';

test('the Aizu gate spans the crest with an open foot passage beneath the upper floor', () => {
  const b = new CityMeshBuilder(0,0);
  castleGate(b);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const meshes = [...b.finish().values()].map(g => new Mesh(g, material));
  try {
    assert.ok(b.triangles < 5200, 'keep the gate in the existing city batches');
    for (const { geometry } of meshes) {
      const positions = geometry.getAttribute('position');
      for (let i=0; i<positions.count; i++) {
        assert.ok(Math.abs(positions.getX(i)) <= 16);
        assert.ok(positions.getZ(i) >= 0 && positions.getZ(i) <= 9);
        assert.ok(positions.getY(i) < 11 && positions.getY(i) >= -.42);
      }
    }
    const ray = new Raycaster(), into = new Vector3(0,0,1);
    function solid(x: number, y: number) {
      ray.set(new Vector3(x,y,-1),into);
      return ray.intersectObjects(meshes).length > 0;
    }
    for (const x of [-2.5,0,2.5]) {
      assert.ok(!solid(x,1.7) && !solid(x,3.85));
      assert.ok(solid(x,4.5) && solid(x,6));
    }
    for (const x of [-15.7,-11,-6,-3,3,6,11,15.7]) assert.ok(solid(x,2.1));
  } finally {
    for (const mesh of meshes) mesh.geometry.dispose();
    material.dispose();
  }
});

test('the wing and portal lamps flank the entrance and follow the city chunk origin', () => {
  const b = new CityMeshBuilder(120,50);
  b.frame(134,6,70,Math.PI/2);
  castleGate(b);
  assert.equal(b.beacons.length,4*BEACON_STRIDE);
  const offsets: number[] = [];
  for (let i=0; i<b.beacons.length; i+=BEACON_STRIDE) {
    const [x,y,z] = b.beacons.slice(i,i+3);
    assert.ok(x>14 && x<15 && y>8 && y<10);
    offsets.push(Math.round((20-z)*100));
  }
  assert.deepEqual(offsets.sort((a,c) => a-c),[-1480,-404,404,1480]);
});
