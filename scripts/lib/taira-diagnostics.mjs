export { votingObservation } from './stock-voting.mjs';
import { committeeShape } from './stock-voting.mjs';
import assert from 'node:assert/strict';
import { AccountIdBytes } from '../../../iroha/javascript/iroha_js/dist/accountIdCommitment.js';
import { NetworkId, ToriiBrowserClient } from '../../../iroha/javascript/iroha_js/dist/browser.js';
import { TAIRA_NETWORK_ID } from '../../src/chain/taira.ts';
export { tairaRelayStatus } from './stock-connect.mjs';

// Public deployment hints only. No registration, signature or finality verification.
// Taira's nginx renderer applies the same exposed headers to OPTIONS and POST.
// A preflight can reveal an old edge configuration without submitting a transaction.
export function transactionCors(response, origin) {
  const tokens = name => (response.headers.get('access-control-' + name) ?? '')
    .toLowerCase().split(',').map(value => value.trim());
  const exposed = tokens('expose-headers');
  const missing = ['x-iroha-entrypoint-hash', 'x-iroha-signed-transaction-hash']
    .filter(header => !exposed.includes(header) && !exposed.includes('*'));
  const methods = tokens('allow-methods'), headers = tokens('allow-headers');
  const allowed = response.ok && !response.redirected
    && [origin, '*'].includes(response.headers.get('access-control-allow-origin'))
    && (methods.includes('post') || methods.includes('*'))
    && (headers.includes('*') || ['content-type', 'x-iroha-public-key'].every(name => headers.includes(name)));
  return { allowed, missing, compatible: allowed && missing.length === 0 };
}

export function publicJson(response, limit) {
  return boundedJson(response, limit, 200);
}

async function boundedJson(response, limit, status) {
  const length = response.headers.get('content-length');
  if (response.status !== status || response.redirected || !response.body
      || !/^application\/json(?:;|$)/iu.test(response.headers.get('content-type') ?? '')
      || (length !== null && (!/^\d{1,9}$/u.test(length) || Number(length) > limit))) {
    void response.body?.cancel().catch(() => {});
    throw new Error('Expected a bounded public JSON response.');
  }
  const bytes = new Uint8Array(limit);
  let size = 0;
  for await (const chunk of response.body) {
    if (chunk.byteLength > limit - size) throw new Error('Public response exceeds the size limit.');
    bytes.set(chunk, size);
    size += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)));
}

// A relay can pair successfully while Torii still rejects the 50-byte ID.
// This public SDK read never supplies an identity to a signing session.
export async function inspectStockAccount(pins, origin, accountId, fetchImpl = globalThis.fetch) {
  const inspection = { accepted:false };
  try {
    const account = AccountIdBytes.fromI105ForDiscriminant(accountId, pins.networkPrefix);
    const client = new ToriiBrowserClient(pins.baseUrl, {
      networkId:NetworkId.parse(pins.network), networkPrefix:pins.networkPrefix,
      async fetchImpl(url, init) {
        assert.ok(new URL(url).href === pins.baseUrl + '/v1/accounts/inspect' && init.method === 'POST');
        const body = JSON.parse(init.body);
        const headers = new Headers(init.headers);
        assert.ok(body.account_id === accountId && body.network_id === pins.network && !headers.has('authorization'));
        headers.set('Origin', origin);
        const res = await fetchImpl(url, { ...init, headers, redirect:'error', credentials:'omit', cache:'no-store' });
        inspection.http = res.status;
        inspection.cors = res.headers.get('access-control-allow-origin') === origin;
        if (res.ok) {
          const data = await publicJson(res.clone(), 65_536);
          inspection.canonicalBytesMatch = data.account_id_hex === '0x' + Buffer.from(account.bytes).toString('hex')
            && data.kind === 'single_key' && data.curve_id === 2 && data.algorithm === 'ml-dsa';
        } else if (res.status === 400) {
          const error = await boundedJson(res.clone(), 4096, 400).catch(() => null);
          inspection.accountCodecRejected = error?.code === 'query_validation_failed'
            && error.message === 'account_id is not a canonical native account for this network';
        }
        return res;
      },
    });
    const identity = await client.inspectAccountIdentity(accountId, { signal:AbortSignal.timeout(15_000) });
    inspection.accepted = identity.accountId === accountId && identity.networkId === pins.network
      && identity.baseUrl === pins.baseUrl && inspection.cors && inspection.canonicalBytesMatch;
  } catch { /* Keep all server and SDK diagnostics private. */ }
  return inspection;
}

const kem = { suite: 'ML-KEM-768', bytes: 1184, pattern: '^[A-Za-z0-9_-]{1579}$' };
const legacy = { suite: 'X25519', bytes: 32, pattern: '^[A-Za-z0-9_-]{43}$' };

export function connectRegistration(document) {
  const operation = document?.paths?.['/v1/connect/session']?.post;
  function keyShape(body, name) {
    if (body?.content?.['application/json']?.schema?.$ref !== '#/components/schemas/' + name) return null;
    const schema = document?.components?.schemas?.[name];
    const key = schema?.properties?.app_pk;
    if (!Array.isArray(schema?.required) || !schema.required.includes('app_pk') || key?.type !== 'string') return null;
    // Compare allowlisted literals only. Never execute or echo a remote regex.
    return [kem, legacy].find(shape => shape.pattern === key.pattern) ?? null;
  }
  const request = keyShape(operation?.requestBody, 'ConnectSessionCreateRequest');
  const response = keyShape(operation?.responses?.['200'], 'ConnectSessionCreateResponse');
  return { required: kem, request, response, compatible: request === kem && response === kem };
}

// Only the original Taira release can select this policy. An override for
// local qualification or another deployment keeps the strict policy.
export function tairaMigration(profile, network) {
  return profile === 'taira' && network === TAIRA_NETWORK_ID;
}

export function nativeCommittees(first, second, network, profile) {
  const required = tairaMigration(profile, network) ? 'BLS-normal' : 'ML-DSA-65';
  const linked = first?.block_header?.height === 1 && first.block_header.prev_block_hash === null
    && second?.block_header?.height === 2 && typeof network === 'string'
    && /^hash:[0-9A-F]{63}[13579BDF]#[0-9A-F]{4}$/u.test(network)
    && second.block_header.prev_block_hash === network;
  const genesis = linked ? committeeShape(first.committee) : null;
  const block2 = linked ? committeeShape(second.committee) : null;
  return { required, linked, genesis, block2, compatible: genesis === required && block2 === required };
}

// Kagami's public profiles and iroha-stock's commissioning policy have
// separate requirements. Neither can be inferred from the other.
export function consensusCompatibility(profile, advertisedMode, network, verifiedPqNetwork) {
  const mode = ['permissioned', 'npos'].includes(advertisedMode) ? advertisedMode : 'unknown';
  const publicProfile = profile === 'taira' || profile === 'minamoto';
  const signedPq = typeof network === 'string' && verifiedPqNetwork === network
    && /^hash:[0-9A-F]{63}[13579BDF]#[0-9A-F]{4}$/u.test(network);
  return {
    mode,
    matchesPublicProfile: publicProfile && mode === 'npos',
    matchesStockPolicy: mode === (tairaMigration(profile, network) || signedPq ? 'npos' : 'permissioned'),
  };
}
