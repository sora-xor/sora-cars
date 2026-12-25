import type { Deployment, EntryHint } from 'virtual:sora-cars-stock-entry';
import { stockRelease } from '../chain/stock-release';
import { TRACKS } from '../game/rules';
import { circuitCardMarkup } from './screen-art';
import './multiplayer.css';

const gridSizes = [2, 3, 4, 5, 6, 7, 8];
const mainnet = stockRelease.profile === 'minamoto';
const arrow = '<b class="race-arrow" aria-hidden="true">↗</b>';

export const raceForXorButton = `<button class="primary" data-action="lobby"><strong>対戦ロビーへ<small lang="en">RACE FOR XOR</small></strong>${arrow}</button>`;

function hostPanel(trackId: number, home: boolean): string {
  const track = TRACKS[trackId]!;
  return `<section class="circuit-picker host-panel" data-bilingual>
    <div class="host-art">${circuitCardMarkup(trackId)}
      <div class="host-caption">対戦を作成 <span lang="en">HOST A RACE</span></div>
    </div>
    <div class="host-form">
      ${home ? `<div class="circuit-name">
        <button data-action="track-prev" aria-label="Previous track">←</button>
        <div><h2>${track.japanese}<small lang="en">${track.name}</small></h2>
          <p>${track.location} · ${(track.length / 1_000_000).toFixed(1)} KM</p></div>
        <button data-action="track-next" aria-label="Next track">→</button>
      </div>
      <div class="track-dots">${TRACKS.map(t => `<button data-action="track-${t.id}" class="${t.id === trackId ? 'active' : ''}" aria-pressed="${t.id === trackId}" aria-label="Select ${t.name}"></button>`).join('')}</div>`
      : `<label>コース <small lang="en">CIRCUIT</small><select id="lobby-track">${TRACKS.map(t => `<option value="${t.id}" ${t.id === trackId ? 'selected' : ''}>${t.japanese} / ${t.name}</option>`).join('')}</select></label>`}
      <div class="host-terms">
        <label>参加人数 <small lang="en">DRIVERS</small><select id="grid-size">${gridSizes.map(n => `<option value="${n}">${n}人</option>`).join('')}</select></label>
        <label>1人あたり <small lang="en">STAKE</small><input id="stake" type="text" inputmode="decimal" maxlength="160" autocomplete="off"><span class="input-unit">XOR</span></label>
      </div>
      <button class="host-action" data-action="stock-open">条件を確認 <small lang="en">REVIEW RACE</small>${arrow}</button>
      <button class="cup-link" data-action="tournament">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
          <path d="M6 3h12v6a6 6 0 0 1-12 0zM6 5H2v2q0 5 5 5m11-7h4v2q0 5-5 5m-5 3v5m-5 1h10"/>
        </svg>
        <span>大会 <small lang="en">TOURNAMENT</small></span><b>1 → 2 → 4 XOR</b>
      </button>
    </div>
  </section>`;
}

export function multiplayerHome(trackId: number, fieldPicker: string): string {
  return `<div class="hero-copy" data-bilingual>
    <p class="eyebrow"><i class="grid-flag" aria-hidden="true"></i> オンライン対戦 <span lang="en">MULTIPLAYER · 2–8 DRIVERS</span></p>
    <h1 aria-label="SORA CARS"><span class="hero-glitch">SORA<span class="hero-glitch-layer hero-glitch-red" aria-hidden="true">SORA</span><span class="hero-glitch-layer hero-glitch-cyan" aria-hidden="true">SORA</span></span><br><em>CARS<span class="title-dot">®</span></em></h1>
    ${mainnet ? `<p class="hero-japanese">預けたXORを失うことがあります。<span class="english-subtitle" lang="en">${stockRelease.label} · You can lose your XOR stake.</span></p>
    <p class="hero-description">Minamotoメインネットでは実際のXORを使います。手数料は別途かかります。<span class="english-subtitle" lang="en">Races use real XOR. Network fees are separate.</span></p>`
    : `<p class="hero-japanese">XORをかけて、ライバルと勝負。</p>
    <p class="hero-description">ウォレットを接続して、テストネットのXORで対戦しよう。<span class="english-subtitle" lang="en">Connect your wallet and stake testnet XOR to race other drivers.</span></p>`}
    <div class="hero-actions">
      ${raceForXorButton}
      <button class="race-wallet" data-action="race-wallet">ウォレット接続<small lang="en">CONNECT WALLET</small></button>
    </div>
    <section class="solo-play">
      <h2>1人プレイ・ウォレット不要 <span lang="en">SOLO · NO WALLET</span></h2>
      <div class="solo-links">
        <button class="story-home-link" data-action="story">物語 <small lang="en">STORY MODE</small></button>
        <button id="start-btn" data-action="practice">無料練習 <small lang="en">FREE PRACTICE</small></button>
        <button class="street-entry" data-action="street-select">街道 <small lang="en">STREET RUNS</small></button>
      </div>
      ${fieldPicker}
    </section>
  </div>
  <div class="hero-side"><span lang="ja">次のカーブで、会おう。</span><b>JAPAN 1986</b></div>
  ${hostPanel(trackId, true)}`;
}

