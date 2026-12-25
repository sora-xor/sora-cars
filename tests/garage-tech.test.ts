import test from 'node:test';
import assert from 'node:assert/strict';
import { botControl, copyRace, createRace, raceFinished, stepRace, validateReplay, type ReplayV1 } from '../src/game/engine';
import { RACE_RULES_HASH } from '../src/game/environment';
import { GARAGE_RULES, isGarageReplay, localReplayState, validateLocalReplay, type GarageReplayV1 } from '../src/game/garage-replay';
import { environmentContacts } from '../src/game/environment-events';
import { CONTROL as C } from '../src/game/rules';
import { raceRoad } from '../src/game/race-roads';
import { RACE_ROAD } from '../src/game/race-roads-table';
import { vehicleSpec } from '../src/game/drive/vehicle';
import { DRAFT_RANGE, STOCK_TUNE, TRACTION_SPEED, TUNE_BOUNDS, TUNE_FIELDS, inWake, isStockTune, stepTunedRace, validateTune, type CarTune } from '../src/game/tuned-engine';
import {
  GarageVisit, MAX_FUNDS, PRACTICE_FIELDS, PURSE, STARTING_FUNDS, STORY_TORU, TECH_BRANCHES, TECH_NODES, applyAward, buildValue, buyPart, fieldRivals,
  fitPart, fittedParts, garageTune, missingRequirements, newGarage, partState, practicePrizes, projectParts, projectTune, raceAward, readGarage, rivalBuild, setGarageGoal, storyClearBonus, storyRivals, techNode, tuneFor,
  type GarageSave,
} from '../src/game/garage-tech';

const tuned = (changes: Partial<CarTune>): CarTune[] => [{ ...STOCK_TUNE, ...changes }, STOCK_TUNE];
const rich = (owned: string[] = []): GarageSave => ({ ...newGarage(), money: MAX_FUNDS, owned });

test('the stock tune reproduces native RaceV1 tick for tick, including every contact', () => {
  let seed = 7;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (const trackId of [0, 1, 2]) for (const players of [2, 5, 8]) for (const noisy of [false, true]) {
    const native = createRace(trackId, players), garage = copyRace(native), tunes = native.cars.map(() => STOCK_TUNE);
    while (!raceFinished(native)) {
      const row = native.cars.map(car => noisy && random() < 0.2 ? Math.floor(random() * 64) : botControl(native, car.slot));
      stepRace(native, row); stepTunedRace(garage, row, tunes);
      assert.deepEqual(garage, native, `track ${trackId}, ${players} cars, tick ${native.tick}`);
      assert.deepEqual(environmentContacts(garage), environmentContacts(native));
    }
  }
});

test('tunes are validated, bounded and the garage-only mechanics are zero at stock', () => {
  assert.ok(isStockTune(STOCK_TUNE));
  assert.deepEqual(validateTune({ ...STOCK_TUNE }), STOCK_TUNE);
  for (const field of ['boostKick', 'driftCharge', 'draft', 'traction'] as const) assert.equal(STOCK_TUNE[field], 0);
  for (const field of TUNE_FIELDS) {
    const [lo, hi] = TUNE_BOUNDS[field];
    assert.ok(lo <= STOCK_TUNE[field] && STOCK_TUNE[field] <= hi, field);
    assert.throws(() => validateTune({ ...STOCK_TUNE, [field]: hi + 1 }));
  }
  assert.throws(() => validateTune({ ...STOCK_TUNE, extra: 1 }));
  assert.throws(() => validateTune({ ...STOCK_TUNE, topSpeed: 2400.5 }));
  assert.throws(() => validateTune({ ...STOCK_TUNE, topSpeed: 2800, boostSpeed: 2800 }));
  assert.throws(() => stepTunedRace(createRace(0, 2), [1, 1], [STOCK_TUNE]));
});

