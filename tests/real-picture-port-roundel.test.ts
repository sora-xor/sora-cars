import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { shippingCrest } from '../src/game/three/period-city/port-roundel';
import { PortStores } from '../src/game/three/period-city/port-stores';
import { portWharf } from '../src/game/three/period-city/port-wharf';
import { neonPrint, signIndex, signPrint } from '../src/game/three/period-city/signs';
import { prepareBannerCloth } from '../src/game/three/real/banner-cloth';

test('both sides of the harbour drums carry the full Motor Club disc at constant texel scale', t => {
  const [left, bottom, right, top] = signPrint('board', signIndex('board', 'MOTOR CLUB'));
  for (const shed of [true, false]) {
    const b = new CityMeshBuilder(3, 19), saved = b.print;
    if (shed) portWharf(b, 45, 46);
    else {
      b.frame(-12.1, .045, 45, -Math.PI / 2);
      shippingCrest(b, 0);
    }
    assert.equal(b.print, saved);
    assert.ok(b.triangles < (shed ? 5500 : 400));
    const parts = b.finish();
    t.after(() => { for (const g of parts.values()) g.dispose(); });
    const signs = parts.get('sign')!, index = signs.index!;
    const p = signs.getAttribute('position'), n = signs.getAttribute('normal'), uv = signs.getAttribute('uv');
    const x = -12.1 + (shed ? 2.22 : 1.475) - b.originX, y = .045 + (shed ? 7.05 : 9.69);
    const radius = shed ? .78 : .8;
    for (const side of [-1, 1]) {
      let area = 0;
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i), c = index.getX(i + 1), d = index.getX(i + 2);
        if (n.getZ(a) !== side || p.getY(a) < y - radius - .001) continue;
        for (const j of [a, c, d]) {
          const dx = p.getX(j) - x, dy = p.getY(j) - y;
          assert.ok(Math.hypot(dx, dy) < radius + .001);
          const u = .5 + (uv.getX(j) - left) * 511 / (right - left);
          const v = .5 + (top - uv.getY(j)) * 255 / (top - bottom);
          assert.ok(Math.abs(u - (256 + 71 * side * dx / radius)) < .001);
          assert.ok(Math.abs(v - (86 - 71 * dy / radius)) < .001);
        }
        area += side * ((p.getX(c) - p.getX(a)) * (p.getY(d) - p.getY(a))
          - (p.getY(c) - p.getY(a)) * (p.getX(d) - p.getX(a))) / 2;
      }
      assert.ok(area > .98 * Math.PI * radius ** 2 && area <= Math.PI * radius ** 2);
    }
  }
});

test('the SORA 1986 and Racing spans stay tied to their galleries through a full gust', async t => {
  const stores = new PortStores(async () => new THREE.BufferGeometry());
  await stores.ready;
  t.after(() => stores.dispose());
  for (const [station, print] of [[24, 1], [66, 3]]) {
    const b = new CityMeshBuilder(0, 0);
    portWharf(b, station, station + 1, stores.batch(b));
    const parts = b.finish();
    t.after(() => { for (const g of parts.values()) g.dispose(); });
    const cloth = parts.get('flag')!;
    prepareBannerCloth(cloth);
    const p = cloth.getAttribute('position'), uv = cloth.getAttribute('uv'), weights = cloth.getAttribute('cityCloth');
    const [u0, v0, u1, v1] = neonPrint('banner', print);
    let bow = 0;
    for (let i = 0; i < p.count; i++) {
      if (weights.getZ(i) < 8) continue;
      const u = weights.getX(i), v = weights.getY(i), travel = weights.getW(i);
      assert.ok(Math.abs(uv.getX(i) - (u0 + (u1 - u0) * u)) < 1e-6);
      assert.ok(Math.abs(uv.getY(i) - (v0 + (v1 - v0) * v)) < 1e-6);
      if (u === 0 || u === 1) assert.equal(travel, 0);
      assert.ok(p.getX(i) - travel > -12.1 + 1.64, 'clear of the top rail and bolt heads');
      assert.ok(p.getY(i) - 1.12 * travel > 4.6, 'clear of the hanging lamps');
      bow = Math.max(bow, travel);
    }
    assert.ok(bow > .14);
  }
});
