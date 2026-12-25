import { practiceField, previousPracticeField, raceAward, type FieldId, type GarageSave, type RaceAward } from '../game/garage-tech';
import type { RunStats } from '../game/garage-feedback';
import { PRACTICE_SECTORS } from '../game/practice-sectors';
import { nextPracticeStep } from '../game/story-pit';
import { RULES } from '../game/rules';
import { yen } from './tech-garage';

function workshopLink(save: GarageSave, track: number, field: FieldId): string {
  const step = nextPracticeStep(save, track, field);
  if (!step) return `<button class="text-button" data-action="tuning">整備ノートへ <span lang="en">TECH TREE →</span></button>`;
  const { part, goal, free, shortfall } = step;
  const label = goal?.id === part.id ? '目標の部品<small lang="en">PINNED GOAL</small>'
    : goal ? `目標 · ${goal.name.ja}<small lang="en">GOAL · ${goal.name.en}</small>`
    : part.id === 'body-light' ? '接触を避けられるなら<small lang="en">FOR CLEAN RUNS</small>'
    : '次のおすすめ<small lang="en">CREW PICK</small>';
  const price = free ? '無料で交換<small lang="en">FREE SWAP</small>'
    : shortfall ? `あと${yen(shortfall)}<small lang="en">${yen(shortfall)} TO GO</small>`
    : `購入可能 · ${yen(part.cost)}<small lang="en">CAN BUY · ${yen(part.cost)}</small>`;
  return `<button class="result-next" data-action="tune-next"><span>${label}</span><strong>${part.name.ja}<small lang="en">${part.name.en}</small></strong><span class="${shortfall ? 'saving' : 'ready'}">${price}</span><i aria-hidden="true">↗</i></button>`;
}

/** Show credit for actual activation only. A full tank cannot gain drift energy. */
export function tuningUsage(stats: RunStats): string {
  const used: string[] = [];
  if (stats.driftEnergy > 0) {
    const amount = stats.driftEnergy < 1 ? '&lt;0.1' : `+${(stats.driftEnergy / 10).toFixed(1)}`;
    used.push(`ドリフト充電 ${amount}% <small lang="en">DRIFT CHARGE</small>`);
  }
  if (stats.draftTicks > 0) {
    const time = stats.draftTicks < RULES.hz / 10 ? '&lt;0.1' : (stats.draftTicks / RULES.hz).toFixed(1);
    used.push(`スリップストリーム ${time}秒 <small lang="en">SLIPSTREAM · ${time} S</small>`);
  }
  return used.length ? `<p class="result-usage" data-bilingual>${used.join(' · ')}</p>` : '';
}

function compareFields(save: GarageSave, track: number, field: FieldId): string {
  const previous = previousPracticeField(save, field);
  if (!previous) return '';
  const third = raceAward(save, { place: 3, cars: 8, field: previous.id, trackId: track, clean: false }).purse;
  return `<button class="result-fields" data-action="compare-fields">
    <span>${previous.name.ja}なら3位で${yen(third)}<small lang="en">3RD IN ${previous.name.en} · ${yen(third)}</small></span>
    <span>相手を比較 ↗<small lang="en">COMPARE FIELDS</small></span>
  </button>`;
}

export function practiceResult(save: GarageSave, award: RaceAward, track: number, field: FieldId, stats: RunStats, place: number): string {
  const { sectors } = stats;
  const unlocked = award.unlocked && practiceField(award.unlocked);
  const finish = award.total > 0;
  const summary = finish ? `<b>+${yen(award.total)}</b><span>順位 ${yen(award.purse)}<small lang="en">PLACE</small></span>
      <span>クリーン +${yen(award.clean)}<small lang="en">CLEAN · ${sectors.clean}/${PRACTICE_SECTORS}</small></span>`
    : '<span>未完走 · 完走で賞金獲得<small lang="en">DNF · FINISH TO EARN PRIZE MONEY</small></span>';
  const breakdown = sectors.sectors.map((sector, index) => {
    const text = sector === 'clean' ? '✓ クリーン<small lang="en">CLEAN</small>'
      : sector === 'damage' ? '衝突<small lang="en">IMPACT</small>' : 'コース外<small lang="en">OFF ROAD</small>';
    return `<li class="is-${sector}"><i>0${index + 1}</i><span>${text}</span></li>`;
  }).join('');
  return `<section class="prize-box practice-result" data-bilingual>
    <div class="result-purse">${summary}<span>所持 ${yen(save.money)}<small lang="en">BALANCE</small></span></div>
    ${finish ? `<ol class="result-sectors" aria-label="区間 / Sectors">${breakdown}</ol>` : ''}
    ${tuningUsage(stats)}
    ${unlocked ? `<p class="prize-unlock">解放 · ${unlocked.name.ja} <small lang="en">UNLOCKED · ${unlocked.name.en}</small></p>` : ''}
    ${workshopLink(save, track, field)}
    ${finish && place === 8 ? compareFields(save, track, field) : ''}
  </section>`;
}
