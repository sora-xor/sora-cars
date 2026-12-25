import * as THREE from 'three';
import type { CityBuffers } from './city-buffers';
import type { ShopChunk } from './mise';
import type { PeriodLot } from './layout';
import type { SignPools } from './signs';

/** Shared city materials; every chunk merges each into one mesh. `tsuiji`: a temple's plastered earthen wall (築地塀), the
 * floodlit plaster with leaf shade over it in a late-day route's golden hours (materials.ts). `leaf`: fallen maple
 * leaves, each a square whose maple outline the material cuts (its corners carry the leaf's own coordinates). `shop`:
 * painted street-level shop fronts (shop-tiles.ts): the current print is the tile's atlas rectangle, the current colour
 * its light (red: the seed that decides when it is lit, as a window's; green: its light's level; blue: how far it is warmed).
 * `pool`: a lit front's light on the pavement (shop-light.ts); its print's u is the face's place along the pool (the ends' fade). */
export type CityMaterialKey = 'wall' | 'stone' | 'roof' | 'metal' | 'glass' | 'sign' | 'lamp' | 'water' | 'ground' | 'floodlit' | 'neon' | 'flag' | 'awning'
  | 'shop' | 'pool' | 'tsuiji' | 'leaf' | 'painted' | 'flower' | 'ajisai' | 'granite' | 'steam' | 'forecourt';
/** World-scale texture size per material; glass and print use their own UVs. */
const SURFACE_METRES: Partial<Record<CityMaterialKey, number>> = { wall: 3, stone: 2, roof: 2, metal: 1.5, water: 6, ground: 4, floodlit: 3, tsuiji: 3 };
export type Vec3 = readonly [number, number, number];
/** Upward faces of these materials gather lying snow when a course snows. */
const SNOWY: ReadonlySet<CityMaterialKey> = new Set(['wall', 'stone', 'roof', 'metal', 'ground', 'floodlit', 'tsuiji']);
const SNOW = new THREE.Color('#e6eaf4');
/**
 * Round 27 (CITY, third pass), the real picture's builds only: a lot's own paint for its walls (buildings.ts realPaint):
 * given a wall face's colour (linear), finish and whether it faces the street (or the back) rather than along it, it
 * writes the colour to build into `out` and returns the finish.
 */
export interface RealWallPaint { wall(r: number, g: number, b: number, pattern: number, front: boolean, out: number[]): number }
const PAINTED = [0, 0, 0];
/**
 * Lit-window classes (materials.ts): residential, office, shop, never lit, dim ground-floor lobbies, and the
 * blazing halls of pachinko parlours and stations (lit flat, with no room behind the glass).
 */
/** Floats per wall lamp (CityMeshBuilder.wallLamp): x, y, z (world), level, the lot's place along the course. */
export const WALL_LAMP_STRIDE = 5;
export const WINDOW_KIND = { home: 0, office: 1, shop: 2, dark: 3, lobby: 4, hall: 5 } as const;
/** Round 27 (CITY), the real picture: added to a pane's kind where it sits flush in its wall (a flank's grid, a distant
 * row's punched windows: no reveals built), so the real glass draws the opening's depth itself (real/city.ts). */
export const REAL_FLUSH_PANE = 8;
/** Round 27 (CITY), the real picture: added to a pane's kind where paper screens (障子) stand behind its glass (an inn's,
 * a town house's upper rooms): the real glass draws them, glowing when the room is lit. */
export const REAL_SHOJI_PANE = 16;
/** Round 27 (CITY, fourth pass), the real picture: a paper-screened pane's house mood, in multiples of this over its kind
 * (CityMeshBuilder.shojiMood): 0 its rooms lit toward dusk, 1 a dark house (a lamp in one room in six), 2 lit with a
 * figure's shadow on some screens. */
export const REAL_HOUSE_MOOD = 32;
/**
 * A hall's glazing carries its own size to the glass shader in the fraction of its kind (under a half, so every test
 * of the kind still holds): how many bays about 1.15 m wide its mullions divide it into (1-40) and its height in half
 * metres (1-30), so the shader can draw the frame, the strip lights and the people inside at their true size. A pane
 * with no size (0) is lit flat.
 */
export const HALL_BAY = 1.15;
export function hallGlazing(width: number, height: number): number {
  const bays = Math.min(40, Math.max(1, Math.round(width / HALL_BAY))), tall = Math.min(30, Math.max(1, Math.round(height * 2)));
  return (bays + 64 * tall) / 4096;
}
/** A hall whose builder models its own frame and fittings (the petrol stand's kiosk): lit flat, with no size packed. */
export const HALL_PLAIN = WINDOW_KIND.hall + 1 / 16384;
/** A round lamp (a globe, a lantern, a drum): its light deepens toward its limb (materials.ts). Rides in a steady
 * lamp's unused phase. */
