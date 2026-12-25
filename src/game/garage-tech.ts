import type { Bilingual } from './story';
import type { DriverSkill } from './garage-ai';
import { TRACKS } from './rules';
import { PRACTICE_SECTORS } from './practice-sectors';
import { STOCK_TUNE, TUNE_BOUNDS, TUNE_FIELDS, type CarTune } from './tuned-engine';

/** The SORA Garage tech tree. Parts are bought with prize money from local
 * practice and story races and change only those garage races. Live XOR races
 * keep RaceV1's equal-performance car.
 */
export type BranchId = 'engine' | 'turbo' | 'chassis' | 'body';
/** Who gets the most from a part. Balance tests hold every tag to its promise. */
export type PartAudience = 'everyone' | 'boost' | 'drift' | 'recovery' | 'traffic' | 'clean';
export type TuneEffects = Partial<Record<keyof CarTune, number>>;
export interface TechBranch { readonly id: BranchId; readonly name: Bilingual; readonly crew: string; readonly role: Bilingual }
export interface TechNode {
  readonly id: string; readonly branch: BranchId; readonly tier: 1 | 2 | 3 | 4;
  /** Parts sharing a fork are alternative setups: own both, run one. */
  readonly fork?: string;
  /** The course (track id) where this setup option is the pick and its sibling is not: tests/garage-balance.test.ts
   * holds every option to it. Options without a road differ by driving style or by feel. */
  readonly road?: 0 | 1 | 2;
  readonly name: Bilingual; readonly note: Bilingual; readonly bestFor: PartAudience;
  readonly cost: number;
  /** Every listed part, plus at least one of `requiresAny` when present. */
  readonly requires: readonly string[]; readonly requiresAny?: readonly string[];
  readonly effects: TuneEffects;
}
export const AUDIENCES: Readonly<Record<PartAudience, Bilingual>> = {
  everyone: { ja: '誰にでも効く', en: 'EVERY DRIVER' }, boost: { ja: 'ブーストを使いこなす人に', en: 'BOOST USERS' },
  drift: { ja: 'ドリフトで走る人に', en: 'DRIFTERS' }, recovery: { ja: '雨・横風・コースアウトに', en: 'RAIN, WIND & RECOVERY' },
  traffic: { ja: '集団の中で', en: 'PACK RACING' }, clean: { ja: 'きれいに走れる人に', en: 'CLEAN DRIVERS' },
};
export const TECH_BRANCHES: readonly TechBranch[] = [
  { id: 'engine', name: { ja: 'エンジン', en: 'ENGINE' }, crew: 'aki', role: { ja: '最高速と加速。誰が乗っても効く。', en: 'Top speed and acceleration. Helps every driver.' } },
  { id: 'turbo', name: { ja: 'ターボ', en: 'TURBO' }, crew: 'jun', role: { ja: 'ブーストを長く、強く。使いどころを知る人ほど速い。', en: 'Longer, stronger boost. Rewards well-timed bursts.' } },
  { id: 'chassis', name: { ja: '足回り', en: 'CHASSIS' }, crew: 'daichi', role: { ja: 'コーナー・風・雨に強く。ドリフトでターボを溜める。', en: 'Steadier in corners, wind and rain. Drift to charge the turbo.' } },
  { id: 'body', name: { ja: 'ボディ', en: 'BODY' }, crew: 'yui', role: { ja: '接触や衝突に負けない。集団の中で速い。', en: 'Shrugs off contact and impacts. Quick in traffic.' } },
];
export const TECH_NODES: readonly TechNode[] = [
  { id: 'engine-intake', branch: 'engine', tier: 1, cost: 6900, requires: [], bestFor: 'everyone', effects: { topSpeed: 48, accel: 3 },
    name: { ja: '吸排気チューン', en: 'INTAKE & EXHAUST' }, note: { ja: '最高速と加速が少し伸びる。', en: 'A little more top speed and pull.' } },
  { id: 'engine-cams', branch: 'engine', tier: 2, cost: 15000, requires: ['engine-intake'], bestFor: 'everyone', effects: { topSpeed: 60, accel: 4 },
    name: { ja: 'ハイカム＆ポート研磨', en: 'CAMS & PORTED HEAD' }, note: { ja: '回転の上まで力が続く。', en: 'Power that keeps building up the rev range.' } },
  { id: 'engine-highrev', branch: 'engine', tier: 3, fork: 'engine-spec', road: 2, cost: 18000, requires: ['engine-cams'], bestFor: 'everyone', effects: { topSpeed: 96, accel: -2, coast: -3, offroadLoss: 10 },
    name: { ja: '高回転仕様', en: 'HIGH-REV SPEC' }, note: { ja: '長い直線でぐんと伸びる（日光向き）。低速の粘りが弱く、ガードレールで失速しやすい。', en: 'Big top speed for long straights (Nikko). Weaker pull out of hairpins. A scrape along the rail costs more speed.' } },
  { id: 'engine-torque', branch: 'engine', tier: 3, fork: 'engine-spec', road: 0, cost: 30000, requires: ['engine-cams'], bestFor: 'everyone', effects: { topSpeed: -60, accel: 10, traction: 12, offroadLoss: -5 },
    name: { ja: '低速トルク仕様', en: 'TORQUE SPEC' }, note: { ja: '低い回転から力が太く、コーナーの立ち上がりが速い（箱根向き）。そのぶん最高速は少し落ちる。', en: 'Fat low-end pull out of every corner (Hakone). Gives up a little top speed.' } },
  { id: 'engine-fulltune', branch: 'engine', tier: 4, cost: 66000, requires: ['turbo-intercooler'], requiresAny: ['engine-highrev', 'engine-torque'], bestFor: 'everyone', effects: { accel: 4, coast: -3, traction: 6 },
    name: { ja: 'フルチューンエンジン', en: 'FULL-TUNE ENGINE' }, note: { ja: 'バランス取りまで済ませた、組み上げたエンジンの完成形。どこからでも力強く、アクセルを戻しても速度が落ちにくい。', en: 'The finished, balanced and blueprinted engine: pulls from anywhere and keeps its speed when you lift.' } },

  { id: 'turbo-controller', branch: 'turbo', tier: 1, cost: 6900, requires: [], bestFor: 'boost', effects: { boostCost: -5, boostRecharge: 1 },
    name: { ja: 'ブーストコントローラー', en: 'BOOST CONTROLLER' }, note: { ja: '手動のブリーザー弁とAピラーのブースト計。1回のブーストが長く続き、回復も早い。', en: 'A manual bleed valve and a boost gauge on the pillar. Each burst lasts longer and refills sooner.' } },
  { id: 'turbo-intercooler', branch: 'turbo', tier: 2, cost: 9000, requires: ['turbo-controller'], bestFor: 'boost', effects: { boostRecharge: 1, boostSpeed: 60 },
    name: { ja: 'インタークーラー', en: 'INTERCOOLER' }, note: { ja: 'ブーストの回復が早く、少し強い。', en: 'Faster refill and a little more boost speed.' } },
  { id: 'turbo-big', branch: 'turbo', tier: 3, fork: 'turbo-spec', cost: 20000, requires: ['turbo-intercooler'], bestFor: 'boost', effects: { boostSpeed: 420, boostCost: -2, boostRecharge: -1 },
    name: { ja: '大型タービン', en: 'BIG TURBINE' }, note: { ja: '1回のブーストが長く、上まで力強く伸びる。そのぶん溜まるのは遅い。', en: 'Longer bursts that keep pulling right to the top. Slower to refill.' } },
  { id: 'turbo-twin', branch: 'turbo', tier: 3, fork: 'turbo-spec', cost: 20000, requires: ['turbo-intercooler'], bestFor: 'boost', effects: { boostKick: 10, boostRecharge: 1 },
    name: { ja: 'ツインターボ', en: 'TWIN TURBO' }, note: { ja: '短い直線で何度も使える。踏んだ瞬間から加速し、次のブーストもすぐ溜まる。', en: 'Quick refill for frequent bursts. Boost kicks in as soon as you press it.' } },
  { id: 'turbo-antilag', branch: 'turbo', tier: 4, cost: 58000, requires: ['engine-cams'], requiresAny: ['turbo-big', 'turbo-twin'], bestFor: 'boost', effects: { boostKick: 20, boostCost: -1 },
    name: { ja: 'アンチラグ', en: 'ANTI-LAG' }, note: { ja: '短い直線でも一気に加速。ブーストが少し長持ちする。', en: 'More push from the start of a burst, with a little extra time on boost.' } },

  { id: 'chassis-tyres', branch: 'chassis', tier: 1, cost: 12000, requires: [], bestFor: 'everyone', effects: { cornerLoad: -2, oilSteer: 4, traction: 6 },
    name: { ja: 'スポーツタイヤ', en: 'SPORT TYRES' }, note: { ja: 'コーナーと油膜で踏ん張り、出だしも良い。', en: 'Bite in corners and on oil; better launches.' } },
  { id: 'chassis-coilovers', branch: 'chassis', tier: 2, cost: 22000, requires: ['chassis-tyres'], bestFor: 'recovery', effects: { cornerLoad: -2, windLoad: -4, steer: 2, driftSteer: 4, accel: 1 },
    name: { ja: '車高調', en: 'COILOVERS' }, note: { ja: '横風とコーナーで流されにくい。', en: 'Less push from corners and crosswinds.' } },
  { id: 'chassis-touge', branch: 'chassis', tier: 3, fork: 'chassis-spec', road: 0, cost: 34000, requires: ['chassis-coilovers'], bestFor: 'everyone', effects: { cornerLoad: -1, dryDamping: -2, rainSteer: -3, driftCharge: 12, driftSteer: 4, steer: 2 },
    name: { ja: '峠セッティング', en: 'TOUGE SETUP' }, note: { ja: '乾いた路面で強く食いつく（箱根向き）。コーナーでドリフトを保つとターボが溜まる。硬い足なので雨ではグリップが増えない。', en: 'Bites hard on a dry road (Hakone); hold a drift through a corner to refill the turbo. Too stiff to grip any better in the rain.' } },
  { id: 'chassis-rally', branch: 'chassis', tier: 3, fork: 'chassis-spec', road: 1, cost: 36000, requires: ['chassis-coilovers'], bestFor: 'everyone', effects: { rainSteer: 4, wetDamping: -1, offroadLoss: -20, windLoad: -4, traction: 6 },
    name: { ja: 'ラリーセッティング', en: 'RALLY SETUP' }, note: { ja: '雨と横風に強く、ガードレールに当たっても失速しにくい（横浜向き）。乾いた路面のグリップは変わらない。', en: 'Grips in the rain and crosswinds, and keeps speed along the rails (Yokohama). No extra grip on a dry road.' } },
  { id: 'chassis-lsd', branch: 'chassis', tier: 4, cost: 84000, requires: ['turbo-controller'], requiresAny: ['chassis-touge', 'chassis-rally'], bestFor: 'drift', effects: { driftCharge: 8, accel: 4, traction: 16 },
    name: { ja: '機械式LSD', en: 'MECHANICAL LSD' }, note: { ja: '立ち上がりが鋭く、ドリフトでターボが溜まる。', en: 'Sharper exits; drifting refills the turbo.' } },

  { id: 'body-cage', branch: 'body', tier: 1, cost: 5100, requires: [], bestFor: 'everyone', effects: { contactLoss: -25, treeLoss: -200, signLoss: -80, traction: 6 },
    name: { ja: 'ロールケージ', en: 'ROLL CAGE' }, note: { ja: '接触や衝突のダメージが減り、硬いボディで出だしも鋭い。', en: 'Less damage from contact and impacts; a stiffer shell launches harder.' } },
  { id: 'body-bumpers', branch: 'body', tier: 2, cost: 7300, requires: ['body-cage'], bestFor: 'everyone', effects: { contactLoss: -25, signLoss: -40, traction: 4 },
    name: { ja: '強化バンパー', en: 'REINFORCED BUMPERS' }, note: { ja: '押し合いに強く、立て直しが早い。', en: 'Stronger in a shove; quicker to recover.' } },
  { id: 'body-light', branch: 'body', tier: 3, fork: 'body-spec', cost: 42000, requires: ['body-bumpers'], bestFor: 'clean', effects: { accel: 5, cornerLoad: -2, treeLoss: 150, signLoss: 60, offroadLoss: 10 },
    name: { ja: '軽量化', en: 'LIGHTWEIGHT' }, note: { ja: '加速もコーナーも鋭い。そのかわりガードレールや衝突にとても弱い。きれいに走れる人に。', en: 'Sharper acceleration and cornering, but badly punished on the rails and in impacts. For clean drivers.' } },
  { id: 'body-armor', branch: 'body', tier: 3, fork: 'body-spec', cost: 25000, requires: ['body-bumpers'], bestFor: 'recovery', effects: { contactLoss: -30, offroadLoss: -25, treeLoss: -150, signLoss: -80, traction: 4, windLoad: -4 },
    name: { ja: '鉄板補強', en: 'STEEL ARMOR' }, note: { ja: 'ガードレールで失速せず、横風や衝突にも負けない。まだ壁に当たる人に。', en: 'Slides along the rails, shrugs off crosswinds and impacts. For drivers who still meet the walls.' } },
  { id: 'body-windtunnel', branch: 'body', tier: 4, cost: 75000, requires: ['chassis-coilovers'], requiresAny: ['body-light', 'body-armor'], bestFor: 'traffic', effects: { draft: 160, topSpeed: 12, cornerLoad: -1 },
    name: { ja: '風洞仕上げ', en: 'WIND-TUNNEL BODY' }, note: { ja: '空気抵抗が減り、ダウンフォースで踏ん張る。前の車の真後ろで加速する。', en: 'Less drag, more downforce; slipstream right behind another car.' } },
];
const nodes = new Map(TECH_NODES.map(node => [node.id, node]));
export const techNode = (id: string): TechNode | undefined => nodes.get(id);

