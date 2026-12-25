import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setPicture, type Picture } from '../src/game/three/graphics';
import { FLORA_KIND, FLORA_STRIDE, floraTreeMeshes } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityPlantingClear } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { buildStreet, streetCrossings } from '../src/game/three/period-city/street';

test('Lake Chūzenji guide sits above the kerb at the station gate and belongs to one scenery chunk', () => {
  const course = { length: 420, circuit: false,
    poses: [-90, 420].map(p => ({ x: 0, z: p, y: 0, heading: 0, width: 6, p })) };
  const layout = createPeriodCityLayout(course, { ...arcadePeriodScenery(2, undefined, true), real: true, groundHeightAt: () => 0 });
  const panels = (picture: Picture, from: number, to: number) => {
    setPicture(picture);
    const b = new CityMeshBuilder(0, 0);
    buildStreet(b, layout, from, to);
    const meshes = b.finish();
    const points = meshes.get('sign')?.getAttribute('position');
    const corners = [];
    if (points) for (let i = 0; i < points.count; i++) {
      const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
      if (x < 0 && z > -3 && z < -1) corners.push([x, y, z]);
    }
    for (const g of meshes.values()) g.dispose();
    return corners;
  };
  try {
    const sign = panels('real', -8, 4);
    assert.equal(sign.length, 4);
    assert.ok(sign.every(([x, y]) => x! < -3 && y! > 4.7), 'above the outer lane with bus clearance');
    assert.deepEqual([...panels('real', -8, -1.85), ...panels('real', -1.85, 4)], sign);
    assert.deepEqual(panels('pixel', -8, 4), []);
    assert.deepEqual(panels('clean', -8, 4), []);
  } finally { setPicture('pixel'); }
});

test('Nikko station cherries are spring-only, stable across chunk boundaries and clear of roads, lamps and buildings', () => {
  const make = (storySummer = false) => createPeriodCityLayout({
    length: 420, circuit: false, storySummer, poses: [-90, 420].map(p => ({ x: 0, z: p, y: 0, heading: 0, width: 6, p })),
  }, { ...arcadePeriodScenery(2), real: true, groundHeightAt: () => 0 });
  const spring = make();
  const trees = (picture: Picture, layout = spring, lo = -90, hi = 420) => {
    setPicture(picture);
    const b = new CityMeshBuilder(0, 0), rows: number[][] = [];
    buildStreet(b, layout, lo, hi);
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      if (b.flora[i] === FLORA_KIND.sakura) rows.push(b.flora.slice(i, i + FLORA_STRIDE));
    }
    return rows;
  };
  try {
    assert.equal(trees('clean').length, 0);
    assert.equal(trees('pixel').length, 0);
    assert.equal(trees('real', make(true)).length, 0);
    const rows = trees('real');
    const approach = rows.filter(row => row[3]! < -8);
    const avenue = rows.filter(row => row[3]! >= -8);
    assert.ok(avenue.length >= 4 && avenue.length <= 15);
    assert.ok(approach.length > 0 && approach.length <= 3);
    assert.deepEqual([...trees('real', spring, -90, -8), ...trees('real', spring, -8, 420)], rows);
    assert.deepEqual([...trees('real', spring, -90, 56), ...trees('real', spring, 56, 420)], rows);
    for (const row of rows) {
      const x = row[1]!, z = row[3]!;
      assert.ok(periodCityPlantingClear(spring, x, z, .93));
      assert.ok(roadPlantingClear(spring.course, x, z, .93));
      assert.equal(Math.abs(z % 16), 8);
      assert.ok(streetCrossings(spring).every(c => Math.abs(z - c) >= 5));
    }
    const meshes = floraTreeMeshes(rows.flat());
    assert.equal(meshes.length, 2, 'one shared bark and crown pair');
    for (const mesh of meshes) {
      assert.equal(mesh.count, rows.length);
      assert.ok(mesh.userData.sharedGeometry && Number.isFinite(mesh.boundingSphere?.radius));
      assert.match(mesh.name, /sakura/);
      mesh.dispose();
    }
  } finally { setPicture('pixel'); }
});

test('the Daiya avenue shares two high, spreading cherry crowns and keeps the ordinary park trees intact', () => {
  const b = new CityMeshBuilder(0, 0);
  for (let i = 0; i < 8; i++) b.plant(FLORA_KIND.sakura, 9, 0, 12 * i, i * .68, 1, 1, .82, .97, i);
  const grove = (avenue: boolean) => floraTreeMeshes(b.flora, 0, avenue);
  setPicture('real');
  const ordinary = grove(false), avenue = grove(true), repeated = grove(true), restored = grove(false);
  try {
    assert.equal(avenue.length, 4, 'one bark and blossom mesh per variant');
    let faces = 0;
    for (const [i, mesh] of avenue.entries()) {
      assert.equal(mesh.count, 4);
      assert.equal(mesh.geometry, repeated[i]!.geometry);
      assert.equal(ordinary[i]!.geometry, restored[i]!.geometry);
      assert.notEqual(mesh.geometry, ordinary[i]!.geometry);
      assert.equal(mesh.material, ordinary[i]!.material);
      faces += mesh.geometry.index!.count / 3;
      const box = mesh.geometry.boundingBox!;
      if (mesh.name.endsWith('crown')) {
        assert.ok(box.min.y > 4 && box.max.y > 9 && box.max.y < 10);
        assert.ok(box.max.x - box.min.x > 8 && box.max.z - box.min.z > 8);
        // Count centres rather than corners so one oversized card cannot
        // stand in for the hanging sprays below the main crown.
        const p = mesh.geometry.getAttribute('position');
        let low = 0, high = 0;
        for (let j = 0; j < p.count; j += 4) {
          const y = (p.getY(j) + p.getY(j + 1) + p.getY(j + 2) + p.getY(j + 3)) * .25;
          if (y < 5) low++;
          if (y > 8) high++;
        }
        assert.ok(low >= 32 && high >= 50, 'both forks and treetop carry sprays');
      } else {
        assert.ok(box.min.y < 0 && box.max.y > 8, 'branches reach the high sprays');
      }
    }
    assert.ok(faces <= 2 * 3100, 'keep the two templates within the street cherry triangle budget');
    setPicture('clean');
    assert.equal(grove(true).length, 0);
  } finally {
    for (const mesh of [...ordinary, ...avenue, ...repeated, ...restored]) mesh.dispose();
    setPicture('pixel');
  }
});
