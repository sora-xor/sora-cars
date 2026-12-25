import test from 'node:test';
import assert from 'node:assert/strict';
import { illustratedApproach, riverside } from '../src/game/three/period-city/riverside';
import { riverFlowers, riverLight } from '../src/game/three/period-city/river-flowers';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, seeded } from '../src/game/three/period-city/layout';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { gridOpacity } from '../src/game/three/real/chase';

const poses = [-100, 0, 310].map(p => ({ p, x: 0, y: p * .014, z: p, heading: 0, width: 5 }));
function approach(id: number, storySummer = false) {
  return createPeriodCityLayout({ poses, storySummer, length: 310, circuit: false }, {
    ...illustratedApproach(arcadePeriodScenery(id), id), real: true, groundHeightAt: () => 0,
  });
}

test('only the illustrated mountain approaches open the riverbank and keep each station on dry land', () => {
  for (const style of [0, 2]) {
    const base = arcadePeriodScenery(style);
    const layout = illustratedApproach(base, style);
    assert.equal(layout.districtAt(-38, 1), 'ravine');
    assert.equal(layout.districtAt(37, -1), 'ravine');
    assert.notEqual(base.districtAt(37, -1), 'ravine');
    assert.deepEqual(layout.landmarks.map(l => [l.kind, l.p]), base.landmarks.map(l => [l.kind, l.p]));
    for (const l of layout.landmarks) assert.notEqual(layout.districtAt(l.p, l.side), 'ravine');
    for (const side of [1, -1] as const) assert.equal(layout.districtAt(270, side), base.districtAt(270, side));
  }
  const port = arcadePeriodScenery(1);
  assert.equal(illustratedApproach(port, 1), port);
});

test('the Nikkō channel has two banks clear of the road, with flowering trees confined to spring', () => {
  for (const summer of [true, false]) {
    const layout = approach(2, summer);
    const b = new CityMeshBuilder(0, 0);
    riverside(b, layout, -100, 240);
    const shapes = b.finish();
    const river = shapes.get('water')!.getAttribute('position');
    let forward = false, behind = false, blooms = 0;
    for (let i = 0; i < river.count; i++) {
      const x = river.getX(i), z = river.getZ(i);
      if (x > 0 && z < -20) behind = true;
      if (x < 0 && z > 5) forward = true;
      assert.ok(Math.abs(x) >= 8 && river.getY(i) < z * .014 - 6);
    }
    assert.ok(forward && behind);
    for (const shape of shapes.values()) {
      assert.ok(shape.getAttribute('position').array.every(Number.isFinite));
      shape.dispose();
    }
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) if (b.flora[i] === FLORA_KIND.sakura) blooms++;
    assert.equal(blooms > 0, !summer);
  }
});

test('a chunk ending at the bridge neither loses nor duplicates a span or light', () => {
  const layout = approach(2);
  const draw = (a: number, c: number) => {
    const b = new CityMeshBuilder(0, 0);
    riverside(b, layout, a, c);
    return [b.triangles, b.flora.length, b.beacons.length];
  };
  const before = draw(0, 32), after = draw(32, 64);
  assert.deepEqual(draw(0, 64), before.map((n, i) => n + after[i]!));
});

test('only the wide opening clears both approaching lanes', () => {
  assert.equal(gridOpacity(5.5, 3.25, true), 0);
  assert.equal(gridOpacity(5.5, 3.25), 1);
  assert.equal(gridOpacity(0, 3.25, true), 1);
});

test('lamp housings and flowers stay behind the driving edge and change with the season', () => {
  const palettes: number[][] = [];
  for (const spring of [true, false]) {
    for (const side of [-1, 1] as const) {
      const b = new CityMeshBuilder(0, 0);
      riverLight(b, side);
      riverFlowers(b, side, spring, seeded(323));
      const shapes = b.finish();
      assert.equal(b.beacons.length, 7);
      assert.ok(shapes.has('lamp'));
      const petals = shapes.get('floodlit')!;
      assert.ok(petals.getAttribute('position').count > 400);
      const colours = [...petals.getAttribute('color').array];
      assert.ok(colours.every(value => value >= 0 && Number.isFinite(value)));
      palettes.push(colours);
      for (const geometry of shapes.values()) {
        const p = geometry.getAttribute('position');
        for (let i = 0; i < p.count; i++) assert.ok(.65 + side * p.getX(i) > .22);
        geometry.dispose();
      }
    }
  }
  assert.deepEqual(palettes[0], palettes[1]);
  assert.deepEqual(palettes[2], palettes[3]);
  assert.notDeepEqual(palettes[0], palettes[2]);
});

test('the galleries and lanterns across the river are independent of where a chunk ends', () => {
  const layout = approach(0);
  const draw = (from: number, to: number) => {
    const b = new CityMeshBuilder(0, 0);
    riverside(b, layout, from, to);
    return [b.triangles, b.flora.length, b.beacons.length];
  };
  const before = draw(0, 32), after = draw(32, 64);
  assert.ok(before[2]! >= 7 * 4);
  assert.deepEqual(draw(0, 64), before.map((value, index) => value + after[index]!));
});
