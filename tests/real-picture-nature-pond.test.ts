import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { planPondEdges, PondEdges, POND_STRIDE, waterTriangles } from '../src/game/three/real/nature-pond';
import { updateRealWater, waterOptions } from '../src/game/three/real/nature-water';

/** A pond 40 x 20 m at y 1, as two strips of water (two cells' meshes) meeting along x = 20. */
function pond(): Float32Array {
  const quad = (x0: number, x1: number) => [x0, 1, 0, x1, 1, 0, x1, 1, 20, x0, 1, 0, x1, 1, 20, x0, 1, 20];
  return new Float32Array([...quad(0, 20), ...quad(20, 40)]);
}
const items = (list: Float32Array) => Array.from({ length: list.length / POND_STRIDE }, (_, i) => ({ x: list[i * POND_STRIDE]!, y: list[i * POND_STRIDE + 1]!, z: list[i * POND_STRIDE + 2]!, size: list[i * POND_STRIDE + 4]! }));
const shore = (p: { x: number; z: number }) => Math.min(p.x, 40 - p.x, p.z, 20 - p.z);

test('pond edges: reeds stand in the shallows and lily pads float near the shore, none mid-water or along a seam between cells (round 27)', () => {
  const { pads, reeds } = planPondEdges(pond(), true);
  const p = items(pads), r = items(reeds);
  assert.ok(p.length > 20 && r.length > 20, `${p.length} pads, ${r.length} reeds`);
  // In the water, at its level (the pads just on it), near the shore.
  for (const pad of p) { assert.ok(shore(pad) > 0 && shore(pad) < 4.6, `pad ${shore(pad).toFixed(2)} m out`); assert.ok(Math.abs(pad.y - 1.015) < 1e-4); assert.ok(pad.size >= .2 && pad.size <= .42); }
  for (const reed of r) { assert.ok(shore(reed) > -.5 && shore(reed) < 1.2, `reed ${shore(reed).toFixed(2)} m out`); assert.ok(reed.size >= 1.1 && reed.size <= 1.9); }
  // The seam at x = 20 is no shore: nothing grows along it away from the real edges.
  const seam = [...p, ...r].filter(item => Math.abs(item.x - 20) < 1 && item.z > 5 && item.z < 15);
  assert.equal(seam.length, 0, 'nothing on the seam');
  // In clumps along part of the shore, not a hedge round all of it.
  const bins = new Set(r.map(reed => Math.round((reed.x + reed.z) / 3)));
  assert.ok(bins.size < 20, 'reeds in clumps');
  // Deterministic.
  assert.deepEqual(planPondEdges(pond(), true).pads, pads);
});

test('pond edges: the water is found under the city by its material, in world space', () => {
  const water = new THREE.MeshStandardMaterial(), other = new THREE.MeshStandardMaterial();
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 0, 1], 3));
  const root = new THREE.Group(), cell = new THREE.Group();
  cell.position.set(100, 2, 0);
  cell.add(new THREE.Mesh(geometry, water), new THREE.Mesh(geometry, other));
  root.add(cell);
  assert.deepEqual(Array.from(waterTriangles(root, water)), [100, 2, 0, 101, 2, 0, 101, 2, 1]);
});

test('pond edges are culled by their own bounds: a pond streamed in far from the camera draws nothing (round 27)', () => {
  // A pond 1 km east; the camera at the origin looking north (-z), then east at it.
  const far = pond().map((v, i) => i % 3 === 0 ? v + 1000 : v);
  const edges = new PondEdges();
  edges.build(planPondEdges(far, true));
  const meshes = edges.group.children as THREE.InstancedMesh[];
  assert.equal(meshes.length, 2);
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, .1, 3000), frustum = new THREE.Frustum();
  const sees = (mesh: THREE.InstancedMesh) => {
    camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    return frustum.intersectsObject(mesh);
  };
  for (const mesh of meshes) {
    assert.ok(mesh.count > 0 && mesh.frustumCulled, `${mesh.name}: ${mesh.count}, culled ${mesh.frustumCulled}`);
    camera.lookAt(0, 0, -1); assert.equal(sees(mesh), false, `${mesh.name} out of view`);
    camera.lookAt(1, 0, 0); assert.equal(sees(mesh), true, `${mesh.name} in view`);
  }
  // Planted anew with nothing: nothing in view either.
  edges.build({ pads: new Float32Array(0), reeds: new Float32Array(0) });
  for (const mesh of meshes) { camera.lookAt(1, 0, 0); assert.equal(sees(mesh), false); }
});

test('water: still autumn air, so a pond mirrors its banks rather than a grey sheet (round 27)', () => {
  updateRealWater();
  assert.ok(waterOptions.waterWind! < .6, 'a calm surface by default');
});