/** STOCK_TUNE plus every listed part's effects, clamped to the engine's bounds. */
export function tuneFor(ids: Iterable<string>): CarTune {
  const tune: Record<keyof CarTune, number> = { ...STOCK_TUNE };
  for (const id of ids) {
    const node = nodes.get(id); if (!node) throw new RangeError(`Unknown garage part: ${id}`);
    for (const [field, delta] of Object.entries(node.effects) as [keyof CarTune, number][]) tune[field] += delta;
  }
  for (const field of TUNE_FIELDS) tune[field] = Math.min(TUNE_BOUNDS[field][1], Math.max(TUNE_BOUNDS[field][0], tune[field]));
  return Object.freeze(tune);
}
export const buildValue = (ids: Iterable<string>): number => [...ids].reduce((sum, id) => sum + (nodes.get(id)?.cost ?? 0), 0);

// ---- Saved garage ------------------------------------------------------------

export type FieldId = 'club' | 'touge' | 'championship' | 'legends';
export interface GarageSave {
  readonly version: 1;
  readonly money: number; readonly earned: number;
  readonly owned: readonly string[];
  /** Fork → the owned option currently fitted. */
  readonly setup: Readonly<Record<string, string>>;
  /** Run the equal-performance stock car in practice and story. */
  readonly stock: boolean;
  readonly fields: readonly FieldId[];
  /** Story chapters whose one-time clear bonus has been paid. */
  readonly cleared: readonly number[];
  /** A part the player is saving for: the notebook keeps its whole remaining bill in view. */
  readonly goal?: string;
  /** The player's preferred tier III route to that goal, until either option is owned. */
  readonly goalVia?: string;
  /** The switchable parts the driver chose for each course. Loading them is always explicit. */
  readonly courseSetups?: Readonly<Record<number, readonly string[]>>;
}
/** Enough for one first-tier part, so the first visit can start the build. */
export const STARTING_FUNDS = 12000;
export const MAX_FUNDS = 99_999_999;
export const newGarage = (): GarageSave => ({ version: 1, money: STARTING_FUNDS, earned: 0, owned: [], setup: {}, stock: false, fields: ['club'], cleared: [] });

