import { arcadeEnvironmentAt, environmentAt } from './environment';
import type { DriverSkill } from './garage-ai';
import { garageRace } from './garage-grid';
import { TECH_NODES, buildValue, fittedParts, forkSibling, garageGoalProgress, partState, rivalBuild, storyRivals, techNode, STORY_REI, STORY_TORU, type BranchId, type FieldId, type GarageSave, type PartState, type RivalStyle, type TechNode } from './garage-tech';
import { RACE_GAINS } from './part-effects';
import { RULES, TRACKS } from './rules';
import { CHAPTERS, RIVALS, storyObjective, type Bilingual, type StoryChapter } from './story';
import { STOCK_TUNE } from './tuned-engine';

// The pre-race garage that follows a story chapter's opening cutscenes: tonight's
// course, the objective, how far the rivals have tuned, and the crew's next pick.

export type WindLevel = 'light' | 'gusty' | 'strong';
export interface CourseConditions {
  /** Share of a typical race run in rain, in percent rounded to 5. */
  readonly rain: number;
  readonly wind: WindLevel;
  /** Roadside objects on one lap. */
  readonly trees: number; readonly signs: number; readonly oil: number;
}
/** How long a stock car's race lasts on each Arcade course's real road (seconds): eight stock cars take 2:44–2:56 at
 * Hakone, 2:24–2:38 in Yokohama and 1:23–1:30 at Nikkō (`npm run check:drive`). */
const STOCK_RACE_SECONDS: readonly number[] = [170, 150, 87];
/** Read from the native environment over a stock car's race. */
export function courseConditions(trackId: number): CourseConditions {
  const track = TRACKS[trackId];
  if (!track) throw new RangeError('Unknown course');
  const ticks = STOCK_RACE_SECONDS[trackId]! * 30;
  let rainy = 0, wind = 0;
  for (let tick = 0; tick < ticks; tick++) { const env = arcadeEnvironmentAt(trackId, tick); rainy += env.rain; wind = Math.max(wind, Math.abs(env.wind)); }
  const objects = environmentAt(trackId, 0).objects, perLap = (kind: string) => objects.filter(object => object.kind === kind).length / RULES.laps;
  return { rain: Math.round(rainy * 20 / ticks) * 5, wind: wind > 16 ? 'strong' : wind > 8 ? 'gusty' : 'light', trees: perLap('tree'), signs: perLap('sign'), oil: perLap('oil') };
}

export interface CourseTip {
  /** Crew member who briefs the course. The player drives Aki's car. */
  readonly crew: string;
  readonly line: Bilingual;
  /** Branches the line recommends. */
  readonly branches: readonly BranchId[];
  /** Purchase order. On Hakone's and Yokohama's first nights, what it buys must
   * meet the objective as often as anything else the money could do, for a rookie
   * on the crew's picks (PLAN_VISITS, `tests/story-pit-balance.test.ts`).
   */
  readonly plan: readonly string[];
}
/** By track id. */
export const COURSE_TIPS: readonly CourseTip[] = [
  {
    crew: 'yui', branches: ['chassis', 'body'],
    line: { ja: '箱根はカーブとヘアピンの連続。計算だと、タイヤのグリップと立ち上がりがそのままタイムになる。乾いた峠なら峠セッティングと低速トルク。', en: 'Hakone is bend after bend, and a hairpin. By my numbers, tyre grip and pull out of the corners turn straight into time. On a dry pass: the touge setup and the torque spec.' },
    plan: ['chassis-tyres', 'body-cage', 'chassis-coilovers', 'body-bumpers', 'body-armor', 'chassis-touge', 'engine-intake', 'turbo-controller', 'engine-cams', 'engine-torque', 'chassis-lsd', 'body-windtunnel', 'turbo-intercooler', 'engine-fulltune', 'turbo-twin', 'turbo-antilag'],
  },
  {
    crew: 'daichi', branches: ['body', 'chassis'],
    line: { ja: '港は直線と直角コーナー、それに雨だ。まずはケージとタイヤで足元を固めよう。雨の夜にはラリーセッティング。焦らなくていい。前が空いてから踏もう。', en: 'The harbor is straights, square corners and rain. Firm the car up first: cage, then tyres. On a wet night, the rally setup. No need to rush. Get on the throttle once there’s room ahead.' },
    plan: ['body-cage', 'chassis-tyres', 'engine-intake', 'turbo-controller', 'chassis-coilovers', 'body-bumpers', 'body-armor', 'chassis-rally', 'engine-cams', 'engine-torque', 'turbo-intercooler', 'turbo-twin', 'engine-fulltune', 'body-windtunnel', 'chassis-lsd', 'turbo-antilag'],
  },
  {
    crew: 'jun', branches: ['turbo', 'engine'],
    line: { ja: '日光は長い直線から上り坂。稼ぎどころは直線だから、ブーストとエンジン、それも高回転仕様だ。親父さんのノートにも、そう書いてある。', en: 'Nikko is a long straight, then the climb. The straight is where the time is, so it’s boost and engine: the high-rev spec. Your dad’s notebook says the same.' },
    plan: ['turbo-controller', 'engine-intake', 'body-cage', 'chassis-tyres', 'turbo-intercooler', 'engine-cams', 'engine-highrev', 'chassis-coilovers', 'body-bumpers', 'body-armor', 'chassis-touge', 'turbo-big', 'turbo-antilag', 'body-windtunnel', 'chassis-lsd', 'engine-fulltune'],
  },
];
export const courseTip = (trackId: number): CourseTip => {
  const tip = COURSE_TIPS[trackId];
  if (!tip) throw new RangeError('Unknown course');
  return tip;
};
/** What makes it worth asking for a setup option when the car owns the other one: both serve the same drivers, and
 * this one saves at least 0.3 s a race more on tonight's road (the setup sheet's BEST TONIGHT margin). */
