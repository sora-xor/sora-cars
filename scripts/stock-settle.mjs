// A native Stock requester for the Sora Cars lobby. The portable SCR1 game
// build cannot encode these instructions. Resolve this entire flow (including
// Connect and native custody verification) from ONE sibling Iroha checkout.
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { closeSync, constants, fstatSync, fsyncSync, lstatSync, mkdirSync, openSync, readSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import QRCode from 'qrcode';
import { stockConnectTransport } from './lib/stock-connect.mjs';
import { assertStockSettlementFee, assertStockClaimFee, ONE_XOR_FEE_CAP } from './lib/stock-fees.mjs';
import {
  TAIRA_BLS_STOCK_NETWORK_ID, TAIRA_NETWORK_PREFIX, TAIRA_TORII_URL, TAIRA_XOR_ASSET_DEFINITION,
} from '../src/chain/taira.ts';

const MiB = 1024 * 1024;
const policyLimit = 34 * MiB, evidenceLimit = 64 * MiB;
const deploymentLimit = 4096, approvalLimit = deploymentLimit + 2048;
const archiveType = 'application/x-norito';
const observationType = 'application/vnd.iroha.stock-observation.v1+norito';
const pageLimit = 64, historyLimit = 512 * MiB, decisionsPerPage = 256n;
const batchMs = 90_000, requestMs = 15_000;
const validHeight = value => typeof value === 'string' && /^[1-9][0-9]{0,19}$/u.test(value)
  && BigInt(value) >= 2n && BigInt(value) < (1n << 64n);
const hashPattern = /^hash:[0-9A-F]{63}[13579BDF]#[0-9A-F]{4}$/u;
const txPattern = /^[0-9a-f]{63}[13579bdf]$/u;
const usage = `npm run stock:settle -- settle NETWORK SESSION MAX_XOR_FEE
npm run stock:settle -- claim NETWORK SESSION MAX_XOR_FEE SLOT
npm run stock:settle -- receipt NETWORK SESSION TRANSACTION_HASH
npm run stock:settle -- verify NETWORK SESSION TRANSACTION_HASH
See docs/stock-requester.md for public deployment files. Never enter a wallet key.`;

export async function loadSdk() {
  const root = new URL('../../iroha/javascript/iroha_js/', import.meta.url);
  const load = path => import(new URL(path, root).href);
  const [browser, game, stock, connect, codec, native] = await Promise.all([
    load('dist/browser.js'), load('dist/game.js'), load('dist/stockSettlement.js'),
    load('recipes/stock_connect.mjs'), load('dist/public/transactionCodec.js'), load('dist/native.js'),
  ]);
  // Let the SDK finish verifying the local host before requesting a live
  // observation. Initial provenance checks can outlast the freshness window.
  const binding = native.getNativeBinding();
  check(['verifyStockFinalityV1', 'verifyStockReceiptV1', 'createStockHistoryV1'].every(
    name => typeof binding?.[name] === 'function'), 'The verified Stock native reader is unavailable.');
  return { browser, game, stock, connect, codec, verifyPqPolicy: binding.verifyStockPqBeaconPolicyV1 };
}

// Release diagnostics may recognize a strict NPoS deployment only from
// the operator's local policy and independently pinned digest. Never take
// the policy, digest, or network selector from a public status response.
export async function verifyStockPqPolicy(pins, path, digest) {
  return (await loadVerifiedStockPqPolicy(pins, path, digest)).network;
}

export async function loadVerifiedStockPqPolicy({ network, networkPrefix }, path, digest) {
  check(network !== TAIRA_BLS_STOCK_NETWORK_ID && hashPattern.test(network)
    && typeof path === 'string' && resolve(path) === path && realpathSync(path) === path
    && typeof digest === 'string' && /^[0-9a-f]{64}$/u.test(digest), 'Invalid local PQ policy pins.');
  const bytes = boundedFile(path, policyLimit);
  check(createHash('sha256').update(bytes).digest('hex') === digest, 'Stock policy digest mismatch.');
  const { browser, verifyPqPolicy } = await loadSdk();
  const id = browser.NetworkId.parse(network);
  check(id.toString() === network && typeof verifyPqPolicy === 'function'
    && verifyPqPolicy(bytes, id.toBytes(), networkPrefix) === true,
  'Expected a verified, signed PQ NPoS policy.');
  return { network, policyBytes: bytes };
}

// Only local, fixed messages may appear in the terminal. An SDK or remote
// error may contain a live URI, token, or arbitrary terminal control bytes.
class RequestError extends Error {}
function check(condition, error) {
  if (!condition) throw new RequestError(error);
}

// Record the owner-controlled directories before network I/O and check
// their identities again after signing and before submitting.
function privateDirectory(path) {
  const root = lstatSync(path);
  check(root.isDirectory() && root.uid === process.geteuid() && !(root.mode & 0o077)
    && realpathSync(path) === path, 'Expected a private Stock directory without links.');
  return () => {
    const current = lstatSync(path);
    check(current.isDirectory() && current.uid === root.uid && !(current.mode & 0o077)
      && current.dev === root.dev && current.ino === root.ino && realpathSync(path) === path,
    'Stock directory changed during verification.');
    return path;
  };
}

function deploymentDirectory(root, networkHex) {
  check(typeof process.geteuid === 'function' && constants.O_NOFOLLOW && constants.O_DIRECTORY && constants.O_NONBLOCK,
    'Stock receipts require private local POSIX storage.');
  for (let parent = dirname(root); ; parent = dirname(parent)) {
    const stat = lstatSync(parent);
    check(stat.isDirectory() && (stat.uid === 0 || stat.uid === process.geteuid())
      && (!(stat.mode & 0o022) || stat.mode & 0o1000), 'Unsafe Stock deployment parent.');
    if (parent === dirname(parent)) break;
  }
  const checkRoot = privateDirectory(root);
  const checkDeployment = privateDirectory(join(checkRoot(), networkHex));
  return () => { checkRoot(); return checkDeployment(); };
}

function syncDirectory(path) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  try { fsyncSync(fd); } finally { closeSync(fd); }
}

