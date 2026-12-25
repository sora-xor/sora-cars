import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GarageVisit, buyPart, clearCourseSetup, fitPart, newGarage, readGarage, restoreCourseSetup, saveCourseSetup, setGarageGoal,
  type GarageSave,
} from '../src/game/garage-tech';

const build = (...ids: string[]) => ids.reduce<GarageSave>(buyPart, { ...newGarage(), money: 500000 });
const engine = ['engine-intake', 'engine-cams', 'engine-highrev', 'engine-torque'];
const chassis = ['chassis-tyres', 'chassis-coilovers', 'chassis-touge', 'chassis-rally'];
const reload = (save: GarageSave) => readGarage(JSON.parse(JSON.stringify(save)));

test('road setups record only switchable parts in tree order and restore only on request', () => {
  const garage = build(...chassis, ...engine, 'body-cage', 'body-bumpers', 'body-armor');
  const hakone = saveCourseSetup(fitPart(garage, 'engine-torque'), 0);
  const harbor = saveCourseSetup(fitPart(hakone, 'chassis-rally'), 1);
  const nikko = saveCourseSetup(fitPart(harbor, 'engine-highrev'), 2);
  assert.deepEqual(nikko.courseSetups, {
    0: ['engine-torque', 'chassis-touge'],
    1: ['engine-torque', 'chassis-rally'],
    2: ['engine-highrev', 'chassis-rally'],
  });
  assert.equal(garage.courseSetups, undefined);
  assert.deepEqual(hakone.courseSetups, { 0: ['engine-torque', 'chassis-touge'] });
  const current = setGarageGoal({ ...nikko, money: 0 }, 'turbo-antilag', 'turbo-big');
  const loaded = reload(current);
  assert.deepEqual(loaded, current, 'loading does not change the active setup');
  for (const [track, target] of [hakone, harbor, nikko].entries()) {
    assert.deepEqual(restoreCourseSetup(loaded, track), { ...current, setup: target.setup });
  }
  const changed = saveCourseSetup(loaded, 0);
  assert.deepEqual(changed.courseSetups, { ...nikko.courseSetups, 0: nikko.courseSetups![2] });
  assert.deepEqual(clearCourseSetup(changed, 0), { ...loaded, courseSetups: { 1: nikko.courseSetups![1], 2: nikko.courseSetups![2] } });
  assert.deepEqual(clearCourseSetup(hakone, 0), fitPart(garage, 'engine-torque'));
});

test('restoring an older setup leaves newly opened forks alone', () => {
  const saved = saveCourseSetup(build(...engine, 'turbo-controller', 'turbo-intercooler', 'turbo-big'), 0);
  const later = fitPart(fitPart(buyPart(saved, 'turbo-twin'), 'turbo-twin'), 'engine-torque');
  const restored = restoreCourseSetup(reload(later), 0);
  assert.deepEqual(restored, fitPart(later, 'engine-highrev'));
  assert.deepEqual(saveCourseSetup(restored, 0).courseSetups, { 0: ['engine-highrev', 'turbo-twin'] });
});

test('missing choices, Equal Cars and unknown roads cannot apply or overwrite a setup', () => {
  const single = build('body-cage', 'body-bumpers', 'body-light');
  assert.deepEqual(saveCourseSetup(single, 0), single);
  const saved = saveCourseSetup(build(...engine), 1);
  const changed = fitPart(saved, 'engine-torque');
  assert.deepEqual(restoreCourseSetup(changed, 0), changed);
  const equal = { ...changed, stock: true };
  assert.deepEqual(saveCourseSetup(equal, 1), equal);
  assert.deepEqual(restoreCourseSetup(equal, 1), equal);
  assert.deepEqual(clearCourseSetup(equal, 1), equal);
  assert.deepEqual(reload(equal), equal);
  for (const track of [-1, 0.5, 3, NaN]) {
    assert.deepEqual(saveCourseSetup(changed, track), changed);
    assert.deepEqual(restoreCourseSetup(changed, track), changed);
    assert.deepEqual(clearCourseSetup(changed, track), changed);
  }
});

test('reading a garage drops unusable choices and keeps at most one per fork and road', () => {
  const garage = build(...engine, ...chassis, 'body-cage', 'body-bumpers', 'body-light');
  const read = (courseSetups: unknown) => readGarage({ ...garage, courseSetups });
  for (const bad of [null, 'engine-torque', 1, {}, [['engine-torque']], { 2: {} }, { 0: [], 1: 'engine-torque' }, { 3: ['engine-torque'] }]) {
    assert.deepEqual(read(bad), garage);
  }
  assert.deepEqual(read({
    0: ['chassis-rally', 'engine-cams', 7, null, 'body-light', 'body-armor', 'turbo-twin', 'unknown', 'engine-torque', 'engine-torque'],
    1: ['body-light'],
    2: ['engine-highrev'],
    '-1': ['chassis-touge'],
  }), { ...garage, courseSetups: { 0: ['engine-torque', 'chassis-rally'], 2: ['engine-highrev'] } });
  const conflict = read({ 0: ['engine-torque', 'engine-highrev', 'chassis-rally'] });
  assert.deepEqual(conflict.courseSetups, { 0: ['chassis-rally'] }, 'ambiguous forks do not overwrite the active setup');
  assert.deepEqual(reload(conflict), conflict);
});

test('undo prunes the newly closed fork from every road, including a choice still owned', () => {
  const visit = new GarageVisit(), start = build(...engine.slice(0, 3), ...chassis);
  const bought = visit.buy(start, 'engine-torque', true);
  const hakone = saveCourseSetup(bought, 0);
  const both = saveCourseSetup(fitPart(hakone, 'engine-highrev'), 2);
  const refund = visit.undo(both, 'engine-torque');
  assert.deepEqual(refund, { ...start, courseSetups: { 0: ['chassis-touge'], 2: ['chassis-touge'] } });
  assert.deepEqual(reload(refund), refund);

  const single = build(...engine.slice(0, 3));
  const stored = saveCourseSetup(visit.buy(single, 'engine-torque'), 1);
  assert.deepEqual(visit.undo(stored, 'engine-torque'), single, 'no empty presets or empty courseSetups property');
});
