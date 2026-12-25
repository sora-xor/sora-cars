import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { todaiji } from '../src/game/three/period-city/todaiji';

test('Great Buddha Hall stays in its lot with two swept eaves and a gilded pair above the ridge', () => {
  const b = new CityMeshBuilder(0, 0);
  b.animation = [.7, 2];
  todaiji(b);
  assert.deepEqual(b.animation, [.7, 2]);
  assert.ok(b.triangles <= 8500, `${b.triangles} triangles`);
  const batches = b.finish();
  try {
    for (const geometry of batches.values()) {
      const { min, max } = geometry.boundingBox!;
      assert.ok(min.x >= -31 && max.x <= 31 && min.z >= 0 && max.z <= 56);
      assert.ok(min.y >= 0 && max.y <= 49);
      assert.ok(geometry.getAttribute('position').array.every(Number.isFinite));
    }
    const metal = batches.get('metal')!.getAttribute('position');
    const tips = new Set<number>();
    for (let i = 0; i < metal.count; i++) {
      if (metal.getY(i) === 49 && Math.abs(metal.getX(i)) > 19) tips.add(Math.sign(metal.getX(i)));
    }
    assert.deepEqual(tips, new Set([-1, 1]));
    const tiles = batches.get('roof')!.getAttribute('position');
    // Measure the outer lips at the rear, clear of the projecting front gable.
    for (const z of [55.95, 54.45]) {
      let centre = 0, left = 0, right = 0;
      for (let i = 0; i < tiles.count; i++) {
        if (Math.abs(tiles.getZ(i) - z) > .01) continue;
        const x = tiles.getX(i), y = tiles.getY(i);
        if (Math.abs(x) < 1) centre = Math.max(centre, y);
        if (x < -28) left = Math.max(left, y);
        if (x > 28) right = Math.max(right, y);
      }
      assert.ok(centre > 13 && left > centre + 1.5 && right === left);
    }
  } finally {
    for (const geometry of batches.values()) geometry.dispose();
  }
});

test('the entrance, viewing window and side screens remain visible from car height', () => {
  const b = new CityMeshBuilder(0, 0);
  todaiji(b);
  const batches = b.finish(), material = new MeshBasicMaterial();
  const meshes = Array.from(batches, ([key, geometry]) => {
    const mesh = new Mesh(geometry, material);
    mesh.name = key;
    return mesh;
  });
  function visible(origin: Vector3, target: Vector3): void {
    const ray = new Raycaster(origin, target.sub(origin).normalize());
    assert.equal(ray.intersectObjects(meshes)[0]?.object.name, 'lamp');
  }
  try {
    const uv = batches.get('lamp')!.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) assert.equal(uv.getY(i), 3);
    const front = new Vector3(0, 1.5, -100);
    visible(front, new Vector3(.76, 5.9, 5.39));
    visible(front, new Vector3(.76, 17, 2.48));
    for (const side of [-1, 1]) {
      const origin = new Vector3(side * 110, 1.5, 25.86);
      visible(origin, new Vector3(side * 23, 23.1, 25.86));
      visible(origin, new Vector3(side * 26, 11.2, 25.86));
    }
  } finally {
    material.dispose();
    for (const geometry of batches.values()) geometry.dispose();
  }
});
