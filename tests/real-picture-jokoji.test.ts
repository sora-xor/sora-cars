import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { BEACON_STRIDE } from '../src/game/three/period-city/far-lights';
import { CityMeshBuilder, WALL_PATTERN } from '../src/game/three/period-city/geometry';
import { jokoji } from '../src/game/three/period-city/jokoji';

test('the Jōkō-ji gateway opens onto the paper screens of the hall', () => {
  const b = new CityMeshBuilder(0,0);
  b.pattern = WALL_PATTERN.seams;
  const print = b.print, animation = b.animation;
  jokoji(b);
  assert.equal(b.print,print);
  assert.equal(b.animation,animation);
  assert.equal(b.pattern,WALL_PATTERN.seams);
  assert.equal(b.beacons.length,4*BEACON_STRIDE);
  assert.ok(b.triangles < 5200);

  const material = new MeshBasicMaterial({ side: DoubleSide });
  const pieces = [...b.finish()].map(([name, geometry]) => {
    const mesh = new Mesh(geometry,material);
    mesh.name = name;
    return mesh;
  });
  try {
    const hit = (x: number, y: number) =>
      new Raycaster(new Vector3(x,y,0),new Vector3(0,0,1)).intersectObjects(pieces)[0];
    for (const x of [-1.92,-.68,.68,1.92]) {
      assert.ok(hit(x,2.3)!.distance > 20, 'the walk through the gate must stay clear');
      assert.equal(hit(x,2.3)!.object.name,'lamp');
    }
    for (const x of [-5.74,-2.62,2.62,5.74])
      assert.ok(hit(x,2.3)!.distance < 7.3, 'gatepost');
    for (let y=5.92; y<9.95; y+=.1) assert.ok(hit(.17,y)!.distance < 12.4, 'gap in the gate roof at '+y);
    for (let y=8.95; y<15.8; y+=.1) assert.ok(hit(8.5,y), 'gap in the hall roof at '+y);
  } finally {
    for (const mesh of pieces) mesh.geometry.dispose();
    material.dispose();
  }
});

test('both sets of eaves fit the temple plot and rise towards the corners', () => {
  const b = new CityMeshBuilder(0,0);
  jokoji(b);
  const pieces = b.finish();
  let gate = 0, hall = 0;
  try {
    for (const geometry of pieces.values()) {
      const p = geometry.getAttribute('position');
      assert.ok(p.array.every(Number.isFinite));
      for (let i=0;i<p.count;i++) {
        if (p.getZ(i) < 16) {
          assert.ok(p.getZ(i) >= 4.8 && p.getZ(i) <= 12.4 && Math.abs(p.getX(i)) < 7.6);
          gate = Math.max(gate,p.getY(i));
        } else {
          assert.ok(p.getZ(i) >= 18.79 && p.getZ(i) <= 37.81 && Math.abs(p.getX(i)) < 14.61);
          hall = Math.max(hall,p.getY(i));
        }
      }
    }
    assert.ok(Math.abs(gate-10.45) < .01 && Math.abs(hall-16.4) < .01);
    const roof = pieces.get('roof')!.getAttribute('position');
    for (const [depth,width] of [[4.97,7.44],[18.94,14.46],[21.05,12.51]]) {
      const tile = (x: number) => {
        let h = -Infinity;
        for (let i=0; i<roof.count; i++)
          if (Math.abs(roof.getX(i)-x)<.01 && Math.abs(roof.getZ(i)-depth)<.01) h = Math.max(h,roof.getY(i));
        assert.ok(Number.isFinite(h));
        return h;
      };
      assert.ok(tile(-width) > tile(0)+.6 && tile(width) > tile(0)+.6);
    }
  } finally { for (const geometry of pieces.values()) geometry.dispose(); }
});