test('the stock tune is exactly the driving model\u2019s stock car, so equal-car races and replays ignore the garage', () => {
  const spec = vehicleSpec(STOCK_TUNE), engine = vehicleSpec({ ...STOCK_TUNE, accel: STOCK_TUNE.accel + 1 }).power - spec.power;
  assert.deepEqual([spec.grip, spec.steerLock, spec.railFriction, spec.launch, spec.driftCharge, spec.draft, spec.draftSpeed, spec.boostKick, spec.toughness],
    [2.35, 0.5, 1, 0, 0, 0, 0, 0, 1]);
  assert.equal(spec.boostPower, spec.power * 0.9);
  assert.ok(engine > 0);
  // Tuned fields reach the car: boost power grows as the cube of the boost top speed, written as a
  // product, which every JavaScript engine rounds alike (V8's ** 3 differs for both of these ratios).
  for (const parts of [['turbo-controller', 'turbo-intercooler'], ['turbo-controller', 'turbo-intercooler', 'turbo-big']]) {
    const ratio = tuneFor(parts).boostSpeed / STOCK_TUNE.boostSpeed;
    assert.equal(vehicleSpec(tuneFor(parts)).boostPower, spec.boostPower * ratio * ratio * ratio, parts.join());
  }
});

test('drift charge pays only for drifting into a corner at speed, scaled by its curvature', () => {
  // A bend of strength 2 on Hakone's real road (coefficient 2,000-2,999, pushing right, so the corner is to the left)
  // and one of strength 1; progress 1 m into the station that holds it.
  const road = raceRoad(0), at = (station: number) => station * RACE_ROAD.stationMm - RACE_ROAD.leadMm + 1000;
  const strong = road.findIndex((k, station) => k >= 2000 && k < 3000 && station > 40), progress = at(strong);
  const energyAfter = (control: number, changes: Partial<CarTune>, speed = 2000) => {
    const state = createRace(0, 2);
    Object.assign(state.cars[0]!, { progress, x: 0, speed, energy: 500 });
    state.cars[1]!.progress = -12000;
    stepTunedRace(state, [control, 0], tuned(changes));
    return state.cars[0]!.energy;
  };
  const into = C.throttle | C.drift | C.left;
  assert.equal(energyAfter(into, {}), 504, 'stock cars only recharge');
  assert.equal(energyAfter(into, { driftCharge: 12 }), 504 + 12);
  assert.equal(energyAfter(C.throttle | C.drift | C.right, { driftCharge: 12 }), 504, 'steering out of the corner');
  assert.equal(energyAfter(C.throttle | C.left, { driftCharge: 12 }), 504, 'no drift held');
  assert.equal(energyAfter(into, { driftCharge: 12 }, 1000), 504, 'too slow to drift');
  assert.equal(energyAfter(into | C.boost, { driftCharge: 12 }), 475, 'boosting spends instead');
  const gentle = road.findIndex((k, station) => k >= 1000 && k < 2000 && station > 40), state = createRace(0, 2);
  assert.ok(strong > 0 && gentle > 0, 'Hakone has bends of both strengths');
  Object.assign(state.cars[0]!, { progress: at(gentle), speed: 2000, energy: 500 });
  stepTunedRace(state, [into, 0], tuned({ driftCharge: 12 }));
  assert.equal(state.cars[0]!.energy, 504 + 6, 'half the charge at curvature 1');
});

test('slipstream lifts the speed cap only inside a wake beyond contact range', () => {
  const cap = (gap: number, dx: number, draft: number) => {
    const state = createRace(0, 2);
    Object.assign(state.cars[0]!, { progress: 100000, x: 0, speed: 2400 });
    Object.assign(state.cars[1]!, { progress: 100000 + gap, x: dx, speed: 2400 });
    const towed = inWake(state, 0);
    stepTunedRace(state, [C.throttle, C.throttle], tuned({ draft }));
    return { towed, speed: state.cars[0]!.speed };
  };
  assert.deepEqual(cap(10000, 0, 160), { towed: true, speed: 2440 });
  assert.deepEqual(cap(10000, 0, 0), { towed: true, speed: 2400 }, 'no aero, no tow');
  assert.equal(cap(DRAFT_RANGE.near, 0, 160).speed, 2400, 'contact range is not a wake');
  assert.equal(cap(DRAFT_RANGE.far + 1, 0, 160).speed, 2400);
  assert.equal(cap(10000, DRAFT_RANGE.width, 160).speed, 2400, 'a different lane');
  const lead = createRace(0, 2);
  Object.assign(lead.cars[1]!, { progress: 10000, speed: 2400 });
  lead.cars[1]!.finishTick = 1;
  assert.equal(inWake(lead, 0), false, 'finished cars tow nobody');
});

