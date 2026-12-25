import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { CONTROL } from '../src/game/rules';
import { STOCK_TUNE } from '../src/game/tuned-engine';
import type { DriveCourse } from '../src/game/drive/course';
import { CAR_PARTS, damageEffects, partDetached } from '../src/game/drive/damage';
import { cos, sin } from '../src/game/drive/dmath';
import { CAR_SURFACE, CRUSH_STATIONS, Face, PROP_SURFACE, RAIL_SURFACE, boxOutline, carOutline, crushBody, findContact, resolveContact, restitution, type Rigid } from '../src/game/drive/impact';
import { LOOSE, carEffects, loadParts, newBody, settleParts, wearParts } from '../src/game/drive/parts';
import { DriveRace, DriveStatus, type DriveCar, type DriveEvent, type DriveProp } from '../src/game/drive/race';
import { vehicleSpec } from '../src/game/drive/vehicle';

// Contact version 2 (impact.ts, parts.ts). tests/drive.test.ts covers the contacts every version shares, and replays.
const HL = 1.95, HW = 0.81, WHOLE = new Array<number>(CRUSH_STATIONS).fill(0), HUBS = { front: 1.05, rear: 1.35 };
const bit = (id: string) => CAR_PARTS.findIndex(part => part.id === id);
const has = (mask: number, id: string) => partDetached(mask, bit(id));

function straight(halfWidth = 8): DriveCourse {
  const n = 400;
  return { id: 'test-straight', topology: 'sprint', wraps: false, lapLength: 5 * n, laps: 1, finish: 5 * n, maxTicks: 3000,
    stations: Float64Array.from({ length: n + 1 }, (_, i) => i * 5), heading: new Float64Array(n + 1),
    halfWidth: new Float64Array(n + 1).fill(halfWidth), elevation: new Float64Array(n + 1), winding: 0, railOffset: 0.52 };
}
type Start = { s: number; d?: number; u: number; psi?: number };
function crash(starts: readonly Start[], ticks: number, { halfWidth = 8, props = [], version }: { halfWidth?: number; props?: DriveProp[]; version?: 1 | 2 } = {}) {
  const race = new DriveRace({ course: straight(halfWidth), specs: starts.map(() => vehicleSpec(STOCK_TUNE)), props, contactVersion: version,
    grid: starts.map(({ s, d = 0 }) => ({ s, d })), weather: () => ({ rain: false, wind: 0 }) });
  starts.forEach(({ u, psi = 0 }, i) => Object.assign(race.cars[i]!, { u, psi }));
  const events: DriveEvent[] = [];
  for (let t = 0; t < ticks; t++) { race.step(starts.map(() => 0)); events.push(...race.events); }
  return { race, cars: race.cars, events, hit: events.filter(event => ['wall', 'car', 'prop'].includes(event.kind)) };
}
const parked: Start = { s: 30, d: -3, u: 0 };
const crushOf = (car: DriveCar, face: Face) => car.body!.crush.slice(face, face + 3);
const rigid = (x: number, y: number, heading: number, vx: number, vy: number, w = 0, crush: readonly number[] = WHOLE): Rigid =>
  ({ x, y, c: cos(heading), s: sin(heading), vx, vy, w, im: 1 / 1050, ii: 1 / 1750, outline: carOutline(HL, HW, crush) });
const energy = (body: Rigid) => (body.im ? (body.vx * body.vx + body.vy * body.vy) / body.im / 2 : 0) + (body.ii ? body.w * body.w / body.ii / 2 : 0);

test('bounce falls with closing speed: bodywork springs back from a nudge and folds in a crash', () => {
  for (const surface of [CAR_SURFACE, RAIL_SURFACE, PROP_SURFACE]) {
    assert.equal(restitution(surface, 1), 0, 'resting contact does not bounce');
    assert.ok(restitution(surface, 3) > restitution(surface, 10) && restitution(surface, 10) > restitution(surface, 40));
    assert.ok(restitution(surface, 3) < 0.4 && restitution(surface, 40) < 0.1);
  }
});

