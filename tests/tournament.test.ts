import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCup, ROUND_STAKES, roundTrack, scoreRound, standings, type Cup } from '../src/network/tournament';

const id = (digit: string) => 'hash:' + digit.repeat(64) + '#ABCD';
const empty: Cup = { track: 2, capacity: 3, results: [] };
const first = { sessionId: id('1'), accounts: ['B', 'A', 'C'], winners: [0, 2] };
const second = { sessionId: id('3'), accounts: ['C', 'B', 'A'], winners: [0] };
const third = { sessionId: id('F'), accounts: ['A', 'C', 'B'], winners: [2] };

test('a cup rotates circuits, raises each stake and scores tied winners by account', () => {
  assert.deepEqual(ROUND_STAKES, ['1', '2', '4']);
  assert.deepEqual([0, 1, 2].map(i => roundTrack(empty, i)), [2, 0, 1]);
  assert.deepEqual(standings(empty), []);
  const pending = { ...empty, sessionId: first.sessionId };
  const one = scoreRound(pending, { ...first, track: 2, stake: '1' });
  assert.deepEqual(one, { ...empty, results: [first] });
  assert.deepEqual(pending, { ...empty, sessionId: first.sessionId });
  const two = scoreRound(one, { ...second, track: 0, stake: '2' });
  assert.deepEqual(standings(two), [{ account: 'C', wins: 2 }, { account: 'B', wins: 1 }, { account: 'A', wins: 0 }]);
  const final = scoreRound(two, { ...third, track: 1, stake: '4' });
  assert.deepEqual(standings(final), [{ account: 'B', wins: 2 }, { account: 'C', wins: 2 }, { account: 'A', wins: 0 }]);
  assert.deepEqual(parseCup(JSON.parse(JSON.stringify(final))), final);
  assert.equal(parseCup({ ...final, sessionId: id('D') }), null);
  assert.throws(() => scoreRound(final, { ...third, track: 2, stake: '1' }));
});

test('only a matching new session with the full original roster advances a cup', () => {
  const one = { ...empty, results: [first] };
  const result = { ...second, track: 0, stake: '2' };
  assert.throws(() => scoreRound({ ...one, sessionId: third.sessionId }, result));
  for (const change of [
    { track: 2 }, { stake: '1' }, { stake: '2.0' }, { sessionId: first.sessionId },
    { accounts: ['B', 'A'] }, { accounts: ['B', 'A', 'D'] }, { accounts: ['B', 'A', 'A'] },
    { winners: [] }, { winners: [0, 0] }, { winners: [-1] }, { winners: [3] }, { winners: [1.5] },
  ]) assert.throws(() => scoreRound(one, { ...result, ...change }));
  assert.deepEqual(one.results, [first]);
});

test('stored progress rejects malformed IDs, repeated sessions and invalid round data', () => {
  const one = { ...empty, results: [first] };
  const pending = { ...one, sessionId: second.sessionId };
  assert.deepEqual(parseCup(pending), pending);
  for (const sessionId of [null, '', 'bad', id('0'), id('a'), id('1').slice(0, -1), id('1') + '0', id('1'), id('1').replace('ABCD', 'FFFF')]) {
    assert.equal(parseCup({ ...one, sessionId }), null);
  }
  for (const invalid of [null, [], {}]) assert.equal(parseCup(invalid), null);
  for (const invalid of [{ track: -1 }, { track: 3 }, { track: 1.5 }, { capacity: 1 },
    { capacity: 9 }, { capacity: 2.5 }, { results: null }, { results: [null] }, { results: [first, first] },
    { results: [first, second, third, { ...first, sessionId: id('D') }] }]) {
    assert.equal(parseCup({ ...empty, ...invalid }), null);
  }
  for (const change of [
    { sessionId: id('2') }, { winners: null }, { winners: ['1'] }, { winners: Array(1) },
    { accounts: null }, { accounts: ['A', 'B', 3] }, { accounts: ['A', 'B', ''] },
    { accounts: ['A', 'B', ' C'] }, { accounts: ['A', 'B', 'C'.repeat(16_385)] },
  ]) assert.equal(parseCup({ ...empty, results: [{ ...first, ...change }] }), null);
});

test('two and eight driver grids can tie without retaining references to input arrays', () => {
  for (const capacity of [2, 8]) {
    const winners = Array.from({ length: capacity }, (_, i) => i);
    const accounts = winners.map(i => 'driver-' + i);
    const cup = scoreRound({ ...empty, capacity }, { sessionId: id('5'), accounts, winners, track: 2, stake: '1' });
    accounts.reverse();
    winners.pop();
    assert.deepEqual(standings(cup), Array.from({ length: capacity }, (_, i) => ({ account: 'driver-' + i, wins: 1 })));
  }
});
