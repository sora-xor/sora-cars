import { CHAPTERS, CREW, type Bilingual } from '../game/story';
import {
  AUDIENCES, PRACTICE_FIELDS, TECH_BRANCHES, TECH_NODES, buildValue, buyPart, fitPart, fittedParts, forkSibling, garageTune, missingRequirements, partState, practiceField, projectParts,
  techNode, tuneFor, type FieldId, type GarageSave, type PartState, type TechNode,
} from '../game/garage-tech';
import { CAR_STATS, RACE_GAINS, effectLines, partChips, raceGainText } from '../game/part-effects';
import { TRACKS } from '../game/rules';
import { pickGain, pitBriefing, setupSheet, type PitBriefing, type PitRival, type WindLevel } from '../game/story-pit';
import { PartViewer } from './part-viewer';
import type { CarTune } from '../game/tuned-engine';

const esc = (v: unknown) => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const both = (text: Bilingual) => `${esc(text.ja)}<small lang="en">${esc(text.en)}</small>`;
export const yen = (amount: number) => `¥${amount.toLocaleString('ja-JP')}`;
const TIERS = ['', 'I', 'II', 'III', 'IV'];
const crewName = (id: string) => { const member = CREW.find(crew => crew.id === id)!; return { ja: member.name.ja.replace(/（.*?）/, ''), en: member.name.en }; };

/** Stock fills 30% of each stat bar and a finished build 100%; a trade-off can dip below stock. */
const statFill = (value: number) => Math.max(4, Math.min(100, 30 + Math.round(value * 70)));
/** A part's effects at a glance: arrows per car stat, the mechanics it adds, and its trade-offs in red. */
function effectChips(id: string): string {
  return `<span class="effect-chips">${partChips(id).map(chip => {
    const kind = chip.level > 0 ? 'up' : chip.level < 0 ? 'down' : 'special', arrows = (chip.level > 0 ? '▲' : '▼').repeat(Math.abs(chip.level));
    const spoken = chip.level ? `<span class="visually-hidden">${chip.level > 0 ? '+' : '−'}${Math.abs(chip.level)}</span>` : '';
    return `<span class="effect-chip ${kind}"><b>${esc(chip.label.ja)}${arrows ? `<i aria-hidden="true">${arrows}</i>` : ''}${spoken}</b><small lang="en">${esc(chip.label.en)}</small></span>`;
  }).join('')}</span>`;
}
const STATE_LABEL: Readonly<Record<PartState, Bilingual>> = {
  fitted: { ja: '装着中', en: 'FITTED' }, stored: { ja: '保管中', en: 'IN STORAGE' }, available: { ja: '購入できる', en: 'AVAILABLE' },
  short: { ja: '賞金が足りない', en: 'SAVE UP' }, locked: { ja: '未解放', en: 'LOCKED' },
};
/** By track id: the city each course runs through, and its character on its real road (local races take the real
 * roads' bends; `Track.difficulty` describes RaceV1's, which live races keep). */
const COURSE_CITY: readonly Bilingual[] = [{ ja: '箱根', en: 'HAKONE' }, { ja: '横浜', en: 'YOKOHAMA' }, { ja: '日光', en: 'NIKKO' }];
const COURSE_CHARACTER: readonly Bilingual[] = [{ ja: '途切れないカーブとヘアピン', en: 'ENDLESS BENDS & A HAIRPIN' },
  { ja: '直線と直角コーナー', en: 'STRAIGHTS & SQUARE CORNERS' }, { ja: '長い直線、そして山道', en: 'A LONG STRAIGHT, THEN THE CLIMB' }];
const WIND: Readonly<Record<WindLevel, Bilingual>> = { light: { ja: '横風 弱', en: 'LIGHT CROSSWIND' }, gusty: { ja: '横風 中', en: 'GUSTY CROSSWIND' }, strong: { ja: '横風 強', en: 'STRONG CROSSWIND' } };
const STYLE: Readonly<Record<string, Bilingual>> = { power: { ja: 'パワー仕様', en: 'POWER BUILD' }, boost: { ja: 'ブースト仕様', en: 'BOOST BUILD' }, tough: { ja: '頑丈仕様', en: 'TOUGH BUILD' } };
/** "For Hakone": the course a setup option is built for. */
const roadTag = (node: TechNode) => node.road === undefined ? '' : `<span class="tech-road">${esc(COURSE_CITY[node.road]!.ja)}向き<small lang="en">FOR ${esc(COURSE_CITY[node.road]!.en)}</small></span>`;
/** Seconds a race on one course, signed: a setup option can lose time away from its road. */
const seconds = (value: number) => `${value < 0 ? '−' : ''}${Math.abs(value).toFixed(1)}`;
/** Everything but the goal: a garage without one. */
const withoutGoal = (save: GarageSave): GarageSave => { const { goal: _goal, ...rest } = save; return rest; };
const partNames = (parts: readonly TechNode[], joiner: Bilingual) => ({ ja: parts.map(part => part.name.ja).join(joiner.ja), en: parts.map(part => part.name.en).join(joiner.en) });

