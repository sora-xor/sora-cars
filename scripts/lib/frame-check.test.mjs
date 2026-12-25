import assert from 'node:assert/strict';
import test from 'node:test';
import { blankFrame, goodFrame } from './frame-check.mjs';

const picture = paint => { const out = []; for (let y = 0; y < 54; y++) for (let x = 0; x < 96; x++) out.push(...paint(x, y)); return out; };
const url = 'data:image/png;base64,' + Buffer.from('picture').toString('base64');
const black = picture(() => [0, 0, 0, 255]);
const night = picture((x, y) => { const v = y < 30 ? 3 : (x > 40 && x < 56 ? 60 : 7); return [v, v, v + 2, 255]; });

test('one flat colour, a cleared canvas and a few specks are not pictures', () => {
  assert.match(blankFrame(black), /flat/);
  assert.match(blankFrame(picture(() => [255, 255, 255, 255])), /flat/);
  assert.match(blankFrame(picture(() => [0, 0, 0, 0])), /transparent/);
  assert.match(blankFrame(picture((x, y) => x === 5 && y < 40 ? [255, 255, 255, 255] : [0, 0, 0, 255])), /flat/);
  assert.equal(blankFrame([]), 'no pixels');
});
test('a dark street with lamps on a wet road is a picture', () => assert.equal(blankFrame(night), null));
test('a blank frame is drawn again; a lost context is not', async () => {
  let drawn = 0;
  assert.equal(String(await goodFrame(async () => ({ small: ++drawn < 3 ? black : night, url }), 'a')), 'picture');
  assert.equal(drawn, 3);
  drawn = 0; await assert.rejects(goodFrame(async () => (drawn++, { small: black, url }), 'b'), /b: not a picture: one flat tone/); assert.equal(drawn, 3);
  drawn = 0; await assert.rejects(goodFrame(async () => (drawn++, { problem: 'lost' }), 'c'), /lost/); assert.equal(drawn, 1);
});