test('anti-lag and traction add acceleration only where they claim to', () => {
  const speedAfter = (control: number, speed: number, changes: Partial<CarTune>) => {
    const state = createRace(0, 2); Object.assign(state.cars[0]!, { progress: 100000, x: 0, speed });
    stepTunedRace(state, [control, 0], tuned(changes)); return state.cars[0]!.speed;
  };
  assert.equal(speedAfter(C.throttle | C.boost, 2400, { boostKick: 20 }), 2460);
  assert.equal(speedAfter(C.throttle, 2000, { boostKick: 20 }), 2040);
  assert.equal(speedAfter(C.throttle, TRACTION_SPEED - 1, { traction: 24 }), TRACTION_SPEED - 1 + 64);
  assert.equal(speedAfter(C.throttle, TRACTION_SPEED, { traction: 24 }), TRACTION_SPEED + 40);
  assert.equal(speedAfter(0, 1000, { traction: 24 }), 988, 'traction never moves a coasting car');
});

test('the tree is a four-branch web: linear tiers, one setup fork each, cross-branch capstones', () => {
  assert.equal(new Set(TECH_NODES.map(node => node.id)).size, TECH_NODES.length);
  assert.deepEqual(TECH_BRANCHES.map(branch => branch.id), ['engine', 'turbo', 'chassis', 'body']);
  for (const branch of TECH_BRANCHES) {
    const parts = TECH_NODES.filter(node => node.branch === branch.id);
    assert.deepEqual(parts.map(node => node.tier), [1, 2, 3, 3, 4], branch.id);
    const fork = parts.filter(node => node.fork);
    assert.equal(fork.length, 2); assert.equal(fork[0]!.fork, fork[1]!.fork);
    const capstone = parts.find(node => node.tier === 4)!;
    assert.deepEqual([...capstone.requiresAny!].sort(), fork.map(node => node.id).sort());
    assert.ok(capstone.requires.every(id => techNode(id)!.branch !== branch.id), 'capstones need another branch');
    const costs = parts.map(node => node.cost);
    assert.ok(costs[0]! < costs[1]! && costs[1]! < Math.min(costs[2]!, costs[3]!) && Math.max(costs[2]!, costs[3]!) < costs[4]!, `${branch.id} costs rise by tier`);
  }
  for (const node of TECH_NODES) for (const id of [...node.requires, ...node.requiresAny ?? []]) {
    assert.ok(techNode(id), id); assert.ok(techNode(id)!.tier < node.tier, `${node.id} needs a lower-tier ${id}`);
  }
  let save = rich();
  for (let bought = true; bought;) {
    bought = false;
    for (const node of TECH_NODES) if (partState(save, node.id) === 'available') { save = buyPart(save, node.id); bought = true; }
  }
  assert.equal(save.owned.length, TECH_NODES.length, 'every part is reachable');
});

test('no build reaches an engine bound, so no purchase is silently wasted', () => {
  const raw = (ids: readonly string[]) => {
    const tune: Record<string, number> = { ...STOCK_TUNE };
    for (const id of ids) for (const [field, delta] of Object.entries(techNode(id)!.effects)) tune[field]! += delta;
    return tune as unknown as CarTune;
  };
  const forks = [['engine-highrev', 'engine-torque'], ['turbo-big', 'turbo-twin'], ['chassis-touge', 'chassis-rally'], ['body-light', 'body-armor']];
  const base = TECH_NODES.filter(node => !node.fork).map(node => node.id);
  for (let mask = 0; mask < 16; mask++) {
    const build = [...base, ...forks.map((pair, i) => pair[(mask >> i) & 1]!)];
    assert.deepEqual(validateTune(raw(build)), tuneFor(build));
    const everything = { ...rich(TECH_NODES.map(node => node.id)), setup: Object.fromEntries(forks.map((pair, i) => [techNode(pair[0]!)!.fork!, pair[(mask >> i) & 1]!])) };
    assert.deepEqual(garageTune(everything), tuneFor(build), 'the fitted setup is the car');
  }
});

