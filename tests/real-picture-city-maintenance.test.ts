import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, REAL_SHUTTER_PATTERN, WALL_PATTERN } from '../src/game/three/period-city/geometry';
import type { PeriodLot } from '../src/game/three/period-city/layout';
import { downpipeDrain, meterBoard, rollerDoor } from '../src/game/three/period-city/shop-maintenance';
import { servicePrint, STREET_PRINT_SCALE, tokyoPanel } from '../src/game/three/period-city/signs';
import { realCity } from '../src/game/three/real/city';
import { configureReal } from '../src/game/three/real/options';

function shop(seed: number): PeriodLot {
  return { id: 'shop-' + seed, seed, typology: 'shophouse', district: 'kanda', row: 1, side: 1, p: 0,
    x: 0, z: 0, yaw: 0, clearance: 3.5, width: 8, depth: 10, storeys: 2, base: 0, rise: .3,
    footprint: { x: 0, z: 5, yaw: 0, halfX: 4, halfZ: 5 }, realFlankGap: [1, 1] };
}

test('a meter stays within its alley and wide flanks have a separate electrical service', () => {
  for (const s of [-1, 1] as const) for (const gap of [.19, .2, .5, 1.45]) {
    const b = new CityMeshBuilder(0, 0);
    meterBoard(b, { ...shop(7), realFlankGap: s === 1 ? [0, gap] : [gap, 0] }, s, 1);
    const parts = b.finish();
    if (gap < .2) { assert.equal(parts.size, 0); continue; }
    assert.deepEqual([...parts.keys()].sort(), ['metal', 'sign', 'wall']);
    for (const g of parts.values()) {
      const pos = g.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const depth = s * pos.getX(i) - 4;
        assert.ok(depth >= 0 && depth <= Math.min(.253, gap));
        assert.ok(pos.getZ(i) >= 0 && pos.getZ(i) <= 10);
      }
    }
    const labels = parts.get('sign')!;
    assert.equal(labels.getAttribute('position').count, gap < .5 ? 4 : 12);
    assert.equal(labels.getAttribute('normal').getX(0), s);
    assert.equal(labels.getAttribute('uv').getX(0), Math.fround(servicePrint('gas')[0]));
    assert.ok(b.triangles <= 108);
  }
});

test('a sloped plinth supports its drain and the roller door uses one sheet in the same wall batch', () => {
  const b = new CityMeshBuilder(0, 0), { rise } = shop(1);
  const paint = { wall(): number { throw new Error('the shoe inherited the building finish'); } };
  b.frame(0, rise + .1, 0, 0);
  b.pattern = WALL_PATTERN.siding;
  b.paint = paint;
  const print = b.print, saved = b.colour.clone();
  downpipeDrain(b, 3.88, rise, 9);
  assert.equal(b.paint, paint);
  b.paint = null;
  rollerDoor(b, { x0: -2, x1: 2, top: 2.6 }, .93, 1);
  assert.equal(b.pattern, WALL_PATTERN.siding);
  assert.equal(b.print, print);
  assert.ok(saved.equals(b.colour));
  const parts = b.finish();
  const wall = parts.get('wall')!, patterns = Array.from(wall.getAttribute('cityPattern').array);
  assert.ok(wall.boundingBox!.min.y < 0);
  assert.equal(patterns.filter(p => p === REAL_SHUTTER_PATTERN).length, 4);
  assert.ok(patterns.every(p => p === REAL_SHUTTER_PATTERN || p === WALL_PATTERN.plain));
  const notice = parts.get('sign')!;
  assert.ok(notice.boundingBox!.max.z < -.12, 'notice is in front of the slats');
  assert.equal(notice.getAttribute('uv').getX(0), Math.fround(servicePrint('closed')[0]));
  assert.ok(b.triangles <= 62);
});

test('all eight new strips stay inside the shared canvas after its street UV transform', () => {
  const keys = ['fire', 'closed', 'preparing', 'electric', 'gas', 'delivery', 'wednesday', 'tuesday'] as const;
  const oldBottom = tokyoPanel('喫茶白鳥')[1];
  let right = 0;
  for (const name of keys) {
    const [x0, y0, x1, y1] = servicePrint(name);
    assert.ok(x0 > right && x0 < x1 && x1 < 1);
    assert.ok(y0 < y1 && y1 < oldBottom);
    assert.ok(1 + (y0 - 1) * STREET_PRINT_SCALE > 0, name);
    right = x1;
  }
});

test('the service kit stays on the nearest real row and preserves the occupied floors and their seeds', t => {
  const previous = getPicture(), clutter = realCity.clutter;
  t.after(() => { setPicture(previous); configureReal('city', { clutter }); });
  const top = servicePrint('gas')[3] + 1e-6;
  function block(picture: Picture, on: number, row: 1 | 2 = 1) {
    setPicture(picture);
    configureReal('city', { clutter: on });
    const b = new CityMeshBuilder(0, 0);
    for (let seed = 1; seed <= 20; seed++) buildLot(b, { ...shop(seed), row }, []);
    const g = b.finish();
    return {
      windows: g.get('glass')!.getAttribute('cityWindow').array,
      prints: Array.from(g.get('sign')?.getAttribute('uv').array ?? []).filter(x => x <= top).length,
      shutters: Array.from(g.get('wall')!.getAttribute('cityPattern').array).filter(x => x === REAL_SHUTTER_PATTERN).length,
    };
  }
  const on = block('real', 1), off = block('real', 0);
  assert.ok(on.prints > 0 && on.shutters > 0);
  assert.deepEqual(on.windows, off.windows);
  for (const g of [off, block('real', 1, 2), block('pixel', 1), block('clean', 1)])
    assert.equal(g.prints + g.shutters, 0);
});
