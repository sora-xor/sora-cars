import test from 'node:test';
import assert from 'node:assert/strict';
import { TECH_BRANCHES, TECH_NODES, buildValue, buyPart, fitPart, fittedParts, newGarage, partState, rivalBuild, storyRivals, STORY_REI, STORY_TORU, techNode, type GarageSave } from '../src/game/garage-tech';
import { CHAPTERS, CREW, chapterPosition, storyObjective } from '../src/game/story';
import { COURSE_TIPS, courseConditions, nextPick, pitBriefing, practicePick } from '../src/game/story-pit';
import { purchasable } from './helpers/garage-drivers';

/** A garage that bought `owned` in order: as `buyPart` leaves it, the first option bought of each fork is fitted. */
const owning = (owned: readonly string[], money = 0): GarageSave => {
  const setup: Record<string, string> = {};
  for (const id of owned) { const fork = techNode(id)!.fork; if (fork && !setup[fork]) setup[fork] = id; }
  return { ...newGarage(), money, owned: [...new Set(owned)], setup };
};

test('the briefing reads each course from the native environment', () => {
  assert.deepEqual(courseConditions(0), { rain: 25, wind: 'light', trees: 5, signs: 4, oil: 3 });
  // Over a stock car's race on the real road: 2:50 at Hakone, 2:30 in Yokohama, 1:27 at Nikkō.
  assert.deepEqual(courseConditions(1), { rain: 55, wind: 'strong', trees: 4, signs: 4, oil: 4 });
  assert.deepEqual(courseConditions(2), { rain: 25, wind: 'gusty', trees: 6, signs: 3, oil: 3 });
  assert.throws(() => courseConditions(3), RangeError);
});

test('every course plan is a complete purchase order through the tree', () => {
  for (const [trackId, tip] of COURSE_TIPS.entries()) {
    tip.plan.forEach((id, index) => assert.ok(purchasable(tip.plan.slice(0, index)).some(node => node.id === id), `track ${trackId}: ${id} can be bought in order`));
    assert.deepEqual(TECH_NODES.filter(node => !node.fork && !tip.plan.includes(node.id)), [], `track ${trackId} buys every non-fork part`);
    for (const fork of new Set(TECH_NODES.map(node => node.fork).filter(Boolean))) {
      assert.equal(tip.plan.filter(id => techNode(id)!.fork === fork).length, 1, `track ${trackId} picks one ${fork} option`);
    }
    // The line names the branch of the first pick, and comes from a crew member other than Aki, whose car the player drives.
    assert.ok(tip.branches.includes(techNode(tip.plan[0]!)!.branch), `track ${trackId} tip matches its first pick`);
    assert.ok(tip.branches.every(branch => TECH_BRANCHES.some(b => b.id === branch)));
    assert.ok(CREW.some(member => member.id === tip.crew) && tip.crew !== 'aki');
  }
});

test('the crew pick walks the course plan, re-fitting only where tonight’s road pays for it', () => {
  const hakone = COURSE_TIPS[0]!.plan, harbor = COURSE_TIPS[1]!.plan;
  assert.equal(nextPick(newGarage(), 0)!.id, hakone[0]);
  assert.equal(partState(newGarage(), hakone[0]!), 'available', 'a new garage can afford its first pick');
  // An unaffordable pick is still the pick: the briefing shows how much more to save.
  assert.equal(nextPick(owning(hakone.slice(0, 3)), 0)!.id, hakone[3]);
  assert.equal(partState(owning(hakone.slice(0, 3)), hakone[3]!), 'short');
  // December 2026 (deliberate change): owning the other fork option no longer settles the fork. The setup options are
  // built for roads, so the crew still suggests tonight's option, bought and fitted, to own both and re-fit per road.
  const highrev = owning(['engine-intake', 'engine-cams', 'engine-highrev', 'chassis-tyres', 'chassis-coilovers', 'turbo-controller', 'turbo-intercooler', 'turbo-big']);
  assert.ok(harbor.includes('engine-torque'));
  const take = (save: GarageSave, id: string) => { const next = partState(save, id) === 'stored' ? save : buyPart({ ...save, money: 1e6 }, id); return partState(next, id) === 'stored' ? fitPart(next, id) : next; };
  const walked: string[] = [];
  for (let save = highrev, pick = nextPick(save, 1); pick && walked.length < 20; save = take(save, pick.id), pick = nextPick(save, 1)) walked.push(pick.id);
  assert.ok(walked.includes('engine-torque') && walked.length < 20, walked.join());
  // The player's choice stands where the other option serves different drivers or saves as much tonight: the lightweight
  // body is not swapped for Yui's armour on Hakone, the big turbine not doubled by a twin there, and on Nikko, where
  // neither chassis option is built for the road, a rally setup owner is not sold Jun's touge setup.
  const hakone0 = COURSE_TIPS[0]!.plan, nikko = COURSE_TIPS[2]!.plan;
  const light = owning([...hakone0.slice(0, hakone0.indexOf('body-armor')), 'body-light']);
  assert.notEqual(nextPick(light, 0)!.id, 'body-armor');
  assert.ok(hakone0.includes('turbo-twin'));
  for (let save = owning(['turbo-controller', 'turbo-intercooler', 'turbo-big']), pick = nextPick(save, 0), n = 0; pick && n < 20; save = take(save, pick.id), pick = nextPick(save, 0), n++) assert.notEqual(pick.id, 'turbo-twin');
  assert.ok(nikko.includes('chassis-touge'));
  for (let save = owning(['chassis-tyres', 'chassis-coilovers', 'chassis-rally']), pick = nextPick(save, 2), n = 0; pick && n < 20; save = take(save, pick.id), pick = nextPick(save, 2), n++) assert.notEqual(pick.id, 'chassis-touge');
  assert.equal(nextPick(owning(harbor), 1), null, 'a finished plan has no pick');
  // Both setup options owned, the drift one bought first and still fitted: the harbor pick swaps the rally setup in.
  const both = owning([...harbor.slice(0, harbor.indexOf('chassis-rally')), 'chassis-touge', 'chassis-rally']);
  assert.equal(partState(both, 'chassis-rally'), 'stored');
  assert.equal(nextPick(both, 1)!.id, 'chassis-rally');
  // Buying the pick hands over the next one.
  const bought = buyPart({ ...newGarage(), money: 20000 }, harbor[0]!);
  assert.equal(nextPick(bought, 1)!.id, harbor[1]);
});

