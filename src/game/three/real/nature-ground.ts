import * as THREE from 'three';
import { AirLeaves, type AirCar } from './nature-air';
import { RoadLeaves } from './nature-leaves';
import { GROUND, mapleScrub, natureMaterials, packCrown } from './nature-trees';

/**
 * The real picture's ground cover (round 27, NATURE): grass, kumazasa, ferns, weeds and heaps of fallen leaves on the
 * banks beside the road, as the repaints plant every verge of Irohazaka, Nara and Aizu. The tufts use three
 * crossed upright cards cut from the ground atlas (`GROUND`, drawn by scripts/build-r27-nature-ground.mjs), standing on
 * the ground the period city's vegetation stands on, thickest by the road and thinning to the forest floor's carpet
 * (terrain.ts and real/nature-terrain.ts) farther out.
 *
 * Every plant of a course is planned once (`planGroundCover`). The instances near the camera are laid into five
 * meshes (grass, sasa, ferns, weeds, leaf heaps) plus a sixth for the autumn maple thickets. Each tuft shrinks into
 * the ground between FADE_FROM and FADE_TO metres from the camera, so none appears or vanishes at once. They cast no
 * shadow (the ground's own shade carries them) and sway not at all (a tuft's height is under the leaves' wind).
 */
export type GroundCoverKind = 'wood' | 'open';
export type GroundSeason = 'summer' | 'spring' | 'autumn';

export interface GroundSite {
  readonly length: number; readonly circuit: boolean;
  readonly from: number; readonly to: number;
  readonly pose: (p: number) => { readonly x: number; readonly y: number; readonly z: number; readonly heading: number; readonly width: number };
  /** Ground height at a world point (null or NaN where there is none). */
  readonly groundAt: (x: number, z: number) => number | null;
  /** Whether a plant of this radius in metres may stand here (off the lots, the other legs of the road). */
  readonly clear: (x: number, z: number, radius: number, p: number) => boolean;
  /** What grows beside the road at a progress and side: a wood's floor, open grass, or nothing (pavement, buildings). */
  readonly cover: (p: number, side: -1 | 1) => GroundCoverKind | null;
  readonly season: GroundSeason;
  /** Share of the forest floor under the autumn avenue, 0 in open stretches. */
  readonly canopy?: (p: number) => number;
  /** The autumn stretches (progress, m) where fallen leaves lie on the road (real/nature-leaves.ts), and whether its lanes are one-way. */
  readonly litter?: readonly (readonly [number, number])[];
  readonly walkwayAt?: (p: number) => boolean;
  readonly oneWay?: boolean;
}

/** Floats per planned plant: x, y, z, yaw, height (m), template, tint r, g, b, progress. */
export const GROUND_STRIDE = 10;
/** The templates: grass tufts, kumazasa, ferns, weeds, leaf heaps, autumn scrub. */
const SCRUB = 5;
export const GROUND_TEMPLATES = SCRUB + 1;
/** Along-road spacing of the planting stations (m), and plants tried per station and side. */
const STEP = .7, TRIES = 7;
/** The band planted: from just past the kerb's walkway and guard rail to REACH metres beyond the road's edge. */
export const GROUND_FROM = 1.9, GROUND_REACH = 14;
/** Each tuft shrinks into the ground between these distances from the camera (m). */
export const FADE_FROM = 32, FADE_TO = 54;
/** The progress window kept (m behind, m ahead), and the camera travel (m) before the instances are laid again. */
const BEHIND = 40, AHEAD = 150, RELAY = 1.5;
const CAPACITY = 6000;

function hash(a: number, b: number, c: number): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 1274126177);
  h = Math.imul(h ^ h >>> 13, 1103515245);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}

/** The species mix (cumulative shares of grass, sasa, fern, weeds; the rest heaps) and card heights (m) per template. */
const MIX: Record<GroundCoverKind, readonly number[]> = { wood: [.34, .64, .8, .93], open: [.72, .76, .82, .93] };
const HEIGHT: readonly (readonly [number, number])[] = [[.75, 1.15], [.85, 1.25], [.95, 1.4], [.65, .95], [.55, .8]];

/** Width of a card at unit height. Its outer corners sweep half that width as the tuft turns. */
function cardWidth(season: GroundSeason): number {
  return season === 'autumn' ? 1.38 : 1;
}

/**
 * Every plant of a course: stations every STEP metres along each side, TRIES plants each, scattered across the band with
 * most of them near the road; kept where something grows, there is ground and the spot is clear. Sorted by progress.
 */
