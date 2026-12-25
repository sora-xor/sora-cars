import type { SettlementReview } from '../chain/settlement-review';

/** Review in the game, before the wallet gets a signing request. No HTML
 * interpolation and no shortened identifiers on the consent surface. */
export async function confirmSettlement(terms: SettlementReview, signal: AbortSignal): Promise<boolean> {
  const remaining = terms.expires - Date.now();
  if (signal.aborted || remaining <= 0) return false;
  const dialog = document.createElement('dialog');
  dialog.className = 'settlement-review';
  dialog.setAttribute('aria-labelledby', 'settlement-review-title');
  const add = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = '') => {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  };
  const title = add(dialog, 'h2', '精算内容の確認');
  title.id = 'settlement-review-title';
  // Keep the first rows in view on small screens.
  title.tabIndex = -1;
  title.autofocus = true;
  add(title, 'small', 'REVIEW SETTLEMENT').lang = 'en';
  const list = add(dialog, 'dl');
  const field = (label: string, value: string) => {
    add(list, 'dt', label);
    return add(list, 'dd', value);
  };
  field('参加費 / Entry stake', terms.stake + ' XOR');
  field('預託総額 / Escrow pool', terms.pool + ' XOR');
  field('手数料上限 / Maximum fee', terms.maxFee + ' XOR');
  field('署名者・手数料負担者 / Signer and fee payer', terms.authority);
  field('参加費と手数料の資産 / Stake and fee asset', terms.asset);
  field('ネットワーク / Network', terms.network);
  field('対戦 / Session', terms.session);
  field('賞金配分 / Distribution', terms.refund ? '全員に返金 / Refund each entrant' : '勝者に分配 / Award to winning slots');
  for (const entrant of terms.entrants) {
    const label = 'Slot ' + entrant.slot + (entrant.winner ? ' 優勝 / Winner' : ' 参加者 / Entrant');
    const detail = field(label, entrant.account);
    add(detail, 'strong', entrant.amount + ' XOR');
    if (entrant.winner) detail.classList.add('settlement-winner');
  }
  for (const item of terms.items) {
    const detail = field('預託品 / NFT  Slot ' + item.depositor + ' → Slot ' + item.recipient, item.id);
    add(detail, 'small', 'Metadata • ' + item.metadata);
  }
  field('走行終了 / Terminal tick', String(terms.terminalTick));
  field('受理済み入力 / Accepted through tick', String(terms.acceptedThroughTick));
  field('小数桁数 / Payout decimal places', String(terms.payoutScale));
  field('記録番号 / Revision', terms.revision);
  field('アプリ / Application', terms.application);
  field('実行規則 / Profile', terms.profile);
  field('対戦条件 / Manifest commitment', terms.manifest);
  field('参加者と預託品 / Admission commitment', terms.admission);
  field('元の記録 / Source binding', terms.binding);
  field('結果 / Outcome commitment', terms.outcomeCommitment);
  field('署名対象 / Unsigned payload hash', terms.payloadHash);
  field('取引期限 / Transaction expiry', new Date(terms.expires).toISOString());
  const notice = add(dialog, 'p', 'この操作でウォレットに署名を依頼します。精算の確定は別途ご確認ください。');
  add(notice, 'small', 'Continue to review this transaction in your wallet. Final settlement still requires independent verification.').lang = 'en';
  const actions = add(dialog, 'footer');
  const cancel = add(actions, 'button', '中止 / Cancel');
  const send = add(actions, 'button', 'ウォレットへ / Continue to wallet');
  send.className = 'primary';
  document.body.append(dialog);
  const events = new AbortController();
  const options = { signal: events.signal };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    dialog.showModal();
    if (signal.aborted) return false;
    return await new Promise<boolean>(resolve => {
      const dismiss = () => resolve(false);
      cancel.addEventListener('click', dismiss, options);
      dialog.addEventListener('close', dismiss, options);
      dialog.addEventListener('cancel', dismiss, options);
      window.addEventListener('pagehide', dismiss, options);
      signal.addEventListener('abort', dismiss, options);
      timer = setTimeout(dismiss, remaining);
      send.addEventListener('click', () => resolve(!signal.aborted && Date.now() < terms.expires), options);
    });
  } finally {
    clearTimeout(timer);
    events.abort();
    dialog.close();
    dialog.remove();
  }
}
