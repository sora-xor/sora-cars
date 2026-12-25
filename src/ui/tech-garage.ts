import { CHAPTERS, CREW, type Bilingual } from '../game/story';
import {
  AUDIENCES, PRACTICE_FIELDS, TECH_BRANCHES, TECH_NODES, GarageVisit, buildValue, clearCourseSetup, fitPart, fittedParts, forkSibling, garageGoalProgress, garageTune, missingRequirements, partState, practiceField, practicePrizes, practiceTargets, projectParts, projectTune, raceAward, restoreCourseSetup, saveCourseSetup, setGarageGoal, switchableParts,
  techNode, tuneFor, type FieldId, type GarageSave, type PartState, type PracticeTarget, type TechNode,
} from '../game/garage-tech';
import { practiceBuilds } from '../game/garage-grid';
import { CAR_STATS, RACE_GAINS, driftRate, effectLines, partChips, raceGainText } from '../game/part-effects';
import { TRACKS } from '../game/rules';
import { courseTip, nextPracticeStep, pickGain, practicePick, pitBriefing, setupSheet, worthRefit, type PitBriefing, type PitRival, type WindLevel } from '../game/story-pit';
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
function effectChips(save: GarageSave, id: string): string {
  const sibling = forkSibling(id);
  const replacing = sibling && partState(save, sibling.id) === 'fitted' ? sibling : undefined;
  return `<span class="effect-chips">${partChips(id, replacing?.id).map(chip => {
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
    tune.driftCharge && { ja: `ドリフト充電 ${driftRate(tune)}/秒`, en: `DRIFT CHARGE ${driftRate(tune)}/S` },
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
  track: () => number; field: () => FieldId; setField: (field: FieldId) => void;
  /** The story chapter this visit prepares for, or null for the garage's own page. */
  chapter: () => number | null;
}
/** A spinning 3D part; `hero` is the detail panel's turntable. */
const partArt = (id: string, kind: 'icon' | 'hero', label = '') =>
  `<canvas class="part-art" data-part-art="${kind}" data-part="${id}"${label ? ` role="img" aria-label="${esc(label)}"` : ' aria-hidden="true"'}></canvas>`;
/** A purchase in the tree keeps the current setup. The crew and pit goal fit the part for tonight. */
function buyButton(save: GarageSave, node: TechNode, showName = false, fit = false): string {
  const store = !fit && node.fork && save.setup[node.fork];
  const ja = showName ? `${node.name.ja}を` : '', en = showName ? ` ${node.name.en}` : '';
  const label = { ja: `${ja}購入して${store ? '保管' : '装着'} ${yen(node.cost)}`, en: `BUY & ${store ? 'STORE' : 'FIT'}${en} ${yen(node.cost)}` };
  return `<button class="primary" data-tech="${fit ? 'buyfit' : 'buy'}:${node.id}">${both(label)}</button>`;
}

function targetText(target: PracticeTarget): Bilingual {
  if ('wins' in target) return { ja: `${target.wins}勝`, en: `${target.wins} WINS` };
  if (target.place === 8) return { ja: '完走', en: 'FINISH' };
  if (target.place === 1) return { ja: '優勝', en: 'WIN' };
  return { ja: `${target.place}位以内`, en: `TOP ${target.place}` };
}

function fundingTarget(field: FieldId, track: number, shortfall: number): Bilingual {
  const targets = practiceTargets(field, track, shortfall);
  const base = targetText(targets.standard), clean = targetText(targets.clean);
  const { sectors } = targets;
  return !sectors ? base : {
    ja: `${base.ja} または ${clean.ja}＋${sectors}区間クリーン`,
    en: `${base.en} OR ${clean.en} + ${sectors} CLEAN SECTOR${sectors === 1 ? '' : 'S'}`,
  };
}

export class TechGarage {
  #host: TechHost;
  readonly #visit = new GarageVisit();
  #comparing = false;
  endVisit(): void { this.#visit.end(); this.#comparing = false; }
  #selected: string;
  /** The part just fitted, bought into the car or swapped in, stamped once on the next render. A part bought into
   * storage gets no stamp. */
  #fitted: string | null = null;
  readonly #art: PartViewer;
  constructor(host: TechHost) {
    this.#host = host;
    this.#selected = host.save().goal ?? practicePick(host.save(), host.track(), host.field())?.id ?? TECH_NODES[0]!.id;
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
    return { selected: this.#selected, goal: save.goal, goalVia: save.goalVia, courseSetups: save.courseSetups, money: save.money, owned: [...save.owned], fitted: fittedParts(save), stock: save.stock, fields: [...save.fields], field: this.#host.field(), pit: pit && { chapter, pick: pit.pick?.id ?? null, rivals: pit.rivals.map(rival => ({ name: rival.name.en, value: rival.value })) } };
  }
  /** Open the detail panel on a part, such as the crew's pick for the next race. */
  select(id: string | undefined): void { if (id && techNode(id)) this.#selected = id; }
  revealField(field: FieldId): void { this.#reveal(`[data-tech="field:${field}"]`, true); }
  revealSelection(): void { this.#reveal('.tech-part-detail'); }
  /** Scroll only the notebook and its desktop sidebar. Scrolling the document can move the fixed game frame. */
  #reveal(selector: string, center = false): void {
    const page = this.#host.screen.querySelector<HTMLElement>('.tech-garage')!;
    const target = page.querySelector<HTMLElement>(selector);
    if (!target) return;
    const side = target.closest<HTMLElement>('.tech-side');
    const scroll = (panel: HTMLElement, item: HTMLElement, middle: boolean) => {
      const offset = item.getBoundingClientRect().top - panel.getBoundingClientRect().top;
      panel.scrollTop += offset - (middle ? (panel.clientHeight - item.offsetHeight) / 2 : 0);
    };
    if (side && side.scrollHeight > side.clientHeight) {
      scroll(side, target, center);
      if (side.getBoundingClientRect().top > page.getBoundingClientRect().top) scroll(page, side, false);
    } else scroll(page, target, center);
    target.focus({ preventScroll: true });
  }
  action(action: string): void {
    const [kind, id] = action.split(':') as [string, string | undefined];
    const save = this.#host.save();
    if (save.stock && (kind === 'buy' || kind === 'buyfit' || kind === 'fit')) return;
    if (kind === 'tree') return this.#reveal('.tech-part.selected', true);
    if (kind === 'fields') return this.#reveal(save.stock ? '.tech-toggle' : '.tech-fields .chosen', true);
    if (kind === 'top') {
      this.#host.screen.querySelector('.tech-side')?.scrollTo(0, 0);
      return this.#reveal('.tech-heading-tools button', true);
    }
    if ((kind === 'select' || kind === 'show') && id && techNode(id)) this.#selected = id;
    else if ((kind === 'buy' || kind === 'buyfit') && id) {
      const next = this.#visit.buy(save, id, kind === 'buyfit');
      const name = techNode(id)!.name, fitted = partState(next, id) === 'fitted';
      this.#host.commit(next);
      this.#selected = id;
      if (fitted) this.#fitted = id;
      this.#host.notify(fitted ? `${name.ja}を装着しました。 / ${name.en} fitted.` : `${name.ja}を保管しました。 / ${name.en} stored.`);
    } else if (kind === 'undo' && id) {
      const restored = this.#visit.undo(save, id);
      if (restored === save) return;
      this.#host.commit(restored);
      this.#selected = id;
      const refund = yen(restored.money - save.money);
      this.#host.notify(`購入を取り消しました。+${refund} / Purchase undone. +${refund}`);
    } else if (kind === 'fit' && id) { this.#host.commit(fitPart(save, id)); this.#selected = this.#fitted = id; }
    else if (kind === 'goal' && id && techNode(id) && !save.owned.includes(id)) this.#host.commit(setGarageGoal(save, save.goal === id ? undefined : id));
    else if (kind === 'via' && id && missingRequirements(save, this.#selected).any.some(part => part.id === id)) {
      this.#host.commit(setGarageGoal(save, this.#selected, id));
    } else if (kind === 'compare') this.#comparing = !this.#comparing;
    else if (kind === 'remember' || kind === 'recall' || kind === 'forget') {
      const chapter = this.#host.chapter();
      const track = chapter === null ? this.#host.track() : CHAPTERS[chapter]!.trackId!;
      const next = kind === 'remember' ? saveCourseSetup(save, track)
        : kind === 'recall' ? restoreCourseSetup(save, track) : clearCourseSetup(save, track);
      if (next === save) return;
      this.#host.commit(next);
      const city = COURSE_CITY[track]!;
      const message = kind === 'remember' ? 'セッティングを保存 / Setup saved'
        : kind === 'recall' ? '保存した部品を装着 / Setup fitted for free' : 'セッティングの記録を削除 / Saved setup cleared';
      this.#host.notify(`${city.ja} · ${message} · ${city.en}`);
    } else if (kind === 'stock' || (kind === 'resume' && save.stock)) this.#host.commit({ ...save, stock: !save.stock });
    else if (kind === 'field' && id && save.fields.includes(id as FieldId)) this.#host.setField(id as FieldId);
    else return;
    this.render(kind === 'select' || kind === 'show');
    if (this.#fitted) { this.#art.celebrate(this.#fitted); this.#fitted = null; }
    const screen = this.#host.screen;
    const detail = screen.querySelector<HTMLElement>('.tech-part-detail')!;
    if (kind === 'show' || (kind === 'select' && matchMedia('(max-width: 1100px)').matches)) {
      this.#reveal('.tech-part-detail');
    } else {
      // Rendering replaces the controls. Keep keyboard users on the same card or action.
      const target = [...screen.querySelectorAll<HTMLElement>('[data-tech]')].find(button => button.dataset.tech === action && !button.hasAttribute('disabled'));
      const fallback = ['remember', 'recall', 'forget'].includes(kind) ? screen.querySelector<HTMLElement>('.tech-presets button') : null;
      (target ?? fallback ?? detail).focus({ preventScroll: true });
    }
  }
  render(resetDetail = false): void {
    if (!this.#host.active()) return;
    const save = this.#host.save(), tune = garageTune(save), node = techNode(this.#selected)!, state = partState(save, node.id);
    const chapter = this.#host.chapter(), pit = chapter === null ? null : pitBriefing(chapter, save);
    const track = pit?.trackId ?? this.#host.track(), pick = pit ? pit.pick : practicePick(save, track, this.#host.field());
    const scroll = this.#host.screen.querySelector('.tech-garage')?.scrollTop ?? 0;
    const side = this.#host.screen.querySelector<HTMLElement>('.tech-side');
    const sideScroll = !resetDetail && side?.dataset.selected === node.id ? side.scrollTop : 0;
    const project = projectParts(save, node.id);
    const preview = state === 'fitted' || save.stock ? undefined : projectTune(save, node.id);
    const previewTitle = state === 'locked' ? { ja: '完成時の性能', en: 'WITH THE WHOLE PROJECT' } : { ja: '装着時の性能', en: 'IF FITTED' };
    const stockNote = { ja: 'オンにすると、練習と物語で全員がノーマル車に乗ります。', en: 'Turn on Equal Cars to give everyone stock cars in practice and story races.' };
    const needed = new Set(project.map(part => part.id).filter(id => id !== node.id));
    this.#host.screen.innerHTML = `<div class="tech-garage workspace${pit ? ' tech-pit' : ''}">${pit ? this.#pitHeading(save, pit) : `<div class="section-heading"><div><p class="eyebrow">SORA GARAGE / 整備ノート</p><h1>みんなで仕上げる一台。<small class="english-subtitle" lang="en">BUILD IT TOGETHER.</small></h1></div><div class="tech-heading-tools"><p class="tech-wallet"><span>${both({ ja: '賞金', en: 'PRIZE MONEY' })}</span><b>${yen(save.money)}</b></p><button class="small-button" data-action="garage">${both({ ja: '愛車へ戻る', en: 'BACK TO THE CAR' })}</button></div></div>
      ${this.#practice(save, track, pick)}${this.#presets(save, track, false)}`}
      <div class="tech-layout"><section class="tech-tree" aria-label="Tech tree / 技術ツリー">${TECH_BRANCHES.map(branch => {
        const crew = CREW.find(member => member.id === branch.crew)!, parts = TECH_NODES.filter(part => part.branch === branch.id);
        const tipped = !save.stock && pit?.tip.branches.includes(branch.id);
        return `<div class="tech-branch${tipped ? ' is-tip' : ''}" data-branch="${branch.id}"><header><h2>${both(branch.name)}</h2><p>${esc(crew.name.ja.replace(/（.*?）/, ''))}<small lang="en">${esc(crew.name.en)}</small></p>${tipped ? `<p class="tech-tip-mark">${both({ ja: '今夜のおすすめ', en: 'TONIGHT’S BRANCH' })}</p>` : ''}</header>${[1, 2, 3, 4].map(tier => {
          const cards = parts.filter(part => part.tier === tier).map(part => this.#card(save, part, track, pick, needed));
          return cards.length > 1 ? `<div class="tech-fork">${cards.join('<span class="tech-or"><span>または</span><small lang="en">OR</small></span>')}</div>` : cards[0];
        }).join('')}</div>`;
      }).join('')}</section>
      <aside class="tech-side" data-selected="${node.id}">${this.#detail(save, node, state, pit, track)}${pit ? '' : this.#goal(save)}<section class="tech-car"><h3>${both(preview ? previewTitle : { ja: '今の愛車', en: 'YOUR CAR' })}</h3>${statBars(tune, preview)}<button class="tech-toggle" data-tech="stock" aria-pressed="${save.stock}"><span>${both({ ja: '全車ノーマルで走る', en: 'EQUAL CARS' })}</span><b>${save.stock ? 'ON' : 'OFF'}</b></button><p class="fine-print">${both(stockNote)}</p></section>
      ${pit ? this.#grid(save, pit) : this.#fields(save, track)}<button class="small-button tech-back" data-tech="top">${both(pit ? { ja: '↑ 出走前の整備に戻る', en: 'BACK TO THE BRIEFING' } : { ja: '↑ コース選択に戻る', en: 'BACK TO COURSE SELECT' })}</button></aside></div>
      <p class="fine-print tech-fine">${both({ ja: 'XORをかけた対戦と東京ストリートは、いつも全員同じ性能の車です。部品はこの端末の練習と物語だけに効きます。', en: 'Live XOR races and the Tokyo street run always use equal cars. Parts only change practice and story races on this device.' })}</p></div>`;
    const page = this.#host.screen.querySelector<HTMLElement>('.tech-garage'); if (page) page.scrollTop = scroll;
    const panel = this.#host.screen.querySelector('.tech-side');
    if (panel) panel.scrollTop = sideScroll;
    this.#art.attach(this.#host.screen);
  }
  #fields(save: GarageSave, track: number): string {
    const value = yen(buildValue(fittedParts(save)));
    const step = nextPracticeStep(save, track, this.#host.field());
    const saving = step?.shortfall ? both({
      ja: `${step.part.name.ja}まであと${yen(step.shortfall)}`,
      en: `${step.part.name.en} · ${yen(step.shortfall)} TO GO`,
    }) : '';
    const rows = PRACTICE_FIELDS.map((field, index) => {
      const open = save.fields.includes(field.id), chosen = this.#host.field() === field.id;
      const prize = practicePrizes(field.id, track);
      const eighth = raceAward(save, { place: 8, cars: 8, field: field.id, trackId: track, clean: false }).purse;
      const range = practiceBuilds(field.id);
      const rivals = range.max ? `${yen(range.min)}–${yen(range.max)}` : '';
      const unlock = !open && PRACTICE_FIELDS[index - 1];
      const note = unlock ? { ja: `${unlock.name.ja}で3位以内`, en: `PODIUM IN ${unlock.name.en}` }
        : rivals ? { ja: `相手の部品 ${rivals}`, en: `RIVAL PARTS ${rivals}` } : { ja: '相手はノーマル車', en: 'STOCK RIVALS' };
      return `<button class="tech-field ${chosen ? 'chosen' : ''}" data-tech="field:${field.id}" aria-pressed="${chosen}" ${open && !save.stock ? '' : 'disabled'}>
        <span>${both(field.name)}</span><em>${both({ ja: `優勝 ${yen(prize.win)}`, en: `WIN ${yen(prize.win)}` })}</em>
        <small class="tech-field-clean">${both({ ja: `クリーン 最大+${yen(prize.clean)}`, en: `CLEAN +${yen(prize.clean)} MAX` })}</small>
        <small>${both({ ja: `8位 ${yen(eighth)}`, en: `8TH ${yen(eighth)}` })}</small>
        <small class="tech-field-rivals">${both(note)}</small>
        ${open && step?.shortfall ? `<small class="tech-field-target">${both(fundingTarget(field.id, track, step.shortfall))}</small>` : ''}</button>`;
    }).join('');
    return `<section class="tech-fields"><h3>${both({ ja: `${COURSE_CITY[track]!.ja}の練習相手`, en: `PRACTICE FIELD · ${COURSE_CITY[track]!.en}` })}</h3>
      ${save.stock ? '' : `<p class="tech-field-car">${both({ ja: `愛車の装着部品 ${value}`, en: `YOUR FITTED PARTS · ${value}` })}</p>`}
      <p class="fine-print tech-field-rule">${both({ ja: '全4区間。強い衝突なし・コース外1秒以内の区間ごとに、完走時にボーナスの¼を獲得。', en: 'Finish to earn ¼ of the bonus per sector with no hard impacts and at most 1 s off road. Light scrapes are OK.' })}</p>
      ${saving ? `<p class="tech-field-goal">${saving}</p>` : ''}
      ${rows}</section>`;
  }
  /** The notebook and home screen select the same practice course. Changing course never buys or fits a part. */
  #practice(save: GarageSave, track: number, pick: TechNode | null): string {
    const field = practiceField(this.#host.field()), prize = practicePrizes(field.id, track);
    const crew = crewName(courseTip(track).crew), state = pick && partState(save, pick.id);
    const price = !pick ? '' : state === 'stored' ? both({ ja: '無料', en: 'FREE' })
      : state === 'short' ? both({ ja: `あと${yen(pick.cost - save.money)}`, en: 'SHORT' }) : yen(pick.cost);
    const note = save.stock
      ? { ja: '全車ノーマルで練習中。部品の効果はお休み。', en: 'Equal Cars is on. Parts are inactive.' }
      : { ja: 'このコースのおすすめは装着済み。', en: 'Your setup is ready for this course.' };
    const gain = pick && pickGain(save, pick, track);
    const estimate = gain === null ? '' : `<span class="tech-estimate">${both(raceGainText(gain))}</span>`;
    const advice = pick?.id === 'body-light' ? { ja: '接触を避けられるなら', en: 'FOR CLEAN RUNS' }
      : { ja: `${crew.ja}のおすすめ`, en: `${crew.en.split(' ')[0]!.toUpperCase()}’S PICK` };
    const tip = pick ? `<button data-tech="show:${pick.id}" class="tech-advice"><span>${both(advice)}</span>
      <b>${both(pick.name)}</b>${estimate}<strong class="${state}">${price}</strong> →</button>` : `<p class="tech-advice"><span>${both(note)}</span></p>`;
    const fieldName = save.stock ? { ja: '全車ノーマル', en: 'EQUAL CARS' } : field.name;
    return `<section class="tech-practice" aria-label="練習 / Practice">
      <div class="tech-courses" role="group" aria-label="練習コース / Practice course">${COURSE_CITY.map((city, index) =>
        `<button data-action="track-${index}" aria-pressed="${index === track}">${both(city)}</button>`).join('')}</div>
      ${tip}
      <div class="tech-start"><button class="tech-field-link" data-tech="fields">${both(fieldName)}<span>${both({ ja: `優勝 ${yen(prize.win)}`, en: `WIN ${yen(prize.win)}` })}</span></button>
      <button class="primary" data-action="practice">${both({ ja: '練習する ↗', en: 'PRACTICE' })}</button></div>
    </section>`;
  }
  #card(save: GarageSave, part: TechNode, track: number, pick: TechNode | null, needed: ReadonlySet<string>): string {
    const state = partState(save, part.id), selected = part.id === this.#selected, goal = save.goal === part.id;
    const status = state === 'fitted' || state === 'stored' ? both(STATE_LABEL[state])
      : `${state === 'locked' ? both(STATE_LABEL.locked) : ''}<b>${yen(part.cost)}</b>`;
    const sibling = forkSibling(part.id), swap = !!sibling && partState(save, sibling.id) === 'fitted';
    const gain = state === 'fitted' ? null : pickGain(save, part, track);
    const city = COURSE_CITY[track]!;
    const time = gain === null ? '' : `<span class="tech-tonight${gain < 0 ? ' is-loss' : gain === 0 ? ' is-even' : ''}">${swap ? '交換' : city.ja} <b>${gain === 0 ? '差なし' : raceGainText(gain).ja}</b><small lang="en">${swap ? 'SWAP · ' : ''}${gain === 0 ? 'EVEN' : gain > 0 ? 'FASTER' : 'SLOWER'}</small></span>`;
    const flags = [part.id === pick?.id ? `<span class="tech-pick">${both({ ja: 'おすすめ', en: 'PICK' })}</span>` : '', goal ? `<span class="tech-goal-flag">${both({ ja: '目標', en: 'GOAL' })}</span>` : '', needed.has(part.id) ? `<span class="tech-needed">${both({ ja: '必要', en: 'NEEDED' })}</span>` : ''].join('');
    return `<button class="tech-part is-${state} ${selected ? 'selected' : ''}${needed.has(part.id) ? ' is-needed' : ''}" data-tech="select:${part.id}" aria-pressed="${selected}">${flags ? `<span class="tech-flags">${flags}</span>` : ''}${partArt(part.id, 'icon')}<span class="tech-tier">${TIERS[part.tier]}${roadTag(part)}</span><strong>${both(part.name)}</strong>${effectChips(save, part.id)}${time}<span class="tech-status">${status}</span></button>`;
  }
  #undo(save: GarageSave): string {
    const part = this.#visit.latest(save);
    return part ? `<button class="tech-undo" data-tech="undo:${part.id}"><span>${both({ ja: `↶ ${part.name.ja}の購入を取り消す`, en: `UNDO PURCHASE · ${part.name.en}` })}</span><b>+${yen(part.cost)}</b></button>` : '';
  }
  #detail(save: GarageSave, node: TechNode, state: PartState, pit: PitBriefing | null, track: number): string {
    const missing = missingRequirements(save, node.id), crew = CREW.find(member => member.id === TECH_BRANCHES.find(b => b.id === node.branch)!.crew)!;
    const other = forkSibling(node.id);
    const fitted = !other ? STATE_LABEL.fitted : save.owned.includes(other.id)
      ? { ja: `装着中 · ${other.name.ja}に無料で交換できます`, en: `FITTED · FREE SWAP TO ${other.name.en}` }
      : { ja: '装着中 · もう一方も購入すると無料で付け替えられます', en: 'FITTED · OWN BOTH TO SWAP FOR FREE' };
    // Any one of a capstone's setup options will do, so the lock names both.
    const requires = [...missing.all.map(part => part.name), ...missing.any.length ? [partNames(missing.any, { ja: ' か ', en: ' OR ' })] : []];
    const action = save.stock && state !== 'locked'
      ? `<button class="small-button" data-tech="resume">${both({ ja: '全車ノーマルをオフにする', en: 'TURN OFF EQUAL CARS TO TUNE' })}</button>`
      : state === 'available' ? buyButton(save, node)
      : state === 'short' ? `<button class="primary" disabled>${both({ ja: `あと${yen(node.cost - save.money)}`, en: `NEED ${yen(node.cost - save.money)} MORE` })}</button>`
      : state === 'stored' ? `<button class="primary" data-tech="fit:${node.id}">${both({ ja: 'こちらに付け替える（無料）', en: 'SWAP THIS IN · FREE' })}</button>`
      : state === 'fitted' ? `<p class="tech-fitted">${both(fitted)}</p>`
      : `<p class="tech-locked">${both({ ja: `必要な部品: ${requires.map(name => name.ja).join('、')}`, en: `REQUIRES ${requires.map(name => name.en).join(', ')}` })}</p>`;
    const goal = state === 'fitted' || state === 'stored' || (missing.any.length && save.goal !== node.id) ? '' : `<button class="tech-goal-button" data-tech="goal:${node.id}" aria-pressed="${save.goal === node.id}">${both(save.goal === node.id ? { ja: '目標を外す', en: 'CLEAR THE GOAL' } : { ja: 'これを目標にする', en: 'SAVE UP FOR THIS' })}</button>`;
    const stage = `<div class="part-stage is-${state}">${partArt(node.id, 'hero', `${node.name.ja} / ${node.name.en}`)}${this.#fitted === node.id ? `<p class="part-stamp">${both({ ja: '装着！', en: 'FITTED!' })}</p>` : ''}<p class="part-stage-hint">${both({ ja: 'ドラッグで回す', en: 'DRAG TO SPIN' })}</p></div>`;
    const pickNote = pit?.pick?.id === node.id ? `<p class="tech-pick-note">${both({ ja: `${crewName(pit.tip.crew).ja}のおすすめ：${TRACKS[pit.trackId]!.japanese}の作戦の次の一手`, en: `${crewName(pit.tip.crew).en.split(' ')[0]}’s pick: the next step of the crew’s plan for ${COURSE_CITY[pit.trackId]!.en.toLowerCase().replace(/^./, c => c.toUpperCase())}` })}</p>` : '';
    return `<section class="tech-part-detail" tabindex="-1"><button class="tech-back tech-back-tree" data-tech="tree">${both({ ja: '↑ 選んだ部品に戻る', en: 'BACK TO THE TREE' })}</button>${stage}<p class="eyebrow">${esc(TECH_BRANCHES.find(b => b.id === node.branch)!.name.en)} · ${TIERS[node.tier]} · ${esc(crew.name.en)}</p><h2>${both(node.name)}</h2>${roadTag(node)}${action}${this.#undo(save)}<p class="tech-note-long">${esc(node.note.ja)}<span lang="en">${esc(node.note.en)}</span></p>${effectChips(save, node.id)}${this.#gains(save, node, track)}${pickNote}${state === 'locked' ? this.#bill(save, node) : ''}${goal}${this.#changes(save, node, state)}</section>`;
  }
  /** A swap compares like for like. Armour and lightweight are measured for different drivers. */
  #gains(save: GarageSave, node: TechNode, track: number): string {
    const sibling = forkSibling(node.id), replacing = sibling && partState(save, sibling.id) === 'fitted';
    const swap = replacing && sibling.bestFor === node.bestFor && !save.stock;
    const title = swap
      ? { ja: `${sibling.name.ja}からの交換で縮まる秒数`, en: `SECONDS SAVED VS ${sibling.name.en}` }
      : { ja: `1レースで縮まる秒数（${AUDIENCES[node.bestFor].ja}）`, en: `SECONDS SAVED · ${AUDIENCES[node.bestFor].en}` };
    const compare = sibling ? `<button class="tech-compare" data-tech="show:${sibling.id}">${both({ ja: `${sibling.name.ja}を見る →`, en: `COMPARE ${sibling.name.en} →` })}</button>` : '';
    const note = save.stock ? { ja: '全車ノーマルでは部品の効果はありません。', en: 'No gain while Equal Cars is on.' }
      : replacing && !swap ? { ja: '走り方別の計測値。交換前後の差ではありません。', en: 'Measured for different driving styles. No direct comparison.' }
      : partState(save, node.id) === 'locked' ? { ja: '必要な部品を装着済みの車に、この部品だけを追加した場合の平均。', en: 'Simulated gain from this part alone, with prerequisites already fitted.' }
      : { ja: 'シミュレーションの平均。マイナスは遅くなる。', en: 'Simulated average. Negative means slower.' };
    return `<div class="tech-gains"><p>${both(title)}</p><ol>${COURSE_CITY.map((city, index) => {
      const gain = swap ? pickGain(save, node, index)! : RACE_GAINS[node.id]![index]!;
      return `<li class="${index === track ? 'is-tonight' : ''}${gain < 0 ? ' is-loss' : ''}"><span>${both(city)}</span><b>${seconds(gain)}</b></li>`;
    }).join('')}</ol><p class="tech-gains-note">${both(note)}</p>${compare}</div>`;
  }
  /** The whole bill to reach a part from this garage: every missing step, in order. */
  #bill(save: GarageSave, node: TechNode): string {
    const steps = projectParts(save, node.id), total = buildValue(steps.map(step => step.id));
    if (steps.length < 2) return '';
    const routes = missingRequirements(save, node.id).any;
    const via = routes.length ? `<div class="tech-routes"><p>${both({ ja: 'どちらかのルートを目標にする', en: 'PIN A ROUTE TO THIS PART' })}</p>${routes.map(option => {
      const route = projectParts(save, node.id, option.id), active = steps.some(step => step.id === option.id);
      return `<button data-tech="via:${option.id}" aria-pressed="${active && save.goal === node.id}" class="${active ? 'on-bill' : ''}"><b>${both(option.name)}</b><span>${yen(buildValue(route.map(part => part.id)))}</span></button>`;
    }).join('')}</div>` : '';
    return `<div class="tech-bill">${via}<p>${both({ ja: `ここまでの道のり：${steps.length}個・${yen(total)}`, en: `THE WHOLE PROJECT: ${steps.length} PARTS · ${yen(total)}` })}</p><ol>${steps.map(step => `<li><span>${both(step.name)}</span><b>${yen(step.cost)}</b></li>`).join('')}</ol></div>`;
  }
  #funding(shortfall: number): string {
    if (this.#host.chapter() !== null) return '';
    const track = this.#host.track(), course = COURSE_CITY[track]!, field = practiceField(this.#host.field());
    const goal = fundingTarget(field.id, track, shortfall);
    return `<button class="tech-funding" data-tech="fields"><span>${both({ ja: `${course.ja} · ${field.name.ja}`, en: `${course.en} · ${field.name.en}` })}</span>${both(goal)}</button>`;
  }
  /** The part the player is saving for: what is left to buy, and how far the prize money goes. */
  #goal(save: GarageSave): string {
    const goal = garageGoalProgress(save);
    if (!goal) return '';
    const { node, steps, total, next, built, covered, shortfall } = goal;
    const button = !shortfall ? buyButton(save, next, true, this.#host.chapter() !== null)
      : `<p class="tech-goal-next">${both({ ja: `次の一歩：${next.name.ja}（あと${yen(shortfall)}）`, en: `NEXT STEP: ${next.name.en} (${yen(shortfall)} TO GO)` })}</p>${this.#funding(shortfall)}`;
    return `<section class="tech-goal"><h3>${both({ ja: '目標', en: 'SAVING FOR' })}</h3><button class="tech-goal-name" data-tech="show:${node.id}">${partArt(node.id, 'icon')}<b>${both(node.name)}</b></button><p class="tech-goal-sum">${both({ ja: `残り${steps.length}個・${yen(total)}`, en: `${steps.length} PART${steps.length === 1 ? '' : 'S'} TO GO · ${yen(total)}` })}</p><span class="tech-bar tech-goal-bar" style="--high:${covered}%;--low:${built}%" role="progressbar" aria-label="購入済みと手持ちの合計 / Parts and funds" aria-valuenow="${covered}"><i></i><i></i></span>${button}</section>`;
  }
  /** What the part changes on the player's own car, in km/h, seconds and percent. */
  #changes(save: GarageSave, node: TechNode, state: PartState): string {
    const fitted = fittedParts(save), current = tuneFor(fitted);
    const lines = state === 'fitted'
      ? effectLines(tuneFor(fitted.filter(id => id !== node.id)), current)
      : effectLines(current, projectTune(save, node.id));
    const columns = state === 'fitted' ? { ja: '外すと → 今', en: 'WITHOUT → NOW' }
      : state === 'locked' ? { ja: '今 → 必要な部品も装着', en: 'NOW → WHOLE PROJECT' } : { ja: '今 → 装着後', en: 'NOW → WITH IT' };
    return `<div class="tech-effects"><p class="tech-effects-head"><span>${both(save.stock ? { ja: '全車ノーマル解除後', en: 'WITH TUNING ON' } : { ja: 'あなたの車では', en: 'ON YOUR CAR' })}</span><span>${both(columns)}</span></p><ul>${lines.map(line => `<li class="${line.better ? 'gain' : 'cost'}"><span>${both(line.label)}<em>${esc(line.hint.ja)}<small lang="en">${esc(line.hint.en)}</small></em></span><b>${esc(line.before)} → <strong>${esc(line.after)}</strong></b></li>`).join('')}</ul></div>`;
  }
  /** Tonight's race between the chapter's cutscenes and its start: course, weather, goal and a crew tip. */
  #pitHeading(save: GarageSave, pit: PitBriefing): string {
    const { chapter, conditions: c, tip, pick } = pit, track = TRACKS[pit.trackId]!, crew = CREW.find(member => member.id === tip.crew)!, name = crewName(tip.crew);
    return `<div class="section-heading"><div><p class="eyebrow">CH. ${String(CHAPTERS.indexOf(chapter) + 1).padStart(2, '0')} · 出走前の整備 / PRE-RACE GARAGE</p><h1>${esc(chapter.title.ja)}<small class="english-subtitle" lang="en">${esc(chapter.title.en)}</small></h1></div><div class="tech-heading-tools"><p class="tech-wallet"><span>${both({ ja: '賞金', en: 'PRIZE MONEY' })}</span><b>${yen(save.money)}</b></p><button class="primary pit-go" data-action="pit-go">出走する <small lang="en">START THE RACE ↗</small></button></div></div>
      <section class="pit-brief" aria-label="今夜のレース / Tonight’s race"><div><dl>
        <div><dt>${both({ ja: 'コース', en: 'COURSE' })}</dt><dd>${esc(track.japanese)} · ${esc(COURSE_CHARACTER[track.id]?.ja ?? '')}<small lang="en">${esc(track.name)} · ${esc(COURSE_CHARACTER[track.id]?.en ?? track.difficulty)}</small></dd></div>
        <div><dt>${both({ ja: '天候', en: 'WEATHER' })}</dt><dd>雨 ${c.rain}% · ${esc(WIND[c.wind].ja)}<small lang="en">RAIN ${c.rain}% OF THE RACE · ${esc(WIND[c.wind].en)}</small></dd></div>
        <div><dt>${both({ ja: 'コース脇', en: 'ROADSIDE' })}</dt><dd>木${c.trees} · 看板${c.signs} · 油膜${c.oil}<small lang="en">${c.trees} TREES · ${c.signs} SIGNS · ${c.oil} OIL SLICKS A LAP</small></dd></div>
        <div><dt>${both({ ja: '目標', en: 'OBJECTIVE' })}</dt><dd>${both(pit.objective)}</dd></div>
      </dl>${this.#goal(save)}</div><figure class="pit-tip" style="--crew-color:${crew.color}"><figcaption>${esc(name.ja)}<small lang="en">${esc(name.en)}</small></figcaption><blockquote><p>「${esc(tip.line.ja)}」</p><p lang="en">“${esc(tip.line.en)}”</p></blockquote>${save.stock ? '' : pick ? this.#pitPick(save, pick, pit.trackId) : `<p class="pit-pick-done">${both({ ja: 'このコースのおすすめは全部そろった。', en: 'Every part the crew suggests for this course is fitted.' })}</p>`}${this.#undo(save)}</figure></section>${this.#setup(save, pit.trackId)}`;
  }
  /** Save the player's own fork choices separately for each road. Browsing a course never fits a part. */
  #presets(save: GarageSave, track: number, pit: boolean): string {
    if (save.stock) return '';
    const current = switchableParts(save), saved = save.courseSetups?.[track], city = COURSE_CITY[track]!;
    if (!current.length && (pit || !TECH_NODES.some(node => node.fork && partState(save, node.id) !== 'locked'))) return '';
    const equipped = saved?.every(id => partState(save, id) === 'fitted');
    const label = saved ? { ja: `${city.ja}の記録`, en: `${city.en} · SAVED` } : { ja: `${city.ja}のセッティング`, en: `${city.en} SETUP` };
    const names = saved ? saved.map(id => techNode(id)!) : current;
    const parts = names.length ? partNames(names, { ja: ' · ', en: ' · ' })
      : { ja: '両方そろえると無料で付け替えられます', en: 'Own both options to swap for free' };
    const recall = !saved ? '' : equipped ? `<span class="tech-on-car">${both({ ja: '装着中', en: 'FITTED' })}</span>`
      : `<button class="tech-load" data-tech="recall">${both({ ja: '記録を適用（無料）', en: 'FIT SAVED · FREE' })}</button>`;
    const update = saved && (!equipped || current.length > saved.length)
      ? `<button data-tech="remember">${both({ ja: '今の設定で上書き', en: 'UPDATE SAVED' })}</button>` : '';
    const edit = saved ? `${update}<button data-tech="forget">${both({ ja: '記録を消す', en: 'CLEAR SAVED' })}</button>`
      : current.length ? `<button data-tech="remember">${both({ ja: 'この道に保存', en: 'SAVE FOR THIS ROAD' })}</button>` : '';
    const compare = pit ? '' : `<button data-tech="compare" aria-expanded="${this.#comparing}">${both(this.#comparing
      ? { ja: '閉じる ↑', en: 'CLOSE' } : { ja: '交換・比較 ↓', en: 'SWAP & COMPARE' })}</button>`;
    return `<section class="tech-presets"><h3>${both(label)}</h3><p>${both(parts)}</p><div>${recall}${edit}${compare}</div></section>
      ${!pit && this.#comparing ? this.#setup(save, track, false) : ''}`;
  }
  /** Tonight's setup: each fork's two options with what they save on this road, swapped or bought-and-fitted in one
   * press. Owning both options of a fork is what makes re-fitting for each road worth it. */
  #setup(save: GarageSave, track: number, pit = true): string {
    const city = COURSE_CITY[track]!;
    const head = pit ? `<h3>${both({ ja: `今夜のセッティング（${city.ja}）`, en: `TONIGHT’S SETUP · ${city.en}` })}</h3>${this.#presets(save, track, true)}` : '';
    if (save.stock) return `<section class="pit-setup">${head}<p class="pit-setup-note">${both({ ja: '全車ノーマル：今夜は部品の差が出ない。', en: 'Equal cars: no part changes tonight’s race.' })}</p></section>`;
    const sheet = setupSheet(save, track).filter(choice => choice.options.some(option => option.state !== 'locked'));
    if (!sheet.length) return `<section class="pit-setup">${head}<p class="pit-setup-note">${both({ ja: 'III段の部品は二択。両方そろえれば、道ごとに無料で付け替えられる。', en: 'Every tier III part comes in two versions. Own both and re-fit for each road for free.' })}</p></section>`;
    const rows = sheet.map(choice => `<li><p class="pit-setup-branch">${both(TECH_BRANCHES.find(branch => branch.id === choice.options[0]!.node.branch)!.name)}</p><div>${choice.options.map(({ node, state, tonight }) => {
      const best = choice.best === node.id && worthRefit(node, forkSibling(node.id)!, track);
      // Options measured for different drivers say whose seconds they are instead of competing.
      const whose = choice.best === null ? `<p class="pit-option-best is-audience">${both(AUDIENCES[node.bestFor])}</p>` : '';
      const action = state === 'fitted' ? `<span class="pit-setup-state">${both({ ja: '装着中', en: 'FITTED' })}</span>`
        : state === 'stored' ? `<button class="small-button" data-tech="fit:${node.id}">${both({ ja: '付け替える（無料）', en: 'SWAP IN · FREE' })}</button>`
        : state === 'available' ? `<button class="small-button" data-tech="buyfit:${node.id}">${both({ ja: `買って付ける ${yen(node.cost)}`, en: `BUY & FIT ${yen(node.cost)}` })}</button>`
        : state === 'short' ? `<span class="pit-setup-state">${both({ ja: `あと${yen(node.cost - save.money)}`, en: `${yen(node.cost - save.money)} SHORT` })}</span>`
        : `<span class="pit-setup-state">${both({ ja: '未解放', en: 'LOCKED' })}</span>`;
      return `<div class="pit-option is-${state}${best ? ' is-best' : ''}"><button class="pit-option-name" data-tech="show:${node.id}">${partArt(node.id, 'icon')}<b>${both(node.name)}</b>${roadTag(node)}</button><p class="pit-option-time${tonight < 0 ? ' is-loss' : ''}">${seconds(tonight)}<small>秒<span lang="en">S</span></small></p>${best ? `<p class="pit-option-best">${both(pit ? { ja: '今夜はこちら', en: 'BEST TONIGHT' } : { ja: 'この道向き', en: 'BEST HERE' })}</p>` : whose}${action}</div>`;
    }).join('<span class="tech-or">または<small lang="en">OR</small></span>')}</div></li>`);
    return `<section class="pit-setup">${head}<ul>${rows.join('')}</ul>${pit ? '' : this.#undo(save)}<p class="fine-print">${both({ ja: '1レースで縮まる秒数（シミュレーションの平均）。マイナスは遅くなる。持っている二択は無料で付け替えられる。', en: 'Seconds saved a race (simulated average); below zero is slower. Swapping between options you own is free.' })}</p></section>`;
  }
  /** The crew's next part for this course, buyable without leaving the briefing. */
  #pitPick(save: GarageSave, pick: TechNode, track: number): string {
    const state = partState(save, pick.id), sibling = forkSibling(pick.id), swapping = sibling && partState(save, sibling.id) === 'fitted';
    // The crew's pick goes straight onto the car, a setup option included: it is tonight's road's option.
    const buy = state === 'stored'
      ? `<button class="primary" data-tech="fit:${pick.id}">${both({ ja: '付け替える（無料）', en: 'SWAP IT IN · FREE' })}</button>`
      : state === 'available'
        ? buyButton(save, pick, false, true)
        : `<button class="primary" disabled>${both({ ja: `あと${yen(pick.cost - save.money)}`, en: `NEED ${yen(pick.cost - save.money)} MORE` })}</button>`;
    const gain = pickGain(save, pick, track), text = gain === null ? null : raceGainText(gain);
    const line = !text ? { ja: `${sibling!.name.ja}とは向く走り方が違う：${AUDIENCES[pick.bestFor].ja}`, en: `A DIFFERENT DRIVER’S PART FROM THE ${sibling!.name.en}: FOR ${AUDIENCES[pick.bestFor].en}` }
      : Math.abs(gain!) < 0.05 ? { ja: swapping ? `${sibling.name.ja}と今夜は差がほぼない` : '今夜のコースでは差がほぼない', en: swapping ? `NO REAL DIFFERENCE FROM THE ${sibling.name.en} TONIGHT` : 'NO REAL DIFFERENCE TONIGHT' }
      : swapping ? { ja: `${sibling.name.ja}から付け替えると、今夜1レース約${text.ja}`, en: `IN PLACE OF THE ${sibling.name.en}: ABOUT ${text.en} A RACE TONIGHT` }
      : { ja: `今夜のコースで1レース約${text.ja}`, en: `ABOUT ${text.en} A RACE TONIGHT` };
    return `<div class="pit-pick"><p>${partArt(pick.id, 'icon')}<span class="tech-pick">${both({ ja: 'おすすめ', en: 'PICK' })}</span><b>${esc(pick.name.ja)}</b><small lang="en">${esc(pick.name.en)}</small></p>${effectChips(save, pick.id)}<p class="pit-pick-gain">${both(line)}</p><div>${buy}<button class="text-button" data-tech="show:${pick.id}">${both({ ja: '詳しく', en: 'DETAILS' })}</button></div></div>`;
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
