import { CAR_PARTS, DAMAGE_LIMIT, countParts, damageEffects, partDetached, type CarDamage, type DamageEffects } from './damage';
import { clamp } from './dmath';
import { CRUSH_STATIONS, Face } from './impact';

/** What a crash does to the parts of a car (contact version 2).
 *
 * Version 1 breaks panels off when their quarter of the car has taken enough damage. Here each panel hangs on its own
 * mounts. A hit loads the mounts near it, in the direction they carry; worn past LOOSE a panel hangs from what is
 * left, and then the air, the verge and the rail work on it until it tears away. Behind the panels, a hit beside a wheel bends
 * its suspension, and a nose pushed back into the radiator lets the coolant out, so the engine weakens over the next
 * half minute rather than at once.
 */
export interface CarBody {
  /** Crush depth (m) at the twelve stations of impact.ts. */
  crush: number[];
  /** Mount wear by CAR_PARTS bit: 0 sound, LOOSE hanging, 1 gone. */
  wear: number[];
  /** Bitmask over CAR_PARTS of panels hanging loose. */
  loose: number;
  /** Bent suspension by wheel (front left, front right, rear left, rear right): 0 straight, 1 as far as it goes. */
  bent: number[];
  /** Coolant left, 1 full. */
  coolant: number;
}
export const LOOSE = 0.55;

export function newBody(): CarBody {
  return { crush: new Array<number>(CRUSH_STATIONS).fill(0), wear: CAR_PARTS.map(() => 0), loose: 0, bent: [0, 0, 0, 0], coolant: 1 };
}
export function copyBody(body: CarBody): CarBody {
  return { crush: [...body.crush], wear: [...body.wear], loose: body.loose, bent: [...body.bent], coolant: body.coolant };
}

/** A panel's place on the car as a rectangle (m; x forward, y right), which way its mounts are weakest, and how fast the
 * air at 40 m/s tears it off once loose (wear a second). Its strength is version 1's threshold for the same panel. */
interface Mount { readonly x: number; readonly y: number; readonly hx: number; readonly hy: number; readonly end: boolean; readonly air: number }
const MOUNTS: readonly Mount[] = [
  { x: 1.95, y: 0, hx: 0, hy: 0.16, end: true, air: 0.16 },
  { x: 1.88, y: 0, hx: 0.08, hy: 0.7, end: true, air: 0.07 },
  { x: 1.75, y: -0.58, hx: 0.1, hy: 0.18, end: true, air: 0.05 },
  { x: 1.75, y: 0.58, hx: 0.1, hy: 0.18, end: true, air: 0.05 },
  { x: 1.25, y: 0, hx: 0.5, hy: 0.55, end: true, air: 0.3 },
  { x: -1.95, y: 0, hx: 0, hy: 0.16, end: true, air: 0.1 },
  { x: -1.88, y: 0, hx: 0.08, hy: 0.7, end: true, air: 0.05 },
  { x: -1.55, y: 0, hx: 0.3, hy: 0.55, end: true, air: 0.08 },
  { x: 0.35, y: -0.84, hx: 0.05, hy: 0.05, end: false, air: 0.05 },
  { x: 0.35, y: 0.84, hx: 0.05, hy: 0.05, end: false, air: 0.05 },
  { x: 0.1, y: -0.8, hx: 0.5, hy: 0, end: false, air: 0.06 },
  { x: 0.1, y: 0.8, hx: 0.5, hy: 0, end: false, air: 0.06 },
];
/** A mount this far from the contact feels half the load (m). */
const SPREAD = 0.45;
/** Damage points beside a wheel that bend its suspension all the way. */
const HUB_STRENGTH = 40, HUB_SIDE = 0.7;
/** Verge and rail wear on a loose panel (a second). */
const SHAKE = 0.1;
/** The radiator sits this far behind the bumper (m); a nose this much further back empties it in RADIATOR_DRAIN seconds. */
const RADIATOR_GAP = 0.12, RADIATOR_DEPTH = 0.4, RADIATOR_DRAIN = 20;

