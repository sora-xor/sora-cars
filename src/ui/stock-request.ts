import { NetworkId } from '@iroha/iroha-js/connect-browser';
import { gameHashLiteralV1 } from '@iroha/iroha-js/game';
import { stockFinalityNotice } from './stock-finality';
import { stockRelease } from '../chain/stock-release';
import { localRequester, requestLocally } from './stock-request-local';
import { ONE_XOR_FEE_CAP } from '../../scripts/lib/stock-fees.mjs';

// This public handoff uses the common checksummed ID syntax only. The local
// requester owns the native profile, policy, proof, endpoints and Connect keys.
// Never put raw form text, URL fields or endpoint strings in a shell command.
export function stockCommand(network: string, session: string, mode: string, value: string, slot: string): string {
  const selected = NetworkId.parse(network).toString();
  if (!/^hash:[0-9A-F]{63}[13579BDF]#[0-9A-F]{4}$/u.test(session) ||
      gameHashLiteralV1(Uint8Array.from(session.slice(5, 69).match(/../gu)!, pair => Number.parseInt(pair, 16))) !== session) {
    throw new Error('セッションIDを確認してください。 / Enter the exact checksummed native session ID.');
  }
  if (mode === 'receipt' || mode === 'verify') {
    if (!/^[0-9a-f]{63}[13579bdf]$/u.test(value)) {
      throw new Error('取引ハッシュを確認してください。 / Enter the exact lowercase transaction hash.');
    }
  } else if (mode !== 'settle' && mode !== 'claim' || mode === 'claim' && !/^[0-7]$/u.test(slot)) {
    throw new Error('出走枠を確認してください。 / Choose an original slot from 0 to 7.');
  } else if (value.length > 160 || !/^(?:0|[1-9]\d*)(?:\.\d*[1-9])?$/u.test(value) || value === '0') {
    throw new Error('手数料を確認してください。 / Enter a positive XOR fee without trailing decimal zeros.');
  }
  return `npm run stock:settle -- ${mode} '${selected}' '${session}' ${value}${mode === 'claim' ? ' ' + slot : ''}`;
}

