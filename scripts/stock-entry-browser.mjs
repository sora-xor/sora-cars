// IPC-only companion to the desktop wallet's disposable validator test.
// Keep the reviewed network identity and substitute only loopback transports.
import { build } from 'esbuild';
import { chromium } from 'playwright';

const bundle = async () => (await build({
  stdin: { resolveDir:import.meta.dirname, contents:`
    export { entryHints, prepareEntry } from './lib/stock-browser.mjs';
    export { replayRace } from '../src/network/stock-race.ts';
  ` },
  bundle:true, platform:'browser', target:'es2022', format:'iife', globalName:'StockIntegration',
  write:false, minify:true, logLevel:'silent',
})).outputFiles[0].text;

// This entire function runs in Chromium. The wallet and its ML-DSA spending
// key stay in the parent. Never forward errors containing registration data.
async function drive({ pins, selection, authority, creationTimeMs, gameplayHex, checkpoint }) {
  const { sessionId, operation, joinDeadlineHeight } = selection;
  const { entryHints, prepareEntry, replayRace } = window.StockIntegration;
  const check = condition => { if (!condition) throw new Error('Invalid test exchange'); };
  const time = Number(creationTimeMs);
  check(Number.isSafeInteger(time) && time > 0 && /^[0-9a-f]{3904}$/u.test(gameplayHex));
  const sessions = '/v1/games/sessions';
  const game = sessions + '/' + sessionId.slice(5,69).toLowerCase();
  const connect = '/v1/connect/session';
  let sid, socket, signed, hashHex, paired = false, stage = 'setup', http;
  let revoked;
  const trace = [];
  const cleanup = new Promise(resolve => { revoked = resolve; });
  const fetchImpl = async (url, init) => {
    const target = new URL(url), path = target.pathname, method = init.method ?? 'GET';
    check(target.origin === pins.baseUrl && !target.hash && !target.username && !target.password);
    check(path === sessions ? [...target.searchParams.keys()].join() === 'application_id,profile_id' : !target.search);
    if (method === 'GET') {
      check([sessions,game,'/v1/games/capabilities'].includes(path) && !init.body);
    } else if (method === 'POST' && path === '/v1/accounts/inspect') {
      const body = JSON.parse(init.body);
      check(body.network_id === pins.network && (!paired || body.account_id === authority));
    } else if (method === 'POST' && path === connect) {
      const body = JSON.parse(init.body);
      check(!sid && body.network_id === pins.network && body.node === pins.baseUrl && /^[\w-]{43}$/u.test(body.sid));
      sid = body.sid;
    } else if (method === 'POST' && path === '/v1/pipeline/transactions') {
      check(paired && hashHex && !signed && init.body instanceof Uint8Array && init.body.length);
      signed = new Uint8Array(init.body);
    } else {
      check(method === 'DELETE' && sid && path === connect + '/' + sid);
    }
    if (method !== 'DELETE') trace.push(path === game ? 'row' : path.split('/').pop());
    const local = location.origin + path + target.search;
    const response = await fetch(local, { ...init, redirect:'error', credentials:'omit', referrerPolicy:'no-referrer' });
    check(response.url === local && !response.redirected);
    if (method === 'DELETE') revoked(response.ok || response.status === 404);
    else http = response.status;
    // The SDK checks receipt URLs against the logical origin. We have
    // checked the exact physical URL above. Preserve status, headers and body.
    return new Response(response.body, {status:response.status, headers:response.headers});
  };
  class AppSocket extends WebSocket {
    constructor(url, protocols) {
      const target = new URL(url);
      check(!socket && sid && target.origin === pins.baseUrl.replace(/^https:/u,'wss:')
        && target.pathname === '/v1/connect/ws' && target.search === '?sid=' + sid + '&role=app');
      super('ws://' + location.host + target.pathname + target.search, protocols);
      socket = this;
      this.addEventListener('open',()=>trace.push('socket open'));
      this.addEventListener('message',e=>trace.push('received '+(e.data.byteLength ?? e.data.size)));
      this.addEventListener('close',e=>trace.push('socket closed '+e.code));
      this.addEventListener('error',()=>trace.push('socket error'));
    }
    send(bytes) {
      trace.push('sent '+bytes.byteLength);
      super.send(bytes);
    }
  }
  try {
    if (operation === 'JoinGameSessionV1') {
      stage = 'discovery';
      const { items } = await entryHints(pins,'list',new AbortController().signal,undefined,fetchImpl);
      check(items.some(item => item.sessionId === sessionId && item.stake === selection.stake
        && item.track === 0 && item.capacity === 2 && item.count === 0));
    }
    stage = 'review';
    const entry = await prepareEntry(pins,{ ...selection,deadline:joinDeadlineHeight,track:0,capacity:2 }, {
      fetchImpl, webSocketImpl:AppSocket, replayRace, quotedCreationTimeMs:time,
      getGameplayKey:async () => Uint8Array.from(gameplayHex.match(/../gu), value=>parseInt(value,16)),
      checkpointFile:checkpoint ? Uint8Array.from(atob(checkpoint), char=>char.charCodeAt(0)) : undefined,
    });
    check(entry.review.manifestHash === selection.manifestHash && entry.review.inputKeyDigestHex === selection.inputKeyDigestHex);
    if (operation === 'CommitStockCheckpointV1') {
      const {tick,winners} = entry.review.terminal;
      check(tick === 8100 && winners.length === 1 && winners[0] === 0);
    }
    stage = 'registration';
    const result = await entry.submit({
      async onQr(uri) {
        check(!paired && socket);
        paired = true;
        stage = 'approval';
        await window.pair(uri);
      },
      onSigned(hash) { check(!hashHex); stage = 'admission'; hashHex = hash; },
    });
    check(result.admitted && result.hash === hashHex && signed);
    stage = 'revocation';
    check(await Promise.race([cleanup,new Promise(resolve=>setTimeout(()=>resolve(false),10_000))]));
    return {signed:btoa(Array.from(signed,byte=>String.fromCharCode(byte)).join('')),hashHex:result.hash};
  } catch {
    return {stage,http,trace};
  }
}

