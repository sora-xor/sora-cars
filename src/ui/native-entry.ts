import QRCode from 'qrcode';
import { ONE_XOR_FEE_CAP } from '../../scripts/lib/stock-fees.mjs';
import { available, entryError, entryHints, freshSessionId, prepareEntry, readPlaying, readRecovery } from 'virtual:sora-cars-stock-entry';
import type { Deployment, EntryOperation, EntryReview, ExpectedGrid, RecoveryHint } from 'virtual:sora-cars-stock-entry';
import type { CupResult } from '../network/tournament';
import { gameplayKey, GameplayKeyError } from '../chain/native-gameplay';
import { stockFinalityNotice } from './stock-finality';
import { stockRequestDialog } from './stock-request';
import { stockRelease } from '../chain/stock-release';
import { LIVERIES, TRACKS } from '../game/rules';
import { replayRace } from '../network/stock-race';
import { parseIceServers } from '../network/ice';
import { findStockMatch } from '../network/stock-match';
import { stockSignalUrl } from '../network/stock-signaling';
import { driveStock } from './native-drive';
import './native-entry.css';

function showTerms(container: HTMLElement, review: EntryReview): void {
  const rows: [string, string][] = [
    ['Operation', review.operation], ['Session ID', review.sessionId], ['Network', review.network],
    ['Manifest hash', review.manifestHash], ['Track', TRACKS[review.track]!.name],
    ['Public grid', review.count + ' / ' + review.capacity], [review.recovery ? 'Phase deadline' : review.terminal ? 'Playing deadline' : 'Join deadline height', review.deadline],
    ['Payout', 'Equal winners or refund'], ['Entry per driver', review.stake + ' XOR'],
    ['This debit', (review.car === undefined ? '0' : review.stake) + ' XOR + fee'],
    ['Maximum fee', review.maxFee + ' XOR'], ['XOR asset', review.xorAssetDefinition],
  ];
  if (review.stake === '1' && review.capacity === 2 && !review.recovery) {
    rows.push(['Prize for a sole winner', '2 XOR'],
      ['Host fees for one Open, Join, Start and checkpoint', 'At most 0.05 XOR combined'],
      ['Other charges', 'Settlement and retries cost extra. Repeated dispute fees can exceed your stake.']);
  }
  if (review.revision) rows.push(['Observed lobby revision', review.revision]);
  if (review.recovery) {
    const r = review.recovery;
    rows.push(['Observed phase', r.phase], ['Epoch / next tick', r.epoch + ' / ' + r.nextTick],
      ['Observed block', r.currentHeight], ['Effect', r.note]);
    if (r.missingSlots.length) rows.push(['Missing slots', r.missingSlots.join(', ')]);
    if (r.slot !== undefined) rows.push(['Your gameplay slot', String(r.slot)]);
    if (r.controls) rows.push(['Controls', r.controls.join(', ')]);
    if (r.commitment) rows.push(['Salted commitment', r.commitment]);
    r.accounts.forEach((account, slot) => rows.push(['Original slot ' + slot, account]));
  }
  if (review.terminal) {
    rows.push(['Terminal tick', String(review.terminal.tick)], ['Winning slots', review.terminal.winners.join(', ')]);
    review.terminal.players.forEach((player, slot) => rows.push(['Slot ' + slot, player.account]));
  }
  if (review.car !== undefined && review.inputKeyDigestHex) {
    rows.push(['Car', review.car + ' · ' + LIVERIES[review.car]!.name], ['Gameplay key SHA3-384', review.inputKeyDigestHex]);
  }
  container.replaceChildren();
  for (const [title, value] of rows) {
    const label = document.createElement('dt'), detail = document.createElement('dd');
    label.textContent = title;
    detail.textContent = value;
    const amount = title === 'Maximum fee' || title === 'Entry per driver';
    if (value.length > 60 || amount || title === 'Join deadline height') {
      const copy = document.createElement('button');
      copy.className = 'text-button';
      copy.type = 'button';
      copy.textContent = 'COPY';
      copy.setAttribute('aria-label', 'Copy ' + title);
      copy.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(amount ? value.replace(/ XOR$/u, '') : value); copy.textContent = 'COPIED'; }
        catch { copy.textContent = 'SELECT TEXT BELOW'; }
      });
      label.append(copy);
    }
    container.append(label, detail);
  }
}

export type EntryMode = 'join' | 'open' | 'drive' | 'start' | 'relay' | 'recover';