export const ROUND_LAMP = 2;
/** Flat prints and wrapped prints on the same draw as the rest of the lighting. Each has a
 * unit interval of negative V with one unused unit between prints (materials.ts). */
export const PAPER_LIGHT = { chochin: 1, shoji: 2, andon: 3, fanlight: 4 } as const;
// The next negative UV interval is the seated guests' cutout sheet.
export const GUEST_PRINT = 10;

const FACE_UV = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;

class Stream {
  /** Round 27 (fourth pass): opened by the real picture's street kit (CityMeshBuilder.kit), not yet by the build itself. */
  kitBorn = false;
  // The sign records winding and the magnitude is the number of corners.
  readonly faceSizes: number[] = [];
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  /** Optional overrides for curved quads, packed as a float offset and four normals. */
  smooth?: number[];
  readonly uvs: number[] = [];
  readonly colors: number[] = [];
  readonly windows: number[] = [];
  readonly patterns: number[] = [];
  /** Runs of paper shades in the lamp batch, as first vertex, end, shop stamp. */
  shades?: number[];
  /** Wall corners only (round 23): four floats a corner, the lit opening a wall face glows with (CityMeshBuilder.spill). */
  readonly spills: number[] = [];
}
/**
 * A lit opening whose light the wall faces built meanwhile take (round 23, world-gi.ts): its seed and WINDOW_KIND, its
 * rectangle on the facade (local x and y) and how far its spill reaches on each side (m; a face inside the rectangle,
 * a reveal or a sill, takes it in full).
 */
export interface WallSpill { readonly seed: number; readonly kind: number; readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number;
  readonly left: number; readonly right: number; readonly down: number; readonly up: number }
/** Window light reaches this far over its own wall (metres). Setting the reach rebuilds the city's chunks. */
export const wallSpillReach = { value: .6 };
/** A corner's place in a spill on a side with no reach: far outside it. */
const NO_REACH = 1e3;
/**
 * A wall corner's place in an opening's spill, along and up the wall: 0 at the opening's edge (and inside it), 1 at
 * the reach, and on beyond it in the same measure (not clamped: a face that runs past the reach then interpolates the
 * true distance, and the shader ends the light at 1).
 */
export function spillReach(spill: WallSpill, x: number, y: number): readonly [number, number] {
  const part = (before: number, after: number, reachBefore: number, reachAfter: number) =>
    before > 0 ? (reachBefore > 0 ? before / reachBefore : NO_REACH) : after > 0 ? (reachAfter > 0 ? after / reachAfter : NO_REACH) : 0;
  return [part(spill.x0 - x, x - spill.x1, spill.left, spill.right), part(spill.y0 - y, y - spill.y1, spill.down, spill.up)];
}
/**
 * Wall finishes the wall shader draws as joints (materials.ts): plain, tile
 * (二丁掛け), brick, vertical seams or boards, cladding panels, mosaic tile,
 * horizontal siding, painted iron sheet.
 */
export const WALL_PATTERN = { plain: 0, tile: 1, brick: 2, seams: 3, panels: 4, mosaic: 5, siding: 6,
  /** Painted corrugated iron: the seams' ribs, plus lap lines and rust (its fraction marks it; the shader rounds it to seams). */
  sheet: 3.25 } as const;
/** Round 27 (CITY, third pass), the real picture's builds only: a cloth hung in a doorway (a noren), plain to the finish (the
 * shader rounds it to plain), its negative fraction marking it to glow with the shop's light behind it toward night. */
export const REAL_CLOTH_PATTERN = -.25;
/** A rolling door keeps sheet metal's finish with horizontal interlocking slats. */
export const REAL_SHUTTER_PATTERN = 3.375;
/** Signed distances from the centre of one stained rail in local metres.
 * A negative offset keeps the case separate from both ordinary frame UVs
 * and the positive pole anchors used by the hairpin mirrors. */
export const CEDAR_BIAS = 1024;

/**
 * Building-local primitives written straight into per-material vertex streams.
 * Local axes: +X along the frontage, +Y up, +Z into the lot; the facade is the
 * z = 0 plane and faces -Z. One frame (lot origin and yaw) is current at a time;
 * output positions are relative to the chunk origin to keep float precision.
 */
