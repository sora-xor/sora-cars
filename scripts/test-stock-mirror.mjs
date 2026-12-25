import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, realpathSync, readdirSync, renameSync,
  rmSync, statSync, symlinkSync, truncateSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { recoverStockPublication, startStockMirror, stockPublisher } from './stock-mirror.mjs';
import { browserTranscript } from './lib/stock-browser-handoff.mjs';

const networkHex = '01'.repeat(32), sessionHex = '03'.repeat(32), transactionHashHex = '05'.repeat(32);
const base = '/v1/stock/' + networkHex + '/';
const current = sessionHex + '.norito';
const receipt = sessionHex + '/transactions/' + transactionHashHex + '.norito';
const page = (first, through) => 'history/' + first + '.norito?through=' + through;
const type = 'application/vnd.iroha.stock-observation.v1+norito';
const tip = { sessionHex, height: '3', observationBytes: Buffer.from('current bytes') };
const result = { sessionHex, transactionHashHex, height: '4', observationBytes: Buffer.from('execution bytes') };

test('browser handoff requires fresh verification on both sides and exactly one complete set of public pins', () => {
  const pins = [
    'STOCK_KEYED_CHECKPOINT_DIGEST=' + 'ab'.repeat(48),
    'STOCK_KEYED_POLICY_SHA256=' + 'cd'.repeat(32),
    'STOCK_KEYED_RECEIPT=' + [networkHex, sessionHex, '26', transactionHashHex].join(' '),
  ];
  const lines = [
    'Fresh wallet verified commissioned Stock receipt at height 24',
    ...pins,
    'Fresh wallet verified successor Stock settlement at height 26',
  ];
  assert.equal(browserTranscript(lines), pins.join('\n'));
  for (const required of lines) {
    assert.throws(() => browserTranscript(lines.filter(line => line !== required)));
    assert.throws(() => browserTranscript([...lines, required]));
  }
  for (const bad of [pins[0].slice(0, -1), pins[1].slice(0, -1), pins[2].replace(' 26 ', ' 25 '),
    pins[2].slice(0, -1) + '0', pins[2] + ' extra']) {
    assert.throws(() => browserTranscript(lines.map(line => line.split('=')[0] === bad.split('=')[0] ? bad : line)));
  }
});

async function fixture(t) {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'stock-mirror-')));
  t.after(() => rmSync(parent, { force: true, recursive: true }));
  const directory = join(parent, networkHex);
  mkdirSync(directory, { mode: 0o700 });
  const options = { networkHex, directory, port: 0 };
  const publish = stockPublisher(options);
  const server = await startStockMirror(options);
  t.after(server.close);
  assert.match(server.origin, /^http:\/\/127\.0\.0\.1:[1-9]\d*$/u);
  // Keep the raw target intact, including noncanonical inputs.
  function get(target, init = {}) {
    return new Promise((resolve, reject) => {
      const req = request(server.origin, { agent: false, path: base + target, ...init }, res => {
        const chunks = [];
        res.on('data', chunk => chunks.push(chunk));
        res.on('error', reject);
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      });
      req.on('error', reject);
      req.end();
    });
  }
  return { parent, options, publish, get, origin: server.origin };
}

test('a public review must be explicitly released for its exact session and transaction', async t => {
  const { options, publish, get } = await fixture(t);
  const review = sessionHex + '/transactions/' + transactionHashHex + '/review.norito';
  const privateFile = 'observation-' + sessionHex + '-3.stock';
  writeFileSync(join(options.directory, privateFile), Buffer.from('private'));
  publish.current(tip);
  publish.receipt(result);
  assert.equal((await get(review)).status, 404);
  assert.equal((await get(privateFile)).status, 404);
  publish.review({ ...tip, transactionHashHex });
  publish.current(result);
  const before = await get(review);
  assert.equal(before.status, 200);
  assert.equal(before.headers['content-type'], type);
  assert.equal(before.headers['x-iroha-stock-height'], tip.height);
  assert.deepEqual(before.body, tip.observationBytes);
  assert.deepEqual((await get(receipt)).body, result.observationBytes);
  assert.throws(() => publish.review(result), { code: 'EEXIST' });
  for (const target of [review.replace(sessionHex, networkHex), review.replace(transactionHashHex, networkHex),
    review.replace('review', '%72eview'), review + '?height=3', sessionHex + '/review.norito', privateFile]) {
    assert.equal((await get(target)).status, 404);
  }
});