export function planGroundCover(site: GroundSite): Float32Array {
  const out: number[] = [];
  const span = site.circuit ? site.length : site.to - site.from, start = site.circuit ? 0 : site.from;
  const count = Math.floor(span / STEP), halfWidth = cardWidth(site.season) / 2;
  for (const side of [-1, 1] as const) for (let i = 0; i < count; i++) for (let k = 0; k < TRIES; k++) {
    const r1 = hash(i, k, side + 3), r2 = hash(k + 11, i, side), r3 = hash(side + 7, k, i), r4 = hash(i, side + 13, k);
    let p = start + (i + r1) * STEP;
    if (site.circuit) p = ((p % site.length) + site.length) % site.length;
    else if (p < site.from || p > site.to) continue;
    const kind = site.cover(p, side);
    if (!kind) continue;
    // Thickest by the road: the share of the band falls off as the square of a uniform draw.
    const beyond = GROUND_FROM + (GROUND_REACH - GROUND_FROM) * r2 * r2;
    const at = site.pose(p), lateral = side * (at.width + beyond);
    const x = at.x + Math.cos(at.heading) * lateral, z = at.z - Math.sin(at.heading) * lateral;
    const ground = site.groundAt(x, z);
    if (ground === null || !Number.isFinite(ground)) continue;
    const mix = MIX[kind];
    const template = r3 < mix[0]! ? 0 : r3 < mix[1]! ? 1 : r3 < mix[2]! ? 2 : r3 < mix[3]! ? 3 : 4;
    const [lo, hi] = HEIGHT[template]!, height = (lo + (hi - lo) * r4) * (1 - .25 * (beyond - GROUND_FROM) / GROUND_REACH);
    // Grass and bracken turn together in swathes. Let the outer tufts spread across the gaps
    // between the trees, with their roots sunk a little into the uneven forest floor.
    const autumn = site.season === 'autumn';
    const spread = autumn ? 1.08 + .42 * THREE.MathUtils.smoothstep(beyond, 3, 12) : 1;
    // The raised banks have patches of maple undergrowth between the tree
    // trunks. Reserve the full radius before planting, even on a switchback.
    if (autumn && kind === 'wood' && beyond > 3) {
      const patch = hash(Math.floor(x / 6), Math.floor(z / 6), 106);
      if (r3 > .86 - .34 * patch && template !== 1) {
        // Low scrub under the maples and taller patches at the edge of
        // clearings. Derive the shade and height from the same patch.
        const shadeCover = (site.canopy?.(p) ?? 0) * (1 - .41 * patch * patch);
        const h = (.98 + .94 * r4) * (.68 + .51 * THREE.MathUtils.smoothstep(beyond, 3, 9)) * (1 - .34 * shadeCover);
        if (site.clear(x, z, halfWidth * h, p)) {
          // Most shrubs stand in the canopy's shadow. Keep the low leaves
          // russet and a few of the exposed tips straw-gold.
          const shade = (.26 + .27 * hash(i, k, 34)) * (1 - .83 * shadeCover);
          const warm = .38 + .94 * patch;
          out.push(x, ground - .15 * h, z, r1 * Math.PI * 2, h, SCRUB, shade, shade * warm * (1 - .26 * shadeCover), shade * .65, p);
          continue;
        }
      }
    }
    const scale = height * spread;
    if (!site.clear(x, z, halfWidth * scale, p)) continue;
    // Cold air yellows exposed grass and bracken in patches. Kumazasa
    // keeps its green blades and pale margins under the turned maples.
    const shade = .82 + .34 * hash(k, i + 5, side + 17);
    const patch = hash(Math.floor((x + 1.4 * r1) / 4), Math.floor((z + r2) / 4), 59);
    const turned = autumn ? (.78 * patch + .22 * r4) * (template === 1 ? .13 : template === 4 ? .32 : 1) : 0;
    // The visible stem starts five percent up its atlas cell. Sink the
    // root by a share of plant height, including the largest summer ferns.
    out.push(x, ground - scale * (autumn ? .105 : .072), z, hash(i + 3, k, side + 19) * Math.PI * 2, scale, template,
      shade * (1 + .68 * turned), shade * (.96 + .06 * r1 - .23 * turned), shade * (.92 - .29 * turned), p);
  }
  planKerbWeeds(site, out);
  const order = Array.from({ length: out.length / GROUND_STRIDE }, (_, i) => i).sort((a, b) => out[a * GROUND_STRIDE + 9]! - out[b * GROUND_STRIDE + 9]!);
  const plan = new Float32Array(out.length);
  order.forEach((from, to) => { for (let n = 0; n < GROUND_STRIDE; n++) plan[to * GROUND_STRIDE + n] = out[from * GROUND_STRIDE + n]!; });
  return plan;
}