function receiptStore(directory) {
  const path = join(directory(), 'receipts');
  let current = lstatSync(path, { throwIfNoEntry: false }) ? privateDirectory(path) : null;
  return (hash, create = false) => {
    directory();
    if (!current && create) {
      // Other permissionless relays may be saving unrelated receipts.
      try { mkdirSync(path, { mode: 0o700 }); } catch (error) { if (error.code !== 'EEXIST') throw error; }
      syncDirectory(directory());
    }
    current ??= privateDirectory(path);
    return join(current(), hash);
  };
}

function boundedFile(path, limit) {
  const before = lstatSync(path);
  check(before.isFile() && before.nlink === 1 && before.uid === process.geteuid() && !(before.mode & 0o022),
    'Expected an owner-controlled Stock file without links.');
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    check(stat.isFile() && stat.size > 0 && stat.size <= limit && stat.dev === before.dev && stat.ino === before.ino
      && stat.ctimeMs === before.ctimeMs && stat.nlink === 1, 'Invalid Stock input file.');
    const bytes = Buffer.alloc(stat.size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, null);
      check(count > 0, 'Incomplete Stock input file.');
      offset += count;
    }
    const after = fstatSync(fd);
    check(after.size === stat.size && after.ctimeMs === stat.ctimeMs && after.nlink === 1,
      'Stock input changed during verification.');
    return bytes;
  } finally { closeSync(fd); }
}

// Retain only authenticated evidence so that a dropped HTTP response can
// be resolved later without issuing another signature or resubmitting.
function saveEvidence(path, bytes) {
  const fd = openSync(path, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | constants.O_NOFOLLOW, 0o600);
  try {
    writeFileSync(fd, bytes);
    fsyncSync(fd);
    const original = fstatSync(fd);
    check(original.isFile() && original.size === bytes.length && original.nlink === 1 && !(original.mode & 0o077),
      'Cannot save a private Stock receipt.');
    return () => {
      const saved = lstatSync(path, { throwIfNoEntry: false });
      check(saved?.isFile() && saved.ino === original.ino && saved.dev === original.dev && saved.nlink === 1
        && saved.size === original.size && saved.ctimeMs === original.ctimeMs, 'Stock approval changed before submission.');
    };
  } finally { closeSync(fd); }
}

const publicFetch = (url, init = {}) => fetch(url, {
  ...init, redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
  signal: AbortSignal.any([AbortSignal.timeout(requestMs), ...(init.signal ? [init.signal] : [])]),
});

// Only a local operator can allocate multiple catch-up batches. The clock and
// counts apply across the complete read, including an optional tip refresh.
const batch = () => ({ pages: 0, bytes: 0, deadline: performance.now() + batchMs });

