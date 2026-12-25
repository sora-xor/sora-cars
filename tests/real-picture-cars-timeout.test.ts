import assert from 'node:assert/strict';
import test from 'node:test';
import { carPartBytes, trackCoupeShell } from '../src/game/three/real/car-part-bytes';

test('a blocked loading screen gives queued car details time to reach the fleet', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const buffer = new ArrayBuffer(48);
  let signal: AbortSignal | undefined;
  let deliver!: () => void;
  const response = new Response(buffer);
  t.mock.method(globalThis, 'fetch', (_url: string, options: RequestInit) => {
    signal = options.signal!;
    return new Promise<Response>(resolve => { deliver = () => resolve(response); });
  });
  const bytes = carPartBytes('/', 'hatch.glb');
  // The main thread was busy for twelve seconds and has just yielded.
  t.mock.timers.setTime(12000);
  t.mock.timers.tick(1);
  assert.equal(signal?.aborted, false);
  deliver();
  assert.equal((await bytes).byteLength, buffer.byteLength);
  t.mock.timers.tick(20000);
  assert.equal(signal?.aborted, false);
});

test('a stalled detail download gets its own deadline after the shell loads', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let signal!: AbortSignal;
  const response = new Response();
  t.mock.method(globalThis, 'fetch', async (_url: string, options: RequestInit) => {
    signal = options.signal!;
    return response;
  });
  t.mock.method(response, 'arrayBuffer', () => new Promise<ArrayBuffer>((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason));
  }));
  let finishShell!: () => void;
  const shell = trackCoupeShell(new Promise<void>(resolve => { finishShell = resolve; }));
  const bytes = carPartBytes('/', 'valance.glb');
  await Promise.resolve();
  for (let i = 0; i < 12; i++) t.mock.timers.tick(1000);
  assert.equal(signal.aborted, false);
  finishShell();
  await shell;
  for (let i = 0; i < 7; i++) t.mock.timers.tick(1000);
  t.mock.timers.tick(999);
  assert.equal(signal.aborted, false);
  t.mock.timers.tick(1);
  assert.equal(signal.aborted, true);
  await assert.rejects(bytes, { name: 'TimeoutError' });
});
