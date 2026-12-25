import type { Deployment } from 'virtual:sora-cars-stock-entry';
import { stockRelease } from '../chain/stock-release';
import { TRACKS } from '../game/rules';
import { parseCup, ROUND_STAKES, roundTrack, scoreRound, standings, type Cup } from '../network/tournament';
import type { EntryMode } from './native-entry';
import { circuitCardMarkup } from './screen-art';
import { stockRequestDialog } from './stock-request';
import './tournament.css';

type Setup = { track: number; capacity: number; car: number };

function stage(cup: Cup, index: number): string {
  const track = TRACKS[roundTrack(cup, index)]!;
  const current = index === cup.results.length;
  const result = cup.results[index];
  return `<li class="cup-stage" ${current ? 'aria-current="step"' : ''}>
    ${circuitCardMarkup(track.id)}
    <div class="cup-photo">
      <div class="cup-tag">${result ? '✓ ' : ''}${index === 2 ? 'FINAL' : 'ROUND 0' + (index + 1)}</div>
      <h2>${track.japanese}<small lang="en">${track.name}</small></h2>
    </div>
    <div class="cup-amount"><span>1人あたり <small>PER DRIVER</small></span><strong>${ROUND_STAKES[index]} XOR</strong></div>
  </li>`;
}

function ranking(cup: Cup): string {
  const scores = standings(cup);
  const final = cup.results.length === ROUND_STAKES.length;
  return `<section class="cup-scores">
    <h2>${final ? '最終順位 / FINAL STANDINGS' : '現在の順位 / STANDINGS'}</h2>
    ${scores.map(({wins}) => `<div class="cup-rank">
      <b>${scores.findIndex(s => s.wins === wins) + 1}</b><code></code>
      <strong>${final && scores[0].wins === wins ? '★ CHAMPION · ' : ''}${wins} ${wins === 1 ? 'WIN' : 'WINS'}</strong>
    </div>`).join('')}
    <p>この端末の記録 / Local standings · Check payouts separately in your wallet.</p>
  </section>`;
}

