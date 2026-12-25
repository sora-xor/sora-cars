import assert from 'node:assert/strict';
import test from 'node:test';
import { originalHarborStation, SHINKO_1986, shinkoStation } from '../src/game/arcade-geography';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { streetGardens } from '../src/game/three/period-city/gardens';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityPlantingClear } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { avenueSpacing, avenueTree, plantingSite } from '../src/game/three/period-planting';

function straight(from: number, to: number) {
  const poses = [from, to].map(p => ({ x: 0, z: p, y: 0, p, width: 5, heading: 0 }));
  return { length: to, poses, circuit: false };
}

test('station plantings stay separate from the scattered shop trees, with no blossoms in summer or autumn', () => {
  const spring: number[] = [];
  for (const season of ['spring', 'summer', 'autumn']) {
    const autumn = season === 'autumn';
    const layout = createPeriodCityLayout({ ...straight(0, 1700), storySummer: season === 'summer' }, {
      districtAt: () => 'nikko', groundHeightAt: () => 0, real: true,
      landmarks: autumn ? [] : arcadePeriodScenery(2).landmarks,
      street: { guides: [], footbridges: [], autumn, riverside: autumn ? undefined : 'nikko' },
    });
    const b = new CityMeshBuilder(0, 0);
    streetGardens(b, layout, 0, 1700);
    let cherries = 0;
    const trees: number[] = [];
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      if (!autumn) assert.ok(b.flora[i + 3]! >= 360);
      if (b.flora[i] === FLORA_KIND.sakura) cherries++;
      if (b.flora[i] === FLORA_KIND.maple || b.flora[i] === FLORA_KIND.sakura) trees.push(b.flora[i + 1]!, b.flora[i + 3]!);
    }
    assert.ok(trees.length > 0 && trees.length / 2 < 42, `scattered trees along 1.7 km: ${trees.length / 2}`);
    if (season === 'spring') {
      assert.ok(cherries > 0 && cherries < 12);
      spring.push(...trees);
    } else assert.equal(cherries, 0);
    if (season === 'summer') assert.deepEqual(trees, spring);
  }
});

test('Yumoto station shops and Hatsuishi keep their low eaves close to the pavement', () => {
  for (const [style, from, to, max, character] of [[0, 80, 450, 3.6, 'yumoto'], [2, 320, 680, 3.5, 'hatsuishi']] as const) {
    const { districtAt, street } = arcadePeriodScenery(style);
    const { lots } = createPeriodCityLayout(straight(from, to), {
      street: { guides: [], footbridges: [], buildings: street!.buildings }, districtAt, groundHeightAt: () => 0,
    });
    const front = lots.filter(l => l.row === 1);
    assert.ok(front.length > 50);
    assert.ok(front.every(l => l.character === character && l.clearance >= 3.3 && l.clearance <= max));
    assert.ok(front.filter(l => l.typology === 'shophouse' || l.typology === 'machiya').length > front.length * .65);
    const rear = lots.filter(l => l.row > 1);
    assert.ok(rear.length > 0 && rear.every(l => l.storeys <= 3));
  }
});

test('Yamashita compresses only its two rows and leaves the viaduct, road and lamp posts clear', () => {
  assert.equal(avenueSpacing('tokyo-1986'), undefined);
  for (const revision of [undefined, SHINKO_1986]) {
    const plan = arcadePeriodScenery(1, revision), park = plan.street!.seaPark!;
    const avenue = avenueSpacing('arcade-1', park.from)!;
    assert.equal(park.from, revision ? shinkoStation(2190) : 2190);
    const course = straight(park.from - 10, park.to + 10);
    const layout = createPeriodCityLayout(course, {
      street: { guides: [], footbridges: [], galleries: plan.street!.galleries!.filter(g => g.kind === 'viaduct') },
      districtAt: plan.districtAt, groundHeightAt: () => 0,
    });
    for (const side of [-1, 1] as const) {
      const row: number[] = [];
      for (let i = 0; i < 400; i++) {
        const offset = i * 15 + (side === 1 ? 7.5 : 0), p = avenue.road(offset);
        const seed = avenue.seed(i, p), site = plantingSite(seed, side, 'avenue');
        assert.ok(Math.abs(avenue.grid(p) - offset) < 1e-6);
        const tree = avenue.kerb(p, site.shift, 22);
        if (!tree) {
          assert.equal(p, seed * 15 + (side === 1 ? 7.5 : 0));
          continue;
        }
        const authored = revision ? originalHarborStation(tree.p) : tree.p;
        assert.equal(avenueTree('arcade-1', authored, plan.districtAt(tree.p, side), site.gap), 'ginkgo');
        assert.ok(Math.abs(tree.p - Math.round(tree.p / 22) * 22) >= 2);
        const x = side * (5 + tree.clearance);
        assert.ok(roadPlantingClear(course, x, tree.p, tree.radius));
        assert.ok(periodCityPlantingClear(layout, x, tree.p, tree.radius));
        row.push(tree.p);
      }
      assert.equal(row.length, 93);
      assert.ok(row.slice(1).every((p, i) => p - row[i]! > 5));
    }
    assert.equal(avenueTree('arcade-1', 4950, 'park', 0), undefined);
    assert.equal(avenueTree('arcade-1', 2300, 'quay', 0), undefined);
  }
});
