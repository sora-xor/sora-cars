import assert from 'node:assert/strict';
import test from 'node:test';
import { HudStamp } from '../src/game/drive/hud-stamp';
import { damageFlash, drawGaps, drawGoal, gapStampKey } from '../src/game/drive/hud';
import type { RaceFeed } from '../src/game/drive/standings';

test('standings and damage captions refresh on visible changes, including colour and flash phase', () => {
  const key = (seconds: number, name = 'A', behind = false) => gapStampKey({
    slipstream: false, [behind ? 'behind' : 'ahead']: { name, seconds },
  });
  assert.equal(key(.702), key(.703));
  assert.notEqual(key(.71), key(.72));
  assert.notEqual(key(.999), key(1));
  assert.notEqual(key(2), key(2, 'B'));
  assert.notEqual(key(2), key(2, 'A', true));
  assert.equal(key(10.01), key(10.02));
  assert.equal(damageFlash(74, 1), false);
  assert.equal(damageFlash(75, 1), true);
  assert.equal(damageFlash(75, 1.25), false);
});

test('HUD captions preserve fractional positioning and repaint on content, scale or context changes', () => {
  const stamp = new HudStamp();
  let lost = false, restore: (() => void) | undefined, paints = 0;
  const draws: number[][] = [], transforms: number[][] = [];
  const canvas = {
    width: 0, height: 0,
    addEventListener(type: string, fn: () => void) { if (type === 'contextrestored') restore = fn; },
    getContext() { return tile; },
  };
  const tile = {
    canvas, clearRect() {}, resetTransform() {}, isContextLost: () => lost,
    setTransform(...values: number[]) { transforms.push(values); },
  } as unknown as CanvasRenderingContext2D;
  let scaleX = 1, scaleY = 1;
  const display = {
    canvas: { ownerDocument: { createElement: () => canvas } },
    shadowColor: 'black', shadowBlur: 5, shadowOffsetY: 1,
    resetTransform() { scaleX = scaleY = 1; },
    setTransform(x: number, b: number, c: number, y: number, e: number, f: number) {
      assert.deepEqual([b,c,e,f], [0,0,0,0]);
      scaleX = x; scaleY = y;
    },
    drawImage(im: typeof canvas, x: number, y: number) {
      assert.equal(this.shadowColor, 'transparent');
      assert.deepEqual([scaleX, scaleY], [1, 1]);
      draws.push([x, y, im.width, im.height]);
    },
  };
  const ctx = display as unknown as CanvasRenderingContext2D;
  function show(key: string, scale = 1.5) {
    scaleX = scaleY = scale;
    stamp.draw(ctx, scale, scale, key, 11, 5, 50, 21, target => {
      assert.equal(target, lost ? ctx : tile);
      assert.equal(target.shadowBlur, 5);
      assert.equal(target.shadowOffsetY, 1);
      ++paints;
    });
    assert.deepEqual([scaleX, scaleY, display.shadowColor], [scale, scale, 'black']);
  }
  show('rank 5'); show('rank 5');
  assert.deepEqual(transforms, [[1.5,0,0,1.5,-16,-7]]);
  assert.deepEqual(draws, [[16,7,76,32],[16,7,76,32]]);
  assert.equal(paints, 1);
  show('rank 4'); show('rank 4', 2);
  assert.equal(paints, 3);
  lost = true;
  show('rank 4', 2);
  assert.equal(draws.length, 4);
  lost = false; restore!(); show('rank 4', 2); show('rank 4', 2);
  assert.equal(paints, 5);
  assert.equal(draws.length, 6);
  show('rank 3', 1);
  display.drawImage = () => { throw new Error('draw failed'); };
  assert.throws(() => show('rank 2', 2), /draw failed/);
  assert.deepEqual([scaleX, scaleY, display.shadowColor], [2, 2, 'black']);
});

test('each standings block keeps the keyline clear and soft shadow under the fill with one saved state', () => {
  const lines: string[] = [];
  let depth = 0, saves = 0;
  const ctx = {
    shadowColor: 'transparent',
    save() { assert.equal(depth++, 0); saves++; },
    restore() { assert.equal(--depth, 0); },
    strokeText(text: string) {
      assert.equal(this.shadowColor, 'transparent');
      lines.push(text);
    },
    fillText(text: string) {
      assert.equal(this.shadowColor, 'rgba(12,16,28,.85)');
      assert.equal(text, lines.at(-1));
    },
  };
  const feed: RaceFeed = {
    slipstream: false,
    ahead: { name: 'A', seconds: .62 }, behind: { name: 'B', seconds: 1.24 },
    goal: { ja: '順位', en: 'Rank', note: { ja: '上位', en: 'Top' }, met: true },
  };
  drawGaps(ctx as unknown as CanvasRenderingContext2D, 20, 100, feed, false);
  drawGoal(ctx as unknown as CanvasRenderingContext2D, 400, 100, 'right', feed, false);
  assert.deepEqual([lines.length, depth, saves], [6, 0, 2]);
});
