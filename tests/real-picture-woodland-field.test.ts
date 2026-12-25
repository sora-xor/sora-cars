import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { woodlandField, woodlandUniforms } from '../src/game/three/real/nature-stands';
import { surveyCrests } from '../src/game/three/real/nature-survey';

test('stand spacing changes across crown repeats without a sharp jump at the field boundary', () => {
  const field = woodlandField(), { data, width, height } = field.image;
  assert.ok(data instanceof Uint8Array);
  assert.equal(woodlandUniforms().forestField.value, field);
  assert.equal(field.generateMipmaps, false);
  assert.equal(field.wrapS, THREE.RepeatWrapping);
  assert.equal(field.wrapT, THREE.RepeatWrapping);
  assert.equal(field.minFilter, THREE.LinearFilter);
  assert.equal(field.magFilter, THREE.LinearFilter);
  assert.equal(field.colorSpace, THREE.NoColorSpace);
  assert.ok(data.byteLength <= 64 * 1024 && width === height);
  const step = Math.round(width * 320 / 5290);
  for (let channel = 0; channel < 4; channel++) {
    const read = (x: number, y: number) => data[4 * ((y % height) * width + (x % width)) + channel]!;
    let near = 0, repeat = 0, jump = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const a = read(x,y), dx = Math.abs(a - read(x+1,y)), dy = Math.abs(a - read(x,y+1));
      jump = Math.max(jump, dx, dy);
      near += dx + dy;
      repeat += Math.abs(a - read(x+step,y)) + Math.abs(a - read(x,y+step));
    }
    // A displacement along either axis changes by far less than one
    // pixel of the field, including across the wrapped last column.
    if (channel < 2) assert.ok(jump / 255 * 153 < .35 * 5290 / width);
    assert.ok(repeat > near * 2 && repeat > 30 * width * height);
  }
});

test('survey stands measure their distance from both edges of a clearing in ground metres', () => {
  const ground = new THREE.BufferGeometry();
  // A sloping edge with a 3:4 ground projection and a 10 m change in altitude.
  ground.setAttribute('position',new THREE.Float32BufferAttribute([0,40,0, 30,50,40, 40,0,-30, -40,0,30],3));
  ground.setAttribute('landWood',new THREE.Float32BufferAttribute([1,1,1,1],1));
  ground.setIndex([0,1,2,1,0,3]);
  const fold = surveyCrests(ground)!;
  try {
    const edge = fold.getAttribute('contour');
    assert.equal(edge.count,4);
    assert.equal(edge.getW(0), edge.getW(1));
    assert.equal(edge.getW(2), edge.getW(3));
    assert.equal(edge.getW(2) - edge.getW(0), 50);
    assert.equal(edge.getW(0) + edge.getW(2), 0);
    for (const t of [0,.07,.28,.5,.92,1]) {
      const along = THREE.MathUtils.lerp(edge.getW(0),edge.getW(2),t);
      assert.ok(Math.abs(25 - Math.abs(along) - 50 * Math.min(t,1-t)) < 1e-5);
    }
  } finally {
    fold.dispose();
    ground.dispose();
  }
});
