import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { keepLastCorner, useFirstCorner } from '../src/game/three/flat-corner';
import { decodeModel } from '../src/game/three/period-city/baked-model';

test('every triangle keeps its winding and starts at the corner that used to come last', async t => {
  const g = await decodeModel(new Uint8Array(await readFile(new URL('../public/assets/models/kairo/kouran.glb', import.meta.url))).buffer);
  t.after(() => g.dispose());
  const before = g.index!.array.slice(), version = g.index!.version;
  keepLastCorner(g.index, false);
  assert.deepEqual(g.index!.array, before, 'nothing moves where the last corner still counts');
  keepLastCorner(g.index, true);
  assert.ok(before.length >= 300 && g.index!.version > version);
  for (let i = 0; i < before.length; i += 3)
    assert.deepEqual([...g.index!.array.slice(i, i + 3)], [before[i + 2], before[i], before[i + 1]]);
  const once = g.index!.array.slice();
  keepLastCorner(g.index, true);
  assert.deepEqual(g.index!.array, once, 'a shared index turns only once');
});

test('the renderer takes the first corner where it can, and again after the context comes back', () => {
  const calls: number[] = [], heard = new Map<string, () => void>();
  const renderer = (ext: object | null) => ({ getContext: () => ({ getExtension: (n: string) => n === 'WEBGL_provoking_vertex' ? ext : null }),
    domElement: { addEventListener: (n: string, f: () => void) => heard.set(n, f) } }) as unknown as THREE.WebGLRenderer;
  assert.equal(useFirstCorner(renderer({ FIRST_VERTEX_CONVENTION_WEBGL: 0x8E4D, provokingVertexWEBGL: (m: number) => calls.push(m) })), true);
  heard.get('webglcontextrestored')!();
  assert.deepEqual(calls, [0x8E4D, 0x8E4D]);
  assert.equal(useFirstCorner(renderer(null)), false, 'other browsers keep WebGL’s own rule');
});

test('only the joinery shader has flat values that differ within a triangle, and its models are turned', async () => {
  // A new flat value must be constant across each triangle, or its model must go through keepLastCorner.
  const read = (f: string) => readFile(new URL('../src/game/three/' + f, import.meta.url), 'utf8');
  const { globSync } = await import('node:fs'), root = new URL('../src/game/three/', import.meta.url).pathname;
  const names = new Set<string>();
  for (const f of globSync('**/*.ts', { cwd: root })) {
    for (const line of (await read(f)).split('\n')) {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) continue;
      for (const m of line.matchAll(/\bflat (?:varying|out) (?:(?:highp|mediump) )?\w+ (\w+)/g)) names.add(m[1]!);
    }
  }
  assert.deepEqual([...names].sort(), ['soraWindowOrigin', 'vHouse', 'vRcCut', 'vSpriteCell', 'vSpriteDress', 'vSpriteInfo', 'vSpritePerson', 'vSpriteTexture', 'veilLight']);
  assert.match(await read('period-city/joinery-batch.ts'), /keepLastCorner\(owner\.geometry\.index\)/);
  assert.match(await read('period-city/wayside.ts'), /keepLastCorner\(shape\.index\)/);
});