test('the opening purse buys sport tyres or a cage with either starter power part', () => {
  const start = newGarage();
  assert.equal(buyPart(start, 'chassis-tyres').money, 0);
  for (const power of ['engine-intake', 'turbo-controller']) {
    const cageFirst = buyPart(buyPart(start, 'body-cage'), power);
    const cageLast = buyPart(buyPart(start, power), 'body-cage');
    assert.equal(cageFirst.money, 0);
    assert.deepEqual(cageFirst, cageLast);
  }
});

test('buying spends prize money, a fork’s second option goes into storage and swaps in free, and the equal-cars switch restores stock', () => {
  const cost = (id: string) => techNode(id)!.cost, top = (id: string) => techNode(id)!.effects.topSpeed!;
  let save = newGarage();
  assert.equal(save.money, STARTING_FUNDS);
  assert.equal(partState(save, 'engine-intake'), 'available');
  assert.equal(partState(save, 'engine-cams'), 'locked');
  const fulltune = missingRequirements(save, 'engine-fulltune');
  assert.deepEqual([fulltune.all.map(node => node.id), fulltune.any.map(node => node.id)], [['turbo-intercooler'], ['engine-highrev', 'engine-torque']]);
  save = buyPart(save, 'engine-intake');
  assert.equal(save.money, STARTING_FUNDS - cost('engine-intake'));
  assert.equal(partState(save, 'engine-intake'), 'fitted');
  assert.equal(partState(save, 'engine-cams'), 'short');
  assert.throws(() => buyPart(save, 'engine-intake'), /already own/);
  assert.throws(() => buyPart(save, 'engine-cams'), /Not enough/);
  assert.throws(() => buyPart(save, 'turbo-intercooler'), /required/);
  assert.equal(garageTune(save).topSpeed, 2400 + top('engine-intake'));

  save = buyPart(buyPart({ ...save, money: 500000 }, 'engine-cams'), 'engine-highrev');
  assert.equal(partState(save, 'engine-highrev'), 'fitted', 'a fork’s first option is fitted');
  const highrev = garageTune(save);
  assert.equal(highrev.topSpeed, 2400 + top('engine-intake') + top('engine-cams') + top('engine-highrev'));
  // The rule: an option bought while the other option of its fork is fitted goes into storage.
  save = buyPart(save, 'engine-torque');
  assert.equal(save.money, 500000 - cost('engine-cams') - cost('engine-highrev') - cost('engine-torque'));
  assert.equal(partState(save, 'engine-torque'), 'stored', 'the second option goes into storage');
  assert.equal(partState(save, 'engine-highrev'), 'fitted', 'the fitted option stays until the player swaps');
  assert.deepEqual(fittedParts(save), ['engine-intake', 'engine-cams', 'engine-highrev']);
  assert.deepEqual(garageTune(save), highrev, 'buying into storage leaves the car as it was');
  // fitPart swaps either way, free.
  save = fitPart(save, 'engine-torque');
  assert.equal(partState(save, 'engine-torque'), 'fitted'); assert.equal(partState(save, 'engine-highrev'), 'stored');
  assert.deepEqual(fittedParts(save), ['engine-intake', 'engine-cams', 'engine-torque']);
  save = fitPart(save, 'engine-highrev');
  assert.equal(save.money, 500000 - cost('engine-cams') - cost('engine-highrev') - cost('engine-torque'), 'swaps are free');
  assert.deepEqual(garageTune(save), highrev);
  assert.throws(() => fitPart(save, 'engine-cams'), /setup options/);
  assert.deepEqual(garageTune({ ...save, stock: true }), STOCK_TUNE);
  assert.equal(buildValue(fittedParts(save)), cost('engine-intake') + cost('engine-cams') + cost('engine-highrev'));
});

