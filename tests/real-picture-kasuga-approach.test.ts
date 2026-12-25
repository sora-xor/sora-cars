import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { BEACON_STRIDE } from '../src/game/three/period-city/far-lights';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { kasugaApproach } from '../src/game/three/period-city/kasuga-approach';

test('the Kasuga gates frame a continuous, rising walk with a straight outer lintel', () => {
  const b = new CityMeshBuilder(0, 0);
  kasugaApproach(b, false);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const meshes = [...b.finish().values()].map(g => new Mesh(g, material));
  try {
    assert.ok(b.triangles <= 6500);
    for (const mesh of meshes) {
      const p = mesh.geometry.getAttribute('position');
      assert.ok(p.array.every(Number.isFinite));
      for (let i = 0; i < p.count; i++) {
        assert.ok(Math.abs(p.getX(i)) <= (p.getY(i) < 8 ? 6.9 : 7.5));
        assert.ok(p.getY(i) >= -.36 && p.getY(i) <= 10.4);
        assert.ok(p.getZ(i) >= -3 && p.getZ(i) <= 36);
      }
    }
    const forward = (x: number, y: number) =>
      new Raycaster(new Vector3(x, y, -4), new Vector3(0, 0, 1)).intersectObjects(meshes);
    const below = (x: number, z: number) =>
      new Raycaster(new Vector3(x, 11, z), new Vector3(0, -1, 0)).intersectObjects(meshes)[0].point.y;
    for (const x of [-2.2, 0, 2.2]) {
      for (const y of [1.4, 2.4, 4.8]) assert.equal(forward(x, y).length, 0);
      const gates = forward(x, 7.1);
      assert.ok(gates.some(hit => Math.abs(hit.point.z) < .5));
      assert.ok(gates.some(hit => Math.abs(hit.point.z - 32) < .5));
      assert.ok(below(x, 30) > below(x, 16) && below(x, 16) > below(x, 3));
    }
    const ridge = below(0, 0);
    assert.ok(ridge > 9);
    for (const x of [-7, -4.43, 4.43, 7]) assert.equal(below(x, 0), ridge);
  } finally {
    for (const mesh of meshes) mesh.geometry.dispose();
    material.dispose();
  }
});

test('both lantern rows follow the lot frame, glow in daylight and keep their positions across seasons', () => {
  const build = (summer: boolean) => {
    const b = new CityMeshBuilder(113, -229);
    b.frame(120, 11, -220, Math.PI / 2);
    b.animation = [.37, 1];
    kasugaApproach(b, summer);
    assert.deepEqual(b.animation, [.37, 1]);
    const geometry = b.finish();
    try {
      const lamp = geometry.get('lamp')!, p = lamp.getAttribute('position'), uv = lamp.getAttribute('uv');
      for (let j = 0; j < uv.count; j++) assert.equal(uv.getY(j), 3);
      // Undo the quarter turn and the frame's translation to compare the rows in local metres.
      const rows: number[][] = [[], []];
      for (let j = 0; j < b.beacons.length; j += BEACON_STRIDE) {
        const [bx, by, bz] = b.beacons.slice(j, j + 3);
        const x = 9 - bz, z = bx - 7;
        assert.ok(Math.abs(x) >= 3 && Math.abs(x) < 6.9);
        rows[x > 0 ? 1 : 0].push(z);
        let lit = false;
        for (let i = 0; i < p.count; i++) {
          if (Math.hypot(p.getX(i) - bx, p.getY(i) - by, p.getZ(i) - bz) < .52) lit = true;
        }
        assert.ok(lit, 'each beacon must sit inside a modelled firebox');
      }
      assert.deepEqual(rows[0], rows[1]);
      assert.ok(rows[0].length >= 12 && Math.min(...rows[0]) < 0 && Math.max(...rows[0]) > 32);
      for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
        assert.equal(b.flora[i], FLORA_KIND.bush);
        assert.ok(Math.abs(9 - b.flora[i + 3]) > 4);
      }
      return b;
    } finally {
      for (const g of geometry.values()) g.dispose();
    }
  };
  const summer = build(true), autumn = build(false);
  assert.deepEqual(summer.beacons, autumn.beacons);
  assert.notDeepEqual(summer.flora, autumn.flora);
});
