import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONTROL } from '../src/game/rules';
import { STOCK_TUNE } from '../src/game/tuned-engine';
import { atan2, cos, sin, wrapAngle } from '../src/game/drive/dmath';
import { courseCurvature, courseElevation, courseHeading, sampleCourse, type DriveCourse } from '../src/game/drive/course';
import { DriveRace, DriveStatus, RECOVERY_TICKS, collideBoxes, roadWheel, steerSubstep, steerTick, type DriveCar, type DriveProp } from '../src/game/drive/race';
import { DAMAGE_LIMIT, RAIL_DAMAGE_FROM, impactPoints } from '../src/game/drive/damage';
import { vehicleSpec } from '../src/game/drive/vehicle';
import { DRIVER_SKILLS, DriveAI, racingLine, cornerSpeed, lineIndex, reachSpeed, steeringInput } from '../src/game/drive/ai';
import { SHINKO_1986 } from '../src/game/arcade-geography';
import { arcadeCourse, arcadeDriveRace, localArcadeCourse } from '../src/game/drive/setup';
import { driveReplayRace, validateDriveReplay } from '../src/game/drive/arcade';
import { DRIVE_RULES } from '../src/game/drive/race';
import { loadStreetRoute, STREET_ROUTES, type LoadedStreetRoute } from '../src/game/street/assets';
import { DriveStreetSession } from '../src/game/drive/street';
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

test('arcade drive replays validate by re-execution on the real road', () => {
  const tunes = Array(4).fill(STOCK_TUNE), live = arcadeDriveRace(2, tunes), ai = new DriveAI(Array(4).fill(DRIVER_SKILLS.club)), inputs: number[][] = [];
  for (let t = 0; t < 300; t++) { const row = live.cars.map(car => ai.control(live, car.slot)); inputs.push(row); live.step(row); }
  const replay = validateDriveReplay({ version: 1, rules: DRIVE_RULES, trackId: 2, names: ['a', 'b', 'c', 'YOU'], skins: [0, 1, 2, 3], tunes, inputs,
    savedAt: '2026-10-31T00:00:00.000Z', source: 'practice' });
  assert.deepEqual(driveReplayRace(replay).snapshot(), live.snapshot());
  assert.equal(live.course.topology, 'sprint');
});

test('new Harbor races and tagged replays drive the pier reconstruction while older inputs keep their road', () => {
  const original = arcadeCourse(1), current = localArcadeCourse(1);
  assert.equal(current.roadRevision, SHINKO_1986);
  assert.equal(arcadeCourse(1, SHINKO_1986), current);
  assert.notEqual(original, current);
  assert.equal(original.roadRevision, undefined);
  assert.equal(arcadeCourse(2), localArcadeCourse(2));
  const tunes = [STOCK_TUNE, STOCK_TUNE];
  const races = [arcadeDriveRace(1, tunes, original), arcadeDriveRace(1, tunes)];
  for (const race of races) {
    assert.equal(race.course, race === races[0] ? original : current);
    const ai = new DriveAI(tunes.map(() => DRIVER_SKILLS.pro)), inputs: number[][] = [];
    while (Math.min(...race.cars.map(car => car.s)) < 1800 && !race.done) {
      const row = race.cars.map(car => ai.control(race, car.slot));
      inputs.push(row); race.step(row);
    }
    assert.ok(race.cars.every(car => car.s >= 1800), 'both drivers cross the entire pier');
    const record = { version: 1, rules: DRIVE_RULES, trackId: 1, names: ['A', 'YOU'], skins: [0, 1], tunes,
      inputs, savedAt: '2026-10-31T00:00:00Z', source: 'practice', roadRevision: race.course.roadRevision };
    const imported = validateDriveReplay(JSON.parse(JSON.stringify(record)));
    const replay = driveReplayRace(imported);
    assert.equal(replay.course, race.course);
    assert.deepEqual(replay.snapshot(), race.snapshot());
    assert.throws(() => validateDriveReplay({ ...record, roadRevision: 'unknown' }), /unsupported/);
    assert.throws(() => validateDriveReplay({ ...record, trackId: 2, roadRevision: SHINKO_1986 }), /unsupported/);
  }
});

test('street drive replays export, verify and seek', async () => {
  const descriptor = STREET_ROUTES.find(route => route.id === 'aizu-wakamatsu-1986')!, original = globalThis.fetch;
  globalThis.fetch = async () => new Response(new Uint8Array(readFileSync(new URL(`../public/${descriptor.bundlePath}`, import.meta.url))), { status: 200 });
  let loaded: LoadedStreetRoute;
  try { loaded = await loadStreetRoute(descriptor.id); } finally { globalThis.fetch = original; }
  const skins = [0, 1, 2, 3, 4, 5, 0, 1], session = new DriveStreetSession(loaded.bundle.track, loaded.bundle.objects, loaded.bundle.roster, skins);
  const ai = new DriveAI(Array(8).fill(DRIVER_SKILLS.pro));
  while (!session.race.done) session.step(session.race.cars.map(car => ai.control(session.race, car.slot)));
  assert.ok(session.race.cars.every(car => car.status === DriveStatus.Finished), 'the whole field finished');
  const replay = exportStreetReplay(session, loaded, { playerSlot: 0, names: ['YOU', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], skins, savedAt: '2026-10-31T00:00:00.000Z' });
  assert.equal(replay.version, 2);
  const decoded = decodeStreetReplay(encodeStreetReplay(replay));
  const verified = await verifyStreetReplay(decoded, loaded);
  const playback = new StreetReplayPlayback(verified);
  const middle = Math.floor(verified.length / 2);
  playback.seek(middle);
  const fresh = new DriveStreetSession(loaded.bundle.track, loaded.bundle.objects, 8, skins);
  for (let t = 0; t < middle; t++) fresh.step(replay.controls[t]!);
  assert.deepEqual(playback.state, fresh.state);
  const tampered = { ...replay, outcome: { ...replay.outcome, 'c0.rank': replay.outcome['c0.rank'] === 1 ? 2 : 1 } };
  await assert.rejects(verifyStreetReplay(tampered, loaded), /differs/);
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
