// Bundle this module by itself for the SCP1 entry dialog. The game's pinned
// portable SCR1 SDK has a different wire and cannot process these payloads.
import { NetworkId, NumericV1, ToriiBrowserClient, normalizeAssetDefinitionId } from '../../../iroha/javascript/iroha_js/dist/browser.js';
import {
  createConnectAppSession, createConnectPairingSession, createConnectSessionPreview, deleteConnectSession,
  registerConnectSession, validateConnectTransactionTransportStatus,
} from '../../../iroha/javascript/iroha_js/dist/connect.browser.js';
import { buildGameInstructionV1, decodeGameValueV1, encodeGameValueV1, encodeStockAdmissionV1, gameHashLiteralV1, gameMessageHashV1 } from '../../../iroha/javascript/iroha_js/dist/game.js';
import { encodeRaceValueV1, raceGameplayHashV1, raceInputPayloadV1 } from '../../../iroha/javascript/iroha_js/dist/race.js';
import { stockCheckpointDigestV1 } from '../../../iroha/javascript/iroha_js/dist/stockReplay.js';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { STOCK_APPLICATION_ID_V1, STOCK_REPLAY_PROFILE_ID_V1 } from '../../../iroha/javascript/iroha_js/dist/noritoGameRegistry.js';
import {
  browserSignedTransactionHashHex, browserTransactionPayloadHashHex,
  buildBrowserInstructionTransactionPayload, finalizeBrowserInstructionTransaction,
  validateBrowserInstructionTransactionSignable,
} from '../../../iroha/javascript/iroha_js/dist/public/transactionCodec.js';
import { sha3_384 } from '@noble/hashes/sha3';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { stockConnectTransport, stockTransactionTransport } from './stock-connect.mjs';
import { assertStockFee } from './stock-fees.mjs';
import { votingObservation } from './stock-voting.mjs';
import { TAIRA_BLS_STOCK_NETWORK_ID, TAIRA_MLKEM_PATH, TAIRA_MLKEM_RELAY } from '../../src/chain/taira.ts';

const application = gameHashLiteralV1(hexToBytes(STOCK_APPLICATION_ID_V1));
const profile = gameHashLiteralV1(hexToBytes(STOCK_REPLAY_PROFILE_ID_V1));
const tracks = ['neon_tokyo', 'harbor', 'sakura'];
const ttlMs = 120_000;
const maxRow = 512 * 1024;
// Torii includes the roster in each of up to 32 summaries. At eight seats
// per grid, the ML-DSA input keys alone exceed 1,000,000 JSON bytes.
const maxPageRows = 32;
const maxPageBytes = 4 * 1024 * 1024;
export const available = true;

class LocalError extends Error {}
function requireEntry(ok, message) {
  if (!ok) throw new LocalError(message);
}

// Do not echo arbitrary server or Connect errors containing session credentials.
export function entryError(error, fallback = 'Check the network, Stock session, fee and wallet approval.') {
  return error instanceof LocalError ? error.message : fallback;
}

function literal(value) {
  return typeof value === 'string' && /^hash:[0-9A-F]{63}[13579BDF]#[0-9A-F]{4}$/u.test(value)
    && gameHashLiteralV1(hexToBytes(value.slice(5, 69))) === value;
}

function positive(value, name) {
  try {
    if (typeof value === 'string' && value.length <= 160 && NumericV1.decodeQuantityJson(value).mantissa > 0n) return value;
  } catch { /* show the same local validation message */ }
  throw new LocalError('Use a positive ' + name + ' in canonical XOR units, for example 1 or 0.25.');
}

function height(value) {
  if (typeof value === 'number' && Number.isSafeInteger(value)) value = String(value);
  requireEntry(typeof value === 'string' && /^[1-9]\d{0,19}$/u.test(value) && BigInt(value) < (1n << 64n), 'Check the exact block height or revision.');
  return value;
}

function nativeManifest(track, capacity) {
  requireEntry(Number.isInteger(track) && tracks[track] && Number.isInteger(capacity) && capacity >= 2 && capacity <= 8,
    'Choose a native circuit and a grid size from 2 to 8.');
  return {
    version: 1, application_id: application, profile_id: profile,
    application_parameters: Array.from(encodeRaceValueV1('RaceTrackV1', { kind: tracks[track], value: null })),
    min_participants: 2, max_participants: capacity, batch_ticks: 6, max_ticks: 8100,
    max_input_bytes: 12, max_participant_data_bytes: 1,
    access: { kind: 'public', public_key: null }, payout_policy: { kind: 'equal_winners_or_refund', value: null },
  };
}

export function freshSessionId() {
  const id = crypto.getRandomValues(new Uint8Array(32));
  id[31] |= 1;
  return gameHashLiteralV1(id);
}

async function boundedJson(response, limit = maxRow) {
  const length = response.headers.get('content-length');
  requireEntry(response.status === 200 && !response.redirected && response.body
    && /^application\/json(?:;|$)/iu.test(response.headers.get('content-type') ?? '')
    && (length === null || (/^\d{1,7}$/u.test(length) && Number(length) <= limit)), 'No bounded JSON session at this endpoint.');
  const buffer = new Uint8Array(limit);
  let offset = 0;
  const reader = response.body.getReader();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      requireEntry(value.length <= limit - offset, 'Session exceeds the lobby bound.');
      buffer.set(value, offset);
      offset += value.length;
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer.subarray(0, offset)));
  } finally { await reader.cancel(); }
}