test('a garage visit unwinds a whole project in reverse order, including the route and cleared goal', () => {
  const visit = new GarageVisit();
  const start = setGarageGoal(rich(), 'chassis-lsd', 'chassis-rally');
  const states = [start];
  for (const step of projectParts(start, start.goal!)) states.push(visit.buy(states.at(-1)!, step.id));
  let save = states.pop()!;
  assert.equal(save.goal, undefined);
  assert.equal(visit.undo(save, 'chassis-tyres'), save, 'cannot remove a prerequisite first');
  while (states.length) {
    const id = visit.latest(save)!.id;
    save = visit.undo(save, id);
    assert.deepEqual(save, states.pop());
    assert.equal(visit.undo(save, id), save, 'the same button cannot refund twice');
  }
  assert.deepEqual(save, start);
  assert.equal(visit.latest(save), undefined);
});

test('undo handles storage and immediate fitting, preserving later changes on the rest of the car', () => {
  const garage = ['engine-intake', 'engine-cams', 'engine-highrev', 'turbo-controller', 'turbo-intercooler', 'turbo-twin', 'turbo-big'].reduce(buyPart, rich());
  const id = 'engine-torque';
  for (const autoFit of [false, true]) {
    const visit = new GarageVisit();
    const bought = visit.buy(setGarageGoal(garage, id), id, autoFit);
    assert.equal(partState(bought, id), autoFit ? 'fitted' : 'stored');
    const changed = setGarageGoal(fitPart(fitPart(bought, id), 'turbo-big'), 'body-windtunnel', 'body-light');
    assert.deepEqual(visit.undo(changed, id), setGarageGoal(fitPart(garage, 'turbo-big'), 'body-windtunnel', 'body-light'));
  }
});

test('receipts expire on leaving the garage, reloading or changing the balance', () => {
  const id = 'chassis-tyres';
  const visit = new GarageVisit(), save = visit.buy(newGarage(), id);
  assert.equal(save.money, 0);
  assert.throws(() => visit.buy(save, 'body-cage'));
  assert.equal(visit.latest(save)?.id, id, 'failed purchase does not replace the receipt');
  const award = raceAward(save, { field: 'club', trackId: 0, cars: 8, place: 1, clean: true });
  for (const changed of [readGarage(save), applyAward(save, award)]) {
    assert.equal(visit.latest(changed), undefined);
    assert.equal(visit.undo(changed, id), changed);
  }
  visit.end();
  assert.equal(visit.undo(save, id), save, 'even a race without a payout ends the visit');
});

test('a pinned route previews the exact car built through either setup and every cross-branch prerequisite', () => {
  const projects = [
    ['engine-fulltune', ['engine-intake', 'engine-cams'], ['turbo-controller', 'turbo-intercooler']],
    ['turbo-antilag', ['turbo-controller', 'turbo-intercooler'], ['engine-intake', 'engine-cams']],
    ['chassis-lsd', ['chassis-tyres', 'chassis-coilovers'], ['turbo-controller']],
    ['body-windtunnel', ['body-cage', 'body-bumpers'], ['chassis-tyres', 'chassis-coilovers']],
  ] as const;
  for (const [goal, branch, cross] of projects) {
    const choices = techNode(goal)!.requiresAny!;
    for (const via of choices) {
      const steps = [...branch, via, ...cross, goal];
      let save = setGarageGoal(rich(), goal, via);
      const preview = projectTune(save, goal);
      assert.deepEqual(save, { ...rich(), goal, goalVia: via }, 'previewing spends nothing');
      assert.deepEqual(projectParts(newGarage(), goal, via).map(part => part.id), steps);
      for (const [i, step] of steps.entries()) {
        save = readGarage(JSON.parse(JSON.stringify(save)));
        assert.equal(save.goal, goal);
        assert.equal(save.goalVia, save.owned.includes(via) ? undefined : via);
        assert.deepEqual(projectParts(save, goal).map(part => part.id), steps.slice(i), `${goal} via ${via} before ${step}`);
        assert.deepEqual(projectTune(save, goal), preview, 'the finished car stays the same as prerequisites are bought');
        save = buyPart(save, step);
      }
      assert.equal(save.money, MAX_FUNDS - buildValue(steps));
      assert.deepEqual(garageTune(save), preview, `${goal} via ${via}`);
      assert.ok(!('goal' in save) && !('goalVia' in save), 'buying the goal clears the whole pin');
      assert.deepEqual(projectTune(save, goal), preview, 'an already fitted part is counted once');

      // Buying the other option stores it. The preview shows the result of fitting it, with the capstone intact.
      const other = choices.find(id => id !== via)!;
      const swap = projectTune(save, other), stored = buyPart(save, other);
      assert.deepEqual(garageTune(stored), preview);
      assert.notDeepEqual(swap, preview);
      assert.deepEqual(projectTune(stored, other), swap);
      assert.deepEqual(garageTune(fitPart(stored, other)), swap);
    }
  }
  assert.throws(() => projectTune(newGarage(), 'ghost-part'), RangeError);
});

