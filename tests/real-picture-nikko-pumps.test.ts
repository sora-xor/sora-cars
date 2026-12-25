import assert from 'node:assert/strict';
import test from 'node:test';
import { Color, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { nikkoPumps } from '../src/game/three/period-city/nikko-pumps';

test('Route 120 pump details fit the smallest and largest station lots', () => {
  for (const [width, depth, seed] of [[18, 14, 271], [26, 18, 308]]) {
    const b = new CityMeshBuilder(0, 0), print = b.print;
    const brand = new Color(0xc8312b);
    nikkoPumps(b, { width, depth, seed, side: -1 }, brand);
    assert.equal(b.print, print);
    assert.equal(brand.getHex(), 0xc8312b);
    assert.ok(b.triangles < 2200);
    const geometry = b.finish(), material = new MeshBasicMaterial();
    const meshes = [...geometry.values()].map(g => new Mesh(g, material));
    for (const g of geometry.values()) {
      const { min, max } = g.boundingBox!;
      // The price box is tucked under the existing sign, 2.1 m ahead of the slab.
      assert.ok(min.x >= -width / 2 && max.x <= width / 2 && min.z >= -2.1 && max.z <= depth);
      assert.ok(min.y >= 0 && max.y <= 6.25);
    }
    // Keep the way between the two pump lines open from the entry ramp.
    for (const x of [-1.4, 0, 1.4]) {
      const intoYard = new Raycaster(new Vector3(x, 1.2, -3), new Vector3(0, 0, 1), 0, 3 + depth * .75);
      assert.equal(intoYard.intersectObjects(meshes).length, 0);
    }
    // Approach from the right-hand lane, checking the canopy name and
    // the illuminated first numeral on the price box.
    for (const distance of [21, 38]) {
      const eye = new Vector3(-distance, 2, -9);
      const visible = (x: number, y: number, z: number) =>
        new Raycaster(eye, new Vector3(x, y, z).sub(eye).normalize()).intersectObjects<Mesh>(meshes)[0]?.object.geometry;
      assert.equal(visible(-width * .42 - .13, 5.4, depth * .05 + 1.55), geometry.get('sign'));
      assert.equal(visible(1 - width / 2 - .27, 5.43, -1.34), geometry.get('lamp'));
    }
    for (const g of geometry.values()) g.dispose();
    material.dispose();
  }
});
