import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { BEACON_STRIDE } from '../src/game/three/period-city/far-lights';
import { CityMeshBuilder, WALL_PATTERN } from '../src/game/three/period-city/geometry';
import { kikusui } from '../src/game/three/period-city/kikusui';

test('Kikusui faces the Shijō approach with a cut entrance below its projecting bay', () => {
  const b = new CityMeshBuilder(0,0);
  b.pattern = WALL_PATTERN.seams;
  const { print, animation, window } = b;
  kikusui(b);
  assert.equal(b.print,print);
  assert.equal(b.animation,animation);
  assert.equal(b.window,window);
  assert.equal(b.pattern,WALL_PATTERN.seams);
  assert.equal(b.beacons.length,2*BEACON_STRIDE);
  const material = new MeshBasicMaterial();
  const pieces = [...b.finish()].map(([name, geometry]) => {
    const mesh = new Mesh(geometry,material);
    mesh.name = name;
    return mesh;
  });
  try {
    const ray = (x: number, y: number, z: number, dx: number, dz: number) =>
      new Raycaster(new Vector3(x,y,z),new Vector3(dx,0,dz).normalize()).intersectObjects(pieces)[0]!;
    const entrance = ray(17,1.65,-7,-1,1), sign = ray(17,3.95,-7,-1,1);
    assert.equal(entrance.object.name,'glass');
    assert.equal(sign.object.name,'lamp');
    assert.ok(sign.distance < entrance.distance);
    assert.ok(ray(17,6.08,-7,-1,1).distance < entrance.distance-1);
    // The dining rooms wrap from the river side onto the street.
    for (const y of [6.08,9.85,13.62]) {
      assert.equal(ray(17,y,6.68,-1,0).object.name,'glass');
      assert.equal(ray(2.79,y,-7,0,1).object.name,'glass');
    }
  } finally {
    for (const mesh of pieces) mesh.geometry.dispose();
    material.dispose();
  }
});

test('the seasonal terrace stays inside its plot and lights up only in summer', () => {
  for (const summer of [false,true]) {
    const b = new CityMeshBuilder(0,0);
    kikusui(b,summer);
    assert.ok(b.triangles < 4600);
    const geometry = b.finish();
    try {
      for (const mesh of geometry.values()) {
        const pos = mesh.getAttribute('position');
        assert.ok(pos.array.every(Number.isFinite));
        mesh.computeBoundingBox();
        const { min, max } = mesh.boundingBox!;
        assert.ok(min.x>=-10.5 && max.x<=10.5);
        assert.ok(min.y>=-1 && max.y<=20);
        assert.ok(min.z>=-1.4 && max.z<=21.5);
      }
      assert.equal(geometry.get('lamp')!.boundingBox!.max.y>19,summer);
      assert.equal(geometry.get('floodlit')!.boundingBox!.max.y>18,summer);
    } finally { for (const mesh of geometry.values()) mesh.dispose(); }
  }
});