/** Restore local progress, dropping anything this build does not recognise. */
export function readGarage(value: unknown): GarageSave {
  const fresh = newGarage();
  if (!value || typeof value !== 'object' || (value as GarageSave).version !== 1) return fresh;
  const v = value as Partial<GarageSave>;
  const money = Number.isSafeInteger(v.money) && v.money! >= 0 ? Math.min(v.money!, MAX_FUNDS) : fresh.money;
  const earned = Number.isSafeInteger(v.earned) && v.earned! >= 0 ? v.earned! : 0;
  const known = Array.isArray(v.owned) ? [...new Set(v.owned.filter((id): id is string => typeof id === 'string' && nodes.has(id)))] : [];
  // A part survives only if its requirements survive, so the tree stays consistent.
  const owned: string[] = [];
  for (let changed = true; changed;) {
    changed = false;
    for (const id of known) if (!owned.includes(id) && requirementsMet(owned, nodes.get(id)!)) { owned.push(id); changed = true; }
  }
  const setup: Record<string, string> = {};
  for (const node of TECH_NODES) if (node.fork && owned.includes(node.id) && !setup[node.fork]) setup[node.fork] = node.id;
  if (v.setup && typeof v.setup === 'object') for (const [fork, id] of Object.entries(v.setup)) if (nodes.get(id)?.fork === fork && owned.includes(id)) setup[fork] = id;
  const fields = PRACTICE_FIELDS.filter(field => field.id === 'club' || Array.isArray(v.fields) && v.fields.includes(field.id)).map(field => field.id);
  const cleared = Array.isArray(v.cleared) ? [...new Set(v.cleared.filter(n => Number.isInteger(n) && n >= 0 && n < 64))].sort((a, b) => a - b) : [];
  const save = { ...fresh, money, earned, owned: TECH_NODES.filter(node => owned.includes(node.id)).map(node => node.id), setup, stock: v.stock === true, fields, cleared };
  return setGarageGoal(withCourseSetups(save, v.courseSetups), v.goal, v.goalVia);
}
/** Pin a project without buying anything. Either setup satisfies a capstone even if the player later changes plans. */
export function setGarageGoal(save: GarageSave, goal?: string, via?: string): GarageSave {
  const { goal: _goal, goalVia: _via, ...garage } = save;
  const target = goal && nodes.get(goal);
  if (!target || save.owned.includes(target.id)) return garage;
  const options = target.requiresAny;
  return via && options?.includes(via) && !options.some(id => save.owned.includes(id))
    ? { ...garage, goal: target.id, goalVia: via }
    : { ...garage, goal: target.id };
}
function requirementsMet(owned: readonly string[], node: TechNode): boolean {
  return node.requires.every(id => owned.includes(id)) && (!node.requiresAny || node.requiresAny.some(id => owned.includes(id)));
}
/** What still stands between the garage and a part: every missing required part, and the setup options of which any
 * one will do (empty when the garage owns one, or the part needs none). */
