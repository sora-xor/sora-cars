import test from 'node:test';
import assert from 'node:assert/strict';
import { TECH_NODES, forkSibling, tuneFor } from '../src/game/garage-tech';
import { driftRate, effectLines, partChips } from '../src/game/part-effects';

test('a body swap separates power from launch traction and wet grip from wind resistance', () => {
  const light = partChips('body-light', 'body-armor'), armor = partChips('body-armor', 'body-light');
  for (const [label, sign] of [
    ['POWER', 1], ['GRIP', 1], ['WET GRIP', 1], ['WIND RESISTANCE', -1], ['LOW-SPEED PULL', -1], ['TOUGHNESS', -1],
  ] as const) {
    const gain = light.find(c => c.label.en === label)!.level;
    assert.equal(Math.sign(gain), sign, label);
    assert.equal(armor.find(c => c.label.en === label)!.level, -gain, label);
  }
  assert.ok(!partChips('body-light').some(c => c.id === 'wind' || c.id === 'pull'), 'no lost armor on first purchase');
});

test('swap chips show burst and refill trade-offs and lost mechanics', () => {
  const big = partChips('turbo-big', 'turbo-twin'), twin = partChips('turbo-twin', 'turbo-big');
  for (const id of ['boost', 'burst'] as const) {
    assert.ok(big.some(c => c.id === id && c.level > 0));
    assert.ok(twin.some(c => c.id === id && c.level < 0));
  }
  assert.ok(big.some(c => c.id === 'refill' && c.level < 0));
  assert.ok(twin.some(c => c.id === 'refill' && c.level > 0));
  assert.ok(big.some(c => c.id === 'antilag' && c.level < 0 && c.label.en === 'LESS BOOST KICK'));
  assert.ok(twin.some(c => c.id === 'antilag' && c.level === 0));
  const rally = partChips('chassis-rally', 'chassis-touge');
  assert.ok(rally.some(c => c.id === 'drift' && c.level < 0 && c.label.en === 'LESS DRIFT CHARGE'));
  assert.ok(!partChips('chassis-rally').some(c => c.id === 'drift'));
});

test('each fork compares only its own options and presents gains before losses', () => {
  for (const node of TECH_NODES.filter(part => part.fork)) {
    const chips = partChips(node.id, forkSibling(node.id)!.id);
    assert.ok(chips.some(c => c.level >= 0) && chips.some(c => c.level < 0), node.id);
    assert.equal(new Set(chips.map(c => c.id)).size, chips.length);
    assert.deepEqual(chips, [...chips].sort((a, b) => b.level - a.level));
  }
  assert.throws(() => partChips('body-light', 'engine-torque'), RangeError);
  assert.throws(() => partChips('engine-intake', 'engine-intake'), RangeError);
});

test('drift charge rates match the detail panel including a setup and LSD together', () => {
  const stock = tuneFor([]);
  assert.equal(driftRate(stock), '—');
  for (const [ids, expected] of [
    [['chassis-touge'], '+18%'], [['chassis-lsd'], '+12%'], [['chassis-touge', 'chassis-lsd'], '+30%'],
  ] as const) {
    const tuned = tuneFor(ids);
    assert.equal(driftRate(tuned), expected);
    assert.equal(effectLines(stock, tuned).find(line => line.field === 'driftCharge')!.after, expected);
  }
});
