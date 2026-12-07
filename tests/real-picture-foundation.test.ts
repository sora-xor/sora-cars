import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPicture, getPixelFinish, isRealPicture, setPicture, setPixelFinish } from '../src/game/three/graphics';
import { configureReal, realOptionDefaults, realOptionValues, realOptions, resetReal } from '../src/game/three/real/options';

test('the picture is pixel by default and real only when chosen', () => {
  assert.equal(getPicture(), 'pixel');
  assert.equal(getPixelFinish(), true);
  assert.equal(isRealPicture(), false);
  setPicture('real');
  assert.equal(getPicture(), 'real');
  assert.equal(getPixelFinish(), false);
  assert.equal(isRealPicture(), true);
  setPixelFinish(false);
  assert.equal(getPicture(), 'clean');
  assert.equal(isRealPicture(), false);
  setPixelFinish(true);
  assert.equal(getPicture(), 'pixel');
});

test('real picture options: one live object per area, typos rejected, defaults restorable', () => {
  const seen: number[] = [];
  const road = realOptions('road', { wetGloss: 1, puddles: 0.5 }, values => seen.push(values.wetGloss));
  const more = realOptions('road', { ripples: 1 });
  assert.equal(more, road, 'a second registration extends the same live object');
  assert.deepEqual(road, { wetGloss: 1, puddles: 0.5, ripples: 1 });

  configureReal('road', { wetGloss: 0 });
  assert.equal(road.wetGloss, 0);
  assert.deepEqual(seen, [0]);
  assert.deepEqual(realOptionValues().road, { wetGloss: 0, puddles: 0.5, ripples: 1 });
  assert.deepEqual(realOptionDefaults().road, { wetGloss: 1, puddles: 0.5, ripples: 1 });

  assert.throws(() => configureReal('road', { wetGlos: 0 }), /Unknown real picture option road\.wetGlos/);
  assert.throws(() => configureReal('road', { wetGloss: Number.NaN }), /finite number/);
  assert.throws(() => configureReal('city', { anything: 1 }), /has no options/);
  assert.throws(() => realOptions('road', { puddles: 1 }), /registered twice/);
  assert.equal(road.wetGloss, 0, 'a rejected call changes nothing');

  resetReal('road');
  assert.deepEqual(road, { wetGloss: 1, puddles: 0.5, ripples: 1 });
  assert.deepEqual(seen, [0, 1]);
});
