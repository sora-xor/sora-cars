import { fixturePqKey, fixturePqSeed } from '../tests/helpers/peer-pq.ts';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { gameHashLiteralV1 } from '@iroha/iroha-js/game';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { launchChromium } from './lib/browser-launch.mjs';
import { ed25519 } from '@noble/curves/ed25519';
import { NetworkId } from '@iroha/iroha-js/connect-browser';
import { raceHashLiteralV1 } from '@iroha/iroha-js/race';
import { formatGameCommitmentLiteralV1 } from '@iroha/iroha-js/game-certificates';
import { createSignalingRelay } from './signaling.mjs';
const nativeProfile = JSON.parse(readFileSync(new URL('../src/game/generated/stock-profile.json', import.meta.url), 'utf8')).profileId;
const profileId = gameHashLiteralV1(Buffer.from(nativeProfile, 'hex'));
const origin = process.env.SORA_CARS_TEST_ORIGIN ?? 'http://127.0.0.1:5173';
// Evidence goes to output/browser/spectator and artifacts/ unless SORA_CARS_TEST_OUTPUT names a folder for both.
const evidence = process.env.SORA_CARS_TEST_OUTPUT ?? 'output/browser/spectator';
const reportPath = process.env.SORA_CARS_TEST_OUTPUT ? `${evidence}/spectator-browser.json` : 'artifacts/spectator-browser.json';
// Screenshots happen after every check. A loaded machine can make them slow; a longer deadline is recorded in the report.
const screenshotTimeoutMs = Number(process.env.SORA_CARS_TEST_SCREENSHOT_TIMEOUT_MS ?? 30_000);
assert.ok(Number.isSafeInteger(screenshotTimeoutMs) && screenshotTimeoutMs >= 1_000 && screenshotTimeoutMs <= 600_000, 'SORA_CARS_TEST_SCREENSHOT_TIMEOUT_MS must be 1000-600000');
const source = { revision: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  treeChanges: execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).split('\n').filter(Boolean).length,
  scriptSha256: createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex'), nativeProfile };
