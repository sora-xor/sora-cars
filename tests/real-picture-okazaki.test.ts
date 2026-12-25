import assert from 'node:assert/strict';
import test from 'node:test';
import { getPicture, setPicture, type Picture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { CANAL_COPING, CANAL_DECK, canalDistance, createPeriodCityLayout, seeded } from '../src/game/three/period-city/layout';
import { okazakiBank, okazakiGarden } from '../src/game/three/period-city/okazaki-garden';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';

test('Keiryū-bashi keeps both rows of reflections anchored to the lanterns and the road deck clear', () => {
  const poses = [0, 220].map(p => ({ p, x: 0, z: p, y: 0, width: 5, heading: 0 }));
  const canal = { width: 16, depth: 1.2, points: [[-96, 89], [96, 91]] } as const;
  const layout = createPeriodCityLayout({ poses, circuit: false, length: 220 }, {
    groundHeightAt: () => 0, districtAt: () => 'forest', street: {
      guides: [], footbridges: [], canals: [canal], arches: [{ p: 160, kind: 'heian-torii' }],
    },
  });
  const previous = getPicture();
  function draw(mode: Picture, from = 0, to = 220) {
    setPicture(mode);
    const b = new CityMeshBuilder(0, 0);
    buildOpenGround(b, layout, from, to);
    const meshes = b.finish(), water = meshes.get('water')!;
    const p = water.getAttribute('position'), c = water.getAttribute('color');
    const rows = Array.from({ length: p.count / 4 }, (_, i) => {
      const k = i * 4;
      return { x0: p.getX(k), x1: p.getX(k + 1), y: p.getY(k),
        start: c.getX(k) * 8192, end: c.getY(k) * 8192, kind: c.getZ(k) };
    });
    for (const mesh of meshes.values()) mesh.dispose();
    return { rows, beacons: b.beacons };
  }
  try {
    const pixel = draw('pixel'), real = draw('real');
    assert.deepEqual(draw('clean'), pixel);
    assert.ok(pixel.rows.every(row => row.kind === 1 && row.y === Math.fround(-canal.depth)));
    assert.deepEqual(real.rows, [...draw('real', 0, 90).rows, ...draw('real', 90).rows]);
    assert.ok(real.rows.every(row => row.y > -canal.depth && row.y < 0));
    assert.ok(real.beacons.length > 0);
    for (let i = 0; i < real.beacons.length; i += 7) {
      const x = real.beacons[i]!;
      const segment = real.rows.find(row => x >= row.x0 && x < row.x1)!;
      assert.equal(segment.kind, .375);
      const phase = (segment.start + (segment.end - segment.start) * (x - segment.x0) / (segment.x1 - segment.x0)) / 12;
      assert.ok(Math.abs(phase - Math.round(phase)) < .02);
    }
    for (const row of real.rows)
      if (Math.abs((row.x0 + row.x1) / 2) < 5 + CANAL_DECK) assert.equal(row.kind, 1);
  } finally { setPicture(previous); }
});

test('maples and lanterns line the north bank outside the deck in both seasons, with no invented galleries', () => {
  const poses = Array.from({ length: 81 }, (_, i) => ({ p: i * 4, x: 0, z: i * 4, y: 0, width: 5, heading: 0 }));
  const canal = { width: 16, depth: 1.2, points: [[-95, 91], [0, 90], [95, 92]] } as const;
  for (const storySummer of [false, true]) {
    const layout = createPeriodCityLayout({ poses, circuit: false, length: 320, storySummer }, {
      districtAt: () => 'park', groundHeightAt: () => 0, real: true, crossings: [],
      landmarks: [{ p: 150, side: -1, kind: 'modern-art-museum', clearance: 14, length: 40, depth: 72 }],
      street: { guides: [], footbridges: [], canals: [canal] },
    });
    const b = new CityMeshBuilder(0, 0);
    okazakiBank(b, layout, canal, 90);
    const check = (x: number, z: number) => {
      assert.ok(Math.abs(x) > 5 + CANAL_DECK);
      assert.ok(z > 90 && canalDistance([canal], x, z) > CANAL_COPING);
    };
    const lanterns = new Set<number>(), maples = new Set<number>();
    for (const [key, g] of b.finish()) {
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        check(p.getX(i), p.getZ(i));
        assert.notEqual(key, 'painted', 'the 1979-83 aerial shows trees here, not tea houses');
        if (key === 'lamp') lanterns.add(Math.sign(p.getX(i)));
      }
      g.dispose();
    }
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      check(b.flora[i + 1]!, b.flora[i + 3]!);
      if (b.flora[i] !== FLORA_KIND.maple) continue;
      maples.add(Math.sign(b.flora[i + 1]!));
      assert.equal(b.flora[i + 6]! < b.flora[i + 7]!, storySummer);
    }
    assert.deepEqual(lanterns, new Set([-1, 1]));
    assert.deepEqual(maples, new Set([-1, 1]));
  }
});