export function multiplayerLobby(trackId: number): string {
  return `<div class="workspace xor-lobby">
    <div class="lobby-layout">
      <section class="public-grid" data-bilingual>
        <p class="eyebrow"><i class="grid-flag" aria-hidden="true"></i> MULTIPLAYER / ${stockRelease.label}</p>
        <h1>XORをかけて対戦<small lang="en">RACE FOR XOR</small></h1>
        ${mainnet ? `<p class="entry-note"><strong>Minamotoメインネットでは、参加を承認すると実際のXORを預けます。</strong>預けたXORを失うことがあります。手数料は別途かかります。
          <small lang="en">Approving Join on Minamoto mainnet locks real XOR. You can lose your stake. Network fees are separate.</small></p>`
        : `<p class="entry-note">対戦ごとにQRコードでウォレットを接続。参加承認時にXORを預けます。手数料は別途かかります。
          <small lang="en">Pick a race and connect your wallet with its one-time QR code. Only approving Join locks your stake. Network fees are separate.</small></p>`}
        <div class="race-list-title"><h2>公開対戦 <small lang="en">PUBLIC RACES</small></h2>
          <button class="small-button" data-action="refresh">更新 <span lang="en">REFRESH ↻</span></button></div>
        <div id="stock-races" aria-live="polite"></div>
        <div class="grid-actions">
          <button class="primary" data-action="stock-match"><strong>自動マッチング<small lang="en">QUICK MATCH</small></strong>${arrow}</button>
          <button class="text-button" data-action="stock-entry">対戦IDで参加<small lang="en">JOIN BY ID →</small></button>
          <button class="text-button" data-action="stock-drive">参加済みの対戦<small lang="en">DRIVE →</small></button>
          <button class="text-button" data-action="stock-request">精算と賞金請求<small lang="en">SETTLE OR CLAIM →</small></button>
        </div>
      </section>
      ${hostPanel(trackId, false)}
    </div>
    <details class="portable-grid">
      <summary>その他の対戦 <span lang="en">PORTABLE · SCR1</span></summary>
      <div id="chain-status" class="network-notice"><span class="status-dot"></span><div><h3>CHECKING THE STARTING LIGHTS</h3><p>${mainnet ? 'Checking the separate portable race endpoint.' : 'Reading native race availability from Taira.'}</p></div></div>
      <div class="lobby-table">
        <div class="table-head"><span>RACE</span><span>CIRCUIT</span><span>DRIVERS</span><span>ENTRY STAKE</span></div>
        <div id="lobby-rows" class="empty-state"><p>Live races appear here when the network is ready.</p></div>
      </div>
      <div class="lobby-actions"><button class="small-button" data-action="refresh-portable">REFRESH ↻</button>
        <button class="small-button" data-action="create-race" disabled>SCR1 · CREATE A RACE ＋</button></div>
    </details>
  </div>`;
}

// Discovery never authorizes an entry. The dialog reads the session again and the
// wallet independently checks the actual race terms before approving a Join.
export async function loadStockRaces(container: HTMLElement, deployment: Deployment, signal: AbortSignal,
  join: (hint: EntryHint) => void, cursor?: string): Promise<void> {
  const current = () => !signal.aborted && container.isConnected;
  if (!current()) return;
  const message = (ja: string, en: string) => {
    container.innerHTML = `<p class="grid-message">${ja}<small lang="en">${en}</small></p>`;
  };
  message('公開対戦を検索中…', mainnet ? 'Looking for races on Minamoto…' : 'Looking for races on Taira…');
  container.scrollTop = 0;
  try {
    const { available, entryHints } = await import('virtual:sora-cars-stock-entry');
    if (!current()) return;
    if (!available) {
      message('このビルドでは対戦受付を利用できません。', 'Stock racing requires the matching Iroha browser SDK.');
      return;
    }
    const { items, nextCursor } = await entryHints(deployment, 'list', signal, cursor);
    if (!current()) return;
    const open = items.filter(item => item.count === undefined || item.count !== item.capacity);
    container.replaceChildren();
    for (const item of open) {
      const track = item.track === undefined ? undefined : TRACKS[item.track];
      const row = document.createElement('button');
      row.className = 'stock-row';
      row.innerHTML = `<strong>${track?.japanese ?? '対戦'}<small lang="en">${track?.name ?? 'Stock'} · ${item.sessionId.slice(5, 13)}…</small></strong>
        <span>${item.count ?? '–'} / ${item.capacity ?? '–'}<small>人 / DRIVERS</small></span>
        <strong class="listed-stake"><span></span> XOR<small>参加 / JOIN ↗</small></strong>`;
      row.querySelector('.listed-stake span')!.textContent = item.stake;
      row.addEventListener('click', () => {
        if (current() && container.contains(row)) join(item);
      });
      container.append(row);
    }
    if (open.length) {
      container.insertAdjacentHTML('beforeend', '<p class="race-caution">未確認の一覧です。ウォレットで条件を照合してください。<small lang="en">Unverified listings. Check the full ID and stake in your wallet.</small></p>');
    } else if (nextCursor) {
      message('このページには募集中の対戦がありません。', 'No open races on this page. Try the next page or join by ID.');
    } else {
      message('募集中の対戦は見つかりませんでした。', 'No open races found. Host a race or join by ID.');
    }
    if (nextCursor) {
      const next = document.createElement('button');
      next.type = 'button';
      next.className = 'small-button';
      next.id = 'stock-next';
      next.innerHTML = '次のページ <span lang="en">NEXT PAGE →</span>';
      next.onclick = () => {
        if (!current() || !container.contains(next)) return;
        void loadStockRaces(container, deployment, signal, join, nextCursor);
      };
      container.append(next);
    }
  } catch {
    if (current()) message('一覧を取得できません。更新するか対戦IDで参加してください。', 'Couldn’t load races. Try refreshing or join by ID.');
  }
}
