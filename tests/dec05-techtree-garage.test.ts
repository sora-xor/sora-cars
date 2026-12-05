import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TECH_NODES, buildValue, buyPart, fitPart, forkSibling, missingRequirements, newGarage, partState, projectParts, readGarage, rivalBuild, techNode, tuneFor, STORY_REI, STORY_TORU,
  type GarageSave,
} from '../src/game/garage-tech';
import { RACE_GAINS, effectLines } from '../src/game/part-effects';
import { chapterPosition } from '../src/game/story';
import { pickGain, pitBriefing, rivalRead, setupSheet } from '../src/game/story-pit';
import { purchasable } from './helpers/garage-drivers';

/** A garage that bought `owned` in order, the first option bought of each fork fitted. */
const owning = (owned: readonly string[], money = 0): GarageSave => {
  const setup: Record<string, string> = {};
  for (const id of owned) { const fork = techNode(id)!.fork; if (fork && !setup[fork]) setup[fork] = id; }
  return { ...newGarage(), money, owned: [...new Set(owned)], setup };
};

test('the setup options each name the road they are built for, and the other option of the fork is built for another', () => {
  const options = TECH_NODES.filter(node => node.road !== undefined);
  assert.deepEqual(options.map(node => [node.id, node.road]).sort(), [['chassis-rally', 1], ['chassis-touge', 0], ['engine-highrev', 2], ['engine-torque', 0]]);
  for (const node of options) {
    assert.ok(node.fork, `${node.id} is a fork option`);
    assert.notEqual(forkSibling(node.id)!.road, node.road, `${node.id} and its other option serve different roads`);
  }
  // The turbo and body forks are feel and driving-style choices, not road choices.
  assert.equal(techNode('turbo-big')!.road, undefined);
  assert.equal(techNode('body-light')!.road, undefined);
});

test('a goal survives a reload only while it names a part still to buy', () => {
  assert.equal(readGarage({ ...owning(['chassis-tyres']), goal: 'chassis-lsd' }).goal, 'chassis-lsd');
  assert.equal(readGarage({ ...owning(['chassis-tyres']), goal: 'chassis-tyres' }).goal, undefined, 'an owned part is no goal');
  assert.equal(readGarage({ ...owning([]), goal: 'warp-drive' }).goal, undefined);
  assert.equal(readGarage({ ...owning([]), goal: 7 }).goal, undefined);
  assert.equal('goal' in readGarage(owning([])), false, 'no goal, no key');
});

test('locked parts name what they still need, with either option of a fork', () => {
  const coilovers = owning(['chassis-tyres', 'chassis-coilovers']);
  const lsd = missingRequirements(coilovers, 'chassis-lsd');
  assert.deepEqual(lsd.all.map(node => node.id), ['turbo-controller']);
  assert.deepEqual(lsd.any.map(node => node.id), ['chassis-touge', 'chassis-rally']);
  const rally = missingRequirements(owning(['chassis-tyres', 'chassis-coilovers', 'chassis-rally', 'turbo-controller']), 'chassis-lsd');
  assert.deepEqual([rally.all, rally.any], [[], []]);
});

test('a project lists every part still to buy, in an order the tree allows, cheapest route first', () => {
  for (const target of TECH_NODES) {
    const steps = projectParts(newGarage(), target.id).map(node => node.id);
    assert.equal(steps.at(-1), target.id, `${target.id} comes last`);
    steps.forEach((id, index) => assert.ok(purchasable(steps.slice(0, index)).some(node => node.id === id), `${target.id}: ${id} can be bought in order`));
    assert.equal(new Set(steps).size, steps.length, `${target.id}: no part twice`);
  }
  // From an empty garage the mechanical LSD is a ¥169,900 project behind its ¥95,000 sticker (one ¥34k setup option).
  assert.equal(buildValue(projectParts(newGarage(), 'chassis-lsd').map(node => node.id)), 169900);
  // Where either option will do, the cheaper one is on the bill: the ¥18k high-rev spec, not the ¥30k torque spec.
  const fulltune = projectParts(newGarage(), 'engine-fulltune').map(node => node.id);
  assert.ok(fulltune.includes('engine-highrev') && !fulltune.includes('engine-torque'), fulltune.join());
  // Owning either setup option is enough; owned parts drop out.
  const rally = owning(['chassis-tyres', 'chassis-coilovers', 'chassis-rally']);
  assert.deepEqual(projectParts(rally, 'chassis-lsd').map(node => node.id), ['turbo-controller', 'chassis-lsd']);
  assert.deepEqual(projectParts(owning(['chassis-tyres']), 'chassis-tyres'), []);
});

