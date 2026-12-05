import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTROL } from '../src/game/rules';
import { STOCK_TUNE } from '../src/game/tuned-engine';
import { DRIVER_SKILLS, DriveAI, NEUTRAL_STYLE, type DriverSkill, type DriverStyle } from '../src/game/drive/ai';
import type { DriveCourse } from '../src/game/drive/course';
import { DriveRace, DriveStatus } from '../src/game/drive/race';
import { STREET_NOVICE } from '../src/game/drive/drivers';
import { arcadeDriveRace } from '../src/game/drive/setup';
import { vehicleSpec } from '../src/game/drive/vehicle';

/** A 2 km test road, flat and dry: straight to `bendAt`, then a right-hander of `radius` turning a quarter circle. */
function bendCourse(bendAt = 300, radius = 60, halfWidth = 6): DriveCourse {
  const n = 400, turn = Math.PI / 2;
  return { id: 'test-bend', topology: 'sprint', wraps: false, lapLength: 5 * n, laps: 1, finish: 5 * n, maxTicks: 3000,
    stations: Float64Array.from({ length: n + 1 }, (_, i) => i * 5),
    heading: Float64Array.from({ length: n + 1 }, (_, i) => Math.min(turn, Math.max(0, i * 5 - bendAt) / radius)),
    halfWidth: new Float64Array(n + 1).fill(halfWidth), elevation: new Float64Array(n + 1), winding: turn, railOffset: 0.52 };
}
const LANES = [0, 0.5, -0.5, 1, -0.3, -1, 0.3, 0.8];
function field(style: Partial<DriverStyle> = {}): DriverSkill[] {
  return LANES.map((lane, slot) => ({ ...DRIVER_SKILLS[slot % 3 === 0 ? 'pro' : 'club'], lane, style: { ...NEUTRAL_STYLE, ...style } }));
}
/** Eight AI cars on Hakone for `ticks`, with the rows of controls they chose. */
function hakone(seed: number, ticks: number, style: Partial<DriverStyle> = {}): { race: DriveRace; ai: DriveAI; rows: number[][] } {
  const race = arcadeDriveRace(0, Array.from({ length: 8 }, () => STOCK_TUNE)), ai = new DriveAI(field(style), seed), rows: number[][] = [];
  for (let t = 0; t < ticks && !race.done; t++) { const row = race.cars.map(car => ai.control(race, car.slot)); rows.push(row); race.step(row); }
  return { race, ai, rows };
}

test('the same seed races the same race, another seed a different one, and the recorded controls replay it exactly', () => {
  const style = { error: 0.06 };
  const a = hakone(7, 1500, style), b = hakone(7, 1500, style), c = hakone(8, 1500, style);
  assert.deepEqual(a.rows, b.rows, 'an AI seed decides every choice');
  assert.notDeepEqual(a.rows, c.rows, 'a retry with a new seed is a different race');
  // Replays store controls, never AI decisions: re-running the rows without the AI lands every car in the same place.
  const replay = arcadeDriveRace(0, Array.from({ length: 8 }, () => STOCK_TUNE));
  for (const row of a.rows) replay.step(row);
  assert.deepEqual(replay.cars.map(car => [car.s, car.d, car.u, car.status]), a.race.cars.map(car => [car.s, car.d, car.u, car.status]));
});

test('mistakes come only from a driver who can make them', () => {
  const careful = hakone(3, 1800, { error: 0 }), shaky = hakone(3, 1800, { error: 0.25, composure: 0 });
  const total = (ai: DriveAI) => [...ai.craft.values()].reduce((sum, c) => sum + c.late + c.early, 0);
  assert.equal(total(careful.ai), 0);
  assert.ok(total(shaky.ai) > 5, `a shaky field misjudges some bends (${total(shaky.ai)})`);
});

test('a defender makes one move to the inside of the next bend and holds it, without weaving', () => {
  const course = bendCourse(300);
  const race = new DriveRace({ course, specs: [vehicleSpec(STOCK_TUNE), vehicleSpec(STOCK_TUNE)], grid: [{ s: 150, d: 0 }, { s: 138, d: 0 }], props: [], weather: () => ({ rain: false, wind: 0 }) });
  race.cars[0]!.u = 25; race.cars[1]!.u = 28;
  const ai = new DriveAI([{ ...DRIVER_SKILLS.pro, style: { ...NEUTRAL_STYLE, defend: 1 } }, { ...DRIVER_SKILLS.pro }], 1);
  const path: number[] = [];
  while (race.cars[0]!.s < 290 && race.tick < 400) {
    // The attacker drives flat out down the middle of the road.
    race.step([ai.control(race, 0), CONTROL.throttle]);
    path.push(race.cars[0]!.d);
  }
  assert.equal(ai.craft.get(0)?.defended, 1, 'one defensive move');
  const end = path[path.length - 1]!, peak = Math.max(...path);
  assert.ok(end > 2, `onto the inside (right) before the bend: ${end.toFixed(2)} m`);
  // It covers the inside without running onto the verge (road half-width 6 m, car half-width 0.83 m)…
  assert.ok(peak < 6 - 0.83 - 0.3, `stays on the road (furthest ${peak.toFixed(2)} m)`);
  // …and never comes back across: once over, it settles on the inside (after a little overshoot at speed) and stays.
  const first = path.findIndex(d => d > 1);
  assert.ok(first >= 0 && path.slice(first).every(d => d > 1), 'no weaving back towards the outside');
});

