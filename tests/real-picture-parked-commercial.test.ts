import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, DoubleSide, Mesh, Raycaster, Vector3 } from 'three';
import { stockBuild } from '../src/game/car-builds';
import { carMaterials } from '../src/game/three/period-cars/model';
import { measureShadowShape } from '../src/game/three/real/car-shadows';
import { buildKeiTruck, buildVan } from '../src/game/three/real/parked-bodies';
import { KIND_SIZE } from '../src/game/three/real/parked-spots';

for (const kind of ['van', 'keitruck'] as const) {
  test(`parked ${kind} fits its spot, has glazed openings and exposes all four tyres at their shadow contacts`, () => {
    const m = carMaterials(stockBuild(0, 'hibari'));
    const build = kind === 'van' ? buildVan : buildKeiTruck;
    const car = build({ ...m, headLens: m.head, tailLens: m.tail });
    car.updateMatrixWorld();
    const meshes = car.children as Mesh[], bounds = new Box3().setFromObject(car), [half, length] = KIND_SIZE[kind];
    const first = (x: number, y: number, z: number, dx: number, dz: number) =>
      new Raycaster(new Vector3(x, y, z), new Vector3(dx, 0, dz)).intersectObjects<Mesh>(meshes)[0]?.object.material;
    try {
      assert.ok(bounds.min.x >= -half && bounds.max.x <= half);
      assert.ok(bounds.min.z >= -length && bounds.max.z <= length);
      assert.equal(bounds.min.y, 0);
      let triangles = 0;
      for (const { geometry, material } of meshes) {
        assert.ok(!Array.isArray(material));
        triangles += geometry.index!.count / 3 * (material.side === DoubleSide && !material.transparent ? 2 : 1);
        assert.ok(geometry.getAttribute('normal').array.every(Number.isFinite));
      }
      assert.ok(triangles < 5700, `${triangles} triangles after batching`);
      const shadow = measureShadowShape(car);
      const tyre = meshes.find(mesh => mesh.material === m.tyre)!.geometry.getAttribute('position');
      const touches = new Set<string>();
      for (let i = 0; i < tyre.count; i++) {
        if (tyre.getY(i) === 0) touches.add([Math.sign(tyre.getX(i)), Math.sign(tyre.getZ(i))].join());
      }
      assert.equal(touches.size, 4);
      for (const side of [-1, 1]) {
        assert.equal(first(0, 1.38, side * 3, 0, -side), m.glass);
        for (const z of (kind === 'van' ? [-1.22, .14, 1.17] : [.84]))
          assert.equal(first(side * 2, 1.38, z, -side, 0), m.glass);
        for (const z of [shadow.frontZ, shadow.rearZ]) {
          assert.equal(first(side * 2, .05, z, -side, 0), m.tyre);
          assert.equal(first(side * 2, kind === 'van' ? .55 : .481, z, -side, 0), m.tyre, 'upper tyre exposed by the arch');
        }
      }
    } finally {
      for (const mesh of meshes) mesh.geometry.dispose();
      for (const material of Object.values(m)) material.dispose();
    }
  });
}
