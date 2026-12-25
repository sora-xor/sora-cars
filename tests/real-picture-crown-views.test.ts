import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import specimens from '../src/game/three/real/crown-views.json';
import { woodlandFringe, woodlandTile, woodlandUniforms } from '../src/game/three/real/nature-stands';

test('each Blender bearing retains a stem, partial leaf coverage, crown depth and directional light', () => {
  const silhouettes = new Set<string>();
  assert.equal(Object.keys(specimens).length, 6);
  for (const { views, top, radius } of Object.values(specimens)) {
    assert.ok(top > 8 && top < 24 && radius > 1.5 && radius < 9);
    assert.equal(views.length, 3);
    for (const view of views) {
      assert.equal(view.length, 16 * 32);
      assert.ok(view.every(n => Number.isInteger(n) && n >= 0 && n <= 65535));
      assert.ok(view.slice(0,16).some(Boolean) && view.slice(-16).some(Boolean));
      const cover = view.map(n => n & 15);
      assert.ok(cover.filter(c => c > 0 && c < 15).length > 70);
      silhouettes.add(cover.join(','));
      for (const shift of [4,8,12]) {
        const shaded = view.filter(Boolean).map(n => (n >> shift) & 15);
        assert.ok(new Set(shaded).size >= 5);
      }
    }
  }
  assert.equal(silhouettes.size, 18);
});

test('transparent bough belts use premultiplied data and agree with the distant skyline at every column', () => {
  const texture = woodlandFringe();
  assert.equal(woodlandUniforms().forestFringe.value, texture);
  assert.ok(texture.generateMipmaps && texture.minFilter === THREE.LinearMipmapLinearFilter);
  assert.equal(texture.colorSpace, THREE.NoColorSpace);
  const { data, width, height } = texture.image;
  const tips = woodlandTile().image.data;
  assert.ok(data instanceof Uint8Array && tips instanceof Uint8Array);
  const stride = height / 8;
  for (let belt = 0; belt < 8; belt++) {
    let openings = 0, partial = 0;
    for (let x = 0; x < width; x++) {
      const base = (belt * stride * width + x) * 4;
      let top = 6;
      for (let y = stride-1; y >= 0; y--) {
        const i = base + y * width * 4;
        const alpha: number = data[i+3]!;
        assert.ok(data[i]! <= alpha && data[i+1]! <= alpha && data[i+2]! <= alpha);
        if (y <= 3 || y >= 52) assert.equal(alpha, 0);
        const altitude = (y - 9 + .5) / 1.6;
        if (alpha >= 94) top = Math.max(top, altitude);
        if (alpha > 0 && alpha < 255) partial++;
        if (alpha < 94 && altitude < top && altitude > 7) openings++;
      }
      assert.equal(tips[base+3], Math.floor(255 * top / 26));
    }
    assert.ok(partial > width && openings > 10);
  }
});
