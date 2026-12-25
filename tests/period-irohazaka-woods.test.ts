import assert from 'node:assert/strict';
import test from 'node:test';
import { FOREST_STRIDE, planForest, type ForestSite } from '../src/game/three/forest-mass';
import { setPicture } from '../src/game/three/graphics';
import { FLORA_KIND, FLORA_STRIDE, floraTreeMeshes } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { buildStreet } from '../src/game/three/period-city/street';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { autumnCrown, irohazakaCanopy, irohazakaStand, irohazakaVerge, irohazakaVista, plantingSite } from '../src/game/three/period-planting';
import { GROUND_STRIDE, planGroundCover } from '../src/game/three/real/nature-ground';
import { createRealFloweringTree, setStreetSpecies } from '../src/game/three/real/nature-trees';

const pose = (p: number) => ({ p, x: 0, y: 0, z: p, heading: 0, width: 4 });
const site: ForestSite = {
  pose, length: 6500, from: 0, to: 6500, circuit: false, lamps: [], wooded: () => true,
  groundAt: () => 0, clear: () => true, season: 'autumn', verge: false, density: .35, sugi: .5,
  stand: irohazakaStand,
};

test('Irohazaka hillside keeps its trees on the same ground across seasons and changes canopy with height', () => {
  const plan = planForest(site), summer = planForest({ ...site, season: 'summer' });
  const original = planForest({ ...site, stand: undefined });
  assert.equal(plan.length, original.length);
  assert.equal(plan.length, summer.length);
  const lower = [0, 0, 0, 0], upper = [0, 0, 0, 0];
  for (let i = 0; i < plan.length; i += FOREST_STRIDE) {
    for (let j = i; j < i + 6; ++j) {
      assert.equal(plan[j], original[j]);
      assert.equal(plan[j], summer[j]);
    }
    const species = plan[i + 6]!, p = plan[i + 14]!;
    assert.equal(summer[i + 6], species === 1 ? 1 : 0);
    if (p < 1050 || p >= 2370) (p < 1050 ? lower : upper)[species]!++;
  }
  const fraction = (arr: number[], i: number) => arr[i]! / arr.reduce((a, b) => a + b);
  assert.ok(lower.every(n => n > 0) && upper.every(n => n > 0));
  // Oak in green leaf, conifer, turned maple and golden beech.
  assert.ok(fraction(lower, 0) > 2 * fraction(upper, 0));
  assert.ok(fraction(lower, 1) > 2 * fraction(upper, 1));
  assert.ok(upper[3]! > upper[2]!);
});

test('the near tree pool can return to a green oak after displaying beech and maple', () => {
  const tree = createRealFloweringTree(300, true);
  let lower = 0, upper = 0;
  const kinds = new Set<string>();
  for (let i = 0; i < 120; i++) for (const p of [i * 8, 5000 + i * 8]) {
    const roll = plantingSite(i, 1, 'flowering').species;
    const kind = autumnCrown(irohazakaStand(p, 1), roll, true);
    kinds.add(kind);
    if (kind === 'oak') p < 1000 ? lower++ : upper++;
    setStreetSpecies(tree, kind);
    assert.deepEqual(tree.children.filter(c => c.visible).map(c => c.userData.streetSpecies), [kind]);
  }
  assert.equal(kinds.size, 3);
  assert.ok(lower > upper * 2 && upper > 0);
});

test('the exposed roadside is mostly maple, with late oaks and beeches behind it and the station mix left intact', () => {
  const crowns = { oak: 0, maple: 0, beech: 0 };
  for (let i = 0; i < 825; ++i) for (const side of [-1, 1]) {
    const p = i * 8, verge = irohazakaVerge(p, side), forest = irohazakaStand(p, side);
    assert.equal(verge.conifer, forest.conifer);
    assert.ok(verge.green < forest.green);
    assert.ok(verge.maple > forest.maple);
    crowns[autumnCrown(verge, plantingSite(i, side, 'flowering').species, true)]++;
  }
  assert.ok(crowns.maple > 4 * (crowns.oak + crowns.beech));
  assert.ok(crowns.oak > 0 && crowns.beech > 0);
  assert.deepEqual(irohazakaVerge(6780, -1), irohazakaStand(6780, -1));
  assert.deepEqual(irohazakaVerge(7080, 1), irohazakaStand(7080, 1));
});

test('low maples frame Nantai on the final bend and taper into the trees at the apron', () => {
  assert.equal(irohazakaVista(6780), 0);
  assert.equal(irohazakaVista(7080), 0);
  for (let p = 6780; p < 7080; p++) {
    assert.ok(Math.abs(irohazakaVista(p + 1) - irohazakaVista(p)) < .024);
    if (p >= 6890 && p <= 7016) assert.equal(irohazakaCanopy(p), 1);
  }
});

test('the scrub grows lower in the shade of the maple row without moving the roots or changing the summer planting', () => {
  const wood = { ...site, length: 100, to: 100, clear: () => true, cover: () => 'wood' as const };
  const shaded = { ...wood, canopy: irohazakaCanopy };
  const a = planGroundCover(wood), b = planGroundCover(shaded);
  assert.equal(a.length, b.length);
  let shorter = 0;
  for (let i = 0; i < a.length; i += GROUND_STRIDE) {
    for (const j of [0, 2, 3, 5, 9]) assert.equal(a[i + j], b[i + j]);
    if (b[i + 4]! < a[i + 4]!) {
      shorter++;
      assert.ok(b[i + 6]! < a[i + 6]! && b[i + 7]! < a[i + 7]!);
    }
  }
  assert.ok(shorter > 10);
  assert.deepEqual(planGroundCover({ ...wood, season: 'summer' }), planGroundCover({ ...shaded, season: 'summer' }));
});

test('Irohazaka verge trees respect road clearance with beech in the real tree batch', () => {
  setPicture('real');
  const scene = streetScene('irohazaka-1986')!;
  const course = { length: site.length, circuit: false, poses: Array.from({ length: 651 }, (_, i) => pose(i * 10)) };
  const layout = createPeriodCityLayout(course, { street: scene.street, districtAt: () => 'forest', groundHeightAt: () => 0 });
  const count = (from: number) => {
    const b = new CityMeshBuilder(0, from);
    buildStreet(b, layout, from, from + 160);
    let green = 0, beech = 0, cedar = 0;
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      const kind = b.flora[i]!;
      if (kind === FLORA_KIND.beech) beech++;
      else if (kind === FLORA_KIND.cedar) cedar++;
      else if (kind === FLORA_KIND.maple) {
        if (b.flora[i + 7]! > b.flora[i + 6]!) green++;
      } else continue;
      assert.ok(Math.abs(b.flora[i + 1]!) > pose(from).width + 4);
    }
    const batch = floraTreeMeshes(b.flora);
    const crowns = batch.filter(mesh => mesh.name === 'Period flora r26 beech crown');
    assert.equal(crowns.reduce((n, mesh) => n + mesh.count, 0), beech);
    for (const mesh of batch) mesh.dispose();
    return { green, beech, cedar };
  };
  const lower = count(340), upper = count(3700);
  assert.ok(lower.green > upper.green && lower.cedar > upper.cedar && upper.beech > lower.beech);
});
