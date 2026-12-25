import assert from 'node:assert/strict';
import test from 'node:test';
import { Color, Vector3 } from 'three';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, WALL_PATTERN, type Vec3 } from '../src/game/three/period-city/geometry';
import type { PeriodLot } from '../src/game/three/period-city/layout';
import { amado, kanbanFront, kanbanStyle, mushikoRim, snowStops, sunshades, wingWalls } from '../src/game/three/period-city/street-elevations';

const shop: PeriodLot = {
  id: 'kanda', seed: 0, district: 'kanda', typology: 'shophouse', row: 1, side: -1,
  width: 8, depth: 11, storeys: 3, clearance: 3.6, x: 0, z: 0, p: 50, base: 0, rise: 0, yaw: 0,
  footprint: { x: 0, z: 5.5, yaw: 0, halfX: 4, halfZ: 5.5 },
};

// Inspect the faces before the builder transforms them into chunk space.
function detail(draw: (b: CityMeshBuilder) => void) {
  const points: Vec3[] = [], b = new CityMeshBuilder(0, 0);
  b.pattern = WALL_PATTERN.brick;
  b.face = (kind, face, n) => {
    assert.ok(kind === 'metal' || kind === 'wall');
    const a = new Vector3(...face[0]!);
    const normal = new Vector3(...n);
    assert.ok(Math.abs(normal.length() - 1) < .001);
    for (let i = 2; i < face.length; i++) {
      const u = new Vector3(...face[i - 1]!).sub(a), v = new Vector3(...face[i]!).sub(a);
      assert.ok(Math.abs(u.cross(v).dot(normal)) > 1e-7, 'non-degenerate triangles');
    }
    points.push(...face);
  };
  draw(b);
  assert.equal(b.pattern, WALL_PATTERN.brick);
  return points;
}

test('shops vary their parapet silhouettes without moving a sash or covering a sign', () => {
  const shapes = new Set<string>(), heights = new Set<number>();
  let traditional = 0, ordinary = 0;
  for (let seed = 0; seed < 80; seed++) {
    const lot = { ...shop, seed };
    if (kanbanStyle({ ...lot, character: 'sanjo' }, true)) traditional++;
    const shape = kanbanStyle(lot, false);
    if (!shape) continue;
    ordinary++;
    shapes.add(shape);
    const draw = (row: 1 | 2) => detail(b => kanbanFront(b, { ...lot, row }, 3.1, 2.7, 9.2, 3, shape, false));
    const front = draw(1), rear = draw(2);
    // The capitals flare no farther than the original 5 cm roof trim.
    assert.ok(front.every(([x, y, z]) => Math.abs(x) <= 4.05 && y > 3.4 && z >= -.45 && z <= .18));
    for (const floor of [3.1, 5.8]) {
      for (const centre of [-8 / 3, 0, 8 / 3]) {
        assert.ok(front.every(([x, y]) => Math.abs(x - centre) > .85 || y < floor + .8 || y > floor + 2.15));
      }
    }
    assert.ok(rear.length < front.length && rear.every(([, y]) => y > 8.8));
    const top = Math.max(...front.map(p => p[1]));
    assert.equal(top, Math.max(...rear.map(p => p[1])));
    heights.add(top);
  }
  assert.equal(shapes.size, 3);
  assert.ok(heights.size > 14 && traditional > 0 && traditional < ordinary && ordinary < 80);
  assert.equal(kanbanStyle({ ...shop, character: 'gion' }, true), undefined);
});

test('the machiya moulding returns to the grille and leaves a clear oval, with both wings against the soffit', () => {
  const plaster = new Color('#eedacc');
  const rim = detail(b => mushikoRim(b, -1, 1, 3.85, 4.5, plaster));
  assert.ok(rim.some(([x, , z]) => x > 1 && z < -.01));
  assert.ok(rim.some(([, , z]) => z === -.01));
  assert.ok(rim.every(([x, y, z]) => Math.hypot(x / .92, (y - 4.175) / .27) >= 1 && z <= -.01));
  const wall = detail(b => wingWalls(b, shop, plaster, 5.3));
  for (const s of [-1, 1]) assert.ok(wall.some(([x, y, z]) => s * x > 3.7 && y === 5.3 && z < -.6));
  assert.ok(wall.every(([x, y, z]) => Math.abs(x) >= 3.7 && y > 3.32 && z > -1));
});