// Discovery is optional. Neither a profile advertisement nor an endpoint
// height can enable a signature, set the fee asset, or authenticate a seat.
export async function entryHints(pins, action, signal, cursor, fetchImpl = globalThis.fetch) {
  const list = action === 'list' || action === 'match';
  const url = new URL(list ? '/v1/games/sessions' : '/v1/games/capabilities', pins.baseUrl);
  requireEntry(url.protocol === 'https:' && url.origin === pins.baseUrl, 'Unexpected Stock origin.');
  if (list) {
    url.searchParams.set('application_id', application);
    url.searchParams.set('profile_id', profile);
    if (cursor !== undefined) {
      requireEntry(literal(cursor), 'Invalid lobby cursor.');
      // The cursor is a String parsed by Hash::from_str, unlike the typed JSON filters.
      url.searchParams.set('cursor', cursor.slice(5, 69).toLowerCase());
    }
  }
  const reply = await boundedJson(await fetchImpl(url, { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
    headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]) }),
  list ? maxPageBytes : maxRow);
  requireEntry(reply.version === 1 && reply.network_id === pins.network, 'Unexpected network.');
  if (!list) return { currentHeight: height(reply.current_height), items: [] };
  requireEntry(Array.isArray(reply.items) && reply.items.length <= maxPageRows, 'Invalid lobby page.');
  const items = [];
  const circuits = tracks.map(kind => encodeRaceValueV1('RaceTrackV1', { kind, value: null }));
  for (const item of reply.items) {
    if (item?.phase?.kind !== 'lobby' || item.asset_definition !== pins.xorAssetDefinition
      || (item.network_id !== undefined && item.network_id !== pins.network)
      || item.manifest?.application_id !== application || item.manifest?.profile_id !== profile
      || item.manifest.access?.kind !== 'public' || !literal(item.session_id)) continue;
    // Some listings omit the circuit or roster. Never infer an empty grid
    // from a missing roster, or let a malformed room hide the other listings.
    let stake;
    try { stake = positive(item.stake, 'stake'); } catch { continue; }
    const hint = { sessionId: item.session_id, stake };
    if (action === 'match') {
      try { hint.deadline = height(item.deadline_height); } catch { continue; }
    }
    const { application_parameters: parameters, max_participants: capacity } = item.manifest;
    if (parameters !== undefined) {
      if (!Array.isArray(parameters)) continue;
      const track = circuits.findIndex(bytes => bytes.length === parameters.length && bytes.every((byte, i) => byte === parameters[i]));
      if (track < 0) continue;
      hint.track = track;
    }
    if (capacity !== undefined) {
      if (!Number.isInteger(capacity) || capacity < 2 || capacity > 8) continue;
      hint.capacity = capacity;
    }
    if (item.participants !== undefined) {
      if (!Array.isArray(item.participants) || item.participants.length > (capacity ?? 8)) continue;
      hint.count = item.participants.length;
    }
    items.push(hint);
  }
  // Torii uses an exclusive cursor ordered by raw hash bytes. Canonical
  // uppercase literals preserve this order, including across filtered pages.
  const next = reply.next_cursor;
  return literal(next) && (cursor === undefined || next > cursor) ? { items, nextCursor: next } : { items };
}

// This is a public hint, never finality. Only the independently provisioned
// wallet can authorize on a finalized lobby. Rebuild every immutable rule
// locally, and bind all three Join expectations on the ledger as well.
async function observedRoom(pins, sessionId, stake, fetchPublic, recovery = false) {
  // Hash::from_str accepts the raw 32-byte hex path. The JSON body and
  // wallet authorization must still carry the complete checksummed literal.
  requireEntry(literal(sessionId), 'Invalid Stock session ID.');
  const row = await boundedJson(await fetchPublic(pins.baseUrl + '/v1/games/sessions/' + sessionId.slice(5, 69).toLowerCase(),
    { headers: { Accept: 'application/json' } }), recovery ? 8 * 1024 * 1024 : maxRow);
  requireEntry(row?.version === 1 && row.network_id === pins.network && row.session_id === sessionId
    && row.profile_id === profile && row.asset_definition === pins.xorAssetDefinition && row.stake === stake
    && row.phase?.value === null && Array.isArray(row.participants) && Array.isArray(row.payout_claims)
    && [row.resources, row.item_stakes].every(value => Array.isArray(value) && !value.length),
  'Expected a public, paid Stock lobby on this network with the exact XOR stake.');
  const capacity = row.manifest?.max_participants;
  const track = row.manifest?.application_parameters?.[0];
  const manifest = nativeManifest(track, capacity);
  const manifestHash = gameHashLiteralV1(gameMessageHashV1(pins.network, 'session-manifest', manifest));
  requireEntry(bytesToHex(encodeGameValueV1('GameManifestV1', row.manifest)) === bytesToHex(encodeGameValueV1('GameManifestV1', manifest))
    && row.manifest_hash === manifestHash && row.participants.length <= capacity, 'Unexpected Stock rules or manifest hash.');
  return { track, capacity, manifestHash, deadline: height(row.deadline_height), revision: height(row.revision), row,
    count: row.participants.length, roster: JSON.stringify(row.participants) };
}

