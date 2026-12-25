import { clamp } from './dmath';

/** Contact version 2: how two bodies meet, what the hit does to their motion, and how far it crushes them.
 *
 * Version 1 (race.ts) resolves one contact point between two plain boxes with a fixed bounce. Version 2:
 *
 * - gives each car rounded corners, and takes the crushed metal off its outline, so a car with a stove-in nose is shorter;
 * - spreads a square hit over the width of metal that actually meets (two contact points solved together), so only an
 *   offset or angled hit turns the car;
 * - lets the bounce fall with the closing speed: bodywork springs back from a nudge and folds in a crash;
 * - turns the energy the hit takes out of the cars' motion into crush depth, by the linear force–crush law that crash
 *   reconstruction uses (force per metre of width = A + B × depth).
 *
 * Only exact IEEE operations, in a fixed order, so replays re-execute bit for bit (see dmath.ts).
 */
export type ContactVersion = 1 | 2;
export const CONTACT_VERSION: ContactVersion = 2;
export const isContactVersion = (value: unknown): value is ContactVersion => value === 1 || value === 2;

/** Crush depth (m) at twelve stations, three to a face: front and rear left to right (pushed in along the car), then
 * left and right front to rear (pushed in across it). Presentation reads the same array to dent the drawn body. */
export const CRUSH_STATIONS = 12;
export const enum Face { Front = 0, Rear = 3, Left = 6, Right = 9 }

/** One face's structure per metre of width: the force at which it starts to fold (N/m) and its stiffness as it does (N/m²).
 * A 56 km/h square hit on a rigid wall crushes the nose by about half a metre, as a small car's of the period does. */
interface Structure { readonly yield: number; readonly stiffness: number; readonly limit: number }
const STRUCTURE: Readonly<Record<'front' | 'rear' | 'side', Structure>> = {
  front: { yield: 45_000, stiffness: 450_000, limit: 0.62 },
  rear: { yield: 40_000, stiffness: 400_000, limit: 0.62 },
  side: { yield: 25_000, stiffness: 500_000, limit: 0.32 },
};
const structure = (face: Face): Structure => face === Face.Front ? STRUCTURE.front : face === Face.Rear ? STRUCTURE.rear : STRUCTURE.side;

/** Bounce at a crawl, and the closing speed (m/s) at which half of it is left. Resting contact does not bounce. */
export interface Surface { readonly bounce: number; readonly fold: number; readonly friction: number }
export const CAR_SURFACE: Surface = { bounce: 0.36, fold: 10, friction: 0.38 };
export const RAIL_SURFACE: Surface = { bounce: 0.28, fold: 10, friction: 0.26 };
export const PROP_SURFACE: Surface = { bounce: 0.18, fold: 12, friction: 0.3 };
const RESTING = 1.5;
export function restitution(surface: Surface, closing: number): number {
  return closing < RESTING ? 0 : surface.bounce / (1 + closing / surface.fold);
}
/** A guard rail bends too: the share of the folding the car does. A sign's post is stiffer than the panel it hits. */
export const RAIL_CRUSH_SHARE = 0.6, PROP_CRUSH_SHARE = 0.7;
/** So a rail hit hurts the car as a slower one on a rigid wall would, one that folds it as far: by the root of that share. */
export const RAIL_SEVERITY = Math.sqrt(RAIL_CRUSH_SHARE);

/** A body as the contact solver sees it: pose, velocity, inverse mass and inertia (0 for an immovable one), outline. */
export interface Rigid {
  x: number; y: number; readonly c: number; readonly s: number;
  vx: number; vy: number; w: number;
  readonly im: number; readonly ii: number;
  readonly outline: Outline;
}
/** Outline points in the body's frame (x forward, y right) and the facing of its cut corners. */
export interface Outline { readonly points: readonly (readonly [number, number])[]; readonly bevel: readonly [number, number] | null }

/** The corners are rounded off by this much along and across the car. */
const CORNER_LENGTH = 0.22, CORNER_WIDTH = 0.14;
const BEVEL_NORM = Math.sqrt(CORNER_LENGTH * CORNER_LENGTH + CORNER_WIDTH * CORNER_WIDTH);
const BEVEL = [CORNER_WIDTH / BEVEL_NORM, CORNER_LENGTH / BEVEL_NORM] as const;