export function missingRequirements(save: GarageSave, id: string): { readonly all: TechNode[]; readonly any: TechNode[] } {
  const node = nodes.get(id); if (!node) return { all: [], any: [] };
  return {
    all: node.requires.filter(req => !save.owned.includes(req)).map(req => nodes.get(req)!),
    any: node.requiresAny && !node.requiresAny.some(req => save.owned.includes(req)) ? node.requiresAny.map(req => nodes.get(req)!) : [],
  };
}
/** The other option of a part's setup fork. */
export const forkSibling = (id: string): TechNode | undefined => {
  const node = nodes.get(id);
  return node?.fork ? TECH_NODES.find(other => other.fork === node.fork && other.id !== id) : undefined;
};
/** Everything the garage still has to buy to own a part, in an order the tree allows, and what it costs: the part's
 * whole project, not just its sticker. Use the chosen route for a pinned project, otherwise the cheapest one. */
export function projectParts(save: GarageSave, id: string, via = save.goal === id ? save.goalVia : undefined): TechNode[] {
  const owned = new Set(save.owned), plan: TechNode[] = [];
  const route = (part: string, have: ReadonlySet<string>): string[] => {
    if (have.has(part)) return [];
    const node = nodes.get(part)!, steps: string[] = [], seen = new Set(have);
    const add = (ids: string[]) => { for (const step of ids) if (!seen.has(step)) { seen.add(step); steps.push(step); } };
    // Start on the target branch. A driver aiming for the LSD can start with tyres on opening night.
    if (node.requiresAny && !node.requiresAny.some(req => seen.has(req))) {
      const choices = part === id && via && node.requiresAny.includes(via) ? [via] : node.requiresAny;
      const options = choices.map(req => route(req, seen));
      add(options.reduce((best, option) => buildValue(option) < buildValue(best) ? option : best));
    }
    for (const req of node.requires) add(route(req, seen));
    add([part]);
    return steps;
  };
  if (!nodes.has(id)) return plan;
  for (const step of route(id, owned)) plan.push(nodes.get(step)!);
  return plan;
}
/** The notebook and race results share the same bill and next purchase for a pinned project. */
export function garageGoalProgress(save: GarageSave) {
  const node = save.goal && techNode(save.goal);
  if (!node || save.stock) return null;
  const steps = projectParts(save, node.id);
  // Prefer the first affordable part in route order. Otherwise save for the nearest unlocked step.
  let next: TechNode | undefined;
  for (const step of steps) {
    const state = partState(save, step.id);
    if (state === 'available') { next = step; break; }
    if (state === 'short' && (!next || step.cost < next.cost)) next = step;
  }
  if (!next) return null;

  // Count a qualifying setup once, regardless of what is fitted. With both owned,
  // projectParts picks the cheaper route, so a free swap never changes the bill.
  const owned = node.requiresAny?.filter(id => save.owned.includes(id)) ?? [];
  const via = !owned.length ? save.goalVia : owned.length === 1 ? owned[0] : undefined;
  const cost = buildValue(projectParts(newGarage(), node.id, via).map(step => step.id));
  const total = buildValue(steps.map(step => step.id)), invested = cost - total;
  const built = Math.floor(100 * invested / cost);
  const covered = Math.min(100, Math.floor(100 * (invested + save.money) / cost));
  return { node, steps, total, next, cost, invested, built, covered, shortfall: Math.max(0, next.cost - save.money) };
}
/** Preview the fitted car at the end of the selected project. Stored options replace their sibling for free. */
export function projectTune(save: GarageSave, id: string): CarTune {
  const node = techNode(id);
  if (!node) throw new RangeError(`Unknown garage part: ${id}`);
  const fitted = fittedParts(save);
  if (fitted.includes(id)) return tuneFor(fitted);
  const parts = save.owned.includes(id) ? [id] : projectParts(save, id).map(step => step.id);
  return tuneFor(fitted.filter(part => !node.fork || techNode(part)!.fork !== node.fork).concat(parts));
}
export type PartState = 'fitted' | 'stored' | 'available' | 'short' | 'locked';
/** Fitted parts change the car; a stored part is the unused option of an owned fork. */
export function partState(save: GarageSave, id: string): PartState {
  const node = nodes.get(id); if (!node) throw new RangeError(`Unknown garage part: ${id}`);
  if (save.owned.includes(id)) return !node.fork || save.setup[node.fork] === id ? 'fitted' : 'stored';
  if (!requirementsMet(save.owned, node)) return 'locked';
  return save.money >= node.cost ? 'available' : 'short';
}
/** Pay for a part and fit it. A fork option is fitted only when the car has neither option of that fork fitted: one
 * bought while the other option is fitted goes into storage, and the fitted one stays until the player swaps
 * (`fitPart`, free). */
