import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONTROL } from '../src/game/rules';
import { STOCK_TUNE } from '../src/game/tuned-engine';
import { atan2, cos, sin, wrapAngle } from '../src/game/drive/dmath';
import { sampleGamepad } from '../src/game/drive/controls';
import { courseCurvature, courseElevation, courseHeading, sampleCourse, type DriveCourse } from '../src/game/drive/course';
import { DriveRace, DriveStatus, RECOVERY_TICKS, collideBoxes, roadWheel, steerSubstep, steerTick, type DriveCar, type DriveProp } from '../src/game/drive/race';
import { DAMAGE_LIMIT, RAIL_DAMAGE_FROM, impactPoints } from '../src/game/drive/damage';
import { vehicleSpec } from '../src/game/drive/vehicle';
import { DRIVER_SKILLS, DriveAI, racingLine, cornerSpeed, lineIndex, reachSpeed, steeringInput } from '../src/game/drive/ai';
import { SHINKO_1986 } from '../src/game/arcade-geography';
import { arcadeCourse, arcadeDriveEnvironmentAt, arcadeDriveRace, localArcadeCourse, streetDriveRace } from '../src/game/drive/setup';
import { arcadeEnvironmentAt } from '../src/game/environment';
import { arcadeHalfWidth } from '../src/game/road-sections';
import { driveArcadeState, driveReplayRace, validateDriveReplay } from '../src/game/drive/arcade';
import { DRIVE_RULES } from '../src/game/drive/race';
import { loadStreetRoute, STREET_ROUTES, type LoadedStreetRoute } from '../src/game/street/assets';
import { DriveStreetSession, driveOutcome } from '../src/game/drive/street';
import { decodeStreetReplay, encodeStreetReplay, exportStreetReplay, StreetReplayPlayback, verifyStreetReplay } from '../src/game/street/replay';

/** A straight 2 km test road, 8 m half-width, flat and dry. */
function straight(halfWidth = 8): DriveCourse {
  const n = 400;
  return { id: 'test-straight', topology: 'sprint', wraps: false, lapLength: 5 * n, laps: 1, finish: 5 * n, maxTicks: 3000,
    stations: Float64Array.from({ length: n + 1 }, (_, i) => i * 5), heading: new Float64Array(n + 1),
    halfWidth: new Float64Array(n + 1).fill(halfWidth), elevation: new Float64Array(n + 1), winding: 0, railOffset: 0.52 };
}
function race(grid: { s: number; d: number }[], props: DriveProp[] = [], halfWidth = 8): DriveRace {
  return new DriveRace({ course: straight(halfWidth), specs: grid.map(() => vehicleSpec(STOCK_TUNE)), grid, props, weather: () => ({ rain: false, wind: 0 }) });
}
/** Hold a car at a speed along the road, pointing `psi`, for a staged impact. */
function launch(r: DriveRace, slot: number, speed: number, psi = 0): void {
  const car = r.cars[slot]!; car.psi = psi; car.u = speed; car.v = 0; car.r = 0;
}

test('finishers follow the run-off and stop on the road before the rest of the field fast-forwards', () => {
  for (const track of [0, 1, 2]) for (const side of [-1, 1]) {
    const r = arcadeDriveRace(track, [STOCK_TUNE, STOCK_TUNE]);
    const crossing = r.course.finish, spec = r.specs[0]!;
    Object.assign(r.cars[0]!, { s: crossing - 0.1, d: side * (sampleCourse(r.course, crossing).halfWidth - 0.6) });
    launch(r, 0, 69, side * 0.05);
    const held = [CONTROL.throttle | CONTROL.boost | CONTROL.right, 0];
    r.step(held);
    const shown = () => driveArcadeState(track, r).cars[0]!;
    const first = shown();
    assert.ok(first.finishTick !== null && first.finishTick > 0 && first.finishTick < 1);
    let previous = first;
    for (let i = 1; i <= 60; i++) {
      r.step(held);
      const car = shown(), road = sampleCourse(r.course, car.progress / 1000);
      const reach = spec.halfWidth * Math.abs(Math.cos(car.heading!)) + spec.halfLength * Math.abs(Math.sin(car.heading!));
      assert.ok(Math.abs(car.x / 1000) + reach <= road.halfWidth + r.course.railOffset + 1e-8);
      assert.ok(car.progress > previous.progress && car.speed < previous.speed);
      assert.equal(car.finishTick, first.finishTick);
      assert.ok(!car.solid && car.braking && !car.boosting && !car.drifting);
      previous = car;
    }
    assert.equal(previous.speed, 0);
    assert.ok(Math.abs(previous.x / 1000) + spec.halfWidth <= sampleCourse(r.course, previous.progress / 1000).halfWidth);
    for (let i = 0; i < 450; i++) r.step(held);
    assert.deepEqual(shown(), previous);
    assert.equal(r.ranking()[0], 1);
  }
});

test('a close finish stops both cars at their current positions when results open', () => {
  const r = arcadeDriveRace(2, [STOCK_TUNE, STOCK_TUNE]);
  r.cars[0]!.s = r.course.finish - 0.1;
  r.cars[1]!.s = r.course.finish - 8;
  launch(r, 0, 60); launch(r, 1, 60);
  r.step([0, 0]);
  const first = driveArcadeState(2, r).cars[0]!;
  assert.ok(first.speed > 0 && first.finishTick !== null);
  for (let i = 0; i < 10 && !r.done; i++) r.step([0, 0]);
  assert.ok(r.done);
  const results = driveArcadeState(2, r);
  assert.ok(results.cars.every(car => car.speed === 0 && car.vx === 0 && car.finishTick !== null));
  assert.equal(results.cars[0]!.finishTick, first.finishTick);
  assert.ok(results.cars[0]!.progress > first.progress && results.cars[0]!.progress < first.progress + 10_000);
});

test('overlapping AI braking horizons track changes to the racing line, grip and vehicle', () => {
  const course = { ...straight(), stations: Float64Array.from({ length: 401 }, (_, i) => i / 2), lapLength: 200, finish: 200 };
  const spec = { ...vehicleSpec(STOCK_TUNE) }, skill = { ...DRIVER_SKILLS.pro, brake: 0.84 };
  let rain = false;
  const r = new DriveRace({ course, specs: [spec, spec], props: [], grid: [{ s: 10, d: 0 }, { s: -100, d: 0 }], weather: () => ({ rain, wind: 0 }) });
  const line = racingLine(course), driver = new DriveAI([skill]), car = r.cars[0]!;
  line.curvature.fill(0.008); car.u = 75;
  const check = () => {
    const grip = spec.grip * (rain ? spec.rainGrip : 1) * skill.corner;
    const expected = reachSpeed(spec, grip / skill.corner, skill.corner, skill.brake, car.u, line.step,
      ahead => line.curvature[lineIndex(line, course, car.s + ahead)]!);
    driver.control(r, 0);
    assert.equal(driver.targets.get(0), expected);
  };
  check(); check();
  line.curvature[33] = 0.07; check();
  car.s += line.step; check();
  rain = true; check();
  spec.downforce *= 0.5; skill.brake *= 0.8; check();
});

test('deterministic math tracks the platform functions closely', () => {
  for (let x = -12; x <= 12; x += 0.0137) {
    assert.ok(Math.abs(sin(x) - Math.sin(x)) < 1e-10, `sin ${x}`);
    assert.ok(Math.abs(cos(x) - Math.cos(x)) < 1e-10, `cos ${x}`);
  }
  for (let y = -3; y <= 3; y += 0.173) for (let x = -3; x <= 3; x += 0.191) assert.ok(Math.abs(atan2(y, x) - Math.atan2(y, x)) < 1e-10, `atan2 ${y} ${x}`);
  for (const angle of [-0, 0, -Number.MIN_VALUE, Math.PI - 2 * Number.EPSILON, -Math.PI, Math.PI]) {
    assert.equal(wrapAngle(angle), angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI)));
  }
  // Saved replays depend on the exact polynomial result on both sides of range reduction.
  assert.equal(atan2(1, 9), 0.11065722117389563);
  assert.equal(atan2(-1, 1), -0.7853981633974484);
  assert.equal(atan2(2.7, 1), 1.2160906747839562);
});