test('current observations replace atomically, execution observations stay immutable', async t => {
  const { options, publish, get } = await fixture(t);
  assert.equal((await get(current)).status, 404);
  assert.equal((await get(receipt)).status, 404);
  publish.current(tip);
  const file = join(options.directory, 'current-' + sessionHex + '.stock');
  const original = statSync(file).ino;
  publish.current({ ...tip, observationBytes: Uint8Array.from(tip.observationBytes) });
  assert.throws(() => publish.current({ ...tip, height: '2' }), /Invalid public/);
  const conflicting = Buffer.from(tip.observationBytes);
  conflicting[conflicting.length - 1] ^= 1;
  assert.throws(() => publish.current({ ...tip, observationBytes: conflicting }), /Invalid public/);
  assert.throws(() => publish.current({ ...tip, observationBytes: Buffer.alloc(128) }), /Invalid public/);
  assert.equal(statSync(file).ino, original);
  const before = await get(current);
  assert.equal(before.status, 200);
  assert.equal(before.headers['content-type'], type);
  assert.equal(before.headers['x-iroha-stock-height'], '3');
  assert.equal(before.headers['content-length'], String(tip.observationBytes.length));
  assert.match(before.headers['cache-control'], /no-store/u);
  assert.equal(before.headers['content-encoding'], undefined);
  assert.deepEqual(before.body, tip.observationBytes);
  publish.receipt(result);
  assert.throws(() => publish.receipt({ ...result, observationBytes: Buffer.from('replacement') }), { code: 'EEXIST' });
  publish.current({ ...tip, height: '18446744073709551615', observationBytes: Buffer.from('advanced') });
  const after = await get(current), paid = await get(receipt);
  assert.equal(after.headers['x-iroha-stock-height'], '18446744073709551615');
  assert.equal(after.body.toString(), 'advanced');
  assert.equal(paid.headers['content-type'], type);
  assert.equal(paid.headers['x-iroha-stock-height'], '4');
  assert.deepEqual(paid.body, result.observationBytes);
  const files = readdirSync(options.directory);
  assert.equal(files.length, 2);
  for (const file of files) {
    const meta = statSync(join(options.directory, file));
    assert.equal(meta.mode & 0o077, 0);
    assert.equal(meta.nlink, 1);
  }
});

test('an in-flight download keeps the exact bytes for the advertised height during replacement', async t => {
  const { origin, publish } = await fixture(t);
  const observationBytes = Buffer.alloc(2 * 1024 * 1024, 0x43);
  publish.current({ ...tip, observationBytes });
  const before = await fetch(origin + base + current, { headers: { 'Accept-Encoding': 'identity' } });
  assert.equal(before.headers.get('x-iroha-stock-height'), '3');
  publish.current({ ...tip, height: '4' });
  const after = await fetch(origin + base + current, { headers: { 'Accept-Encoding': 'identity' } });
  assert.equal(after.headers.get('x-iroha-stock-height'), '4');
  assert.deepEqual(Buffer.from(await after.arrayBuffer()), tip.observationBytes);
  assert.deepEqual(Buffer.from(await before.arrayBuffer()), observationBytes);
});

