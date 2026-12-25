import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { cacheVectorUniforms } from '../src/game/three/vector-uniforms';

test('each shader location sends changing lights once, including in-place edits and partial uploads', () => {
  const writes: number[][] = [];
  const slot = { size: 2, type: 0x8b51,
    setValue(_gl: unknown, v: unknown, _textures: unknown) {
      writes.push(Array.from(v as ArrayLike<number>));
    } };
  const other = { ...slot };
  const uniforms = { seq: [slot,other] };
  cacheVectorUniforms(uniforms);
  const setter = slot.setValue;
  cacheVectorUniforms(uniforms);
  assert.equal(slot.setValue, setter);
  const lights = [new THREE.Vector3(1,.5,3), new THREE.Color(.125,.25,.375)];
  slot.setValue(null, lights, null);
  slot.setValue(null, lights, null);
  const first = [1,.5,3,.125,.25,.375];
  slot.setValue(null, first, null);
  other.setValue(null, lights, null);
  (lights[1] as THREE.Color).r = .75;
  slot.setValue(null, lights, null);
  const next = [1,.5,3,.75,.25,.375];
  slot.setValue(null, new Float32Array(next), null);
  slot.setValue(null, [3,2,1], null);
  slot.setValue(null, next, null);
  assert.deepEqual(writes,[first,first,next,[3,2,1],next]);
});

test('IEEE signed zero, equal rounded floats, reused vector instances and ordinary uniforms', () => {
  let n = 0;
  const uniform = { type: 0x8b52, setValue(_gl: unknown, _v: unknown, _textures: unknown) { n++; } };
  const array = { ...uniform, size: 1 };
  const original = uniform.setValue;
  cacheVectorUniforms({ seq: [uniform, array] });
  assert.equal(uniform.setValue, original);
  const v = new THREE.Vector4(1,2,3,0);
  array.setValue(null,[v],null);
  v.x += 1e-9;
  array.setValue(null,[v],null);
  v.w = -0;
  array.setValue(null,[v],null);
  assert.equal(n,2);
});