test('course sampling selects the exact interval on unevenly spaced roads', () => {
  const course: DriveCourse = { ...straight(), stations: Float64Array.of(-10, -9, 0, 90, 91),
    heading: Float64Array.of(0, 2, 11, 56, 55), elevation: Float64Array.of(4, 5, 8, 38, 36),
    halfWidth: Float64Array.of(5, 7, 9, 6, 4) };
  // Both short end segments are adjacent to long ones. At a station the new segment owns the curvature.
  for (const [s, kappa] of [[-11, 0], [-10, 2], [-9.001, 2], [-9, 1], [-.001, 1], [0, .5],
    [89.999, .5], [90, -1], [91, -1], [92, 0]] as const) {
    assert.equal(sampleCourse(course, s).kappa, kappa);
    assert.equal(courseCurvature(course, s), kappa);
  }
  assert.equal(courseHeading(course, 45), 33.5);
  assert.equal(courseElevation(course, 45), 23);
  assert.equal(sampleCourse(course, 45).halfWidth, 7.5);
});

test('the racing-line sweeps wrap strides larger than a short circuit', () => {
  const course: DriveCourse = { ...straight(), topology: 'circuit', wraps: true, lapLength: 35,
    stations: Float64Array.of(0, 4, 10, 16, 21, 27, 31, 35), heading: Float64Array.of(0, .03, .04, .08, -.01, .1, .04, 0),
    halfWidth: Float64Array.of(3, 3.3, 3.7, 3, 2.9, 3.1, 3.6, 3), elevation: new Float64Array(8) };
  const { offset } = racingLine(course);
  assert.deepEqual([...offset], [-1.8651041666666666, -1.7489583333333332, -1.7473958333333333,
    -1.8499999999999999, -1.8499999999999999, -1.8791666666666667, -1.95]);
});

test('a front corner hits a short narrowing even when the centre of the car is on wide road', () => {
  const spec = vehicleSpec(STOCK_TUNE), centre = 30, nose = centre + spec.halfLength;
  const stations = Float64Array.of(0, centre, nose - .01, nose, nose + .01, 80);
  const course: DriveCourse = { ...straight(), stations, heading: new Float64Array(stations.length),
    halfWidth: Float64Array.of(8, 8, 8, .25, 8, 8), elevation: new Float64Array(stations.length) };
  const r = new DriveRace({ course, specs: [spec, spec], grid: [{ s: centre, d: .5 }, { s: 55, d: 0 }],
    weather: () => ({ rain: false, wind: 0 }), props: [] });
  r.step([0, 0]);
  assert.equal(r.cars[0]!.wall, true);
  assert.equal(r.cars[1]!.wall, false);
});

test('a fast car reaches a narrowing beyond the rail window in one tick', () => {
  const r = race([{ s: 30, d: 3 }, { s: 100, d: 0 }]);
  r.course.halfWidth[10] = r.course.halfWidth[11] = 1;
  launch(r, 0, 720);
  r.step([0, 0]);
  assert.ok(r.cars[0]!.s > 45);
  assert.equal(r.cars[0]!.wall, true);
});

test('identical controls replay to identical states', () => {
  const ai = new DriveAI(Array(8).fill(DRIVER_SKILLS.pro)), a = arcadeDriveRace(1, Array(8).fill(STOCK_TUNE)), rows: number[][] = [];
  for (let t = 0; t < 900; t++) { const row = a.cars.map(car => ai.control(a, car.slot)); rows.push(row); a.step(row); }
  const b = arcadeDriveRace(1, Array(8).fill(STOCK_TUNE));
  for (const row of rows) b.step(row);
  assert.deepEqual(b.snapshot(), a.snapshot());
});

test('a rear-end shunt shares momentum instead of stopping the cars', () => {
  const r = race([{ s: 30, d: 0 }, { s: 50, d: 0 }]);
  launch(r, 0, 30); launch(r, 1, 0);
  const momentum = () => r.cars.reduce((sum, car) => sum + car.u, 0);
  let before = momentum();
  for (let t = 0; t < 60 && !r.cars.some(car => car.contact); t++) { before = momentum(); r.step([0, 0]); }
  assert.ok(r.cars[0]!.contact, 'the cars touched');
  const [chaser, struck] = r.cars;
  assert.ok(chaser!.u > 5, `the chasing car keeps rolling (${chaser!.u.toFixed(1)} m/s)`);
  assert.ok(struck!.u > 8, `the struck car is shoved forward (${struck!.u.toFixed(1)} m/s)`);
  assert.ok(Math.abs(momentum() - before) < 0.15 * before, 'momentum is conserved apart from tyre drag');
});

test('a glancing rail hit deflects the car and keeps most of its speed', () => {
  const r = race([{ s: 30, d: 5.5 }, { s: -500, d: 0 }]);
  launch(r, 0, 50, 0.12);
  let hit = false;
  for (let t = 0; t < 45; t++) { r.step([CONTROL.throttle, 0]); hit ||= r.cars[0]!.wall; }
  const car = r.cars[0]!;
  assert.ok(hit, 'the car met the rail');
  assert.ok(car.u > 0.75 * 50, `speed kept after the glance (${car.u.toFixed(1)} m/s)`);
  // Unsteered, it slides along the rail face (8.52 m less its 0.81 m half-width) rather than through it.
  assert.ok(car.d <= 7.72 && car.status === DriveStatus.Racing, `still racing, against the rail (${car.d.toFixed(2)} m)`);
});

test('a head-on rail impact wrecks the car and breaks panels; nudges leave no mark', () => {
  assert.equal(impactPoints(2.5, 1), 0);
  assert.equal(impactPoints(6, 1), 0, 'a nudge costs nothing');
  // A guardrail steers a glancing car: brushing it costs nothing up to 8 m/s, where a car-to-car knock already counts.
  assert.equal(impactPoints(8, 1, RAIL_DAMAGE_FROM), 0, 'brushing a rail costs nothing: keyboard players do it all the time');
  assert.ok(impactPoints(8, 1) > 0);
  assert.ok(impactPoints(10, 1) < 10 && impactPoints(20, 1) > 30, 'a knock is a scratch, a crash is serious');
  assert.ok(impactPoints(30, 1) > DAMAGE_LIMIT && impactPoints(32, 1, RAIL_DAMAGE_FROM) > DAMAGE_LIMIT);
  const r = race([{ s: 30, d: 0 }, { s: -500, d: 0 }], [], 4);
  launch(r, 0, 36, Math.PI / 2);
  for (let t = 0; t < 30; t++) r.step([0, 0]);
  const car = r.cars[0]!;
  assert.equal(car.status, DriveStatus.Wrecked);
  assert.ok(car.damage.front > car.damage.rear, 'the nose took the hit');
  assert.ok(car.detached % 4 === 3, 'front plate and bumper broke away');
  assert.ok(r.events.length >= 0);
});