test('history serves a whole batch only when it fits the requested range', async t => {
  const { get, publish } = await fixture(t);
  publish.history({ first: '1', pageBytes: Buffer.from('genesis') });
  publish.history({ first: '1', last: '3', pageBytes: Buffer.from('batch') });
  publish.history({ first: '2', pageBytes: Buffer.from('next') });
  assert.throws(() => publish.history({ first: '2', pageBytes: Buffer.of(2) }), { code: 'EEXIST' });
  for (const [first, through, body] of [[1, 2, 'genesis'], [1, 3, 'batch'], [1, 4, 'batch'], [2, 2, 'next']]) {
    const reply = await get(page(first, through));
    assert.equal(reply.status, 200);
    assert.equal(reply.headers['content-type'], 'application/x-norito');
    assert.equal(reply.headers['x-iroha-stock-height'], undefined);
    assert.equal(reply.body.toString(), body);
  }
  assert.equal((await get(page(3, 4))).status, 404);
  assert.equal((await get(page(4, 3))).status, 404);
});

test('local recovery completes interrupted immutable publications without replacing any proof', async t => {
  const { options, publish, get } = await fixture(t);
  const { directory } = options;
  publish.history({ first: '1', pageBytes: Buffer.from('one') });
  publish.history({ first: '1', last: '4', pageBytes: Buffer.from('several') });
  publish.receipt(result);
  const stage = '.stage-' + 'f'.repeat(48);
  for (const [publication, target, expected] of [
    ['history-1.stock', page(1, 2), Buffer.from('one')],
    ['batch-1.stock', page(1, 4), Buffer.from('several')],
    ['receipt-' + sessionHex + '-' + transactionHashHex + '.stock', receipt, result.observationBytes],
  ]) {
    const file = join(directory, publication);
    const inode = statSync(file).ino;
    // Exactly the on-disk state after linking the publication and before
    // unlinking its staging name. HTTP must still refuse both links.
    linkSync(file, join(directory, stage));
    assert.equal((await get(target)).status, 503);
    assert.equal((await get(stage)).status, 404);
    if (target === receipt) {
      const cli = fileURLToPath(new URL('./stock-mirror.mjs', import.meta.url));
      const output = execFileSync(process.execPath, [cli, 'recover', networkHex, directory, publication, stage]);
      assert.equal(output.toString().trim(), 'Completed interrupted Stock publication.');
    } else {
      recoverStockPublication({ ...options, publication, stage });
    }
    assert(!existsSync(join(directory, stage)));
    assert.equal(statSync(file).ino, inode);
    assert.equal(statSync(file).nlink, 1);
    assert.deepEqual((await get(target)).body, expected);
    assert.throws(() => recoverStockPublication({ ...options, publication, stage }));
  }
  assert.throws(() => publish.receipt(result), { code: 'EEXIST' });
});

test('recovery refuses unrelated files, extra links, aliases and invalid frame metadata', async t => {
  const { options, publish } = await fixture(t);
  const { directory } = options;
  const publication = 'history-1.stock', stage = '.stage-' + 'a'.repeat(48);
  const alias = '.stage-' + 'b'.repeat(48), unrelated = '.stage-' + 'c'.repeat(48);
  const recover = fields => recoverStockPublication({ ...options, publication, stage, ...fields });
  publish.history({ first: '1', pageBytes: Buffer.of(1) });
  publish.history({ first: '2', pageBytes: Buffer.of(2) });
  const output = join(directory, publication);
  const temporary = join(directory, stage);
  linkSync(output, temporary);
  linkSync(join(directory, 'history-2.stock'), join(directory, unrelated));
  symlinkSync(temporary, join(directory, alias));
  for (const fields of [{ stage: alias }, { stage: unrelated }, { stage: './' + stage },
    { publication: '../' + publication }, { publication: 'current-' + sessionHex + '.stock' }]) {
    assert.throws(() => recover(fields), /Invalid public/);
  }
  const extra = join(directory, 'extra-link');
  linkSync(output, extra);
  assert.throws(() => recover(), /Invalid public/);
  rmSync(extra);
  writeFileSync(output, Buffer.of(0, 0, 0, 0, 0, 0, 0, 2, 1));
  assert.throws(() => recover(), /Invalid public/);
  for (const file of [publication, stage, unrelated, alias]) assert(existsSync(join(directory, file)));
});

