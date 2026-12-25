import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { Box3, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { shinkyoBridge } from '../src/game/three/period-city/shinkyo';

const radius = 58.782;
const elevation = (z: number) => Math.sqrt(radius ** 2 - z ** 2) - Math.sqrt(radius ** 2 - 14 ** 2);

function bridge(t: TestContext) {
  const b = new CityMeshBuilder(0, 0);
  shinkyoBridge(b);
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const meshes = [...b.finish().values()].map(g => new Mesh(g, material));
  t.after(() => {
    for (const m of meshes) m.geometry.dispose();
    material.dispose();
  });
  return meshes;
}

test('Shinkyō has a clear six-metre walk on the Shōwa arc from bank to bank', t => {
  const meshes = bridge(t), bounds = new Box3();
  for (const m of meshes) bounds.union(m.geometry.boundingBox!);
  assert.equal(bounds.min.z, -14);
  assert.equal(bounds.max.z, 14);
  assert.ok(Math.abs(bounds.max.x - 3.7) < .001 && Math.abs(bounds.min.x + 3.7) < .001);
  assert.ok(Math.abs(bounds.max.y + 7 - 10.6) < .01);

  const down = new Vector3(0, -1, 0);
  for (const x of [-3, 0, 3]) for (let z = -14; z <= 14; z += .25) {
    const hit = new Raycaster(new Vector3(x, 4, z), down).intersectObjects(meshes)[0];
    assert.ok(hit && Math.abs(hit.point.y - elevation(z)) < .002, 'obstruction or gap at ' + [x, z]);
  }
});

test('the sacred bridge carries ten gibōshi over three girders and two pairs of stone columns', t => {
  const meshes = bridge(t), tips = new Set<string>();
  for (const m of meshes) {
    const pos = m.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      // Only the tips of the large finials reach 1.9 m above the curved deck.
      if (y > elevation(z) + 1.9) tips.add(x.toFixed(2) + '/' + z.toFixed(2));
    }
  }
  assert.equal(tips.size, 10);
  const across = (y: number, z: number) =>
    new Raycaster(new Vector3(-5, y, z), new Vector3(1, 0, 0)).intersectObjects(meshes)
      .filter(hit => hit.face!.normal.x < -.9);
  for (const z of [-8.1, 8.1]) assert.equal(across(-3.12, z).length, 2);
  assert.equal(across(.52, .71).length, 3);
  for (let z = -7; z <= 7; z += .5) assert.equal(across(-3.12, z).length, 0);
});
