import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = new URL('../', import.meta.url);
const game = 'vendor/iroha/crates/iroha_execution_stark/src/games/';
// Only the verification relation belongs here. Proving, packing, GPU and
// benchmark implementations have their own build provenance.
export const stockSources = [
  'native/stock/profile.txt', 'native/stock/src/lib.rs', 'native/stock/src/commitments.rs', 'native/stock/src/source.rs',
  game + 'race_v1.rs', game + 'race_v1_roads.rs',
];
export function stockProfile(read = name => readFileSync(new URL(name, root))) {
  const h = createHash('sha3-384').update('sora-cars/stock/profile/v1\0');
  const sources = {};
  for (const path of stockSources) {
    let bytes = read(path);
    if (path === game + 'race_v1.rs') {
      const boundary = bytes.indexOf('/// Replays the race,');
      if (boundary < 0) throw new Error('Review the pinned simulation boundary.');
      bytes = bytes.subarray(0, boundary);
    }
    const digest = createHash('sha3-384').update(bytes).digest();
    h.update(path).update('\0').update(digest);
    sources[path] = digest.toString('hex');
  }
  const commitment = h.digest();
  const id = Buffer.from(commitment.subarray(0, 32));
  id[31] |= 1; // Iroha registry index. The full digest binds the execution.
  return { profileId: id.toString('hex'), commitment: commitment.toString('hex'), sources, cryptographicQualification: false };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const path = new URL('src/game/generated/stock-profile.json', root);
  const data = JSON.stringify(stockProfile(), null, 2) + '\n';
  if (process.argv[2] === '--write') writeFileSync(path, data);
  else if (readFileSync(path, 'utf8') !== data) throw new Error('Stale Stock profile. Review the consensus changes before running npm run stock:profile.');
}