async function lobby(pins, sessionId, stake, fetchPublic, playing = false) {
  const room = await observedRoom(pins, sessionId, stake, fetchPublic);
  const { row } = room;
  requireEntry(row.phase.kind === (playing ? 'playing' : 'lobby') && !row.payout_claims.length,
    'Expected a public, paid Stock lobby on this network with the exact XOR stake.');
  // Mirror the wallet's initial-history constraints. A peer cannot use a
  // fresh browser race to displace a certified batch or pending controls.
  const count = row.participants.length;
  requireEntry(height(row.revision) === String(1 + count + Number(playing)) && row.next_tick === 0 && String(row.epoch) === '0'
    && row.result === null && row.verification_id === null && row.terminal_at_height === null
    && row.pending_certificate === null && (playing || row.checkpoint === null)
    && [row.forced_batches, row.transcript_anchors].every(v => Array.isArray(v) && !v.length)
    && [row.input_commitments, row.input_reveals].every(v => Array.isArray(v)
      && v.length === (playing ? count : 0) && v.every(item => item === null)),
  'The lobby changed or already has gameplay history. Check the ledger before continuing.');
  const accounts = new Set(), inputKeys = new Set();
  for (const p of row.participants) {
    requireEntry(typeof p?.account === 'string' && p.account.length > 0 && p.account.length <= 16_384
      && typeof p.input_key === 'string' && /^ee01a00f[0-9A-F]{3904}$/u.test(p.input_key)
      && p.dnf_at_tick === null && !accounts.has(p.account) && !inputKeys.has(p.input_key)
      && Array.isArray(p.application_data) && p.application_data.length === 1
      && Number.isInteger(p.application_data[0]) && p.application_data[0] >= 0 && p.application_data[0] <= 5,
    'Unexpected gameplay key, car or duplicate participant.');
    accounts.add(p.account);
    inputKeys.add(p.input_key);
  }
  if (playing) {
    const signed = row.checkpoint;
    requireEntry(count >= 2 && signed?.checkpoint?.tick === 0 && signed.checkpoint.terminal === false
      && signed.checkpoint.session_id === sessionId && String(signed.checkpoint.epoch) === '0'
      && [signed.signatures, signed.replay].every(v => Array.isArray(v) && !v.length)
      && literal(row.roster_hash), 'Expected the initial playing checkpoint, with no forced history.');
  }
  return { ...room, accounts, inputKeys };
}

async function bindRace(pins, room, fetchPublic) {
  const { network, networkPrefix, baseUrl } = pins, networkId = NetworkId.parse(network);
  const client = new ToriiBrowserClient(baseUrl, { networkId, networkPrefix, fetchImpl: fetchPublic });
  const { session_id: sessionId, manifest, roster_hash: rosterHash } = room.row;
  const players = room.row.participants.map(player => ({
    account: player.account, inputKeyHex: player.input_key.slice(8).toLowerCase(), car: player.application_data[0],
  }));
  const entrants = await Promise.all(players.map(async player => ({
    ...player, nativeIdentity: await client.inspectAccountIdentity(player.account),
  })));
  const admission = encodeStockAdmissionV1({ networkId, sessionId, baseUrl, entrants });
  requireEntry(admission.rosterHash === rosterHash, 'The original admission and roster hash differ.');
  return { network, sessionId, rosterHash, players, track: room.track, stake: room.row.stake,
    manifestHash: room.manifestHash, manifestBytes: encodeGameValueV1('GameManifestV1', manifest),
    admissionBytes: admission.admissionBytes };
}

// This is a local tournament constraint. The Stock manifest stays public and
// different drivers can occupy different slots in each round.
function checkGrid(grid, stake, room, full) {
  if (!grid) return;
  requireEntry(grid.stake === stake && grid.track === room.track && grid.capacity === room.capacity
    && (!full || room.count === grid.capacity)
    && (!grid.accounts || (grid.accounts.length === grid.capacity
      && Array.from(room.accounts ?? []).every(account => grid.accounts.includes(account)))),
  'Check the tournament circuit, grid size, stake and returning drivers. Start only with the full grid.');
}

// The browser only signs fresh cooperative races. For an existing certified
// or forced history, a zero-based reconstruction would discard ledger input.
export async function readPlaying(pins, sessionId, stake, signal, fetchImpl = globalThis.fetch, expectedGrid) {
  requireEntry(literal(pins.network) && literal(sessionId) && new URL(pins.baseUrl).origin === pins.baseUrl
    && new URL(pins.baseUrl).protocol === 'https:', 'Check the network and exact session ID.');
  const fetchPublic = (url, init = {}) => {
    requireEntry(new URL(url).origin === pins.baseUrl, 'Unexpected request origin.');
    return fetchImpl(url, { ...init, redirect:'error', credentials:'omit', referrerPolicy:'no-referrer', cache:'no-store',
      signal:AbortSignal.any([signal, AbortSignal.timeout(15_000), ...(init.signal ? [init.signal] : [])]) });
  };
  const room = await lobby(pins, sessionId, positive(stake, 'stake'), fetchPublic, true);
  checkGrid(expectedGrid, stake, room, true);
  return bindRace(pins, room, fetchPublic);
}

