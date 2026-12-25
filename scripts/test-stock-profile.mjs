import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { stockProfile } from './stock-profile.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const pinned = JSON.parse(read('src/game/generated/stock-profile.json'));
const changed = (suffix, mutate) => stockProfile(path => path.endsWith(suffix) ? mutate(read(path)) : read(path));

test('browser and native verifier are pinned to the checked-in profile', () => {
  assert.deepEqual(stockProfile(), pinned);
  assert.equal(pinned.cryptographicQualification, false);
  assert.equal(pinned.commitment.length, 96);
});

test('the verifier, consensus rules, roads and integer physics change the profile', () => {
  for (const source of ['profile.txt', 'lib.rs', 'source.rs', 'commitments.rs', 'race_v1_roads.rs', 'race_v1.rs']) {
    const other = changed(source, data => Buffer.concat([Buffer.of(0), data]));
    assert.notEqual(other.profileId, pinned.profileId, source);
    assert.notEqual(other.commitment, pinned.commitment, source);
  }
});

test('prover implementation and machine-specific build choices are outside the profile', () => {
  const other = changed('race_v1.rs', data => Buffer.concat([data, Buffer.from('// alternate proving backend')]));
  assert.deepEqual(other, pinned);
  assert(Object.keys(pinned.sources).every(path => !/gpu|prover|target|bench|examples|\.lock$/.test(path)));
  assert.throws(() => changed('race_v1.rs', () => Buffer.alloc(0)), /simulation boundary/);
});