test('without a car behind, nobody defends', () => {
  const course = bendCourse(300);
  const race = new DriveRace({ course, specs: [vehicleSpec(STOCK_TUNE), vehicleSpec(STOCK_TUNE)], grid: [{ s: 150, d: 0 }, { s: 60, d: 0 }], props: [], weather: () => ({ rain: false, wind: 0 }) });
  race.cars[0]!.u = 25; race.cars[1]!.u = 20;
  const ai = new DriveAI([{ ...DRIVER_SKILLS.pro, style: { ...NEUTRAL_STYLE, defend: 1 } }, { ...DRIVER_SKILLS.club }], 1);
  while (race.cars[0]!.s < 290 && race.tick < 400) race.step([ai.control(race, 0), 0]);
  assert.equal(ai.craft.get(0)?.defended ?? 0, 0);
});

test('a defender does not cut across an attacker already on the inside, nor one too close to react to', () => {
  const course = bendCourse(300);
  for (const [attacker, gap] of [[{ d: 2.2, u: 28 }, 12], [{ d: 0, u: 33 }, 6]] as const) {
    const race = new DriveRace({ course, specs: [vehicleSpec(STOCK_TUNE), vehicleSpec(STOCK_TUNE)], grid: [{ s: 150, d: 0 }, { s: 150 - gap, d: attacker.d }], props: [], weather: () => ({ rain: false, wind: 0 }) });
    race.cars[0]!.u = 25; race.cars[1]!.u = attacker.u;
    const ai = new DriveAI([{ ...DRIVER_SKILLS.pro, style: { ...NEUTRAL_STYLE, defend: 1, error: 0 } }, { ...DRIVER_SKILLS.pro }], 1);
    for (let t = 0; t < 20; t++) race.step([ai.control(race, 0), CONTROL.throttle]);
    assert.equal(ai.craft.get(0)?.defended ?? 0, 0, `attacker at d ${attacker.d}, ${gap} m back`);
  }
});

test('a crew driver steering by eye keeps to its lane and saws at the wheel: slower than the planner, but on the road', () => {
  const course = bendCourse(400, 40, 5);
  const run = (skill: DriverSkill) => {
    const race = new DriveRace({ course, specs: [vehicleSpec(STOCK_TUNE)], grid: [{ s: 10, d: 0 }], props: [], weather: () => ({ rain: false, wind: 0 }) });
    const ai = new DriveAI([skill], 1), path: number[] = [], rows: number[] = [];
    let switches = 0, last = 0;
    while (!race.done) {
      const input = ai.control(race, 0), key = input & (CONTROL.left | CONTROL.right);
      if (key && key !== last) { switches++; last = key; }
      rows.push(input); race.step([input]); path.push(race.cars[0]!.d);
    }
    return { car: race.cars[0]!, path, rate: switches / (race.cars[0]!.finishTime / 30), rows };
  };
  // The street crew's own skill, and the same pedals with the planner's predictive wheel.
  const { hands: _, ...pedals } = STREET_NOVICE;
  const eye = run({ ...STREET_NOVICE, lane: 1 }), planner = run({ ...pedals, lane: 1 });
  assert.equal(eye.car.status, DriveStatus.Finished);
  assert.equal(planner.car.status, DriveStatus.Finished);
  assert.ok(eye.car.finishTime > planner.car.finishTime, `slower by eye: ${eye.car.finishTime} vs ${planner.car.finishTime} ticks`);
  // It weaves: it changes keys clearly more often than the planner does at the same pace.
  assert.ok(eye.rate > planner.rate * 1.2, `${eye.rate.toFixed(2)} vs ${planner.rate.toFixed(2)} key changes a second`);
  // Never on the rail (road half-width 5 m, rail 0.52 m beyond it, the car's own half-width 0.83 m), at most a wheel
  // on the verge on the way out of the bend.
  assert.ok(Math.max(...eye.path.map(Math.abs)) < 5 + 0.52 - 0.83, `furthest ${Math.max(...eye.path.map(Math.abs)).toFixed(2)} m`);
  // Down the straight it holds its own lane (1 m right), where the planner sets up for the bend on its racing line.
  const straight = (path: number[]) => path.slice(150, 300).reduce((a, b) => a + b, 0) / 150;
  assert.ok(Math.abs(straight(eye.path) - 1) < 0.8, `lane ${straight(eye.path).toFixed(2)} m`);
  assert.ok(Math.abs(straight(planner.path) - 1) > 1.5, `planner line ${straight(planner.path).toFixed(2)} m`);
  // Same race, same keys.
  assert.deepEqual(run({ ...STREET_NOVICE, lane: 1 }).rows, eye.rows);
});