/** The car's stat bars, with the selected part previewed as a green gain or a striped red loss. */
function statBars(tune: CarTune, preview?: CarTune): string {
  return `<dl class="tech-stats">${CAR_STATS.map(stat => {
    const now = statFill(stat.value(tune)), next = preview ? statFill(stat.value(preview)) : now;
    return `<div><dt>${both(stat.label)}</dt><dd><span class="tech-bar${next < now ? ' is-loss' : ''}" style="--high:${Math.max(now, next)}%;--low:${Math.min(now, next)}%"><i></i><i></i></span><small>${esc(stat.reading(preview ?? tune))}</small></dd></div>`;
  }).join('')}</dl>${specials(preview ?? tune)}`;
}
function specials(tune: CarTune): string {
  const tags = [
    tune.driftCharge && { ja: `ドリフト充電 ${tune.driftCharge}`, en: 'DRIFT CHARGE' },
    tune.draft && { ja: 'スリップストリーム', en: 'SLIPSTREAM' },
    tune.boostKick && { ja: 'ブーストの一押し', en: 'BOOST KICK' },
  ].filter(Boolean) as Bilingual[];
  return tags.length ? `<p class="tech-specials">${tags.map(tag => `<span>${both(tag)}</span>`).join('')}</p>` : '';
}
/** The compact build line beside the showroom car; the full stats live on the tech tree page. */
export function garageSummary(save: GarageSave): string {
  const fitted = fittedParts(save).length;
  const build = save.stock ? { ja: '全車ノーマルで走行中', en: 'RACING EQUAL CARS' } : fitted ? { ja: `${fitted}個の部品を装着`, en: `${fitted} PART${fitted === 1 ? '' : 'S'} FITTED` } : { ja: 'まだノーマル', en: 'STILL STOCK' };
  return `<section class="tech-summary"><div class="tech-summary-head"><span>${both({ ja: '賞金', en: 'PRIZE MONEY' })}</span><b>${yen(save.money)}</b></div><button class="garage-shop-link tech-buy" data-action="tuning">部品を買う・整備ノート <small lang="en">BUY PARTS · TECH TREE →</small></button><p class="tech-summary-build">${both(build)}</p></section>`;
}

interface TechHost {
  screen: HTMLElement; active: () => boolean; notify: (message: string) => void;
  save: () => GarageSave; commit: (save: GarageSave) => void;
  field: () => FieldId; setField: (field: FieldId) => void;
  /** The story chapter this visit prepares for, or null for the garage's own page. */
  chapter: () => number | null;
}
/** A spinning 3D part; `hero` is the detail panel's turntable. */
const partArt = (id: string, kind: 'icon' | 'hero', label = '') =>
  `<canvas class="part-art" data-part-art="${kind}" data-part="${id}"${label ? ` role="img" aria-label="${esc(label)}"` : ' aria-hidden="true"'}></canvas>`;
/** The buy button for a part on offer. A fork option bought while the other option is fitted goes into storage
 * (`buyPart`), so the button says so. */
function buyButton(save: GarageSave, node: TechNode): string {
  const label = node.fork && save.setup[node.fork]
    ? { ja: `購入して保管 ${yen(node.cost)}`, en: `BUY & STORE ${yen(node.cost)}` }
    : { ja: `購入して装着 ${yen(node.cost)}`, en: `BUY & FIT ${yen(node.cost)}` };
  return `<button class="primary" data-tech="buy:${node.id}">${both(label)}</button>`;
}

