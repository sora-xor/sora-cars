import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { BRAKE_LAMP, brakeLamp } from '../src/game/three/real/brake-lamp';

const run = (from: number, braking: boolean, seconds: number, fps: number) => {
  let level = from;
  for (let i = 0; i < Math.round(seconds * fps); i++) level = brakeLamp(level, braking, 1 / fps);
  return level;
};

test('a stop bulb heats over about a tenth of a second and cools a little faster', () => {
  const first = brakeLamp(0, true, 1 / 60);
  assert.ok(first > .2 && first < .45, `never full in one frame (${first})`);
  assert.ok(run(0, true, .1, 60) > .85 && run(0, true, .1, 60) < 1);
  assert.equal(run(0, true, .3, 60), 1, 'and settles on full light');
  assert.ok(run(1, false, .1, 60) < .1);
  assert.equal(run(1, false, .3, 60), 0);
  assert.ok(BRAKE_LAMP.fall > BRAKE_LAMP.rise);
});

test('every frame rate draws the same curve, and a pause holds it', () => {
  for (const braking of [true, false]) for (const at of [.05, .1]) {
    const from = braking ? 0 : 1, fine = run(from, braking, at, 240);
    for (const fps of [20, 60, 120]) assert.ok(Math.abs(run(from, braking, at, fps) - fine) < 1e-9, `${fps} fps`);
  }
  assert.equal(brakeLamp(.4, true, 0), .4);
  assert.equal(brakeLamp(.4, false, 0), .4);
});

test('a car just seen, a bad number and a long gap take the pedal\'s state', () => {
  assert.equal(brakeLamp(undefined, true, 1 / 60), 1);
  assert.equal(brakeLamp(undefined, false, 1 / 60), 0);
  assert.equal(brakeLamp(NaN, true, 1 / 60), 1);
  assert.equal(brakeLamp(0, true, NaN), 1);
  assert.equal(brakeLamp(0, true, 1), 1);
  assert.equal(brakeLamp(1, false, 1), 0);
});

test('the lens, its reflection and its light on other cars all read one level; the other pictures keep the switch', async () => {
  const read = (file: string) => readFileSync(new URL(`../src/game/three/${file}`, import.meta.url), 'utf8');
  const world = read('world.ts');
  assert.ok(world.includes('this.realActive ? brakeLamp(carLayerInputs.braking[i], car.braking, dt) : undefined'));
  assert.ok(world.includes('carLayerInputs.braking[i] = stopLamp!'));
  for (const file of ['asset-car.ts', 'period-cars/model.ts']) assert.ok(read(file).includes('stopLamp = braking ? 1 : 0)'), file);
  const { realStreakGain, realStreakGlowShare } = await import('../src/game/three/tail-streaks');
  for (const of of [(level: number) => realStreakGain(1, level, false), (level: number) => realStreakGlowShare(0, level)]) {
    assert.ok(of(0) < of(.5) && of(.5) < of(1));
  }
  assert.equal(realStreakGain(1, 1, false), realStreakGain(1, true, false));
});
