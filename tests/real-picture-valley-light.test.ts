import { test } from 'node:test';
import assert from 'node:assert/strict';
import { realLightFrame, type RealLightInput, type Rgb } from '../src/game/three/real/light-moods';
import { valleyLight } from '../src/game/three/real/valley-light';

const mountain = (dawn: number, weather = 0): RealLightInput => ({
  night: 'mountain', daylight: dawn, sunElevation: .14, weather, golden: 0, dawn, lampsOn: 1,
});
const y = (c: Rgb) => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];

test('Nikkō has a distinct raking key, cool skylight and bounce from the timber', () => {
  const frame = realLightFrame(mountain(1));
  const dawn = valleyLight(frame, 2);
  assert.ok(dawn.keyIntensity > frame.keyIntensity);
  assert.ok(dawn.fillSky[2] > dawn.fillSky[1] && dawn.fillSky[1] > dawn.fillSky[0]);
  assert.ok(dawn.fillGround[0] > 1.2 * dawn.fillGround[1] && dawn.fillGround[1] > 1.2 * dawn.fillGround[2]);
  assert.ok(dawn.ao > frame.ao && dawn.ao <= 1);
  assert.equal(dawn.lampIntensity, 0);
  assert.ok(dawn.lampLens > 0);
});

test('Hakone keeps lamp photometry while separating the moonlit street from shop spill', () => {
  const frame = realLightFrame(mountain(0));
  const spa = valleyLight(frame, 0);
  assert.equal(spa.lampIntensity, frame.lampIntensity);
  assert.ok(spa.lampColour[0] / spa.lampColour[2] > 5 && spa.lampColour[0] / spa.lampColour[2] < 6);
  assert.ok(Math.abs(1 - y(spa.lampColour)) < .01);
  assert.ok(spa.shopPoolFall > frame.shopPoolFall);
  assert.ok(spa.mist < frame.mist && spa.bloom < frame.bloom);
  assert.ok(spa.giFill[2] > frame.giFill[2]);
  assert.ok(spa.fillSky[2] > spa.fillSky[0] * 2 && spa.fillSky[2] < spa.fillSky[0] * 2.5);
  assert.equal(spa.exposure, frame.exposure);
});

test('light passes converge in the rain and leave street routes and harbour untouched', () => {
  for (const [time, course] of [[0, 0], [1, 2]] as const) {
    const wet = realLightFrame(mountain(time, 1));
    assert.equal(valleyLight(wet, course), wet);
    const frame = realLightFrame(mountain(time));
    const original = structuredClone(frame);
    const halfway = valleyLight({ ...frame, rain: .5 }, course);
    const dry = valleyLight(frame, course);
    // Morning haze scatters the rising sun. The night air is clearer.
    assert.ok(time ? dry.mist > frame.mist : dry.mist < frame.mist);
    assert.ok(Math.abs(halfway.mist - (dry.mist + frame.mist) / 2) < 1e-9);
    assert.equal(valleyLight(frame), frame);
    assert.equal(valleyLight(frame, 1), frame);
    assert.deepEqual(frame, original);
  }
});

test('the morning rooms stay lit as the shop spill falls off on the dry road', () => {
  const day = realLightFrame(mountain(1));
  const pass = valleyLight(day, 2);
  assert.ok(pass.windowGain > 0 && pass.windowGain < day.windowGain);
  assert.ok(pass.shopIntensity > 0 && pass.shopIntensity / day.shopIntensity < pass.windowGain / day.windowGain);
  assert.equal(pass.windowsUpper, day.windowsUpper);
  assert.equal(pass.exposure, day.exposure);
  for (const [time, route] of [[0,0],[1,2]] as const) {
    const lamp = valleyLight(realLightFrame(mountain(time)), route).shopColour;
    assert.ok(lamp[0] > 1.7 * lamp[1] && lamp[1] > 2 * lamp[2] && lamp[1] < 3 * lamp[2]);
    for (const rain of [0, .5, 1]) {
      const lit = valleyLight({ ...realLightFrame(mountain(time)), rain }, route);
      assert.ok(Math.abs(y(lit.shopColour) - 1) < 1e-6);
      assert.ok(Math.abs(y(lit.lampColour) - 1) < 1e-6);
    }
  }
});
