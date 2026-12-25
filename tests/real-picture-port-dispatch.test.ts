import assert from 'node:assert/strict';
import test from 'node:test';
import { setPicture } from '../src/game/three/graphics';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import type { PeriodLot } from '../src/game/three/period-city/layout';
import { signIndex, signPrint } from '../src/game/three/period-city/signs';

test('dispatch offices fit the apron and display the Sanei name on the approach side of the low office', () => {
  setPicture('real');
  try {
    for (const side of [-1, 1] as const) for (const storeys of [1, 2]) for (const width of [10, 19]) {
      const lot: PeriodLot = {
        id: 'dispatch', seed: 222, district: 'freight-yard', typology: 'port-office', row: 1, side, storeys,
        width, depth: 8, clearance: 4, p: 3300, x: 0, z: 0, yaw: 0, base: 0, rise: 0,
        footprint: { x: 0, z: 4, yaw: 0, halfX: width / 2, halfZ: 4 },
      };
      const b = new CityMeshBuilder(0, 0);
      buildLot(b, lot, []);
      const parts = b.finish();
      assert.ok(parts.has('lamp') && b.wallLamps.length > 0);
      assert.equal(parts.has('sign'), storeys === 1);
      for (const [key, geometry] of parts) {
        const p = geometry.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          assert.ok(Math.abs(p.getX(i)) <= width / 2 + .03 && p.getZ(i) >= -1.5 && p.getZ(i) <= lot.depth);
        }
        if (key === 'sign') {
          const normal = geometry.getAttribute('normal'), uv = geometry.getAttribute('uv');
          const [u0, v0, u1, v1] = signPrint('board', signIndex('board', '三栄海運'));
          assert.equal(p.count, 8);
          for (let i = 0; i < p.count; i++) {
            assert.equal(i < 4 ? -normal.getZ(i) : side * normal.getX(i), 1);
            assert.ok(uv.getX(i) >= u0 - 1e-6 && uv.getX(i) <= u1 + 1e-6);
            assert.ok(uv.getY(i) >= v0 - 1e-6 && uv.getY(i) <= v1 + 1e-6);
          }
        }
        geometry.dispose();
      }
    }
  } finally { setPicture('pixel'); }
});
