import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { blake3 } from '@noble/hashes/blake3';
import { Blake3 } from '../scripts/lib/blake3.mjs';
import { cloneFiles, cloneTree, digestFile, mapParallel } from '../scripts/lib/release-files.mjs';

const oracle = (bytes: Uint8Array) => Buffer.from(blake3(bytes)).toString('hex');
async function directory(t: test.TestContext) {
  const path = await mkdtemp(join(tmpdir(), 'sora-cars-release-files-'));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

test('BLAKE3 matches the reference at every block, chunk and subtree boundary', () => {
  assert.equal(new Blake3().digest().toString('hex'), 'af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262');
  const bytes = randomBytes(70 * 1024);
  const lengths = [0, 1, 3, 4, 63, 64, 65, 127, 128, 129, 1023, 1024, 1025, 1088, 2047, 2048, 2049, 3072, 3073, 4096, 4097, 5120, 7168, 8192, 8193, 16384, 31744, 65536, 65537, bytes.length];
  for (const length of lengths) assert.equal(new Blake3().update(bytes.subarray(0, length)).digest().toString('hex'), oracle(bytes.subarray(0, length)), `${length} bytes`);
});

test('BLAKE3 does not depend on how the input is split or aligned', () => {
  const bytes = randomBytes(40_000), expected = oracle(bytes);
  for (const size of [1, 7, 64, 1000, 1024, 1025, 4096, 30_001]) {
    const hash = new Blake3();
    for (let at = 0; at < bytes.length; at += size) hash.update(bytes.subarray(at, at + size));
    assert.equal(hash.digest().toString('hex'), expected, `${size}-byte updates`);
  }
  const shifted = new Uint8Array(bytes.length + 3);
  for (const offset of [1, 2, 3]) {
    shifted.set(bytes, offset);
    assert.equal(new Blake3().update(shifted.subarray(offset, offset + bytes.length)).digest().toString('hex'), expected, `offset ${offset}`);
  }
});

test('file digests read across stream chunks', async t => {
  const path = join(await directory(t), 'file.bin'), bytes = randomBytes(3 * 1024 * 1024 + 17);
  await writeFile(path, bytes);
  assert.equal(await digestFile(path), createHash('sha256').update(bytes).digest('hex'));
  assert.equal(await digestFile(path, 'blake3'), oracle(bytes));
});

test('parallel work keeps its order and its limit, and finishes started work before failing', async () => {
  let running = 0, most = 0, finished = 0;
  const work = async (value: number) => {
    most = Math.max(most, ++running);
    await new Promise(resolve => setTimeout(resolve, value % 3)); running--; finished++;
    if (value === 5) throw new Error('five');
    return value * 2;
  };
  assert.deepEqual(await mapParallel([1, 2, 3, 4], work, 2), [2, 4, 6, 8]);
  assert.equal(most, 2); finished = 0;
  await assert.rejects(mapParallel([3, 5, 7, 8, 9, 10, 11], work, 2), /five/);
  assert.equal(running, 0); assert.ok(finished < 7, 'no new work starts after a failure');
  assert.deepEqual(await mapParallel([], work), []);
});

test('cloned trees and files are independent copies', async t => {
  const root = await directory(t), source = join(root, 'source'), tree = join(root, 'tree'), files = join(root, 'files');
  await mkdir(join(source, 'deep/er'), { recursive: true });
  await writeFile(join(source, 'a.txt'), 'a'); await writeFile(join(source, 'deep/er/-b c.txt'), 'b');
  await mkdir(tree); await writeFile(join(tree, 'a.txt'), 'stale'); await writeFile(join(tree, 'other.txt'), 'kept');
  await cloneTree(source, tree);
  assert.equal(await readFile(join(tree, 'a.txt'), 'utf8'), 'a', 'a file of the same name is replaced');
  assert.equal(await readFile(join(tree, 'other.txt'), 'utf8'), 'kept');
  assert.equal(await readFile(join(tree, 'deep/er/-b c.txt'), 'utf8'), 'b');
  await cloneFiles(['a.txt', 'deep/er/-b c.txt'].map(path => ({ source: join(source, path), target: join(files, 'moved', path) })));
  await writeFile(join(source, 'a.txt'), 'changed later');
  assert.equal(await readFile(join(files, 'moved/a.txt'), 'utf8'), 'a');
  assert.equal(await readFile(join(tree, 'a.txt'), 'utf8'), 'a');
  assert.equal((await stat(join(files, 'moved/deep/er/-b c.txt'))).size, 1);
  if (process.platform === 'darwin') await assert.rejects(cloneFiles([{ source: join(source, 'a.txt'), target: join(files, 'renamed.txt') }]), /keep its name/);
});
