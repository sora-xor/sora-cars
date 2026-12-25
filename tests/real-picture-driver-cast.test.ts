import assert from 'node:assert/strict';
import test from 'node:test';
import { PRACTICE_NAMES } from '../src/game/garage-grid';
import { CHAPTERS, chapterPosition, storyGrid, storyStreetGrid } from '../src/game/story';
import { driverCast } from '../src/game/three/driver-cast';

const cast = (names: readonly string[]) => names.map((_, slot) => driverCast(names, slot));

test('Arcade gives YOU the Aki portrait only in a complete story grid, including replays', () => {
  assert.deepEqual(cast(PRACTICE_NAMES), [0, 1, 2, 3, 4, 5, -1, -1]);
  for (const [i, chapter] of CHAPTERS.entries()) {
    if (chapter.trackId === undefined) continue;
    const recorded = [...storyGrid(i)];
    assert.deepEqual(cast(recorded), [1, 2, 3, 4, 5, i >= chapterPosition(2) ? 6 : -1, 0, i >= chapterPosition(3) ? 7 : -1]);
    recorded[7] = 'Guest';
    assert.equal(driverCast(recorded, 6), -1);
  }
});

test('street grids keep Aki at the wheel through the solo delivery and distinguish Rei from local hosts', () => {
  for (const [i, { id, route }] of CHAPTERS.entries()) {
    if (!route) continue;
    const guests = [13, 15, 16].includes(id) ? [6, -1] : [-1, -1];
    assert.deepEqual(cast(storyStreetGrid(i)), id === 17 ? [0] : [0, 1, 2, 3, 4, 5, ...guests]);
  }
});

test('a reused grid follows exact driver names with or without readings and clears replaced occupants', () => {
  const names = ['YOU · 空本アキ', '空井レン', '天羽メイ', '雲野ダイチ', '空木ユイ', '天野ジュン', '空城レイ', 'SORA ゲスト'];
  assert.deepEqual(cast(names), [0, 1, 2, 3, 4, 5, 6, -1]);
  names.reverse();
  assert.deepEqual(cast(names), [-1, 6, 5, 4, 3, 2, 1, 0]);
  names[1] = '天宮トオル';
  assert.equal(driverCast(names, 1), 7);
  for (const name of ['空城', '空城レイ2', '天宮（別名）トオル', '空井レンの母', 'TEAM 空本アキ', 'YOU', '']) {
    names[1] = name;
    assert.equal(driverCast(names, 1), -1);
  }
  assert.equal(driverCast([], 0), -1);
});