export class CityMeshBuilder {
  private readonly streams = new Map<CityMaterialKey, Stream>();
  private ox = 0; private oy = 0; private oz = 0; private c = 1; private s = 0;
  /** Current vertex colour (linear working space). */
  readonly colour = new THREE.Color();
  /** Optional common anchor for a metal fixture in the untextured metal batch. */
  metalAnchor: readonly [number, number] | null = null;
  measureTimber = false;
  /** Current glass window: seed in [0, 1) and WINDOW_KIND. */
  window: [number, number] = [0, WINDOW_KIND.dark];
  /** Round 27, the real picture's builds only: the glass built meanwhile sits flush in its wall (REAL_FLUSH_PANE). */
  flush = false;
  /** Round 27, the real picture's builds only: paper screens stand behind the glass built meanwhile (REAL_SHOJI_PANE). */
  shoji = false;
  /** Round 27 (fourth pass), the real picture's builds only: the house mood of the paper screens built meanwhile (REAL_HOUSE_MOOD). */
  shojiMood = 0;
  /** Current wall finish (WALL_PATTERN), drawn on wall faces. */
  pattern: number = WALL_PATTERN.plain;
  /** While set, a granite face is rough rock, not a cut block: it takes the inside of one stone, so no picture draws a joint at its edges. */
  uncut = false;
  /** Round 27 (CITY, third pass), the real picture's builds only: the current lot's wall paint, or null (as built). */
  paint: RealWallPaint | null = null;
  /** The lit opening the wall faces built meanwhile glow with (round 23), or null: an ordinary wall. */
  spill: WallSpill | null = null;
  /** Round 26, the real picture: a wall corner below its opening carries its place in the spill negated, so the real wall
   * finds the face under a sill (its grime streaks); the spill's light reads only the length. */
  spillBelow = false;
  /** Round 26, the real picture: the street plan's range of blocks' late shares (window-suites.ts LATE_FLOOR), or null:
   * the upper rooms lit as before. */
  lateRooms: readonly [number, number] | null = null;
  /** Current print rectangle in the sign atlas (u0, v0, u1, v1). */
  print: [number, number, number, number] = [0, 0, 1, 1];
  /** GFX-CITY-2: a pool piece's corners' metres from the facade, given as their v in place of the print's (shop-light.ts); null: the print's. */
  poolMetres: readonly [number, number, number, number] | null = null;
  /** Lying snow (0-1) on upward faces: roofs, slabs, awnings, sills and parked cars. */
  snow = 0;
  /** The street's own shop-sign pools; null keeps the whole original atlas. */
  signs: SignPools | null = null;
  /** Lamp animation written into a lamp face's UVs: phase (0-1) and mode (0 steady, 1 chasing bulbs, 2 a slow aviation blink,
   * 3 lit by day too: a stone lantern's firebox, glowing in a late-day route's golden hours as its repaints draw it). */
  animation: [number, number] = [0, 0];
  private paperStamp = 0;
  paperLight(kind: typeof PAPER_LIGHT[keyof typeof PAPER_LIGHT], draw: () => void): void {
    const animation = this.animation, print = this.print;
    const first = this.streams.get('lamp')?.positions.length ?? 0;
    this.animation = [kind === PAPER_LIGHT.chochin ? ROUND_LAMP : 0, -2 * kind];
    this.print = [0, 0, 1, 1];
    try { draw(); } finally { this.animation = animation; this.print = print; }
    const stream = this.streams.get('lamp');
    if (stream && stream.positions.length > first) {
      (stream.shades ??= []).push(first / 3, stream.positions.length / 3, this.paperStamp);
    }
  }
  /** Optional Real picture fittings for a street-facing opening. */
  frontage?: ShopChunk;
  neonMount?: (points: readonly Vec3[], normal: Vec3) => boolean;
  coachModel?: (x: number, y: number, z: number, city: string) => void;
  /** Fitted by the local scenery batch only when the corresponding mesh has decoded. */
  windowSeat?: (room: import('./engawa').WindowSeat, x: number, sill: number, z: number, width: number, side: -1 | 0 | 1) => boolean;
  joinery?: (model: import('./roads-plan').StreetJoinery, x: number, y: number, z: number, sx: number, sy: number, stain: string, side?: -1 | 1) => boolean;
  sobaCounter?: (lot: import('./layout').PeriodLot) => void;
  drinkCabinet?: (x: number, colour: string) => void;
  eveningCab?: (x: number, z: number, livery: string) => void;
  callBox?: (x: number, y: number, z: number) => void;
  lanternModel?: (x: number) => void;
  globeModel?: (x: number, z: number) => void;
  dispenser?: (x: number, z: number, brand: THREE.Color) => boolean;
  paperFrame?: (x: number, y: number, z: number, scale: number) => void;
  transformerModel?: (x: number) => void;
  junctionModel?: (x: number) => void;
  guideModel?: (x: number, sign: number) => void;
  stationModel?: () => void;
  bridgeModel?: (span: number, p: number, place: number) => boolean;
  hallModel?: (x: number, z: number) => void;
  toriiModel?: (x: number, z: number) => void;
  sacredBridge?: () => void;
  rootBedModel?: (z: number) => void;
  fern?: (x: number, y: number, z: number, scale: number, turn: number, height: number) => void;
  cedarBaseModel?: (z: number) => void;
  daiyaBoulder?: (centre: Vec3, radius: number, height: number, angle: number, aspect: number) => void;
  riverStone?: CityMeshBuilder['daiyaBoulder'];
  innSign?: (x: number, y: number, projection: number, seed: number) => void;
  spaRoof?: (seed: number, x: number, eaves: number) => boolean;
  /** Local roof frame, before a streamed lot is merged into its chunk. */
  roofEquipment?: (name: 'yagi' | 'cooler', lot: PeriodLot, x: number, y: number, z: number, height: number) => boolean;
  roofCraft?: (lot: PeriodLot, eave: number, rise: number, overhang: number) => void;
  triangles = 0;
  /** While set, faces, beacons and plants are dropped: a builder runs for its random draws alone (round 22: modelled
   * clutter is left out before painted clutter, and the lot's streams stay as they were). */
  mute = false;
  /** Far lights (far-lights.ts): BEACON_STRIDE floats per light, in the chunk's frame. */
  readonly beacons: number[] = [];
  /** Round 26, the real picture: small lamps on the walls (wallLamp), WALL_LAMP_STRIDE floats each, in the world. */
  readonly wallLamps: number[] = [];
  /** Overhead wires (wires.ts): WIRE_STRIDE floats per segment, in the chunk's frame. */
  readonly wires: number[] = [];
  /** Modelled plants (flora.ts): FLORA_STRIDE floats per plant, in the chunk's frame. */
  readonly flora: number[] = [];