/**
 * Round 27, fourth pass: weeds and grass in the kerb's joints (as every repaint's verges have them), along the whole
 * road: small tufts in the gutter against the kerb's face (it stands KERB_FACE past the road's edge) and at the foot of
 * the walkway's far edge (WALKWAY_FOOT), a few in town and more where something grows beside the road.
 */
export const KERB_FACE = .25, WALKWAY_FOOT = 1.7;
const KERB_STEP = .9;
function planKerbWeeds(site: GroundSite, out: number[]): void {
  const span = site.circuit ? site.length : site.to - site.from, start = site.circuit ? 0 : site.from;
  const count = Math.floor(span / KERB_STEP), halfWidth = cardWidth(site.season) / 2;
  // Fit the taller weeds into the gutter with a centimetre to spare, keeping their seeded spacing.
  const gutterOffset = KERB_FACE - .04, gutterMax = Math.min(.36, (gutterOffset - .01) / halfWidth);
  for (const side of [-1, 1] as const) for (let i = 0; i < count; i++) for (let k = 0; k < 2; k++) {
    const r1 = hash(i, k + 31, side + 5), r2 = hash(k + 37, i, side + 2), r3 = hash(side + 41, k, i), r4 = hash(i, side + 43, k);
    let p = start + (i + r1) * KERB_STEP;
    if (site.circuit) p = ((p % site.length) + site.length) % site.length;
    else if (p < site.from || p > site.to) continue;
    if (site.walkwayAt && !site.walkwayAt(p)) continue;
    const kind = site.cover(p, side);
    if (r2 > (kind ? .7 : .28)) continue;
    const at = site.pose(p), gutter = k === 0, lateral = side * (at.width + (gutter ? gutterOffset : WALKWAY_FOOT));
    const x = at.x + Math.cos(at.heading) * lateral, z = at.z - Math.sin(at.heading) * lateral;
    const ground = gutter ? at.y : site.groundAt(x, z);
    // Weeds mostly, some grass; a hand to a forearm high.
    const template = r3 < .6 ? 3 : 0, height = .16 + ((gutter ? gutterMax : .36) - .16) * r4;
    if (ground === null || !Number.isFinite(ground) || !site.clear(x, z, halfWidth * height, p)) continue;
    const shade = .92 + .3 * hash(k, i + 9, side + 47);
    out.push(x, ground - .02, z, hash(i + 7, k, side + 53) * Math.PI * 2, height, template, shade, shade * (.97 + .05 * r1), shade * .9, p);
  }
}

type Cell = readonly [number, number, number, number];
/** The cells each template's three cards take, by season (grass and ferns turn; the rest keep theirs). */
function templateCells(season: GroundSeason): readonly (readonly Cell[])[] {
  const autumn = season === 'autumn';
  return [
    autumn ? [GROUND.grass[0], GROUND.grass[1], GROUND.grass[2]] : [GROUND.grass[2], GROUND.grass[3], GROUND.grass[3]],
    [GROUND.sasa[0], GROUND.sasa[1], GROUND.sasa[0]],
    autumn ? [GROUND.bracken, GROUND.fern, GROUND.bracken] : [GROUND.fern, GROUND.fern, GROUND.fern],
    autumn ? [GROUND.weeds[0], GROUND.weeds[1], GROUND.bracken] : [GROUND.fern, GROUND.grass[3], GROUND.sasa[1]],
    autumn ? [GROUND.heap, GROUND.heap, GROUND.grass[1]] : [GROUND.moss, GROUND.moss, GROUND.grass[3]],
  ];
}

/**
 * Reeds at the pond have three upright cards. Verge plants bend away from
 * their common foot and flare outward. Each wing turns across the stem,
 * so a tuft seen end-on still has a silhouette. The planting radius is
 * measured at full spread, including the outer corners of the atlas.
 */