test('tenant sunshades stay above lettering, offices leave the roof sign clear and the house closes only one shutter', () => {
  let tenants = 0, offices = 0, shutters = 0;
  const floors = [3.4, 6.4, 9.4, 12.4, 15.4];
  for (let seed = 0; seed < 24; seed++) {
    const lot = { ...shop, seed };
    const shade = detail(b => sunshades(b, lot, floors, 2.3, false));
    const office = detail(b => sunshades(b, lot, floors, 2.65, true));
    if (shade.length) tenants++;
    if (office.length) offices++;
    assert.ok(shade.every(([x, y]) => Math.abs(x) <= 2.65 && (y - 3.4) % 3 > 1.85));
    assert.ok(office.every(([, y]) => y < 12.4));
    const panels = [-2, 2].map(x => detail(b => amado(b, lot, x, 1.7, x + .89, 3.75, 4.95))).filter(p => p.length);
    assert.ok(panels.length <= 1);
    if (panels.length) shutters++;
    assert.ok(panels.flat().every(([, y, z]) => y >= 3.75 && y <= 4.95 && z >= -.14 && z < 0));
  }
  assert.ok([tenants, offices, shutters].every(n => n > 0 && n < 24));
});

test('both mountain roof fittings meet the actual roof plane and stay below the ridge', () => {
  for (const seed of [0, 1]) {
    const h = 2.9, rise = 2, overhang = .6, run = shop.depth / 2 + overhang, drop = rise * overhang / run;
    const fitting = detail(b => snowStops(b, { ...shop, seed }, h, rise, overhang));
    const gaps = fitting.map(([, y, z]) => y - (h - drop + (z + overhang) * (rise + drop) / run));
    assert.ok(Math.min(...gaps) < 0 && Math.max(...gaps) > .09);
    assert.ok(fitting.every(([x, y, z]) => Math.abs(x) < 4.36 && y < h + rise && z > 0 && z < 1));
  }
});

test('sloped shop copings appear only on ordinary Real front and second rows', t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  let seed = 0;
  while (!kanbanStyle({ ...shop, seed }, false) && seed < 80) seed++;
  const hasCoping = (lot: PeriodLot) => {
    const b = new CityMeshBuilder(0, 0), face = b.face.bind(b);
    let found = false;
    b.face = (key, points, normal) => {
      if (key === 'metal' && points.some(([, y, z]) => y > 8 && z === -.302) && normal[1] > 0 && Math.abs(normal[0]) > .01) found = true;
      face(key, points, normal);
    };
    buildLot(b, lot, []);
    b.finish().forEach(g => g.dispose());
    return found;
  };
  for (const picture of ['real', 'clean', 'pixel'] as const) {
    setPicture(picture);
    assert.equal(hasCoping({ ...shop, seed }), picture === 'real');
    assert.equal(hasCoping({ ...shop, seed, row: 2 }), picture === 'real');
    assert.equal(hasCoping({ ...shop, seed, row: 3 }), false);
    assert.equal(hasCoping({ ...shop, seed, roadFront: 'machiya' }), false);
  }
});

test('two neighbouring shops have separate shades with aligned hems in Real', t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  function shades(seed: number, picture: 'pixel' | 'real' | 'clean') {
    setPicture(picture);
    const b = new CityMeshBuilder(0, 0), face = b.face.bind(b);
    const frames: { left: number; right: number; y: number; z: number }[] = [];
    b.face = (key, points, normal) => {
      const [x, y, z] = points[0]!, [u, v] = points[2]!;
      if (key === 'awning' && normal[2] === -1 && z < -.3 && Math.abs(Math.abs(y - v) - .26) < .0001)
        frames.push({ left: Math.min(x, u), right: Math.max(x, u), y, z });
      face(key, points, normal);
    };
    buildLot(b, { ...shop, seed, width: 10, footprint: { ...shop.footprint, halfX: 5 } }, []);
    b.finish().forEach(g => g.dispose());
    return frames.sort((a, b) => a.left - b.left);
  }
  let count = 0;
  for (let seed = 0; seed < 30; seed++) {
    const pixel = shades(seed, 'pixel');
    if (!pixel.length) continue;
    assert.deepEqual(shades(seed, 'clean'), pixel);
    const pair = shades(seed, 'real');
    assert.equal(pair.length, 2, String(seed));
    const [a, b] = pair;
    assert.equal(a.z, b.z);
    assert.equal(a.y, b.y);
    assert.ok(a.right < 0 && b.left > 0 && b.left - a.right < .1);
    assert.equal(a.left, pixel[0].left);
    assert.equal(b.right, pixel[0].right);
    count++;
  }
  assert.ok(count > 5);
});