test('tonight’s setup sheet shows both options of every fork, with each road’s own option best there', () => {
  const save = owning(['engine-intake', 'engine-cams', 'engine-highrev', 'chassis-tyres', 'chassis-coilovers', 'chassis-touge', 'chassis-rally'], 31000);
  for (const track of [0, 1, 2]) {
    const sheet = setupSheet(save, track);
    assert.equal(sheet.length, 4, 'four forks');
    for (const choice of sheet) {
      assert.equal(choice.options.length, 2);
      for (const option of choice.options) {
        assert.equal(option.state, partState(save, option.node.id));
        assert.equal(option.tonight, RACE_GAINS[option.node.id]![track]);
      }
      // The body options serve different drivers, so their seconds do not compete.
      if (choice.fork === 'body-spec') assert.equal(choice.best, null);
      else assert.equal(choice.best, choice.options.reduce((a, b) => b.tonight > a.tonight ? b : a).node.id);
    }
    for (const node of TECH_NODES.filter(part => part.road === track)) assert.equal(sheet.find(choice => choice.fork === node.fork)!.best, node.id, `${node.id} is best on its road`);
  }
  const hakone = setupSheet(save, 0);
  assert.deepEqual(hakone.find(choice => choice.fork === 'engine-spec')!.options.map(option => option.state), ['fitted', 'available']);
  assert.deepEqual(hakone.find(choice => choice.fork === 'chassis-spec')!.options.map(option => option.state), ['fitted', 'stored']);
});

test('the crew’s pick quotes tonight’s seconds: against the fitted option for a swap, nothing with equal cars', () => {
  const save = owning(['chassis-tyres', 'chassis-coilovers', 'chassis-rally', 'chassis-touge']);
  assert.equal(pickGain(save, techNode('chassis-touge')!, 0), Math.round((RACE_GAINS['chassis-touge']![0]! - RACE_GAINS['chassis-rally']![0]!) * 10) / 10);
  assert.equal(pickGain(save, techNode('chassis-tyres')!, 0), RACE_GAINS['chassis-tyres']![0]);
  assert.equal(pickGain({ ...save, stock: true }, techNode('chassis-touge')!, 0), null);
  // Armour swapped in for the lightweight body: the two were measured for different drivers, so no difference is quoted.
  const light = owning(['body-cage', 'body-bumpers', 'body-light', 'body-armor']);
  assert.equal(partState(light, 'body-armor'), 'stored');
  assert.equal(pickGain(light, techNode('body-armor')!, 1), null);
  // A fresh purchase of the other option, bought and fitted, is still measured against the option it replaces.
  const highrev = owning(['engine-intake', 'engine-cams', 'engine-highrev'], 50000);
  const gain = pickGain(highrev, techNode('engine-torque')!, 0)!;
  assert.ok(gain > 0 && gain === Math.round((RACE_GAINS['engine-torque']![0]! - RACE_GAINS['engine-highrev']![0]!) * 10) / 10);
  // Buying the other option stores it; fitting it is free.
  const bought = buyPart(highrev, 'engine-torque');
  assert.equal(partState(bought, 'engine-torque'), 'stored');
  assert.equal(partState(fitPart(bought, 'engine-torque'), 'engine-highrev'), 'stored');
});

