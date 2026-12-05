import test from 'node:test';
import assert from 'node:assert/strict';
import { DRIVER_SKILLS, NEUTRAL_STYLE } from '../src/game/drive/ai';
import { STREET_LANES, driverId, driverStyle, streetStoryField } from '../src/game/drive/drivers';
import { storyFeedGoal } from '../src/game/drive/standings';
import { CHAPTERS, storyGrid, storyStreetGrid } from '../src/game/story';

test('story drivers race as themselves, by surname with or without the kana reading', () => {
  assert.equal(driverId('空城（そらしろ）レイ'), 'rei');
  assert.equal(driverId('空城レイ'), 'rei');
  assert.equal(driverId('天宮トオル'), 'toru');
  assert.equal(driverId('雲野ダイチ'), 'daichi');
  assert.equal(driverId('明智平の常連'), 'local');
  assert.equal(driverId('夜明け会のタクシー'), 'local');
  assert.equal(driverId('YOU · 空本アキ'), null);
  assert.deepEqual(driverStyle('SORAゲスト'), NEUTRAL_STYLE);
  // Toru shuts every door and almost never errs; Ren is the crew's most rattled driver.
  assert.ok(driverStyle('天宮トオル').defend > driverStyle('空井レン').defend);
  assert.ok(driverStyle('天宮トオル').error < driverStyle('空井レン').error);
  assert.ok(driverStyle('空井レン').composure < driverStyle('天羽メイ').composure);
  // Every Arcade story grid names its drivers in a way the styles recognise (the player aside).
  for (const [index, chapter] of CHAPTERS.entries()) {
    if (chapter.trackId === undefined) continue;
    const grid = storyGrid(index);
    assert.ok(grid.filter((name, slot) => slot !== 6 && driverId(name) === null).length <= 2, `chapter ${index + 1}: ${grid.join(', ')}`);
  }
});

test('street story fields rise through the acts, a fixed field per chapter', () => {
  const level = (corner: number) => corner === DRIVER_SKILLS.ace.corner ? 'ace' : corner === DRIVER_SKILLS.pro.corner ? 'pro' : corner === DRIVER_SKILLS.club.corner ? 'club' : 'novice';
  const fields = new Map<number, string[]>();
  for (const [index, chapter] of CHAPTERS.entries()) {
    if (chapter.trackId !== undefined || chapter.id === 17) continue;
    const names = storyStreetGrid(index), skills = streetStoryField(chapter.act, names);
    assert.equal(skills.length, names.length);
    skills.forEach((skill, slot) => { assert.equal(skill.lane, STREET_LANES[slot]); assert.deepEqual(skill.style, driverStyle(names[slot]!)); });
    fields.set(chapter.id, skills.slice(1).map(skill => level(skill.corner)));
  }
  // Irohazaka (Act 1): one host regular to chase, Daichi at club pace, everyone else still learning the mountain.
  assert.deepEqual(fields.get(12), ['novice', 'novice', 'club', 'novice', 'novice', 'novice', 'pro']);
  // Tokyo (Act 2): Daichi, Rei and the first host push like pros.
  assert.deepEqual(fields.get(13), ['club', 'club', 'pro', 'club', 'club', 'pro', 'pro']);
  // Kyoto and Nara (Act 3): Ren, Daichi and Rei are pros and the host club brings its ace.
  assert.deepEqual(fields.get(15), ['pro', 'club', 'pro', 'club', 'club', 'pro', 'ace']);
  assert.deepEqual(fields.get(16), ['pro', 'club', 'pro', 'club', 'club', 'pro', 'ace']);
  // The old practice field (two aces, three pros) is no longer anyone's first street race.
  assert.ok(!fields.get(12)!.includes('ace'));
});

test('the HUD tracks each chapter goal as the story checks it', () => {
  for (const [index, chapter] of CHAPTERS.entries()) {
    const goal = storyFeedGoal(index);
    if (chapter.id === 17) { assert.equal(goal, undefined, 'the bread round is unranked'); continue; }
    assert.equal(goal?.podium, 3);
    if (chapter.id === 10) assert.deepEqual(goal?.ahead, { slot: 7, ja: '天宮', en: 'AMAMIYA' });
    else assert.equal(goal?.ahead, undefined);
  }
  // The showdown's rival really starts in slot 7.
  const showdown = CHAPTERS.findIndex(chapter => chapter.id === 10);
  assert.equal(driverId(storyGrid(showdown)[7]!), 'toru');
});
