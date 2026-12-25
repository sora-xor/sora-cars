import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { nativeSourceRoot } from '../scripts/lib/native-source-root.mjs';
import { NetworkId, createConnectSessionPreview } from '@iroha/iroha-js/connect-browser';
import { RaceChainClient } from '../src/chain/client';
import { accountProtocol, releaseNetworkId, TAIRA_NETWORK_ID, TAIRA_NETWORK_PREFIX, TAIRA_TORII_URL } from '../src/chain/taira';

test('account pairing protocol is release-selected and invalid values cannot silently use X25519', () => {
  assert.equal(accountProtocol(), 'x25519');
  assert.equal(accountProtocol('x25519'), 'x25519');
  assert.equal(accountProtocol('ml-kem-768'), 'ml-kem-768');
  assert.equal(accountProtocol('auto'), null);
});

test('unconfigured app builds bind Connect to the native public Taira genesis identity', () => {
  const deployment = JSON.parse(readFileSync(new URL('./fixtures/taira-identity.json', import.meta.url), 'utf8'));
  assert.equal(TAIRA_NETWORK_ID, deployment.network_id);
  assert.equal(TAIRA_TORII_URL, deployment.torii_url);
  assert.equal(TAIRA_NETWORK_PREFIX, deployment.network_prefix);
  const example = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  assert.ok(example.split(/\r?\n/u).includes('VITE_TAIRA_NETWORK_ID="' + deployment.network_id + '"'));
  for (const override of [undefined, '']) {
    const networkId = releaseNetworkId(override);
    assert.equal(NetworkId.parse(networkId).toString(), deployment.network_id);
    const preview = createConnectSessionPreview({ networkId: NetworkId.parse(networkId), node: TAIRA_TORII_URL });
    assert.equal(preview.networkId.toString(), deployment.network_id);
    const client = new RaceChainClient({ networkId, toriiUrl: TAIRA_TORII_URL });
    assert.notEqual(client.state.phase, 'unconfigured');
    assert.equal(client.canStake, false, 'pairing readiness cannot qualify a game profile');
  }
});

test('a replacement endpoint cannot change the bundled network binding', async () => {
  const foreign = JSON.parse(readFileSync(join(nativeSourceRoot(), 'javascript/iroha_js/test/fixtures/game-v1-codec.json'), 'utf8')).network_id;
  assert.notEqual(foreign, TAIRA_NETWORK_ID);
  const client = new RaceChainClient({ toriiUrl: 'https://alternative.example', networkId: releaseNetworkId(), fetchImpl: async () => Response.json({ version: 1, enabled: true, native_game_sessions: true, network_id: foreign, profiles: [] }) });
  await client.probe();
  assert.match(client.state.reason!, /Endpoint network identity differs/);
  assert.equal(client.canStake, false);
  assert.equal(releaseNetworkId(foreign), foreign, 'reviewed build-time deployments can supply an explicit pin');
});