export function carOutline(halfLength: number, halfWidth: number, crush: readonly number[]): Outline {
  const at = (station: number) => crush[station]!, third = halfWidth / 3, waist = halfLength / 3;
  const points: (readonly [number, number])[] = [];
  for (const [end, face, wing] of [[1, Face.Front, 0], [-1, Face.Rear, 2]] as const) {
    for (const [side, station, flank] of [[-1, 0, Face.Left], [1, 2, Face.Right]] as const) {
      const x = halfLength - at(face + station);
      points.push([end * x, side * (halfWidth - CORNER_WIDTH)], [end * (x - CORNER_LENGTH), side * (halfWidth - at(flank + wing))]);
      points.push([end * (halfLength - at(face + 1)), side * third]);
    }
  }
  for (const [side, face] of [[-1, Face.Left], [1, Face.Right]] as const) for (const x of [waist, -waist]) points.push([x, side * (halfWidth - at(face + 1))]);
  return { points, bevel: BEVEL };
}
export function boxOutline(halfLength: number, halfWidth: number): Outline {
  return { points: [[halfLength, -halfWidth], [halfLength, halfWidth], [-halfLength, -halfWidth], [-halfLength, halfWidth]], bevel: null };
}

/** Where two bodies touch: the unit normal from A to B, how deep they overlap, and the ends of the touching width. */
export interface Contact { readonly nx: number; readonly ny: number; readonly depth: number; readonly points: readonly (readonly [number, number])[]; readonly width: number }

/** Furthest reach of an outline along a direction. */
function reach(body: Rigid, nx: number, ny: number): number {
  // The direction in the body's frame, so each point costs one product pair.
  const lx = nx * body.c + ny * body.s, ly = -nx * body.s + ny * body.c;
  let far = -Infinity;
  for (const [px, py] of body.outline.points) { const d = px * lx + py * ly; if (d > far) far = d; }
  return far;
}
/** The part of an outline within `slack` of its furthest reach along n, as an interval along the tangent (−ny, nx). */
function facing(body: Rigid, nx: number, ny: number, slack: number): [number, number] {
  const lx = nx * body.c + ny * body.s, ly = -nx * body.s + ny * body.c, far = reach(body, nx, ny);
  const centre = -body.x * ny + body.y * nx;
  let low = Infinity, high = -Infinity;
  for (const [px, py] of body.outline.points) {
    if (px * lx + py * ly < far - slack) continue;
    const along = centre - px * ly + py * lx;
    if (along < low) low = along;
    if (along > high) high = along;
  }
  return [low, high];
}

/** How far from flush two faces may be and still meet along their width: a harder hit squashes them together. */
const flush = (closing: number) => 0.05 + 0.006 * clamp(closing, 0, 25);

/** Separating-axis test over both cars' faces and cut corners. `dt` is the step that brought them together. */
export function findContact(A: Rigid, B: Rigid, dt: number): Contact | null {
  const dx = B.x - A.x, dy = B.y - A.y, rvx = B.vx - A.vx, rvy = B.vy - A.vy;
  let bestDepth = Infinity, bestX = 0, bestY = 0, soonest = Infinity, soonX = 0, soonY = 0, soonDepth = 0;
  const axis = (x: number, y: number): boolean => {
    const distance = dx * x + dy * y;
    if (distance < 0) { x = -x; y = -y; }
    const depth = reach(A, x, y) + reach(B, -x, -y) - Math.abs(distance);
    if (depth <= 0) return false;
    if (depth < bestDepth) { bestDepth = depth; bestX = x; bestY = y; }
    // At speed the shallowest overlap can be the wrong face: two cars meeting nose to nose at 200 km/h sink half a metre
    // into each other in one step, further than a small offset overlaps their sides. An axis they could only have
    // closed on during this step is the one they met on.
    const closing = -(rvx * x + rvy * y);
    if (closing > RESTING && depth <= 1.5 * closing * dt && depth / closing < soonest) { soonest = depth / closing; soonX = x; soonY = y; soonDepth = depth; }
    return true;
  };
  for (const body of [A, B]) {
    if (!axis(body.c, body.s) || !axis(-body.s, body.c)) return null;
    const bevel = body.outline.bevel;
    if (bevel && (!axis(bevel[0] * body.c - bevel[1] * body.s, bevel[0] * body.s + bevel[1] * body.c)
      || !axis(bevel[0] * body.c + bevel[1] * body.s, bevel[0] * body.s - bevel[1] * body.c))) return null;
  }
  const met = soonest < Infinity, nx = met ? soonX : bestX, ny = met ? soonY : bestY, depth = met ? soonDepth : bestDepth;
  const slack = flush(-(rvx * nx + rvy * ny));
  const a = facing(A, nx, ny, slack), b = facing(B, -nx, -ny, slack);
  // The second interval runs along the opposite tangent.
  const low = Math.max(a[0], -b[1]), high = Math.min(a[1], -b[0]);
  const level = A.x * nx + A.y * ny + reach(A, nx, ny) - depth / 2;
  const point = (along: number) => [level * nx - along * ny, level * ny + along * nx] as const;
  if (high - low < 0.05) return { nx, ny, depth, points: [point((low + high) / 2)], width: 0 };
  return { nx, ny, depth, points: [point(low), point(high)], width: high - low };
}