test('the rival build sheets show the parts each story rival races, what is new, and a read on tonight', () => {
  for (const id of [2, 5, 8, 9, 10, 11]) {
    const brief = pitBriefing(chapterPosition(id), newGarage());
    brief.rivals.forEach((rival, i) => {
      const style = (['boost', 'power'] as const)[i]!, budgets = [STORY_REI, STORY_TORU][i]!;
      assert.deepEqual(rival.parts, rivalBuild(style, budgets[id]! * 1000), `chapter ID ${id}: rival ${i} parts`);
      assert.deepEqual(rival.added, rival.parts.filter(part => !rivalBuild(style, budgets[id - 1]! * 1000).includes(part)));
      assert.equal(buildValue(rival.parts), rival.value);
      assert.ok(rival.read.length >= 1);
    });
  }
  // ID 5 at Nikko: Rei has just fitted the twin turbo, and Toru drives a club race.
  const nikko = pitBriefing(chapterPosition(5), newGarage());
  assert.deepEqual(nikko.rivals[0]!.added, ['turbo-twin']);
  assert.ok(nikko.rivals[1]!.read.some(line => line.en.includes('never fires the boost')));
  // ID 9 at Hakone: Rei's high-rev engine is the wrong setup for the bends.
  const hakone = pitBriefing(chapterPosition(9), newGarage());
  assert.ok(hakone.rivals[0]!.parts.includes('engine-highrev'));
  assert.ok(hakone.rivals[0]!.read.some(line => line.en.includes('wrong setup')), JSON.stringify(hakone.rivals[0]!.read));
  // The showdown (ID 10): Toru turns pro and starts to boost.
  const showdown = pitBriefing(chapterPosition(10), newGarage());
  assert.equal(showdown.rivals[1]!.skill, 'pro');
  assert.ok(showdown.rivals[1]!.read.some(line => line.en.includes('flat out')));
  // Equal cars: stock rivals, no reads about parts or boost habits the race will not use.
  assert.ok(pitBriefing(chapterPosition(10), { ...newGarage(), stock: true }).rivals.every(rival => !rival.parts.length && !rival.read.length));
});

test('the crew reads a rival’s setup against tonight’s road', () => {
  const name = { ja: 'レイ', en: 'Rei' };
  assert.ok(rivalRead(name, ['engine-intake', 'engine-cams', 'engine-highrev'], 'pro', 'pro', 2).some(line => line.en.includes('suits tonight')));
  assert.ok(rivalRead(name, ['engine-intake', 'engine-cams', 'engine-highrev'], 'pro', 'pro', 0).some(line => line.en.includes('wrong setup')));
  assert.ok(rivalRead(name, [], 'club', 'club', 1).some(line => line.en.includes('stock car')));
  for (const track of [0, 1, 2]) for (const line of rivalRead(name, rivalBuild('boost', 220000), 'pro', 'club', track)) assert.ok(line.ja && line.en, 'every line is bilingual');
});

test('the detail panel judges shared readings on what they show', () => {
  // The touge setup's dry grip cancels its rain setting in rain grip: no unchanged line shown as a cost.
  const base = ['chassis-tyres', 'chassis-coilovers'], touge = effectLines(tuneFor(base), tuneFor([...base, 'chassis-touge']));
  assert.ok(touge.every(line => line.before !== line.after), JSON.stringify(touge));
  assert.ok(touge.some(line => line.label.en === 'Tyre grip' && line.better));
  // More dry grip is also more rain grip: the lightweight body lists both as gains.
  const light = effectLines(tuneFor(['body-cage', 'body-bumpers']), tuneFor(['body-cage', 'body-bumpers', 'body-light']));
  assert.ok(['Tyre grip', 'Rain grip'].every(label => light.some(line => line.label.en === label && line.better)), JSON.stringify(light.map(line => line.label.en)));
});