export function buyPart(save: GarageSave, id: string): GarageSave {
  const node = nodes.get(id), state = node && partState(save, id);
  if (!node || state === 'fitted' || state === 'stored') throw new Error('この部品はもう持っています。 / You already own this part.');
  if (state === 'locked') throw new Error('先に必要な部品を組もう。 / Fit the required parts first.');
  if (state === 'short') throw new Error('賞金が足りません。 / Not enough prize money yet.');
  const next = { ...save, money: save.money - node.cost, owned: TECH_NODES.filter(n => n.id === id || save.owned.includes(n.id)).map(n => n.id), setup: node.fork && !save.setup[node.fork] ? { ...save.setup, [node.fork]: id } : save.setup };
  return save.goal ? setGarageGoal(next, save.goal, save.goalVia) : next;
}
/** Swap an owned fork option into the car. */
export function fitPart(save: GarageSave, id: string): GarageSave {
  const node = nodes.get(id);
  if (!node?.fork || !save.owned.includes(id)) throw new Error('持っている選択式の部品だけ付け替えられます。 / Only owned setup options can be swapped.');
  return { ...save, setup: { ...save.setup, [node.fork]: id } };
}
export function fittedParts(save: GarageSave): string[] { return save.owned.filter(id => partState(save, id) === 'fitted'); }
/** The car a garage race uses: stock when the driver chose equal performance. */
export function garageTune(save: GarageSave): CarTune { return save.stock ? STOCK_TUNE : tuneFor(fittedParts(save)); }

/** Course setups remember only choices between two owned parts. A preset never buys
 * a missing part or changes a fork that the player unlocked after saving it. */