test('a useful stored setup comes before spending money or waiting to afford a part', () => {
  for (const money of [0, 12000]) {
    const save = owning(['engine-intake', 'engine-cams', 'engine-highrev', 'engine-torque'], money);
    assert.equal(partState(save, 'chassis-tyres'), money ? 'available' : 'short');
    assert.equal(nextPick(save, 0)?.id, 'engine-torque');
    assert.equal(pitBriefing(0, save).pick?.id, 'engine-torque');
    const swapped = fitPart(save, 'engine-torque');
    assert.equal(nextPick(swapped, 0)?.id, 'chassis-tyres');
    assert.equal(nextPick(swapped, 2)?.id, 'engine-highrev');
    assert.equal(nextPick(save, 2)?.id, 'turbo-controller', 'the slower stored option stays in storage');
    assert.equal(swapped.money, money);
  }
  const body = owning(['body-cage', 'body-bumpers', 'body-light', 'body-armor']);
  assert.equal(nextPick(body, 0)?.id, 'chassis-tyres', 'the two bodies are measured for different drivers');
});

test('the pre-race briefing states the goal and how far the rivals have tuned', () => {
  const first = pitBriefing(0, newGarage());
  assert.equal(first.chapter, CHAPTERS[0]);
  assert.deepEqual(first.objective, storyObjective(0));
  assert.deepEqual(first.rivals.map(rival => [rival.name.en, rival.style, rival.value]), [['The harbor driver', null, 0], ['The SORA guest', null, 0]]);
  assert.equal(first.pick!.id, COURSE_TIPS[CHAPTERS[0]!.trackId!]!.plan[0]);

  for (const [chapter, story] of CHAPTERS.entries()) {
    // Street-race chapters race equal cars and have no pre-race garage.
    if (story.route) { assert.throws(() => pitBriefing(chapter, newGarage()), RangeError); continue; }
    const brief = pitBriefing(chapter, newGarage()), rivals = storyRivals(story.id, 8, 6);
    assert.deepEqual(brief.rivals.map(rival => rival.value), [rivals[5]!.value, rivals[7]!.value], `chapter ${chapter + 1} shows the builds it races`);
    // Each label names the purchase order that produced the build.
    brief.rivals.forEach((rival, i) => assert.equal(rival.style ? buildValue(rivalBuild(rival.style, [STORY_REI, STORY_TORU][i]![story.id]! * 1000)) : 0, rival.value));
  }
  const showdown = pitBriefing(chapterPosition(10), newGarage());
  assert.deepEqual(showdown.rivals.map(rival => rival.name.en), ['Rei Sorashiro', 'Toru Amamiya']);
  assert.deepEqual(showdown.rivals.map(rival => rival.name.ja), ['空城レイ', '天宮トオル']);
  assert.notDeepEqual(showdown.objective, storyObjective(chapterPosition(9)), 'the showdown adds beating Toru');

  const parts = ['turbo-controller', 'chassis-tyres'], built = owning(parts);
  assert.equal(pitBriefing(chapterPosition(4), built).build, buildValue(parts));
  assert.deepEqual(fittedParts(built), parts);
  // Equal cars: everyone stock, as the race will be.
  const equal = pitBriefing(chapterPosition(10), { ...built, stock: true });
  assert.equal(equal.build, 0);
  assert.equal(equal.pick, null, 'tuning advice is paused in Equal Cars');
  assert.ok(equal.rivals.every(rival => rival.value === 0 && rival.style === null));
  assert.throws(() => pitBriefing(CHAPTERS.length, newGarage()), RangeError);
});

test('Nikko Club Night can spend the opening wallet in either order without changing the story plan', () => {
  assert.equal(practicePick(newGarage(), 2, 'club')?.id, 'turbo-controller');
  for (const first of ['turbo-controller', 'engine-intake']) {
    const save = buyPart(newGarage(), first);
    const pick = practicePick(save, 2, 'club')!;
    assert.equal(pick.id, 'body-cage');
    assert.equal(buyPart(save, pick.id).money, 0);
    assert.notEqual(nextPick(save, 2)?.id, pick.id);
    for (const money of [pick.cost - 1, 6900]) {
      const other = { ...save, money };
      assert.deepEqual(practicePick(other, 2, 'club'), nextPick(other, 2));
    }
    assert.equal(practicePick({ ...save, stock: true }, 2, 'club'), null);
  }
});

test('only suggest the alternative body for finished Legends cars on the two faster roads', () => {
  for (const [track, tip] of COURSE_TIPS.entries()) {
    const car = owning(tip.plan);
    assert.equal(practicePick(car, track, 'championship'), null);
    assert.equal(practicePick(car, track, 'legends')?.id, track === 0 ? undefined : 'body-light');
    const both = owning([...tip.plan, 'body-light']);
    const saved = { ...both, courseSetups: { [track]: ['body-armor'] } };
    assert.equal(practicePick(saved, track, 'legends'), null);
    assert.equal(practicePick(fitPart(both, 'body-light'), track, 'legends'), null);
    assert.equal(nextPick(car, track), null);
  }
});