test('oil and breakaway contacts survive a lap seam or a high-speed exit from the tested window', () => {
  for (const circuit of [false, true]) {
    const course: DriveCourse = { ...straight(), topology: circuit ? 'circuit' : 'sprint', wraps: circuit };
    const start = circuit ? course.lapLength - 3 : 100, spec = vehicleSpec(STOCK_TUNE);
    const r = new DriveRace({ course, specs: [spec, spec], grid: [{ s: start, d: 0 }, { s: start - 80, d: 0 }],
      props: [{ kind: 'sign', s: circuit ? 1 : 119, d: 0, halfLength: .4, halfWidth: 1 },
        { kind: 'oil', s: circuit ? 1 : 120, d: 0, halfLength: 2, halfWidth: 3 }], weather: () => ({ rain: false, wind: 0 }) });
    launch(r, 0, circuit ? 75 : 720);
    r.step([0, 0]);
    assert.equal(r.cars[0]!.oil, true);
    assert.equal(r.broken, 1);
  }
});

test('breakaway props snap off and keep the car moving', () => {
  const sign: DriveProp = { kind: 'sign', s: 60, d: 0, halfLength: 0.4, halfWidth: 0.9 };
  const planter: DriveProp = { kind: 'planter', s: 160, d: 0, halfLength: 0.6, halfWidth: 0.6 };
  const oil: DriveProp = { kind: 'oil', s: 45, d: 0, halfLength: 3, halfWidth: 2 };
  const props = [sign, oil, ...Array<DriveProp>(27).fill({ ...oil, d: 10 }), planter];
  const r = race([{ s: 30, d: 0 }, { s: -500, d: 0 }], props);
  const broken = 1 + 2 ** 29;
  launch(r, 0, 30);
  const speeds: number[] = [];
  let crossedOil = false;
  for (let t = 0; t < 200 && r.broken !== broken; t++) {
    const before = r.cars[0]!.u; r.step([CONTROL.throttle, 0]);
    crossedOil ||= r.cars[0]!.oil;
    if (r.events.some(event => event.kind === 'prop')) speeds.push(r.cars[0]!.u / before);
  }
  assert.ok(crossedOil);
  assert.equal(r.broken, broken, 'the first and last prop retain their catalog bits');
  assert.ok(speeds[0]! > 0.9, `a sign costs little (${speeds[0]})`);
  assert.ok(speeds[1]! > 0.6 && speeds[1]! < speeds[0]!, `a planter costs more (${speeds[1]})`);
});

test('full lock reaches the tyres\' grip at speed; a held drift settles into a slide and straightens on release', () => {
  const pad = (speed: number) => { const r = race([{ s: 0, d: 0 }, { s: -500, d: 0 }], [], 3000); launch(r, 0, speed); return r; };
  // Cornering at 250 km/h with the key held: close to the grip limit, with little sideslip.
  const corner = pad(70), car = corner.cars[0]!, spec = vehicleSpec(STOCK_TUNE);
  for (let t = 0; t < 60; t++) corner.step([CONTROL.throttle | CONTROL.right, 0]);
  const speed = Math.hypot(car.u, car.v), limit = spec.grip * 9.81 * (1 + spec.downforce * speed * speed / 5184);
  assert.ok(car.u * car.r > 0.8 * limit, `full lock corners at ${(car.u * car.r / 9.81).toFixed(2)} g of ${(limit / 9.81).toFixed(2)} g`);
  assert.ok(Math.abs(Math.atan2(car.v, car.u)) < 0.15, 'and the car stays in line');
  // A held drift at 150 km/h on the throttle: a steady slide, never a spin; let go and it straightens.
  const drift = pad(42), slider = drift.cars[0]!, slip = () => Math.atan2(slider.v, Math.abs(slider.u));
  let widest = 0, settled = true;
  for (let t = 0; t < 45; t++) {
    drift.step([CONTROL.throttle | CONTROL.right | CONTROL.drift, 0]);
    widest = Math.max(widest, Math.abs(slip()));
    if (t >= 25 && (slip() > -0.3 || slip() < -0.8)) settled = false;
  }
  assert.ok(settled && widest < 0.9 && slider.u > 0, `the drift holds a slide (widest ${(widest * 57.3).toFixed(0)}°)`);
  let whip = 0;
  for (let t = 0; t < 30; t++) { drift.step([CONTROL.throttle, 0]); whip = Math.max(whip, slip()); }
  assert.ok(Math.abs(slip()) < 0.05 && whip < 0.1, `released, it straightens without whipping back (${(whip * 57.3).toFixed(1)}°)`);
});

test('a keyboard tap is a small correction and a held key still turns hard', () => {
  // Heading change (°) after holding right for `ticks` at a steady speed, once the car has settled.
  const turn = (kmh: number, ticks: number) => {
    const r = race([{ s: 0, d: 0 }, { s: -500, d: 0 }], [], 3000), car = r.cars[0]!;
    launch(r, 0, kmh / 3.6);
    for (let t = 0; t < 60; t++) r.step([(car.u < kmh / 3.6 ? CONTROL.throttle : 0) | (t < ticks ? CONTROL.right : 0), 0]);
    return car.psi * 180 / Math.PI;
  };
  const tap = turn(120, 3), press = turn(120, 9), fast = turn(250, 9), held = turn(50, 30);
  assert.ok(tap > 0.1 && tap < 1, `a 0.1 s tap at 120 km/h turns the car ${tap.toFixed(1)}°`);
  assert.ok(press > 2 && press < 6, `a 0.3 s press at 120 km/h turns it ${press.toFixed(1)}°, not across the road`);
  assert.ok(fast < 2.5, `and at 250 km/h ${fast.toFixed(1)}°`);
  assert.ok(held > 70, `a second held at 50 km/h still turns ${held.toFixed(0)}°, a hairpin's worth`);
  // Letting go centres the wheel at once, at any speed: from full lock in a twentieth of a second.
  for (const kmh of [50, 120, 250]) {
    let back = 1, release = 0;
    while (back > 0) { back = steerTick(back, 0, kmh / 3.6); release++; }
    assert.ok(release <= 2, `unwinds at ${kmh} km/h in ${release} ticks`);
  }
});

function playerDrive(kmh: number, course = straight(100), rain = false, props: DriveProp[] = []): DriveRace {
  const r = new DriveRace({ course, steeringSlot: 0, specs: [vehicleSpec()], grid: [{ s: 0, d: 0 }],
    props, weather: () => ({ rain, wind: 0 }) });
  launch(r, 0, kmh / 3.6);
  return r;
}

const acrossRoad = (car: DriveCar) => car.u * Math.sin(car.psi) + car.v * Math.cos(car.psi);

test('a steering correction moves the player promptly and settles on release, even under power', () => {
  for (const rain of [false, true]) for (const kmh of [50, 120, 250]) for (const sign of [-1, 1]) {
    const r = playerDrive(kmh, straight(100), rain), car = r.cars[0]!;
    const key = sign < 0 ? CONTROL.left : CONTROL.right;
    for (let t = 0; t < 9; t++) r.step([CONTROL.throttle | key]);
    assert.ok(sign * car.d > 0.12, `already moving across the road at ${kmh} km/h`);
    for (let t = 0; t < 30; t++) r.step([CONTROL.throttle]);
    const across = acrossRoad(car);
    assert.ok(sign * car.d > 0.45 && sign * car.d < 1.5, `0.3 s press moved ${car.d.toFixed(2)} m`);
    assert.ok(Math.abs(across) < 0.15, `still moving sideways at ${across.toFixed(2)} m/s`);
    const offset = car.d;
    for (let t = 0; t < 30; t++) r.step([CONTROL.throttle]);
    assert.ok(Math.abs(car.d - offset) < 0.15, 'no swing back or continued slide');
  }
});

