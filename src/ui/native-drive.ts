import { bytesToHex } from '@noble/hashes/utils';
import { checkpointFor, certificate, type StockRace } from 'virtual:sora-cars-stock-entry';
import { GameplayKeyError, type gameplayKey } from '../chain/native-gameplay';
import { RaceRenderer } from '../game/renderer';
import { RacePresentation } from '../game/presentation';
import { CONTROL, TRACKS } from '../game/rules';
import { StockRun, winners } from '../network/stock-race';
import { stockPeers } from '../network/stock-peers';

const keys: Record<string, number> = {
  KeyW:CONTROL.throttle, ArrowUp:CONTROL.throttle, KeyS:CONTROL.brake, ArrowDown:CONTROL.brake,
  ArrowLeft:CONTROL.left, KeyA:CONTROL.left, ArrowRight:CONTROL.right, KeyD:CONTROL.right,
  Space:CONTROL.drift, ShiftLeft:CONTROL.boost, ShiftRight:CONTROL.boost,
};

export function driveStock(root: HTMLElement, race: StockRace, publicKey: Uint8Array,
  driver: NonNullable<Awaited<ReturnType<typeof gameplayKey>>['driver']>, ice: RTCIceServer[], signal: AbortSignal,
  onCertified?: (winners: number[], archive: Uint8Array) => void, signalingUrl?: string, onRecover?: () => void): void {
  const slot = race.players.findIndex(player => player.inputKeyHex === bytesToHex(publicKey));
  if (slot < 0) throw new GameplayKeyError('The unlocked gameplay key does not belong to an original driver.');
  for (const child of root.children) if (child instanceof HTMLElement) child.hidden = true;
  const panel = document.createElement('section');
  panel.id = 'native-drive';
  panel.innerHTML = `<p class="eyebrow" lang="en">SCP1 · ${TRACKS[race.track]!.name} · SLOT ${slot}</p>
    <output id="drive-info" aria-live="polite"></output>
    <details id="drive-recovery" hidden>
      <summary>接続切れ・署名待ち / STALLED RACE</summary>
      <p class="fine-print">This leaves the peer room. Check the ledger before opening a dispute.
        Only a checkpoint accepted on the ledger preserves your progress. A missing signature cannot be replaced by the host.</p>
      <button type="button" class="small-button" id="drive-recover">復旧手続き / LEAVE &amp; CHECK RECOVERY</button>
    </details>
    <div id="drive-setup">
      <details open><summary>元の出走者 / ORIGINAL DRIVERS</summary><pre id="drive-players"></pre></details>
      <p class="fine-print" ${signalingUrl ? '' : 'hidden'}>自動接続中 / Automatic setup. Check the session and full wallet roster before driving. Stay in this tab to reconnect.</p>
      <div ${signalingUrl ? 'hidden' : ''}>
      <p class="fine-print">小さい番号から招待状を送ります。<small lang="en">For every pair, the lower slot sends an offer. The higher slot accepts it and sends back the answer. The lower slot accepts the answer. Compare the full session and wallet roster before driving.</small></p>
      <label class="live-field">招待先 / OFFER TO<select id="drive-target"></select></label>
      <button type="button" class="small-button" id="drive-offer">招待 / MAKE OFFER</button>
      <label class="live-field">受け取った招待状・返信 / INCOMING OFFER OR ANSWER<textarea id="drive-in" rows="3" spellcheck="false" maxlength="32768"></textarea></label>
      <button type="button" class="small-button" id="drive-accept">確認 / ACCEPT</button>
      <label class="live-field">送信する招待状・返信 / OUTGOING SIGNAL<textarea readonly id="drive-out" rows="3" spellcheck="false"></textarea></label>
      <button type="button" class="small-button" id="drive-copy">コピー / COPY SIGNAL</button>
      </div>
      <p class="fine-print">Each driver commits six controls before revealing them. Drive with arrows or WASD, Space to drift and Shift to boost. You review the result before signing.</p>
      <button type="button" class="primary" id="drive-start" disabled>運転開始 / DRIVE</button>
    </div>
    <div id="drive-play" hidden>
      <canvas id="native-race-canvas" aria-label="Stock race"></canvas>
      <div id="drive-buttons">${[['←',4],['→',8],['DRIFT',16],['BOOST',32],['BRAKE',2],['GAS',1]].map(([label, code]) =>
        `<button type="button" data-native-control="${code}">${label}</button>`).join('')}</div>
      <button type="button" class="primary" id="drive-sign" hidden>記録に署名 / SIGN FINISHED REPLAY</button>
      <button type="button" class="primary" id="drive-save" hidden>走行記録を保存 / SAVE CHECKPOINT</button>
      <p class="fine-print" id="drive-result"></p>
    </div>`;
  root.append(panel);
  const get = <T extends HTMLElement>(id:string) => panel.querySelector<T>('#drive-' + id)!;
  const info = get('info'), result = get('result');
  const start = get<HTMLButtonElement>('start'), certify = get<HTMLButtonElement>('sign'), save = get<HTMLButtonElement>('save');
  const target = get<HTMLSelectElement>('target'), offer = get<HTMLButtonElement>('offer'), accept = get<HTMLButtonElement>('accept');
  const incoming = get<HTMLTextAreaElement>('in'), outgoing = get<HTMLTextAreaElement>('out');
  const canvas = panel.querySelector('canvas')!;
  get('players').textContent = [race.sessionId, 'Stake per driver ' + race.stake + ' XOR', race.manifestHash,
    ...race.players.map((p, i) => i + ' · ' + p.account)].join('\n');
  for (let i = slot + 1; i < race.players.length; i++) target.add(new Option('Slot ' + i, String(i)));
  target.closest('label')!.hidden = offer.hidden = !target.length;
  let active = false, failed = false, frameId = 0;
  const held = new Map<string,number>(), controls:number[] = [];
  const names = race.players.map((_,i) => 'Slot ' + i), skins = race.players.map(p => p.car);
  const presentation = new RacePresentation();
  let renderer: RaceRenderer | undefined;
  let archive: Uint8Array | undefined;
  const resize = new ResizeObserver(() => renderer?.resize());
  let deliveryTimer: ReturnType<typeof setTimeout> | undefined;
  const close = () => { clearTimeout(deliveryTimer); cancelAnimationFrame(frameId); resize.disconnect(); transport.stop(); driver.close(); };
  const recovery = get<HTMLDetailsElement>('recovery');
  recovery.hidden = !onRecover;
  get('recover').onclick = () => {
    if (!onRecover || archive || signal.aborted) return;
    failed = true;
    close();
    onRecover();
  };
  const onFailure = () => {
    if (!archive) recovery.open = true;
    failed = true;
    close();
    start.disabled = certify.disabled = true;
    info.textContent = archive ? 'Checkpoint ready to save.' : 'Peer or signature check failed. No result was submitted. Keep your key and check the ledger.';
  };
  const transport = stockPeers(race, slot, driver.signSignal, ice, (from, message) => {
    run.receive(from, message);
    finish();
  }, connected => {
    start.disabled = connected.length !== race.players.length - 1;
    if (!archive) {
      info.textContent = 'Connected slots · ' + connected.join(', ');
      if (run.terminal) finish();
    }
  }, onFailure, signalingUrl ? { url: signalingUrl, status: message => { if (!archive) info.textContent = message; } } : undefined);
  const run = new StockRun(race, slot, driver.signSignal, transport.broadcast, (replay, state) =>
    checkpointFor(race, replay, state).digest);
  signal.addEventListener('abort', close, { once: true });

  function finish() {
    const terminal = run.terminal;
    if (!terminal || archive) return;
    const signatures = run.signatures;
    if (!signatures) {
      certify.hidden = false;
      if (certify.disabled) recovery.open = true;
      info.textContent = 'Finished · tick ' + run.state.tick + ' · winning slots ' + winners(run.state).join(', ');
      result.textContent = 'Checkpoint SHA3-384 ' + bytesToHex(terminal) +
        '. This signature binds all controls and the final result. A relayer still needs a separate fee approval.';
      return;
    }
    archive = certificate(race, run.replay, run.state, signatures);
    // Retain the signer briefly for authenticated reconnection if the last
    // signature is still in flight. Dialog close erases it immediately.
    if (signalingUrl) deliveryTimer = setTimeout(close, 45_000);
    else driver.close();
    recovery.hidden = true;
    save.hidden = false;
    certify.hidden = true;
    info.textContent = 'Every driver signed. Save the checkpoint before leaving.';
    result.textContent = 'Anyone can use Relay checkpoint with this file, the session ID and stake. Verify the receipt before Settle or Claim.';
    onCertified?.(winners(run.state), archive.slice());
  }
  async function exchange(makeOffer:boolean) {
    if (failed || signal.aborted || offer.disabled) return;
    offer.disabled = accept.disabled = true;
    outgoing.value = '';
    try {
      outgoing.value = makeOffer ? await transport.offer(Number(target.value)) : await transport.accept(incoming.value.trim());
      incoming.value = '';
      if (makeOffer) {
        target.remove(target.selectedIndex);
        target.closest('label')!.hidden = offer.hidden = !target.length;
      }
      if (outgoing.value) info.textContent = 'Send the outgoing signal to this driver.';
    } catch { info.textContent = 'Check the original peer, signed signal and connection settings.'; }
    finally { offer.disabled = accept.disabled = false; }
  }
  offer.onclick = () => { void exchange(true); };
  accept.onclick = () => { void exchange(false); };
  get('copy').onclick = async () => {
    if (!outgoing.value) return;
    try { await navigator.clipboard.writeText(outgoing.value); info.textContent = 'Signal copied.'; }
    catch { outgoing.focus(); outgoing.select(); }
  };
  for (const button of panel.querySelectorAll<HTMLButtonElement>('[data-native-control]')) {
    button.onpointerdown = event => {
      button.setPointerCapture(event.pointerId);
      held.set('pointer' + event.pointerId, Number(button.dataset.nativeControl));
    };
    button.onlostpointercapture = event => { held.delete('pointer' + event.pointerId); };
  }
  window.addEventListener('keydown', event => {
    if (active && keys[event.code]) { event.preventDefault(); held.set(event.code, keys[event.code]!); }
  }, { signal });
  window.addEventListener('keyup', event => { held.delete(event.code); }, { signal });
  window.addEventListener('blur', () => held.clear(), { signal });
  let sampleAt = 0;
  function frame(now:number) {
    if (failed || signal.aborted || !renderer) return;
    try {
      let input = 0;
      for (const code of held.values()) input |= code;
      if (!start.disabled && run.canPlay && now >= sampleAt) {
        controls.push(input);
        sampleAt = Math.max(sampleAt + 1000 / 30, now);
        if (controls.length === 6) { run.play(controls); controls.length = 0; }
      }
      const terminal = !!run.terminal;
      const state = presentation.sample(run.state, now, terminal);
      renderer.draw(state, { playerSlot: slot, names, skins, controls: input, hud:true, renderIn2D:true,
        raceMode:'STOCK · SCP1' }, now / 1000);
      if (terminal) { active = false; finish(); return; }
      if (!start.disabled) info.textContent = 'Tick ' + run.state.tick + ' / 8100 · ' + (run.canPlay ? 'Driving' : 'Waiting for all drivers');
      frameId = requestAnimationFrame(frame);
    } catch { onFailure(); }
  }
  start.onclick = () => {
    if (start.disabled || active || failed) return;
    get('setup').hidden = true;
    get('play').hidden = false;
    renderer = new RaceRenderer(canvas);
    resize.observe(canvas);
    active = true;
    sampleAt = performance.now();
    frameId = requestAnimationFrame(frame);
  };
  certify.onclick = async () => {
    if (certify.disabled || !run.terminal || failed) return;
    certify.disabled = true;
    try {
      run.approve(await driver.signTerminal(run.terminal));
      result.textContent = 'Signed. Keep the room open until every original driver has signed.';
      finish();
    } catch { onFailure(); }
  };
  save.onclick = () => {
    if (!archive) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([new Uint8Array(archive)], { type:'application/x-norito' }));
    link.download = 'scp1-' + race.sessionId.slice(5,69).toLowerCase() + '.norito';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  };
}