test('the LSD starts with affordable tyres and falls back to the cheaper route when no valid setup is pinned', () => {
  const start = newGarage(), goal = 'chassis-lsd', goalVia = 'chassis-rally';
  const pinned = setGarageGoal(start, goal, goalVia), plain = { ...start, goal };
  const steps = ['chassis-tyres', 'chassis-coilovers', 'chassis-touge', 'turbo-controller', goal];
  assert.deepEqual(projectParts(start, goal).map(part => part.id), steps);
  assert.deepEqual(projectTune(start, goal), tuneFor(steps));
  assert.equal(buyPart(pinned, steps[0]!).money, 0);
  assert.notDeepEqual(projectTune(pinned, goal), projectTune(start, goal));
  for (const invalid of ['chassis-tyres', 'engine-highrev', 'ghost-part', 42, [goalVia]]) {
    assert.deepEqual(readGarage({ ...pinned, goalVia: invalid }), plain);
  }
  assert.deepEqual(readGarage({ ...start, goalVia }), start, 'a route cannot survive without its goal');
  assert.deepEqual(setGarageGoal(pinned, 'body-cage', goalVia), { ...start, goal: 'body-cage' });
  assert.deepEqual(setGarageGoal(pinned), start);

  // The player took the other fork after all. Do not sell them the rally setup as a second prerequisite.
  const changed = steps.slice(0, 3).reduce(buyPart, setGarageGoal(rich(), goal, goalVia));
  assert.equal(changed.goal, goal);
  assert.ok(!('goalVia' in changed));
  assert.deepEqual(readGarage({ ...changed, goalVia }), changed);
  assert.deepEqual(projectParts(changed, goal).map(part => part.id), ['turbo-controller', goal]);
  assert.deepEqual(projectTune(changed, goal), tuneFor(steps));
});

test('saved garages keep only parts this build recognises with their requirements intact', () => {
  assert.deepEqual(readGarage(null), newGarage());
  assert.deepEqual(readGarage({ version: 2 }), newGarage());
  const restored = readGarage({ version: 1, money: 777, earned: 1000, owned: ['engine-cams', 'ghost-part', 'turbo-twin', 'engine-intake', 'engine-intake'], setup: { 'engine-spec': 'engine-highrev', 'turbo-spec': 'body-cage' }, stock: true, fields: ['legends', 'touge', 'nowhere'], cleared: [3, 3, -1, 2.5, 1] });
  assert.deepEqual(restored.owned, ['engine-intake', 'engine-cams'], 'unknown parts and orphans are dropped');
  assert.deepEqual(restored.setup, {});
  assert.deepEqual(restored.fields, ['club', 'touge', 'legends']);
  assert.deepEqual(restored.cleared, [1, 3]);
  assert.equal(restored.stock, true); assert.equal(restored.money, 777);
  assert.equal(readGarage({ ...newGarage(), money: -5 }).money, STARTING_FUNDS);
  assert.equal(readGarage({ ...newGarage(), money: MAX_FUNDS * 2 }).money, MAX_FUNDS);
  const forked = readGarage({ ...newGarage(), owned: ['body-cage', 'body-bumpers', 'body-light', 'body-armor'], setup: { 'body-spec': 'body-armor' } });
  assert.equal(partState(forked, 'body-armor'), 'fitted'); assert.equal(partState(forked, 'body-light'), 'stored');
});

