import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { constants } from 'node:os';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

test('the capture lock reports normal exits and timeouts', { skip: process.platform === 'win32' }, () => {
  const lock = fileURLToPath(new URL('./capture-lock.sh', import.meta.url));
  function run(code) {
    const child = spawnSync(lock, ['perl', '-e', code], { encoding: 'utf8' });
    if (child.error) throw child.error;
    assert.equal(child.signal, null, child.stderr);
    return child.status;
  }
  assert.equal(run('exit 0'), 0);
  assert.equal(run('exit 7'), 7);
  // Send the signal from the performance script's alarm without waiting for the timer.
  assert.equal(run('kill "ALRM", $$'), 128 + constants.signals.SIGALRM);
});