const REFIT_MARGIN = 0.3;
/** `gains` are the cards' seconds (RACE_GAINS); the balance measurement passes the ones it is about to write. */
export const worthRefit = (node: TechNode, owned: TechNode, trackId: number, gains: Readonly<Record<string, readonly number[]>> = RACE_GAINS) =>
  owned.bestFor === node.bestFor && gains[node.id]![trackId]! - gains[owned.id]![trackId]! >= REFIT_MARGIN - 1e-9;
/** Offer useful free swaps first, then the first unowned part of the course plan,
 * including a part the driver needs to save up for.
 * Setup options are built for roads, so a plan asks for its course's option even when
 * the car owns the other one, if it is clearly the better one tonight (the pre-race
 * garage buys and fits it; the other waits in storage for its own road). Otherwise the
 * player's choice stands and the plan moves on: the other option serves different
 * drivers (the body fork), or saves as much here (the turbos, Nikko's chassis).
 */
export function nextPick(save: GarageSave, trackId: number): TechNode | null {
  // A paid step (even one we cannot yet afford) must never hide a useful free swap.
  let purchase: TechNode | null = null;
  for (const id of courseTip(trackId).plan) {
    const node = techNode(id)!, state = partState(save, id), sibling = forkSibling(id);
    if (state === 'fitted' || state === 'locked') continue;
    if (sibling && save.owned.includes(sibling.id) && !worthRefit(node, sibling, trackId)) continue;
    if (state === 'stored') return node;
    purchase ??= node;
  }
  return purchase;
}

/** Practice has its own starting wallet and no chapter objective. Keep the story plan intact. */
export function practicePick(save: GarageSave, trackId: number, field: FieldId): TechNode | null {
  if (save.stock) return null;
  const pick = nextPick(save, trackId);
  // On Nikko, a cage fits the remainder after either ¥6,900 starter and helps in traffic.
  if (trackId === 2 && field === 'club' && (pick?.id === 'engine-intake' || pick?.id === 'turbo-controller')
    && partState(save, pick.id) === 'short' && partState(save, 'body-cage') === 'available') return techNode('body-cage')!;
  // The last two turbo cards round to 0.0 s on Hakone. Together they save
  // about 0.26 s in a finished Legends build. Leave those marginal gains
  // optional, but keep a prerequisite that leads to a larger upgrade.
  if (pick && RACE_GAINS[pick.id]![trackId] === 0) {
    const plan = courseTip(trackId).plan;
    if (!plan.slice(plan.indexOf(pick.id) + 1).some(id => !save.owned.includes(id) && RACE_GAINS[id]![trackId]! > 0)) return null;
  }
  // A finished car can try a different body for clean Legends runs. Respect a saved body choice.
  if (!pick && field === 'legends' && trackId !== 0 && partState(save, 'body-armor') === 'fitted'
    && !save.courseSetups?.[trackId]?.includes('body-armor')) return techNode('body-light')!;
  return pick;
}