export function groundTuft(cells: readonly Cell[], width = 1, bank = false): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], uv: number[] = [], color: number[] = [], crown: number[] = [], index: number[] = [];
  const columns = bank ? [-1, 0, 1] : [-1, 1];
  const radius = width / 2;
  cells.forEach((cell, q) => {
    const a = q * Math.PI / 3 + .3, cx = Math.cos(a), cz = Math.sin(a);
    const base = position.length / 3;
    const low = cell === GROUND.moss || cell === GROUND.heap;
    const rows = bank ? [0, low ? .17 : .38, 1] : [0, 1];
    const turn = q === 1 ? -1 : 1;
    const lean = cell === GROUND.fern || cell === GROUND.bracken ? .56 : cell === GROUND.sasa[0] || cell === GROUND.sasa[1] ? .28 : .42;
    const tip = bank ? 1 - .081 * q : 1;
    for (const t of rows) for (const s of columns) {
      const lift = low ? Math.min(1, t * 3.2) : t;
      const bend = bank ? turn * (lean * lift * lift + s * s * (.14 + .13 * lift)) : 0;
      const spread = bank ? .74 + .22 * Math.sin(Math.PI * lift) : 1;
      const across = s * Math.min(spread, Math.sqrt(1 - bend * bend));
      const height = t * tip * (bank ? 1 - .105 * s * s + .051 * s * turn : 1);
      position.push((cx * across - cz * bend) * radius, height, (cz * across + cx * bend) * radius);
      // The outer blades see the open sky, with cool occlusion around
      // the root. Retain the existing crown model for light through them.
      const lateral = bank ? .71 * across : 0, depth = bank ? .17 * turn + .61 * bend : .45;
      const n = new THREE.Vector3(cx * lateral - cz * depth, .9, cz * lateral + cx * depth).normalize();
      normal.push(n.x, n.y, n.z);
      uv.push(THREE.MathUtils.lerp(cell[0], cell[2], .5 + .5 * s), THREE.MathUtils.lerp(cell[1], cell[3], t));
      const shade = bank ? .48 + .66 * Math.sqrt(lift) + .14 * s * s - .041 * q : .62 + .38 * t;
      color.push(shade * (bank ? .92 + .14 * lift : 1), shade, shade * (bank ? 1.1 - .16 * lift : 1));
      crown.push(0, low ? .11 : .25, 0, packCrown(radius, low ? .18 : .39));
    }
    for (let j = 1; j < rows.length; j++) for (let i = 1; i < columns.length; i++) {
      const b = base + j * columns.length + i, a = b - columns.length;
      index.push(a - 1, a, b, a - 1, b, b - 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('natureCrown', new THREE.Float32BufferAttribute(crown, 4));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
}

/** How much of its height a tuft keeps at a distance `d` (m) from the camera. */
export function groundFade(d: number): number {
  return 1 - THREE.MathUtils.smoothstep(d, FADE_FROM, FADE_TO);
}

export class GroundCover {
  readonly group = new THREE.Group();
  /** The fallen leaves on the autumn roads (round 27, fourth pass), laid with the verges. */
  readonly leaves = new RoadLeaves();
  /** The leaves in the air over them (fifth pass). */
  readonly air = new AirLeaves();
  private meshes: THREE.InstancedMesh[] = [];
  private plan: Float32Array = new Float32Array(0);
  /**
   * Per plant, its turn about the vertical as three's Matrix4.compose works it from the quaternion (sixth pass): yy and
   * wy of the half angle's sine y and cosine w (yy = y * 2y, wy = w * 2y), worked once a course rather than every relay.
   */
  private turn: Float64Array = new Float64Array(0);
  private season: GroundSeason | null = null;
  private readonly last = new THREE.Vector3(Infinity, 0, 0);
  private readonly counts = new Int32Array(GROUND_TEMPLATES);
  /** The course's loop (a circuit's progress keeps counting across laps: the window wraps; review, round 27). */
  private circuit = false;
  private length = 0;

  constructor() { this.group.name = 'Round 27 ground cover'; this.group.add(this.leaves.group, this.air.group); }

  /** Plans a course's ground cover (null clears it). */
  setCourse(site: GroundSite | null): void {
    this.plan = site ? planGroundCover(site) : new Float32Array(0);
    this.turn = new Float64Array(this.plan.length / GROUND_STRIDE * 2);
    for (let i = 0; i < this.turn.length / 2; i++) {
      const half = this.plan[i * GROUND_STRIDE + 3]! / 2, y = Math.sin(half), w = Math.cos(half), y2 = y + y;
      this.turn[i * 2] = y * y2; this.turn[i * 2 + 1] = w * y2;
    }
    this.circuit = !!site?.circuit; this.length = site?.length ?? 0;
    this.last.set(Infinity, 0, 0);
    const leaves = site && site.season === 'autumn' && site.litter?.length ? { ...site, ranges: site.litter } : null;
    this.leaves.setCourse(leaves);
    this.air.setCourse(leaves);
    if (!site) { for (const mesh of this.meshes) mesh.count = 0; return; }
    if (this.season !== site.season) {
      for (const mesh of this.meshes) { this.group.remove(mesh); mesh.geometry.dispose(); mesh.dispose(); }
      const tufts = templateCells(site.season).map(cells => groundTuft(cells, cardWidth(site.season), true));
      if (site.season === 'autumn') tufts.push(mapleScrub());
      this.meshes = tufts.map((geometry, i) => {
        const { foliage, depth } = natureMaterials(i === SCRUB ? 'mountain' : 'ground');
        const mesh = new THREE.InstancedMesh(geometry, foliage, CAPACITY);
        mesh.name = `Ground cover ${['grass', 'sasa', 'fern', 'weeds', 'leaf heaps', 'maple thickets'][i]}`;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(THREE.DynamicDrawUsage);
        mesh.customDepthMaterial = depth;
        mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.count = 0;
        this.group.add(mesh);
        return mesh;
      });
      this.season = site.season;
    }
  }

  /**
   * Lays the tufts near the camera (at `progress` along the road) once it has moved RELAY metres. A circuit's progress
   * counts on across laps: the window is taken at its place on the loop, in two runs where it crosses the start.
   */
  place(progress: number, camera: THREE.Vector3, time = 0, cars: readonly AirCar[] = []): void {
    this.leaves.place(progress);
    this.air.update(progress, camera, time, cars);
    const n = this.plan.length / GROUND_STRIDE;
    if (!n || !this.meshes.length || camera.distanceToSquared(this.last) < RELAY * RELAY) return;
    this.last.copy(camera);
    this.counts.fill(0);
    if (this.circuit && this.length > 0) {
      const at = ((progress % this.length) + this.length) % this.length, from = at - BEHIND, to = at + AHEAD;
      this.lay(Math.max(0, from), Math.min(this.length, to), camera);
      if (from < 0) this.lay(from + this.length, this.length, camera);
      if (to > this.length) this.lay(0, to - this.length, camera);
    } else this.lay(progress - BEHIND, progress + AHEAD, camera);
    for (let t = 0; t < this.meshes.length; t++) {
      const mesh = this.meshes[t]!;
      mesh.count = this.counts[t]!;
      mesh.instanceMatrix.clearUpdateRanges(); mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16); mesh.instanceMatrix.needsUpdate = true;
      const colours = mesh.instanceColor!;
      colours.clearUpdateRanges(); colours.addUpdateRange(0, mesh.count * 3); colours.needsUpdate = true;
    }
  }

  /**
   * Adds the plants whose progress lies in [from, to] (the plan is sorted by progress). Each plant's matrix is written
   * as three's compose writes it for a turn about the vertical and an even scale (sixth pass: the same numbers, without
   * the quaternion and the general product for each plant on every relay).
   */
  private lay(from: number, to: number, camera: THREE.Vector3): void {
    const plan = this.plan, turn = this.turn, n = plan.length / GROUND_STRIDE;
    // The first plant at or past the run's start.
    let lo = 0, hi = n;
    while (lo < hi) { const mid = (lo + hi) >>> 1; if (plan[mid * GROUND_STRIDE + 9]! < from) lo = mid + 1; else hi = mid; }
    for (let i = lo; i < n; i++) {
      const o = i * GROUND_STRIDE;
      if (plan[o + 9]! > to) break;
      const dx = plan[o]! - camera.x, dy = plan[o + 1]! - camera.y, dz = plan[o + 2]! - camera.z;
      const keep = groundFade(Math.sqrt(dx * dx + dy * dy + dz * dz));
      const template = plan[o + 5]!, mesh = this.meshes[template]!, slot = this.counts[template]!;
      if (keep <= 0 || slot >= CAPACITY) continue;
      const s = plan[o + 4]! * keep, yy = turn[i * 2]!, wy = turn[i * 2 + 1]!;
      const m = mesh.instanceMatrix.array as Float32Array, at = slot * 16, colours = mesh.instanceColor!.array as Float32Array;
      m[at] = (1 - yy) * s; m[at + 1] = 0; m[at + 2] = -wy * s; m[at + 3] = 0;
      m[at + 4] = 0; m[at + 5] = s; m[at + 6] = 0; m[at + 7] = 0;
      m[at + 8] = wy * s; m[at + 9] = 0; m[at + 10] = (1 - yy) * s; m[at + 11] = 0;
      m[at + 12] = plan[o]!; m[at + 13] = plan[o + 1]!; m[at + 14] = plan[o + 2]!; m[at + 15] = 1;
      colours[slot * 3] = plan[o + 6]!; colours[slot * 3 + 1] = plan[o + 7]!; colours[slot * 3 + 2] = plan[o + 8]!;
      this.counts[template] = slot + 1;
    }
  }
}
