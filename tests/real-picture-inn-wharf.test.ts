import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { paintedFront, paintedSide } from '../src/game/three/period-city/painted-shops';
import { portWharf } from '../src/game/three/period-city/port-wharf';
import { saneiShed } from '../src/game/three/period-city/sanei-shed';
import { realInnShader } from '../src/game/three/real/city-inn';
import { QUAY_BOARD } from '../src/game/three/real/city-quay';

test('the room behind each inn window stays with its opening across chunk rebuilds', () => {
  const rooms = (origin: number) => {
    const b = new CityMeshBuilder(origin, -origin);
    b.frame(424.5, 15.1, 287, .47);
    for (const y of [1, 4]) {
      paintedFront(b, 'dining', -1, 1, y, y + 2, -.2);
      paintedSide(b, 'dining', 1, 1, 3, y, y + 2, 1);
    }
    paintedFront(b, 'boards', 1, 3, 0, 1, -.2);
    const mesh = b.finish().get('painted')!;
    const c = mesh.getAttribute('color'), values: number[] = [];
    for (let i = 0; i < 16; i += 4) {
      const seed = c.getZ(i);
      assert.ok(seed >= 0 && seed < 1);
      for (let j = 0; j < 4; j++) {
        assert.equal(c.getY(i + j), 1);
        assert.equal(c.getZ(i + j), seed);
      }
      values.push(seed);
    }
    assert.equal(c.getY(16), 0, 'the skirting carries no light');
    assert.equal(c.getZ(16), Math.fround(.035), 'the skirting retains its own gloss');
    mesh.dispose();
    return values;
  };
  assert.equal(new Set(rooms(0)).size, 4);
  assert.deepEqual(rooms(0), rooms(800));
});

test('the inn reuses the lit window atlas and keeps its paper screens when the room atlas is unavailable', () => {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} as Record<string, THREE.IUniform> };
  const night = { value: 1 }, rooms = { texture: new THREE.Texture(), ready: { value: 0 } };
  realInnShader(shader, night, rooms);
  assert.equal(shader.uniforms.innRooms.value, rooms.texture);
  assert.equal(shader.uniforms.innNight, night);
  assert.equal(shader.uniforms.innReady, rooms.ready);
  assert.match(shader.fragmentShader, /vec3 layer = vec3\(1\.\);\s+if \(innReady > \.5/);
  assert.match(shader.fragmentShader, /innInterior\(uv, ink, dims, fw, slant, seed\)/);
  assert.match(shader.fragmentShader, /normal = normalize\(normal \+ bow\)/);
  rooms.texture.dispose();
});

test('the warehouse lettering follows each fold in the siding without gaps or reversed normals', t => {
  const b = new CityMeshBuilder(0, 0);
  saneiShed(b);
  const parts = b.finish();
  t.after(() => { for (const part of parts.values()) part.dispose(); });
  const sign = parts.get('sign')!;
  const p = sign.getAttribute('position'), uv = sign.getAttribute('uv'), n = sign.getAttribute('normal');
  const strip = 4 * 4 * QUAY_BOARD.folds;
  assert.equal(p.count, 2 * strip);
  for (let i = 0; i < p.count; i += 4) {
    const dx = p.getX(i) - p.getX(i + 1), dz = p.getZ(i) - p.getZ(i + 1);
    assert.ok(dx > 0 && n.getZ(i) < 0);
    assert.ok(Math.abs(dx * n.getX(i) + dz * n.getZ(i)) < 1e-5);
    assert.ok(uv.getX(i) < uv.getX(i + 1));
    if (i % strip !== 0) {
      assert.equal(uv.getX(i + 1), uv.getX(i - 4));
      assert.equal(p.getX(i + 1), p.getX(i - 4));
      assert.equal(p.getZ(i + 1), p.getZ(i - 4));
    }
  }
});

test('the partly open wharf shutter looks into a recessed sorting floor, the closed warehouse has none', () => {
  const builder = new CityMeshBuilder(0, 0);
  const print = builder.print;
  portWharf(builder, 9, 11);
  assert.equal(builder.print, print);
  const open = builder.finish();
  const shop = open.get('shop')!;
  assert.ok(shop.boundingBox!.max.x < -12.1 && shop.boundingBox!.min.x < -16.8);
  for (const part of open.values()) part.dispose();
  const closed = new CityMeshBuilder(0, 0);
  portWharf(closed, 79, 81);
  const shut = closed.finish();
  assert.ok(shut.has('wall') && !shut.has('shop'));
  for (const part of shut.values()) part.dispose();
});