test('steering during launch settles even if the player lets go before reaching driving speed', () => {
  for (const rain of [false, true]) for (const [kmh, ticks] of [[0, 9], [0, 30], [30, 30], [50, 30]]) {
    const r = playerDrive(kmh, straight(100), rain), car = r.cars[0]!;
    for (let t = 0; t < ticks; t++) r.step([CONTROL.throttle | CONTROL.right]);
    assert.ok(car.d > 0.05 && car.u > kmh / 3.6);
    for (let t = 0; t < 30; t++) r.step([CONTROL.throttle]);
    assert.ok(Math.abs(acrossRoad(car)) < 0.15, `launch from ${kmh} km/h left ${acrossRoad(car)} m/s across the road`);
    const offset = car.d;
    for (let t = 0; t < 30; t++) r.step([CONTROL.throttle]);
    assert.ok(Math.abs(car.d - offset) < 0.15, 'accelerating again cannot bring the slide back');
  }
});

test('holding steering under acceleration keeps a steady sideways speed on a straight', () => {
  for (const rain of [false, true]) for (const kmh of [0, 30, 120, 250]) {
    const r = playerDrive(kmh, straight(100), rain), car = r.cars[0]!;
    let peak = 0;
    for (let t = 0; t < 90; t++) {
      r.step([CONTROL.throttle | CONTROL.left]);
      peak = Math.max(peak, Math.abs(acrossRoad(car)));
    }
    assert.ok(peak <= 3.5, `from ${kmh} km/h the car reached ${peak} m/s across the road`);
    assert.ok(acrossRoad(car) < -3, 'the driver can still move across a full lane');
  }
});

test('braking to a stop or coasting slowly preserves the correction for the restart', () => {
  for (const rain of [false, true]) for (const [kmh, brake, wait] of [[30, 12, 0], [30, 12, 60], [20, 0, 39]]) {
    const r = playerDrive(kmh, straight(100), rain), car = r.cars[0]!;
    for (let t = 0; t < 9; t++) r.step([CONTROL.right]);
    for (let t = 0; t < brake; t++) r.step([CONTROL.brake]);
    for (let t = 0; t < wait; t++) r.step([0]);
    assert.ok(!car.reverse && car.u < 5 && car.psi > 0.05, 'the turn is still unresolved at low speed');
    if (brake && !rain) assert.ok(Math.abs(car.u) < 0.05, 'the car came to a stop');
    for (let t = 0; t < 30; t++) r.step([CONTROL.throttle]);
    assert.ok(Math.abs(acrossRoad(car)) < 0.15, `restart left ${acrossRoad(car)} m/s across the road`);
    const settled = car.d;
    for (let t = 0; t < 30; t++) r.step([CONTROL.throttle]);
    assert.ok(Math.abs(car.d - settled) < 0.15, 'no renewed slide as speed builds');
  }
});

test('a short countersteer stops the car crossing the road sooner than release alone', () => {
  for (const kmh of [30, 50, 120, 250]) for (const ticks of [9, 30]) {
    const peak = (counter: boolean) => {
      const r = playerDrive(kmh), car = r.cars[0]!;
      for (let t = 0; t < ticks; t++) r.step([CONTROL.throttle | CONTROL.right]);
      let farthest = car.d;
      for (let t = 0; t < 30; t++) {
        r.step([CONTROL.throttle | (counter && t < 6 ? CONTROL.left : 0)]);
        farthest = Math.max(farthest, car.d);
      }
      assert.ok(car.d > 0 && Math.abs(acrossRoad(car)) < 0.15, 'no snap back across the original line');
      return farthest;
    };
    assert.ok(peak(true) < peak(false), `countersteering after ${ticks} ticks at ${kmh} km/h`);
  }
});

test('the player regains control after releasing drift or leaving an oil patch with the wheel released', () => {
  for (const kmh of [50, 120, 250]) for (const drift of [false, true]) {
    const oil: DriveProp = { kind: 'oil', s: kmh / 3.6 * 0.3 + 1, d: 0, halfLength: 2, halfWidth: 3 };
    const r = playerDrive(kmh, straight(100), false, drift ? [] : [oil]), car = r.cars[0]!;
    for (let t = 0; t < 9; t++) r.step([CONTROL.throttle | CONTROL.right | (drift ? CONTROL.drift : 0)]);
    assert.ok(drift ? car.slide > 0.9 : car.oil, 'the rear has let go or the car is on oil');
    assert.ok(acrossRoad(car) > 1);
    for (let t = 0; t < 30; t++) r.step([CONTROL.throttle]);
    assert.ok(!car.oil && !car.slide && car.d > 0 && car.d < 2);
    assert.ok(Math.abs(acrossRoad(car)) < 0.15, `still sliding at ${acrossRoad(car)} m/s`);
  }
});

test('earlier analog replays keep their exact drift recovery', () => {
  // Use the smallest countersteer for v3 to distinguish its old recovery
  // from both a neutral release and the current response.
  for (const [steeringVersion, input, offset, speed] of [
    [2, 0, 13.577265083111683, 16.212007498733268],
    [3, CONTROL.left | (1 << 6), 17.496293819200943, 24.33930034908592],
  ] as const) {
    const r = new DriveRace({ course: straight(100), steeringSlot: 0, steeringVersion,
      specs: [vehicleSpec()], grid: [{ s: 0, d: 0 }], props: [], weather: () => ({ rain: false, wind: 0 }) });
    launch(r, 0, 30 / 3.6);
    for (let t = 0; t < 30; t++) r.step([CONTROL.throttle | CONTROL.drift | CONTROL.right]);
    for (let t = 0; t < 30; t++) r.step([CONTROL.throttle | input]);
    assert.equal(r.cars[0]!.d, offset);
    assert.equal(r.cars[0]!.u, speed);
  }
});

test('a sustained drift can unwind under power without snapping into an opposite slide', () => {
  for (const kmh of [30, 120, 250]) {
    const r = playerDrive(kmh), car = r.cars[0]!;
    for (let t = 0; t < 30; t++) r.step([CONTROL.throttle | CONTROL.drift | CONTROL.right]);
    assert.ok(acrossRoad(car) > 8 && car.slide === 1, 'the drift still carries momentum');
    for (let t = 0; t < 60; t++) r.step([CONTROL.throttle]);
    assert.ok(Math.abs(acrossRoad(car)) < 0.15 && Math.abs(car.r) < 0.05, `drift from ${kmh} km/h`);
    assert.equal(car.steer, 0, 'the correction ends once the car has settled');
  }
});

test('light countersteering after a drift keeps the car at least as far from the rail as release', () => {
  for (const sign of [-1, 1]) {
    const peak = (axis: number) => {
      const r = playerDrive(50, straight(8)), car = r.cars[0]!;
      const turn = sign < 0 ? CONTROL.left : CONTROL.right;
      const counter = sampleGamepad({ axes: [-sign * axis], buttons: [] }).stick;
      for (let t = 0; t < 24; t++) r.step([CONTROL.throttle | CONTROL.drift | turn]);
      let farthest = sign * car.d;
      for (let t = 0; t < 60; t++) {
        r.step([CONTROL.throttle | counter]);
        assert.ok(!car.wall, `hit the rail with ${axis} countersteer after ${t + 1} ticks`);
        farthest = Math.max(farthest, sign * car.d);
      }
      return farthest;
    };
    const neutral = peak(0);
    for (const axis of [0.25, 0.4]) assert.ok(peak(axis) <= neutral, `countersteer at ${axis} ran wider than release`);
  }
});

test('stick deflection controls both a short correction and a sustained turn', () => {
  for (const ticks of [3, 30]) for (const sign of [-1, 1]) {
    const offset = (control: number) => {
      const r = playerDrive(120);
      for (let t = 0; t < ticks; t++) r.step([CONTROL.throttle | control]);
      return sign * r.cars[0]!.d;
    };
    const stick = (axis: number) => offset(sampleGamepad({ axes: [sign * axis], buttons: [] }).stick);
    const small = stick(0.4), medium = stick(0.6), full = stick(1);
    assert.ok(0 < small && small < medium && medium < full * 0.75);
    assert.equal(full, offset(sign < 0 ? CONTROL.left : CONTROL.right));
  }
});