/** How much of a hit at (x, y) reaches a rectangle on the car. */
function near(x: number, y: number, mount: { x: number; y: number; hx: number; hy: number }): number {
  const dx = Math.max(0, Math.abs(x - mount.x) - mount.hx), dy = Math.max(0, Math.abs(y - mount.y) - mount.hy);
  return 1 / (1 + (dx * dx + dy * dy) / (SPREAD * SPREAD));
}

/** Load the mounts and wheels with an impact worth `points` of damage at (x, y), pushing along (ix, iy), all in the car's frame. */
export function loadParts(body: CarBody, points: number, x: number, y: number, ix: number, iy: number, hubs: { readonly front: number; readonly rear: number }): void {
  if (points <= 0) return;
  MOUNTS.forEach((mount, bit) => {
    const along = mount.end ? ix * ix : iy * iy;
    body.wear[bit]! += points * near(x, y, mount) * (0.35 + 0.65 * along) / CAR_PARTS[bit]!.threshold;
  });
  for (let wheel = 0; wheel < 4; wheel++) {
    const hub = { x: wheel < 2 ? hubs.front : -hubs.rear, y: wheel % 2 ? HUB_SIDE : -HUB_SIDE, hx: 0.3, hy: 0.12 };
    // Suspension arms are strong along the car and fold when the wheel is pushed sideways.
    body.bent[wheel] = Math.min(1, body.bent[wheel]! + points * near(x, y, hub) * (0.25 + 0.75 * iy * iy) / HUB_STRENGTH);
  }
}

/** One tick of wear on what hangs loose, and of coolant running out. */
export function wearParts(body: CarBody, speed: number, rough: number, dt: number): void {
  if (body.loose) {
    const air = speed * speed / 1600;
    MOUNTS.forEach((mount, bit) => { if (partDetached(body.loose, bit)) body.wear[bit]! += (mount.air * air + SHAKE * rough) * dt; });
  }
  const pushed = body.crush[Face.Front + 1]! - RADIATOR_GAP;
  if (pushed > 0 && body.coolant > 0) body.coolant = Math.max(0, body.coolant - pushed / RADIATOR_DEPTH / RADIATOR_DRAIN * dt);
}

/** Sort the panels by their wear: which have just come loose, and which have just gone (bitmasks over CAR_PARTS). */
export function settleParts(body: CarBody, detached: number): { loosened: number; broken: number } {
  let loosened = 0, broken = 0;
  body.wear.forEach((wear, bit) => {
    if (wear < LOOSE || partDetached(detached, bit)) return;
    const mask = 2 ** bit, hanging = partDetached(body.loose, bit);
    if (wear >= 1) { broken += mask; if (hanging) body.loose -= mask; }
    else if (!hanging) { loosened += mask; body.loose += mask; }
  });
  return { loosened, broken };
}

/** How the car drives with this damage. The most each effect can cost is version 1's (damage.ts). */
export function carEffects(car: { readonly damage: CarDamage; readonly detached: number; readonly body?: CarBody }): DamageEffects {
  const { damage, detached, body } = car;
  if (!body) return damageEffects(damage, detached);
  const [frontLeft, frontRight, rearLeft, rearRight] = body.bent as [number, number, number, number];
  return {
    // A crushed intake costs power at once; a dry radiator costs the rest as the engine overheats.
    power: 1 - 0.2 * clamp(damage.front / 60, 0, 1) - 0.15 * (1 - body.coolant),
    grip: 1 - 0.12 * clamp((frontLeft + frontRight + rearLeft + rearRight) / 2, 0, 1),
    rearGrip: 1 - 0.12 * clamp((rearLeft + rearRight) / 1.5, 0, 1),
    // A hanging panel catches half the air a missing one lets in.
    drag: 1 + 0.2 * (countParts(detached) + 0.5 * countParts(body.loose)) / CAR_PARTS.length + 0.15 * clamp(damage.total / DAMAGE_LIMIT, 0, 1),
    // The car pulls toward the front wheel that is bent further, and a little with a bent rear axle.
    pull: 0.012 * clamp(frontRight - frontLeft + 0.3 * (rearRight - rearLeft), -1, 1),
  };
}