/** Race results and the field comparison use the current wallet and prioritize a pinned project. */
export function nextPracticeStep(save: GarageSave, track: number, field: FieldId) {
  const goal = garageGoalProgress(save);
  const part = goal?.next ?? practicePick(save, track, field);
  if (!part) return null;
  const free = partState(save, part.id) === 'stored';
  return { part, goal: goal?.node, free, shortfall: free ? 0 : Math.max(0, part.cost - save.money) };
}

export interface PitRival {
  readonly name: Bilingual;
  /** Purchase order, or null for a stock car. */
  readonly style: RivalStyle | null;
  readonly value: number;
  /** The car's fitted parts in purchase order, and those new since the rival's previous race. */
  readonly parts: readonly string[];
  readonly added: readonly string[];
  /** The skill the driver races at tonight: the chapter's, with equal cars too (garage-grid.ts). */
  readonly skill: DriverSkill;
  /** The crew's read of the car and the driver tonight, and how to answer it; empty with equal cars, when every car on
   * the grid is the same stock car. */
  readonly read: readonly Bilingual[];
}
export interface PitBriefing {
  readonly chapter: StoryChapter;
  /** The chapter's Arcade circuit. */
  readonly trackId: number;
  readonly conditions: CourseConditions;
  readonly objective: Bilingual;
  /** The two non-crew cars. The five crew cars are always stock. */
  readonly rivals: readonly PitRival[];
  readonly tip: CourseTip;
  readonly pick: TechNode | null;
  /** Value of the player's fitted parts; zero with equal cars. */
  readonly build: number;
}
/** As `storyRivals` builds them: Rei Sorashiro boost, Toru Amamiya power. */
const STORY_RIVAL_SLOTS = [
  { slot: 5, rival: RIVALS[0]!, style: 'boost', budgets: STORY_REI, stand: { ja: '港のドライバー', en: 'The harbor driver' } },
  { slot: 7, rival: RIVALS[1]!, style: 'power', budgets: STORY_TORU, stand: { ja: 'SORAのゲスト', en: 'The SORA guest' } },
] as const;
const BOOST_PARTS = new Set(['turbo-controller', 'turbo-intercooler', 'turbo-big', 'turbo-twin', 'turbo-antilag']);
/** What the crew can tell from a rival's car and driving before tonight's race: whether its setup options suit the
 * road, how the driver uses the boost (and whether that changed), and one way to answer it. Built only from what the
 * race will use: the rival's fitted parts and its AI driver. */
