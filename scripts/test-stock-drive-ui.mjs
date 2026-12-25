// Isolated browser profiles and actual local WebRTC data channels.
// All Torii requests terminate at the intercepted public fixture below.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
import { AccountIdBytes } from '../../iroha/javascript/iroha_js/dist/accountIdCommitment.js';
import { inspectToriiAccountIdentityViaNativeTransport } from '../../iroha/javascript/iroha_js/dist/nativeAccountInspection.js';
import { NetworkId } from '../../iroha/javascript/iroha_js/dist/networkId.js';
import { decodeGameValueV1, encodeStockAdmissionV1, gameHashLiteralV1, gameMessageHashV1 } from '../../iroha/javascript/iroha_js/dist/game.js';
import { STOCK_APPLICATION_ID_V1, STOCK_REPLAY_PROFILE_ID_V1 } from '../../iroha/javascript/iroha_js/dist/noritoGameRegistry.js';

const auto = process.argv.includes('--auto');
const recover = process.argv.includes('--recover');
let recoveryHeight = 100;
const count = process.argv.includes('--mesh') ? 3 : 2;
const complete = process.argv.includes('--complete');
process.env.VITE_STOCK_SIGNALING_URL = '';
const tournament = process.argv.includes('--tournament');
if (count === 3 && (!auto || tournament)) throw new Error('--mesh needs --auto outside tournament mode');
if (tournament && !complete) throw new Error('--tournament requires --complete');
const hash = n => gameHashLiteralV1(Buffer.alloc(32,n));
const network = hash(1), sessionId = hash(3), baseUrl='https://torii.invalid';
const pins = { network, networkPrefix:753, baseUrl, xorAssetDefinition:'6TEAJqbb8oEPmLncoNiMRbLEK6tw' };
const drivers = Array.from({length:count}, (_,slot) =>
  AccountIdBytes.singleKey('ml-dsa', ml_dsa65.keygen(Buffer.alloc(32,11 + slot)).publicKey).toI105(pins.networkPrefix));
const manifest = {
  version:1, application_id:gameHashLiteralV1(Buffer.from(STOCK_APPLICATION_ID_V1,'hex')),
  profile_id:gameHashLiteralV1(Buffer.from(STOCK_REPLAY_PROFILE_ID_V1,'hex')),
  application_parameters:[0,0,0,0], min_participants:2, max_participants:count, batch_ticks:6,
  max_ticks:8100, max_input_bytes:12, max_participant_data_bytes:1, access:{kind:'public',public_key:null},
  payout_policy:{kind:'equal_winners_or_refund',value:null},
};
const row = {
  version:1, session_id:sessionId, network_id:network, manifest, profile_id:manifest.profile_id,
  manifest_hash:gameHashLiteralV1(gameMessageHashV1(network,'session-manifest',manifest)),
  asset_definition:pins.xorAssetDefinition, stake:'1', revision:2 + count, deadline_height:320, participants:[],
  phase:{ kind:'playing', value:null }, resources:[], item_stakes:[], payout_claims:[],
  next_tick:0, epoch:0, checkpoint:{ checkpoint:{session_id:sessionId,tick:0,epoch:0,terminal:false},replay:[],signatures:[] },
  pending_certificate:null, forced_batches:[], transcript_anchors:[], input_commitments:Array(count).fill(null), input_reveals:Array(count).fill(null),
  terminal_at_height:null, verification_id:null, result:null,
};
const inspect = body => ({
  ...body, kind:'single_key', curve_id:2, algorithm:'ml-dsa', controller:{status:'absent'},
  account_id_hex:AccountIdBytes.fromI105ForDiscriminant(body.account_id,pins.networkPrefix).canonicalHex,
});

async function closeDialog(page) {
  await page.locator('dialog[open]').evaluate(async modal => {
    const closed = new Promise(resolve => modal.addEventListener('close',resolve,{once:true}));
    modal.close();
    await closed;
  });
}

async function checkRound(page, operation, round, track, stake) {
  const entry = id => page.locator('dialog[open] #entry-' + id);
  assert.equal(await entry('op').inputValue(),operation);
  assert(await entry('op').isDisabled());
  assert((await page.locator('#native-entry .eyebrow').textContent()).includes('ROUND ' + round + ' / 3'));
  assert.equal(await entry('track').inputValue(),track);
  assert(await entry('track').isDisabled());
  assert.equal(await entry('grid').inputValue(),'2');
  assert(await entry('grid').isDisabled());
  assert.equal(await entry('stake').inputValue(),stake);
  assert(await entry('stake').evaluate(input => input.readOnly));
}