  readonly windowSpill: boolean;
  constructor(readonly originX: number, readonly originZ: number, worldGiEnabled = true) {
    this.windowSpill = worldGiEnabled && wallSpillReach.value > 0;
  }

  /**
   * Round 27 (CITY, fourth pass): the real picture's street kit (fire stairs, roof kit, signage, clutter) builds inside
   * `kit`. A stream the kit opens first takes its place where the build itself first writes it, so the meshes stand in
   * the pixel build's order; with `traceKit` the vertex runs the kit wrote are kept ([key, from, to)) for the tests to
   * take out and find the pixel build's streams one for one.
   */
  kit(build: () => void): void {
    const before = this.traceKit ? new Map([...this.streams].map(([key, stream]) => [key, stream.positions.length / 3])) : null;
    this.inKit++;
    try { build(); } finally {
      this.inKit--;
      if (before) for (const [key, stream] of this.streams) {
        const from = before.get(key) ?? 0, to = stream.positions.length / 3;
        if (to > from) this.kitRuns.push([key, from, to]);
      }
    }
  }
  private inKit = 0;
  traceKit = false;
  readonly kitRuns: [CityMaterialKey, number, number][] = [];

  /** Lot frame: the facade's front-centre at grade and the world yaw of local +Z. */
  frame(x: number, y: number, z: number, yaw: number, paperStamp = 0): void {
    this.ox = x - this.originX; this.oy = y; this.oz = z - this.originZ; this.c = Math.cos(yaw); this.s = Math.sin(yaw);
    this.paperStamp = paperStamp;
  }
  tint(colour: THREE.Color | string | number): this { this.colour.set(colour); return this; }
  /** A local point in absolute world coordinates (light fixtures). */
  world(p: THREE.Vector3): THREE.Vector3 {
    return new THREE.Vector3(this.originX + this.ox + p.x * this.c + p.z * this.s, this.oy + p.y,
      this.originZ + this.oz - p.x * this.s + p.z * this.c);
  }

  /** A modelled plant (flora.ts) at a local point: its kind, turn, scale, leaf tint (linear) and variant seed. */
  plant(kind: number, x: number, y: number, z: number, yaw: number, scale: number, r: number, g: number, b: number, seed: number): void {
    if (this.mute) return;
    this.flora.push(kind, this.ox + x * this.c + z * this.s, this.oy + y, this.oz - x * this.s + z * this.c, yaw, scale, r, g, b, seed);
  }

  /**
   * Round 26, the real picture: a small lamp that lights the wall round it (an entrance lamp, a drink machine's front),
   * WALL_LAMP_STRIDE floats each in the world: x, y, z, its level (> 0 warm, < 0 a machine's cool white) and its lot's
   * place along the course (the city picks the few ahead of the car for the wall shader: real/city.ts realWallLamps).
   */
  wallLamp(x: number, y: number, z: number, level: number, p: number): void {
    if (this.mute) return;
    this.wallLamps.push(this.originX + this.ox + x * this.c + z * this.s, this.oy + y, this.originZ + this.oz - x * this.s + z * this.c, level, p);
  }

  /** A light the far street keeps as a glowing point (far-lights.ts): local point, linear HDR colour, its size in metres. */
  beacon(x: number, y: number, z: number, r: number, g: number, b: number, size: number): void {
    if (this.mute) return;
    this.beacons.push(this.ox + x * this.c + z * this.s, this.oy + y, this.oz - x * this.s + z * this.c, r, g, b, size);
  }

