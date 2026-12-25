import assert from 'node:assert/strict';
import { test } from 'node:test';
import { avenueTree, floweringDensity, plantingSite, woodlandDensity, woodlandTree } from '../src/game/three/period-planting';
import { arcadePeriodScenery } from '../src/game/three/period-city/layout';
import { originalHarborStation, SHINKO_1986, shinkoStation } from '../src/game/arcade-geography';

test('planting samples repeat across seeks, with independent stagger and size by side and layer', () => {
  const stations = Array.from({ length: 72 }, (_, i) => i - 8);
  const row = stations.map(i => plantingSite(i, 1, 'wood'));
  assert.deepEqual(row, stations.reverse().map(i => plantingSite(i, 1, 'wood')).reverse());
  assert.ok(row.every(site => Math.abs(site.shift) <= 1 && site.depth >= 0 && site.depth < 1));
  assert.equal(new Set(row.map(site => site.growth)).size, row.length);
  assert.notDeepEqual(plantingSite(4, -1, 'wood'), plantingSite(4, 1, 'wood'));
  assert.notDeepEqual(plantingSite(4, 1, 'ridge'), plantingSite(4, 1, 'wood'));
});

test('Yamashita has a ginkgo avenue on both revisions, no forest crossing the seawall or container yards', () => {
  for (const revision of [undefined, SHINKO_1986]) {
    const { districtAt } = arcadePeriodScenery(1, revision);
    const p = revision ? shinkoStation(2560) : 2560;
    const authored = revision ? originalHarborStation(p) : p;
    for (const side of [-1, 1] as const) {
      const district = districtAt(p, side);
      assert.equal(avenueTree('arcade-1', authored, district, .41), 'ginkgo');
      assert.equal(woodlandDensity('arcade-1', authored, district, true), 0);
    }
  }
  for (const district of ['harbour', 'freight-yard', 'quay'] as const) {
    assert.equal(avenueTree('arcade-1', 1100, district, 0), undefined);
    assert.equal(woodlandDensity('arcade-1', 1100, district, false), 0);
  }
});

test('Nikkō cherry groups are sparser than the Chidorigafuchi walk and avoid the shop fronts', () => {
  assert.equal(floweringDensity('arcade-2', 'nikko'), 0);
  assert.equal(floweringDensity('arcade-2', 'town'), 0);
  const natural = floweringDensity('arcade-2', 'forest');
  const garden = floweringDensity('arcade-2', 'park');
  assert.ok(natural > 0 && natural < garden && garden < floweringDensity('tokyo-1986', 'moat'));
  assert.equal(avenueTree('arcade-0', 2000, 'forest', 0), undefined);
});

test('Nara keeps Kōfuku-ji views and summit lawns open, with pines below and ginkgo by Daibutsu-ike', () => {
  assert.equal(avenueTree('nara-1986', 1210, 'temple', 0), undefined);
  assert.equal(avenueTree('nara-1986', 2470, 'pond', .1), 'ginkgo');
  assert.equal(woodlandTree('nara-1986', 1700, -1, 'park', false, true, .45), 'pine');
  assert.equal(woodlandDensity('nara-1986', 5900, 'park', false), 0);
  assert.equal(woodlandDensity('nara-1986', 5900, 'park', true), 0);
  assert.equal(avenueTree('kyoto-1986', 9500, 'kanda', .15), 'ginkgo');
});

test('cedar stands survive the summer change, while the upper Irohazaka climb has more autumn broadleaves', () => {
  let lower = 0, upper = 0;
  for (let i = 0; i < 200; i++) {
    const site = plantingSite(i, 1, 'wood');
    for (const p of [i * 8, 5200 + i * 8]) {
      const tree = (autumn: boolean) => woodlandTree('irohazaka-1986', p, 1, 'forest', false, autumn, site.species);
      if (tree(true) === 'sugi') {
        assert.equal(tree(false), 'sugi');
        if (p < 2000) lower++;
        else upper++;
      } else {
        assert.ok(['maple', 'beech'].includes(tree(true)));
        assert.equal(tree(false), 'oak');
      }
    }
  }
  assert.ok(upper > 0 && lower > upper * 1.5);
});
