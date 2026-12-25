import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { RELIEF_URL } from '../src/game/three/real/keshou';

test('all eight relief fields repeat through their gutters and fade to neutral pigment at distance', async () => {
  // study.py emits unfiltered RGBA8 with a single data block. Reading the
  // bytes directly avoids colour management and alpha premultiplication.
  const file = await readFile(new URL('../public/' + RELIEF_URL, import.meta.url));
  const width = file.readUInt32BE(16), height = file.readUInt32BE(20);
  assert.deepEqual([width, height, file[24], file[25]], [1536, 768, 8, 6]);
  assert.equal(file.toString('ascii', 37, 41), 'IDAT');
  const pixels = inflateSync(file.subarray(41, 41 + file.readUInt32BE(33)));
  const stride = 1 + 4 * width;
  assert.equal(pixels.length, stride * height);
  for (let y = 0; y < height; y++) assert.equal(pixels[stride * y], 0);
  const roughness: number[] = [];
  for (let id = 0; id < 8; id++) {
    const left = (id % 4) * 384 + 32, bottom = Math.floor(id / 4) * 384 + 32;
    const offset = (x: number, y: number) => stride * (height - 1 - bottom - y) + 1 + 4 * (left + x);
    const sum = [0, 0, 0, 0], squares = [0, 0, 0, 0];
    for (let y = -32; y < 352; y++) for (let x = -32; x < 352; x++) {
      const i = offset(x, y);
      if (x < 0 || y < 0 || x >= 320 || y >= 320) {
        assert.equal(pixels.readUInt32LE(i), pixels.readUInt32LE(offset((x + 320) % 320, (y + 320) % 320)));
        continue;
      }
      for (let c = 0; c < 4; c++) {
        sum[c] += pixels[i + c];
        squares[c] += pixels[i + c] ** 2;
      }
    }
    const count = 320 ** 2;
    for (let c = 0; c < 4; c++) {
      const mean = sum[c] / count;
      if (c < 3) assert.ok(Math.abs(mean - 127.5) < .2, 'biased cell ' + id);
      assert.ok(squares[c] / count - mean ** 2 > .5, 'flat channel in cell ' + id);
    }
    roughness.push(sum[3] / count);
  }
  // Glazed facing and mosaic should catch sharper highlights than
  // porous brick, render or canvas, even after minification.
  assert.ok(Math.max(roughness[1], roughness[5]) + 50 < Math.min(roughness[0], roughness[2], roughness[7]));
});

test('the three tiled shop interiors retain individual faces and bevels after mesh compression', async t => {
  for (const shop of ['uoya', 'sentaku', 'tofu']) {
    const file = await readFile(new URL('../public/assets/models/shoten/' + shop + '.glb', import.meta.url));
    const g = await decodeModel(new Uint8Array(file).buffer);
    t.after(() => g.dispose());
    const p = g.getAttribute('position'), f = g.getAttribute('_finish'), n = g.getAttribute('normal');
    const depths = new Set<number>(), gloss = new Set<number>();
    let faces = 0, bevels = 0;
    for (let i = 0; i < g.index!.count; i += 3) {
      const a = g.index!.getX(i);
      if (Math.abs(f.getX(a) - .018) > .001) continue;
      if (n.getZ(a) < -.99) {
        depths.add(p.getZ(a));
        gloss.add(f.getY(a));
        faces++;
      } else {
        assert.ok(n.getZ(a) < 0, shop);
        bevels++;
      }
    }
    assert.equal(faces, 30 * 7 * 2, shop);
    assert.equal(bevels, 4 * faces, shop);
    assert.ok(depths.size >= 3 && gloss.size >= 6, shop);
  }
});
