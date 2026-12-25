import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { BEACON_STRIDE } from '../src/game/three/period-city/far-lights';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder, WALL_PATTERN } from '../src/game/three/period-city/geometry';
import { nikkoCarver } from '../src/game/three/period-city/nikko-carver';

test('Hanaishi woodcarver fits its lot, with clear views of the sign, workshop and merchandise', () => {
  const b = new CityMeshBuilder(0, 0);
  b.print = [.3, 0, .63, .8]; b.animation = [.2, 1]; b.pattern = WALL_PATTERN.brick;
  nikkoCarver(b);
  assert.deepEqual(b.print, [.3, 0, .63, .8]);
  assert.deepEqual(b.animation, [.2, 1]);
  assert.equal(b.pattern, WALL_PATTERN.brick);
  assert.ok(b.triangles < 3200, `${b.triangles} triangles`);
  assert.equal(b.flora.length, 2 * FLORA_STRIDE);
  assert.equal(b.beacons.length, 2 * BEACON_STRIDE);
  const geometry = b.finish(), material = new MeshBasicMaterial();
  const meshes = [...geometry.values()].map(piece => new Mesh(piece, material));
  for (const piece of geometry.values()) {
    const { min, max } = piece.boundingBox!;
    assert.ok(min.x >= -9 && max.x <= 9 && min.z >= -1.4 && max.z <= 14 && min.y >= -2.201);
    assert.ok(piece.getAttribute('normal').array.every(Number.isFinite));
  }
  const hit = (eye: Vector3, target: Vector3) => {
    const first = new Raycaster(eye, target.sub(eye).normalize()).intersectObjects(meshes)[0];
    assert.ok(first?.object instanceof Mesh);
    return { piece: first.object.geometry, point: first.point };
  };
  // All three characters on the downhill marker, then the fascia as the car passes.
  for (const y of [4.62, 3.36, 2.10]) {
    const marker = hit(new Vector3(-39, 1.6, -11), new Vector3(-8.37, y, 1.2));
    assert.ok(marker.piece === geometry.get('sign') && marker.point.x < -8.3);
  }
  assert.ok(hit(new Vector3(-7, 1.5, -9), new Vector3(0, 3.35, .146)).piece === geometry.get('sign'));
  const blank = hit(new Vector3(-19, 1.5, 4.7), new Vector3(-7.35, 1.19, 4.7));
  assert.ok(blank.point.x < -7.5 && blank.point.y > 1.13);
  const bowl = hit(new Vector3(-10, 1.5, -7), new Vector3(-3.94, 1.03, 1.95));
  assert.ok(bowl.piece === geometry.get('metal') && bowl.point.z > 1.6 && bowl.point.z < 1.95);
  // A low viewpoint on the slope should see the soffit through the eaves.
  for (const z of [5, 10]) {
    const soffit = hit(new Vector3(-6.86, 7, z), new Vector3(-6.86, 10, z));
    assert.ok(soffit.piece === geometry.get('wall') && soffit.point.y > 8);
  }
  for (let i = 0; i < 4; i++) {
    const z = -1.2 + i * .355;
    const stair = hit(new Vector3(0, 1, z), new Vector3(0, -1, z));
    assert.ok(Math.abs(stair.point.y - (-.35 + .13 * i)) < .001);
  }
  for (const piece of geometry.values()) piece.dispose();
  material.dispose();
});