test('contacts conserve momentum and spin, never add energy and leave nothing closing', () => {
  let seed = 11, contacts = 0;
  const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  for (let i = 0; i < 30000; i++) {
    const car = (x: number, y: number) => rigid(x, y, random() * 6.28, (random() - 0.5) * 80, (random() - 0.5) * 80, (random() - 0.5) * 8, WHOLE.map(() => random() < 0.5 ? 0 : random() * 0.3));
    const A = car(0, 0), sign = random() < 0.2, at = [(random() - 0.5) * 7, (random() - 0.5) * 7] as const;
    const B: Rigid = sign ? { ...car(...at), im: 1 / 45, ii: 0, outline: boxOutline(0.25, 1) } : car(...at);
    const contact = findContact(A, B, 1 / 120);
    if (!contact) continue;
    assert.ok(Math.abs(contact.nx * contact.nx + contact.ny * contact.ny - 1) < 1e-9 && contact.depth > 0);
    const spin = (body: Rigid) => (body.x * body.vy - body.y * body.vx) / body.im + (body.ii ? body.w / body.ii : 0);
    const before = energy(A) + energy(B), px = A.vx / A.im + B.vx / B.im, py = A.vy / A.im + B.vy / B.im, turning = spin(A) + spin(B);
    const impulse = resolveContact(A, B, contact, sign ? PROP_SURFACE : CAR_SURFACE);
    if (!impulse) continue;
    contacts++;
    assert.ok(energy(A) + energy(B) <= before * (1 + 1e-12), `contact ${i} gained energy`);
    assert.ok(Math.abs(A.vx / A.im + B.vx / B.im - px) < 1e-6 && Math.abs(A.vy / A.im + B.vy / B.im - py) < 1e-6);
    // A sign is free to turn on its post, so only two cars keep the whole of it.
    if (!sign) assert.ok(Math.abs(spin(A) + spin(B) - turning) < 1e-5 * (1 + Math.abs(turning)));
    for (const [x, y] of contact.points) {
      const vx = B.vx - B.w * (y - B.y) - A.vx + A.w * (y - A.y), vy = B.vy + B.w * (x - B.x) - A.vy - A.w * (x - A.x);
      assert.ok(vx * contact.nx + vy * contact.ny > -0.5);
    }
    assert.ok(impulse.folded >= 0 && impulse.folded <= before);
  }
  assert.ok(contacts > 3000, `${contacts} contacts`);
});

test('a square hit stops a car straight; an offset one spins it', () => {
  const square = crash([{ s: 100, u: 20 }, { s: 110, u: 20, psi: Math.PI }], 20).cars;
  for (const car of square) assert.ok(Math.abs(car.r) < 0.05 && Math.abs(car.u) < 3, `u ${car.u.toFixed(1)}, r ${car.r.toFixed(2)}`);
  const offset = crash([{ s: 100, u: 20 }, { s: 110, d: 1.1, u: 20, psi: Math.PI }], 9).cars;
  // Struck on their right front corners, both turn to the right.
  for (const car of offset) assert.ok(car.r > 1, `r ${car.r.toFixed(2)}`);
});

test('cars that meet head-on at speed meet nose to nose, however far one step carries them', () => {
  for (const speed of [30, 45, 60]) {
    const { cars, hit } = crash([{ s: 100, u: speed }, { s: 130, d: 1.3, u: speed, psi: Math.PI }], 20);
    assert.ok(hit.length >= 2 && hit[0]!.strength > speed * 0.6, `${speed} m/s: ${hit[0]?.strength.toFixed(1)}`);
    for (const car of cars) { assert.equal(car.status, DriveStatus.Wrecked); assert.ok(Math.max(...crushOf(car, Face.Front)) > 0.5 && Math.max(...crushOf(car, Face.Left)) < 0.1); }
  }
});

