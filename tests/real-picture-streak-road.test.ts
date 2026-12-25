import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import * as THREE from 'three';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { carLayerInputs } from '../src/game/three/real/car-layer';
import { STREAK_ROWS } from '../src/game/three/real/streak-road';
import { TailStreaks } from '../src/game/three/tail-streaks';

// A crest across the lane, two different grades and a small crossfall.
const roadY = (x: number, z: number) => .023 * x - .087 * Math.abs(z + 4);

function fixture(t: TestContext) {
  const old = getPicture(), level = carLayerInputs.lampLevel;
  setPicture('real');
  carLayerInputs.lampLevel = 1;
  const tracks = new TailStreaks(4);
  const geometry = new THREE.PlaneGeometry(18, 36, 1, 18).rotateX(-Math.PI / 2);
  const points = geometry.getAttribute('position');
  for (let i = 0; i < points.count; i++) points.setY(i, roadY(points.getX(i), points.getZ(i)));
  const surface = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  const group = new THREE.Group();
  group.position.y = roadY(0, 0) + .003;
  const car = { group, setAppearance() {}, setOpacity() {}, animate() {} };
  const camera = new THREE.Vector3(2.5, 1, -12);
  t.after(() => {
    tracks.dispose(); geometry.dispose(); surface.material.dispose();
    setPicture(old); carLayerInputs.lampLevel = level;
  });
  return { tracks, surface, car, camera };
}

test('both edges of each light follow the road mesh through a crest and crossfall', t => {
  const { tracks, surface, car, camera } = fixture(t);
  tracks.setRoad(surface);
  const { mesh } = tracks, { geometry } = mesh;
  const position = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
  assert.equal(position.count, STREAK_ROWS * 2);
  const matrix = new THREE.Matrix4(), p = new THREE.Vector3();
  for (const direction of [-1, 1]) {
    camera.z = direction * 12;
    tracks.update([car], 1, camera);
    assert.equal(mesh.count, 2);
    for (let i = 0; i < 2; ++i) {
      mesh.getMatrixAt(i, matrix);
      assert.equal(geometry.getAttribute('streakTravel').getZ(i), STREAK_ROWS);
      for (let v = 0; v < position.count; v++) {
        p.fromBufferAttribute(position, v).applyMatrix4(matrix);
        const row = Math.round(uv.getY(v) * (STREAK_ROWS - 1));
        const heights = geometry.getAttribute('streakRoad' + (row >> 1));
        const shift = heights.getComponent(i, 2 * (row % 2) + uv.getX(v));
        const clearance = p.y + shift - roadY(p.x, p.z);
        assert.ok(clearance > .01 && clearance < .02, `row ${row} is ${clearance} m above the asphalt`);
      }
    }
  }
});

test('a reflection that leaves the asphalt cannot light a second road across a gap', t => {
  const { tracks, surface, car, camera } = fixture(t);
  const nextLeg = surface.clone();
  surface.scale.z = .25;
  nextLeg.position.z = -11;
  nextLeg.scale.z = .2;
  surface.add(nextLeg);
  nextLeg.position.z /= surface.scale.z;
  nextLeg.scale.z /= surface.scale.z;
  tracks.setRoad(surface);
  tracks.update([car], 1, camera);
  const travel = tracks.mesh.geometry.getAttribute('streakTravel');
  const vertices = tracks.mesh.geometry.getAttribute('position');
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < 2; ++i) {
    const stop = travel.getZ(i);
    assert.ok(stop > 1 && stop < STREAK_ROWS - 1, `reflection reaches row ${stop}`);
    // The last edge to leave the first road crosses its lip at z = -4.5.
    // Four bisections put that crossing within half of a sixteenth of a row.
    tracks.mesh.getMatrixAt(i, matrix);
    const lip = new THREE.Vector3();
    let expected = 0;
    for (const v of [0, 1]) {
      const end = lip.fromBufferAttribute(vertices, v).applyMatrix4(matrix).z;
      const start = lip.fromBufferAttribute(vertices, vertices.count - 2 + v).applyMatrix4(matrix).z;
      expected = Math.max(expected, (start + 4.5) / (start - end) * (STREAK_ROWS - 1));
    }
    assert.ok(Math.abs(stop - expected) <= 1 / 32, `verge at row ${stop} vs ${expected}`);
  }
  // A course change reuses the instances with a new surface.
  surface.remove(nextLeg);
  surface.scale.z = 1;
  tracks.setRoad(surface);
  tracks.update([car], 1, camera);
  assert.equal(travel.getZ(0), STREAK_ROWS);
});