test('easing the stick after a full turn reduces sideways speed under power', () => {
  for (const kmh of [50, 120]) for (const sign of [-1, 1]) {
    const stick = (axis: number) => sampleGamepad({ axes: [sign * axis], buttons: [] }).stick;
    const afterTurn = (axis: number) => {
      const r = playerDrive(kmh), full = stick(1), eased = stick(axis);
      for (let t = 0; t < 15; t++) r.step([CONTROL.throttle | full]);
      for (let t = 0; t < 30; t++) r.step([CONTROL.throttle | eased]);
      return sign * acrossRoad(r.cars[0]!);
    };
    const released = afterTurn(0), lightest = afterTurn(0.201);
    assert.ok(Math.abs(lightest - released) < 0.2, `just outside the dead zone at ${kmh} km/h: ${lightest} vs ${released} m/s`);
    const speeds = [lightest, afterTurn(0.4), afterTurn(0.6), afterTurn(0.8), afterTurn(1)];
    for (let i = 1; i < speeds.length; i++) {
      assert.ok(speeds[i] > speeds[i - 1] + 0.2, `stronger stick inputs at ${kmh} km/h gave ${speeds.join(', ')} m/s`);
    }
  }
});

test('a tiny stick movement into a gentle bend stays close to neutral steering', () => {
  const course = bend(500, 100, 0);
  const offset = (axis: number, ticks: number) => {
    const r = playerDrive(250, course), stick = sampleGamepad({ axes: [axis], buttons: [] }).stick;
    for (let t = 0; t < 30; t++) r.step([CONTROL.throttle | (t < ticks ? stick : 0)]);
    return r.cars[0]!.d;
  };
  const released = offset(0, 0);
  for (const ticks of [1, 30]) {
    const change = offset(0.201, ticks) - released;
    assert.ok(Math.abs(change) < 0.25, `a ${ticks}-tick nudge changed the line by ${change} m in one second`);
  }
});

test('light stick corrections on a bend follow the input throughout recovery', () => {
  // Ease off directly, return from neutral, then try near the end of the fade.
  for (const [radius, press, pause] of [[500, 6, 0], [500, 9, 6], [1000, 9, 36]]) for (const sign of [-1, 1]) {
    const course = bend(sign * radius, 100, 0);
    const offset = (axis: number) => {
      const r = playerDrive(250, course), stick = sampleGamepad({ axes: [sign * axis], buttons: [] }).stick;
      for (let t = 0; t < press; t++) r.step([CONTROL.throttle | (sign < 0 ? CONTROL.left : CONTROL.right)]);
      for (let t = 0; t < pause; t++) r.step([CONTROL.throttle]);
      for (let t = 0; t < 30; t++) r.step([CONTROL.throttle | stick]);
      return sign * r.cars[0]!.d;
    };
    const positions = [-0.25, -0.201, 0, 0.201, 0.25].map(offset);
    assert.ok(positions.every((d, i) => !i || d >= positions[i - 1]), `wrong-way response after ${pause} ticks: ${positions}`);
    assert.ok(positions[3] - positions[1] < 0.1, 'crossing the dead zone barely shifts the line');
  }
});

test('increasing stick travel through a gentle bend keeps increasing the turn', () => {
  const course = bend(1000, 100, 0);
  for (const rain of [false, true]) {
    let previous = -Infinity;
    for (const axis of [0, 0.3, 0.4, 0.5, 0.6, 0.8, 1]) {
      const r = playerDrive(250, course, rain), stick = sampleGamepad({ axes: [axis], buttons: [] }).stick;
      for (let t = 0; t < 30; t++) r.step([CONTROL.throttle | stick]);
      const offset = r.cars[0]!.d;
      assert.ok(offset > previous, `stick at ${axis} moved the car to ${offset} m after ${previous} m`);
      previous = offset;
    }
  }
});

test('changing steering direction never throws the player past centre at the fast return rate', () => {
  for (const kmh of [60, 120, 250]) {
    const fresh = playerDrive(kmh);
    fresh.step([CONTROL.left]);
    for (const prior of [0.001, 0.16, 0.17, 0.34]) {
      const r = playerDrive(kmh), car = r.cars[0]!;
      car.steer = prior;
      r.step([CONTROL.left]);
      assert.ok(car.steer >= fresh.cars[0]!.steer && car.steer <= 0, `from ${prior} to ${car.steer}`);
    }
  }
});

test('player steering leaves bends to the driver, keeps full lock available and lets drift break traction', () => {
  const course = bend(35, 100, 0);
  const coast = playerDrive(100, course), turning = playerDrive(100, course);
  for (let t = 0; t < 15; t++) {
    coast.step([CONTROL.throttle]);
    turning.step([CONTROL.throttle | CONTROL.right]);
  }
  assert.equal(coast.cars[0]!.steer, 0);
  assert.ok(coast.cars[0]!.d < -2, 'the car cannot follow a bend by itself');
  const car = turning.cars[0]!;
  assert.ok(car.steer > 0.95 && car.r > 0.4, 'a held press can use full lock into the corner');
  assert.ok(Math.abs(atan2(car.v, car.u)) < 0.1, 'the rear stays planted under power');
  const drift = playerDrive(150);
  for (let t = 0; t < 45; t++) drift.step([CONTROL.throttle | CONTROL.right | CONTROL.drift]);
  assert.ok(atan2(drift.cars[0]!.v, drift.cars[0]!.u) < -0.3, 'the drift button still starts a slide');
});

test('turning into a bend the wheel winds on quickly to half again as far as the road turns, and only there', () => {
  const at = (bend: number, target = 1, kmh = 170, ticks = 6) => { let wheel = 0; for (let t = 0; t < ticks * 2; t++) wheel = steerSubstep(wheel, target, kmh / 3.6, bend); return wheel; };
  const plain = at(0);
  assert.ok(at(1) > plain * 1.8, `into a bend: ${at(1).toFixed(2)} against ${plain.toFixed(2)} on a straight`);
  // Quickly to half again as far as the road's own line and a tenth more, so a late turn-in can catch the bend,
  // then at the plain rate.
  let reach = 0;
  while (reach < 0.25) reach = steerSubstep(reach, 1, 170 / 3.6, 0.1);
  assert.equal(reach, 0.25, 'it lands half again past the road’s line');
  assert.equal(steerSubstep(0.25, 1, 170 / 3.6, 0.1), steerSubstep(0.25, 1, 170 / 3.6, 0), 'past it, the plain rate');
  assert.ok(Math.abs(at(-0.5) - plain) < 1e-12, 'against the bend it stays slow');
  // Past that it is slow again, and the key still reaches full lock.
  let wheel = 0;
  for (let t = 0; t < 400 && wheel < 1; t++) wheel = steerSubstep(wheel, 1, 170 / 3.6, 0.3);
  assert.equal(wheel, 1);
  // Beside a bend, roadWheel reads the road ahead on the key's side only.
  const count = 2001, heading = new Float64Array(count).map((_, i) => i < 600 ? 0 : (i - 600) * 5 / 300);
  const course = { id: 't', topology: 'sprint', wraps: false, lapLength: 10000, laps: 1, finish: 10000, maxTicks: 30000, stations: Float64Array.from({ length: count }, (_, i) => i * 5),
    heading, halfWidth: new Float64Array(count).fill(8000), elevation: new Float64Array(count), winding: 0, railOffset: 0 } as unknown as DriveCourse;
  const spec = vehicleSpec(STOCK_TUNE), car = (s: number, u: number) => ({ s, u }) as DriveCar;
  assert.equal(roadWheel(course, spec, car(1000, 40), 1, 40), 0, 'a straight well before the bend');
  const ahead = roadWheel(course, spec, car(2990, 40), 1, 40);
  assert.ok(ahead > 0.05 && ahead < 1, `half a second before the bend: ${ahead.toFixed(2)}`);
  assert.equal(roadWheel(course, spec, car(2990, 40), -1, 40), 0, 'away from the bend');
  assert.equal(roadWheel(course, spec, car(2990, 3), 1, 3), 0, 'not at a crawl');
});