test('crush follows the energy, the width and the place of the hit, and adds up over repeated hits', () => {
  const depth = (energy: number, width = 1.62, crush = [...WHOLE]) => { crushBody(crush, HL, HW, { ix: -1, iy: 0, x: HL, y: 0, width, energy }); return crush; };
  // Half a metre in a 56 km/h barrier test, all of the car's energy folded into the nose.
  const barrier = depth(0.5 * 1050 * 15.6 * 15.6)[1]!;
  assert.ok(barrier > 0.4 && barrier < 0.55, `${barrier.toFixed(2)} m`);
  assert.ok(depth(60_000)[1]! > depth(30_000)[1]!);
  assert.ok(depth(30_000, 0.4)[1]! > depth(30_000)[1]!, 'a post goes in deeper than a wall');
  assert.deepEqual(depth(30_000, 0.4).map(value => value > 0), WHOLE.map((_, i) => i === 1), 'and only where it struck');
  const twice = depth(30_000, 1.62, depth(30_000)), once = depth(60_000);
  assert.ok(Math.abs(twice[1]! - once[1]!) < 1e-9, 'two hits fold it as far as one with their energy');
  const worst = [...WHOLE], left = crushBody(worst, HL, HW, { ix: -1, iy: 0, x: HL, y: 0, width: 1.62, energy: 5e6 });
  assert.ok(worst[1]! <= 0.62 && left.excess > 4e6, 'what the crumple zone cannot take reaches the cabin');
});

test('dents land on the side that was hit, and light contact leaves none', () => {
  const rear = crash([{ s: 100, u: 30 }, { s: 106, u: 10 }, parked], 20).cars;
  assert.ok(Math.min(...crushOf(rear[0]!, Face.Front)) > 0.1 && Math.min(...crushOf(rear[1]!, Face.Rear)) > 0.1);
  assert.ok(Math.max(...crushOf(rear[1]!, Face.Front)) === 0);
  // The second car stands across the road pointing left, so its left side faces the one coming up behind it.
  const side = crash([{ s: 100, u: 20 }, { s: 108, u: 0, psi: -Math.PI / 2 }, parked], 30).cars[1]!;
  assert.ok(crushOf(side, Face.Left)[1]! > 0.15, 'the door is pushed in');
  assert.equal(Math.max(...crushOf(side, Face.Front), ...crushOf(side, Face.Rear), ...crushOf(side, Face.Right)), 0);
  const corner = crash([{ s: 100, u: 24 }, { s: 110, d: 1.0, u: 4 }, parked], 30).cars[0]!;
  assert.ok(crushOf(corner, Face.Front)[2]! > 0.1 && crushOf(corner, Face.Front)[0]! === 0, 'only the right of the nose');
  const nudge = crash([{ s: 100, u: 14 }, { s: 105, u: 10 }, parked], 60).cars;
  for (const car of nudge) { assert.ok(car.body!.crush.every(value => value === 0)); assert.equal(car.detached, 0); assert.equal(car.damage.total, 0); }
});

test('a crushed car is shorter, so it meets the next thing later', () => {
  const nose = (crush: readonly number[]) => Math.max(...carOutline(HL, HW, crush).points.map(([x]) => x));
  const crush = [...WHOLE]; crush[0] = crush[1] = crush[2] = 0.4;
  assert.ok(Math.abs(nose(WHOLE) - HL) < 1e-12 && Math.abs(nose(crush) - (HL - 0.4)) < 1e-12);
  const ahead = (own: readonly number[]) => findContact(rigid(0, 0, 0, 10, 0, 0, own), rigid(3.7, 0, 0, 0, 0), 1 / 120);
  assert.ok(ahead(WHOLE)); assert.equal(ahead(crush), null);
});

