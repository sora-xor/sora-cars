import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { irohaIncline } from '../src/game/three/period-city/iroha-incline';

test('The abandoned incline shows the old cut and recessed mouth from the lower road', () => {
  const b = new CityMeshBuilder(0, 0), summer = new CityMeshBuilder(0, 0);
  irohaIncline(b, false);
  irohaIncline(summer, true);
  assert.ok(b.flora.length > 60 * FLORA_STRIDE);
  assert.equal(summer.flora.length, b.flora.length);
  assert.notDeepEqual(summer.flora, b.flora);
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    assert.deepEqual(summer.flora.slice(i, i + 6), b.flora.slice(i, i + 6));
    assert.equal(summer.flora[i + 9], b.flora[i + 9]);
  }
  const geometry = b.finish(), material = new MeshBasicMaterial();
  const meshes = [...geometry.values()].map(piece => new Mesh(piece, material));
  for (const piece of geometry.values()) {
    const { min, max } = piece.boundingBox!;
    assert.ok(min.x >= -12 && max.x <= 12 && min.z >= 0 && max.z <= 55);
  }
  // Measure the grade on the bed between the two retaining walls.
  const heights = [4, 30].map(z => new Raycaster(new Vector3(0, 30, z), new Vector3(0, -1, 0))
    .intersectObjects(meshes)[0]!.point.y);
  const grade = (heights[1]! - heights[0]!) / 26;
  assert.ok(grade >= .25 && grade <= .5);

  // Viewing rays in the lot frame from a climbing approach. The rock on
  // the near shoulder must not hide either the masonry or the incline.
  for (const angle of [.42, .79]) for (const distance of [20, 35, 50]) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const eye = new Vector3(-distance * c + 14 * s, 1.2 - .055 * distance, -14 * c - distance * s);
    const hit = (y: number, z: number) => new Raycaster(eye, new Vector3(0, y, z).sub(eye).normalize()).intersectObjects(meshes)[0]!.point;
    assert.ok(hit(16.2, 34).z > 35, 'inside the arch at ' + distance);
    assert.ok(hit(18.2, 34).z < 34, 'projecting arch at ' + distance);
    assert.ok(hit(10.32, 26).z > 25.5, 'cut at ' + distance);
  }
  for (const piece of geometry.values()) piece.dispose();
  material.dispose();
});