export function checkpointFor(race, replay, state) {
  const count = race.players.length;
  requireEntry(replay instanceof Uint8Array && state.trackId === race.track && state.cars.length === count
    && state.tick > 0 && state.tick <= 8100 && state.tick % 6 === 0 && replay.length === count * state.tick
    && (state.tick === 8100 || state.cars.every(car => car.finishTick !== null)), 'Expected an exact terminal Stock replay.');
  const batches = [];
  for (let tick = 0; tick < state.tick; tick += 6) {
    const inputs = race.players.map((_, slot) => raceInputPayloadV1(Array.from({ length: 6 },
      (_, frame) => replay[(tick + frame) * count + slot])));
    batches.push({ start_tick: tick, inputs });
  }
  const nativeState = { tick: state.tick, track: { kind: tracks[race.track], value: null },
    cars: state.cars.map(car => ({ progress_mm: car.progress, lateral_mm: car.x,
      speed_mm_per_tick: car.speed, lateral_velocity_mm_per_tick: car.vx, boost_energy: car.energy,
      finish_tick: car.finishTick, dnf_tick: null })) };
  const checkpoint = { session_id: race.sessionId, tick: state.tick, epoch: '0', terminal: true,
    transcript_root: gameHashLiteralV1(gameMessageHashV1(race.network, 'input-transcript', { batches, dnf_events: [] })),
    state_root: gameHashLiteralV1(raceGameplayHashV1(race.network, 'simulation-state', nativeState)) };
  const digest = stockCheckpointDigestV1({
    networkIdBytes: hexToBytes(race.network.slice(5,69)), manifestBytes: race.manifestBytes, admissionBytes: race.admissionBytes,
    checkpointBytes: encodeGameValueV1('GameCheckpointV1', checkpoint), replay,
  });
  return { digest, checkpoint };
}

export function certificate(race, replay, state, signatures) {
  const { digest, checkpoint } = checkpointFor(race, replay, state);
  requireEntry(signatures.length === race.players.length && race.players.every((player, slot) =>
    signatures[slot]?.length === 3309 && ml_dsa65.verify(signatures[slot], digest, hexToBytes(player.inputKeyHex))),
  'The replay needs an exact ML-DSA-65 signature from every original driver.');
  return encodeGameValueV1('CommitStockCheckpointV1', {
    session_id:race.sessionId, frontier:null, checkpoint: { checkpoint, replay: Array.from(replay),
      signatures: signatures.map((bytes, slot) => ({ slot, signature: bytesToHex(bytes).toUpperCase() })) },
  });
}

// Size the full-room, maximum-duration certificate with the actual native
// codec. This unsigned sizing sample never enters an instruction or wallet.
// A single fee-limited ML-DSA authority adds 322 bytes with the fixture fee.
// Reserve 1 KiB for that wrapper and fee variation, before Connect framing.
function checkpointPayloadBudget(sessionId, capacity) {
  const checkpoint = { session_id: sessionId, epoch: '0', tick: 8100, terminal: true,
    transcript_root: sessionId, state_root: sessionId };
  const signatures = Array.from({ length: capacity }, (_, slot) => ({ slot, signature: '01'.repeat(3309) }));
  return 1024 + encodeGameValueV1('CommitStockCheckpointV1', {
    session_id: sessionId, frontier: null,
    checkpoint: { checkpoint, signatures, replay: Array(capacity * 8100).fill(0) },
  }).byteLength;
}

// The compiled Stock adapter is identified by its exact profile ID. Its standalone
// proof qualification flag and the generic large-proof transport flag do not apply.
// Never gate progress or payout for existing participants on an advertisement.
export async function checkStockEntry(pins, sessionId, capacity, fetchPublic) {
  const reply = await boundedJson(await fetchPublic(pins.baseUrl + '/v1/games/capabilities',
    { headers: { Accept: 'application/json' } }));
  const relay = pins.connectTransport === TAIRA_MLKEM_RELAY
    ? await boundedJson(await fetchPublic(pins.baseUrl + TAIRA_MLKEM_PATH + '/status',
      { headers: { Accept: 'application/json' } }), 4096)
    : undefined;
  validateStockCapabilities(pins, sessionId, capacity, reply, relay);
  // Original Taira keeps its historical BLS genesis. A new profile alone
  // is insufficient to start charging. Only the wallet can authenticate
  // the actual transition, the execution result and the witness quorum.
  if (pins.network !== TAIRA_BLS_STOCK_NETWORK_ID) return;
  const tip = height(reply.current_height);
  requireEntry(Number.isSafeInteger(Number(tip)), 'Invalid Taira voting height.');
  const read = async path => boundedJson(await fetchPublic(pins.baseUrl + path,
    { headers: { Accept: 'application/json' } }), 8 * 1024 * 1024);
  const status = await read('/status');
  requireEntry(status?.sumeragi?.mode_tag === 'npos', 'Paid Taira entry requires NPoS.');
  const proof = await read('/v1/bridge/finality/' + tip);
  requireEntry(votingObservation(proof, tip)?.suite === 'ML-DSA-65',
    'Paid Taira entry requires an ML-DSA-65 voting committee at the advertised height.');
}

export function validateStockCapabilities(pins, sessionId, capacity, reply, relay) {
  requireEntry(reply.version === 1 && reply.network_id === pins.network, 'Unexpected network.');
  requireEntry(reply.enabled === true && reply.native_game_sessions === true
    && Array.isArray(reply.profiles) && reply.profiles.some(p => p?.profile_id === profile),
    'This network does not advertise the Stock race profile (SCP1). Paid race entry is unavailable.');
  requireEntry(reply.fee_asset_id === pins.xorAssetDefinition,
    'The network fee asset differs from the pinned XOR asset. Paid race entry is unavailable.');
  return validateStockTransport(sessionId, capacity, stockTransactionTransport(pins, reply, relay));
}

// Diagnostics must also report undersized transaction frames when the game
// profile is absent. A successful account-only relay cannot substitute for it.
export function validateStockTransport(sessionId, capacity, transport) {
  const budget = checkpointPayloadBudget(sessionId, capacity);
  try {
    return validateConnectTransactionTransportStatus(transport, budget);
  } catch {
    throw new LocalError('The endpoint did not confirm enough Connect capacity for a full ' + capacity
      + '-driver checkpoint. Check its frame and session buffer limits before entering.');
  }
}