export interface Impulse {
  /** Total impulse on B (N·s); A takes the opposite. */
  readonly x: number; readonly y: number;
  /** Closing speed at the contact before the hit (m/s), and sliding speed along it after. */
  readonly closing: number; readonly sliding: number;
  /** Impulse along the normal alone (N·s). */
  readonly normal: number;
  /** Energy that went into folding metal (J): the work of the normal impulse, exactly, without friction's share. */
  readonly folded: number;
  /** Where the impulse acted, weighted between the contact points. */
  readonly px: number; readonly py: number;
}

const ITERATIONS = 12;
const motion = (body: Rigid) => (body.im ? (body.vx * body.vx + body.vy * body.vy) / body.im : 0) + (body.ii ? body.w * body.w / body.ii : 0);
/** Exchange impulses at every contact point together: no point may keep closing, bounce comes from each point's own
 * closing speed, and friction stops the slide or reaches its Coulomb limit. Null when they are already parting. */
export function resolveContact(A: Rigid, B: Rigid, contact: Contact, surface: Surface): Impulse | null {
  const before = motion(A) + motion(B), was = [A, B].map(({ vx, vy, w }) => ({ vx, vy, w }));
  // Bounce and friction set point by point can hand back more than a sliding, spinning pair brought. Such a hit does
  // not bounce, and if friction alone still would, it slides: without either, a contact can only take energy out.
  for (const limited of [surface, { ...surface, bounce: 0 }, { ...surface, bounce: 0, friction: 0 }]) {
    const impulse = exchange(A, B, contact, limited);
    if (!impulse || motion(A) + motion(B) <= before) return impulse;
    Object.assign(A, was[0]); Object.assign(B, was[1]);
  }
  return null;
}

function exchange(A: Rigid, B: Rigid, contact: Contact, surface: Surface): Impulse | null {
  const { nx, ny } = contact, tx = -ny, ty = nx;
  const count = contact.points.length;
  const points = contact.points.map(([px, py]) => {
    const ax = px - A.x, ay = py - A.y, bx = px - B.x, by = py - B.y;
    const an = ax * ny - ay * nx, bn = bx * ny - by * nx, at = ax * ty - ay * tx, bt = bx * ty - by * tx;
    const vx = B.vx - B.w * by - A.vx + A.w * ay, vy = B.vy + B.w * bx - A.vy - A.w * ax;
    return { ax, ay, bx, by, normal: 1 / (A.im + B.im + an * an * A.ii + bn * bn * B.ii), tangent: 1 / (A.im + B.im + at * at * A.ii + bt * bt * B.ii),
      vn: vx * nx + vy * ny, vt: vx * tx + vy * ty, target: 0, jn: 0, jt: 0 };
  });
  let closing = 0;
  for (const p of points) closing = Math.max(closing, -p.vn);
  if (closing <= 0) return null;
  for (const p of points) p.target = p.vn < 0 ? -p.vn * restitution(surface, -p.vn) : 0;
  const push = (p: typeof points[number], jx: number, jy: number) => {
    A.vx -= jx * A.im; A.vy -= jy * A.im; A.w -= (p.ax * jy - p.ay * jx) * A.ii;
    B.vx += jx * B.im; B.vy += jy * B.im; B.w += (p.bx * jy - p.by * jx) * B.ii;
  };
  const speed = (p: typeof points[number], x: number, y: number) =>
    (B.vx - B.w * p.by - A.vx + A.w * p.ay) * x + (B.vy + B.w * p.bx - A.vy - A.w * p.ax) * y;
  // One point is exact after its normal and one friction pass; two share the load by iteration.
  for (let i = 0; i < (count === 1 ? 3 : ITERATIONS); i++) for (const p of points) {
    const jn = Math.max(0, p.jn + (p.target - speed(p, nx, ny)) * p.normal);
    push(p, (jn - p.jn) * nx, (jn - p.jn) * ny); p.jn = jn;
    const cone = surface.friction * jn, jt = clamp(p.jt - speed(p, tx, ty) * p.tangent, -cone, cone);
    push(p, (jt - p.jt) * tx, (jt - p.jt) * ty); p.jt = jt;
  }
  let x = 0, y = 0, normal = 0, folded = 0, sliding = 0, px = 0, py = 0;
  points.forEach((p, i) => {
    const vn = speed(p, nx, ny), vt = speed(p, tx, ty);
    x += p.jn * nx + p.jt * tx; y += p.jn * ny + p.jt * ty; normal += p.jn;
    // A set of simultaneous impulses changes the kinetic energy by exactly each one times the mean of its point's
    // velocity before and after.
    folded -= p.jn * (p.vn + vn) / 2;
    sliding = Math.max(sliding, Math.abs(vt));
    px += contact.points[i]![0] * p.jn; py += contact.points[i]![1] * p.jn;
  });
  if (normal <= 0) return null;
  return { x, y, closing, sliding, normal, folded: Math.max(0, folded), px: px / normal, py: py / normal };
}