export function switchableParts(save: GarageSave): TechNode[] {
  return TECH_NODES.filter(node => node.fork && save.setup[node.fork] === node.id && save.owned.includes(forkSibling(node.id)!.id));
}
function withCourseSetups(save: GarageSave, raw: GarageSave['courseSetups']): GarageSave {
  const { courseSetups: _old, ...garage } = save;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return garage;
  const courseSetups: Record<number, string[]> = {};
  for (const { id: track } of TRACKS) {
    const ids = raw[track];
    if (!Array.isArray(ids)) continue;
    const choices = TECH_NODES.filter(node => {
      if (!node.fork || !ids.includes(node.id) || !save.owned.includes(node.id)) return false;
      const other = forkSibling(node.id)!;
      return save.owned.includes(other.id) && !ids.includes(other.id);
    });
    if (choices.length) courseSetups[track] = choices.map(node => node.id);
  }
  return Object.keys(courseSetups).length ? { ...garage, courseSetups } : garage;
}
export function saveCourseSetup(save: GarageSave, track: number): GarageSave {
  if (save.stock || !TRACKS.some(course => course.id === track)) return save;
  const parts = switchableParts(save);
  if (!parts.length) return save;
  return { ...save, courseSetups: { ...save.courseSetups, [track]: parts.map(node => node.id) } };
}
export function restoreCourseSetup(save: GarageSave, track: number): GarageSave {
  const ids = save.courseSetups?.[track];
  return !save.stock && ids && TRACKS.some(course => course.id === track) ? ids.reduce(fitPart, save) : save;
}
export function clearCourseSetup(save: GarageSave, track: number): GarageSave {
  if (save.stock || !save.courseSetups?.[track] || !TRACKS.some(course => course.id === track)) return save;
  const { [track]: _removed, ...remaining } = save.courseSetups;
  return withCourseSetups(save, remaining);
}

/** Receipts live only for one notebook visit. Undo in reverse purchase order so that a part
 * can never disappear from under a later purchase that needs it. */