  /** A planar polygon (3 or 4 points), wound to face `normal` (local). */
  face(key: CityMaterialKey, points: readonly Vec3[], normal: Vec3): void {
    if (this.mute) return;
    if (key === 'neon' && this.neonMount?.(points, normal)) return;
    let stream = this.streams.get(key);
    if (!stream) { stream = new Stream(); stream.kitBorn = this.inKit > 0; this.streams.set(key, stream); }
    else if (stream.kitBorn && !this.inKit) { stream.kitBorn = false; this.streams.delete(key); this.streams.set(key, stream); }
    const [a, b, c] = points as [Vec3, Vec3, Vec3];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const forward = (uy * vz - uz * vy) * normal[0] + (uz * vx - ux * vz) * normal[1] + (ux * vy - uy * vx) * normal[2] >= 0;
    const corners = points.length === 4 ? 4 : 3;
    stream.faceSizes.push(forward ? corners : -corners);
    const metres = SURFACE_METRES[key];
    const nx = normal[0] * this.c + normal[2] * this.s, nz = -normal[0] * this.s + normal[2] * this.c;
    const ax = Math.abs(normal[0]), ay = Math.abs(normal[1]), az = Math.abs(normal[2]);
    const horizontal = ay > Math.max(ax, az), uAxis = !horizontal && ax > az ? 2 : 0, vAxis = horizontal ? 2 : 1;
    let r = this.colour.r, g = this.colour.g, bl = this.colour.b, kind = this.window[1], pattern = this.pattern;
    if (key === 'wall' && this.paint) {
      pattern = this.paint.wall(r, g, bl, pattern, az >= ax && az >= ay, PAINTED);
      r = PAINTED[0]!; g = PAINTED[1]!; bl = PAINTED[2]!;
    }
    if (key === 'glass' && kind === WINDOW_KIND.hall && points.length === 4) {
      const [p0, p1, p2] = points as [Vec3, Vec3, Vec3];
      kind += hallGlazing(Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]), Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]));
    }
    if (this.snow > 0 && normal[1] > .35 && SNOWY.has(key)) {
      const k = this.snow * Math.min(1, (normal[1] - .35) / .45);
      r += (SNOW.r - r) * k; g += (SNOW.g - g) * k; bl += (SNOW.b - bl) * k;
    }
    // A flat face carries one normal, colour, window and finish for all of its corners.
    stream.normals.push(nx, normal[1], nz);
    stream.colors.push(r, g, bl);
    if (key === 'glass') stream.windows.push(this.window[0], kind + (this.flush ? REAL_FLUSH_PANE : 0) + (this.shoji ? REAL_SHOJI_PANE + REAL_HOUSE_MOOD * this.shojiMood : 0));
    if (key === 'wall') stream.patterns.push(pattern);
    // Railings and jambs share the steel draw. Only cut the rectangular
    // faces of warm dark stock, leaving steel, curved pipes, paint and the
    // traffic mirrors on their own mapping. Both ends carry the same half
    // dimensions, so a flat varying can recover the four real edges.
    let stock = 0, across: number = uAxis, along: number = vAxis, midU = 0, midV = 0;
    if (key === 'metal' && this.measureTimber && !this.metalAnchor && corners === 4 &&
        r > .018 && r < .37 && r > 1.38 * g && g > .94 * bl && g > .15 * r &&
        (ax === 1 || ay === 1 || az === 1)) {
      const du = Math.abs(a[uAxis] - c[uAxis]), dv = Math.abs(a[vAxis] - c[vAxis]);
      const narrow = Math.min(du,dv), d = points[3]!;
      if (narrow >= .018 && narrow < .47 && Math.max(du,dv) > 1.5 * narrow &&
          a[vAxis] === b[vAxis] && c[vAxis] === d[vAxis] && a[uAxis] === d[uAxis] && c[uAxis] === b[uAxis]) {
        if (du > dv) { across = vAxis; along = uAxis; }
        midU = .5 * (a[across] + c[across]);
        midV = .5 * (a[along] + c[along]);
        // Stable across mirrored approaches, chunk origins and detail levels.
        const code = Math.imul(Math.round((this.originX + this.ox) * 10 + midU * 1024), 73856093)
          ^ Math.imul(Math.round((this.originZ + this.oz) * 10 + midV * 1024), 19349663);
        stock = CEDAR_BIAS + ((code ^ (code >>> 15)) & 255);
      }
    }
    for (let index = 0; index < corners; index++) {
      const p = points[index]!;
      stream.positions.push(this.ox + p[0] * this.c + p[2] * this.s, this.oy + p[1], this.oz - p[0] * this.s + p[2] * this.c);
      if (key === 'wall' && this.windowSpill) {
        // (along, up, kind + 1, seed): a wall with no opening carries zeros, as a geometry without the attribute reads.
        const spill = this.spill;
        if (spill) { const [u, v] = spillReach(spill, p[0], p[1]); stream.spills.push(u, this.spillBelow && p[1] < spill.y0 ? -v : v, spill.kind + 1, spill.seed); }
        else stream.spills.push(0, 0, 0, 0);
      }
      if (key === 'metal' && this.metalAnchor) {
        stream.uvs.push(this.metalAnchor[0], this.metalAnchor[1]);
      } else if (stock) {
        stream.uvs.push(p[across] - midU - stock, p[along] - midV);
      } else if (metres) {
        // Planar, metre-scale mapping in the building's own frame.
        stream.uvs.push(p[uAxis] / metres, p[vAxis] / metres);
      } else if (key === 'lamp') {
        if (this.animation[1] < 0) {
          const [u0, v0, u1, v1] = this.print, k = FACE_UV[index]!;
          stream.uvs.push(this.animation[0] + (k[0] ? u1 : u0), this.animation[1] - (k[1] ? v1 : v0));
        } else stream.uvs.push(this.animation[0], this.animation[1]);
      } else if (key === 'sign' || key === 'neon' || key === 'flag' || key === 'awning' || key === 'shop' || key === 'painted' || key === 'pool' || key === 'ajisai' || key === 'forecourt') {
        const [u0, v0, u1, v1] = this.print, k = FACE_UV[index]!;
        stream.uvs.push(u0 + (u1 - u0) * k[0], key === 'pool' && this.poolMetres ? this.poolMetres[index]! : v0 + (v1 - v0) * k[1]);
      } else {
        const k = FACE_UV[index]!;
        if (this.uncut && key === 'granite') stream.uvs.push(.47 + .16 * k[0], .63 + .11 * k[1]); else stream.uvs.push(k[0], k[1]);
      }
    }
    this.triangles += corners - 2;
  }

  /** Smooth the last emitted paper, cloth or snow quad, even across a change of print.
   * Keep the single flat normal per face in the other city streams. */
  smoothPaper(key: 'lamp' | 'painted' | 'awning' | 'wall' | 'ground', a: Vec3, b: Vec3, c: Vec3, d: Vec3): void {
    if (this.mute) return;
    const stream = this.streams.get(key)!, smooth = stream.smooth ??= [];
    smooth.push(stream.positions.length - 12);
    for (const n of [a, b, c, d]) smooth.push(n[0] * this.c + n[2] * this.s, n[1], -n[0] * this.s + n[2] * this.c);
  }

  /** A rectangle in the plane z = const facing -Z (toward the street) or +Z. */
  front(key: CityMaterialKey, x0: number, x1: number, y0: number, y1: number, z: number, facing: -1 | 1 = -1): void {
    // Corner order (x0,y0) (x1,y0) (x1,y1) (x0,y1) keeps print and pane UVs upright from the street.
    const left = facing < 0 ? x1 : x0, right = facing < 0 ? x0 : x1;
    this.face(key, [[left, y0, z], [right, y0, z], [right, y1, z], [left, y1, z]], [0, 0, facing]);
  }
  /** A rectangle in the plane x = const facing -X or +X; print reads left to right for a viewer facing it. */
  side(key: CityMaterialKey, x: number, z0: number, z1: number, y0: number, y1: number, facing: -1 | 1): void {
    const a = facing > 0 ? z1 : z0, b = facing > 0 ? z0 : z1;
    this.face(key, [[x, y0, a], [x, y0, b], [x, y1, b], [x, y1, a]], [facing, 0, 0]);
  }
  /** A horizontal rectangle at height y facing up or down. */
  flat(key: CityMaterialKey, x0: number, x1: number, z0: number, z1: number, y: number, facing: -1 | 1 = 1): void {
    this.face(key, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, facing, 0]);
  }

  /**
   * A canopy's lit underside at height y, in the current colour (its lamps'): a warm ceiling well under that light,
   * and fluorescent tubes along the canopy's length in one row, or two under a deep canopy, brighter than it. One flat
   * sheet at the lamps' own light stood as a cream slab across the frame (Hakone-Yumoto's canopy; finish pass, round nine).
   */
  soffit(x0: number, x1: number, z0: number, z1: number, y: number): void {
    const { r, g, b } = this.colour, alongX = x1 - x0 >= z1 - z0;
    this.colour.setRGB(r * .4, g * .3, b * .22); this.flat('lamp', x0, x1, z0, z1, y, -1);
    this.colour.setRGB(r * 1.6, g * 1.55, b * 1.45);
    const [a0, a1, c0, c1] = alongX ? [x0, x1, z0, z1] : [z0, z1, x0, x1], rows = c1 - c0 > 3.2 ? 2 : 1;
    const count = Math.max(1, Math.round((a1 - a0) / 2.4));
    for (let row = 0; row < rows; row++) for (let i = 0; i < count; i++) {
      const a = a0 + (a1 - a0) * (i + .5) / count, c = c0 + (c1 - c0) * (row + .5) / rows, half = Math.min(.6, (a1 - a0) / count * .3);
      if (alongX) this.flat('lamp', a - half, a + half, c - .08, c + .08, y - .02, -1);
      else this.flat('lamp', c - .08, c + .08, a - half, a + half, y - .02, -1);
    }
    this.colour.setRGB(r, g, b);
  }

  /** Axis-aligned box. `skip` omits faces: 'b'ottom, 't'op, 'f'ront (-Z), 'k' back (+Z), 'l' (-X), 'r' (+X). */
  box(key: CityMaterialKey, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, skip = 'b'): void {
    if (!skip.includes('f')) this.front(key, x0, x1, y0, y1, z0, -1);
    if (!skip.includes('k')) this.front(key, x0, x1, y0, y1, z1, 1);
    if (!skip.includes('l')) this.side(key, x0, z0, z1, y0, y1, -1);
    if (!skip.includes('r')) this.side(key, x1, z0, z1, y0, y1, 1);
    if (!skip.includes('t')) this.flat(key, x0, x1, z0, z1, y1, 1);
    if (!skip.includes('b')) this.flat(key, x0, x1, z0, z1, y0, -1);
  }

  /** Vertical cylinder (tanks, columns, poles); `top` closes it. */
  cylinder(key: CityMaterialKey, x: number, y0: number, z: number, radius: number, height: number, segments = 10, top = true): void {
    const animation = this.animation;
    if (key === 'lamp' && animation[1] === 0) this.animation = [ROUND_LAMP, 0];
    for (let i = 0; i < segments; i++) {
      const a = i / segments * Math.PI * 2, b = (i + 1) / segments * Math.PI * 2, m = (a + b) / 2;
      const ax = x + Math.cos(a) * radius, az = z + Math.sin(a) * radius, bx = x + Math.cos(b) * radius, bz = z + Math.sin(b) * radius;
      this.face(key, [[ax, y0, az], [bx, y0, bz], [bx, y0 + height, bz], [ax, y0 + height, az]], [Math.cos(m), 0, Math.sin(m)]);
      if (top) this.face(key, [[x, y0 + height, z], [bx, y0 + height, bz], [ax, y0 + height, az]], [0, 1, 0]);
    }
    this.animation = animation;
  }

  /** A pitched roof over x0..x1 with its ridge along X, eaves at y, ridge `rise` higher. */
  gableRoof(key: CityMaterialKey, x0: number, x1: number, z0: number, z1: number, y: number, rise: number, overhang = .45): void {
    const zm = (z0 + z1) / 2, run = (z1 - z0) / 2 + overhang, slope = Math.hypot(run, rise), ny = run / slope, nz = rise / slope;
    const xa = x0 - overhang * .6, xb = x1 + overhang * .6, drop = rise * overhang / run;
    this.face(key, [[xa, y - drop, z0 - overhang], [xb, y - drop, z0 - overhang], [xb, y + rise, zm], [xa, y + rise, zm]], [0, ny, -nz]);
    this.face(key, [[xa, y - drop, z1 + overhang], [xb, y - drop, z1 + overhang], [xb, y + rise, zm], [xa, y + rise, zm]], [0, ny, nz]);
  }

  /** Gable end walls (triangles) under a gableRoof, in the wall's material. */
  gableEnds(key: CityMaterialKey, x0: number, x1: number, z0: number, z1: number, y: number, rise: number): void {
    const zm = (z0 + z1) / 2;
    this.face(key, [[x0, y, z0], [x0, y, z1], [x0, y + rise, zm]], [-1, 0, 0]);
    this.face(key, [[x1, y, z0], [x1, y, z1], [x1, y + rise, zm]], [1, 0, 0]);
  }

  /** One BufferGeometry per material used. */
  finish(): Map<CityMaterialKey, THREE.BufferGeometry> {
    return new Map(this.finishEach());
  }

  /**
   * The same geometries one material at a time (round 26: the real picture streams a chunk in over several frames); the
   * streams clear once the last is taken.
   */
  *finishEach(): Generator<[CityMaterialKey, THREE.BufferGeometry]> {
    for (const result of this.finishSlices()) if (result) yield result;
  }

  /** Large runs of steel can exceed 100,000 vertices. Give the streaming
   * scheduler a chance to stop within a material, without publishing an
   * incomplete buffer. Full builds just consume the same steps at once. */
  *finishSlices(pool?: CityBuffers): Generator<[CityMaterialKey, THREE.BufferGeometry] | null> {
    for (const [key, stream] of this.streams) {
      if (!stream.positions.length) continue;
      const geometry = new THREE.BufferGeometry();
      // Each face with n corners contributes n - 2 triangles.
      const count = stream.positions.length / 3, indexCount = (count - 2 * stream.faceSizes.length) * 3;
      // 65535 is the restart marker for an unsigned 16-bit index.
      const Index = count > 65535 ? Uint32Array : Uint16Array;
      // Store floats first, then indices and finally byte stamps so every
      // view is aligned. Cloth is immediately subdivided and the metal
      // index can be replaced, so keep those disposable arrays separate.
      const floatBytes = 4 * (count * (11 + (key === 'glass' ? 2 : key === 'wall' ? 1 : 0)) + stream.spills.length);
      const indexBytes = key === 'metal' ? 0 : indexCount * Index.BYTES_PER_ELEMENT;
      const page = key !== 'flag' && pool?.acquire(geometry, floatBytes + indexBytes + (stream.shades ? count : 0));
      let offset = 0;
      const floats = (width: number, data?: number[]) => {
        if (!page) return new THREE.Float32BufferAttribute(data ?? count * width, width);
        const array = new Float32Array(page, offset, count * width);
        offset += array.byteLength;
        if (data) array.set(data);
        return new THREE.BufferAttribute(array, width);
      };
      const index = page && indexBytes ? new THREE.BufferAttribute(new Index(page, floatBytes, indexCount), 1)
        : count > 65535 ? new THREE.Uint32BufferAttribute(indexCount, 1) : new THREE.Uint16BufferAttribute(indexCount, 1);
      const normal = floats(3), color = floats(3);
      const window = key === 'glass' ? floats(2) : null;
      const pattern = key === 'wall' ? floats(1) : null;
      const indices = index.array;
      let vertex = 0, element = 0;
      for (let face = 0; face < stream.faceSizes.length; face++) {
        if (face && (face & 4095) === 0) yield null;
        const size = stream.faceSizes[face]!, forward = size > 0, corners = Math.abs(size);
        indices[element++] = vertex;
        indices[element++] = vertex + (forward ? 1 : 2);
        indices[element++] = vertex + (forward ? 2 : 1);
        if (corners === 4) {
          indices[element++] = vertex;
          indices[element++] = vertex + (forward ? 2 : 3);
          indices[element++] = vertex + (forward ? 3 : 2);
        }
        const offset = face * 3;
        const nx = stream.normals[offset]!, ny = stream.normals[offset + 1]!, nz = stream.normals[offset + 2]!;
        const r = stream.colors[offset]!, g = stream.colors[offset + 1]!, b = stream.colors[offset + 2]!;
        for (let corner = 0; corner < corners; corner++, vertex++) {
          const i = vertex * 3;
          normal.array[i] = nx; normal.array[i + 1] = ny; normal.array[i + 2] = nz;
          color.array[i] = r; color.array[i + 1] = g; color.array[i + 2] = b;
          if (window) window.setXY(vertex, stream.windows[face * 2]!, stream.windows[face * 2 + 1]!);
          if (pattern) pattern.setX(vertex, stream.patterns[face]!);
        }
      }
      const smooth = stream.smooth;
      if (smooth) for (let i = 0; i < smooth.length; i += 13) {
        const start = smooth[i]!;
        for (let j = 0; j < 12; j++) normal.array[start + j] = smooth[i + j + 1]!;
      }
      if (count >= 16384) yield null;
      const position = floats(3, stream.positions), positions = position.array;
      let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
      // Bound the rounded float32 positions uploaded to the GPU.
      for (let i = 0; i < positions.length; i += 3) {
        if (i && (i & 32767) === 0) yield null;
        const x = positions[i]!, y = positions[i + 1]!, z = positions[i + 2]!;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
      }
      geometry.setIndex(index);
      geometry.setAttribute('position', position);
      geometry.setAttribute('normal', normal);
      geometry.setAttribute('uv', floats(2, stream.uvs));
      geometry.setAttribute('color', color);
      if (window) geometry.setAttribute('cityWindow', window);
      if (pattern) geometry.setAttribute('cityPattern', pattern);
      if (stream.shades) {
        // Unprinted lamps must still read zero on a recycled page.
        const stamps = page ? new THREE.BufferAttribute(new Uint8Array(page, floatBytes + indexBytes, count).fill(0), 1)
          : new THREE.Uint8BufferAttribute(count, 1);
        const runs = stream.shades;
        for (let j = 0; j < runs.length; j += 3) stamps.array.fill(runs[j + 2]!, runs[j], runs[j + 1]);
        geometry.setAttribute('cityPaper', stamps);
      }
      if (stream.spills.length) geometry.setAttribute('citySpill', floats(4, stream.spills));
      if (count >= 32768) yield null;
      geometry.boundingBox = new THREE.Box3(new THREE.Vector3(minX, minY, minZ), new THREE.Vector3(maxX, maxY, maxZ));
      // Three centres the sphere on the float32 position bounds. Reuse those
      // bounds and visit the vertices once to find the same farthest distance.
      const center = geometry.boundingBox.getCenter(new THREE.Vector3());
      let radiusSq = 0;
      for (let i = 0; i < positions.length; i += 3) {
        const dx = center.x - positions[i]!, dy = center.y - positions[i + 1]!, dz = center.z - positions[i + 2]!;
        radiusSq = Math.max(radiusSq, dx * dx + dy * dy + dz * dz);
      }
      geometry.boundingSphere = new THREE.Sphere(center, Math.sqrt(radiusSq));
      this.streams.delete(key);
      yield [key, geometry];
    }
    this.streams.clear();
  }
}