const send = message => new Promise((resolve,reject) => process.send(message,error=>error ? reject(error) : resolve()));
let browser;
async function stop() {
  await browser?.close().catch(()=>{});
  if (process.connected) process.disconnect();
}

async function run(input) {
  const { port } = input;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error();
  const origin = 'http://127.0.0.1:' + port;
  const script = await bundle();
  if (!process.connected) return;
  browser = await chromium.launch({headless:true,args:['--disable-webgl','--no-proxy-server']});
  if (!process.connected) return;
  const page = await browser.newPage({ serviceWorkers:'block' });
  await page.route('**/*',route=>{
    const url = new URL(route.request().url());
    return url.origin === origin && url.pathname.startsWith('/v1/') ? route.continue() : route.abort();
  });
  // Use a real loopback response so Chromium assigns the document the
  // same network address space as its WebSocket. A synthetic navigation
  // has no peer address, even when its URL contains 127.0.0.1.
  const home = origin + '/v1/games/capabilities';
  const root = await page.goto(home);
  if (!root?.ok() || page.url() !== home || !root.headers()['content-type']?.startsWith('application/json')) throw new Error();
  await page.evaluate(() => {
    const policy = document.createElement('meta');
    policy.httpEquiv = 'Content-Security-Policy';
    policy.content = "default-src 'none'; script-src 'unsafe-inline'; connect-src 'self' ws://" + location.host;
    document.head.append(policy);
  });
  await page.exposeFunction('pair',uri=>send({type:'pair',uri}));
  await page.addScriptTag({content:script});
  const result = await page.evaluate(drive,input);
  if (result.stage) {
    process.stderr.write('Stock browser failed during ' + result.stage + ' (last HTTP ' + (result.http ?? 'none') + '). ' + result.trace.join(' > ') + '\n');
    process.exitCode = 1;
    return;
  }
  await send({type:'result',...result});
}

if (!process.send) {
  // Local compile check without starting Chromium or opening any socket.
  await bundle();
} else {
  process.once('disconnect',()=>{ void stop(); });
  process.once('message',input=>{
    run(input).catch(()=>{
      process.stderr.write('Stock browser fixture could not complete.\n');
      process.exitCode = 1;
    }).finally(stop);
  });
}