export function rivalRead(name: Bilingual, parts: readonly string[], skill: DriverSkill, before: DriverSkill, trackId: number): Bilingual[] {
  const lines: Bilingual[] = [];
  if (!parts.length) lines.push({ ja: `${name.ja}はノーマル車。`, en: `${name.en} races a stock car.` });
  for (const id of parts) {
    const node = techNode(id)!, sibling = forkSibling(id);
    if (node.road === trackId) lines.push({ ja: `${name.ja}の${node.name.ja}は今夜の道向き。`, en: `${name.en}’s ${node.name.en.toLowerCase()} suits tonight’s road.` });
    else if (sibling?.road === trackId) lines.push({ ja: `${name.ja}の${node.name.ja}は今夜の道向きじゃない。`, en: `${name.en}’s ${node.name.en.toLowerCase()} is the wrong setup for tonight.` });
  }
  if (skill === 'club') lines.push({ ja: `${name.ja}はブーストを使わない。`, en: `${name.en} never fires the boost.` });
  else if (before === 'club') lines.push({ ja: `今夜の${name.ja}は本気だ。前が空けばブーストで抜きに来る。`, en: `Tonight ${name.en} drives flat out, and boosts past once the road ahead clears.` });
  else lines.push({ ja: `${name.ja}は前が空くとブーストで抜きに来る。`, en: `${name.en} boosts past as soon as the road ahead clears.` });
  const boosts = skill !== 'club' && parts.some(id => BOOST_PARTS.has(id));
  if (trackId === 2 && boosts) lines.push({ ja: '直線でブーストが来る。満タンで直線に入ろう。', en: 'Expect a burst on the straight: arrive there with a full tank.' });
  else if (trackId === 0 && !parts.some(id => techNode(id)!.road === 0)) lines.push({ ja: '箱根のコーナーなら勝てる。立ち上がりで前に出よう。', en: 'Hakone’s bends are where to take them: get ahead on the way out.' });
  else if (trackId === 1 && !parts.includes('chassis-rally')) lines.push({ ja: '雨の区間で差が出る。', en: 'The wet stretches are where you’ll catch them.' });
  return lines;
}
const plainName = (name: Bilingual): Bilingual => ({ ja: name.ja.replace(/（.*?）/, ''), en: name.en });
/** `chapterIndex` is the chapter's place in play order. Street-race chapters have no pre-race garage. */
export function pitBriefing(chapterIndex: number, save: GarageSave): PitBriefing {
  const chapter = CHAPTERS[chapterIndex];
  if (!chapter || chapter.trackId === undefined) throw new RangeError('Unknown Arcade chapter');
  // The rivals as tonight's race will run them: with equal cars, the chapter's drivers in stock cars.
  const trackId = chapter.trackId, { names: grid, rivals } = garageRace({ story: chapterIndex }, save.stock, STOCK_TUNE);
  return {
    chapter, trackId, conditions: courseConditions(trackId), objective: storyObjective(chapterIndex), tip: courseTip(trackId), pick: save.stock ? null : nextPick(save, trackId),
    build: save.stock ? 0 : buildValue(fittedParts(save)),
    rivals: STORY_RIVAL_SLOTS.map(({ slot, rival, style, budgets, stand }) => {
      const value = rivals[slot]!.value, name = grid[slot] === rival.name.ja ? plainName(rival.name) : stand;
      const parts = save.stock ? [] : rivalBuild(style, (budgets[chapter.id] ?? 0) * 1000);
      const previous = chapter.id > 0 && !save.stock ? rivalBuild(style, (budgets[chapter.id - 1] ?? 0) * 1000) : parts;
      const skill = rivals[slot]!.skill, before = chapter.id > 0 && !save.stock ? storyRivals(chapter.id - 1, 8, 6)[slot]!.skill : skill;
      return { name, style: value ? style : null, value, parts, added: parts.filter(id => !previous.includes(id)), skill, read: save.stock ? [] : rivalRead(name, parts, skill, before, trackId) };
    }),
  };
}

/** One setup fork as tonight's road sees it: both options, what each saves on this course (seconds a race, signed),
 * and which is the pick here. */
export interface SetupChoice {
  readonly fork: string;
  readonly options: readonly { readonly node: TechNode; readonly state: PartState; readonly tonight: number }[];
  /** The option that saves the most on tonight's course, or null when the two serve different drivers (the body
   * fork: lightweight for clean drivers, armour for drivers who hit things), whose seconds do not compare. */
  readonly best: string | null;
}
export function setupSheet(save: GarageSave, trackId: number): SetupChoice[] {
  const forks = [...new Set(TECH_NODES.flatMap(node => node.fork ? [node.fork] : []))];
  return forks.map(fork => {
    const options = TECH_NODES.filter(node => node.fork === fork).map(node => ({ node, state: partState(save, node.id), tonight: RACE_GAINS[node.id]![trackId]! }));
    const comparable = options.every(option => option.node.bestFor === options[0]!.node.bestFor);
    return { fork, options, best: comparable ? options.reduce((a, b) => b.tonight > a.tonight ? b : a).node.id : null };
  });
}
/** Seconds the crew's pick saves on tonight's course: for a setup option swapped in, against the option it replaces.
 * Null when no number holds: with equal cars, when no part changes the race, and for a swap between options measured
 * for different drivers. */
export function pickGain(save: GarageSave, pick: TechNode, trackId: number): number | null {
  if (save.stock) return null;
  const sibling = forkSibling(pick.id), gain = RACE_GAINS[pick.id]![trackId]!;
  if (!sibling || partState(save, sibling.id) !== 'fitted') return gain;
  return sibling.bestFor === pick.bestFor ? Math.round((gain - RACE_GAINS[sibling.id]![trackId]!) * 10) / 10 : null;
}
