import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TECH_NODES, buildValue, buyPart, fitPart, garageGoalProgress, newGarage, projectParts, readGarage,
  restoreCourseSetup, saveCourseSetup, setGarageGoal, type GarageSave,
} from '../src/game/garage-tech';

const reload = (save: GarageSave) => readGarage(JSON.parse(JSON.stringify(save)));

test('the next purchase follows the chosen route when affordable and skips locked steps when saving', () => {
  const start = setGarageGoal(newGarage(), 'chassis-lsd', 'chassis-rally');
  const opening = garageGoalProgress(start)!;
  assert.equal(opening.node.id, 'chassis-lsd');
  assert.equal(opening.cost, 160900);
  assert.equal(opening.total, opening.cost);
  assert.deepEqual([opening.built, opening.covered, opening.next.id, opening.shortfall], [0, 7, 'chassis-tyres', 0]);
  const tyres = buyPart(start, opening.next.id);
  const empty = garageGoalProgress(tyres)!;
  assert.deepEqual(empty.steps.map(s => s.id), ['chassis-coilovers', 'chassis-rally', 'turbo-controller', 'chassis-lsd']);
  assert.deepEqual([empty.total, empty.invested, empty.built, empty.covered], [148900, 12000, 7, opening.covered]);
  assert.equal(empty.next.id, 'turbo-controller');
  assert.equal(empty.shortfall, 6900);
  for (const money of [1, 6899, 6900, 21999, 22000]) {
    const progress = garageGoalProgress(reload({ ...tyres, money }))!;
    assert.equal(progress.next.id, money >= 22000 ? 'chassis-coilovers' : 'turbo-controller');
    assert.equal(progress.shortfall, Math.max(0, 6900 - money));
  }
});

test('buying requirements converts funds to invested value on every route, even one yen short of the goal', () => {
  for (const goal of TECH_NODES) for (const via of goal.requiresAny ?? [undefined]) {
    const route = projectParts(newGarage(), goal.id, via);
    const cost = buildValue(route.map(step => step.id));
    let save = setGarageGoal({ ...newGarage(), money: cost - 1 }, goal.id, via);
    for (const step of route) {
      const progress = garageGoalProgress(reload(save))!;
      assert.equal(progress.next.id, step.id);
      assert.equal(progress.cost, cost);
      assert.equal(progress.invested + save.money, cost - 1);
      assert.equal(progress.covered, 99);
      if (step === goal) {
        assert.equal(progress.shortfall, 1);
        save = { ...save, money: save.money + 1 };
        assert.equal(garageGoalProgress(save)!.covered, 100);
      }
      save = buyPart(save, step.id);
    }
    assert.equal(garageGoalProgress(save), null);
  }
});

test('owning both setups counts the cheaper route once, independent of purchase order, fitting and road presets', () => {
  for (const goal of TECH_NODES.filter(node => node.requiresAny)) {
    const options = goal.requiresAny!;
    const cheapest = buildValue(projectParts(newGarage(), goal.id).map(step => step.id));
    for (const first of options) {
      const second = options.find(id => id !== first)!;
      const branch = projectParts(newGarage(), first).map(step => step.id);
      const parts = [...branch, second];
      const start = setGarageGoal({ ...newGarage(), money: buildValue(parts) + 1500 }, goal.id, first);
      const one = branch.reduce(buyPart, start), both = buyPart(one, second);
      const progress = garageGoalProgress(both)!;
      assert.equal(progress.total, garageGoalProgress(one)!.total, 'the extra option adds no requirements');
      assert.equal(progress.cost, cheapest);
      assert.equal(progress.covered, Math.floor(100 * (cheapest - progress.total + 1500) / cheapest));
      const saved = saveCourseSetup(both, 0);
      const swapped = fitPart(saved, second);
      for (const car of [saved, swapped, reload(swapped), restoreCourseSetup(swapped, 0)]) {
        assert.deepEqual(garageGoalProgress(car), progress);
      }
    }
  }
});

test('Equal Cars pauses progress without losing the pin and stale goals never surface', () => {
  const start = setGarageGoal(newGarage(), 'body-cage');
  assert.equal(garageGoalProgress(start)!.covered, 100);
  const equal = reload({ ...start, stock: true });
  assert.equal(garageGoalProgress(equal), null);
  assert.deepEqual(garageGoalProgress({ ...equal, stock: false }), garageGoalProgress(start));
  assert.equal(garageGoalProgress(newGarage()), null);
  assert.equal(garageGoalProgress({ ...start, goal: 'unknown' }), null);
  assert.equal(garageGoalProgress({ ...buyPart(start, 'body-cage'), goal: 'body-cage' }), null);
});