export class TechGarage {
  #host: TechHost;
  #selected = TECH_NODES[0]!.id;
  /** The part just fitted, bought into the car or swapped in, stamped once on the next render. A part bought into
   * storage gets no stamp. */
  #fitted: string | null = null;
  readonly #art: PartViewer;
  constructor(host: TechHost) {
    this.#host = host;
    this.#art = new PartViewer(() => host.active());
    document.querySelector('#app')!.addEventListener('click', event => {
      const target = (event.target as HTMLElement).closest<HTMLElement>('[data-tech]');
      if (target && !target.hasAttribute('disabled') && this.#host.active()) {
        try { this.action(target.dataset.tech!); } catch (error) { host.notify(error instanceof Error ? error.message : String(error)); }
      }
    });
  }
  get state() {
    const save = this.#host.save(), chapter = this.#host.chapter(), pit = chapter === null ? null : pitBriefing(chapter, save);
    return { selected: this.#selected, money: save.money, owned: [...save.owned], fitted: fittedParts(save), stock: save.stock, fields: [...save.fields], field: this.#host.field(), pit: pit && { chapter, pick: pit.pick?.id ?? null, rivals: pit.rivals.map(rival => ({ name: rival.name.en, value: rival.value })) } };
  }
  /** Open the detail panel on a part, such as the crew's pick for the next race. */
  select(id: string | undefined): void { if (id && techNode(id)) this.#selected = id; }
  action(action: string): void {
    const [kind, id] = action.split(':') as [string, string | undefined];
    const save = this.#host.save();
    if ((kind === 'select' || kind === 'show') && id && techNode(id)) this.#selected = id;
    else if ((kind === 'buy' || kind === 'buyfit') && id) {
      // In the pre-race garage a setup option bought for tonight's road goes straight onto the car.
      let next = buyPart(save, id);
      if (kind === 'buyfit' && partState(next, id) === 'stored') next = fitPart(next, id);
      if (next.goal === id) next = withoutGoal(next);
      const name = techNode(id)!.name, fitted = partState(next, id) === 'fitted';
      this.#host.commit(next);
      this.#selected = id;
      if (fitted) this.#fitted = id;
      this.#host.notify(fitted ? `${name.ja}を装着しました。 / ${name.en} fitted.` : `${name.ja}を保管しました。 / ${name.en} stored.`);
    } else if (kind === 'fit' && id) { this.#host.commit(fitPart(save, id)); this.#selected = this.#fitted = id; }
    else if (kind === 'goal' && id && techNode(id) && !save.owned.includes(id)) this.#host.commit(save.goal === id ? withoutGoal(save) : { ...save, goal: id });
    else if (kind === 'stock') this.#host.commit({ ...save, stock: !save.stock });
    else if (kind === 'field' && id && save.fields.includes(id as FieldId)) this.#host.setField(id as FieldId);
    else return;
    this.render();
    if (this.#fitted) { this.#art.celebrate(this.#fitted); this.#fitted = null; }
    if (kind === 'show') this.#host.screen.querySelector('.tech-part-detail')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  render(): void {
    if (!this.#host.active()) return;
    const save = this.#host.save(), tune = garageTune(save), node = techNode(this.#selected)!, state = partState(save, node.id);
    const chapter = this.#host.chapter(), pit = chapter === null ? null : pitBriefing(chapter, save);
    const scroll = this.#host.screen.querySelector('.tech-garage')?.scrollTop ?? 0;
    // The car with the selected part fitted: bought, or swapped in from storage (owned once, never twice).
    const preview = state === 'fitted' || save.stock ? undefined : garageTune({ ...save, owned: [...new Set([...save.owned, node.id])], setup: node.fork ? { ...save.setup, [node.fork]: node.id } : save.setup });
    // Every part still to buy on the way to the selected one, both options marked where either will do.
    const needed = new Set([...projectParts(save, node.id), ...missingRequirements(save, node.id).any].map(part => part.id).filter(id => id !== node.id));
    this.#host.screen.innerHTML = `<div class="tech-garage workspace${pit ? ' tech-pit' : ''}">${pit ? this.#pitHeading(save, pit) : `<div class="section-heading"><div><p class="eyebrow">SORA GARAGE / 整備ノート</p><h1>みんなで仕上げる一台。<small class="english-subtitle" lang="en">BUILD IT TOGETHER.</small></h1></div><div class="tech-heading-tools"><p class="tech-wallet"><span>${both({ ja: '賞金', en: 'PRIZE MONEY' })}</span><b>${yen(save.money)}</b></p><button class="small-button" data-action="garage">${both({ ja: '愛車へ戻る', en: 'BACK TO THE CAR' })}</button></div></div>
      <p class="tech-intro">練習と物語の賞金で、仲間と部品を組もう。どの枝にも得意な走り方がある。<span lang="en">Spend prize money from practice and story races on parts. Every branch suits a different way of driving.</span></p>`}
      <div class="tech-layout"><section class="tech-tree" aria-label="Tech tree / 技術ツリー"><div class="tech-tiers" aria-hidden="true"><span></span>${[1, 2, 3, 4].map(tier => `<span>${TIERS[tier]}</span>`).join('')}</div>${TECH_BRANCHES.map(branch => {
        const crew = CREW.find(member => member.id === branch.crew)!, parts = TECH_NODES.filter(part => part.branch === branch.id);
        const tipped = pit?.tip.branches.includes(branch.id);
        return `<div class="tech-branch${tipped ? ' is-tip' : ''}" data-branch="${branch.id}"><header><h2>${both(branch.name)}</h2><p>${esc(crew.name.ja.replace(/（.*?）/, ''))}<small lang="en">${esc(crew.name.en)}</small></p>${tipped ? `<p class="tech-tip-mark">${both({ ja: '今夜のおすすめ', en: 'TONIGHT’S BRANCH' })}</p>` : ''}</header>${[1, 2, 3, 4].map(tier => {
          const cards = parts.filter(part => part.tier === tier).map(part => this.#card(save, part, pit, needed));
          return cards.length > 1 ? `<div class="tech-fork">${cards.join('<span class="tech-or">または<small lang="en">OR</small></span>')}</div>` : cards[0];
        }).join('')}</div>`;
      }).join('')}</section>
      <aside class="tech-side">${this.#detail(save, node, state, pit)}${pit ? '' : this.#goal(save)}<section class="tech-car"><h3>${both({ ja: '今の愛車', en: 'YOUR CAR' })}</h3>${statBars(tune, preview)}<button class="tech-toggle" data-tech="stock" aria-pressed="${save.stock}"><span>${both({ ja: '全車ノーマルで走る', en: 'EQUAL CARS' })}</span><b>${save.stock ? 'ON' : 'OFF'}</b></button><p class="fine-print">${both({ ja: 'オンにすると練習と物語は、全員ノーマル車のレースになります。', en: 'On: practice and story race everyone in stock cars.' })}</p></section>
      ${pit ? this.#grid(save, pit) : `<section class="tech-fields"><h3>${both({ ja: '練習の相手', en: 'PRACTICE FIELD' })}</h3>${PRACTICE_FIELDS.map((field, index) => {
        const open = save.fields.includes(field.id), chosen = this.#host.field() === field.id;
        return `<button class="tech-field ${chosen ? 'chosen' : ''}" data-tech="field:${field.id}" aria-pressed="${chosen}" ${open && !save.stock ? '' : 'disabled'}><span>${both(field.name)}</span><em>×${(field.prize / 100).toFixed(1)}</em><small>${open ? field.budget ? both({ ja: `相手の車 約${yen(field.budget)}`, en: `RIVAL BUILDS ~${yen(field.budget)}` }) : both({ ja: '相手はノーマル車', en: 'STOCK RIVALS' }) : both({ ja: `${practiceField(PRACTICE_FIELDS[index - 1]!.id).name.ja}で3位以内`, en: `PODIUM IN ${PRACTICE_FIELDS[index - 1]!.name.en}` })}</small></button>`;
      }).join('')}</section>`}</aside></div>
      <p class="fine-print tech-fine">${both({ ja: 'XORをかけた対戦と東京ストリートは、いつも全員同じ性能の車です。部品はこの端末の練習と物語だけに効きます。', en: 'Live XOR races and the Tokyo street run always use equal cars. Parts only change practice and story races on this device.' })}</p></div>`;
    const page = this.#host.screen.querySelector<HTMLElement>('.tech-garage'); if (page) page.scrollTop = scroll;
    this.#art.attach(this.#host.screen);
  }
  #card(save: GarageSave, part: TechNode, pit: PitBriefing | null, needed: ReadonlySet<string>): string {
    const state = partState(save, part.id), selected = part.id === this.#selected, goal = save.goal === part.id;
    // A locked part keeps its price in view: the bill matters as much as the lock.
    const status = state === 'available' || state === 'short' ? yen(part.cost) : state === 'locked' ? `${STATE_LABEL.locked.ja} · ${yen(part.cost)}` : STATE_LABEL[state].ja;
    // Against the fitted option when this one would replace it; no number where the two serve different drivers.
    const sibling = forkSibling(part.id), swap = state !== 'fitted' && !!sibling && partState(save, sibling.id) === 'fitted';
    const tonight = pit && !save.stock ? swap ? pickGain(save, part, pit.trackId) : RACE_GAINS[part.id]![pit.trackId]! : null;
    const flags = [part.id === pit?.pick?.id ? `<span class="tech-pick">${both({ ja: 'おすすめ', en: 'PICK' })}</span>` : '', goal ? `<span class="tech-goal-flag">${both({ ja: '目標', en: 'GOAL' })}</span>` : '', needed.has(part.id) ? `<span class="tech-needed">${both({ ja: '必要', en: 'NEEDED' })}</span>` : ''].join('');
    return `<button class="tech-part is-${state} ${selected ? 'selected' : ''}${needed.has(part.id) ? ' is-needed' : ''}" data-tech="select:${part.id}" aria-pressed="${selected}">${flags ? `<span class="tech-flags">${flags}</span>` : ''}${partArt(part.id, 'icon')}<span class="tech-tier">${TIERS[part.tier]}${roadTag(part)}</span><strong>${both(part.name)}</strong>${effectChips(part.id)}${tonight === null ? '' : `<span class="tech-tonight${tonight < 0 ? ' is-loss' : ''}">${swap ? '付け替えると' : ''}今夜 ${esc(raceGainText(tonight).ja)}<small lang="en">${swap ? 'SWAPPED IN: ' : ''}${esc(raceGainText(tonight).en)} TONIGHT</small></span>`}<span class="tech-status">${esc(status)}</span></button>`;
  }
  #detail(save: GarageSave, node: TechNode, state: PartState, pit: PitBriefing | null): string {
    const missing = missingRequirements(save, node.id), crew = CREW.find(member => member.id === TECH_BRANCHES.find(b => b.id === node.branch)!.crew)!;
    // Any one of a capstone's setup options will do, so the lock names both.
    const requires = [...missing.all.map(part => part.name), ...missing.any.length ? [partNames(missing.any, { ja: ' か ', en: ' OR ' })] : []];
    const action = state === 'available' ? buyButton(save, node)
      : state === 'short' ? `<button class="primary" disabled>${both({ ja: `あと${yen(node.cost - save.money)}`, en: `NEED ${yen(node.cost - save.money)} MORE` })}</button>`
      : state === 'stored' ? `<button class="primary" data-tech="fit:${node.id}">${both({ ja: 'こちらに付け替える（無料）', en: 'SWAP THIS IN · FREE' })}</button>`
      : state === 'fitted' ? `<p class="tech-fitted">${both({ ja: node.fork ? '装着中 · もう一方も持てば、道ごとに付け替えられる' : '装着中', en: node.fork ? 'FITTED · OWN THE OTHER OPTION TOO TO RE-FIT FOR EACH ROAD' : 'FITTED' })}</p>`
      : `<p class="tech-locked">${both({ ja: `必要な部品: ${requires.map(name => name.ja).join('、')}`, en: `REQUIRES ${requires.map(name => name.en).join(', ')}` })}</p>`;
    const goal = state === 'fitted' || state === 'stored' ? '' : `<button class="tech-goal-button" data-tech="goal:${node.id}" aria-pressed="${save.goal === node.id}">${both(save.goal === node.id ? { ja: '目標を外す', en: 'CLEAR THE GOAL' } : { ja: 'これを目標にする', en: 'SAVE UP FOR THIS' })}</button>`;
    const stage = `<div class="part-stage is-${state}">${partArt(node.id, 'hero', `${node.name.ja} / ${node.name.en}`)}${this.#fitted === node.id ? `<p class="part-stamp">${both({ ja: '装着！', en: 'FITTED!' })}</p>` : ''}<p class="part-stage-hint">${both({ ja: 'ドラッグで回す', en: 'DRAG TO SPIN' })}</p></div>`;
    const pickNote = pit?.pick?.id === node.id ? `<p class="tech-pick-note">${both({ ja: `${crewName(pit.tip.crew).ja}のおすすめ：${TRACKS[pit.trackId]!.japanese}の作戦の次の一手`, en: `${crewName(pit.tip.crew).en.split(' ')[0]}’s pick: the next step of the crew’s plan for ${COURSE_CITY[pit.trackId]!.en.toLowerCase().replace(/^./, c => c.toUpperCase())}` })}</p>` : '';
    return `<section class="tech-part-detail">${stage}<p class="eyebrow">${esc(TECH_BRANCHES.find(b => b.id === node.branch)!.name.en)} · ${TIERS[node.tier]} · ${esc(crew.name.en)}</p><h2>${both(node.name)}</h2>${roadTag(node)}<p class="tech-note-long">${esc(node.note.ja)}<span lang="en">${esc(node.note.en)}</span></p>${effectChips(node.id)}${this.#gains(node, pit?.trackId)}${this.#changes(save, node, state)}${state === 'locked' || state === 'short' ? this.#bill(save, node) : ''}${pickNote}${action}${goal}</section>`;
  }
  /** The race time the part was measured to save on each course, tonight's course marked. A setup option can cost time
   * away from its own road: those read in red, below zero. */
  #gains(node: TechNode, tonight?: number): string {
    const gains = RACE_GAINS[node.id] ?? [0, 0, 0], sibling = forkSibling(node.id);
    const versus = sibling ? `<p class="tech-gains-versus">${both({ ja: `もう一方（${sibling.name.ja}）: ${COURSE_CITY.map((city, track) => `${city.ja} ${seconds(RACE_GAINS[sibling.id]![track]!)}`).join(' · ')}`, en: `THE OTHER OPTION (${sibling.name.en}): ${COURSE_CITY.map((city, track) => `${city.en} ${seconds(RACE_GAINS[sibling.id]![track]!)}`).join(' · ')}` })}</p>` : '';
    return `<div class="tech-gains"><p>${both({ ja: `1レースで縮まる秒数（${AUDIENCES[node.bestFor].ja}）`, en: `SECONDS SAVED A RACE · FOR ${AUDIENCES[node.bestFor].en}` })}</p><ol>${COURSE_CITY.map((city, track) => `<li class="${track === tonight ? 'is-tonight' : ''}${(gains[track] ?? 0) < 0 ? ' is-loss' : ''}"><span>${both(city)}</span><b>${seconds(gains[track] ?? 0)}</b></li>`).join('')}</ol>${versus}<p class="tech-gains-note">${both({ ja: 'シミュレーションの平均。マイナスは遅くなる。走り方で変わる。', en: 'Simulated average; below zero is slower. Your driving changes it.' })}</p></div>`;
  }
  /** The whole bill to reach a part from this garage: every missing step, in order. */
  #bill(save: GarageSave, node: TechNode): string {
    const steps = projectParts(save, node.id), total = buildValue(steps.map(step => step.id));
    if (steps.length < 2) return '';
    return `<div class="tech-bill"><p>${both({ ja: `ここまでの道のり：${steps.length}個・${yen(total)}`, en: `THE WHOLE PROJECT: ${steps.length} PARTS · ${yen(total)}` })}</p><ol>${steps.map(step => `<li><span>${both(step.name)}</span><b>${yen(step.cost)}</b></li>`).join('')}</ol></div>`;
  }
  /** The part the player is saving for: what is left to buy, and how far the prize money goes. */
  #goal(save: GarageSave): string {
    if (!save.goal || save.stock) return '';
    const node = techNode(save.goal)!, steps = projectParts(save, node.id), total = buildValue(steps.map(step => step.id)), next = steps[0];
    if (!next) return '';
    const share = Math.min(100, Math.round(save.money / Math.max(1, total) * 100)), nextState = partState(save, next.id);
    const button = nextState === 'available' ? `<button class="primary" data-tech="buy:${next.id}">${both({ ja: `次の一歩：${next.name.ja}を買う ${yen(next.cost)}`, en: `NEXT STEP: BUY ${next.name.en} ${yen(next.cost)}` })}</button>`
      : `<p class="tech-goal-next">${both({ ja: `次の一歩：${next.name.ja}（あと${yen(Math.max(0, next.cost - save.money))}）`, en: `NEXT STEP: ${next.name.en} (${yen(Math.max(0, next.cost - save.money))} TO GO)` })}</p>`;
    return `<section class="tech-goal"><h3>${both({ ja: '目標', en: 'SAVING FOR' })}</h3><button class="tech-goal-name" data-tech="select:${node.id}">${partArt(node.id, 'icon')}<b>${both(node.name)}</b></button><p class="tech-goal-sum">${both({ ja: `残り${steps.length}個・${yen(total)}`, en: `${steps.length} PART${steps.length === 1 ? '' : 'S'} TO GO · ${yen(total)}` })}</p><span class="tech-bar tech-goal-bar" style="--high:${share}%;--low:${share}%" role="img" aria-label="${share}%"><i></i><i></i></span>${button}</section>`;
  }
  /** What the part changes on the player's own car, in km/h, seconds and percent. */
  #changes(save: GarageSave, node: TechNode, state: PartState): string {
    const fitted = fittedParts(save), current = tuneFor(fitted);
    const lines = state === 'fitted'
      ? effectLines(tuneFor(fitted.filter(id => id !== node.id)), current)
      : effectLines(current, tuneFor(fittedParts({ ...save, owned: [...new Set([...save.owned, node.id])], setup: node.fork ? { ...save.setup, [node.fork]: node.id } : save.setup })));
    const columns = state === 'fitted' ? { ja: '外すと → 今', en: 'WITHOUT → NOW' } : { ja: '今 → 装着後', en: 'NOW → WITH IT' };
    return `<div class="tech-effects"><p class="tech-effects-head"><span>${both({ ja: 'あなたの車では', en: 'ON YOUR CAR' })}</span><span>${both(columns)}</span></p><ul>${lines.map(line => `<li class="${line.better ? 'gain' : 'cost'}"><span>${both(line.label)}<em>${esc(line.hint.ja)}<small lang="en">${esc(line.hint.en)}</small></em></span><b>${esc(line.before)} → <strong>${esc(line.after)}</strong></b></li>`).join('')}</ul></div>`;
  }
  /** Tonight's race between the chapter's cutscenes and its start: course, weather, goal and a crew tip. */
  #pitHeading(save: GarageSave, pit: PitBriefing): string {
    const { chapter, conditions: c, tip, pick } = pit, track = TRACKS[pit.trackId]!, crew = CREW.find(member => member.id === tip.crew)!, name = crewName(tip.crew);
    return `<div class="section-heading"><div><p class="eyebrow">CH. ${String(CHAPTERS.indexOf(chapter) + 1).padStart(2, '0')} · 出走前の整備 / PRE-RACE GARAGE</p><h1>${esc(chapter.title.ja)}<small class="english-subtitle" lang="en">${esc(chapter.title.en)}</small></h1></div><div class="tech-heading-tools"><p class="tech-wallet"><span>${both({ ja: '賞金', en: 'PRIZE MONEY' })}</span><b>${yen(save.money)}</b></p><button class="primary pit-go" data-action="pit-go">出走する <small lang="en">START THE RACE ↗</small></button></div></div>
      <section class="pit-brief" aria-label="今夜のレース / Tonight’s race"><dl>
        <div><dt>${both({ ja: 'コース', en: 'COURSE' })}</dt><dd>${esc(track.japanese)} · ${esc(COURSE_CHARACTER[track.id]?.ja ?? '')}<small lang="en">${esc(track.name)} · ${esc(COURSE_CHARACTER[track.id]?.en ?? track.difficulty)}</small></dd></div>
        <div><dt>${both({ ja: '天候', en: 'WEATHER' })}</dt><dd>雨 ${c.rain}% · ${esc(WIND[c.wind].ja)}<small lang="en">RAIN ${c.rain}% OF THE RACE · ${esc(WIND[c.wind].en)}</small></dd></div>
        <div><dt>${both({ ja: 'コース脇', en: 'ROADSIDE' })}</dt><dd>木${c.trees} · 看板${c.signs} · 油膜${c.oil}<small lang="en">${c.trees} TREES · ${c.signs} SIGNS · ${c.oil} OIL SLICKS A LAP</small></dd></div>
        <div><dt>${both({ ja: '目標', en: 'OBJECTIVE' })}</dt><dd>${both(pit.objective)}</dd></div>
      </dl><figure class="pit-tip" style="--crew-color:${crew.color}"><figcaption>${esc(name.ja)}<small lang="en">${esc(name.en)}</small></figcaption><blockquote><p>「${esc(tip.line.ja)}」</p><p lang="en">“${esc(tip.line.en)}”</p></blockquote>${pick ? this.#pitPick(save, pick, pit.trackId) : `<p class="pit-pick-done">${both({ ja: 'このコースのおすすめは全部そろった。', en: 'Every part the crew suggests for this course is fitted.' })}</p>`}</figure></section>${this.#setup(save, pit.trackId)}`;
  }
  /** Tonight's setup: each fork's two options with what they save on this road, swapped or bought-and-fitted in one
   * press. Owning both options of a fork is what makes re-fitting for each road worth it. */
  #setup(save: GarageSave, track: number): string {
    const city = COURSE_CITY[track]!, head = `<h3>${both({ ja: `今夜のセッティング（${city.ja}）`, en: `TONIGHT’S SETUP · ${city.en}` })}</h3>`;
    if (save.stock) return `<section class="pit-setup">${head}<p class="pit-setup-note">${both({ ja: '全車ノーマル：今夜は部品の差が出ない。', en: 'Equal cars: no part changes tonight’s race.' })}</p></section>`;
    const sheet = setupSheet(save, track).filter(choice => choice.options.some(option => option.state !== 'locked'));
    if (!sheet.length) return `<section class="pit-setup">${head}<p class="pit-setup-note">${both({ ja: 'III段の部品は二択。両方そろえれば、道ごとに無料で付け替えられる。', en: 'Every tier III part comes in two versions. Own both and re-fit for each road for free.' })}</p></section>`;
    const rows = sheet.map(choice => `<li><p class="pit-setup-branch">${both(TECH_BRANCHES.find(branch => branch.id === choice.options[0]!.node.branch)!.name)}</p><div>${choice.options.map(({ node, state, tonight }) => {
      const best = choice.best === node.id && Math.abs(tonight - Math.min(...choice.options.map(option => option.tonight))) >= 0.3;
      // Options measured for different drivers say whose seconds they are instead of competing.
      const whose = choice.best === null ? `<p class="pit-option-best is-audience">${both(AUDIENCES[node.bestFor])}</p>` : '';
      const action = state === 'fitted' ? `<span class="pit-setup-state">${both({ ja: '装着中', en: 'FITTED' })}</span>`
        : state === 'stored' ? `<button class="small-button" data-tech="fit:${node.id}">${both({ ja: '付け替える（無料）', en: 'SWAP IN · FREE' })}</button>`
        : state === 'available' ? `<button class="small-button" data-tech="buyfit:${node.id}">${both({ ja: `買って付ける ${yen(node.cost)}`, en: `BUY & FIT ${yen(node.cost)}` })}</button>`
        : state === 'short' ? `<span class="pit-setup-state">${both({ ja: `あと${yen(node.cost - save.money)}`, en: `${yen(node.cost - save.money)} SHORT` })}</span>`
        : `<span class="pit-setup-state">${both({ ja: '未解放', en: 'LOCKED' })}</span>`;
      return `<div class="pit-option is-${state}${best ? ' is-best' : ''}"><button class="pit-option-name" data-tech="show:${node.id}">${partArt(node.id, 'icon')}<b>${both(node.name)}</b>${roadTag(node)}</button><p class="pit-option-time${tonight < 0 ? ' is-loss' : ''}">${seconds(tonight)}<small>秒<span lang="en">S</span></small></p>${best ? `<p class="pit-option-best">${both({ ja: '今夜はこちら', en: 'BEST TONIGHT' })}</p>` : whose}${action}</div>`;
    }).join('<span class="tech-or">または<small lang="en">OR</small></span>')}</div></li>`);
    return `<section class="pit-setup">${head}<ul>${rows.join('')}</ul><p class="fine-print">${both({ ja: '1レースで縮まる秒数（シミュレーションの平均）。マイナスは遅くなる。持っている二択は無料で付け替えられる。', en: 'Seconds saved a race (simulated average); below zero is slower. Swapping between options you own is free.' })}</p></section>`;
  }
  /** The crew's next part for this course, buyable without leaving the briefing. */
  #pitPick(save: GarageSave, pick: TechNode, track: number): string {
    const state = partState(save, pick.id), sibling = forkSibling(pick.id), swapping = sibling && partState(save, sibling.id) === 'fitted';
    // The crew's pick goes straight onto the car, a setup option included: it is tonight's road's option.
    const buy = state === 'stored'
      ? `<button class="primary" data-tech="fit:${pick.id}">${both({ ja: '付け替える（無料）', en: 'SWAP IT IN · FREE' })}</button>`
      : state === 'available'
        ? `<button class="primary" data-tech="buyfit:${pick.id}">${both({ ja: `購入して装着 ${yen(pick.cost)}`, en: `BUY & FIT ${yen(pick.cost)}` })}</button>`
        : `<button class="primary" disabled>${both({ ja: `あと${yen(pick.cost - save.money)}`, en: `NEED ${yen(pick.cost - save.money)} MORE` })}</button>`;
    const gain = pickGain(save, pick, track), text = gain === null ? null : raceGainText(gain);
    const line = save.stock ? { ja: '全車ノーマル：今夜は部品の差が出ない', en: 'EQUAL CARS: NO PART CHANGES TONIGHT’S RACE' }
      : !text ? { ja: `${sibling!.name.ja}とは向く走り方が違う：${AUDIENCES[pick.bestFor].ja}`, en: `A DIFFERENT DRIVER’S PART FROM THE ${sibling!.name.en}: FOR ${AUDIENCES[pick.bestFor].en}` }
      : Math.abs(gain!) < 0.05 ? { ja: swapping ? `${sibling.name.ja}と今夜は差がほぼない` : '今夜のコースでは差がほぼない', en: swapping ? `NO REAL DIFFERENCE FROM THE ${sibling.name.en} TONIGHT` : 'NO REAL DIFFERENCE TONIGHT' }
      : swapping ? { ja: `${sibling.name.ja}から付け替えると、今夜1レース約${text.ja}`, en: `IN PLACE OF THE ${sibling.name.en}: ABOUT ${text.en} A RACE TONIGHT` }
      : { ja: `今夜のコースで1レース約${text.ja}`, en: `ABOUT ${text.en} A RACE TONIGHT` };
    return `<div class="pit-pick"><p>${partArt(pick.id, 'icon')}<span class="tech-pick">${both({ ja: 'おすすめ', en: 'PICK' })}</span><b>${esc(pick.name.ja)}</b><small lang="en">${esc(pick.name.en)}</small></p>${effectChips(pick.id)}<p class="pit-pick-gain">${both(line)}</p><div>${buy}<button class="text-button" data-tech="show:${pick.id}">${both({ ja: '詳しく', en: 'DETAILS' })}</button></div></div>`;
  }
  /** A rival's build sheet: value and style, every fitted part (new ones marked), and the crew's read of tonight. */
  #rival(rival: PitRival, stock: string): string {
    const parts = rival.parts.map(id => { const part = techNode(id)!, fresh = rival.added.includes(id); return `<li class="${fresh ? 'is-new' : ''}${part.road !== undefined ? ' is-setup' : ''}">${fresh ? `<i>${both({ ja: '新', en: 'NEW' })}</i>` : ''}${both(part.name)}</li>`; }).join('');
    return `<li class="pit-rival"><span>${esc(rival.name.ja)}<small lang="en">${esc(rival.name.en.toUpperCase())}${rival.style ? ` · ${esc(STYLE[rival.style]!.en)}` : ''}</small></span><b>${rival.value ? `${yen(rival.value)}<small>${esc(STYLE[rival.style!]!.ja)}</small>` : stock}</b>${parts ? `<ul class="pit-rival-parts" aria-label="${esc(rival.name.en)} parts">${parts}</ul>` : ''}${rival.read.length ? `<ul class="pit-rival-read">${rival.read.map(line => `<li>${both(line)}</li>`).join('')}</ul>` : ''}</li>`;
  }
  /** Who is tuned tonight, beside the player's own build. */
  #grid(save: GarageSave, pit: PitBriefing): string {
    const stock = both({ ja: 'ノーマル', en: 'STOCK' }), fitted = fittedParts(save).length;
    const rows = [
      ...pit.rivals.map(rival => this.#rival(rival, stock)),
      `<li><span>仲間の5台<small lang="en">FIVE CREW CARS</small></span><b>${stock}</b></li>`,
      `<li class="you"><span>あなた<small lang="en">YOU</small></span><b>${pit.build ? `${yen(pit.build)}<small lang="en">${fitted} PART${fitted === 1 ? '' : 'S'}</small>` : stock}</b></li>`,
    ];
    return `<section class="tech-fields pit-grid"><h3>${both({ ja: '今夜のグリッド', en: 'TONIGHT’S GRID' })}</h3><ul>${rows.join('')}</ul><p class="fine-print">${both(save.stock ? { ja: '全車ノーマル：今夜は全員が同じ車です。', en: 'Equal cars: everyone races the same stock car tonight.' } : { ja: '相手も章が進むほど車を仕上げてくる。', en: 'The rivals keep tuning as the story goes on.' })}</p></section>`;
  }
}
