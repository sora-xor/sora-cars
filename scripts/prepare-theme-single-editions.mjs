import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { nftContentHashV1 } from '@iroha/iroha-js/nft';
import { releaseMusicCatalog } from '../src/chain/catalog.ts';
import { prepareMusicEdition } from '../src/chain/music-release.ts';
import { musicSleeves, MUSIC_LICENSE, MUSIC_SONGS } from '../src/game/music-catalog.ts';
import { THEME_SINGLES } from '../src/game/theme-singles.ts';

// Unsigned local edition candidates for the story-theme singles, as artifacts/music-sr031-unsigned-editions.json
// was prepared for SR-031: the same collection, issuer, network and expiry, with the new SKUs' exact metadata.
// Nothing is minted, signed or submitted.   npx tsx scripts/prepare-theme-single-editions.mjs
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const base = JSON.parse(await readFile(path.join(root, 'artifacts/music-sr031-unsigned-editions.json'), 'utf8'));
const catalog = releaseMusicCatalog(JSON.stringify(base.collection), base.application_id, base.payment_asset);
const seller = base.collection.sellers[0];
for (const single of THEME_SINGLES) {
  const song = MUSIC_SONGS.find(item => item.file === single.file), number = song.track + 1, items = musicSleeves(song.sku);
  const editions = items.map(item => {
    const nftId = `track_${number}${item.sleeve === 'ura' ? '_ura' : ''}_e001$${base.collection.domain}`;
    // A deterministic offer identity for the candidate; check it is unused before signing.
    const offerId = nftContentHashV1({ sora_cars_offer: 'unsigned-local-candidate', catalog: single.catalog, sku: item.sku, edition: 'e001' });
    return prepareMusicEdition({ catalog, networkId: base.network_id, seller, licensor: base.collection.licensor, sku: item.sku, nftId, offerId, expiresAtHeight: base.expires_at_height });
  });
  const files = [song.assets.wav.path, song.assets.mp3.path, song.assets.preview.path, items[0].artwork.path, MUSIC_LICENSE.path, items[1].artwork.path];
  const checked = {};
  for (const file of files) checked[file] = sha(await readFile(path.join(root, 'public', file)));
  const record = { schema: base.schema, artist: base.artist, catalog_number: single.catalog, state: 'unsigned-local-candidate', network_id: base.network_id,
    collection: base.collection, application_id: base.application_id, payment_asset: base.payment_asset, expires_at_height: base.expires_at_height,
    expiry_source: 'Inherited from the SR-031 unsigned Taira candidate. Check future height and unused edition and offer IDs before signing.',
    checked_files: checked, editions };
  const out = path.join(root, `artifacts/music-${single.catalog.toLowerCase().replace('-', '')}-unsigned-editions.json`);
  await writeFile(out, JSON.stringify(record, null, 2) + '\n');
  process.stdout.write(`${path.relative(root, out)}: ${editions.map(edition => `${edition.sku} ${edition.content_hash}`).join(', ')}\n`);
}
