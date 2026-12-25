// Explicit, registration-only probe of the separate Taira relay. Never open a
// socket, display a QR, or request wallet/account access. Revoke a successful
// registration with its one-time management token before returning.
import { loadEnv } from 'vite';
import { selectStockRelease } from '../src/chain/stock-profile.ts';
import { TAIRA_MLKEM_RELAY, TAIRA_MLKEM_PATH } from '../src/chain/taira.ts';
import { stockConnectTransport } from './lib/stock-connect.mjs';
import { NetworkId, createConnectSessionPreview, deleteConnectSession, registerConnectSession } from '../../iroha/javascript/iroha_js/dist/connect.browser.js';

const { pins } = selectStockRelease(loadEnv('development', process.cwd()));
if (pins.connectTransport !== TAIRA_MLKEM_RELAY) throw new Error('Select the versioned Taira relay explicitly.');
const origin = process.env.SORA_CARS_ORIGIN ?? 'http://127.0.0.1:3000';
if (origin !== 'http://127.0.0.1:3000' && (!origin.startsWith('https://') || new URL(origin).origin !== origin)) {
  throw new Error('Set the exact HTTPS game origin.');
}
const report = { date:new Date().toISOString(), origin, route:TAIRA_MLKEM_PATH, network:pins.network, registered:false, revoked:false };
const { fetchImpl } = stockConnectTransport(pins, async (url, init) => {
  if (!['POST', 'DELETE'].includes(init.method)) throw new Error();
  const headers = new Headers(init.headers);
  headers.set('Origin', origin);
  const response = await fetch(url, { ...init, headers, signal:AbortSignal.timeout(20_000) });
  report[init.method] = { http:response.status, cors:response.headers.get('access-control-allow-origin') === origin };
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error();
  }
  return response;
});
const preview = createConnectSessionPreview({ networkId: NetworkId.parse(pins.network), node:pins.baseUrl });
try {
  const registration = await registerConnectSession(pins.baseUrl, preview, { node:pins.baseUrl, fetchImpl });
  report.registered = true;
  await deleteConnectSession(pins.baseUrl, registration.sid, { tokenManagement:registration.token_management, fetchImpl });
  report.revoked = true;
  if (!report.POST.cors || !report.DELETE.cors) process.exitCode = 1;
} catch {
  process.exitCode = 1;
} finally {
  preview.appKeyPair.privateKey.fill(0);
  console.log(JSON.stringify(report));
}
