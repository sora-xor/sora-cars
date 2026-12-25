import test from 'node:test';
import assert from 'node:assert/strict';
import { DriveRace } from '../src/game/drive/race';
import { vehicleSpec } from '../src/game/drive/vehicle';
import { driveTuningFeedback, newRunStats } from '../src/game/garage-feedback';
import { tuneFor } from '../src/game/garage-tech';
import { CONTROL } from '../src/game/rules';

/** A wide, steady 500 m radius bend, with the player in the second slot. */
function bend(parts: string[], gap = 60) {
  const race = new DriveRace({
    course: {
      id: 'test-bend', topology: 'sprint', wraps: false, lapLength: 200, laps: 1, finish: 200, maxTicks: 300,
      stations: Float64Array.of(0, 200), heading: Float64Array.of(0, 0.4),
      halfWidth: Float64Array.of(20, 20), elevation: Float64Array.of(0, 0), winding: 0, railOffset: 0.52,
    },
    grid: [{ s: 60 + gap, d: 0 }, { s: 60, d: 0 }], specs: [vehicleSpec(), vehicleSpec(tuneFor(parts))],
    props: [], weather: () => ({ rain: false, wind: 0 }),
  });
  for (const car of race.cars) car.u = 42;
  return race;
}

test('drift feedback isolates the fractional credit even when boosting spends more than the drift earns', () => {
  for (const boost of [0, CONTROL.boost]) {
    const race = bend(['chassis-touge']), car = race.cars[1]!;
    const before = 500.25;
    car.energy = before; car.slide = 1; car.v = -4;
    race.step([0, CONTROL.right | CONTROL.drift | CONTROL.throttle | boost]);
    assert.equal(car.boosting, !!boost);
    assert.equal(car.energy < before, !!boost);
    const snapshot = race.snapshot();
    const { driftCharge } = driveTuningFeedback(race, 1, before);
    assert.ok(Math.abs(driftCharge - 6 * 380 / 500) < 1e-9);
    assert.deepEqual(race.snapshot(), snapshot);
  }
});

test('only the energy that fits after ordinary recharge counts toward the drift bonus', () => {
  for (const before of [995.5, 998, 1000]) {
    const race = bend(['chassis-touge']), car = race.cars[1]!;
    car.energy = before; car.slide = 1; car.v = -4;
    race.step([0, CONTROL.right | CONTROL.drift | CONTROL.throttle]);
    assert.equal(car.energy, 1000);
    assert.equal(driveTuningFeedback(race, 1, before).driftCharge, before === 995.5 ? 0.5 : 0);
  }
});

test('only a wind-tunnel body in an active driving-model wake shows the tuning bonus', () => {
  for (const tuned of [true, false]) {
    const race = bend(tuned ? ['body-windtunnel'] : [], 25);
    race.step([CONTROL.throttle, CONTROL.throttle]);
    assert.equal(race.cars[1]!.wake, true);
    assert.equal(driveTuningFeedback(race, 1, 1000).drafting, tuned);
    race.cars[1]!.u = 28;
    race.step([CONTROL.throttle, CONTROL.throttle]);
    assert.equal(race.cars[1]!.wake, false);
    assert.equal(driveTuningFeedback(race, 1, 1000).drafting, false);
  }
});

test('practice records only the player’s impact, including on the finish tick', () => {
  const race = bend([]), { sectors } = newRunStats();
  const wall = { tick: 1, kind: 'wall', slot: 0, other: -1, s: 0, d: 0, strength: 9, vs: 0, vd: 0 } as const;
  race.events = [wall, { ...wall, slot: 1, strength: 8 }];
  race.cars[1]!.s = race.course.finish * 0.75;
  sectors.recordDrive(race, 1);
  race.events.push({ ...wall, slot: 1 });
  race.cars[1]!.s = race.course.finish;
  sectors.recordDrive(race, 1);
  assert.deepEqual(sectors.sectors, ['clean', 'clean', 'clean', 'damage']);
});