test('a hit works on the parts beside it: mounts loosen, then let go', () => {
  const body = newBody();
  loadParts(body, 20, HL, -0.6, -1, 0, HUBS);
  assert.ok(body.wear[bit('headlight-left')]! > 1.5 * body.wear[bit('headlight-right')]!);
  assert.ok(body.wear[bit('front-bumper')]! > 10 * body.wear[bit('rear-bumper')]!);
  assert.ok(body.bent[0]! > body.bent[1]! && body.bent[1]! > body.bent[3]!);
  const door = newBody(); loadParts(door, 20, 0, HW, 0, -1, HUBS);
  assert.ok(door.wear[bit('door-right')]! > 0.3 && door.wear[bit('door-right')]! > 5 * door.wear[bit('door-left')]!);
  const worn = newBody(); worn.wear[bit('hood')] = LOOSE; worn.wear[bit('trunk')] = 1; worn.wear[bit('rear-plate')] = LOOSE - 0.01;
  assert.deepEqual(settleParts(worn, 0), { loosened: 2 ** bit('hood'), broken: 2 ** bit('trunk') });
  assert.ok(has(worn.loose, 'hood') && !has(worn.loose, 'trunk'));
  assert.deepEqual(settleParts(worn, 2 ** bit('trunk')), { loosened: 0, broken: 0 }, 'each is reported once');
});

test('a loose panel is torn off by the air at speed and stays on a parked car', () => {
  const blow = (speed: number, seconds: number) => {
    const body = newBody(); body.wear[bit('hood')] = 0.6; settleParts(body, 0);
    for (let t = 0; t < seconds * 30; t++) { wearParts(body, speed, 0, 1 / 30); if (settleParts(body, 0).broken) return t / 30; }
    return Infinity;
  };
  assert.equal(blow(0, 60), Infinity);
  assert.ok(blow(60, 60) < blow(40, 60) && blow(40, 60) < 5 && blow(20, 60) > 4);
  // In a race: a shunt works the bonnet loose, then the air takes it. Each is reported once.
  const race = crash([{ s: 100, u: 36 }, { s: 106, u: 22 }], 0).race, car = race.cars[0]!;
  car.body!.wear[bit('hood')] = LOOSE - 0.01;
  const seen: string[] = [];
  for (let t = 0; t < 400 && !has(car.detached, 'hood'); t++) { race.step([CONTROL.throttle, 0]); for (const event of race.events) if (event.slot === 0 && event.other === bit('hood')) seen.push(event.kind); }
  assert.deepEqual(seen, ['loose', 'part']); assert.ok(has(car.detached, 'hood') && !has(car.body!.loose, 'hood'));
});

test('a holed radiator weakens the engine over half a minute; bent suspension pulls the car to that side', () => {
  const sound = { damage: { front: 0, rear: 0, left: 0, right: 0, total: 0 }, detached: 0, body: newBody() };
  assert.deepEqual(carEffects(sound), { power: 1, grip: 1, rearGrip: 1, drag: 1, pull: 0 });
  const holed = { ...sound, body: newBody() }; holed.body.crush[Face.Front + 1] = 0.4;
  assert.equal(carEffects(holed).power, 1, 'not at once');
  for (let t = 0; t < 300; t++) wearParts(holed.body, 30, 0, 1 / 30);
  const some = carEffects(holed).power; assert.ok(some < 1 && some > 0.9);
  for (let t = 0; t < 1200; t++) wearParts(holed.body, 30, 0, 1 / 30);
  assert.equal(holed.body.coolant, 0); assert.ok(Math.abs(carEffects(holed).power - 0.85) < 1e-12);
  const bent = { ...sound, body: newBody() }; bent.body.bent = [0, 0.8, 0, 0];
  assert.ok(carEffects(bent).pull > 0 && carEffects(bent).grip < 1); bent.body.bent = [0.8, 0, 0, 0]; assert.ok(carEffects(bent).pull < 0);
  // The worst car drives no worse than version 1's worst.
  const damage = { front: 100, rear: 100, left: 100, right: 100, total: 100 }, all = 2 ** CAR_PARTS.length - 1;
  const worst = carEffects({ damage, detached: all, body: { ...newBody(), bent: [1, 1, 1, 1], coolant: 0 } }), before = damageEffects(damage, all);
  for (const key of ['power', 'grip', 'rearGrip'] as const) assert.ok(worst[key] >= before[key] - 1e-12, key);
  assert.ok(worst.drag <= before.drag + 1e-12);
  assert.deepEqual(carEffects({ damage, detached: all }), before, 'version 1 cars keep their own effects');
});

