import test from 'node:test';
import assert from 'node:assert/strict';
import { TECH_NODES, forkSibling, techNode, tuneFor } from '../src/game/garage-tech';
import { CAR_STATS, RACE_GAINS, READING_FIELDS, chipLevel, effectLines, partChips, raceGainText } from '../src/game/part-effects';
import { STOCK_TUNE, type CarTune } from '../src/game/tuned-engine';

const chips = (id: string) => partChips(id).map(chip => `${chip.id}${chip.level > 0 ? '+' : chip.level < 0 ? '-' : ''}${chip.level ? Math.abs(chip.level) : ''}`);

test('every part card names what it improves, what it adds and what it costs', () => {
  for (const node of TECH_NODES) {
    const summary = partChips(node.id);
    assert.ok(summary.some(chip => chip.level > 0 || chip.level === 0), `${node.id} shows at least one benefit`);
    assert.ok(summary.every(chip => Number.isInteger(chip.level) && Math.abs(chip.level) <= 3));
    // Improvements first, then special mechanics, then trade-offs.
    const order = summary.map(chip => chip.level > 0 ? 0 : chip.level === 0 ? 1 : 2);
    assert.deepEqual(order, [...order].sort(), `${node.id} chip order`);
  }
  assert.deepEqual(chips('engine-intake'), ['speed+2', 'accel+1']);
  assert.deepEqual(chips('engine-highrev'), ['speed+3', 'accel-1', 'tough-1'], 'the fork names its slower recovery');
  // December 2026: the lightweight body also corners on less weight (grip, and so rain grip), against the toughness it gives up.
  assert.deepEqual(chips('body-light'), ['accel+1', 'grip+1', 'rain+1', 'tough-2'], 'lightweight shows the toughness it gives up');
  assert.deepEqual(chips('engine-torque'), ['accel+2', 'speed-2'], 'the torque spec names the top speed it gives up');
  assert.deepEqual(chips('chassis-touge'), ['grip+3', 'drift'], 'the touge setup grips in the dry and charges the turbo in a drift');
  // The grip stat reads the driving model's tyre grip (December 2026), so the wind-tunnel body's downforce shows.
  assert.deepEqual(chips('body-windtunnel'), ['speed+1', 'grip+1', 'rain+1', 'draft']);
  // Chip sizes are shares of a finished build's boost, which the twin turbo's harder kick raised in December 2026.
  assert.deepEqual(chips('turbo-antilag'), ['boost+2', 'antilag']);
  assert.deepEqual(chips('turbo-big'), ['boost+2', 'refill-1'], 'a stronger burst costs refill speed');
  assert.deepEqual(chips('chassis-tyres'), ['grip+2', 'accel+1', 'rain+1'], 'oil grip counts towards grip, not weather');
  assert.equal(partChips('chassis-tyres').find(chip => chip.id === 'rain')!.label.en, 'WET GRIP');
  assert.equal(partChips('body-armor').find(chip => chip.id === 'rain')!.label.en, 'WIND RESISTANCE');
  assert.deepEqual(chips('body-armor'), ['tough+2', 'accel+1', 'rain+1'], 'rate armour after the cage and bumpers, where damage bottoms out');
  for (const node of TECH_NODES.filter(part => part.effects.traction && !part.effects.accel)) {
    const pull = partChips(node.id).find(chip => chip.id === 'accel')!;
    assert.deepEqual([pull.label.en, pull.level], ['LOW-SPEED PULL', 1], node.id);
  }
  assert.equal(chipLevel(0.03), 0, 'tiny side effects stay off the card');
  assert.equal(chipLevel(-0.31), -3);
});

test('the detail panel reads every effect as the driving model races it, gains before trade-offs', () => {
  for (const node of TECH_NODES) for (const field of Object.keys(node.effects)) assert.ok(READING_FIELDS.includes(field as keyof CarTune), `${node.id} ${field} has a reading`);
  const line = (lines: ReturnType<typeof effectLines>, field: keyof CarTune) => lines.find(entry => entry.field === field)!;
  const intake = effectLines(STOCK_TUNE, tuneFor(['engine-intake']));
  assert.deepEqual(intake.map(entry => [entry.field, entry.before, entry.after, entry.better]), [['topSpeed', '259 km/h', '264 km/h', true], ['accel', '100%', '103%', true]]);
  const controller = line(effectLines(STOCK_TUNE, tuneFor(['turbo-controller'])), 'boostCost');
  assert.deepEqual([controller.before, controller.after], ['1.33 s', '1.67 s']);
  const cage = line(effectLines(STOCK_TUNE, tuneFor(['body-cage'])), 'treeLoss');
  assert.deepEqual([cage.label.en, cage.before, cage.after, cage.better], ['Damage per hit', '100%', '73%', true]);
  // The three impact losses become one toughness, so the cage lists it once, beside its launch traction.
  assert.deepEqual(effectLines(STOCK_TUNE, tuneFor(['body-cage'])).map(entry => entry.label.en), ['Low-speed pull', 'Damage per hit']);
  const rally = effectLines(tuneFor(['chassis-tyres', 'chassis-coilovers']), tuneFor(['chassis-tyres', 'chassis-coilovers', 'chassis-rally']));
  // December 2026: the rally setup is the wet and rail-recovery setup; dry grip is the touge setup's.
  assert.deepEqual(rally.map(entry => entry.label.en), ['Low-speed pull', 'Crosswind push', 'Rain grip', 'Rail scrape']);
  const touge = line(effectLines(STOCK_TUNE, tuneFor(['chassis-touge'])), 'driftCharge');
  assert.deepEqual([touge.before, touge.after], ['—', '+18%']);
  // Swapping a fork option shows what the old option took with it, marked as costs, last.
  const before = tuneFor(['body-cage', 'body-bumpers', 'body-armor']), after = tuneFor(['body-cage', 'body-bumpers', 'body-light']);
  const swap = effectLines(before, after);
  assert.ok(swap.some(entry => entry.field === 'accel' && entry.better) && swap.some(entry => entry.field === 'treeLoss' && !entry.better));
  assert.deepEqual(swap.map(entry => entry.better), [...swap.map(entry => entry.better)].sort((a, b) => Number(b) - Number(a)));
  assert.deepEqual(effectLines(before, before), []);
});