export class GarageVisit {
  #receipts: { part: TechNode; before: GarageSave; after: GarageSave }[] = [];
  end(): void { this.#receipts.length = 0; }

  latest(save: GarageSave): TechNode | undefined {
    const receipt = this.#receipts.at(-1);
    // Free swaps, goals and Equal Cars preserve the owned list. A reload creates a new list.
    if (!receipt || save.owned !== receipt.after.owned || save.money !== receipt.after.money || save.earned !== receipt.after.earned) return undefined;
    return receipt.part;
  }
  buy(save: GarageSave, id: string, fit = false): GarageSave {
    const bought = buyPart(save, id);
    const after = fit && partState(bought, id) === 'stored' ? fitPart(bought, id) : bought;
    if (!this.latest(save)) this.end();
    this.#receipts.push({ part: techNode(id)!, before: save, after });
    return after;
  }
  undo(save: GarageSave, id: string): GarageSave {
    if (this.latest(save)?.id !== id) return save;
    const { before, after, part } = this.#receipts.pop()!;
    const setup = { ...save.setup };
    if (part.fork && setup[part.fork] === id) {
      const previous = before.setup[part.fork];
      if (previous) setup[part.fork] = previous;
      else delete setup[part.fork];
    }
    // Bring back a pin cleared by this purchase. Respect a different goal chosen since then.
    const pin = save.goal === after.goal && save.goalVia === after.goalVia ? before : save;
    const restored = withCourseSetups({ ...save, owned: before.owned, money: before.money, setup }, save.courseSetups);
    return setGarageGoal(restored, pin.goal, pin.goalVia);
  }
}

// ---- Opponents --------------------------------------------------------------------

/** Purchase orders for opponent builds. Only one option of each fork appears in a list. */
export type RivalStyle = 'power' | 'boost' | 'tough';
const STYLE_ORDER: Readonly<Record<RivalStyle, readonly string[]>> = {
  power: ['engine-intake', 'body-cage', 'engine-cams', 'chassis-tyres', 'engine-highrev', 'body-bumpers', 'turbo-controller', 'turbo-intercooler', 'chassis-coilovers', 'body-light', 'chassis-touge', 'engine-fulltune', 'turbo-big', 'body-windtunnel', 'turbo-antilag', 'chassis-lsd'],
  boost: ['turbo-controller', 'engine-intake', 'turbo-intercooler', 'body-cage', 'turbo-twin', 'engine-cams', 'chassis-tyres', 'body-bumpers', 'chassis-coilovers', 'engine-highrev', 'body-light', 'turbo-antilag', 'chassis-rally', 'engine-fulltune', 'body-windtunnel', 'chassis-lsd'],
  tough: ['body-cage', 'engine-intake', 'body-bumpers', 'chassis-tyres', 'engine-cams', 'body-armor', 'chassis-coilovers', 'engine-torque', 'turbo-controller', 'turbo-intercooler', 'chassis-rally', 'engine-fulltune', 'body-windtunnel', 'turbo-twin', 'turbo-antilag', 'chassis-lsd'],
};
/** Buy down the style's list within budget, skipping parts not yet unlockable. */
export function rivalBuild(style: RivalStyle, budget: number): string[] {
  const owned: string[] = []; let left = budget;
  for (let bought = true; bought;) {
    bought = false;
    for (const id of STYLE_ORDER[style]) {
      const node = nodes.get(id)!;
      if (!owned.includes(id) && node.cost <= left && requirementsMet(owned, node)) { owned.push(id); left -= node.cost; bought = true; break; }
    }
  }
  return owned;
}
export interface Rival { readonly skill: DriverSkill; readonly tune: CarTune; readonly value: number }
export interface PracticeField {
  readonly id: FieldId; readonly name: Bilingual; readonly note: Bilingual;
  /** Purse multiplier in percent. */
  readonly prize: number;
  /** Typical rival build value; the grid spreads from 40% to 160% of it. */
  readonly budget: number;
  readonly skills: readonly DriverSkill[]; readonly styles: readonly RivalStyle[];
}
export const PRACTICE_FIELDS: readonly PracticeField[] = [
  { id: 'club', name: { ja: 'クラブ走行会', en: 'CLUB NIGHT' }, note: { ja: '仲間と常連、みんなノーマル車。まずはここから。', en: 'Your crew and the club regulars, all in stock cars. Start here.' }, prize: 100, budget: 0, skills: ['club', 'club', 'pro'], styles: ['power'] },
  { id: 'touge', name: { ja: '峠バトル', en: 'TOUGE BATTLE' }, note: { ja: '手を入れた車が混じる。', en: 'Some rivals have started tuning.' }, prize: 160, budget: 60000, skills: ['club', 'pro'], styles: ['power', 'tough', 'boost'] },
  { id: 'championship', name: { ja: '選手権', en: 'CHAMPIONSHIP' }, note: { ja: '本気のチューンと本気の走り。', en: 'Serious builds, serious drivers.' }, prize: 240, budget: 154000, skills: ['pro'], styles: ['boost', 'power', 'tough'] },
  { id: 'legends', name: { ja: '伝説の夜', en: 'LEGENDS' }, note: { ja: '完成した車と、峠の伝説たち。', en: 'Finished machines and touge legends.' }, prize: 340, budget: 250000, skills: ['pro', 'ace'], styles: ['power', 'boost', 'tough'] },
];
export const practiceField = (id: FieldId): PracticeField => PRACTICE_FIELDS.find(field => field.id === id) ?? PRACTICE_FIELDS[0]!;
export function previousPracticeField(save: GarageSave, field: FieldId): PracticeField | undefined {
  const previous = PRACTICE_FIELDS[PRACTICE_FIELDS.findIndex(f => f.id === field) - 1];
  return !save.stock && previous && save.fields.includes(previous.id) ? previous : undefined;
}
/** Rivals for every slot except the player's, strongest builds spread through the grid. */
export function fieldRivals(id: FieldId, players: number, playerSlot: number): (Rival | null)[] {
  const field = practiceField(id);
  let index = 0;
  return Array.from({ length: players }, (_, slot) => {
    if (slot === playerSlot) return null;
    const i = index++, spread = 40 + Math.round(120 * i / Math.max(1, players - 2));
    const build = rivalBuild(field.styles[i % field.styles.length]!, Math.round(field.budget * spread / 100));
    return { skill: field.skills[i % field.skills.length]!, tune: tuneFor(build), value: buildValue(build) };
  });
}
/** Rival build budgets by Arcade chapter id (story.ts), in thousands of yen. Rei Sorashiro
 * races from ID 2 and Toru Amamiya from ID 3, matching the story grid. Every Arcade chapter
 * opens with the pre-race garage, so the budgets assume a player who upgrades:
 * Rei keeps pace with the crew's picks and contests the lead through Act 3.
 * Toru drives his best race in the showdown (ID 10), which needs parts. Rei fits the lightweight
 * body for the showdown and the rally setup, the Yokohama road's, only for the finale at Nikko.
 * At Nikko in Act 2 (ID 5) she races the twin turbo she has just fitted and nothing else new:
 * ¥55k leaves no room for the sport tyres beside the ¥20k turbo. The street-race
 * chapters run equal cars and pay no prize money, so story `chapter` values here and in
 * `raceAward`/`applyAward` are chapter ids.
 */
export const STORY_REI = [0, 0, 10, 20, 35, 55, 100, 120, 140, 140, 200, 220] as const;
export const STORY_TORU = [0, 0, 0, 10, 20, 30, 40, 50, 60, 70, 60, 100] as const;
/** Story rivals tune up as the plot escalates; the crew drive stock cars. */
export function storyRivals(chapter: number, players: number, playerSlot: number, reiSlot = 5, toruSlot = 7): (Rival | null)[] {
  const rei = (STORY_REI[chapter] ?? 0) * 1000, toru = (STORY_TORU[chapter] ?? 0) * 1000;
  return Array.from({ length: players }, (_, slot): Rival | null => {
    if (slot === playerSlot) return null;
    const build = slot === reiSlot ? rivalBuild('boost', rei) : slot === toruSlot ? rivalBuild('power', toru) : [];
    return { skill: slot === reiSlot && rei || slot === toruSlot && chapter === 10 ? 'pro' : 'club', tune: tuneFor(build), value: buildValue(build) };
  });
}

// ---- Prize money -------------------------------------------------------------------

/** 8-car purse by finishing place. Smaller grids use the matching share of the scale. */
export const PURSE: readonly number[] = [6000, 4500, 3500, 2800, 2200, 1700, 1300, 1000];
// Tuned fields: ease the drop below the podium. A newly promoted driver can
// make progress with a weaker car. Club Night and story retain the original scale.
const TUNED_PURSE = [...PURSE.slice(0, 3), 3100, 2700, 2300, 1900, 1500];
const fieldPurse = (field: FieldId | null) => field && field !== 'club' ? TUNED_PURSE : PURSE;
export const CLEAN_BONUS = 1000;
/** A stock run takes about 170 / 145 / 85 seconds. Allow for the same time between races on
 * each course. A fixed bonus rewards longer courses without rewarding slow finishes. */
const PRACTICE_COURSE_PERCENT: readonly number[] = [180, 150, 100];
function practicePercent(field: FieldId, trackId?: number): number {
  const course = trackId === undefined ? 100 : PRACTICE_COURSE_PERCENT[trackId];
  if (course === undefined) throw new RangeError('Unknown practice course');
  return practiceField(field).prize * course / 100;
}
const scaledPrize = (amount: number, percent: number) => Math.round(amount * percent / 100);
/** Show the first-place purse and the separate clean-run bonus before a practice race. */
export function practicePrizes(field: FieldId, trackId: number): { win: number; clean: number } {
  const percent = practicePercent(field, trackId);
  return { win: scaledPrize(PURSE[0]!, percent), clean: scaledPrize(CLEAN_BONUS, percent) };
}

export type PracticeTarget = { place: number } | { wins: number };
/** Lowest finish that covers a gap in the eight-car practice grid. For a larger
 * gap, show a way to fund it over multiple races at this field and course. */
export function practiceTargets(field: FieldId, trackId: number, shortfall: number) {
  if (!Number.isSafeInteger(shortfall) || shortfall <= 0) throw new RangeError('Expected a positive prize shortfall');
  const percent = practicePercent(field, trackId);
  const { win, clean } = practicePrizes(field, trackId), purse = fieldPurse(field);
  const target = (bonus: number): PracticeTarget => {
    for (let place = purse.length; place >= 1; place--) {
      if (scaledPrize(purse[place - 1]!, percent) + bonus >= shortfall) return { place };
    }
    return { wins: Math.ceil(shortfall / (win + bonus)) };
  };
  const standard = target(0), withBonus = target(clean);
  // Quote the minimum number of clean sectors needed at the lower placing
  // (or in total over the shorter run of wins). Each sector pays the same.
  const base = 'place' in withBonus ? scaledPrize(purse[withBonus.place - 1]!, percent) : withBonus.wins * win;
  const sectors = Math.max(0, Math.ceil((shortfall - base) / (clean / PRACTICE_SECTORS)));
  return { standard, clean: withBonus, sectors };
}
export const storyClearBonus = (chapter: number): number => 8000 + chapter * 1500;
export interface RaceAward {
  readonly purse: number; readonly clean: number; readonly chapter: number;
  readonly total: number; readonly unlocked: FieldId | null;
}
export interface RaceOutcome {
  readonly place: number; readonly cars: number;
  /** Practice field, or null for a story chapter. */
  readonly field: FieldId | null; readonly chapter?: number; readonly objective?: boolean;
  /** Practice pays a course premium when specified. Story always uses its own rate. */
  readonly trackId?: number;
  /** Wrecks and timeouts have a ranking but no finish. A placing alone describes a completed race. */
  readonly finished?: boolean;
  /** No hard impacts and at most one second off the road. */
  readonly clean: boolean;
  /** Practice splits the full clean bonus across four distance sectors. Story
   * and callers with only a whole-race result use the original flag. */
  readonly cleanSectors?: number;
}
export function raceAward(save: GarageSave, outcome: RaceOutcome): RaceAward {
  const { place, cars, field } = outcome;
  if (!Number.isInteger(cars) || cars < 2 || cars > 8 || !Number.isInteger(place) || place < 1 || place > cars) throw new RangeError('Invalid race placing');
  if (outcome.finished === false) return { purse: 0, clean: 0, chapter: 0, total: 0, unlocked: null };
  const percent = field ? practicePercent(field, outcome.trackId) : 120;
  const scale = fieldPurse(field);
  const share = scale[Math.round((place - 1) * (scale.length - 1) / (cars - 1))]!;
  const sectors = field && outcome.cleanSectors !== undefined ? outcome.cleanSectors : outcome.clean ? PRACTICE_SECTORS : 0;
  if (!Number.isInteger(sectors) || sectors < 0 || sectors > PRACTICE_SECTORS) throw new RangeError('Invalid clean sector count');
  const purse = scaledPrize(share, percent), clean = scaledPrize(CLEAN_BONUS * sectors / PRACTICE_SECTORS, percent);
  const chapter = field === null && outcome.objective && Number.isInteger(outcome.chapter) && !save.cleared.includes(outcome.chapter!) ? storyClearBonus(outcome.chapter!) : 0;
  const next = field && place <= 3 ? PRACTICE_FIELDS[PRACTICE_FIELDS.findIndex(f => f.id === field) + 1]?.id ?? null : null;
  return { purse, clean, chapter, total: purse + clean + chapter, unlocked: next && !save.fields.includes(next) ? next : null };
}
export function applyAward(save: GarageSave, award: RaceAward, chapter?: number): GarageSave {
  return {
    ...save, money: Math.min(MAX_FUNDS, save.money + award.total), earned: save.earned + award.total,
    fields: award.unlocked ? PRACTICE_FIELDS.filter(f => save.fields.includes(f.id) || f.id === award.unlocked).map(f => f.id) : save.fields,
    cleared: award.chapter && chapter !== undefined ? [...save.cleared, chapter].sort((a, b) => a - b) : save.cleared,
  };
}
