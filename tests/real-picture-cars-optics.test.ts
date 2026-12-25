import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { bodyTemplate } from '../src/game/three/period-cars/shell';
import { carPartMaterialName, rearLampOptics } from '../src/game/three/real/car-layer';

test('regrouping the damaged coupe preserves the measured lamp cover', () => {
  const cover = new THREE.MeshBasicMaterial({ name: 'LampCovers' });
  const plate = new THREE.MeshBasicMaterial({ name: 'LicensePlate' });
  assert.equal(carPartMaterialName(cover), 'LampCovers');
  assert.equal(carPartMaterialName([cover]), 'LampCovers');
  assert.equal(carPartMaterialName([plate]), 'LicensePlate');
  assert.equal(carPartMaterialName([cover, plate]), undefined);
  cover.dispose();
  plate.dispose();
});

test('each reflector sits behind its own stop lens on both sides of all five pressed shells', () => {
  const material = new THREE.MeshBasicMaterial();
  for (const spec of Object.values(BODY_SPECS)) {
    const { pieces } = bodyTemplate(spec.id, true);
    const cover = pieces.find(piece => piece.material === 'tail')!.geometry;
    const mesh = new THREE.Mesh(cover, material);
    const bounds = new THREE.Box2(), point = new THREE.Vector2();
    const positions = cover.getAttribute('position');
    for (let i = 0; i < positions.count; i++) {
      bounds.expandByPoint(point.set(Math.abs(positions.getX(i)), positions.getY(i)));
    }
    const hit = (x: number, y: number) => new THREE.Raycaster(
      new THREE.Vector3(x, y, -3), new THREE.Vector3(0, 0, 1),
    ).intersectObject(mesh).length > 0;
    const layout = rearLampOptics(spec.tailLamps.kind, false);
    const y = THREE.MathUtils.lerp(bounds.min.y, bounds.max.y, layout.z);
    const centres = new Set([layout.x, layout.y]);
    assert.equal(centres.size, spec.tailLamps.kind === 'blocks' ? 1 : 2);
    for (const u of centres) {
      const centre = THREE.MathUtils.lerp(bounds.min.x, bounds.max.x, u);
      for (const side of [-1, 1]) {
        for (const offset of [-.028, 0, .028]) {
          assert.ok(hit(side * (centre + offset), y), spec.id + ' reflector clears lens surround');
        }
      }
    }
    if (centres.size > 1) assert.ok(!hit((bounds.max.x + bounds.min.x) / 2, y), spec.id + ' divider');
  }
  material.dispose();
});

test('the coupe keeps the amber corner clear and smoked glass preserves the bulb locations', () => {
  const coupe = rearLampOptics('coupe', false);
  // On the coupe the red covers span the inner 77% of the cluster.
  assert.ok(coupe.x > .1 && coupe.y < .77 - .1 && coupe.z > .5);
  for (const kind of ['coupe', 'band', 'round', 'blocks'] as const) {
    const stock = rearLampOptics(kind, false);
    const smoked = rearLampOptics(kind, true);
    assert.ok(stock.w > 0);
    assert.deepEqual(smoked.toArray(), [stock.x, stock.y, stock.z, -stock.w]);
  }
});
