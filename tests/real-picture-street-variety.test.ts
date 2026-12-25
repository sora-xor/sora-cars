import assert from 'node:assert/strict';
import test from 'node:test';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { hakoneForest } from '../src/game/three/period-city/hakone-forest';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, hashInts, seeded } from '../src/game/three/period-city/layout';
import { besideNobori, noboriFor } from '../src/game/three/period-city/nightlife';
import { PeriodPeople } from '../src/game/three/period-city/people';
import { KIMONO_BOLTS, RAINWEAR_DYE, kimonoBolt } from '../src/game/three/period-city/rainwear';
import { pedestrianHeight } from '../src/game/three/real/pavement-crowd';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { SORA_NOBORI, noboriIndex } from '../src/game/three/period-city/signs';
import { SPRITE_LADDER_ROWS } from '../src/game/three/period-city/street-sprites';

// The four repeats the matched Genuine11 frames showed: the same kimono twice in fifty metres, twin schoolboys, a shop
// flying two of one banner, and roadside oaks of one size on one beat.
type Figure = { row: number; phase: number; span: number; speed: number; scale: number; step: number };
const name = (row: number) => SPRITE_LADDER_ROWS[row]!.name.replace('umbrella-', '');
function realLayout(track: number) {
  const road = localArcadeCourse(track), course = { length: road.finish, circuit: false, poses: courseDrawing(road) };
  const ground = createArcadeGroundField(course.poses, () => ({ edge: Infinity, flat: false }));
  return { road, layout: createPeriodCityLayout(course,
    { ...illustratedApproach(arcadePeriodScenery(track, road.roadRevision, road.periodWidths), track), real: true, groundHeightAt: ground.heightAt }) };
}

test('two schoolboys walking together always differ clearly in height, and most pairs are mixed', () => {
  const old = getPicture();
  try {
    setPicture('real');
    const { road, layout } = realLayout(2);
    const people = new PeriodPeople(undefined, undefined, ['a.png', 'b.png']) as unknown as { station(l: typeof layout, k: number): Figure[] };
    let boys = 0, mixed = 0;
    for (let k = 0; k * 6 < road.finish; k++) {
      const list = people.station(layout, k);
      for (let i = 1; i < list.length; i++) {
        const a = list[i - 1]!, b = list[i]!;
        if (!a.span || a.phase !== b.phase || a.speed !== b.speed || name(a.row) !== 'schoolboy') continue;
        if (name(b.row) !== 'schoolboy') { mixed++; continue; }
        boys++;
        assert.ok(Math.abs(a.scale - b.scale) > .06, `station ${k}: ${a.scale} beside ${b.scale}`);
        assert.ok(Math.abs(b.step - a.step - .5) > .02, `station ${k} marches in step`);
      }
    }
    assert.ok(boys + mixed > 10, `${boys} + ${mixed} pairs`);
    assert.ok(mixed > boys, `${mixed} mixed pairs against ${boys} of boys`);
  } finally { setPicture(old); }
});

test('the women\'s kimonos on Midnight Circuit go out in turn, never one bolt twice within 48 m of pavement', () => {
  const old = getPicture();
  try {
    setPicture('real');
    // The shader's own thresholds, so the bolt counted here is the one drawn.
    const cuts = [...RAINWEAR_DYE.matchAll(/dyeLot < (\.?\d*\.?\d+)/g)].slice(0, 7).map(m => Number(m[1]));
    assert.deepEqual(cuts, [1, 2, 3, 4, 5, 6, 7].map(i => i / 8));
    assert.equal(new Set(KIMONO_BOLTS).size, 8);
    const { road, layout } = realLayout(0);
    const people = new PeriodPeople(undefined, undefined, ['a.png', 'b.png']) as unknown as { station(l: typeof layout, k: number): (Figure & { side: number })[] };
    const worn = new Set<number>(), seen: { k: number; side: number; bolt: number }[] = [];
    let count = 0;
    for (let k = -4; k * 6 < road.finish; k++) for (const side of [-1, 1]) {
      const women = people.station(layout, k).filter(f => f.side === side && name(f.row) === 'yukata-woman');
      const bolts = women.map(f => kimonoBolt(f.scale * pedestrianHeight(f.row) / 1.71));
      assert.equal(new Set(bolts).size, bolts.length, `two alike at station ${k}`);
      for (const f of women) assert.ok(f.scale > .91 && f.scale < 1.09, `${f.scale} at station ${k}`);
      bolts.forEach(b => worn.add(b)); count += bolts.length;
      if (bolts.length) {
        for (const other of seen) if (other.side === side && k - other.k < 8) assert.notEqual(other.bolt, bolts[0], `stations ${other.k} and ${k}`);
        seen.push({ k, side, bolt: bolts[0]! });
      }
    }
    assert.ok(count > 40, `${count} kimonos`); assert.equal(worn.size, 8);
  } finally { setPicture(old); }
});

test('a shop never flies the same banner twice side by side, and drawing costs the same', () => {
  const sora = SORA_NOBORI[0]!;
  assert.equal(besideNobori('onsen', sora, undefined), sora);
  assert.equal(besideNobori('onsen', noboriIndex('ゆ'), sora), noboriIndex('ゆ'));
  assert.notEqual(besideNobori('onsen', sora, sora), sora);
  assert.notEqual(besideNobori('onsen', noboriIndex('温泉'), noboriIndex('温泉')), noboriIndex('温泉'));
  const random = seeded(hashInts(7, 1986));
  for (let i = 0, last: number | undefined; i < 400; i++) {
    const cloth = besideNobori('onsen', noboriFor('onsen', random), last);
    assert.notEqual(cloth, last); last = cloth;
  }
});

test('Midnight Circuit\'s roadside oaks come in saplings and grown trees at uneven gaps', () => {
  const old = getPicture();
  try {
    setPicture('real');
    const { layout } = realLayout(0), b = new CityMeshBuilder(0, 0);
    hakoneForest(b, layout, 1600, 2450);
    const trees: [number, number, number][] = [];
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) if (b.flora[i] === FLORA_KIND.maple) trees.push([b.flora[i + 1]!, b.flora[i + 3]!, b.flora[i + 5]!]);
    assert.ok(trees.length > 40, `${trees.length} trees`);
    const sizes = trees.map(t => t[2]).sort((x, y) => x - y);
    assert.ok(sizes.at(-1)! / sizes[0]! > 1.9, `${sizes[0]} to ${sizes.at(-1)}`);
    const young = sizes.filter(s => s < .9).length / sizes.length;
    assert.ok(young > .1 && young < .45, `${young} of them young`);
    const near = trees.map((t, i) => Math.min(...trees.filter((_, j) => j !== i).map(o => Math.hypot(o[0] - t[0], o[1] - t[1]))));
    const mean = near.reduce((x, y) => x + y) / near.length, spread = Math.sqrt(near.reduce((x, y) => x + (y - mean) ** 2, 0) / near.length);
    assert.ok(spread / mean > .2, `gaps ${mean.toFixed(1)} m, spread ${spread.toFixed(1)}`);
  } finally { setPicture(old); }
});