function budget(batches, wait, expiresAtMs = Infinity) {
  // Neither renewing a batch nor rolling back the local clock restores
  // time spent on a transaction after the wallet released its signature.
  const signedDeadline = performance.now() + (expiresAtMs - Date.now());
  return { ...batch(), batches, expiresAtMs, signedDeadline, wait, retries: 2 };
}

function checkTime(limit) {
  const now = performance.now();
  check(now < limit.signedDeadline && Date.now() < limit.expiresAtMs, 'The signed transaction expired before submission.');
  check(now < limit.deadline, 'Stock proof acquisition timed out.');
}

// Retries are confined to credential-free mirror GETs. A failure validating
// a response or advancing the native verifier is always terminal. Reuse the
// same cursor, per-read retry count, catch-up budget and signed deadline.
const transientStatus = new Set([408, 429, 500, 502, 503, 504]);
const transientNetwork = new Set(['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'UND_ERR_SOCKET', 'UND_ERR_CONNECT_TIMEOUT']);
class RetryRead extends Error {
  constructor(delay) { super(); this.delay = delay; }
}

async function evidence(url, fetchPublic, limit, options = {}) {
  for (;;) {
    // A locally configured replica sees only public evidence paths. Neither
    // Connect nor the sole Torii submission uses this selection.
    const target = limit.replica && limit.useReplica
      ? limit.replica + url.slice(limit.primary.length) : url;
    try {
      const frame = await readOnce(target, fetchPublic, limit, options);
      if (!frame && limit.replica) limit.useReplica = !limit.useReplica;
      return frame;
    } catch (error) {
      if (!(error instanceof RetryRead)) throw error;
      const delay = error.delay ?? (limit.retries === 2 ? 500 : 1000);
      check(limit.retries > 0 && delay <= 10_000 && performance.now() + delay < Math.min(limit.deadline, limit.signedDeadline)
        && Date.now() + delay < limit.expiresAtMs, 'Stock mirror temporarily unavailable. Recheck any signed hash.');
      limit.retries--;
      await limit.wait(delay);
      if (limit.replica) limit.useReplica = !limit.useReplica;
    }
  }
}

async function readOnce(url, fetchPublic, limit, options) {
  checkTime(limit);
  const now = performance.now();
  const deadline = Math.min(now + requestMs, limit.deadline, limit.signedDeadline);
  const remaining = Math.min(deadline - now, limit.expiresAtMs - Date.now());
  const signal = AbortSignal.timeout(Math.max(1, Math.ceil(remaining)));
  const checkRequest = () => {
    checkTime(limit);
    check(!signal.aborted && performance.now() < deadline, 'Stock mirror request timed out.');
  };
  const maximum = options.page ? Math.min(evidenceLimit, historyLimit - limit.bytes) : evidenceLimit;
  try {
    const response = await fetchPublic(url, {
      signal,
      headers: { Accept: options.type ?? observationType + ', ' + archiveType, 'Accept-Encoding': 'identity' },
    });
    const unpublishedPage = (options.page || (limit.replica && !options.pending)) && [404, 202].includes(response.status);
    if ((unpublishedPage || transientStatus.has(response.status)) && !response.redirected && (!response.url || response.url === url)) {
      await response.body?.cancel();
      const seconds = response.headers.get('retry-after');
      // Do not let the mirror dictate unbounded waits or retry early.
      throw new RetryRead(seconds === null ? undefined : /^\d{1,2}$/u.test(seconds) ? Number(seconds) * 1000 : Infinity);
    }
    return await readFrame(response, url, maximum, options, checkRequest);
  } catch (error) {
    if (error instanceof TypeError && transientNetwork.has(error.cause?.code)) throw new RetryRead();
    throw error;
  } finally {
    // Enforce elapsed time even if synchronous work delayed the abort timer.
    checkRequest();
  }
}

async function readFrame(response, url, maximum, { type, pending }, checkRequest) {
  const length = response.headers.get('content-length');
  const actual = response.headers.get('content-type')?.toLowerCase();
  const height = response.headers.get('x-iroha-stock-height');
  const exactUrl = !response.redirected && (!response.url || response.url === url);
  if (pending && exactUrl && [404, 202].includes(response.status)) {
    await response.body?.cancel();
    return null;
  }
  if (response.status !== 200 || !exactUrl || !response.body
    || (type !== undefined && actual !== type)
    || !(actual === observationType ? validHeight(height) : actual === archiveType && height === null)
    || (response.headers.get('content-encoding') ?? 'identity').toLowerCase() !== 'identity'
    || (length !== null && (!/^[1-9][0-9]{0,7}$/u.test(length) || Number(length) > maximum))) {
    await response.body?.cancel();
    throw new RequestError('Expected bounded Stock finality evidence.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    checkRequest();
    size += chunk.byteLength;
    check(size <= maximum && chunks.length < 65_536, 'Stock evidence exceeds the transport limit.');
    chunks.push(chunk);
  }
  check(size > 0 && (length === null || Number(length) === size), 'Incomplete Stock evidence.');
  return { type: actual, height, bytes: Buffer.concat(chunks, size) };
}

// The mirror's target selects a range only. Every next request starts at the
// native reader's verified height plus one, including after a batch boundary.
async function advance(reader, through, base, fetchPublic, limit) {
  const target = BigInt(through);
  let cursor = BigInt(reader.height);
  check(cursor <= target, 'Stock history cannot move backwards.');
  while (cursor < target) {
    checkTime(limit);
    // Reserve room for a full frame and its timeout when another local batch
    // is available. Never renew the budget without authenticated progress.
    if (limit.batches > 1 && limit.pages > 0 && (limit.pages === pageLimit
      || limit.bytes + evidenceLimit > historyLimit || limit.deadline - performance.now() < requestMs)) {
      limit.batches--;
      Object.assign(limit, batch());
    }
    const pagesLeft = limit.batches * pageLimit - limit.pages;
    check(limit.bytes < historyLimit && target - cursor <= BigInt(pagesLeft) * decisionsPerPage,
      'Stock history exceeds the local catch-up budget. Check historyBatches.');
    const url = base + '/history/' + (cursor + 1n) + '.norito?through=' + through;
    const page = await evidence(url, fetchPublic, limit, { type: archiveType, page: true });
    const next = BigInt(reader.advance({ pageBytes: page.bytes, through }));
    check(next > cursor && next <= target && next - cursor <= decisionsPerPage && reader.height === String(next),
      'Invalid Stock history progress.');
    limit.bytes += page.bytes.byteLength;
    limit.pages++;
    cursor = next;
  }
  checkTime(limit);
}

// Retain the observation and its exact verified position, never a serialized
// verifier or mirror-selected checkpoint. Recovery repeats the prefix checks.
function retainApproval(path, frame, position, binding) {
  const index = { ...binding, type: frame.type, height: position.height, digestHex: position.digestHex,
    evidenceSha3_384: createHash('sha3-384').update(frame.bytes).digest('hex') };
  const metadata = Buffer.from(JSON.stringify(index));
  check(metadata.length <= approvalLimit, 'Stock approval metadata is too large.');
  const checkEvidence = saveEvidence(path + '.norito', frame.bytes);
  const checkIndex = saveEvidence(path + '.json', metadata);
  syncDirectory(dirname(path));
  return () => { checkEvidence(); checkIndex(); };
}

function recoverApproval(path, binding) {
  const index = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(boundedFile(path + '.json', approvalLimit)));
  const { type, height, digestHex, evidenceSha3_384 } = index;
  check([archiveType, observationType].includes(type) && validHeight(height)
    && typeof digestHex === 'string' && /^[0-9a-f]{96}$/u.test(digestHex)
    && Object.entries(binding).every(([key, value]) => index[key] === value), 'Invalid Stock approval record.');
  const bytes = boundedFile(path + '.norito', evidenceLimit);
  check(createHash('sha3-384').update(bytes).digest('hex') === evidenceSha3_384, 'Stock approval bytes changed.');
  return { frame: { type, height, bytes }, position: { height, digestHex } };
}

function verifier(stock, pins, base, fetchPublic) {
  const { sessionId, policyBytes, networkId, networkPrefix } = pins;
  let reader, witnessWindow;
  async function reviewFrame(frame, limit, previous) {
    if (frame.type === archiveType) {
      return stock.verifyNativeStockFinalityV1({ ...pins, previous, evidenceBytes: frame.bytes });
    }
    reader ??= stock.createNativeStockHistoryV1({ policyBytes, networkId, networkPrefix, previous });
    await advance(reader, frame.height, base, fetchPublic, limit);
    const source = reader.review({ observationBytes: frame.bytes, sessionId });
    check(source.position.height === frame.height, 'Unexpected Stock observation height.');
    return source;
  }
  return {
    async publicReview(url, limit) {
      // The immutable review may be old. It authorizes no signatures. Only
      // the verified receipt can establish execution by another payer.
      const frame = await evidence(url, fetchPublic, limit);
      const source = await reviewFrame(frame, limit);
      checkTime(limit);
      return { frame, source };
    },
    async approval(url, limit, prior) {
      let frame = await evidence(url, fetchPublic, limit, { type: prior?.frame.type });
      let source = await reviewFrame(frame, limit, prior?.source.position);
      // Cold sync and post-approval catch-up can both outlive a fresh tip.
      // Never let a stale, changed row disappear behind a second read.
      if (prior) requireSameSession(source, prior.source);
      if (BigInt(source.creationTimeMs) < BigInt(Date.now() - 60_000)) {
        checkTime(limit);
        frame = await evidence(url, fetchPublic, limit, { type: frame.type });
        source = await reviewFrame(frame, limit, source.position);
        if (prior) requireSameSession(source, prior.source);
      }
      // Every approval needs a subsequent execution block. The authenticated
      // interval comes from local policy, never the mirror's height header.
      // Keep the archive reader separate so receipts use the approved bytes.
      if (!witnessWindow) {
        const { firstHeight, lastHeight } = reader ?? stock.createNativeStockHistoryV1({ policyBytes, networkId, networkPrefix });
        check(validHeight(firstHeight) && validHeight(lastHeight) && BigInt(firstHeight) <= BigInt(lastHeight),
          'Invalid native Stock witness interval.');
        witnessWindow = { first: BigInt(firstHeight), last: BigInt(lastHeight) };
      }
      check(validHeight(source.position.height) && BigInt(source.position.height) >= witnessWindow.first
        && BigInt(source.position.height) < witnessWindow.last,
      'Stock policy must cover the review and a later execution receipt. No transaction submitted.');
      checkTime(limit);
      requireFresh(source);
      return { frame, source };
    },
    async recover({ frame, position }, limit) {
      const source = await reviewFrame(frame, limit, position);
      checkTime(limit);
      check(source.position.height === position.height && source.position.digestHex === position.digestHex,
        'The authenticated Stock approval position changed.');
      return { frame, source };
    },
    async receipt(url, limit, approval, transactionHashHex) {
      const frame = await evidence(url, fetchPublic, limit, { type: approval.frame.type, pending: true });
      if (!frame) return null;
      if (!reader) {
        const receipt = stock.verifyNativeStockReceiptV1({ ...pins, previous: approval.source.position,
          approvedEvidenceBytes: approval.frame.bytes, transactionHashHex, evidenceBytes: frame.bytes });
        checkTime(limit);
        return receipt;
      }
      check(BigInt(frame.height) > BigInt(approval.source.position.height), 'Non-advancing Stock execution height.');
      await advance(reader, frame.height, base, fetchPublic, limit);
      const receipt = reader.receipt({ observationBytes: frame.bytes, sessionId, transactionHashHex, opening: false });
      checkTime(limit);
      check(receipt.position.height === frame.height, 'Unexpected Stock receipt height.');
      return receipt;
    },
  };
}

function requireFresh(source) {
  const age = BigInt(Date.now()) - BigInt(source.creationTimeMs);
  check(age >= -5_000n && age <= 60_000n,
    'Stock evidence is stale or future-dated. Check your clock and wait for a fresh witnessed block. No transaction submitted.');
}

function requireSameSession(source, prior) {
  check(Buffer.from(source.sessionRecordBytes).equals(prior.sessionRecordBytes), 'The Stock session changed during approval.');
}

function review(sdk, pins, sessionRecordBytes, slot, xorAssetDefinition) {
  const { stock, game } = sdk;
  const { networkId, networkPrefix, sessionId } = pins;
  const bytes = { sessionRecordBytes, networkPrefix };
  const settlement = slot === undefined ? stock.deriveStockSettlementV1(sessionRecordBytes, networkPrefix) : null;
  const verified = settlement ? stock.verifyNativeStockSettlementV1({
    ...bytes, proofEnvelopeBytes: game.encodeGameValueV1('ExecutionProofEnvelopeV1', settlement.proof),
    outcomeBytes: game.encodeGameValueV1('GameOutcomeV1', settlement.outcome),
  }) : stock.verifyNativeStockClaimV1({ ...bytes, slot });
  check(verified.verified === true && verified.network_id === networkId.literal && verified.session_id === sessionId
    && verified.asset_definition === xorAssetDefinition
    && verified.profile_id === game.gameHashLiteralV1(Buffer.from(stock.STOCK_REPLAY_PROFILE_ID_V1, 'hex'))
    && verified.application_id === game.gameHashLiteralV1(Buffer.from(stock.STOCK_APPLICATION_ID_V1, 'hex')),
  'Stock evidence differs from the selected deployment.');
  if (settlement) {
    check(settlement.session_id === sessionId, 'Unexpected Stock settlement session.');
    return { verified, request: { sessionRecordBytes, settlement } };
  }
  check(verified.slot === slot && sdk.browser.NumericV1.decodeQuantityJson(verified.remaining).mantissa > 0n,
    'No outstanding payout for this slot.');
  return { verified, request: { owner: verified.owner, amount: verified.remaining, slot } };
}

// A verified settlement can leave awards in custody. Read the resulting row
// at the execution height, including during receipt recovery. Never use
// the requester's proposed awards as proof of payment.
function outstandingAwards(sdk, pins, record, asset) {
  if (!record?.byteLength) return null;
  const awards = [];
  for (let slot = 0; slot < 8; slot++) {
    try {
      const { verified } = review(sdk, pins, record, slot, asset);
      awards.push({ slot, owner: verified.owner, remaining: verified.remaining });
    } catch (error) {
      // This exact native verdict follows validation of the entire settled
      // record. Any other error leaves the payout status undetermined.
      if (!(error instanceof Error && error.message === 'no unpaid award at this Stock slot')) return null;
    }
  }
  return awards;
}

function parse(args) {
  const [mode, network, sessionId, value, slot] = args;
  const readOnly = mode === 'receipt' || mode === 'verify';
  check((readOnly || mode === 'settle' || mode === 'claim') && args.length === (mode === 'claim' ? 5 : 4)
    && args.every(arg => typeof arg === 'string')
    && hashPattern.test(network) && hashPattern.test(sessionId)
    && (readOnly ? txPattern.test(value)
      : value.length <= 160 && value !== '0' && /^(?:0|[1-9]\d*)(?:\.\d*[1-9])?$/u.test(value))
    && (mode !== 'claim' || /^[0-7]$/u.test(slot)), usage);
  return { mode, readOnly, network, sessionId, value, slot: slot === undefined ? undefined : Number(slot) };
}

// The ML-KEM public key makes the QR wider than a typical terminal. Serve one
// PNG directly from memory on loopback. No wallet token in the URL, files,
// terminal history, or page scripts. A single direct navigation consumes it.
export async function displayQr(uri, notify = url => {
  process.stdout.write('Open once in a private browser window. Scan with the wallet and close the tab.\n' + url + '\n');
}) {
  const png = await QRCode.toBuffer(uri, { errorCorrectionLevel: 'L', scale: 6, margin: 4 });
  const path = '/' + randomBytes(32).toString('hex');
  let used = false;
  const server = createServer({ requestTimeout: 5000, headersTimeout: 5000 }, (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Connection', 'close');
    if (used || req.method !== 'GET' || req.url !== path || req.headers.host !== host
        || req.headers.origin || req.headers.referer
        || (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'none')
        || (req.headers['sec-fetch-dest'] && req.headers['sec-fetch-dest'] !== 'document')) {
      res.writeHead(404).end();
      return;
    }
    used = true;
    server.close();
    res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': png.length }).end(png);
  });
  const ready = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await ready;
  const host = '127.0.0.1:' + server.address().port;
  function close() {
    clearTimeout(timer);
    if (server.listening) server.close();
    server.closeAllConnections();
    png.fill(0);
  }
  const timer = setTimeout(close, 120_000).unref();
  try { notify('http://' + host + path); } catch (error) { close(); throw error; }
  return close;
}

// Dependencies are supplied explicitly in local tests. The CLI accepts only
// the positional arguments above. No executable path or signing API is read
// from a request, deployment file or server.
export async function runStock(args, {
  sdk, root = join(homedir(), '.sora-cars', 'stock'), fetchPublic = publicFetch,
  pair = displayQr, report = value => console.log(JSON.stringify(value, null, 2)), wait = sleep, signal,
} = {}) {
  signal?.throwIfAborted();
  const { mode, readOnly, network, sessionId, value, slot } = parse(args);
  const networkHex = network.slice(5, 69).toLowerCase();
  const directory = deploymentDirectory(root, networkHex);
  const deployment = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(boundedFile(join(directory(), 'public.json'), deploymentLimit)));
  const { networkId: selected, networkPrefix, toriiUrl: baseUrl, mirrorOrigin, xorAssetDefinition,
    policySha3_384, historyBatches = 1, mirrorReplicaOrigin } = deployment;
  check(selected === network && Number.isInteger(networkPrefix) && networkPrefix >= 0 && networkPrefix <= 65535
    && [baseUrl, mirrorOrigin].every(url => new URL(url).protocol === 'https:' && new URL(url).origin === url),
  'Expected a pinned Stock deployment with canonical HTTPS origins.');
  if (mirrorReplicaOrigin !== undefined) {
    const replica = typeof mirrorReplicaOrigin === 'string' && URL.canParse(mirrorReplicaOrigin)
      ? new URL(mirrorReplicaOrigin) : null;
    check(replica?.protocol === 'https:' && replica.origin === mirrorReplicaOrigin
      && replica.origin !== mirrorOrigin && replica.origin !== baseUrl, 'Invalid Stock mirror replica origin.');
  }
  check(Number.isInteger(historyBatches) && historyBatches >= 1 && historyBatches <= 65_535,
    'Expected a positive local historyBatches limit of at most 65535.');
  const policyBytes = boundedFile(join(directory(), 'policy.norito'), policyLimit);
  check(createHash('sha3-384').update(policyBytes).digest('hex') === policySha3_384, 'Stock policy differs from the deployment pin.');
  // The native reader independently verifies the policy, genesis and pinned
  // handoff. Neither a valid testnet proof nor a mirror can opt a payer in.
  const historicalTaira = network === TAIRA_BLS_STOCK_NETWORK_ID;
  if (mode !== 'receipt') {
    const finality = Object.hasOwn(deployment, 'finality') ? deployment.finality : 'strict';
    check(historicalTaira
      ? finality === 'taira-bls-testnet' && networkPrefix === TAIRA_NETWORK_PREFIX
        && baseUrl === TAIRA_TORII_URL && xorAssetDefinition === TAIRA_XOR_ASSET_DEFINITION
      : finality === 'strict',
    'Stock finality profile mismatch. Only the original Taira testnet can opt in to BLS history and election randomness.');
  }
  if (historicalTaira) report({ warning: 'Taira testnet relies on BLS for historical votes and election randomness. It does not provide end-to-end post-quantum finality.' });
  sdk ??= await loadSdk();
  const { browser, game, stock, codec, connect } = sdk;
  const networkId = browser.NetworkId.parse(network);
  check(game.gameHashLiteralV1(Buffer.from(sessionId.slice(5, 69), 'hex')) === sessionId
    && browser.normalizeAssetDefinitionId(xorAssetDefinition) === xorAssetDefinition, 'Invalid session or asset.');
  if (!readOnly) check(browser.NumericV1.decodeQuantityJson(value).mantissa > 0n, 'Choose a positive XOR fee.');
  const pins = { networkId, networkPrefix, sessionId, policyBytes };
  const base = mirrorOrigin + '/v1/stock/' + networkHex;
  const path = base + '/' + sessionId.slice(5, 69).toLowerCase();
  const stored = mode === 'verify' ? undefined : receiptStore(directory);
  const binding = hash => ({ network, sessionId, networkPrefix, xorAssetDefinition, toriiUrl: baseUrl,
    mirrorOrigin, mirrorReplicaOrigin, policySha3_384, hash });
  const fetchEvidence = signal ? (url, init) => {
    signal.throwIfAborted();
    return fetchPublic(url, { ...init, signal: AbortSignal.any([signal, init.signal]) });
  } : fetchPublic;
  if (signal && wait === sleep) wait = ms => sleep(ms, undefined, { signal });
  const proofs = verifier(stock, pins, base, fetchEvidence);
  const readBudget = expiresAtMs => ({ ...budget(historyBatches, wait, expiresAtMs),
    primary: mirrorOrigin, replica: mirrorReplicaOrigin, useReplica: false });
  let hash = value;
  let approval, award;
  if (mode === 'verify') {
    approval = await proofs.publicReview(path + '/transactions/' + hash + '/review.norito', readBudget());
    const { verified } = review(sdk, pins, approval.source.sessionRecordBytes, undefined, xorAssetDefinition);
    award = { stake: verified.stake, pool: verified.liability, winners: verified.winner_slots,
      entrants: verified.entrants.map(({ account, amount }, slot) => ({ slot, account, amount })) };
  } else if (mode === 'receipt') {
    approval = await proofs.recover(recoverApproval(stored(hash), binding(hash)), readBudget());
  } else {
    approval = await proofs.approval(path + '.norito', readBudget());
    const { source } = approval;
    const { verified, request } = review(sdk, pins, source.sessionRecordBytes, slot, xorAssetDefinition);
    try {
      if (mode === 'settle') assertStockSettlementFee(verified, value);
      else assertStockClaimFee(verified.remaining, value);
    } catch {
      throw new RequestError(`Check the verified stake and fee. The limit for 1 XOR races or claims up to 8 XOR is ${ONE_XOR_FEE_CAP} XOR.`);
    }
    signal?.throwIfAborted();
    report({ operation: mode, height: source.position.height, maxFee: value, ...verified });
    const start = mode === 'settle' ? connect.connectStockSettlementV1 : connect.connectStockClaimV1;
    const transport = stockConnectTransport({ baseUrl, network, networkPrefix, connectTransport: deployment.connectTransport }, fetchPublic);
    requireFresh(source);
    const session = await start({ ...request, baseUrl, networkId: network, networkPrefix, sessionId,
      xorAssetDefinition, maxFee: value, fetchImpl: transport.fetchImpl, webSocketImpl: transport.webSocketImpl });
    let signed, hideQr;
    const cancel = () => session.close();
    try {
      signal?.throwIfAborted();
      signal?.addEventListener('abort', cancel, { once: true });
      hideQr = await pair(transport.walletUri(session.walletUri));
      signal?.throwIfAborted();
      signed = await session.sign();
    } finally {
      signal?.removeEventListener('abort', cancel);
      try { session.close(); } finally { hideQr?.(); }
    }
    hash = codec.browserSignedTransactionHashHex(signed.signedTransaction, networkPrefix);
    check(txPattern.test(hash) && signed.hashHex === hash, 'The signed Stock transaction hash changed.');
    check(Number.isSafeInteger(signed.expiresAtMs) && Date.now() < signed.expiresAtMs, 'The signed transaction expired during approval.');
    // A newer height is allowed only on the same authenticated history with
    // exactly the row reviewed before pairing.
    const confirmation = readBudget(signed.expiresAtMs);
    approval = await proofs.approval(path + '.norito', confirmation, approval);
    const checkRetained = retainApproval(stored(hash, true), approval.frame, approval.source.position, binding(hash));
    report({ hash, status: 'signed', receipt: `npm run stock:settle -- receipt '${network}' '${sessionId}' ${hash}` });
    const client = new browser.ToriiBrowserClient(baseUrl, { networkId, networkPrefix, fetchImpl: fetchPublic });
    stored(hash); // Recheck the retained directory before the only network write.
    checkRetained();
    checkTime(confirmation);
    requireFresh(approval.source);
    signal?.throwIfAborted();
    try {
      await client.submitTransaction(signed.signedTransaction);
    } catch {
      // Admission can succeed even if its response is lost. Never retry a
      // write or infer execution from an HTTP status.
      report({ hash, status: 'admission unknown, checking execution' });
    }
  }

  const poll = readBudget();
  for (let attempt = 0; attempt < 60; attempt++) {
    signal?.throwIfAborted();
    const receipt = await proofs.receipt(path + '/transactions/' + hash + '.norito', poll, approval, hash);
    if (receipt) {
      check(BigInt(receipt.creationTimeMs) <= BigInt(Date.now() + 5000)
        && BigInt(receipt.position.height) > BigInt(approval.source.position.height), 'Invalid execution height or timestamp.');
      const outstandingAtExecution = outstandingAwards(sdk, pins, receipt.sessionRecordBytes, xorAssetDefinition);
      return { hash, status: 'execution verified', network, sessionId, ...receipt.position,
        ...(award ? { award } : {}), outstandingAtExecution };
    }
    if (attempt < 59) {
      await wait(2000);
      // Only a pending response, before any history processing, can reach
      // this point. Each poll keeps the remaining shared transient retries.
      poll.deadline = performance.now() + batchMs;
    }
  }
  throw new RequestError('Execution unconfirmed. Recheck the receipt using the signed hash.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') console.log(usage);
  else try {
    if (!['receipt', 'verify'].includes(args[0])) check(process.stdout.isTTY, 'Run interactively to keep the one-use wallet QR out of logs.');
    console.log(JSON.stringify(await runStock(args), null, 2));
  } catch (error) {
    console.error('Stock request stopped.', error instanceof RequestError ? error.message
      : 'Check the native SDK, pinned deployment, proof mirror and wallet. If a hash was printed, use the receipt command.');
    process.exitCode = 1;
  }
}
