import test from 'node:test';
import assert from 'node:assert/strict';
import { BUTTON_MASK, combineControls, isDriveControl, sampleGamepad, steeringStrength } from '../src/game/drive/controls';
import { InputTimeline } from '../src/game/input-timeline';
import { CONTROL as C } from '../src/game/rules';

const pad = (axis: number, ...pressed: number[]) => sampleGamepad({
  axes: [axis], buttons: Array.from({ length: 16 }, (_, index) => ({ pressed: pressed.includes(index) })),
});

test('the local stick scales both directions from the dead zone to full digital lock', () => {
  assert.deepEqual(sampleGamepad(), { buttons: 0, stick: 0 });
  for (const axis of [-0.2, 0, 0.2, NaN]) assert.equal(pad(axis).stick, 0);
  for (const sign of [-1, 1]) {
    const direction = sign < 0 ? C.left : C.right;
    for (const depth of [0.201, 0.4, 0.6, 0.8, 0.999]) {
      const input = pad(sign * depth).stick;
      assert.equal(input & BUTTON_MASK, direction);
      assert.ok(Math.abs(steeringStrength(input) - (depth - 0.2) / 0.8) < 1 / 255);
      assert.equal(isDriveControl(input, true), true);
      assert.equal(isDriveControl(input, false), false);
    }
    assert.equal(pad(sign).stick, direction);
    assert.equal(steeringStrength(direction), 1);
  }
});

test('partial travel belongs only to a single steering direction in a local driving input', () => {
  for (let buttons = 0; buttons <= BUTTON_MASK; buttons++) {
    assert.ok(isDriveControl(buttons, false));
    const direction = buttons & (C.left | C.right);
    for (const depth of [1, 127, 254]) {
      const input = buttons | depth << 6;
      assert.equal(isDriveControl(input, false), false);
      assert.equal(isDriveControl(input, true), direction === C.left || direction === C.right);
    }
  }
  for (const value of [-1, 4.1, NaN, Infinity, 255 << 6 | C.left, 2 ** 32 + C.right]) assert.equal(isDriveControl(value, true), false);
});

test('digital steering overrides the local stick, and live and native inputs stay six-bit', () => {
  const pedals = C.throttle | C.brake | C.drift | C.boost;
  const held = pad(0.6, 7, 6, 1, 0);
  assert.equal(combineControls(0, held, true), pedals | held.stick);
  assert.equal(combineControls(C.left, held, true), pedals | C.left);
  assert.equal(combineControls(C.right, held, true), pedals | C.right);
  assert.equal(combineControls(C.brake, pad(-1, 15), true), C.brake | C.right);
  assert.equal(combineControls(0, pad(0.6, 14), true), C.left);
  assert.equal(combineControls(C.right, pad(0.6, 14), true), C.left | C.right);
  assert.equal(combineControls(0, held, false), pedals | C.right);
  assert.equal(combineControls(C.left, held, false), pedals | C.left | C.right);
});

test('stick travel is sampled at each tick, including changes in depth and a pause', () => {
  const input = new InputTimeline(); input.rebase(0);
  const soft = pad(-0.4).stick, hard = pad(-0.9).stick;
  input.set(soft, 5); input.set(hard, 40); input.set(soft | C.throttle, 70);
  assert.equal(input.tick(100 / 3, 100), soft);
  assert.equal(input.tick(200 / 3, 100), hard);
  assert.equal(input.tick(100, 100), soft | C.throttle);
  input.set(0, 105); input.set(hard, 110); input.set(soft, 115); input.rebase(120);
  assert.equal(input.tick(153, 130), soft);
  input.set(0, 155);
  assert.equal(input.tick(186, 180), 0);
});

test('a same-direction tap over a held stick gets one full tick without extending the press', () => {
  const input = new InputTimeline(); input.rebase(0);
  const held = pad(0.4), soft = held.stick;
  input.set(soft, 5);
  assert.equal(input.tick(100 / 3, 200), soft);
  input.set(combineControls(C.right, held, true), 36);
  input.set(soft | C.throttle, 42);
  assert.equal(input.tick(200 / 3, 200), C.right | C.throttle);
  input.set(pad(0.9).stick, 70); input.set(soft, 76);
  assert.equal(input.tick(100, 200), soft, 'partial depth changes still use the sampled value');
  input.set(C.right, 104); input.set(soft, 108); input.set(0, 110);
  assert.equal(input.tick(400 / 3, 200), 0, 'releasing the stick cancels the override');
  input.set(soft, 140); input.set(C.right, 143); input.set(soft, 148); input.rebase(150);
  assert.equal(input.tick(183, 175), soft, 'an override before resuming is forgotten');
});

test('queued stick flicks retain their own travel when a later press is held', () => {
  const input = new InputTimeline(); input.rebase(0);
  const left = pad(-0.4).stick, right = pad(0.85).stick;
  input.set(left, 2); input.set(0, 4);
  input.set(right, 6); input.set(0, 7);
  input.set(C.left | C.throttle, 10);
  assert.equal(input.tick(100 / 3, 100), left | C.throttle);
  assert.equal(input.tick(200 / 3, 100), right | C.throttle);
  assert.equal(input.tick(100, 100), C.left | C.throttle);
  input.set(0, 101); input.set(C.right, 104); input.set(0, 105); input.set(right, 106);
  assert.equal(input.tick(133, 130), C.right);
  assert.equal(input.tick(166, 160), right);
});
