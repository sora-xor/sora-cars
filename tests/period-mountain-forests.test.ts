import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arcadeDistrictAt } from '../src/game/three/period-city/layout';
import { plantingSite, woodlandDensity, woodlandTree } from '../src/game/three/period-planting';
import { publishedStreetBundle } from './helpers/published-street';

// Sample both tree pools at their actual station intervals and offsets. The
// proportions describe candidates, before terrain and road clearance tests.
function stand(route: string, from: number, to: number, side: -1 | 1) {
  let conifers = 0, beech = 0, maples = 0, total = 0;
  for (const far of [false, true]) {
    const step = far ? 12 : 8;
    for (let i = Math.floor(from / step); i * step < to; i++) {
      const site = plantingSite(i, side, far ? 'ridge' : 'wood');
      const p = (i + (side === 1 ? .5 : 0)) * step + site.shift * (far ? 3 : 1.9);
      if (p < from || p >= to) continue;
      const tree = (autumn: boolean) => woodlandTree(route, p, side, 'forest', far, autumn, site.species);
      const autumn = tree(true);
      assert.equal(tree(false), autumn === 'sugi' ? 'sugi' : 'oak');
      if (autumn === 'sugi') conifers++;
      if (autumn === 'beech') beech++;
      if (autumn === 'maple') maples++;
      total++;
    }
  }
  return { conifers: conifers / total, beech: beech / total, maples: maples / total };
}

test('the Irohazaka woods thin their conifer stands between 900 and 1,000 metres elevation', () => {
  const route = 'irohazaka-1986', { track } = publishedStreetBundle(route);
  for (const [p, altitude] of [[1050, 900], [2370, 1000]] as const) {
    const station = track.samples.find(s => s.progressMm >= p * 1000)!;
    assert.ok(Math.abs(station.elevationMm / 1000 - altitude) < 2);
  }
  for (const side of [-1, 1] as const) {
    const lower = stand(route, 0, 1050, side), upper = stand(route, 2370, 6884, side);
    assert.ok(lower.conifers < .5 && lower.conifers > upper.conifers * 2);
    assert.ok(upper.conifers > 0 && upper.beech > upper.maples && upper.maples > 0);
  }
});

test('the two Irohazaka parking bays leave the opposite slopes and distant woods intact', () => {
  const route = 'irohazaka-1986';
  for (const [p, side, district] of [[5000, 1, 'park'], [4995, 1, 'forest'], [7120, -1, 'rural']] as const) {
    assert.equal(woodlandDensity(route, p, district, false, side), 0);
    assert.ok(woodlandDensity(route, p, district, true, side) > 0);
    assert.ok(woodlandDensity(route, p, 'forest', false, -side) > 0);
    assert.ok(woodlandDensity(route, p - 60, district, false, side) > 0);
  }
});

test('Hakone has broadleaf woods below Tōnosawa and mixed stands above the Hayakawa', () => {
  const route = 'arcade-0';
  const slope = stand(route, 1350, 4080, 1), river = stand(route, 1350, 4080, -1);
  assert.ok(slope.conifers < .5 && slope.conifers > river.conifers);
  for (const side of [-1, 1] as const) assert.ok(stand(route, 470, 990, side).conifers < slope.conifers);
  const density = (side: -1 | 1) => woodlandDensity(route, 2000, arcadeDistrictAt(0, 2000, side), false, side);
  assert.ok(density(-1) > 0 && density(-1) < density(1));
});

test('west of Shinkyō the old cedar stands follow Sannai on the right, with river woods on the left', () => {
  const route = 'arcade-2';
  assert.ok(stand(route, 1920, 2440, -1).conifers > .6);
  assert.ok(stand(route, 1920, 2440, 1).conifers < .4);
  const density = (side: -1 | 1) => woodlandDensity(route, 2100, arcadeDistrictAt(2, 2100, side), false, side);
  assert.ok(density(1) > 0 && density(1) < density(-1));
});
