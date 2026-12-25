// Offline Stock tool. Never obtain the expected digest from the witness.
import { createHash } from 'node:crypto';
import { closeSync, fstatSync, mkdirSync, openSync, readSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeGameValueV1 } from '@iroha/iroha-js/game';
import { buildStockProof, parseRaceProofBundle, type RaceProofBundle } from '../src/chain/proof';
import { PROOF_BUNDLE_JSON_LIMIT, PUBLIC_REPLAY_JSON_LIMIT } from '../src/chain/proof-limits';
import { parseRaceRecord } from '../src/chain/races';

function json(path: string, limit: number) {
  const fd = openSync(path, 'r');
  try {
    const { size } = fstatSync(fd);
    if (size <= 0 || size > limit) throw new Error('Invalid input size');
    const bytes = Buffer.alloc(size);
    let offset = 0;
    while (offset < size) {
      const read = readSync(fd, bytes, offset, size - offset, null);
      if (!read) throw new Error('Short read');
      offset += read;
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } finally {
    closeSync(fd);
  }
}
export function stockCli(args: string[]) {
  const [mode, sourcePath, pin, witnessPath, directory] = args;
  if (mode !== 'build' && mode !== 'verify' || args.length !== (mode === 'build' ? 5 : 4)) {
    throw new Error('Usage: stock:proof build SOURCE.json EXPECTED_RECORD_SHA3_384 PUBLIC_REPLAY.json NEW_DIRECTORY | verify SOURCE.json EXPECTED_RECORD_SHA3_384 BUNDLE.json');
  }
  if (!/^[0-9a-f]{96}$/.test(pin)) throw new Error('A lowercase 48-byte record pin is required');
  const record = parseRaceRecord(json(sourcePath, PUBLIC_REPLAY_JSON_LIMIT));
  const bytes = encodeGameValueV1('GameSessionRecordV1', record.source_record);
  if (createHash('sha3-384').update(bytes).digest('hex') !== pin) throw new Error('The independently pinned record differs');
  let result: RaceProofBundle;
  if (mode === 'build') {
    const witness = json(witnessPath, PUBLIC_REPLAY_JSON_LIMIT);
    if (witness.kind !== 'sora-cars-public-replay' || witness.version !== 1 || !witness.history_evidence || !Array.isArray(witness.pq_signatures)) {
      throw new Error('Incomplete public Stock replay or certificate');
    }
    // Ignore the endpoint view embedded in a spectator export.
    result = buildStockProof(record.source_record, witness.replay, witness.history_evidence, witness.pq_signatures);
    const { proof, outcome } = result;
    mkdirSync(directory);
    const save = (name: string, data: string | Uint8Array) => writeFileSync(join(directory, name), data, { flag: 'wx' });
    save('record.bin', bytes);
    save('envelope.bin', encodeGameValueV1('ExecutionProofEnvelopeV1', proof));
    save('outcome.bin', encodeGameValueV1('GameOutcomeV1', outcome));
    save('bundle.json', JSON.stringify({ proof, outcome }) + '\n');
  } else {
    result = parseRaceProofBundle(json(witnessPath, PROOF_BUNDLE_JSON_LIMIT), record);
  }
  return { session: record.race_id, terminal: result.outcome.terminal_tick, through: record.next_tick,
    winners: result.outcome.winner_slots, outcome: result.proof.statement.outcome_commitment, finality: 'requires independent verification' };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(JSON.stringify(stockCli(process.argv.slice(2)))); }
  catch (error) {
    console.error('Stock rejected:', error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
