import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder, WALL_PATTERN } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { seeded, TOKYO_1986_LANDMARKS } from '../src/game/three/period-city/layout';

function diet(picture: Picture) {
  const previous = getPicture(), b = new CityMeshBuilder(0, 0), random = seeded(1936);
  try {
    setPicture(picture);
    b.pattern = WALL_PATTERN.tile;
    buildLandmark(b, 'diet', random);
    assert.equal(b.pattern, WALL_PATTERN.tile);
    return { geometry: b.finish(), plants: b.flora, next: random(), triangles: b.triangles };
  } finally { setPicture(previous); }
}

test('the Diet keeps its footprint and window seeds, with only a beacon above the unlit tower', () => {
  const real = diet('real'), original = diet('pixel');
  const site = TOKYO_1986_LANDMARKS.find(l => l.kind === 'diet')!;
  try {
    assert.equal(real.next, original.next);
    assert.ok(real.triangles > original.triangles && real.triangles < original.triangles + 5000);
    assert.equal(original.plants.length, 0);
    assert.ok(real.plants.length > 0);
    for (let i = 0; i < real.plants.length; i += FLORA_STRIDE) {
      const x = Math.abs(real.plants[i + 1]), z = real.plants[i + 3];
      assert.ok(x >= 15 && x < site.length / 2 && z > 2 && z < 45);
    }
    for (const [key, g] of real.geometry) {
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      assert.ok(min.x >= -site.length / 2 && max.x <= site.length / 2 && min.z >= 0 && max.z <= site.depth);
      if (key === 'wall') assert.ok(Math.abs(max.y - 65.45) < .001);
      if (key === 'lamp') assert.ok(min.y > 65 && max.y < 67);
      assert.ok(key !== 'floodlit' && key !== 'neon');
    }
  } finally {
    for (const g of [...original.geometry.values(), ...real.geometry.values()]) g.dispose();
  }
});

test('the recessed tower glazing reads from the side and the central doors sit behind the columns', () => {
  const { geometry } = diet('real'), material = new MeshBasicMaterial();
  try {
    const objects = [...geometry].map(([name, g]) => {
      const mesh = new Mesh(g, material);
      mesh.name = name;
      return mesh;
    });
    const side = (z: number) => new Raycaster(new Vector3(-120, 33, z), new Vector3(1, 0, 0)).intersectObjects(objects)[0];
    const front = (x: number) => new Raycaster(new Vector3(x, 6, -4), new Vector3(0, 0, 1)).intersectObjects(objects)[0];
    const window = side(79.1), mullion = side(78.5), pier = side(76), door = front(0), column = front(2.4);
    assert.equal(window.object.name, 'glass');
    assert.equal(pier.object.name, 'wall');
    assert.equal(mullion.object.name, 'metal');
    assert.ok(mullion.distance < window.distance && mullion.distance > pier.distance);
    assert.ok(window.distance > pier.distance + 1);
    assert.equal(door.object.name, 'metal');
    assert.equal(column.object.name, 'wall');
    assert.ok(door.distance > column.distance + 4);
  } finally {
    for (const g of geometry.values()) g.dispose();
    material.dispose();
  }
});
