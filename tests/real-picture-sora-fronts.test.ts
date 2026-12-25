import assert from 'node:assert/strict';
import test from 'node:test';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, type CityMaterialKey, type Vec3 } from '../src/game/three/period-city/geometry';
import { buildStreet } from '../src/game/three/period-city/street';
import { createPeriodCityLayout, type PeriodLot } from '../src/game/three/period-city/layout';
import { boxIndex, neonPrint, signPrint, SORA_BOARDS, type PrintRect } from '../src/game/three/period-city/signs';

const club = signPrint('board', SORA_BOARDS[0]!);
const boxes = neonPrint('box', boxIndex('SORA'));
const boards = SORA_BOARDS.map(i => signPrint('board', i));
const matches = (a: PrintRect, b: PrintRect) => a.every((v, i) => v === b[i]);
const close = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/** Inspect prints and dimensions before rotation into a chunk's frame. */
class Survey extends CityMeshBuilder {
  fascia = 0; sleeves = 0; boxes = 0; walls = 0;
  override smoothPaper() { /* The survey records no geometry to smooth. */ }
  override face(key: CityMaterialKey, points: readonly Vec3[], normal: Vec3) {
    if (this.mute) return;
    if (key === 'neon' && matches(this.print, boxes)) this.boxes++;
    if (key !== 'sign') return;
    if (this.colour.r === 0 && boards.some(uv => matches(this.print, uv))) this.walls++;
    const [u, v, s, t] = this.print;
    if (!(u > club[0] && s < club[2] && v > club[1] && t < club[3])) return;
    // The source circle spans x=190..322 and y=20..152 in the board.
    const dx = 511 / (club[2] - club[0]), dy = 255 / (club[3] - club[1]);
    assert.ok(close((u + s) / 2, (club[0] + club[2]) / 2));
    assert.ok(close((club[3] - (v + t) / 2) * dy + .5, 86));
    assert.ok(close((s - u) * dx, (t - v) * dy) && (s - u) * dx >= 132);
    const [x, y, z] = points[0]!, [x1, top, z1] = points[2]!;
    assert.ok(close(top - y, Math.hypot(x1 - x, z1 - z)), 'the disc stays round');
    assert.ok(y > 1 && Math.min(z, z1) > -2, 'inside the projecting case');
    if (normal[2] < 0) {
      assert.ok(x > x1); this.fascia++;
    } else {
      assert.ok((z1 - z) * normal[0] < 0, 'upright, readable from either approach');
      this.sleeves++;
    }
  }
}

test('the race emblem reaches shop fascias, both faces of projecting cases, lamp boxes and painted walls', t => {
  const was = getPicture();
  t.after(() => setPicture(was));
  setPicture('real');
  const b = new Survey(0, 0);
  for (let seed = 0; seed < 120; seed++) {
    const tall = seed % 3 === 0;
    const lot: PeriodLot = {
      seed, typology: tall ? 'zakkyo' : 'shophouse', storeys: tall ? 5 : 2, district: seed % 4 ? 'kanda' : 'nikko',
      id: String(seed), x: 0, z: 0, p: 0, side: seed % 2 ? -1 : 1, row: 1, yaw: 0, base: 0, rise: 0,
      width: 8, depth: 12, clearance: 3.4, footprint: { x: 0, z: 6, yaw: 0, halfX: 4, halfZ: 6 },
    };
    const before = b.sleeves;
    buildLot(b, lot, []);
    assert.equal((b.sleeves - before) % 2, 0);
  }
  assert.ok(b.fascia >= 8 && b.sleeves >= 40 && b.boxes >= 18 && b.walls >= 8,
    `fascia ${b.fascia}, sleeve ${b.sleeves}, box ${b.boxes}, wall ${b.walls}`);
});

test('two-sided enamel markers stay behind the kerb and survive a chunk boundary', t => {
  const was = getPicture();
  t.after(() => setPicture(was));
  setPicture('real');
  const poses = Array.from({ length: 81 }, (_, i) => ({ p: i * 8, x: 0, y: 0, z: i * 8, heading: 0, width: 6 }));
  const layout = createPeriodCityLayout({ poses, circuit: false, length: 640 },
    { districtAt: () => 'residential', real: true, groundHeightAt: () => 0 });
  const run = (start: number, end: number) => {
    const b = new CityMeshBuilder(0, 0);
    buildStreet(b, layout, start, end);
    const geometry = b.finish(), signs = geometry.get('sign');
    const out: number[][] = [];
    if (signs) {
      const pos = signs.getAttribute('position'), norm = signs.getAttribute('normal'), uv = signs.getAttribute('uv');
      for (let i = 0; i < pos.count; i += 4) {
        const mark = boards.some(([u, v, s, t]) => close(uv.getX(i), u + (s - u) * .305)
          && close(uv.getY(i), v) && close(uv.getY(i + 2), t));
        if (!mark) continue;
        for (let j = i; j < i + 4; ++j) assert.ok(Math.abs(pos.getX(j)) >= 6.2 && pos.getY(j) > 2.4);
        assert.ok(norm.getZ(i) * (pos.getX(i + 1) - pos.getX(i)) > 0);
        out.push([Math.round(pos.getZ(i)), norm.getZ(i)]);
      }
    }
    for (const g of geometry.values()) g.dispose();
    return out;
  };
  const all = run(0, 640);
  assert.ok(all.length >= 12 && all.length % 2 === 0);
  for (let i = 0; i < all.length; i += 2) assert.deepEqual(all[i + 1], [all[i]![0], 1]);
  assert.deepEqual(all, [...run(0, 320), ...run(320, 640)]);
});