/** A narrow object still loads this much of a panel (m). */
const NARROWEST = 0.3;
export interface CrushHit {
  /** Unit direction the metal is pushed, in the car's frame (x forward, y right). */
  readonly ix: number; readonly iy: number;
  /** Contact centre in the car's frame, and the width in contact. */
  readonly x: number; readonly y: number; readonly width: number;
  /** Folding energy this car absorbs (J). */
  readonly energy: number;
}

/** The face each part of a push works on. */
const facesOf = (ix: number, iy: number): readonly (readonly [Face, number])[] =>
  [[ix < 0 ? Face.Front : Face.Rear, ix * ix], [iy > 0 ? Face.Left : Face.Right, iy * iy]];

/** How easily the side of a car facing this push folds (m²/N): two cars share the energy of a hit in this proportion,
 * because both feel the same force. */
export function compliance(ix: number, iy: number): number {
  let sum = 0;
  for (const [face, share] of facesOf(ix, iy)) sum += share / structure(face).stiffness;
  return sum;
}

/** Fold the metal: each station's depth grows until its structure has absorbed its share of the energy. Repeated hits add
 * up, each needing more energy than the last for the same depth. Returns the deepest gain (m), and the energy left once
 * a station has folded as far as it goes (J): that reaches the cabin. */
export function crushBody(crush: number[], halfLength: number, halfWidth: number, hit: CrushHit): { gained: number; excess: number } {
  let gained = 0, excess = 0;
  for (const [face, share] of facesOf(hit.ix, hit.iy)) {
    if (share < 0.02) continue;
    const { yield: strength, stiffness, limit } = structure(face), across = face === Face.Front || face === Face.Rear;
    const half = across ? halfWidth : halfLength, panel = half * 2 / 3;
    // Stations run left to right on the ends, front to rear on the sides.
    const width = clamp(hit.width, NARROWEST, half * 2), centre = clamp(across ? hit.y : -hit.x, width / 2 - half, half - width / 2);
    for (let i = 0; i < 3; i++) {
      const from = -half + i * panel, overlap = Math.min(from + panel, centre + width / 2) - Math.max(from, centre - width / 2);
      if (overlap <= 0) continue;
      const depth = crush[face + i]!, energy = hit.energy * share * overlap / width / panel;
      const spent = strength * depth + stiffness * depth * depth / 2 + energy;
      const next = Math.min(limit, (Math.sqrt(strength * strength + 2 * stiffness * spent) - strength) / stiffness);
      excess += Math.max(0, spent - strength * limit - stiffness * limit * limit / 2) * panel;
      if (next > depth) { crush[face + i] = next; gained = Math.max(gained, next - depth); }
    }
  }
  return { gained, excess };
}
/** Folding energy past the end of the crumple zone that costs one point of damage (J). */
export const CABIN_STRENGTH = 6_000;
