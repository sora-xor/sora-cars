import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { BEACON_STRIDE } from '../src/game/three/period-city/far-lights';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { nijoGate, nijoTurret } from '../src/game/three/period-city/nijo';

test('Nijō castle keeps a clear passage between the two gate lamps', () => {
  const b = new CityMeshBuilder(0,0);
  nijoGate(b);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const meshes = [...b.finish().values()].map(g => new Mesh(g,material));
  try {
    assert.equal(b.beacons.length,2*BEACON_STRIDE);
    assert.ok(b.beacons[0]! < -3 && b.beacons[BEACON_STRIDE]! > 3);
    const hit = (x: number, y: number) =>
      new Raycaster(new Vector3(x,y,-1),new Vector3(0,0,1)).intersectObjects(meshes)[0];
    for (const x of [-2.6,-1,0,1,2.6]) {
      for (const y of [.01,1,2.2,3.3,4.4]) assert.ok(!hit(x,y));
      for (let y=4.6;y<13.5;y+=.1) assert.ok(hit(x,y),'gap over the opening at '+y);
    }
    for (const s of [-1,1]) {
      for (const x of [3.4,4.2,9,11.5,13.2,15.96]) assert.ok(hit(x*s,1.23));
    }
  } finally {
    for (const mesh of meshes) mesh.geometry.dispose();
    material.dispose();
  }
});

test('both towers fit the rampart and the corner turret has two swept tiled eaves', () => {
  for (const draw of [nijoGate,nijoTurret]) {
    const gate = draw===nijoGate, b = new CityMeshBuilder(0,0);
    draw(b);
    const geometry = b.finish();
    try {
      assert.ok(b.triangles<4200);
      assert.ok(geometry.has('lamp') && geometry.has('floodlit'));
      for (const g of geometry.values()) {
        const p = g.getAttribute('position');
        assert.ok(p.array.every(Number.isFinite));
        for (let i=0; i<p.count; i++) {
          assert.ok(Math.abs(p.getX(i)) <= (gate ? 16 : 8));
          assert.ok(p.getZ(i)>=0 && p.getZ(i)<=(gate ? 11.4 : 16));
          assert.ok(p.getY(i)>=-.34 && p.getY(i)<16);
        }
      }
      const roof = geometry.get('roof')!.getAttribute('position');
      for (const [z,w] of gate ? [[0,13.32]] : [[.02,7.98],[1.61,6.39]]) {
        const lip = (x: number) => {
          let h=Infinity;
          for (let i=0; i<roof.count; i++) {
            if (Math.abs(roof.getX(i)-x)<.01 && Math.abs(roof.getZ(i)-z)<.01) h=Math.min(h,roof.getY(i));
          }
          assert.ok(Number.isFinite(h));
          return h;
        };
        assert.ok(lip(-w)>lip(0)+.65 && lip(w)>lip(0)+.65);
      }
    } finally { for (const mesh of geometry.values()) mesh.dispose(); }
  }
});
