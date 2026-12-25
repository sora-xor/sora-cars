import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import * as THREE from 'three';
import { buildStreetTree, natureMaterials, realForestTemplates } from '../src/game/three/real/nature-trees';
import { bindNeedles, cedarNeedles } from '../src/game/three/real/needle-sprays';

test('the four cedar projections store coverage-weighted light and depth with open gaps', () => {
  // The bake emits one IDAT chunk of unfiltered RGB scanlines.
  const png = readFileSync(new URL('../public/assets/r31/nature/koeda.png', import.meta.url));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20), png[24], png[25]], [512,512,8,2]);
  assert.equal(png.toString('ascii', 37, 41), 'IDAT');
  const raw = inflateSync(png.subarray(41, 41 + png.readUInt32BE(33)));
  const stride = 1 + 512*3;
  assert.equal(raw.length, stride * 512);
  const variants = new Set<number>();
  for (const x of [0,256]) for (const y of [0,256]) {
    let sum = 0, partial = 0;
    for (let j = y; j < y+256; j++) {
      assert.equal(raw[j*stride], 0);
      for (let i = x; i < x+256; i++) {
        const p = j*stride + 1 + i*3, cover = raw[p]!;
        assert.ok(raw[p+1]! <= cover && raw[p+2]! <= cover);
        sum += cover;
        if (cover > 0 && cover < 255) partial++;
      }
    }
    variants.add(sum);
    const coverage = sum / (255*256*256);
    assert.ok(coverage > .19 && coverage < .24 && partial > 7000);
  }
  assert.equal(variants.size, 4);
});

test('sugi skirt and end cap triangles all span the needle patch at each distance', () => {
  const woods = realForestTemplates();
  const street = ([0,1,2] as const).map(level => buildStreetTree('sugi', 123, level));
  try {
    for (const { leaves } of [...street, ...woods.slice(3,6)]) {
      const uv = leaves.getAttribute('uv'), ix = leaves.index!;
      const start = leaves.userData.coreFrom;
      assert.ok(start > 0 && start < ix.count);
      for (let j = start; j < ix.count; j += 3) {
        const a = ix.getX(j), b = ix.getX(j+1), c = ix.getX(j+2);
        const det = (uv.getX(b)-uv.getX(a)) * (uv.getY(c)-uv.getY(a))
          - (uv.getX(c)-uv.getX(a)) * (uv.getY(b)-uv.getY(a));
        assert.ok(Math.abs(det) > .025, 'near-degenerate patch on triangle ' + j/3);
      }
    }
  } finally {
    for (const tree of [...woods,...street]) { tree.bark.dispose(); tree.leaves.dispose(); }
  }
});

test('conifer foliage and shadows share a linear needle atlas and the same silhouette', () => {
  const compile = (mat: THREE.Material, lib: 'standard' | 'depth') => {
    const shader = { ...THREE.ShaderLib[lib], uniforms: {}, defines: {} } as THREE.WebGLProgramParametersWithUniforms;
    mat.onBeforeCompile(shader, undefined as never);
    return shader;
  };
  const tree = natureMaterials('conifer');
  const day = compile(tree.foliage, 'standard'), shadow = compile(tree.depth, 'depth');
  const atlas = day.uniforms.natureNeedles!.value as THREE.Texture;
  assert.equal(atlas.colorSpace, THREE.NoColorSpace);
  assert.equal(shadow.uniforms.natureNeedles!.value, atlas);
  assert.ok(day.fragmentShader.includes(cedarNeedles(true)));
  assert.ok(shadow.fragmentShader.includes(cedarNeedles(false)));
  assert.ok(!shadow.fragmentShader.includes('float newTip'));
  assert.ok(!compile(natureMaterials('mountain').foliage, 'standard').uniforms.natureNeedles);
  const partial = new THREE.Texture();
  bindNeedles(day, partial);
  const ready = day.uniforms.natureSpraysReady!;
  assert.equal(ready.value, 0);
  partial.image = { width: 512, height: 256 };
  assert.equal(ready.value, 0);
  partial.image = { width: 512, height: 512 };
  assert.equal(ready.value, 1);
  partial.dispose();
});