function stockFetch(baseUrl, active, fetchImpl) {
  return (url, init = {}) => {
    requireEntry(new URL(url).origin === baseUrl, 'Unexpected request origin.');
    return fetchImpl(url, {
      ...init, redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([active, AbortSignal.timeout(15_000), ...(init.signal ? [init.signal] : [])]),
    });
  };
}

// Both account pairing and transaction approval use the native SDK. An account
// check has no signing permissions and returns only the verified account ID.
async function withStockWallet(pins, { active, fetchImpl, webSocketImpl, onQr }, transact) {
  const { baseUrl, network, networkPrefix } = pins;
  const transport = stockConnectTransport(pins, fetchImpl, webSocketImpl);
  // The original Taira relay can prove wallet ownership before Torii
  // understands commitment IDs. Never authorize an action with this proof.
  const pairingOnly = !transact && pins.connectTransport === TAIRA_MLKEM_RELAY;
  fetchImpl = transport.fetchImpl;
  webSocketImpl = transport.webSocketImpl;
  active.throwIfAborted();
  const networkId = NetworkId.parse(network);
  const fetchPublic = stockFetch(baseUrl, active, fetchImpl);
  const client = new ToriiBrowserClient(baseUrl, { networkId, networkPrefix, fetchImpl: fetchPublic });
  const preview = createConnectSessionPreview({ networkId, node: baseUrl });
  let registration, session;
  const close = () => { if (session) void session.close(); };
  try {
    try {
      registration = await registerConnectSession(baseUrl, preview, {
        node: baseUrl,
        async fetchImpl(url, init) {
          const res = await fetchPublic(url, init);
          if (!res.ok) {
            await res.body?.cancel().catch(() => {});
            throw new LocalError(res.status === 400
              ? 'Torii rejected Stock wallet registration (HTTP 400). Check the network pin and ML-KEM-768 Connect support.'
              : 'Stock wallet registration failed (HTTP ' + res.status + ').');
          }
          return res;
        },
      });
      active.throwIfAborted();
      const options = { baseUrl, preview, session: registration, webSocketImpl };
      session = pairingOnly
        ? createConnectPairingSession({ ...options, networkPrefix })
        : createConnectAppSession({
          ...options, fetchImpl: fetchPublic,
          permissions: { methods: transact ? ['sign_transaction'] : [], events: [], resources: [] },
          inspectAccountIdentity: (id, options) => client.inspectAccountIdentity(id, options),
        });
    } finally { preview.appKeyPair.privateKey.fill(0); }
    active.addEventListener('abort', close, { once: true });
    await onQr(transport.walletUri(registration.wallet_uri));
    const approval = await session.waitForApproval();
    active.throwIfAborted();
    requireEntry(approval.networkId.toString() === network && (pairingOnly || approval.nativeIdentity) && approval.signingPublicKey.length === 1952,
      'Choose a direct ML-DSA-65 spending account on the pinned network.');
    return transact ? await transact(approval, session, client) : approval.accountId;
  } finally {
    active.removeEventListener('abort', close);
    close();
    // Revoke only this one-use registration. The SDK drains encrypted Close
    // before deletion. Teardown errors cannot invalidate a submitted transaction.
    if (registration) {
      void deleteConnectSession(baseUrl, registration.sid, {
        tokenManagement: registration.token_management,
        fetchImpl(url, init) {
          requireEntry(new URL(url).origin === baseUrl, 'Unexpected cleanup origin.');
          return fetchImpl(url, { ...init, redirect: 'error', credentials: 'omit', cache: 'no-store',
            keepalive: true, referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(5000) });
        },
      }).catch(() => {});
    }
  }
}

export async function pairStockAccount(pins, { signal, onQr, fetchImpl = globalThis.fetch, webSocketImpl }) {
  const url = new URL(pins.baseUrl);
  requireEntry(url.protocol === 'https:' && url.origin === pins.baseUrl && literal(pins.network), 'Check the Stock wallet release pins.');
  const active = AbortSignal.any([signal, AbortSignal.timeout(300_000)]);
  return withStockWallet(pins, { active, fetchImpl, webSocketImpl, onQr });
}

const recoveryOperations = ['ExpireGameSessionV1', 'ChallengeGameSessionV1', 'AdvanceGameDeadlineV1',
  'CommitGameInputsV1', 'RevealGameInputsV1'];

