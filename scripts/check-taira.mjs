// Read-only release check for a two-seat Stock race. Never register Connect,
// select a different network from a response, or request a wallet signature.
import { loadEnv } from 'vite';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { AccountIdBytes } from '../../iroha/javascript/iroha_js/dist/accountIdCommitment.js';
import { verifyStockPqPolicy } from './stock-settle.mjs';
import { gameHashLiteralV1 } from '../../iroha/javascript/iroha_js/dist/game.js';
import { STOCK_REPLAY_PROFILE_ID_V1 } from '../../iroha/javascript/iroha_js/dist/noritoGameRegistry.js';
import { selectStockRelease } from '../src/chain/stock-profile.ts';
import { TAIRA_MLKEM_PATH, TAIRA_MLKEM_RELAY } from '../src/chain/taira.ts';
import { entryError, entryHints, freshSessionId, validateStockCapabilities, validateStockTransport } from './lib/stock-browser.mjs';
import { stockTransactionTransport } from './lib/stock-connect.mjs';
import { connectRegistration, consensusCompatibility, inspectStockAccount, nativeCommittees, publicJson, tairaMigration, tairaRelayStatus, transactionCors, votingObservation } from './lib/taira-diagnostics.mjs';

const args = process.argv.slice(2);
const stock = args[0] === '--stock';
if (stock) args.shift();
if (args.length && (args.length !== 1 || args[0] !== '--production')) {
  throw new Error(`Usage: npm run check:${stock ? 'stock' : 'taira'} [-- --production]`);
}
const mode = args.length ? 'production' : 'development';
const env = loadEnv(mode, process.cwd());
const release = selectStockRelease(env);
if (!stock && release.profile !== 'taira') throw new Error('Use npm run check:stock for a Minamoto build.');
const { pins } = release;
const tairaNpos = tairaMigration(release.profile, pins.network);
const origin = mode === 'production' ? process.env.SORA_CARS_ORIGIN : 'http://127.0.0.1:3000';
if (!origin || (mode === 'production' && !origin.startsWith('https://')) || new URL(origin).origin !== origin) {
  throw new Error('Set SORA_CARS_ORIGIN to the exact HTTPS game origin without a trailing slash.');
}
const report = {
  scope: 'Public metadata, disposable address inspection and optional local genesis pins. No registration, signing or history replay.',
  checkedAt: new Date().toISOString(), pins, mode, origin, drivers: 2,
  expectedStockPolicy: tairaNpos ? 'taira-npos-v1' : 'strict-v1',
  profile: release.profile, accountProtocol: release.accountProtocol,
  stockProfile: gameHashLiteralV1(Buffer.from(STOCK_REPLAY_PROFILE_ID_V1, 'hex')),
  checks: {}, errors: [],
};

async function read(path) {
  const response = await fetch(pins.baseUrl + path, {
    headers: { Accept: 'application/json', Origin: origin }, redirect: 'error', credentials: 'omit',
    signal: AbortSignal.timeout(path === '/openapi.json' ? 45_000 : 15_000),
  });
  if (response.status !== 200) throw new Error('HTTP ' + response.status);
  return response;
}

async function check(key, task) {
  try { report.checks[key] = await task(); }
  catch (error) {
    report.checks[key] = false;
    const message = error?.name === 'TimeoutError' ? 'The public metadata request timed out.'
      : entryError(error, 'Could not read or validate public metadata for ' + key + '.');
    report.errors.push({ key, message });
  }
}

let verifiedPqNetwork;
if (process.env.STOCK_PQ_POLICY !== undefined || process.env.STOCK_PQ_POLICY_SHA256 !== undefined) {
  try {
    verifiedPqNetwork = await verifyStockPqPolicy(pins, process.env.STOCK_PQ_POLICY, process.env.STOCK_PQ_POLICY_SHA256);
    report.checks.signedPqPolicy = true;
  } catch {
    report.checks.signedPqPolicy = false;
    report.errors.push({ key: 'signedPqPolicy', message: 'Could not verify the local PQ policy, digest and signed genesis against the release network.' });
  }
}