test('the west skyline shows lit returns from the bend, with low tiled shops below the flats', () => {
  const poses = [0, 220].map(p => ({ p, x: 0, z: p, y: 0, width: 5, heading: 0 }));
  const canal = { width: 16, depth: 1.2, points: [[-96, 89], [96, 91]] } as const;
  const layout = createPeriodCityLayout({ poses, circuit: false, length: 220 }, {
    districtAt: () => 'park', groundHeightAt: () => 0, real: true, crossings: [], landmarks: [],
    street: { guides: [], footbridges: [], canals: [canal] },
  });
  const b = new CityMeshBuilder(0, 0);
  okazakiBank(b, layout, canal, 90);
  const meshes = b.finish(), lamps = meshes.get('lamp')!;
  const p = lamps.getAttribute('position'), n = lamps.getAttribute('normal'), c = lamps.getAttribute('color');
  let shop = false, front = false, side = false;
  for (let i = 0; i < p.count; i++) {
    if (p.getX(i) < 20 || c.getX(i) < 1) continue;
    if (p.getX(i) < 58 && p.getZ(i) > 115 && p.getZ(i) < 129 && p.getY(i) < 3) shop = true;
    if (p.getZ(i) < 145 || p.getY(i) < 5) continue;
    if (n.getZ(i) < -.95) front = true;
    if (n.getX(i) < -.95) side = true;
  }
  for (const mesh of meshes.values()) mesh.dispose();
  assert.ok(shop && front && side);
});

test('the planting along Jingū-michi clears the road and canal, holds no pavilions and resumes at the same place across chunk cuts', () => {
  const poses = Array.from({ length: 81 }, (_, i) => ({ p: i * 4, x: 0, z: i * 4, y: 0, width: 5, heading: 0 }));
  const layout = createPeriodCityLayout({ poses, circuit: false, length: 320 }, {
    districtAt: () => 'park', groundHeightAt: () => 0, real: true, crossings: [], landmarks: [],
    street: { guides: [], footbridges: [], canals: [{ width: 16, depth: 1.2, points: [[-80, 90], [80, 90]] }] },
  });
  for (const side of [-1, 1] as const) {
    const run = { district: 'park', side, start: 0, end: 320 } as const;
    const build = (from: number, to: number) => {
      const b = new CityMeshBuilder(0, 0);
      okazakiGarden(b, layout, run, 160, from, to);
      const meshes = b.finish();
      assert.ok(!meshes.has('painted') && !meshes.has('roof'), 'nothing was built between the road and the park');
      for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
        assert.ok(b.flora[i + 1]! * side > 7);
        assert.ok(Math.abs(b.flora[i + 3]! - 90) > 8);
      }
      for (const geometry of meshes.values()) geometry.dispose();
      return { flora: b.flora };
    };
    const all = build(0, 320), start = build(0, 143), end = build(143, 320);
    assert.ok(all.flora.length > 0);
    assert.deepEqual(all.flora, start.flora.concat(end.flora));
  }
});

test('the museum wings have lit windows on both floors facing the park and canal only in Real', () => {
  const previous = getPicture();
  function draw(mode: Picture) {
    setPicture(mode);
    const b = new CityMeshBuilder(0, 0);
    buildLandmark(b, 'kyoto-museum', seeded(1986));
    const faces = new Set<string>();
    for (const [key, mesh] of b.finish()) {
      const p = mesh.getAttribute('position'), n = mesh.getAttribute('normal');
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        assert.ok(Math.abs(x) <= 56 && z >= -3 && z <= 72 && y < 31);
        if (key !== 'lamp') continue;
        if (Math.abs(x) > 55 && n.getX(i) * Math.sign(x) > .95) faces.add(`side ${Math.sign(x)} ${y > 7}`);
        if (z > 70 && n.getZ(i) > .95) faces.add(`rear ${Math.sign(x)} ${y > 7}`);
      }
      mesh.dispose();
    }
    return faces;
  }
  try {
    assert.equal(draw('pixel').size, 0);
    assert.equal(draw('clean').size, 0);
    assert.equal(draw('real').size, 8);
  } finally { setPicture(previous); }
});

test('Okazaki path lights follow the walk across chunk cuts with seasonal maples behind the hedge', () => {
  const poses = [0, 700].map(p => ({ p, x: 0, z: p, y: 0, width: 5, heading: 0 }));
  for (const storySummer of [false, true]) {
    const layout = createPeriodCityLayout({ poses, circuit: false, length: 700, storySummer }, {
      districtAt: () => 'park', groundHeightAt: () => 0, real: true, crossings: [], landmarks: [],
      street: { guides: [], footbridges: [] },
    });
    for (const side of [-1, 1] as const) {
      const run = { district: 'park', side, start: 0, end: 700 } as const;
      const draw = (from: number, to: number) => {
        const b = new CityMeshBuilder(0, 0);
        okazakiGarden(b, layout, run, 160, from, to);
        const meshes = b.finish();
        const lamps = meshes.get('lamp')!.getAttribute('position');
        for (let i = 0; i < lamps.count; i++) {
          const offset = lamps.getX(i) * side - 5;
          assert.ok(offset > 2.5 && offset < 3.6 && lamps.getY(i) > 1.25);
        }
        let trees = 0;
        for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
          assert.ok(b.flora[i + 1]! * side > 10);
          if (b.flora[i] !== FLORA_KIND.maple) continue;
          assert.equal(b.flora[i + 6]! < b.flora[i + 7]!, storySummer);
          trees++;
        }
        assert.ok(trees);
        for (const mesh of meshes.values()) mesh.dispose();
        return { positions: Array.from(lamps.array), flora: b.flora };
      };
      const all = draw(280, 700), left = draw(280, 467), right = draw(467, 700);
      assert.deepEqual(all.positions, left.positions.concat(right.positions));
      assert.deepEqual(all.flora, left.flora.concat(right.flora));
    }
  }
});