export function stockRequestDialog(show: (html: string) => void, network: string, sessionId = '',
  initialMode: 'settle' | 'claim' = 'settle'): void {
  const mainnet = stockRelease.profile === 'minamoto';
  const local = localRequester && !mainnet && network === stockRelease.pins.network;
  show(`<p class="eyebrow" lang="en">STOCK · SCP1 · ML-DSA-65${mainnet ? ' · ' + stockRelease.label : ''}</p>
    <h2>精算と賞金請求<small class="english-subtitle" lang="en">SETTLE OR CLAIM</small></h2>
    ${stockFinalityNotice(network)}
    <p class="fine-print">出走者でなくても精算できます。賞金は元の所有者にのみ支払われます。<small lang="en">Anyone can relay a native Stock race. Claims pay the full remaining award to its original owner.</small></p>
    <label class="live-field">操作 / ACTION<select id="stock-operation"><option value="settle">精算 / Settle race</option><option value="claim">賞金請求 / Claim payout</option><option value="receipt">結果の確認 / Verify my receipt</option><option value="verify">公開精算の確認 / Verify a relayer’s settlement</option></select></label>
    <label class="live-field">対戦ID / NATIVE SESSION ID<input id="stock-session" spellcheck="false" autocomplete="off" placeholder="hash:…#…"></label>
    <label class="live-field" id="stock-slot-field" hidden>出走枠 / ORIGINAL SLOT<select id="stock-slot">${Array.from({ length: 8 }, (_, i) => `<option>${i}</option>`).join('')}</select></label>
    <label class="live-field" id="stock-fee-field">手数料の上限 / MAXIMUM XOR FEE<input id="stock-fee" inputmode="decimal" autocomplete="off" maxlength="160"></label>
    <label class="live-field" id="stock-hash-field" hidden>取引ハッシュ / TRANSACTION HASH<input id="stock-hash" spellcheck="false" autocomplete="off"></label>
    <p class="fine-print" id="stock-pay-help">${local
      ? 'この端末でウォレット確認を開始し、QRコードを読み取り、手数料を確認してください。<small lang="en">Select Review with wallet, scan the private QR and check the exact fee in your wallet. Keep this window open for the verified result.</small>'
      : `${mainnet ? '<strong>Minamotoメインネットでの精算・賞金請求には、実際のXORで手数料を支払います。</strong>' : ''}ゲームのフォルダーでコマンドを実行し、ウォレットでQRコードと正確な手数料を確認してください。<small lang="en">${mainnet ? '<strong>Settling or claiming on Minamoto mainnet costs real XOR in fees.</strong> ' : ''}Run in the game checkout with the native SDK and a pinned deployment. Scan the QR in your wallet and confirm the exact fee. Copying alone sends nothing.</small>`}</p>
    <p class="fine-print" id="stock-check-help" hidden>元の端末でコマンドを実行してください。再送信も追加の支払いもありません。<small lang="en">Run on the same computer as the original request. This uses saved evidence. No new signature, payment or submission.</small></p>
    <p class="fine-print" id="stock-public-help" hidden>公開された証明を検証します。<small lang="en">Enter the settlement transaction hash. Verify the published review and receipt without the payer’s files or a wallet signature.</small></p>
    <p class="fine-print">1 XORレースと8 XOR以下の請求は手数料上限あり。<small lang="en">1 XOR stakes and claims up to 8 XOR have a ${ONE_XOR_FEE_CAP} XOR fee limit per transaction.</small></p>
    ${local ? `<button type="button" id="run-stock-request" class="primary" disabled></button>
      <section id="stock-local" hidden><p class="fine-print"></p><img alt="Single-use private wallet QR" hidden
        style="width:100%;max-width:460px"><output class="stock-command" aria-live="polite"></output></section>` : ''}
    <output class="stock-command" id="stock-command"></output>
    <button type="button" id="copy-stock-command" class="${local ? 'small-button' : 'primary'}" disabled>コマンドをコピー / COPY COMMAND</button>`);
  const mode = document.querySelector<HTMLSelectElement>('#stock-operation')!;
  mode.value = initialMode;
  const slot = document.querySelector<HTMLSelectElement>('#stock-slot')!;
  const session = document.querySelector<HTMLInputElement>('#stock-session')!;
  session.value = sessionId;
  const fee = document.querySelector<HTMLInputElement>('#stock-fee')!;
  const hash = document.querySelector<HTMLInputElement>('#stock-hash')!;
  const output = document.querySelector<HTMLOutputElement>('#stock-command')!;
  const copy = document.querySelector<HTMLButtonElement>('#copy-stock-command')!;
  const run = document.querySelector<HTMLButtonElement>('#run-stock-request');
  const panel = document.querySelector<HTMLElement>('#stock-local');
  const inputs = [mode, slot, session, fee, hash];
  let active = false;
  const refresh = () => {
    const receipt = mode.value === 'receipt' || mode.value === 'verify', value = receipt ? hash.value : fee.value;
    document.querySelector<HTMLElement>('#stock-slot-field')!.hidden = mode.value !== 'claim';
    document.querySelector<HTMLElement>('#stock-fee-field')!.hidden = receipt;
    document.querySelector<HTMLElement>('#stock-pay-help')!.hidden = receipt;
    document.querySelector<HTMLElement>('#stock-hash-field')!.hidden = !receipt;
    document.querySelector<HTMLElement>('#stock-check-help')!.hidden = mode.value !== 'receipt';
    document.querySelector<HTMLElement>('#stock-public-help')!.hidden = mode.value !== 'verify';
    copy.disabled = true;
    if (run) {
      run.disabled = true;
      run.textContent = receipt ? '実行結果を確認 / VERIFY RECEIPT' : 'ウォレットで確認 / REVIEW WITH WALLET';
    }
    copy.textContent = 'コマンドをコピー / COPY COMMAND';
    output.textContent = '';
    if (active || !session.value || !value) return;
    try {
      output.textContent = stockCommand(network, session.value.trim(), mode.value, value.trim(), slot.value);
      copy.disabled = false;
      if (run) run.disabled = false;
    }
    catch (error) { output.textContent = (error as Error).message; }
  };
  for (const field of inputs) field.addEventListener('input', () => {
    if (panel && !active) panel.hidden = true;
    refresh();
  });
  if (run && panel) run.onclick = async () => {
    const terms = output.textContent;
    refresh();
    if (active || run.disabled || !terms || output.textContent !== terms) return;
    const args = [mode.value, network, session.value.trim(), (mode.value === 'receipt' || mode.value === 'verify' ? hash : fee).value.trim()];
    if (mode.value === 'claim') args.push(slot.value);
    active = true;
    for (const field of inputs) field.disabled = true;
    copy.disabled = run.disabled = true;
    try {
      await requestLocally(panel, args, tx => {
        mode.value = 'receipt';
        hash.value = tx;
        refresh();
      });
    } finally {
      active = false;
      if (panel.isConnected) {
        for (const field of inputs) field.disabled = false;
        refresh();
      }
    }
  };
  copy.addEventListener('click', async () => {
    const terms = output.textContent;
    // Autofill or a programmatic update may not have emitted an input event.
    refresh();
    if (copy.disabled || !terms || output.textContent !== terms) return;
    try {
      await navigator.clipboard.writeText(terms);
      if (output.textContent === terms) copy.textContent = 'コピーしました / COPIED';
    } catch {
      if (output.textContent === terms) copy.textContent = '手動でコピー / COPY THE TEXT ABOVE';
    }
  });
  refresh();
}