// An untrusted Torii observation can suggest a recovery action, never approve
// it. The desktop wallet re-derives each transition from its witnessed row.
async function recoveryRoom(pins, sessionId, stake, signal, fetchImpl) {
  requireEntry(literal(pins.network) && literal(sessionId) && new URL(pins.baseUrl).origin === pins.baseUrl
    && new URL(pins.baseUrl).protocol === 'https:', 'Check the network and exact session ID.');
  const fetchPublic = stockFetch(pins.baseUrl, signal, fetchImpl);
  const [room, tip] = await Promise.all([
    observedRoom(pins, sessionId, positive(stake, 'stake'), fetchPublic, true),
    entryHints(pins, 'height', signal, undefined, fetchImpl),
  ]);
  const { row, count, deadline, revision } = room;
  const phase = row.phase.kind, epoch = String(row.epoch), nextTick = row.next_tick;
  const players = row.participants, missingSlots = [], dnfSlots = [];
  const currentHeight = tip.currentHeight;
  const expired = BigInt(currentHeight) >= BigInt(deadline); // first possible execution is the successor
  const closed = phase === 'settled' || phase === 'cancelled';
  const started = phase !== 'lobby' && phase !== 'cancelled';
  requireEntry(['lobby', 'playing', 'selecting_checkpoint', 'forced_commit', 'forced_reveal',
    'awaiting_proof', 'settled', 'cancelled'].includes(phase)
    && Number.isInteger(nextTick) && nextTick >= 0 && nextTick <= 8100 && nextTick % 6 === 0
    && /^(?:0|[1-9][0-9]{0,3})$/u.test(epoch) && Number(epoch) * 6 <= nextTick
    && Array.isArray(row.forced_batches) && row.forced_batches.length === Number(epoch)
    && (closed || (row.result === null && row.verification_id === null && row.terminal_at_height === null
      && row.pending_certificate === null && !row.payout_claims.length))
    && (!started || (count >= 2 && literal(row.roster_hash) && row.checkpoint?.checkpoint?.session_id === sessionId))
    && [row.input_commitments, row.input_reveals].every(items => Array.isArray(items) && items.length === (started ? count : 0)),
  'Unexpected Stock recovery history. Check the selected race in your wallet.');
  const keys = new Set(), accounts = new Set();
  for (const [slot, player] of players.entries()) {
    requireEntry(typeof player?.account === 'string' && player.account.length > 0 && player.account.length <= 16_384
      && typeof player.input_key === 'string' && /^ee01a00f[0-9A-F]{3904}$/u.test(player.input_key)
      && !keys.has(player.input_key) && !accounts.has(player.account)
      && (player.dnf_at_tick === null || (Number.isInteger(player.dnf_at_tick) && player.dnf_at_tick >= 0
        && player.dnf_at_tick < nextTick && player.dnf_at_tick % 6 === 0)), 'Invalid Stock recovery roster.');
    keys.add(player.input_key);
    accounts.add(player.account);
    if (player.dnf_at_tick !== null) dnfSlots.push(slot);
    else if ((phase === 'forced_commit' && row.input_commitments[slot] === null)
      || (phase === 'forced_reveal' && row.input_reveals[slot] === null)) missingSlots.push(slot);
  }
  let operation, note;
  if (phase === 'lobby') {
    if (count >= 2) note = 'At least two drivers entered. Use Start when the grid fills or after the deadline.';
    else if (!expired) note = 'Wait for the join deadline. A lobby with fewer than two drivers can then refund all stakes.';
    else { operation = 'ExpireGameSessionV1'; note = 'Refund every original stake. Check whether the owner still has a claim.'; }
  } else if (closed) note = 'Check your authenticated receipt and claim any outstanding award in Settle or Claim.';
  else if (phase === 'awaiting_proof') note = 'The selected history is sealed. Anyone can submit settlement. Verify the award in your wallet.';
  else if (expired) {
    operation = 'AdvanceGameDeadlineV1';
    note = phase === 'forced_reveal' ? 'Advance now marks every missing driver DNF. The remaining driver may win. If all are out, settlement may refund the grid.'
      : 'Advance the expired phase. Check the next deadline immediately after the verified receipt.';
  } else if (phase === 'playing') {
    operation = 'ChallengeGameSessionV1';
    note = 'Challenge starts a 30-block checkpoint window. Only a checkpoint accepted on the ledger counts. You may lose off-chain progress.';
  } else if (phase === 'selecting_checkpoint') note = 'Checkpoint selection is open. Check the deadline and advance after it closes.';
  else if (phase === 'forced_commit') {
    operation = 'CommitGameInputsV1';
    note = 'Commit six new controls. Keep them private. Save them for recovery on another device. Reveal before the next deadline to avoid DNF.';
  } else {
    operation = 'RevealGameInputsV1';
    note = 'Reveal the six controls matching your confirmed commitment. An absent commitment cannot be replaced in this phase.';
  }
  const hint = { phase, currentHeight, deadline, revision, nextTick, epoch, missingSlots, dnfSlots, operation, note,
    accounts: players.map(player => player.account), sessionId, stake, manifestHash: room.manifestHash };
  return { ...room, hint, snapshot: JSON.stringify(row) };
}

export async function readRecovery(pins, sessionId, stake, signal, fetchImpl = globalThis.fetch) {
  return (await recoveryRoom(pins, sessionId, stake, signal, fetchImpl)).hint;
}