const relay = createSignalingRelay({ port: 0 });
await once(relay, 'listening');
const relayUrl = `ws://127.0.0.1:${relay.address().port}`;
const keys = [41, 42].map(n => Array.from(new Uint8Array(32).fill(n)));
// Each driver announces a period car (car-builds.ts); observers must draw the same two cars.
const builds = [
  { body: 'hokuto', paint: 'midnight', lower: 'gold', stripe: 'pin', stripeColour: 'gold', wheels: 'mesh', wheelColour: 'gold', front: 'lip', skirts: true, spoiler: 'wing', fenders: 'stock', stance: 'low', lamps: 'none', louvers: false, exhaust: 'sport', mirrors: 'stock',
    tint: 'dark', headlights: 'yellow', tails: 'smoked', neon: 'cyan', bonnet: 'scoop', roof: 'none', number: 86, aeroColour: 'body', banner: true },
  { body: 'raimei', paint: 'kiiro', lower: 'black', stripe: 'none', stripeColour: 'white', wheels: 'steel', wheelColour: 'white', front: 'stock', skirts: false, spoiler: 'stock', fenders: 'flares', stance: 'rally', lamps: 'rally', louvers: false, exhaust: 'stock', mirrors: 'fender',
    tint: 'stock', headlights: 'white', tails: 'stock', neon: 'none', bonnet: 'vents', roof: 'skis', number: 0, aeroColour: 'black', banner: false },
];
const hash = n => raceHashLiteralV1(new Uint8Array(32).fill(n));
const commitment = n => formatGameCommitmentLiteralV1(new Uint8Array(48).fill(n));
const scope = { networkId: NetworkId.fromBytes(new Uint8Array(32).fill(3)).toString(), raceId: hash(43), profileId, activeScope: { manifest: commitment(45), admission: commitment(47) }, track: { kind: 'harbor', value: null }, epoch: 0, participants: keys.map((key, slot) => ({ slot, account: `spectator-fixture-${slot}`, pqKeyHex: fixturePqKey(slot), inputKeyHex: Buffer.from(ed25519.getPublicKey(Uint8Array.from(key))).toString('hex') })) };
// Four pages draw the live race in WebGL: run them on the GPU, not a software renderer.
const browser = await launchChromium();
const pages = [], errors = [];
async function page() {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } }); pages.push(p);
  p.on('pageerror', e => errors.push(e.message));
  // The harness needs its module, not every texture the race scene streams in behind it.
  await p.goto(`${origin}/tests/mesh-harness.html`, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await p.waitForFunction(() => typeof globalThis.makeRaceSpectator === 'function', undefined, { timeout: 120_000 });
  return p;
}
async function observer() {
  const p = await page();
  await p.evaluate(async ({ scope, relayUrl }) => {
    globalThis.spectator = globalThis.makeRaceSpectator(scope);
    globalThis.observerStates = []; globalThis.observerCheckpoints = []; globalThis.observerMessages = [];
    globalThis.spectator.onState = s => globalThis.observerStates.push(s);
    globalThis.spectator.onCheckpoint = cp => globalThis.observerCheckpoints.push(cp);
    globalThis.spectator.onStatus = m => globalThis.observerMessages.push(m);
    await globalThis.spectator.connect(relayUrl);
  }, { scope, relayUrl });
  return p;
}
try {
  const watch = await observer();
  const drivers = [];
  for (let slot = 0; slot < 2; slot++) {
    const p = await page(); drivers.push(p);
    await p.evaluate(({ scope, slot, key, pqSeed, build }) => {
      globalThis.driverCheckpoints = []; globalThis.driverStates = []; globalThis.driverErrors = [];
      const appearance = { skin: slot ? 'ren-radio-night' : 'aki-first-light', upgrade: slot ? 'club-aero-86' : 'club-neon-pulse' };
      globalThis.controller = globalThis.makeRaceController({ scope, slot, appearance, build, privateKey: Uint8Array.from(key), pqSeed: Uint8Array.from(pqSeed), publicFeed: true, input: () => 1, peerTimeoutMs: 60_000 });
      globalThis.controller.onCheckpoint = cp => globalThis.driverCheckpoints.push(cp);
      globalThis.controller.onState = s => globalThis.driverStates.push(s);
      globalThis.controller.onDispute = e => globalThis.driverErrors.push(e.reason);
      globalThis.controller.start();
    }, { scope, slot, pqSeed: [...fixturePqSeed(slot)], key: keys[slot], build: builds[slot] });
  }
  // Higher slots subscribe first; both connection signaling and the read-only feed use the real optional relay.
  for (const p of [...drivers].reverse()) await p.evaluate(url => globalThis.controller.connectSignaling(url), relayUrl);
  await watch.waitForFunction(() => globalThis.spectator.state.tick >= 60, undefined, { timeout: 60_000 });
  const late = await observer();
  await Promise.all([watch, late].map(p => p.waitForFunction(() => globalThis.spectator.state.tick >= 180, undefined, { timeout: 60_000 })));
  const observed = await Promise.all([watch, late].map(p => p.evaluate(() => ({ checkpoint: globalThis.observerCheckpoints.find(cp => cp.checkpoint.tick === 180), state: globalThis.observerStates.find(s => s.tick === 180), appearances: globalThis.spectator.appearances, builds: globalThis.spectator.builds, messages: globalThis.observerMessages }))));
  for (const o of observed) { assert.equal(o.state?.tick, 180); assert.equal(o.checkpoint?.checkpoint.tick, 180); }
  const pq = await Promise.all([
    ...[watch, late].map(p => p.evaluate(() => globalThis.spectator.pqSignaturesFor(globalThis.observerCheckpoints.find(cp => cp.checkpoint.tick === 180).checkpoint))),
    ...drivers.map(p => p.evaluate(() => globalThis.controller.pqSignaturesFor(globalThis.driverCheckpoints.find(cp => cp.checkpoint.tick === 180).checkpoint))),
  ]);
  assert.equal(pq[0].length, drivers.length);
  for (const signatures of pq) assert.deepEqual(signatures, pq[0], 'observers retain the complete ML-DSA-65 certificate');
  for (const p of drivers) {
    const d = await p.evaluate(() => ({ checkpoint: globalThis.driverCheckpoints.find(cp => cp.checkpoint.tick === 180), state: globalThis.driverStates.find(s => s.tick === 180), appearances: globalThis.controller.appearances, builds: globalThis.controller.builds, errors: globalThis.driverErrors }));
    assert.deepEqual(d.errors, []);
    assert.deepEqual(d.builds, builds, 'each driver draws both racers\' announced cars');
    for (const o of observed) { assert.deepEqual(o.checkpoint, d.checkpoint); assert.deepEqual(o.state, d.state); assert.deepEqual(o.appearances, d.appearances); assert.deepEqual(o.builds, d.builds); }
  }
  for (const o of observed) assert.ok(!o.messages.some(m => m.startsWith('Rejected') || m.startsWith('Feed cannot')), o.messages.join('\n'));
  assert.deepEqual(errors, []);
  await mkdir(evidence, { recursive: true });
  await watch.screenshot({ path: `${evidence}/live.png`, timeout: screenshotTimeoutMs });
  await late.setViewportSize({ width: 390, height: 844 });
  await late.evaluate(() => window.dispatchEvent(new Event('resize')));
  await late.screenshot({ path: `${evidence}/late-mobile.png`, timeout: screenshotTimeoutMs });
  await writeFile(reportPath, JSON.stringify({ passed: true, browserContexts: 4, drivers: 2, observers: 2, lateObserver: true, certifiedTick: 180, realWebRtcAndWebSocket: true, sameCertifiedStatesAndAppearances: true, sameMlDsaCertificate: true, sameAnnouncedCarBuilds: true, observersHaveGameplayOrWalletKeys: false, authoritativeLedger: false, screenshotTimeoutMs, source, origin, errors }, null, 2));
  console.log('Real browser spectator relay passed: two drivers, two read-only observers, late join, exact certified state, authenticated cosmetics and car builds at tick180. No wallet keys or ledger authority.');
} finally {
  await Promise.all(pages.map(p => p.evaluate(() => { globalThis.controller?.stop(); globalThis.spectator?.close(); }).catch(() => {})));
  await browser.close();
  for (const socket of relay.clients) socket.terminate();
  await new Promise(resolve => relay.close(resolve));
}