test('prize money pays by place and tier, rewards clean driving and pays each story clear once', () => {
  const save = newGarage();
  assert.deepEqual(raceAward(save, { place: 1, cars: 8, field: 'club', clean: true }), { purse: 6000, clean: 1000, chapter: 0, total: 7000, unlocked: 'touge' });
  assert.equal(raceAward(save, { place: 4, cars: 8, field: 'club', clean: false }).unlocked, null, 'only a podium opens the next field');
  assert.equal(raceAward(save, { place: 8, cars: 8, field: 'legends', clean: false }).total, Math.round(1500 * 3.4));
  assert.equal(raceAward(save, { place: 2, cars: 2, field: 'club', clean: false }).purse, PURSE[7]);
  assert.equal(raceAward({ ...save, fields: ['club', 'touge'] }, { place: 1, cars: 8, field: 'club', clean: false }).unlocked, null);
  assert.throws(() => raceAward(save, { place: 9, cars: 8, field: 'club', clean: false }));
  const story = raceAward(save, { place: 3, cars: 8, field: null, chapter: 4, objective: true, clean: false });
  assert.deepEqual(story, { purse: 4200, clean: 0, chapter: storyClearBonus(4), total: 4200 + storyClearBonus(4), unlocked: null });
  const after = applyAward(save, story, 4);
  assert.deepEqual(after.cleared, [4]); assert.equal(after.money, STARTING_FUNDS + story.total); assert.equal(after.earned, story.total);
  assert.equal(raceAward(after, { place: 1, cars: 8, field: null, chapter: 4, objective: true, clean: false }).chapter, 0, 'a clear pays once');
  assert.equal(raceAward(save, { place: 5, cars: 8, field: null, chapter: 4, objective: false, clean: false }).chapter, 0);
  assert.deepEqual(applyAward(save, raceAward(save, { place: 1, cars: 8, field: 'club', clean: true })).fields, ['club', 'touge']);
  assert.equal(applyAward({ ...save, money: MAX_FUNDS - 1 }, story, 4).money, MAX_FUNDS);
});

test('practice rewards longer courses across the field and quotes the actual win and clean bonus', () => {
  const save = newGarage();
  assert.deepEqual([0, 1, 2].map(track => practicePrizes('club', track)), [
    { win: 10800, clean: 1800 }, { win: 9000, clean: 1500 }, { win: 6000, clean: 1000 },
  ]);
  for (const { id: field, prize } of PRACTICE_FIELDS) for (const [trackId, course] of [180, 150, 100].entries()) {
    const { win, clean } = practicePrizes(field, trackId);
    const result = { cars: 8, field, trackId, finished: true, clean: true };
    assert.equal(raceAward(save, { ...result, place: 1 }).total, win + clean);
    const shares = field === 'club' ? PURSE : [6000, 4500, 3500, 3100, 2700, 2300, 1900, 1500];
    for (const [i, share] of shares.entries()) {
      const award = raceAward(save, { ...result, place: i + 1 });
      assert.equal(award.purse, Math.round(share * prize * course / 10000));
      assert.equal(award.clean, clean);
      assert.equal(raceAward(save, { ...result, place: i + 1, clean: false }).total, award.purse);
    }
    const story = raceAward(save, { ...result, field: null, place: 1, chapter: 0, objective: true });
    assert.equal(story.total, 8400 + storyClearBonus(0), 'course premium applies only in practice');
  }
  assert.throws(() => practicePrizes('club', 3), RangeError);
});

test('a wreck or timeout pays nothing and unlocks nothing, even with a podium ranking', () => {
  const save = newGarage();
  for (const field of ['club', 'legends', null] as const) for (const place of [1, 3, 8]) {
    const award = raceAward(save, { place, cars: 8, field, trackId: 0, finished: false, chapter: 0, objective: true, clean: true });
    assert.deepEqual(award, { purse: 0, clean: 0, chapter: 0, total: 0, unlocked: null });
    assert.deepEqual(applyAward(save, award, 0), save);
  }
});