async function recoveryInstruction(room, operation, unlock, controls) {
  const { hint, row } = room;
  const { sessionId: session_id, epoch, nextTick: start_tick } = hint;
  requireEntry(operation === hint.operation, 'Recovery phase changed. Check the latest deadline and action.');
  if (operation === 'ExpireGameSessionV1' || operation === 'AdvanceGameDeadlineV1') {
    return buildGameInstructionV1(operation, { session_id });
  }
  const { driver, publicKey } = await unlock();
  try {
    const key = 'ee01a00f' + bytesToHex(publicKey).toUpperCase();
    const slot = row.participants.findIndex(player => player.input_key === key && player.dnf_at_tick === null);
    requireEntry(slot >= 0 && driver, 'Unlock the original active gameplay key for this session.');
    hint.slot = slot;
    const signed = (domain, fields) => {
      const digest = gameMessageHashV1(row.network_id, domain, fields);
      const signature = driver.signRecovery(digest);
      requireEntry(ml_dsa65.verify(signature, digest, publicKey), 'Invalid recovery signature.');
      return { ...fields, signature: bytesToHex(signature).toUpperCase() };
    };
    if (operation === 'ChallengeGameSessionV1') {
      return buildGameInstructionV1(operation, signed('challenge', { session_id, epoch, slot }));
    }
    const committing = operation === 'CommitGameInputsV1';
    requireEntry(hint.missingSlots.includes(slot) && (committing || literal(row.input_commitments[slot])),
      'Your slot is already recorded or has no active commitment. Check your wallet receipt.');
    requireEntry(!committing || controls, 'Choose six controls before committing.');
    const opening = await driver.opening(epoch, start_tick, slot, controls, row.input_commitments[slot]);
    const fields = { session_id, epoch, start_tick, slot };
    const reveal = { ...fields, payload: raceInputPayloadV1(opening.controls), salt: gameHashLiteralV1(opening.salt) };
    const commitment = gameHashLiteralV1(gameMessageHashV1(row.network_id, 'input-reveal', reveal));
    hint.controls = [...opening.controls];
    hint.commitment = commitment;
    if (!committing) {
      requireEntry(row.input_commitments[slot] === commitment, 'The controls differ from the retained commitment. Enter your original six controls.');
      return buildGameInstructionV1(operation, { reveal });
    }
    await opening.retain(commitment);
    return buildGameInstructionV1(operation, { input: signed('input-commitment', { ...fields, commitment }) });
  } finally { driver?.close(); }
}

