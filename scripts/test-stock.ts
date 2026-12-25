import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { encodeGameValueV1 } from '@iroha/iroha-js/game';
import { stockFixture } from '../tests/helpers/stock-proof';
import { parseRaceProofBundle } from '../src/chain/proof';
import { stockCli } from './stock-proof';

const bench = process.argv.includes('--bench');
const cargo = ['build', '--release', '--locked', '--manifest-path', 'native/stock/Cargo.toml', '--bin', 'stock-replay'];
if (bench) cargo.push('--example', 'cost');
execFileSync('cargo', cargo, { stdio: 'inherit' });
const dir = resolve(process.env.CARGO_TARGET_DIR ?? 'native/stock/target', 'release');
const binary = join(dir, 'stock-replay');
function run(players: number, ticks: number, trackId: number) {
  const work = mkdtempSync(join(tmpdir(), 'stock-check-'));
  try {
    const { source, record, replay, evidence, signatures, proof, outcome } = stockFixture({ players, ticks, trackId });
    const pin = createHash('sha3-384').update(encodeGameValueV1('GameSessionRecordV1', source)).digest('hex');
    const sourcePath = join(work, 'source.json'), replayPath = join(work, 'replay.json'), output = join(work, 'export');
    writeFileSync(sourcePath, JSON.stringify(source));
    writeFileSync(replayPath, JSON.stringify({ kind: 'sora-cars-public-replay', version: 1,
      record: { untrusted: true }, replay, history_evidence: evidence, pq_signatures: signatures }));
    const built = stockCli(['build', sourcePath, pin, replayPath, output]);
    const bundle = join(output, 'bundle.json');
    assert.deepEqual(stockCli(['verify', sourcePath, pin, bundle]), built);
    const badPin = '0'.repeat(96);
    assert.throws(() => stockCli(['verify', sourcePath, badPin, bundle]), /pinned record/);
    const checked = JSON.parse(execFileSync(binary, [output, pin], { encoding: 'utf8' }));
    assert.equal(checked.terminal, ticks);
    assert.equal(checked.through, source.next_tick);
    assert.deepEqual(checked.winners, outcome.winner_slots);
    assert.equal('game384:' + checked.transcript.toUpperCase(), proof.statement.transcript_root);
    assert.equal('game384:' + checked.outcome.toUpperCase(), proof.statement.outcome_commitment);
    console.log(`Verified ${players} drivers, track ${trackId}, tick ${ticks}, frontier ${source.next_tick}, ${proof.proof_bytes.length} payload bytes`);
    if (bench) {
      execFileSync(join(dir, 'examples/cost'), [output], { stdio: 'inherit' });
      return;
    }
    const reject = (expectedPin = pin) => {
      const result = spawnSync(binary, [output, expectedPin], { encoding: 'utf8' });
      assert.equal(result.status, 1, 'must reject without panicking or aborting');
      assert.match(result.stderr, /Stock rejected/);
    };
    reject(badPin);
    const outcomePath = join(output, 'outcome.bin');
    const saved = readFileSync(outcomePath);
    writeFileSync(outcomePath, saved.subarray(0, -1));
    reject();
    writeFileSync(outcomePath, saved);
    const signatureStart = 54 + source.next_tick * players;
    for (const index of [0, 4, 52, 54, signatureStart - 1, signatureStart, signatureStart + 3309, proof.proof_bytes.length - 1]) {
      const edited = structuredClone(proof);
      edited.proof_bytes[index] ^= 1;
      assert.throws(() => parseRaceProofBundle({ proof: edited, outcome }, record));
      writeFileSync(join(output, 'envelope.bin'), encodeGameValueV1('ExecutionProofEnvelopeV1', edited));
      reject();
    }
  } finally { rmSync(work, { recursive: true, force: true }); }
}
if (bench) {
  run(2, 8100, 0);
  run(8, 8100, 0);
} else {
  run(2, 18, 0);
  run(3, 6, 1);
  run(8, 24, 2);
}