test('summary readings show low-speed pull, weather and both kinds of protection', () => {
  const reading = (id: string, parts: string[]) => CAR_STATS.find(stat => stat.id === id)!.reading(tuneFor(parts));
  assert.equal(reading('accel', []), '100% / —');
  assert.equal(reading('accel', ['body-cage']), '100% / +5%');
  assert.equal(reading('grip', ['chassis-tyres']), '104% / 125% / 100%');
  assert.equal(reading('rain', ['chassis-tyres']), '104% / 100%');
  const body = ['body-cage', 'body-bumpers'];
  assert.equal(reading('rain', [...body, 'body-armor']), '100% / 75%');
  assert.equal(reading('tough', body), '60% / 100%');
  assert.equal(reading('tough', [...body, 'body-armor']), '50% / 52%');
  assert.equal(reading('tough', [...body, 'body-light']), '72% / 123%');
});

test('the boost preview and detail use whole ticks for a burst and an empty-to-full refill', () => {
  const boost = CAR_STATS.find(stat => stat.id === 'boost')!;
  const base = ['turbo-controller', 'turbo-intercooler'];
  for (const [id, speed, duration, refill] of [['turbo-big', 376, '1.83 s', '6.7 s'], ['turbo-twin', 330, '1.67 s', '4.8 s']] as const) {
    const tuned = tuneFor([...base, id]);
    assert.equal(boost.reading(tuned), `${speed} km/h · ${duration} / ${refill}`);
    const changes = effectLines(STOCK_TUNE, tuned);
    assert.equal(changes.find(line => line.field === 'boostCost')!.after, duration);
    assert.equal(changes.find(line => line.field === 'boostRecharge')!.after, refill);
  }
  // 50 ticks at 20 energy per tick, then 52 at 19. A single decimal would read 1.7 s for both.
  const twin = [...base, 'turbo-twin', 'engine-intake', 'engine-cams'];
  assert.equal(boost.reading(tuneFor([...twin, 'turbo-antilag'])), '330 km/h · 1.73 s / 4.8 s');
});

test('car stats are zero at stock and every part moves at least one of them or adds a mechanic', () => {
  for (const stat of CAR_STATS) assert.equal(stat.value(STOCK_TUNE), 0, stat.id);
  for (const node of TECH_NODES) {
    const tune = tuneFor([node.id]);
    assert.ok(CAR_STATS.some(stat => stat.value(tune) !== 0) || ['driftCharge', 'draft', 'boostKick'].some(field => field in node.effects), node.id);
  }
});

test('every part has a measured race gain for each course', () => {
  assert.deepEqual(Object.keys(RACE_GAINS).sort(), TECH_NODES.map(node => node.id).sort());
  for (const [id, gains] of Object.entries(RACE_GAINS)) {
    assert.equal(gains.length, 3, id);
    // A part saves at most a few percent of a race: on the real roads races run 1:23 to 2:57.
    assert.ok(gains.every(seconds => Number.isFinite(seconds) && seconds > -3 && seconds < 8), `${id} ${gains}`);
    // Only a setup option built for one road may cost time, away from that road (December 2026: signed card values).
    const node = techNode(id)!;
    if (node.road === undefined) assert.ok(gains.every(seconds => seconds >= 0), `${id} ${gains}`);
    else assert.ok(gains[node.road]! > RACE_GAINS[forkSibling(id)!.id]![node.road]!, `${id} beats its other option on its own road`);
  }
});

test('race gains read as signed seconds', () => {
  assert.deepEqual(raceGainText(1.26), { ja: '1.3秒速く', en: '1.3 S FASTER' });
  assert.deepEqual(raceGainText(-0.3), { ja: '0.3秒遅く', en: '0.3 S SLOWER' });
  assert.deepEqual(raceGainText(0.02), { ja: '差はほぼない', en: 'NO REAL DIFFERENCE' });
});