test('marshals set a car that gains no ground back on the road, pointing ahead', () => {
  const r = race([{ s: 200, d: 3 }, { s: -500, d: 0 }]);
  const car = r.cars[0]!;
  for (let t = 0; t < 30; t++) r.step([CONTROL.throttle, 0]);
  const furthest = car.s, spun = r.tick;
  // Spun round, the throttle only drives it back down the road.
  launch(r, 0, 0, Math.PI);
  let recovered = -1;
  for (let t = 0; t < RECOVERY_TICKS + 10 && recovered < 0; t++) {
    r.step([CONTROL.throttle, 0]);
    if (r.events.some(event => event.kind === 'recover' && event.slot === 0)) recovered = r.tick;
  }
  assert.equal(recovered - spun, RECOVERY_TICKS, 'the marshals step in after the wait');
  assert.ok(Math.abs(car.s - furthest) < 0.1 && car.psi === 0 && car.u === 0 && Math.abs(car.d - 3) < 0.5,
    `back where it got furthest, near its line (${car.s.toFixed(1)} m, ${car.d.toFixed(2)} m)`);
  for (let t = 0; t < 60; t++) r.step([CONTROL.throttle, 0]);
  assert.ok(car.s > furthest + 20 && car.idle === 0, 'and it drives on');
  // A car that never gets going is left alone through the start.
  const idle = race([{ s: 200, d: 3 }, { s: -500, d: 0 }]);
  let early = false;
  for (let t = 0; t < 2 * RECOVERY_TICKS - 1; t++) { idle.step([0, 0]); early ||= idle.events.some(event => event.kind === 'recover'); }
  assert.ok(!early, 'the start has a grace period');
});

test('box contact reports the deepest corner along the separating normal', () => {
  const box = (x: number, y: number, heading: number) => ({ x, y, heading, vx: 0, vy: 0, w: 0, m: 1, inertia: 1, hl: 2, hw: 1 });
  const contact = collideBoxes(box(0, 0, 0), box(3.9, 0.5, 0))!;
  assert.ok(contact.nx > 0.99 && Math.abs(contact.depth - 0.1) < 1e-9);
  assert.equal(collideBoxes(box(0, 0, 0), box(4.1, 0, 0)), null);
  // Polynomial sine and cosine give the two boxes a combined extent just under 4 m.
  assert.equal(collideBoxes(box(0, 0, 0), box(4 - 1e-12, 0, 0)), null);
  assert.ok(collideBoxes(box(0, 0, 0), box(4 - 1e-10, 0, 0)));
});

test('AI keeps left, neutral, right preference at steering prediction ties', () => {
  const r = arcadeDriveRace(0, [STOCK_TUNE, STOCK_TUNE]), car = r.cars[0]!, spec = r.specs[0]!;
  for (const progress of [0, 150, 530]) for (const forward of [-7, 0, 5, 35]) for (const steer of [-.95, -.01, 0, .01, .95]) {
    car.s = progress; car.u = forward; car.v = 2; car.steer = steer;
    const moving = Math.sqrt(car.u * car.u + car.v * car.v);
    const predictions = [-1, 0, 1].map(aim => steerTick(steer, aim, forward, roadWheel(r.course, spec, car, aim, moving)));
    // Two candidates exchange preference half a tolerance away from their midpoint.
    for (const a of predictions) for (const b of predictions) for (const delta of [-5.001e-10, -5e-10, 0, 5e-10, 5.001e-10]) {
      const desired = (a + b) / 2 + delta;
      let bestError = Infinity, expected = 0;
      predictions.forEach((position, i) => {
        const error = Math.abs(position - desired);
        if (error < bestError - 1e-9) { bestError = error; expected = [CONTROL.left, 0, CONTROL.right][i]!; }
      });
      assert.equal(steeringInput(r.course, spec, car, desired), expected);
    }
  }
});

test('local Arcade roads place the same hazards in the driving model and the renderer, leaving native roads alone', () => {
  for (const id of [0, 1, 2]) {
    const original = arcadeCourse(id), local = localArcadeCourse(id);
    assert.equal(arcadeDriveRace(id, [STOCK_TUNE, STOCK_TUNE]).course, local);
    assert.equal(original.periodWidths, undefined);
    assert.ok(original.halfWidth.every(half => half === 6));
    assert.equal(local.periodWidths, true);
    assert.equal(local, arcadeCourse(id, local.roadRevision, true));
    assert.ok(local.halfWidth.every((half, i) => half === arcadeHalfWidth(id, local.stations[i]!)));
    const native = arcadeEnvironmentAt(id, 0), current = arcadeDriveEnvironmentAt(id, 0, local);
    assert.equal(arcadeDriveEnvironmentAt(id, 0, original).objects, native.objects);
    assert.equal(arcadeDriveEnvironmentAt(id, 300, local).objects, current.objects);
    const race = arcadeDriveRace(id, [STOCK_TUNE, STOCK_TUNE], local);
    let index = 0;
    for (const object of current.objects) {
      const source = native.objects[object.id]!, s = object.progress / 1000;
      const half = sampleCourse(local, s).halfWidth, d = object.x / 1000;
      assert.equal(object.progress, source.progress);
      assert.equal(Math.sign(d), Math.sign(source.x));
      if (object.kind === 'tree') {
        assert.ok(Math.abs(Math.abs(d) - half - 1.4) < 1e-9);
        continue;
      }
      const prop = race.props[index++]!;
      assert.deepEqual([prop.kind, prop.s, prop.d], [object.kind, s, d]);
      if (object.kind === 'sign') assert.ok(Math.abs(Math.abs(d) - half + 0.4) < 1e-9);
      else assert.ok(Math.abs(d) + prop.halfWidth <= half);
    }
    assert.equal(index, race.props.length);
  }
});

test('arcade drive replays validate by re-execution on the real road', () => {
  const tunes = Array(4).fill(STOCK_TUNE), live = arcadeDriveRace(2, tunes, undefined, undefined, undefined, 1), ai = new DriveAI(Array(4).fill(DRIVER_SKILLS.club)), inputs: number[][] = [];
  for (let t = 0; t < 300; t++) { const row = live.cars.map(car => ai.control(live, car.slot)); inputs.push(row); live.step(row); }
  const replay = validateDriveReplay({ version: 1, rules: DRIVE_RULES, trackId: 2, periodWidths: true, names: ['a', 'b', 'c', 'YOU'], skins: [0, 1, 2, 3], tunes, inputs,
    savedAt: '2026-10-31T00:00:00.000Z', source: 'practice' });
  assert.deepEqual(driveReplayRace(replay).snapshot(), live.snapshot());
  assert.equal(live.course.topology, 'sprint');
  assert.equal(driveReplayRace({ ...replay, periodWidths: undefined }).course, arcadeCourse(2));
  for (const periodWidths of [false, 'true', 1, null]) assert.throws(() => validateDriveReplay({ ...replay, periodWidths }), /unsupported/);
  const player = arcadeDriveRace(2, tunes, live.course, 3, 1, 1);
  for (const row of inputs) player.step(row);
  const recorded = validateDriveReplay({ ...replay, steeringSlot: 3 });
  assert.deepEqual(driveReplayRace(recorded).snapshot(), player.snapshot());
  assert.notDeepEqual(player.cars[3], live.cars[3], 'the untagged recording keeps the original steering');
  for (const steeringSlot of [-1, 4, 1.5, '3', null]) assert.throws(() => validateDriveReplay({ ...recorded, steeringSlot }), /unsupported/);
  const current = arcadeDriveRace(2, tunes, live.course);
  for (const row of inputs) current.step(row);
  const tagged = driveReplayRace(validateDriveReplay({ ...replay, contactVersion: 2 }));
  assert.equal(tagged.contactVersion, 2);
  assert.deepEqual(tagged.snapshot(), current.snapshot());
  for (const contactVersion of [0, 1, 3, '2', null]) assert.throws(() => validateDriveReplay({ ...replay, contactVersion }), /unsupported/);
});

