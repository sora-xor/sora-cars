import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createDrivingEffects } from '../src/game/three/driving-effects';

test('skid marks and smoke upload all changed data across skipped draws, ring wraps and seeks', () => {
  const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
  const marks = scene.getObjectByName('World-space tyre rubber') as THREE.Mesh;
  const smoke = scene.getObjectByName('Tyre smoke in world space') as THREE.Mesh;
  const birth = marks.geometry.getAttribute('birth') as THREE.BufferAttribute;
  const attributes = [marks, smoke].flatMap(mesh => Object.values(mesh.geometry.attributes))
    .filter((attribute): attribute is THREE.BufferAttribute => attribute instanceof THREE.BufferAttribute && attribute.usage === THREE.DynamicDrawUsage);
  const gpu = attributes.map(attribute => ({ array: new Float32Array(attribute.array), version: attribute.version }));
  const cars = Array.from({ length: 8 }, () => ({ rearTyres: [new THREE.Vector3(), new THREE.Vector3()],
    heading: 0, speed: 25, slip: .2, braking: false, visible: true }));
  const draw = (time: number) => {
    let uploaded = 0;
    attributes.forEach((attribute, i) => {
      const stored = gpu[i]!;
      if (stored.version !== attribute.version) {
        const source = attribute.array as Float32Array;
        for (const { start, count } of attribute.updateRanges) {
          stored.array.set(source.subarray(start, start + count), start);
          uploaded += count;
        }
        stored.version = attribute.version;
        attribute.clearUpdateRanges();
      }
      assert.deepEqual(stored.array, attribute.array);
    });
    // The draw range must include every unexpired mark whether the oldest mark is before or after the ring's end.
    const { start, count } = marks.geometry.drawRange;
    for (let vertex = 0; vertex < birth.count; vertex += 6) {
      if (birth.getX(vertex) >= 0 && Math.fround(time) - birth.getX(vertex) < 9) {
        assert.ok(vertex >= start && vertex + 6 <= start + count);
      }
    }
    return uploaded;
  };
  const step = (time: number, position: number) => {
    for (const car of cars) for (const [side, tyre] of car.rearTyres.entries()) tyre.set(side, 0, position);
    effects.update(cars, time, false, false);
  };
  step(0, 0); draw(0);
  step(.03, 1);
  assert.equal(draw(.03), 16 * 6 * 4, 'only the new tyre mark components transfer');
  for (let frame = 2; frame < 420; frame++) {
    const time = frame / 30;
    step(time, frame);
    if (frame % 23 === 0) draw(time);
  }
  for (const car of cars) car.slip = 0;
  for (let frame = 420; frame < 710; frame++) step(frame / 30, frame);
  draw(709 / 30);
  assert.equal(marks.geometry.drawRange.count, 0, 'fully faded marks leave the draw');
  for (const car of cars) car.slip = .2;
  step(1, 0); step(1.1, 1); draw(1.1);
  assert.equal(marks.geometry.drawRange.count, 16 * 6);
  effects.dispose();
});