async function roundOneStandings(page) {
  const board = page.locator('.cup-board');
  assert.equal(await board.locator('#cup-notice').textContent(),'');
  assert.deepEqual(await board.locator('.cup-record code').allTextContents(),[sessionId]);
  assert.match(await board.locator('.cup-controls h2').textContent(),/ROUND 2/u);
  const scores = await board.locator('.cup-rank').evaluateAll(rows => rows.map(row => ({
    account: row.querySelector('code').textContent, score: row.querySelector('strong').textContent,
  })));
  assert.deepEqual(scores.map(s => s.account).sort(),[...drivers].sort());
  return scores;
}

// A real loopback document gives Chromium the correct network address
// space for the relay. A synthetic top-level route blocks local sockets.
const app = await createServer({cacheDir:'node_modules/.vite-stock-drive' + (auto ? '-auto-' + count : ''),
  plugins:[{ name:'stock-drive-harness', configureServer(server) {
    server.middlewares.use('/stock-test', (_req, res) => {
      res.setHeader('Content-Type','text/html');
      res.end('<html><body><main id="screen"></main><dialog id="dialog"></dialog></body></html>');
    });
  }}], server:{host:'127.0.0.1',port:0,hmr:false}});
await app.listen();
const origin = 'http://127.0.0.1:' + app.httpServer.address().port;
const relay = auto ? (await import('./stock-signaling.mjs')).createStockSignaling({ port: 0, origin }) : undefined;
let registrations = 0;
const descriptions = [];
if (relay) {
  await new Promise(resolve => relay.once('listening', resolve));
  relay.on('connection', ws => ws.on('message', buffer => {
    const text = buffer.toString('utf8');
    if (text === 'ping') return;
    const frame = JSON.parse(text);
    if (frame.length === 4) registrations++;
    else descriptions.push(JSON.parse(frame[1]));
  }));
}
const browser = await chromium.launch({headless:true, timeout:120_000,
  args:['--disable-webgl','--disable-background-timer-throttling','--allow-loopback-in-peer-connection']});