for (const steeringVersion of [2, 3, 4] as const) test(`Arcade replays with steering v${steeringVersion} allow analog controls only on the player slot`, () => {
  const tunes = [STOCK_TUNE, STOCK_TUNE], race = arcadeDriveRace(2, tunes, undefined, 1, steeringVersion === 4 ? undefined : steeringVersion);
  const turn = CONTROL.throttle | CONTROL.left | (128 << 6);
  const inputs = Array.from({ length: 48 }, (_, tick) => [0, tick < 40 ? CONTROL.throttle : turn]);
  for (const row of inputs) race.step(row);
  const record = { version: 1, rules: DRIVE_RULES, trackId: 2, periodWidths: true, names: ['A', 'YOU'], skins: [0, 1], tunes, inputs,
    steeringSlot: 1, steeringVersion, contactVersion: 2, savedAt: '2026-10-31T00:00:00.000Z', source: 'practice' };
  const replay = driveReplayRace(validateDriveReplay(JSON.parse(JSON.stringify(record))));
  assert.equal(race.steeringVersion, steeringVersion);
  assert.equal(replay.steeringVersion, steeringVersion);
  assert.deepEqual(replay.snapshot(), race.snapshot());
  assert.throws(() => validateDriveReplay({ ...record, steeringSlot: undefined, inputs: [[0, 0]] }), /unsupported/);
  assert.throws(() => validateDriveReplay({ ...record, steeringSlot: 0 }), /unsupported/);
  assert.throws(() => validateDriveReplay({ ...record, steeringVersion: undefined }), /unsupported/);
  for (const invalid of [1, 5, '2', null]) assert.throws(() => validateDriveReplay({ ...record, steeringVersion: invalid, inputs: [[0, 0]] }), /unsupported/);
  for (const invalid of [64, turn | CONTROL.right, (255 << 6) | CONTROL.left, turn + 0.5]) {
    assert.throws(() => validateDriveReplay({ ...record, inputs: [[0, invalid]] }), /unsupported/);
  }
});

test('Harbor replays preserve the original road, the reconstructed pier and the newer period widths separately', () => {
  const original = arcadeCourse(1), pier = arcadeCourse(1, SHINKO_1986), current = localArcadeCourse(1);
  assert.equal(current.roadRevision, SHINKO_1986);
  assert.equal(pier.heading, current.heading);
  assert.ok(pier.halfWidth.every(half => half === 6));
  assert.notEqual(pier, current);
  assert.equal(original.roadRevision, undefined);
  const tunes = [STOCK_TUNE, STOCK_TUNE];
  for (const course of [original, pier, current]) {
    const race = arcadeDriveRace(1, tunes, course, undefined, undefined, 1);
    const ai = new DriveAI(tunes.map(() => DRIVER_SKILLS.pro)), inputs: number[][] = [];
    while (Math.min(...race.cars.map(car => car.s)) < 1800 && !race.done) {
      const row = race.cars.map(car => ai.control(race, car.slot));
      inputs.push(row); race.step(row);
    }
    assert.ok(race.cars.every(car => car.s >= 1800), 'both drivers cross the entire pier');
    const record = { version: 1, rules: DRIVE_RULES, trackId: 1, names: ['A', 'YOU'], skins: [0, 1], tunes,
      inputs, savedAt: '2026-10-31T00:00:00Z', source: 'practice', roadRevision: course.roadRevision, periodWidths: course.periodWidths };
    const imported = validateDriveReplay(JSON.parse(JSON.stringify(record)));
    const replay = driveReplayRace(imported);
    assert.equal(replay.course, race.course);
    assert.deepEqual(replay.snapshot(), race.snapshot());
    assert.throws(() => validateDriveReplay({ ...record, roadRevision: 'unknown' }), /unsupported/);
    assert.throws(() => validateDriveReplay({ ...record, roadRevision: undefined, periodWidths: true }), /unsupported/);
    assert.throws(() => validateDriveReplay({ ...record, trackId: 2, roadRevision: SHINKO_1986 }), /unsupported/);
  }
});

async function replayRoute(): Promise<LoadedStreetRoute> {
  const descriptor = STREET_ROUTES.find(route => route.id === 'aizu-wakamatsu-1986')!, original = globalThis.fetch;
  globalThis.fetch = async () => new Response(new Uint8Array(readFileSync(new URL(`../public/${descriptor.bundlePath}`, import.meta.url))), { status: 200 });
  try { return await loadStreetRoute(descriptor.id); } finally { globalThis.fetch = original; }
}

test('a Street sprint holds the car at the road end across a replay seek without changing verified progress', async () => {
  const { track, objects } = (await replayRoute()).bundle;
  const session = new DriveStreetSession(track, objects, 2, [0, 1]);
  const r = session.race;
  Object.assign(r.cars[0]!, { s: r.course.finish - 0.1, d: 0.4 });
  launch(r, 0, 50, 0.06);
  const atLine = session.step([0, 0]).cars[0]!;
  assert.equal(atLine.progressMm, track.lengthMm);
  assert.equal(atLine.speedMmPerTick, 0);
  const checkpoint = r.snapshot();
  for (let i = 0; i < 90; i++) r.step([0, 0]);
  const outcome = driveOutcome(r);
  assert.ok(outcome['c0.progressMm']! > track.lengthMm);
  assert.deepEqual(session.state.cars[0], atLine);
  assert.deepEqual(driveOutcome(r), outcome);
  r.restore(checkpoint);
  assert.deepEqual(session.state.cars[0], atLine);
});

for (const version of [2, 3, 4, 5] as const) test(`street v${version} drive replays export, verify and seek on their recorded course`, async () => {
  const loaded = await replayRoute();
  const skins = [0, 1, 2, 3, 4, 5, 0, 1], { track, objects, roster } = loaded.bundle;
  const start = () => new DriveStreetSession(track, objects, roster, skins,
    version === 5 ? streetDriveRace(track, objects, roster, undefined, 4, 0, 1, 1) : streetDriveRace(track, objects, roster, undefined, version, undefined, undefined, 1));
  const session = start();
  const ai = new DriveAI(Array(8).fill(DRIVER_SKILLS.pro));
  while (!session.race.done) session.step(session.race.cars.map(car => ai.control(session.race, car.slot)));
  assert.ok(session.race.cars.every(car => car.status === DriveStatus.Finished), 'the whole field finished');
  const metadata = { playerSlot: 0, names: ['YOU', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], skins, savedAt: '2026-10-31T00:00:00.000Z' };
  const replay = exportStreetReplay(session, loaded, metadata);
  assert.equal(replay.version, version);
  if (version === 5) assert.throws(() => exportStreetReplay(session, loaded, { ...metadata, playerSlot: 1 }), /player slot/);
  assert.equal(session.race.props.some(p => p.kind === 'planter'), version < 4);
  const decoded = decodeStreetReplay(encodeStreetReplay(replay));
  const verified = await verifyStreetReplay(decoded, loaded);
  const playback = new StreetReplayPlayback(verified);
  assert.equal(playback.race?.steeringSlot, version === 5 ? 0 : undefined);
  assert.equal(playback.race?.steeringVersion, version === 5 ? 1 : undefined);
  const middle = Math.floor(verified.length / 2);
  playback.seek(middle);
  const fresh = start();
  for (let t = 0; t < middle; t++) fresh.step(replay.controls[t]!);
  assert.deepEqual(playback.state, fresh.state);
  const tampered = { ...replay, outcome: { ...replay.outcome, 'c0.rank': replay.outcome['c0.rank'] === 1 ? 2 : 1 } };
  await assert.rejects(verifyStreetReplay(tampered, loaded), /differs/);
});