export function nativeEntryDialog(show: (html: string) => void, dialog: HTMLDialogElement, pins: Deployment,
  defaults: {
    track: number; capacity: number; car: number; quickMatch?: boolean;
    mode?: EntryMode; sessionId?: string; stake?: string; checkpoint?: Uint8Array;
    round?: {
      number: number; grid: ExpectedGrid;
      onSigned(sessionId: string): void;
      onResult?(result: CupResult): void;
    };
  }): void {
  if (!available) {
    show('<h2>Stock · SCP1</h2><p>このビルドには対応SDKがありません。<small lang="en">Build the matching Iroha browser SDK before starting this game. See docs/stock-entry.md.</small></p>');
    return;
  }
  show(`<section id="native-entry">
    <p class="eyebrow">SCP1 · ML-DSA-65 · ${stockRelease.label}</p>
    <h2>対戦受付<small class="english-subtitle" lang="en">PUBLIC STOCK ENTRY</small></h2>
    ${stockFinalityNotice(pins.network)}
    <p class="fine-print" id="entry-payment">条件を確認し、専用のQRコードでウォレットを接続します。XORを預けるのは参加を承認したときだけです。取引ごとに手数料がかかります。<small lang="en">Review the terms, then connect your wallet with a one-time QR code. Only approving Join locks your XOR stake. Each transaction has a separate fee.</small></p>
    <fieldset id="entry-fields">
      <label class="live-field">操作 / ACTION<select id="entry-op">
        <option value="JoinGameSessionV1">参加 / Join</option><option value="OpenGameSessionV1">作成 / Open</option><option value="StartGameSessionV1">開始 / Start</option>
        <option value="drive">運転 / Drive</option><option value="recover">復旧・返金 / Recover or refund</option><option value="CommitStockCheckpointV1">走行記録を提出 / Relay checkpoint</option>
      </select></label>
      <div id="entry-existing">
        <details id="entry-match">
          <summary>自動マッチング / QUICK MATCH</summary>
          <div class="entry-row">
            <label class="live-field">コース / CIRCUIT<select id="entry-match-track">${TRACKS.map(t => `<option value="${t.id}">${t.japanese} / ${t.name}</option>`).join('')}</select></label>
            <label class="live-field">出走枠 / GRID SIZE<select id="entry-match-grid">${[2,3,4,5,6,7,8].map(n => `<option>${n}</option>`).join('')}</select></label>
          </div>
          <p class="fine-print">下のステーク欄を使用します。空欄の場合は1 XORです。<small lang="en">Search for up to 90 seconds using the stake below, or 1 XOR if blank. Review the match before joining. No automatic payment.</small></p>
          <button type="button" class="small-button" id="entry-match-go">検索開始 / START MATCHING</button>
        </details>
        <button type="button" class="small-button" id="entry-list">対戦を探す / FIND PUBLIC LOBBIES</button>
        <div id="entry-results" aria-live="polite"></div>
        <label class="live-field">対戦ID / SESSION ID<input type="text" autocomplete="off" spellcheck="false" id="entry-session" placeholder="hash:…#…"></label>
      </div>
      <div id="entry-open" hidden>
        <div class="entry-row">
          <label class="live-field">コース / CIRCUIT<select id="entry-track">${TRACKS.map(t => `<option value="${t.id}">${t.japanese} / ${t.name}</option>`).join('')}</select></label>
          <label class="live-field">出走枠 / GRID SIZE<select id="entry-grid">${[2,3,4,5,6,7,8].map(n => `<option>${n}</option>`).join('')}</select></label>
        </div>
        <label class="live-field">締め切りブロック / JOIN DEADLINE HEIGHT<input id="entry-deadline" inputmode="numeric" maxlength="20"></label>
        <button class="small-button" type="button" id="entry-height">現在の高さ / CHECK HEIGHT</button>
        <p class="fine-print">Choose an absolute height from 1 to 300 blocks after execution. The creator must separately Join to race.</p>
      </div>
      <p id="entry-start" hidden class="fine-print">Start freezes the roster when full or after the deadline with at least two entrants. Anyone can pay this fee.</p>
      <div class="entry-row">
        <label class="live-field">参加ステーク / STAKE PER DRIVER · XOR<input id="entry-stake" inputmode="decimal" maxlength="160" autocomplete="off"></label>
        <label class="live-field" id="entry-fee-field">手数料上限 / MAXIMUM FEE · XOR<input id="entry-fee" inputmode="decimal" maxlength="160" autocomplete="off" aria-describedby="entry-fee-note"></label>
      </div>
      <p class="fine-print" id="entry-fee-note">1 XORのレースでは、手数料は1取引につき最大${ONE_XOR_FEE_CAP} XORです。上限を超えたら承認を中止してください。<small lang="en">For a 1 XOR stake, each fee is capped at ${ONE_XOR_FEE_CAP} XOR. Enter the exact wallet quote. If it’s higher than the cap, stop.</small></p>
      <label class="live-field" id="entry-file-field" hidden>署名済みの走行記録 / SIGNED CHECKPOINT<input type="file" id="entry-file" accept=".norito"></label>
      <div id="entry-drive" hidden>
        <p class="fine-print">走行には参加時のレース専用鍵を使います。XORを追加で預ける必要はありません。<small lang="en">Drive uses your gameplay key with no additional stake. Start with the original drivers at tick zero. Exchange signed peer offers privately. WebRTC can expose your network address to the other drivers.</small></p>
        <label class="live-field">自動接続 / OPTIONAL STOCK SIGNALING RELAY<input id="entry-signal" type="url" autocomplete="off" maxlength="1024" spellcheck="false" placeholder="wss://…"></label>
        <p class="fine-print">自動接続には全員が同じ中継先を指定します。<small lang="en">Use the same trusted relay for automatic setup and reconnection. It sees public gameplay keys, connection details and network addresses. Clear this field for manual offers.</small></p>
        <label class="live-field">接続設定 / OPTIONAL STUN OR TURN JSON<input id="entry-ice" autocomplete="off" spellcheck="false" placeholder="[]"></label>
      </div>
      <div id="entry-recovery" hidden>
        <p class="fine-print">署名待ち・接続切れ・返金の場合は台帳を確認してください。未確定の走行記録は失われることがあります。強制入力を繰り返すと手数料の合計がステークを超えることがあります。
          <small lang="en">Check the ledger after a disconnect or a missing signature. Progress can return to tick zero.
          Each step needs wallet approval. Repeated fees can exceed your stake. Missing a forced input deadline can forfeit it.</small></p>
        <button type="button" class="small-button" id="entry-read-recovery">状況確認 / CHECK RECOVERY</button>
        <p id="entry-recovery-info" class="fine-print" aria-live="polite"></p>
        <button type="button" class="small-button" id="entry-recovery-settle" hidden>精算・請求 / SETTLE OR CLAIM</button>
        <div id="entry-forced" hidden>
          <label class="live-field">6フレームの入力 / SIX CONTROL WORDS<input type="text" id="entry-controls" spellcheck="false"
            autocomplete="off" maxlength="36" placeholder="1,1,1,1,1,1"></label>
          <p class="fine-print">For each tick add gas 1, brake 2, left 4, right 8, drift 16 and boost 32. Use 0 to coast.
            Keep your six numbers. For Reveal, leave blank to use this device’s encrypted copy or enter your original numbers.</p>
        </div>
      </div>
      <div id="entry-join">
        <label class="live-field">車体色 / COSMETIC CAR<select id="entry-car">${LIVERIES.map(l => `<option value="${l.id}">${l.id} · ${l.japanese} / ${l.name}</option>`).join('')}</select></label>
        <p class="fine-print">レース専用のパスフレーズを入力してください。<small lang="en">Use the same gameplay passphrase for Join and Drive. Retain your encrypted backup. Never enter a wallet password or seed.</small></p>
        <div class="entry-row">
          <label class="live-field">レース専用 / GAMEPLAY PASSPHRASE<input type="password" id="entry-pass" autocomplete="new-password" maxlength="256" placeholder="12+ characters"></label>
          <label class="live-field">再入力 / REPEAT PASSPHRASE<input type="password" id="entry-confirm" autocomplete="new-password" maxlength="256"></label>
        </div>
        <label class="live-field">鍵の復元 / RESTORE ENCRYPTED BACKUP (OPTIONAL)<input id="entry-restore" type="file" accept="application/json"></label>
      </div>
      <button type="button" class="primary" id="entry-prepare">内容を確認 / REVIEW TERMS</button>
    </fieldset>
    <section id="entry-review" hidden>
      <dl id="entry-terms"></dl>
      ${stockRelease.profile === 'minamoto' ? `<p class="fine-print"><strong>Minamotoメインネットの取引です。</strong>手数料は実際のXORで支払います。参加時に預けたXORを失うことがあります。ウォレットでネットワークと金額を確認してください。
        <small lang="en"><strong>${stockRelease.label}</strong> · You pay fees in real XOR and can lose your stake if you join. Check the network and amounts in your wallet.</small></p>` : ''}
      <button type="button" class="small-button" id="entry-backup" hidden>暗号化した鍵を保存 / SAVE ENCRYPTED BACKUP</button>
      <p class="fine-print">表示は未確定です。ウォレットで照合してください。<small lang="en">The displayed room is unverified. Compare these exact terms in the wallet. Drive requires all original racers online from tick zero. Use Recover or refund after a disconnect. Independently check the phase, missing slots and deadline in your wallet.</small></p>
      <button type="button" class="primary" id="entry-pair">ウォレットを接続して確認<small lang="en">CONNECT WALLET &amp; REVIEW</small></button>
      <button type="button" class="text-button" id="entry-edit">戻る / EDIT</button>
      <img id="entry-qr" alt="Single-use private wallet QR" hidden>
    </section>
    <p id="entry-status" role="status" aria-live="polite"></p>
    <output id="entry-hash"></output>
  </section>`);
  const root = dialog.querySelector<HTMLElement>('#native-entry')!;
  const field = <T extends HTMLElement>(id: string) => root.querySelector<T>('#entry-' + id)!;
  const input = (id: string) => field<HTMLInputElement>(id);
  const select = (id: string) => field<HTMLSelectElement>(id);
  const action = select('op'), fields = field<HTMLFieldSetElement>('fields'), review = field('review');
  const pair = field<HTMLButtonElement>('pair'), back = field<HTMLButtonElement>('edit');
  const qr = field<HTMLImageElement>('qr'), status = field('status'), backup = field<HTMLButtonElement>('backup');
  const abort = new AbortController(), { signal } = abort;
  const session = freshSessionId();
  const current = () => !signal.aborted && dialog.open && root.isConnected;
  const clearQr = () => { qr.hidden = true; qr.removeAttribute('src'); };
  const clearInputs = () => {
    for (const id of ['pass', 'confirm', 'restore', 'ice']) input(id).value = '';
  };
  const close = () => { abort.abort(); clearQr(); clearInputs(); observer.disconnect(); };
  const observer = new MutationObserver(() => { if (!current()) close(); });
  observer.observe(dialog, { attributes: true, attributeFilter: ['open'], childList: true, subtree: true });
  dialog.addEventListener('close', close, { signal, once: true });
  window.addEventListener('pagehide', close, { signal });
  select('track').value = String(defaults.track);
  select('grid').value = String(defaults.capacity);
  select('match-track').value = String(defaults.track);
  select('match-grid').value = String(defaults.capacity);
  input('signal').value = import.meta.env.VITE_STOCK_SIGNALING_URL ?? '';
  select('car').value = String(defaults.car);
  action.value = { join: 'JoinGameSessionV1', open: 'OpenGameSessionV1', drive: 'drive',
    start: 'StartGameSessionV1', relay: 'CommitStockCheckpointV1', recover: 'recover' }[defaults.mode ?? 'join'];
  if (defaults.sessionId !== undefined) input('session').value = defaults.sessionId;
  if (defaults.stake !== undefined) input('stake').value = defaults.stake;
  const { round } = defaults;
  if (round) {
    action.disabled = select('track').disabled = select('grid').disabled = true;
    input('stake').readOnly = true;
    input('session').readOnly = !!defaults.sessionId;
    root.querySelector('.eyebrow')!.textContent = `${stockRelease.label} · TOURNAMENT · ROUND ${round.number} / 3`;
    field('start').textContent = '全員が揃ったら開始できます。 / All tournament drivers must join before Start.';
  }
  const announce = (message: string) => {
    if (!current()) return;
    status.textContent = message;
    status.scrollIntoView({ block: 'nearest' });
  };
  const results = field('results'), list = field<HTMLButtonElement>('list');
  const searchLabel = list.textContent;
  const matchButton = field<HTMLButtonElement>('match-go'), matchLabel = matchButton.textContent;
  let matched: ExpectedGrid | undefined;
  let matching = false;
  let lookup: AbortController | undefined;
  const cancelLookup = () => {
    matching = false;
    matchButton.textContent = matchLabel;
    lookup?.abort();
    lookup = undefined;
    results.replaceChildren();
    list.textContent = searchLabel;
  };
  let recovery: RecoveryHint | undefined;
  const resetRecovery = () => {
    recovery = undefined;
    input('controls').value = '';
    field('recovery-info').textContent = '';
    field('forced').hidden = field('recovery-settle').hidden = true;
    if (action.value !== 'recover') return;
    field('join').hidden = field('prepare').hidden = true;
    clearInputs();
  };
  const update = () => {
    resetRecovery();
    cancelLookup();
    field('match').hidden = !!round || action.value !== 'JoinGameSessionV1';
    const open = action.value === 'OpenGameSessionV1';
    field('open').hidden = !open;
    field('existing').hidden = open;
    const drive = action.value === 'drive', commit = action.value === 'CommitStockCheckpointV1';
    field('join').hidden = action.value !== 'JoinGameSessionV1' && !drive;
    const recovering = action.value === 'recover';
    list.hidden = !!round || drive || commit || recovering;
    field('recovery').hidden = !recovering;
    field('prepare').hidden = recovering;
    field('payment').hidden = drive;
    field('fee-field').hidden = drive;
    field('fee-note').hidden = drive;
    field('drive').hidden = !drive;
    field('file-field').hidden = !commit || !!defaults.checkpoint;
    select('car').closest('label')!.hidden = drive || recovering;
    field('prepare').textContent = drive ? '対戦準備 / SET UP RACE' : '内容を確認 / REVIEW TERMS';
    field('start').hidden = action.value !== 'StartGameSessionV1';
    clearInputs();
    status.textContent = '';
  };
  for (const id of ['session', 'stake']) input(id).addEventListener('input', resetRecovery);
  field('read-recovery').onclick = async () => {
    if (!current() || action.value !== 'recover' || fields.disabled) return;
    fields.disabled = true;
    resetRecovery();
    announce('Checking the public session and block height…');
    try {
      const hint = await readRecovery(pins, input('session').value.trim(), input('stake').value.trim(), signal);
      if (!current()) return;
      recovery = hint;
      const { operation, phase } = hint;
      const lines = ['Unverified · ' + phase + ' · block ' + hint.currentHeight + ' · deadline ' + hint.deadline,
        'Epoch ' + hint.epoch + ' · tick ' + hint.nextTick, hint.note];
      if (hint.missingSlots.length) lines.push('Missing slots ' + hint.missingSlots.join(', '));
      if (hint.dnfSlots.length) lines.push('DNF slots ' + hint.dnfSlots.join(', '));
      if (operation) lines.push(operation);
      field('recovery-info').textContent = lines.join('\n');
      field('recovery-settle').hidden = !['awaiting_proof', 'settled', 'cancelled', 'forced_commit', 'forced_reveal'].includes(phase);
      const forced = operation === 'CommitGameInputsV1' || operation === 'RevealGameInputsV1';
      field('forced').hidden = !forced;
      field('join').hidden = !forced && operation !== 'ChallengeGameSessionV1';
      field('prepare').hidden = !operation;
      status.textContent = '';
      field('recovery-info').scrollIntoView({ block: 'nearest' });
    } catch (error) { announce(entryError(error)); }
    finally { fields.disabled = false; }
  };
  field('recovery-settle').onclick = () => {
    if (current() && recovery) stockRequestDialog(show, pins.network, recovery.sessionId,
      recovery.phase === 'cancelled' || recovery.phase === 'settled' ? 'claim' : 'settle');
  };
  let creating = action.value === 'OpenGameSessionV1';
  let hostStake = creating ? input('stake').value : '1';
  let existingStake = creating ? '' : input('stake').value;
  action.addEventListener('change', () => {
    if (creating) hostStake = input('stake').value;
    else existingStake = input('stake').value;
    creating = action.value === 'OpenGameSessionV1';
    input('stake').value = creating ? hostStake : existingStake;
    update();
  });
  update();
  if (defaults.checkpoint) {
    // A handoff from Drive is bound to its race. prepareEntry replays and
    // verifies every signature against a fresh ledger row before pairing.
    action.disabled = true;
    input('session').readOnly = input('stake').readOnly = true;
    announce('Signed checkpoint attached. Check the relay fee before review.');
  }
  async function match() {
    if (!current() || fields.disabled || fields.hidden || round || action.value !== 'JoinGameSessionV1') return;
    if (matching) { cancelLookup(); return; }
    cancelLookup();
    matched = undefined;
    input('session').value = '';
    clearInputs();
    const stake = input('stake').value.trim() || '1';
    input('stake').value = stake;
    if (stake === '0' || !/^(?:0|[1-9]\d*)(?:\.\d*[1-9])?$/u.test(stake)) {
      results.textContent = 'Enter a positive XOR stake, for example 1 or 0.25.';
      input('stake').focus();
      return;
    }
    const grid = { track: Number(select('match-track').value), capacity: Number(select('match-grid').value), stake };
    matching = true;
    lookup = new AbortController();
    const active = AbortSignal.any([signal, lookup.signal]);
    const timeout = AbortSignal.any([active, AbortSignal.timeout(90_000)]);
    matchButton.textContent = '検索停止 / STOP MATCHING';
    status.textContent = '';
    results.textContent = 'Searching for ' + TRACKS[grid.track]!.name + ' · ' + grid.capacity + ' drivers · ' + stake + ' XOR…';
    const host = document.createElement('button');
    host.type = 'button';
    host.id = 'entry-match-host';
    host.className = 'small-button';
    host.textContent = '同じ条件で作成 / HOST WITH THESE TERMS';
    host.onclick = () => {
      if (timeout.aborted || !current() || !results.contains(host) || fields.disabled) return;
      hostStake = stake;
      select('track').value = String(grid.track);
      select('grid').value = String(grid.capacity);
      input('deadline').value = '';
      input('fee').value = '';
      action.value = 'OpenGameSessionV1';
      action.dispatchEvent(new Event('change'));
      input('deadline').focus();
    };
    try {
      while (!timeout.aborted) {
        const item = await findStockMatch(grid, timeout, (kind, cursor) => entryHints(pins, kind, timeout, cursor));
        if (item) {
          if (timeout.aborted || !current()) return;
          matched = grid;
          input('session').value = item.sessionId;
          results.textContent = 'Match found · ' + TRACKS[grid.track]!.name + ' · ' + item.count + ' / ' + grid.capacity +
            ' · ' + stake + ' XOR. Unverified listing. Compare the ID and terms in your wallet.';
          input('session').focus();
          return;
        }
        if (!timeout.aborted && !results.contains(host)) results.append(host);
        await new Promise<void>(resolve => {
          const done = () => { clearTimeout(timer); timeout.removeEventListener('abort', done); resolve(); };
          const timer = setTimeout(done, 10_000);
          timeout.addEventListener('abort', done, { once: true });
        });
      }
    } catch {
      if (!active.aborted) results.textContent = 'Search unavailable. Try again or enter a session ID.';
    } finally {
      if (!active.aborted) {
        if (timeout.aborted) results.textContent = 'No match found. Search again, host a race or enter a session ID.';
        matching = false;
        matchButton.textContent = matchLabel;
      }
    }
  }
  matchButton.onclick = () => { void match(); };
  if (defaults.quickMatch && action.value === 'JoinGameSessionV1' && !round) {
    field<HTMLDetailsElement>('match').open = true;
    void match();
  }
  for (const control of [select('match-track'), select('match-grid'), input('stake')]) {
    control.addEventListener('input', () => {
      if (matching || matched) cancelLookup();
      if (matched) input('session').value = '';
      matched = undefined;
    });
  }
  // Looking up a page must never lock manual entry. A restart, different
  // action or explicit session ID invalidates every button on the old page.
  async function discover(mode: 'height' | 'list', cursor?: string) {
    if (!current() || fields.disabled || fields.hidden) return;
    cancelLookup();
    lookup = new AbortController();
    const active = AbortSignal.any([signal, lookup.signal]);
    const fresh = () => !active.aborted && current() && !fields.disabled && !fields.hidden;
    status.textContent = '';
    if (mode === 'list') {
      list.textContent = '最初から検索 / RESTART SEARCH';
      results.textContent = '公開対戦を検索中… / Looking for races…';
    }
    try {
      const result = await entryHints(pins, mode, active, cursor);
      if (!fresh()) return;
      if (mode === 'height') {
        announce('Torii reports height ' + result.currentHeight + '. Confirm the absolute deadline in your wallet.');
        return;
      }
      const items = action.value === 'JoinGameSessionV1'
        ? result.items.filter(item => item.count === undefined || item.count !== item.capacity)
        : result.items;
      results.replaceChildren();
      for (const item of items) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'small-button';
        button.textContent = item.sessionId.slice(5, 17) + '… · ' + item.stake + ' XOR';
        button.onclick = () => {
          if (!fresh() || !results.contains(button)) return;
          cancelLookup();
          matched = undefined;
          input('session').value = item.sessionId;
          input('stake').value = item.stake;
          clearInputs();
          input('session').focus();
        };
        results.append(button);
      }
      const note = document.createElement('p');
      note.className = 'fine-print';
      note.textContent = items.length ? 'Unverified listings. Check the complete ID and amount.'
        : result.nextCursor ? 'No matching rooms on this page. Try the next page or enter a session ID.'
        : 'No matching rooms here. You can still enter a session ID.';
      results.append(note);
      if (result.nextCursor) {
        const next = document.createElement('button');
        next.type = 'button';
        next.id = 'entry-next';
        next.className = 'small-button';
        next.textContent = '次のページ / NEXT PAGE →';
        next.onclick = () => {
          if (fresh() && results.contains(next)) void discover('list', result.nextCursor);
        };
        results.append(next);
      }
      if (cursor) list.scrollIntoView({block:'nearest'});
    } catch (error) {
      if (!fresh()) return;
      if (mode === 'height') announce(entryError(error));
      else results.textContent = 'Couldn’t load this page. Restart the search or enter a session ID.';
    }
  }
  field('height').onclick = () => { void discover('height'); };
  list.onclick = () => { void discover('list'); };
  input('session').addEventListener('input', () => { matched = undefined; cancelLookup(); });
  back.onclick = () => {
    review.hidden = true;
    fields.hidden = false;
    fields.disabled = false;
    pair.onclick = backup.onclick = null;
    status.textContent = '';
    action.focus();
  };
  field('prepare').onclick = async () => {
    if (fields.disabled || !current()) return;
    cancelLookup();
    fields.disabled = true;
    const operation = action.value === 'recover' ? recovery?.operation : action.value as EntryOperation | 'drive';
    if (!operation) { fields.disabled = false; announce('Check the recovery phase first.'); return; }
    const sessionId = operation === 'OpenGameSessionV1' ? session : input('session').value.trim();
    let encrypted: string | undefined;
    try {
      announce('Preparing exact Stock terms…');
      const unlock = async (drive: boolean) => {
        if (input('pass').value !== input('confirm').value) throw new GameplayKeyError('The gameplay passphrases differ.');
        const file = input('restore').files?.[0];
        if (file && file.size > 2048) throw new GameplayKeyError('Select the original encrypted gameplay backup.');
        const restored = await file?.text();
        signal.throwIfAborted();
        return gameplayKey(pins.network, sessionId, input('pass').value, restored, drive);
      };
      if (operation === 'drive') {
        let signalingUrl: string | undefined;
        try { if (input('signal').value.trim()) signalingUrl = stockSignalUrl(input('signal').value.trim()); }
        catch { throw new GameplayKeyError('Use a trusted wss:// signaling relay without credentials or query parameters, or leave it blank.'); }
        const ice = parseIceServers(input('ice').value);
        input('ice').value = '';
        const race = await readPlaying(pins, sessionId, input('stake').value.trim(), signal, undefined, round?.grid);
        const key = await unlock(true);
        if (!current()) { key.driver?.close(); return; }
        try { driveStock(root, race, key.publicKey, key.driver!, ice, signal, (winners, archive) => {
          round?.onResult?.({ sessionId, accounts: race.players.map(p => p.account), winners });
          if (!current()) return;
          const relay = document.createElement('button');
          relay.className = 'primary';
          relay.type = 'button';
          relay.id = 'drive-relay';
          relay.textContent = '走行記録を提出 / REVIEW CHECKPOINT FEE';
          relay.onclick = () => {
            if (current()) nativeEntryDialog(show, dialog, pins, { ...defaults, mode: 'relay', sessionId,
              stake: race.stake, checkpoint: archive });
          };
          root.querySelector('#drive-save')!.after(relay);
        }, signalingUrl, () => nativeEntryDialog(show, dialog, pins, { ...defaults, round: undefined, mode: 'recover',
          sessionId: race.sessionId, stake: race.stake })); }
        catch (error) { key.driver?.close(); throw error; }
        return;
      }
      let recoveryControls: number[] | undefined;
      if (recovery) {
        if (recovery.sessionId !== sessionId || recovery.stake !== input('stake').value.trim())
          throw new GameplayKeyError('Session or stake changed. Check recovery again.');
        const words = input('controls').value.trim();
        if (operation === 'CommitGameInputsV1' || (operation === 'RevealGameInputsV1' && words)) {
          if (!/^(?:[0-9]{1,2} *, *){5}[0-9]{1,2}$/u.test(words) || words.split(',').some(n => Number(n) > 63))
            throw new GameplayKeyError('Enter six numbers from 0 to 63, separated by commas.');
          recoveryControls = words.split(',').map(Number);
        }
      }
      let checkpointFile = defaults.checkpoint;
      if (operation === 'CommitStockCheckpointV1' && !checkpointFile) {
        const file = input('file').files?.[0];
        if (!file || file.size > 512 * 1024) throw new GameplayKeyError('Choose the signed .norito checkpoint, up to 512 KiB.');
        checkpointFile = new Uint8Array(await file.arrayBuffer());
      }
      const request = await prepareEntry(pins, { operation, sessionId, track: Number(select('track').value),
        capacity: Number(select('grid').value), car: Number(select('car').value),
        expectedGrid: round?.grid ?? (operation === 'JoinGameSessionV1' ? matched : undefined),
        stake: input('stake').value.trim(), maxFee: input('fee').value.trim(), deadline: input('deadline').value.trim() }, {
        signal, checkpointFile, replayRace, recoveryControls, recoveryRevision: recovery?.revision,
        unlockRecovery: () => unlock(true), async getGameplayKey() {
          const key = await unlock(false);
          encrypted = key.encrypted;
          return key.publicKey;
        },
      });
      if (!current()) return;
      showTerms(field('terms'), request.review);
      // Relay review has already replayed the original inputs and verified every
      // driver's signature. A wallet or a submitted transaction alone cannot score.
      const terminal = request.review.terminal;
      if (terminal) round?.onResult?.({ sessionId, accounts: terminal.players.map(p => p.account), winners: terminal.winners });
      backup.hidden = !encrypted;
      backup.onclick = () => {
        if (!encrypted) return;
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([encrypted], { type: 'application/json' }));
        link.download = 'scp1-gameplay-' + sessionId.slice(5, 69).toLowerCase() + '.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      };
      fields.hidden = true;
      review.hidden = false;
      pair.disabled = false;
      back.disabled = false;
      status.textContent = '';
      review.scrollIntoView({ block: 'start' });
      pair.onclick = async () => {
        if (pair.disabled || !current()) return;
        pair.disabled = back.disabled = true;
        let submitted = false, displayed = false;
        try {
          announce('Preparing one-use wallet request…');
          const result = await request.submit({
            onQr: async uri => {
              const src = await QRCode.toDataURL(uri, { errorCorrectionLevel: 'L', margin: 4, scale: 4 });
              if (!current()) throw new Error('Closed');
              // The style sheet draws every module equally wide. Uneven modules defeat screen scanners.
              qr.style.setProperty('--qr-modules', String(QRCode.create(uri, { errorCorrectionLevel: 'L' }).modules.size + 8));
              qr.src = src;
              qr.hidden = false;
              displayed = true;
              announce(stockRelease.profile === 'minamoto'
                ? 'QRコードは共有しないでください。ウォレットでMinamotoメインネットとXORの金額を確認してください。 / Keep this QR private. Check Minamoto mainnet and the exact XOR amounts in your wallet before signing.'
                : 'Keep this QR private. Use Scan screen QR in your wallet and confirm the exact terms.');
            },
            onSigned(hash) {
              if (!current()) throw new Error('Closed');
              submitted = true;
              clearQr();
              field('hash').textContent = hash;
              announce('Signed. Attempting one submission. Keep this hash.');
              if (operation === 'OpenGameSessionV1' || operation === 'JoinGameSessionV1') round?.onSigned(sessionId);
            },
          });
          announce((result.admitted ? 'Submission accepted.' : 'Admission unknown.') + ' Verify execution in your wallet before retrying.');
          if (current() && request.review.recovery) {
            const next = document.createElement('button');
            next.type = 'button';
            next.className = 'primary';
            next.textContent = '確認後に続行 / CHECK NEXT PHASE AFTER RECEIPT';
            next.onclick = () => { if (current()) nativeEntryDialog(show, dialog, pins,
              { ...defaults, mode: 'recover', round: undefined, checkpoint: undefined, sessionId, stake: request.review.stake }); };
            root.append(next);
          }
          if (current() && operation === 'CommitStockCheckpointV1') {
            const settle = document.createElement('button');
            settle.type = 'button';
            settle.id = 'entry-settle';
            settle.className = 'primary';
            settle.textContent = '精算へ / REVIEW SETTLEMENT';
            settle.onclick = () => { if (current()) stockRequestDialog(show, pins.network, sessionId); };
            root.append(settle);
          }
        } catch (error) {
          const guidance = displayed && !submitted
            ? ' No transaction was submitted. If the wallet shows a new quote, choose Edit, enter that exact XOR fee and pair again.'
            : '';
          announce(entryError(error) + guidance);
          if (!submitted) back.disabled = false;
        } finally { clearQr(); }
      };
    } catch (error) {
      fields.disabled = false;
      announce(error instanceof GameplayKeyError ? error.message : entryError(error));
    } finally { clearInputs(); }
  };
}