try {
  const pages = [], errors = [];
  const networkId = NetworkId.parse(network), entrants=[];
  for (let slot = 0; slot < count; slot++) {
    const page = await browser.newPage({ viewport:{width:1100,height:830} });
    pages.push(page);
    page.setDefaultTimeout(120_000);
    // Keep all ICE probes on this host. Replace candidate addresses BEFORE
    // signing SDP. The recipient must authenticate the exact offer or answer
    // it receives. Actual UDP, DTLS, SCTP and browser channels remain in use.
    await page.addInitScript(() => {
      window.peerCount = 0;
      const Peer = window.RTCPeerConnection;
      window.RTCPeerConnection = class extends Peer {
        constructor(...args) {
          super(...args);
          window.peerCount++;
        }
        createDataChannel(...args) {
          const channel = super.createDataChannel(...args);
          const send = channel.send.bind(channel);
          channel.send = packet => {
            if (window.dropNextData && JSON.parse(packet)[0] === 'data') {
              window.dropNextData = false;
              // Discard a real unacknowledged frame and close SCTP. The new
              // signed link must deliver exactly that missing packet once.
              channel.close();
              return;
            }
            send(packet);
          };
          return channel;
        }
        get localDescription() {
          const local = super.localDescription;
          if (!local) return null;
          const sdp = local.sdp.replace(/^(a=candidate:\S+ \d+ udp \d+) \S+ /gimu,'$1 127.0.0.1 ');
          return new RTCSessionDescription({ type:local.type, sdp });
        }
      };
    });
    page.on('pageerror', error => {errors.push(error.message);console.error(error.message.slice(0,165));});
    await page.route('**/*', route => {
      const request=route.request(), url=new URL(request.url());
      if (url.origin === origin) return route.continue();
      if (url.origin === baseUrl && url.pathname === '/v1/games/sessions/' + sessionId.slice(5, 69).toLowerCase()) return route.fulfill({json:row});
      if (recover && url.origin === baseUrl && url.pathname === '/v1/games/capabilities')
        return route.fulfill({json:{ version:1, network_id:network, current_height:recoveryHeight }});
      if (url.origin === baseUrl && url.pathname === '/v1/accounts/inspect') return route.fulfill({json:inspect(request.postDataJSON())});
      errors.push('unexpected external request ' + url.pathname);
      return route.abort();
    });
    await page.goto(origin + '/stock-test');
    const inputKeyHex = await page.evaluate(async ({pins,sessionId,tournament}) => {
      const {gameplayKey} = await import('/src/chain/native-gameplay.ts');
      const key = await gameplayKey(pins.network,sessionId,'synthetic local driving');
      const modal = document.querySelector('dialog');
      const show = html => {modal.innerHTML=html;modal.showModal();};
      const setup = {track:0,capacity:2,car:1};
      if (tournament) {
        const {tournamentScreen} = await import('/src/ui/tournament.ts');
        tournamentScreen(document.querySelector('#screen'),modal,show,pins,setup);
      } else {
        const {nativeEntryDialog} = await import('/src/ui/native-entry.ts');
        nativeEntryDialog(show,modal,pins,setup);
      }
      return Array.from(key.publicKey,v=>v.toString(16).padStart(2,'0')).join('');
    },{pins,sessionId,tournament});
    const account=drivers[slot];
    const nativeIdentity=await inspectToriiAccountIdentityViaNativeTransport({baseUrl,networkId,accountId:account},
      async ({body})=>inspect(JSON.parse(body)));
    entrants.push({account,car:slot,inputKeyHex,nativeIdentity});
    row.participants.push({account,input_key:'ee01a00f'+inputKeyHex.toUpperCase(),application_data:[slot],dnf_at_tick:null});
  }
  row.roster_hash=encodeStockAdmissionV1({networkId,baseUrl,sessionId,entrants}).rosterHash;
  console.log(count, 'encrypted browser gameplay keys created.');
  await Promise.all(pages.map(async page => {
    if (tournament) {
      await page.locator('#cup-drive').click();
      await checkRound(page,'drive',1,'0','1');
      assert.equal(await page.locator('#entry-session').inputValue(),'');
    } else {
      await page.locator('#entry-op').selectOption('drive');
      await page.locator('#entry-stake').fill(row.stake);
    }
    if (relay) await page.locator('#entry-signal').fill('ws://127.0.0.1:' + relay.address().port);
    await page.locator('#entry-session').fill(sessionId);
    await page.locator('#entry-pass').fill('synthetic local driving');
    await page.locator('#entry-confirm').fill('synthetic local driving');
    await page.locator('#entry-prepare').click();
    await page.waitForFunction(()=>document.querySelector('#native-drive') || !document.querySelector('#entry-fields').disabled);
    assert.equal(await page.locator('#native-drive').count(),1,await page.locator('#entry-status').textContent());
  }));
  const [first,second] = pages;
  console.log('All drivers checked the original public roster.');
  if (relay) {
    await Promise.all(pages.map(async page => {
      assert(!await page.locator('#drive-accept').isVisible());
      await page.waitForFunction(() => !document.querySelector('#drive-start').disabled, undefined, { timeout: 30_000 }).catch(async error => {
        console.error('Setup stalled', await page.locator('#drive-info').textContent(), registrations, descriptions.map(d => d[4]), await page.evaluate(() => window.peerCount));
        throw error;
      });
    }));
    assert.equal(registrations, count);
    console.log('All drivers registered with challenge signatures and negotiated without copy/paste.');
  } else {
    await first.locator('#drive-offer').click();
    await first.waitForFunction(()=>document.querySelector('#drive-out').value.length>6000);
    const offer = await first.locator('#drive-out').inputValue();
    const altered = JSON.parse(offer);
    altered[5] += 'a=inactive\r\n';
    await second.locator('#drive-in').fill(JSON.stringify(altered));
    await second.locator('#drive-accept').click();
    await second.waitForFunction(()=>document.querySelector('#drive-info').textContent.includes('Check the original peer'));
    assert.equal(await second.locator('#drive-out').inputValue(),'');
    await second.locator('#drive-in').fill(offer);
    await second.locator('#drive-accept').click();
    await second.waitForFunction(()=>document.querySelector('#drive-out').value.length>6000);
    await first.locator('#drive-in').fill(await second.locator('#drive-out').inputValue());
    await first.locator('#drive-accept').click();
    await first.waitForFunction(()=>!document.querySelector('#drive-accept').disabled);
    assert(!((await first.locator('#drive-info').textContent()).includes('Check the original peer')));
    console.log('Exchanged signed WebRTC signals.');
  }
  await Promise.all(pages.map(async page => {
    await page.waitForFunction(()=>!document.querySelector('#drive-start').disabled
      || document.querySelector('#drive-info').textContent.includes('failed'));
    assert(!await page.locator('#drive-start').isDisabled(), await page.locator('#drive-info').textContent());
    // The two-seat validator test accelerates slot 0 and leaves slot 1
    // neutral. Apply the first input before the browser samples tick zero.
    if (complete && !tournament) {
      await page.evaluate(throttle => {
        document.querySelector('#drive-start').click();
        if (throttle) window.dispatchEvent(new KeyboardEvent('keydown', {code:'ArrowUp',key:'ArrowUp',bubbles:true}));
      }, page === first);
    } else {
      await page.locator('#drive-start').click();
      await page.keyboard.down('ArrowUp');
    }
    await page.waitForFunction(()=>Number(document.querySelector('#drive-info').textContent.split(' ')[1]) >= 18
      || document.querySelector('#drive-info').textContent.includes('failed'));
    assert.match(await page.locator('#drive-info').textContent(), /^Tick [1-9]/u);
    if (!complete) await page.keyboard.up('ArrowUp');
  }));
  console.log(count, 'independent Chromium profiles authenticated signed offers and advanced three complete native input batches.');
  if (relay) {
    for (const socket of relay.clients) socket.terminate();
    await first.evaluate(() => { window.dropNextData = true; });
    await Promise.all(pages.map(async page => {
      await page.waitForFunction(() => window.peerCount > 1 && Number(document.querySelector('#drive-info').textContent.split(' ')[1]) >= 60,
        undefined, { timeout: 45_000 });
    }));
    // Dropping one channel replaces only its two endpoints. The third
    // driver's existing channels must remain usable through the outage.
    const connections = await Promise.all(pages.map(page => page.evaluate(() => window.peerCount)));
    assert.equal(connections[0], count);
    assert.equal(connections.reduce((total, n) => total + n), count * (count - 1) + 2);
    assert(registrations >= count * 2);
    for (const kind of ['offer', 'answer']) assert(new Set(descriptions.filter(d => d[4] === kind).map(d => d[6])).size >= count * (count - 1) / 2 + 1);
    assert(descriptions.every(d => d.length === 7 && ['offer','answer'].includes(d[4]) && d[5].startsWith('v=0')));
    console.log('All profiles recovered from signaling loss and an interrupted WebRTC batch.');
  }
  if (recover) {
    if (complete) {
      await Promise.all(pages.map(page => page.locator('#drive-sign').waitFor({ timeout:900_000 })));
      await first.locator('#drive-sign').click();
      await first.waitForFunction(() => document.querySelector('#drive-recovery').open);
      assert(await first.locator('#drive-save').isHidden());
      assert(await second.locator('#drive-sign').isEnabled());
      assert.match(await first.locator('#drive-info').textContent(), /Finished · tick 8100/u);
      console.log('Only the first driver signed at 8,100 ticks. The unsigned result did not unlock a checkpoint.');
    } else await second.close();
    const {checkRecovery} = await import('./lib/stock-recovery-check.mjs');
    await checkRecovery(first, row, sessionId, pins, height => {recoveryHeight = height;});
  } else if (complete) {
    const files = await Promise.all(pages.map(async page => {
      await page.waitForFunction(()=>!document.querySelector('#drive-sign').hidden
        || document.querySelector('#drive-info').textContent.includes('failed'),undefined,{polling:1000,timeout:900_000});
      await page.keyboard.up('ArrowUp');
      assert.match(await page.locator('#drive-info').textContent(), /^Finished/u);
      await page.locator('#drive-sign').click();
      await page.locator('#drive-save').waitFor();
      const pending = page.waitForEvent('download');
      await page.locator('#drive-save').click();
      const download = await pending;
      const file = await readFile(await download.path());
      await download.delete();
      return file;
    }));
    for (const file of files) assert.deepEqual(files[0],file);
    const { checkpoint } = decodeGameValueV1('CommitStockCheckpointV1',files[0]);
    const tick = checkpoint.checkpoint.tick;
    assert.equal(checkpoint.checkpoint.terminal,true);
    assert.equal(checkpoint.signatures.length,count);
    assert.equal(checkpoint.replay.length,count*tick);
    assert(tick > 18 && tick <= 8100 && tick % 6 === 0);
    assert(checkpoint.replay.includes(1));
    if (!tournament) {
      assert.equal(tick,8100);
      assert.deepEqual(Buffer.from(checkpoint.replay),Buffer.alloc(count*tick,Buffer.from([1,...Array(count - 1).fill(0)])));
      // Exercise the in-memory handoff on one profile and file recovery on the other.
      await second.locator('#drive-relay').click();
      assert.equal(await second.locator('#entry-session').inputValue(),sessionId);
      assert.equal(await second.locator('#entry-stake').inputValue(),'1');
      assert(await second.locator('#entry-op').isDisabled());
      assert(await second.locator('#entry-file').isHidden());
      await second.locator('#entry-fee').fill('0.01');
      await second.locator('#entry-prepare').click();
      await second.locator('#entry-review').waitFor();
      assert((await second.locator('#entry-terms').textContent()).includes('Terminal tick' + tick));
    }
    await closeDialog(first);
    let scores;
    if (tournament) {
      await closeDialog(second);
      scores = await roundOneStandings(first);
      assert.deepEqual(await roundOneStandings(second),scores);
      await first.locator('#cup-host').click();
      await checkRound(first,'OpenGameSessionV1',2,'1','2');
      await closeDialog(first);
      await first.locator('[data-relay="0"]').click();
      await checkRound(first,'CommitStockCheckpointV1',1,'0','1');
      assert.equal(await first.locator('#entry-session').inputValue(),sessionId);
      assert(await first.locator('#entry-session').evaluate(input => input.readOnly));
    } else {
      await first.evaluate(async pins => {
        const modal = document.querySelector('dialog');
        const { nativeEntryDialog } = await import('/src/ui/native-entry.ts');
        nativeEntryDialog(html => {modal.innerHTML=html;modal.showModal();},modal,pins,{track:0,capacity:2,car:1});
      },pins);
      await first.locator('#entry-op').selectOption('CommitStockCheckpointV1');
      await first.locator('#entry-session').fill(sessionId);
      await first.locator('#entry-stake').fill(row.stake);
    }
    await first.locator('#entry-fee').fill('0.01');
    await first.locator('#entry-file').setInputFiles({name:'result.norito',mimeType:'application/x-norito',buffer:files[0]});
    await first.locator('#entry-prepare').click();
    await first.waitForFunction(()=>!document.querySelector('#entry-review').hidden || !document.querySelector('#entry-fields').disabled);
    const review = await first.locator('#entry-terms').textContent();
    assert(review.includes('Terminal tick' + tick),await first.locator('#entry-status').textContent());
    assert(drivers.every(account => review.includes(account)));
    if (!tournament) {
      const winner = await first.locator('#entry-terms').getByText('Winning slots',{exact:true})
        .evaluate(label => label.nextElementSibling.textContent);
      assert.equal(winner,'0');
      console.log('1 XOR per driver in the fixture roster. Slot 0 won with the same inputs as the native validator test.');
    }
    console.log('Both drivers signed identical',files[0].length,'byte files and the browser verified relay review at tick',tick);
    if (tournament) {
      const slots = await first.locator('#entry-terms').getByText('Winning slots',{exact:true})
        .evaluate(label => label.nextElementSibling.textContent.split(', ').map(Number));
      const winners = slots.map(slot => entrants[slot].account);
      assert.deepEqual(scores.filter(s => s.score === '1 WIN').map(s => s.account),winners);
      assert(scores.slice(winners.length).every(s => s.score === '0 WINS'));
      await closeDialog(first);
      assert.deepEqual(await roundOneStandings(first),scores);
      console.log('Both standings match the signed round:',scores);
      console.log('Round 2 opened on circuit 1 for 2 XOR. Reviewing the original 1 XOR round did not score it twice.');
    }
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  await app.close();
  if (relay) {
    for (const socket of relay.clients) socket.terminate();
    await new Promise(resolve => relay.close(resolve));
  }
}