for (const [version, steeringVersion] of [[6, 2], [7, 3], [8, 4], [9, 4]] as const) test(`street v${version} records partial stick travel and seeks through an analog turn`, async () => {
  const loaded = await replayRoute(), { track, objects } = loaded.bundle, skins = [0, 1];
  const session = new DriveStreetSession(track, objects, 2, skins, version === 9 ? undefined : streetDriveRace(track, objects, 2, undefined, 4, 0, steeringVersion, 1));
  const turn = CONTROL.throttle | CONTROL.right | (96 << 6);
  // Cross a replay checkpoint while the stronger turn is unwinding.
  const nudge = CONTROL.throttle | CONTROL.left | (16 << 6);
  for (let tick = 0; tick < 65; tick++) session.step([tick < 43 ? CONTROL.throttle : tick < 52 ? turn : nudge, 0]);
  const midTurn = session.state;
  while (!session.race.done) session.step([0, 0]);
  const replay = exportStreetReplay(session, loaded, { playerSlot: 0, names: ['YOU', 'b'], skins, savedAt: '2026-10-31T00:00:00.000Z' });
  assert.equal(replay.version, version);
  assert.equal(replay.domain, `sora-cars.local-street-drive.v${version}`);
  const decoded = decodeStreetReplay(encodeStreetReplay(replay));
  assert.equal(decoded.controls[46]![0], turn);
  const playback = new StreetReplayPlayback(await verifyStreetReplay(decoded, loaded));
  assert.equal(playback.race?.steeringVersion, steeringVersion);
  assert.equal(playback.race?.course.streetRevision, 4);
  assert.equal(playback.race?.contactVersion, version === 9 ? 2 : 1);
  assert.deepEqual(playback.seek(midTurn.tick), midTurn);
  assert.throws(() => encodeStreetReplay({ ...replay, playerSlot: 1 }), /invalid control/);
  assert.throws(() => encodeStreetReplay({ ...replay, version: version === 6 ? 7 : 6 }), /unsupported/);
  assert.throws(() => encodeStreetReplay({ ...replay, version: 5, domain: 'sora-cars.local-street-drive.v5' }), /invalid control/);
  for (const invalid of [64, turn | CONTROL.left, (255 << 6) | CONTROL.right]) {
    assert.throws(() => encodeStreetReplay({ ...replay, controls: [[invalid, 0], ...replay.controls.slice(1)] }), /invalid control/);
  }
});

/** A flat, dry test road: straight for `lead` metres, then one bend to the right of `radius` metres. */
function bend(radius: number, halfWidth: number, lead = 200): DriveCourse {
  const count = 1200, stations = Float64Array.from({ length: count }, (_, i) => i * 5 - 100);
  const heading = Float64Array.from(stations, s => s > lead ? (s - lead) / radius : 0);
  return { id: 'test-bend', topology: 'sprint', wraps: false, lapLength: 5000, laps: 1, finish: 5000, maxTicks: 9000, stations, heading,
    halfWidth: new Float64Array(count).fill(halfWidth), elevation: new Float64Array(count), winding: heading[count - 1]!, railOffset: 0.52 };
}

test('the brake or the throttle in the middle of a bend leaves the car on its line', () => {
  // An ace settles into each bend near the limit and steers on; then one pedal is held for 1.2 s.
  for (const radius of [40, 80]) for (const pedal of [CONTROL.brake, CONTROL.throttle]) {
    const course = bend(radius, 14), spec = vehicleSpec(STOCK_TUNE);
    const r = new DriveRace({ course, specs: [spec, spec], grid: [{ s: 0, d: 0 }, { s: -90, d: sampleCourse(course, 0).halfWidth - 2 }], props: [], weather: () => ({ rain: false, wind: 0 }) });
    const car = r.cars[0]!, ai = new DriveAI([{ ...DRIVER_SKILLS.ace, lane: 0 }, DRIVER_SKILLS.club]);
    let since = -1, entry = 0, slip = 0, nose = 0;
    for (let tick = 0; tick < 900 && (since < 0 || tick - since < 36); tick++) {
      let bits = ai.control(r, 0);
      if (since < 0 && car.s > 200 + radius * 3 && Math.abs(car.v) < 2.5) { since = tick; entry = car.u; }
      if (since >= 0) {
        bits = (bits & (CONTROL.left | CONTROL.right)) | pedal;
        slip = Math.max(slip, Math.abs(Math.atan2(car.v, car.u))); nose = Math.max(nose, Math.abs(car.psi));
      }
      r.step([bits, 0]);
    }
    const name = `${pedal === CONTROL.brake ? 'braking' : 'power'} in a ${radius} m bend at ${(entry * 3.6).toFixed(0)} km/h`;
    assert.ok(since >= 0 && entry * entry / radius > 12, `${name}: the car was cornering hard`);
    // With fixed pedal shares the brake spun the car through 90° here and power slid its tail wide.
    assert.ok(slip < 0.25, `${name}: the tail stays behind the nose (${(slip * 57.3).toFixed(1)}° of sideslip)`);
    if (pedal === CONTROL.brake) {
      assert.ok(nose < 0.25, `${name}: the car keeps pointing up the road (${(nose * 57.3).toFixed(0)}° off)`);
      assert.ok(car.u < entry - 6, `${name}: and it slows (${(entry * 3.6).toFixed(0)} to ${(car.u * 3.6).toFixed(0)} km/h)`);
    }
  }
});

test('an AI driver slows for a bend before it, and earlier for one that follows another', () => {
  const spec = vehicleSpec(STOCK_TUNE), skill = DRIVER_SKILLS.pro;
  const plan = (curvature: (ahead: number) => number, speed = 60) => reachSpeed(spec, spec.grip, skill.corner, skill.brake, speed, 5, curvature);
  assert.equal(plan(() => 0), spec.boostTopSpeed, 'a straight road allows everything');
  const hairpin = 1 / 20, near = plan(ahead => ahead > 30 ? hairpin : 0), far = plan(ahead => ahead > 120 ? hairpin : 0);
  assert.ok(near < far && far < spec.boostTopSpeed, `nearer bends allow less speed (${near.toFixed(1)} < ${far.toFixed(1)} m/s)`);
  // The same hairpin at the end of a long sweeper: cornering leaves less grip for braking, so the driver slows sooner.
  const sweeper = plan(ahead => ahead > 120 ? hairpin : 1 / 150);
  assert.ok(sweeper < far - 1, `a sweeper before the hairpin allows ${sweeper.toFixed(1)} m/s against ${far.toFixed(1)} on a straight`);
  const corner = cornerSpeed(spec, spec.grip * skill.corner, hairpin);
  assert.ok(Math.abs(plan(() => hairpin, 15) - corner) < 0.01, `in the bend, its own cornering speed (${corner.toFixed(1)} m/s)`);
});