test('opponent builds respect prerequisites and budgets, spread through the field', () => {
  for (const style of ['power', 'boost', 'tough'] as const) for (const budget of [0, 25000, 90000, 400000, 2000000]) {
    const build = rivalBuild(style, budget);
    assert.ok(buildValue(build) <= budget);
    build.forEach((id, i) => { const missing = missingRequirements({ ...newGarage(), owned: build.slice(0, i) }, id); assert.equal(missing.all.length + missing.any.length, 0, `${style} buys ${id} in order`); });
    assert.equal(new Set(build.map(id => techNode(id)!.fork).filter(Boolean)).size, build.filter(id => techNode(id)!.fork).length, 'one option per fork');
  }
  for (const field of PRACTICE_FIELDS) {
    const rivals = fieldRivals(field.id, 8, 6);
    assert.equal(rivals[6], null); assert.equal(rivals.filter(Boolean).length, 7);
    if (field.budget) assert.ok(rivals[7]!.value > rivals[0]!.value, `${field.id} spreads its builds`);
  }
  // Club night is stock cars, mostly the crew: two quicker regulars keep a stock car off a guaranteed podium on the real roads.
  const club = fieldRivals('club', 8, 6);
  assert.ok(club.every(rival => !rival || isStockTune(rival.tune)), 'club night races stock cars');
  assert.deepEqual(club.map(rival => rival?.skill ?? null), ['club', 'club', 'pro', 'club', 'club', 'pro', null, 'club']);
  assert.ok(storyRivals(0, 8, 6).every(rival => !rival || isStockTune(rival.tune)));
  const showdown = storyRivals(10, 8, 6);
  assert.ok(showdown.every((rival, slot) => !rival || [5, 7].includes(slot) || isStockTune(rival.tune)), 'the crew drive stock cars');
  assert.ok(showdown[7]!.value <= STORY_TORU[10] * 1000 && showdown[7]!.value > 0);
});

test('garage replays carry their own rules identity and re-simulate exactly', () => {
  const tunes = [tuneFor(['engine-intake', 'chassis-tyres']), STOCK_TUNE, tuneFor(rivalBuild('power', 60000))];
  const state = createRace(1, 3), inputs: number[][] = [];
  for (let tick = 0; tick < 240; tick++) { const row = state.cars.map(car => botControl(state, car.slot) | (tick % 50 < 20 ? C.boost : 0)); inputs.push(row); stepTunedRace(state, row, tunes); }
  const replay: GarageReplayV1 = { version: 1, rules: GARAGE_RULES, baseRulesHash: RACE_RULES_HASH, trackId: 1, names: ['A', 'YOU', 'C'], skins: [0, 1, 2], tunes, inputs, savedAt: '2026-10-29T00:00:00Z', source: 'practice' };
  const valid = validateLocalReplay(JSON.parse(JSON.stringify(replay)));
  assert.ok(isGarageReplay(valid));
  assert.deepEqual(localReplayState(valid), state);
  assert.throws(() => validateReplay(replay), /unsupported/, 'never accepted as a RaceV1 transcript');
  assert.throws(() => validateLocalReplay({ ...replay, tunes: tunes.map(() => STOCK_TUNE) }), /RaceV1 replay/);
  assert.throws(() => validateLocalReplay({ ...replay, tunes: [{ ...tunes[0]!, topSpeed: 9999 }, ...tunes.slice(1)] }), /out of bounds/);
  assert.throws(() => validateLocalReplay({ ...replay, baseRulesHash: '0'.repeat(64) }), /unsupported/);
  assert.throws(() => validateLocalReplay({ ...replay, tunes: tunes.slice(1) }), /unsupported/);
  const stock: ReplayV1 = { version: 1, rules: 'RaceV1', rulesHash: RACE_RULES_HASH, trackId: 0, names: ['A', 'B'], skins: [0, 1], inputs: [[1, 1]], savedAt: '2026-10-29T00:00:00Z', source: 'practice' };
  assert.deepEqual(validateLocalReplay(stock), stock, 'stock practice stays a RaceV1 replay');
});
