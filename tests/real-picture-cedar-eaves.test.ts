import assert from 'node:assert/strict';
import test from 'node:test';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { innRailing } from '../src/game/three/period-city/cedar-eaves';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { eave } from '../src/game/three/period-city/town-eaves';
import type { PeriodLot } from '../src/game/three/period-city/layout';

test('timber eaves have exposed rafters below the lining and a rail to carry each row of lanterns', t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  for (const [edge, cord] of [[-1.6, -1.27], [-1.73, -1.33], [-1.51, -1.01]] as const) {
    const make = (picture: Picture) => {
      setPicture(picture);
      const b = new CityMeshBuilder(0, 0);
      const original = b.print;
      eave(b, 15, 3, edge, true, 0, true);
      assert.equal(b.print, original);
      assert.ok(b.triangles < 400);
      const geometry = b.finish();
      for (const mesh of geometry.values()) {
        t.after(() => mesh.dispose());
        const { min, max } = mesh.boundingBox!;
        assert.ok(min.z >= edge - .061 && max.z <= 0 && min.y >= 2.779);
      }
      assert.deepEqual([...geometry.keys()].sort(), ['lamp', 'metal', 'painted', 'roof']);
      return geometry;
    };
    const real = make('real'), pixel = make('pixel'), clean = make('clean');
    for (const [key, mesh] of pixel) {
      assert.deepEqual(mesh.getAttribute('position').array, clean.get(key)!.getAttribute('position').array);
    }
    const trim = real.get('metal')!.getAttribute('position');
    let support = false;
    for (let i = 0; i < trim.count; i += 4) {
      if (Math.abs(trim.getY(i) - 2.788) < 1e-5 && trim.getZ(i) < cord && trim.getZ(i + 2) > cord) support = true;
    }
    assert.ok(support, 'the underface of the rail crosses the lantern cord');
    const ceiling = real.get('painted')!, faces = ceiling.getAttribute('normal'), lining = ceiling.getAttribute('position');
    let boards = 0;
    for (let i = 0; i < faces.count; i += 4) if (faces.getY(i) < -.99) {
      assert.ok(Math.abs(lining.getY(i) - 2.896) < 1e-5);
      boards++;
    }
    assert.ok(boards > 1);
    const underside = real.get('lamp')!.getAttribute('position');
    let rafters = 0;
    for (let i = 0; i < underside.count; i += 4) if (Math.abs(underside.getZ(i + 2) - underside.getZ(i)) > 1) {
      assert.ok(Math.abs(underside.getY(i) - 2.78) < 1e-5);
      rafters++;
    }
    assert.ok(rafters >= 25 && rafters <= 35);
  }
});

test('the inn rail has a newel at each room and leaves the seats and planters clear', t => {
  const lot: PeriodLot = {
    id: 'inn', seed: 127, typology: 'ryokan', district: 'onsen', row: 1, side: 1, p: 10,
    x: 0, z: 0, yaw: 0, base: 0, rise: 0, clearance: 4, width: 15, depth: 10, storeys: 3,
    footprint: { x: 0, z: 5, yaw: 0, halfX: 7.5, halfZ: 5 },
  };
  for (const seated of [true, false]) {
    const b = new CityMeshBuilder(0, 0);
    innRailing(b, lot, 1, 3.2, 6, 1.15, seated);
    const meshes = b.finish();
    for (const part of meshes.values()) {
      t.after(() => part.dispose());
      const { min, max } = part.boundingBox!;
      assert.ok(min.x > -7.5 && max.x < 7.5);
      assert.ok(min.z > -1.17 && max.z < -1.03);
    }
    const metal = meshes.get('metal')!, pos = metal.getAttribute('position'), normal = metal.getAttribute('normal');
    const caps = [];
    for (let i = 0; i < pos.count; i += 4) if (normal.getY(i) === 1)
      caps.push((pos.getX(i) + pos.getX(i + 1)) / 2);
    assert.equal(caps.length, 7);
    for (let i = 0; i < caps.length; i++) assert.ok(Math.abs(caps[i]! - (2.5 * i - 7.5)) < .071);
  }
});