export async function prepareEntry(deployment, terms, { signal, getGameplayKey, checkpointFile, replayRace, quotedCreationTimeMs,
  unlockRecovery, recoveryControls, recoveryRevision,
  fetchImpl = globalThis.fetch, webSocketImpl } = {}) {
  const { baseUrl, network, networkPrefix, xorAssetDefinition } = deployment;
  const { operation, sessionId, car } = terms;
  requireEntry(literal(network) && literal(sessionId) && Number.isInteger(networkPrefix) && networkPrefix >= 0 && networkPrefix <= 65535
    && new URL(baseUrl).protocol === 'https:' && new URL(baseUrl).origin === baseUrl
    && normalizeAssetDefinitionId(xorAssetDefinition) === xorAssetDefinition, 'Check the release pins and checksummed session ID.');
  const commit = operation === 'CommitStockCheckpointV1';
  const recovering = recoveryOperations.includes(operation);
  requireEntry(recovering || commit || ['OpenGameSessionV1', 'JoinGameSessionV1', 'StartGameSessionV1'].includes(operation), 'Unsupported Stock action.');
  const pins = { baseUrl, network, networkPrefix, xorAssetDefinition, connectTransport: deployment.connectTransport };
  const networkId = NetworkId.parse(network);
  const stake = positive(terms.stake, 'stake'), maxFee = positive(terms.maxFee, 'fee');
  try { assertStockFee(stake, maxFee); }
  catch (error) { throw new LocalError(error.message); }
  const controller = new AbortController();
  const active = AbortSignal.any([controller.signal, AbortSignal.timeout(300_000), ...(signal ? [signal] : [])]);
  active.throwIfAborted();
  const fetchPublic = stockFetch(baseUrl, active, fetchImpl);
  const isOpen = operation === 'OpenGameSessionV1', isJoin = operation === 'JoinGameSessionV1';
  let instruction, keyDigest, room, terminal;
  if (recovering) {
    room = await recoveryRoom(pins, sessionId, stake, active, fetchImpl);
    requireEntry(room.revision === recoveryRevision, 'Recovery revision changed. Read the ledger again.');
    instruction = await recoveryInstruction(room, operation, unlockRecovery, recoveryControls);
    active.throwIfAborted();
  } else if (isOpen) {
    const { track, capacity } = terms;
    const manifest = nativeManifest(track, capacity);
    const deadline = height(terms.deadline);
    const manifestHash = gameHashLiteralV1(gameMessageHashV1(network, 'session-manifest', manifest));
    room = { track, capacity, manifestHash, deadline, count: 0 };
    checkGrid(terms.expectedGrid, stake, room, false);
    instruction = buildGameInstructionV1(operation, {
      session_id: sessionId, manifest, asset_definition: xorAssetDefinition, stake, join_deadline_height: deadline,
    });
  } else {
    room = await lobby(pins, sessionId, stake, fetchPublic, commit);
    checkGrid(terms.expectedGrid, stake, room, !isJoin);
    active.throwIfAborted();
    if (commit) {
      requireEntry(checkpointFile instanceof Uint8Array && checkpointFile.length <= maxRow, 'Select a bounded signed checkpoint file.');
      const archive = checkpointFile.slice();
      const candidate = decodeGameValueV1(operation, archive);
      const race = await bindRace(pins, room, fetchPublic);
      const replay = Uint8Array.from(candidate.checkpoint.replay);
      const { state, winners } = replayRace(race.track, race.players.length, replay);
      const signatures = candidate.checkpoint.signatures.map(sig => hexToBytes(sig.signature));
      const actual = certificate(race, replay, state, signatures);
      requireEntry(actual.length === archive.length && actual.every((v,i) => v === archive[i]), 'Checkpoint differs from its complete signed replay.');
      instruction = buildGameInstructionV1(operation, candidate);
      terminal = { tick: state.tick, winners, players: race.players };
    } else if (isJoin) {
      requireEntry(room.count < room.capacity && Number.isInteger(car) && car >= 0 && car <= 5, 'Lobby full or invalid car.');
      const publicKey = await getGameplayKey();
      active.throwIfAborted();
      requireEntry(publicKey instanceof Uint8Array && publicKey.length === 1952 && publicKey.some(Boolean), 'Expected a separate ML-DSA-65 gameplay key.');
      keyDigest = bytesToHex(sha3_384(publicKey));
      const input_key = 'ee01a00f' + bytesToHex(publicKey).toUpperCase();
      requireEntry(!room.inputKeys.has(input_key), 'This gameplay key has already entered.');
      instruction = buildGameInstructionV1(operation, {
        session_id: sessionId, input_key, application_data: [car], invitation: null, resources: [],
        expected_manifest_hash: room.manifestHash, expected_asset_definition: xorAssetDefinition, expected_stake: stake,
      });
    } else {
      requireEntry(room.count >= 2, 'At least two drivers must enter before starting.');
      instruction = buildGameInstructionV1(operation, { session_id: sessionId });
    }
  }
  const review = Object.freeze({ network, operation, sessionId, stake, maxFee, xorAssetDefinition,
    track: room.track, capacity: room.capacity, manifestHash: room.manifestHash, deadline: room.deadline,
    count: room.count, revision: room.revision, car: isJoin ? car : undefined, inputKeyDigestHex: keyDigest, terminal, recovery: room.hint });
  async function refresh() {
    if (recovering) {
      const current = await recoveryRoom(pins, sessionId, stake, active, fetchImpl);
      requireEntry(current.snapshot === room.snapshot && current.hint.operation === operation,
        'The recovery state or deadline changed. Review the latest action.');
    } else if (!isOpen) {
      const current = await lobby(pins, sessionId, stake, fetchPublic, commit);
      requireEntry(['revision', 'manifestHash', 'deadline', 'roster'].every(key => room[key] === current[key]),
        'The lobby changed. Review it again.');
      requireEntry(!commit || current.row.roster_hash === room.row.roster_hash, 'The roster hash changed.');
    }
    active.throwIfAborted();
  }

  // The independent four-validator test compares this exact unsigned payload
  // with the Rust draft before either side can approve a transaction.
  function unsignedPayload({ authority, nativeIdentity, creationTimeMs }) {
    return buildBrowserInstructionTransactionPayload({
      networkId, networkPrefix, authority, nativeIdentity, baseUrl, instructions: [instruction], creationTimeMs, ttlMs,
      feePayment: { payer: 'authority', chargeLimits: [{ kind: 'nexus', assetDefinitionId: xorAssetDefinition, maxAmount: maxFee }] },
    });
  }

  // A prequoted draft binds the timestamp as well as the fee. Keep the
  // browser clock live and charge pairing time against its original TTL.
  function remaining(created, now) {
    requireEntry(Number.isSafeInteger(created) && created > 0 && created <= now && now - created < ttlMs,
      'Approval expired or has an invalid creation time.');
    return ttlMs - (now - created);
  }

  let used = false;
  async function submit({ onQr, onSigned }) {
    requireEntry(!used, 'Stock approval is single use.');
    used = true;
    active.throwIfAborted();
    let timer;
    try {
      if (quotedCreationTimeMs !== undefined) remaining(quotedCreationTimeMs, Date.now());
      await refresh();
      if (isOpen || isJoin) await checkStockEntry(pins, sessionId, room.capacity, fetchPublic);
      return await withStockWallet(pins, { active, fetchImpl, webSocketImpl, onQr }, approve);
    } finally {
      clearTimeout(timer);
      controller.abort();
    }

    async function approve({ accountId, nativeIdentity, signingPublicKey }, session, client) {
      requireEntry(!isJoin || (!room.accounts.has(accountId) && bytesToHex(sha3_384(signingPublicKey)) !== keyDigest),
        'Choose a direct ML-DSA-65 spending account separate from the gameplay key and any existing driver.');
      if (isJoin && terms.expectedGrid?.accounts) {
        requireEntry(terms.expectedGrid.accounts.includes(accountId), 'Use the same tournament wallet as in round one.');
      }
      await refresh();
      const now = Date.now();
      const creationTimeMs = quotedCreationTimeMs === undefined ? now : quotedCreationTimeMs;
      timer = setTimeout(() => controller.abort(), remaining(creationTimeMs, now));
      const binding = { networkId, networkPrefix, authority: accountId, nativeIdentity, baseUrl };
      const payloadBytes = unsignedPayload({ authority: accountId, nativeIdentity, creationTimeMs });
      const payloadHashHex = browserTransactionPayloadHashHex(payloadBytes, networkPrefix);
      const signable = validateBrowserInstructionTransactionSignable({ ...binding, payloadBytes, payloadHashHex, signingPublicKey });
      requireEntry(signable.signatureAlgorithm === 'ml-dsa', 'ML-DSA-65 approval required.');
      const signature = await session.signTransaction(payloadBytes);
      active.throwIfAborted();
      const signed = finalizeBrowserInstructionTransaction(signable, signature, signingPublicKey);
      requireEntry(browserSignedTransactionHashHex(signed.signedTransaction, networkPrefix) === signed.hashHex,
        'Unexpected signed transaction hash.');
      await refresh();
      remaining(creationTimeMs, Date.now());
      onSigned(signed.hashHex);
      active.throwIfAborted();
      try {
        await client.submitTransaction(signed.signedTransaction, { signal: active });
        return { hash: signed.hashHex, admitted: true };
      } catch {
        // A lost HTTP response cannot authorize another write. The wallet
        // checks the committed result against authenticated ledger evidence.
        return { hash: signed.hashHex, admitted: false };
      }
    }
  }
  return Object.freeze({ review, unsignedPayload, submit });
}