// Compare independent public observations with the build's static pin.
await check('consensus', async () => {
  const status = await publicJson(await read('/status'), 8 * 1024 * 1024);
  const observed = consensusCompatibility(release.profile, status.sumeragi?.mode_tag, pins.network, verifiedPqNetwork);
  report.consensus = observed.mode;
  report.checks.publicConsensus = observed.matchesPublicProfile;
  if (!observed.matchesPublicProfile) report.errors.push({
    key: 'publicConsensus', message: 'The public Taira and Minamoto genesis profiles require NPoS.',
  });
  if (!observed.matchesStockPolicy) report.errors.push({
    key: 'consensus', message: tairaNpos ? 'The Taira migration policy requires NPoS.'
      : 'Strict public NPoS requires a locally verified policy with a signed PQ beacon. Check STOCK_PQ_POLICY and STOCK_PQ_POLICY_SHA256.',
  });
  return observed.matchesStockPolicy;
});
await check('transactionCors', async () => {
  const res = await fetch(pins.baseUrl + '/v1/pipeline/transactions', {
    method: 'OPTIONS', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(15_000),
    headers: { Origin: origin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type, x-iroha-public-key' },
  });
  await res.body?.cancel();
  report.transactionCors = transactionCors(res, origin);
  if (!report.transactionCors.compatible) report.errors.push({
    key: 'transactionCors', message: report.transactionCors.allowed
      ? 'Expose both Iroha transaction hash headers in the selected gateway CORS configuration.'
      : 'Check that the game origin can POST with Content-Type and X-Iroha-Public-Key through the selected gateway.',
  });
  return report.transactionCors.compatible;
});
await check('genesis', async () => {
  const block = await publicJson(await read('/v1/explorer/blocks/1'), 1024 * 1024);
  report.genesis = block.hash;
  return block.height === 1 && block.prev_block_hash === null && block.hash === pins.network;
});
await check('accounts', async () => {
  const accounts = await publicJson(await read('/v1/accounts/capabilities'), 1024 * 1024);
  report.accountsNetwork = accounts.network_id;
  return accounts.network_id === pins.network && accounts.network_prefix === pins.networkPrefix
    && accounts.allowed_signing?.includes('ml-dsa') === true;
});
await check('accountInspection', async () => {
  const keys = ml_dsa65.keygen();
  keys.secretKey.fill(0);
  const id = AccountIdBytes.singleKey('ml-dsa', keys.publicKey).toI105(pins.networkPrefix);
  const inspection = await inspectStockAccount(pins, origin, id);
  report.accountInspection = inspection;
  if (!inspection.accepted) report.errors.push({
    key: 'accountInspection',
    message: inspection.accountCodecRejected
      ? 'Torii rejected a current ML-DSA-65 account commitment. Stock transactions require native account inspection.'
      : 'Check native account inspection, the exact key commitment, network and CORS for this origin.',
  });
  return inspection.accepted;
});
let selectedRelay;
await check('connectRegistration', async () => {
  if (pins.connectTransport === TAIRA_MLKEM_RELAY) {
    const response = await read(TAIRA_MLKEM_PATH + '/status');
    const cors = response.headers.get('access-control-allow-origin');
    const status = await publicJson(response, 4096);
    const compatible = [origin, '*'].includes(cors) && tairaRelayStatus(status);
    if (compatible) selectedRelay = status;
    report.checks.accountPairing = compatible;
    report.connectRegistration = { route: TAIRA_MLKEM_PATH, compatible };
    if (!compatible) report.errors.push({
      key: 'connectRegistration', message: 'Check the versioned Taira Connect relay, network and frame limits.',
    });
    return compatible;
  }
  const spec = await publicJson(await read('/openapi.json'), 8 * 1024 * 1024);
  report.connectRegistration = connectRegistration(spec);
  const { request, response } = report.connectRegistration;
  report.checks.accountPairing = !!report.accountProtocol && [request, response].every(
    key => key?.suite.toLowerCase() === report.accountProtocol);
  if (!report.checks.accountPairing) report.errors.push({
    key: 'accountPairing',
    message: 'Check the selected pairing protocol against the reviewed Torii release.',
  });
  if (!report.connectRegistration.compatible) report.errors.push({
    key: 'connectRegistration',
    message: 'Stock needs the ML-KEM-768 app_pk schema in both the Connect registration request and response.',
  });
  return report.connectRegistration.compatible;
});
await check('nativeCommittees', async () => {
  const genesis = await publicJson(await read('/v1/bridge/finality/1'), 8 * 1024 * 1024);
  const second = await publicJson(await read('/v1/bridge/finality/2'), 8 * 1024 * 1024);
  report.nativeCommittees = nativeCommittees(genesis, second, pins.network, release.profile);
  if (!report.nativeCommittees.compatible) report.errors.push({
    key: 'nativeCommittees',
    message: report.nativeCommittees.linked
      ? `The selected Stock policy expects ${report.nativeCommittees.required} committees at heights 1 and 2.`
      : 'Expected genesis and block 2 headers with the pinned genesis hash as the predecessor of block 2.',
  });
  return report.nativeCommittees.compatible;
});
await check('listing', async () => {
  const list = await entryHints(pins, 'list', new AbortController().signal, undefined, async url => {
    const res = await read(url.pathname + url.search);
    report.checks.listingCors = res.headers.get('access-control-allow-origin') === origin;
    return res;
  });
  report.listedRaces = list.items.length;
  return true;
});
await check('entry', async () => {
  const res = await read('/v1/games/capabilities');
  const game = await publicJson(res, 512 * 1024);
  report.height = game.current_height;
  report.gamesNetwork = game.network_id;
  report.advertisedProfiles = game.profiles?.map(profile => profile.profile_id);
  report.checks.gamesCors = res.headers.get('access-control-allow-origin') === origin;
  report.checks.gamesNetwork = game.network_id === pins.network;
  report.checks.xor = game.fee_asset_id === pins.xorAssetDefinition;
  report.checks.stock = report.advertisedProfiles?.includes(report.stockProfile) === true;
  const sessionId = freshSessionId();
  await check('connectLimits', async () => {
    const transport = stockTransactionTransport(pins, game, selectedRelay);
    const limits = validateStockTransport(sessionId, report.drivers, transport);
    report.connectLimits = { source: pins.connectTransport ?? 'integrated', ...limits };
    return true;
  });
  validateStockCapabilities(pins, sessionId, report.drivers, game, selectedRelay);
  return true;
});
// A vote-key rotation can happen without a new genesis. Its presence in
// metadata never overrides the Stock wallet policy or the original pin.
if (report.checks.gamesNetwork && typeof report.height === 'string'
    && /^[1-9][0-9]{0,15}$/u.test(report.height) && Number.isSafeInteger(Number(report.height))) {
  try {
    const proof = await publicJson(await read('/v1/bridge/finality/' + report.height), 8 * 1024 * 1024);
    report.observedVoting = votingObservation(proof, report.height);
  } catch {
    report.observedVoting = null;
  }
}
if (tairaNpos || release.profile === 'minamoto') {
  report.checks.currentVoting = report.observedVoting?.suite === 'ML-DSA-65';
  if (!report.checks.currentVoting) report.errors.push({
    key: 'currentVoting',
    message: 'Public races require a current ML-DSA-65 committee. The wallet must also verify the voting transition, execution and witness signatures.',
  });
}
report.publicChecksPassed = Object.values(report.checks).every(value => value === true);
console.log(JSON.stringify(report, null, 2));
if (!report.publicChecksPassed) process.exitCode = 1;