// Only public session IDs, wallet addresses and finishing slots are saved.
// A local result can never sign a transaction or stand in for an execution receipt.
export function tournamentScreen(screen: HTMLElement, dialog: HTMLDialogElement, show: (html: string) => void,
  pins: Deployment, setup: Setup): void {
  const key = `sora-cars:stock-cup:v1:${pins.network}:${pins.xorAssetDefinition}`;
  const empty = (): Cup => ({ track: setup.track, capacity: setup.capacity, results: [] });
  let cup = empty();
  let warning = '';
  try {
    const raw = localStorage.getItem(key);
    if (raw) cup = parseCup(JSON.parse(raw)) ?? empty();
  } catch { warning = '前回の記録を読み込めません。 / Could not load local standings.'; }
  screen.innerHTML = '<div class="workspace xor-lobby cup-board" data-bilingual></div>';
  const board = screen.querySelector<HTMLElement>('.cup-board')!;
  const get = <T extends HTMLElement = HTMLButtonElement>(id: string) => board.querySelector<T>('#cup-' + id)!;

  function save(next: Cup) {
    cup = next;
    try {
      if (!next.results.length && !next.sessionId) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(next));
      warning = '';
    } catch { warning = '保存できません。 / Storage unavailable. Keep your session IDs and signed replays.'; }
    render();
  }

  async function enter(mode: EntryMode, index: number) {
    const snapshot = cup;
    const { nativeEntryDialog } = await import('./native-entry');
    if (!board.isConnected || dialog.open || snapshot !== cup) return;
    const saved = cup.results[index];
    const sessionId = saved ? saved.sessionId : cup.sessionId;
    const track = roundTrack(cup, index), stake = ROUND_STAKES[index];
    const grid = { track, stake, capacity: cup.capacity, accounts: cup.results[0]?.accounts };
    nativeEntryDialog(show, dialog, pins, {
      mode, track, stake, capacity: cup.capacity, car: setup.car, sessionId,
      round: {
        number: index + 1, grid,
        onSigned(id) {
          // Keep the ID even if submission is uncertain. Only a receipt proves execution.
          if (snapshot === cup && !sessionId && board.isConnected) save({ ...cup, sessionId: id });
        },
        onResult: saved ? undefined : result => {
          if (snapshot !== cup || !board.isConnected) return;
          try { save(scoreRound(cup, { ...result, track, stake })); }
          catch { get('notice').textContent = '記録を確認してください。 / Could not score this replay. Keep the checkpoint and check the roster.'; }
        },
      },
    });
  }

  function render() {
    const index = cup.results.length;
    const finished = index === ROUND_STAKES.length;
    const locked = !!cup.sessionId || index > 0;
    const current = cup.sessionId;
    board.innerHTML = `<header class="cup-header">
      <p class="eyebrow"><i class="grid-flag" aria-hidden="true"></i> ${stockRelease.label} · STOCK</p>
      <button id="cup-back" data-action="lobby">← ロビー <span>RACES</span></button>
    </header>
    <h1>トーナメント<small lang="en">XOR TOURNAMENT</small></h1>
    <p class="entry-note">同じメンバーで全3戦。最多勝で優勝。
      <small lang="en">Same drivers, three races. Most wins takes the title. Tied leaders share it.</small></p>
    ${stockRelease.profile === 'minamoto' ? `<p class="entry-note"><strong>Minamotoメインネットでは、全3戦で1人あたり合計7 XORを預けます。</strong>全額を失うことがあります。手数料は別途かかります。
      <small lang="en">Each driver risks 7 real XOR across all three races on Minamoto mainnet. You can lose the full amount. Network fees are separate.</small></p>` : ''}
    <ol class="cup-schedule">${ROUND_STAKES.map((_, i) => stage(cup, i)).join('')}</ol>
    <div class="cup-layout">
      <section class="cup-controls">
        ${!locked ? `<div class="cup-select">
          <label>初戦 / FIRST CIRCUIT<select id="cup-track">${TRACKS.map(t => `<option value="${t.id}">${t.name}</option>`).join('')}</select></label>
          <label>参加人数 / DRIVERS<select id="cup-capacity">${[2,3,4,5,6,7,8].map(n => `<option value="${n}">${n}人</option>`).join('')}</select></label>
        </div>` : ''}
        ${finished ? ranking(cup) : `<h2>第${index + 1}戦 / ROUND ${index + 1} <span>${cup.capacity} × ${ROUND_STAKES[index]} XOR</span></h2>
        ${current ? `<div class="cup-id"><code>${current}</code><button id="cup-copy">IDをコピー / COPY ID</button></div>
          <p>ウォレットで取引結果を確認してください。 / Check the receipt before continuing. The host must also join.</p>` : ''}
        <div class="cup-actions">
          ${current ? '' : '<button id="cup-host" class="primary">対戦を作成 <small>HOST ROUND ↗</small></button>'}
          <button id="cup-join" class="${current ? 'primary' : 'small-button'}">参加 <small>${current ? 'JOIN' : 'JOIN BY ID'} ↗</small></button>
          ${current ? '<button id="cup-start" class="small-button">開始 / START</button>' : ''}
        </div>
        <div class="cup-tools">
          <button id="cup-drive">走行 / DRIVE →</button>
          <button id="cup-relay">記録を提出 / RELAY CHECKPOINT →</button>
        </div>`}
        <p id="cup-notice" role="status"></p>
      </section>
      <aside class="cup-rules">
        <h2>参加と精算 / ENTRY &amp; PAYOUT</h2>
        <p>1人合計7 XOR ＋ 手数料。各レースで参加を承認し、賞金もその都度精算します。</p>
        <p lang="en">7 XOR per driver across all three rounds, plus fees. Approve Join each time. Each race pays its own winners. There’s no extra prize for the title.</p>
        <p lang="en">Use public races. Share the grid size, first circuit and each new session ID. Check the roster before joining. Save each signed replay and verify settlement in your wallet.</p>
      </aside>
    </div>
    ${index && !finished ? ranking(cup) : ''}
    ${locked ? `<section class="cup-history"><h2>対戦記録 / RACE RECORDS</h2>
      ${ROUND_STAKES.map((stake, i) => {
        const id = cup.results[i]?.sessionId ?? (i === index ? current : undefined);
        return id ? `<div class="cup-record"><span>R${i + 1} · ${stake} XOR</span>
          <code>${id}</code>${i < index ? `<button data-relay="${i}">記録を提出 / RELAY</button>` : ''}
          <button data-settle="${i}">精算 / SETTLE OR CLAIM ↗</button></div>` : '';
      }).join('')}
      <button id="cup-reset">大会をリセット / RESET TOURNAMENT</button>
      ${current ? '<button id="cup-forget">今の対戦IDを解除 / UNLINK CURRENT ID</button>' : ''}
    </section>` : ''}`;
    get('notice').textContent = warning;
    if (!locked) {
      const track = get<HTMLSelectElement>('track'), capacity = get<HTMLSelectElement>('capacity');
      track.value = String(cup.track);
      capacity.value = String(cup.capacity);
      track.onchange = capacity.onchange = event => {
        cup = { track: Number(track.value), capacity: Number(capacity.value), results: [] };
        render();
        get(event.target === track ? 'track' : 'capacity').focus();
      };
    }
    const scores = standings(cup);
    board.querySelectorAll<HTMLElement>('.cup-rank code').forEach((node, i) => { node.textContent = scores[i].account; });
    function open(mode: EntryMode, round = index) {
      void enter(mode, round).catch(() => { get('notice').textContent = '再試行してください。 / Could not open Stock entry. Try again.'; });
    }
    for (const mode of ['host','join','start','drive','relay'] as const) {
      const button = get(mode);
      if (button) button.onclick = () => open(mode === 'host' ? 'open' : mode);
    }
    if (current) {
      get('copy').onclick = async () => {
        try { await navigator.clipboard.writeText(current); get('copy').textContent = 'コピー済み / COPIED'; }
        catch { get('notice').textContent = 'IDを選択してコピーしてください。 / Select the session ID and copy it manually.'; }
      };
    }
    for (const b of board.querySelectorAll<HTMLButtonElement>('[data-relay]')) b.onclick = () => open('relay', Number(b.dataset.relay));
    for (const b of board.querySelectorAll<HTMLButtonElement>('[data-settle]')) {
      b.onclick = () => stockRequestDialog(show, pins.network, cup.results[Number(b.dataset.settle)]?.sessionId ?? current);
    }
    function confirmReset(unlink: boolean) {
      show(`<h2>${unlink ? '対戦IDを解除 / UNLINK CURRENT ID?' : '大会をリセット / RESET TOURNAMENT?'}</h2>
        <p>端末の記録のみ変更します。 / ${unlink ? 'Keep completed rounds and unlink only this ID.' : 'Clear the tournament record in this browser.'} Save any session IDs first. This cannot cancel a race, refund a stake or delete gameplay keys.</p>
        <button class="primary" id="cup-confirm">確認 / CONFIRM</button>`);
      dialog.querySelector<HTMLButtonElement>('#cup-confirm')!.onclick = () => {
        dialog.close();
        save(unlink ? { ...cup, sessionId: undefined } : empty());
      };
    }
    if (locked) get('reset').onclick = () => confirmReset(false);
    if (current) get('forget').onclick = () => confirmReset(true);
  }
  render();
}
