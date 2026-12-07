import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The SDK loads its native addon from a private verified copy (175 MB) in the
// temporary directory. Every process that loaded it used to leave that copy
// behind: 919 copies (161 GB) in two days of suite runs in December 2026.
const nativeLoader = new URL('./native.js', import.meta.resolve('@iroha/iroha-js')).href;
const loadInChild = `
import { readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
const { getNativeBinding } = await import(process.argv[1]);
const binding = getNativeBinding();
console.log(JSON.stringify({ exports: Object.keys(binding).length, whileLoaded: readdirSync(tmpdir()) }));
`;
const copyName = `${'a'.repeat(64)}.node`;
const hours = (count: number) => new Date(Date.now() - count * 3_600_000);

function plant(root: string, name: string, files: string[], modified: Date) {
  const directory = join(root, name);
  mkdirSync(directory, { mode: 0o700 });
  for (const file of files) {
    writeFileSync(join(directory, file), 'not a native module');
    utimesSync(join(directory, file), modified, modified);
  }
  utimesSync(directory, modified, modified);
  return directory;
}

test('a process that loads the native binding leaves no verified copy and removes abandoned ones', t => {
  const root = mkdtempSync(join(tmpdir(), 'sora-native-snapshot-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const temporary = join(root, 'tmp'), elsewhere = join(root, 'elsewhere');
  mkdirSync(temporary); mkdirSync(elsewhere);

  // Left by loaders that were killed before they removed their own copy.
  const abandoned = plant(temporary, 'iroha-js-host-stale0', [copyName], hours(2));
  const abandonedEmpty = plant(temporary, 'iroha-js-host-empty0', [], hours(2));
  // Another loader may be between writing its copy and loading it.
  const inUse = plant(temporary, 'iroha-js-host-fresh0', [copyName], new Date());
  // Anything that is not exactly one loader's copy is somebody else's.
  const foreignFile = plant(temporary, 'iroha-js-host-other0', ['notes.txt'], hours(2));
  const extraFile = plant(temporary, 'iroha-js-host-extra0', [copyName, 'notes.txt'], hours(2));
  const otherName = plant(temporary, 'iroha-js-host-longer00', [copyName], hours(2));
  const linkTarget = plant(elsewhere, 'target', [copyName], hours(2));
  const link = join(temporary, 'iroha-js-host-linked');
  symlinkSync(linkTarget, link);
  const kept = [inUse, foreignFile, extraFile, otherName, link].sort();

  const output = execFileSync(process.execPath, ['--input-type=module', '-e', loadInChild, nativeLoader], {
    encoding: 'utf8',
    env: { ...process.env, NODE_OPTIONS: '', TMPDIR: temporary, TEMP: temporary, TMP: temporary },
  });
  const report = JSON.parse(output) as { exports: number; whileLoaded: string[] };
  assert.ok(report.exports > 0, 'the binding loaded from its verified copy');

  const expected = kept.map(path => path.slice(temporary.length + 1));
  // Windows keeps a loaded addon locked, so its copy stays while the process lives.
  if (process.platform !== 'win32') {
    assert.deepEqual(report.whileLoaded.sort(), expected, 'the copy is removed as soon as it is loaded');
    assert.deepEqual(readdirSync(temporary).sort(), expected, 'nothing is left after the process exits');
  }
  assert.equal(existsSync(abandoned), false);
  assert.equal(existsSync(abandonedEmpty), false);
  for (const path of kept) assert.equal(existsSync(path), true, path);
  assert.deepEqual(readdirSync(linkTarget), [copyName]);
  assert.deepEqual(readdirSync(extraFile).sort(), [copyName, 'notes.txt'].sort());
});
