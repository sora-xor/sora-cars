// Cross-repository parity vectors for Iroha's public-input Stock adapter.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { strict as assert } from 'node:assert';
import { botControl, createRace, raceFinished, stepRace } from '../src/game/engine';

const [iroha, mode] = process.argv.slice(2);
if (!iroha || (mode !== undefined && mode !== '--write')) {
  throw new Error('Usage: tsx scripts/stock-iroha-fixtures.ts <iroha checkout> [--write]');
}
const base = resolve(iroha, 'crates/iroha_core_privacy');
assert.match(readFileSync(resolve(base, 'Cargo.toml'), 'utf8'), /name\s*=\s*"iroha_core_privacy"/);
const directory = resolve(base, 'tests/fixtures/stock');
if (mode === '--write') mkdirSync(directory, { recursive: true });
for (const [track, name] of ['tokyo', 'harbor', 'sakura'].entries()) {
  const state = createRace(track, 2);
  const controls: number[] = [];
  while (!raceFinished(state)) {
    const words = state.cars.map(car => botControl(state, car.slot));
    controls.push(...words);
    stepRace(state, words);
  }
  const ticks = state.cars.map(car => car.finishTick);
  assert.ok(ticks.every(tick => tick !== null));
  assert.equal(state.tick % 6, 0);
  assert.ok(state.tick <= 8100 - 12);
  const file = resolve(directory, name + '.controls');
  const bytes = Buffer.from(controls);
  if (mode === '--write') writeFileSync(file, bytes);
  assert.deepEqual(readFileSync(file), bytes);
  console.log(name, state.tick, ticks);
}