test('a sign struck off-centre turns the car; the hit events carry the change of velocity', () => {
  const sign: DriveProp = { kind: 'planter', s: 110, d: 0.8, halfLength: 0.4, halfWidth: 0.4 };
  const { cars, race } = crash([{ s: 100, u: 25 }, parked], 14, { props: [sign] });
  assert.equal(race.broken, 1); assert.ok(cars[0]!.r > 0.02 || cars[0]!.psi > 0.005, 'toward the side that was held back');
  const { hit } = crash([{ s: 100, u: 30 }, { s: 106, u: 10 }, parked], 20), [first, second] = hit;
  assert.ok(first!.vs < -5 && second!.vs > 5 && Math.abs(first!.vs + second!.vs) < 1e-9, 'equal cars, equal and opposite');
  assert.ok(Math.abs(Math.hypot(first!.vs, first!.vd) - first!.strength) < 1e-9);
});

test('crash state survives a snapshot, and version 1 carries none of it', () => {
  const { race } = crash([{ s: 100, u: 30 }, { s: 106, d: 0.6, u: 6 }], 14), saved = race.snapshot();
  const run = () => { for (let t = 0; t < 90; t++) race.step([CONTROL.throttle | (t % 20 < 6 ? CONTROL.left : 0), CONTROL.throttle]); return race.snapshot(); };
  const ahead = run(); race.restore(saved);
  assert.deepEqual(run(), ahead); assert.ok(saved.cars[0]!.body!.crush.some(value => value > 0));
  const old = crash([{ s: 100, u: 30 }, { s: 106, d: 0.6, u: 6 }], 14, { version: 1 });
  assert.equal(old.race.contactVersion, 1); assert.ok(old.cars.every(car => !('body' in car))); assert.ok(old.cars[0]!.damage.total > 0);
  assert.ok(old.hit.every(event => event.kind === 'prop' || event.vs === 0 && event.vd === 0));
});

test('contact version 1 still replays old recordings exactly', () => {
  // Rail, car and prop hits from fixed controls. The digest comes from the model as it was before version 2 existed:
  // if it changes, races recorded with version 1 no longer replay as they were driven.
  const { race } = crash([{ s: 100, u: 30 }, { s: 108, d: 0.7, u: 12 }, { s: 120, d: 4, u: 25 }], 0, { version: 1, props: [{ kind: 'sign', s: 135, d: 4.4, halfLength: 0.2, halfWidth: 0.4 }] });
  let hits = 0;
  for (let t = 0; t < 600; t++) {
    race.step([CONTROL.throttle | (t % 70 < 25 ? CONTROL.left : 0), CONTROL.throttle | (t % 90 < 30 ? CONTROL.right : 0), t % 50 < 40 ? CONTROL.throttle : CONTROL.brake]);
    hits += race.events.length;
  }
  const state = race.cars.map(({ s, d, psi, u, v, r, damage, detached }) => [s, d, psi, u, v, r, damage.front, damage.rear, damage.left, damage.right, damage.total, detached]);
  assert.ok(hits > 20 && race.broken === 1, `${hits} events`);
  assert.equal(createHash('sha256').update(JSON.stringify(state)).digest('hex').slice(0, 16), '452055990d12e636');
});