test('routes accept only the pinned network, exact IDs, canonical heights and plain GET', async t => {
  const { get, publish } = await fixture(t);
  publish.current(tip);
  publish.receipt(result);
  publish.history({ first: '1', pageBytes: Buffer.of(1) });
  for (const target of ['', '../' + current, '%2e%2e/' + current, '//' + current, current + '?a=1',
    current + '/..', current + '%00', sessionHex + '/%74ransactions/' + transactionHashHex + '.norito',
    current.replace(/^0/u, 'A'), page(0, 2), page('01', 2), page(1, 1), page(1, '02'),
    page(1, '18446744073709551616'), page(1, 3) + '&through=4', page(1, '3#4'), 'history/1.norito']) {
    assert.equal((await get(target)).status, 404, target);
  }
  assert.equal((await get('', { path: base.replace(networkHex, sessionHex) + current })).status, 404);
  for (const method of ['HEAD', 'POST', 'PUT', 'DELETE', 'OPTIONS']) {
    assert.equal((await get(current, { method })).status, 405);
  }
  for (const headers of [{ Host: 'other.invalid' }, { Cookie: 'unused' }, { Authorization: 'unused' },
    { Range: 'bytes=0-5' }, Object.fromEntries(Array.from({ length: 33 }, (_, i) => ['x-' + i, 'v']))]) {
    const response = await get(current, { headers });
    assert.equal(response.status, 400);
    assert.equal(response.body.byteLength, 0);
  }
  assert.deepEqual((await get(current)).body, tip.observationBytes);
});

test('refuses linked files, a replaced public root and malformed or oversized stored frames', async t => {
  const { get, options, parent } = await fixture(t);
  const file = join(options.directory, 'current-' + sessionHex + '.stock');
  const outside = join(parent, 'unpublished');
  writeFileSync(outside, Buffer.concat([Buffer.of(0, 0, 0, 0, 0, 0, 0, 2), Buffer.from('private')]));
  for (const link of [symlinkSync, linkSync]) {
    link(outside, file);
    const blocked = await get(current);
    assert.equal(blocked.status, 503);
    assert.equal(blocked.body.byteLength, 0);
    rmSync(file);
  }
  for (const data of [Buffer.alloc(8), Buffer.alloc(9)]) {
    writeFileSync(file, data);
    assert.equal((await get(current)).status, 503);
  }
  truncateSync(file, 64 * 1024 * 1024 + 9);
  assert.equal((await get(current)).status, 503);
  const moved = join(parent, 'moved');
  renameSync(options.directory, moved);
  symlinkSync(moved, options.directory);
  await assert.rejects(startStockMirror(options), /Invalid public/);
  assert.equal((await get(current)).status, 503);
});

test('bad local configuration or impossible frame bounds cannot publish', async t => {
  const { publish, options, parent } = await fixture(t);
  for (const fields of [{ networkHex: sessionHex }, { directory: parent }, { port: 65536 }, { port: -1 }]) {
    await assert.rejects(startStockMirror({ ...options, ...fields }), /Invalid public/);
  }
  for (const fields of [{ height: '1' }, { height: '2.0' }, { height: '18446744073709551616' },
    { sessionHex: '../' }, { observationBytes: Buffer.alloc(0) }]) {
    assert.throws(() => publish.current({ ...tip, ...fields }), /Invalid public/);
  }
  assert.throws(() => publish.receipt({ ...result, transactionHashHex: 'bad' }), /Invalid public/);
  for (const [first, last] of [['1', '257'], ['0', '1'], ['2', '1'], ['2', '02']]) {
    assert.throws(() => publish.history({ first, last, pageBytes: Buffer.of(1) }), /Invalid public/);
  }
  assert.deepEqual(readdirSync(options.directory), []);
  chmodSync(options.directory, 0o777);
  assert.throws(() => publish.current(tip), /Invalid public/);
  assert.equal(existsSync(join(options.directory, 'current-' + sessionHex + '.stock')), false);
});
