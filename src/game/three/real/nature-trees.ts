import * as THREE from 'three';
import { seeded } from '../period-city/layout';
import { realOptions } from './options';
import { scannedSurface } from '../surfaces';
import { decorateRealGloss } from './gloss';
import { realLight } from './light-state';
import { updateRealWater } from './nature-water';
import { updateRealTerrain } from './nature-terrain';
import { shareWorldGiUniforms, WORLD_GI_GLSL } from '../world-gi';
import { updateRealLitter } from './nature-litter';

/**
 * Round 26 (NATURE), the real picture's street trees: the species 1986 Tokyo planted along its streets, built as
 * photographed trees rather than game props.
 *
 * - ginkgo (イチョウ, Ginkgo biloba): a central leader with whorled laterals, the young street tree's narrow cone;
 * - keyaki (ケヤキ, Zelkova serrata): a short trunk forking into many upswept limbs, the avenue tree's vase;
 * - plane (スズカケノキ, Platanus): forked limbs at about 40 degrees, a rounded crown of large leaves;
 * - cherry (ソメイヨシノ, Prunus x yedoensis): a low fork into wide, spreading limbs, a broad flat crown (summer leaf).
 *
 * Each is a real branching tree (trunk and three orders of tapered tubes with bark UVs) whose crown is a few hundred
 * photographic leaf-cluster cards (Codex image_gen atlases under public/assets/r26/nature/), lit as a mass: card normals
 * lean toward the crown's outside, the crown's inside is dark, and a street lamp's light reaches only the leaves on its
 * side of the crown (a restrained lobe, never the whole crown), with light through the thin leaves. Three levels of
 * detail share one bark and one foliage material, so `TreeBatch` instances every tree of a kind in one draw per level.
 *
 * Nothing here draws in the pixel or clean pictures: world.ts builds these trees only while `isRealPicture()`.
 */
export type StreetSpecies = 'ginkgo' | 'keyaki' | 'plane' | 'cherry';
export const STREET_SPECIES: readonly StreetSpecies[] = ['ginkgo', 'keyaki', 'plane', 'cherry'];

/** Live switches (`window.__soraReal.configure('nature', {...})`). */
export const natureOptions = realOptions('nature', {
  /** Light of the lamps through and onto the leaves near them (0: none). */
  lampLeaves: 1,
  /** Share of a lamp's light that passes through a thin leaf (yellow-green glow) on top of what it reflects. */
  translucency: .9,
  /** How dark the inside of a crown is (0: evenly lit cards, 1: full self-shadowing). */
  crownDark: 1,
  /** Wind sway (0: still). */
  wind: 1,
  /** Wet highlights on leaves and bark in rain (0: dry look). */
  wetSheen: 1,
  /** Alpha cutoff of the leaf cards at full resolution (coverage-preserving per mip level below it). */
  leafCutoff: .5,
  /** A lamp head's light on the leaves and bark beside it (scene-linear at a metre). */
  lampGain: 3,
  /**
   * The share of three's spot lights (lamp pools, shop spots, head lamps) the trees take. LIGHT moves the lamp pools and
   * shop spots to analytic fields in the real picture; the lamps reach the crowns through the lamp heads above instead
   * (one fixture, one light), so the spot cones, which blew the bark under them out white, keep only a share.
   */
  spotShare: .3,
  /** Street-tree size (1: the template's 12 m before world.ts's .62-.76 planting scale). */
  treeScale: .86,
  /** The sky's light on the crowns at night (1: as on any other surface): crowns stand dark against the night sky. */
  ambient: .45,
  /**
   * Blossom only. A lamp's light on the pale petals beside it, over the leaves' (petals scatter nearly all of it: the
   * clusters nearest a lamp head glow pale pink-white, falling to dim away from it).
   */
  blossomLamp: 6,
  /** Blossom only: the street's bounce light (the world's fill, as on the walls) on the petals, less inside the crown. */
  blossomFill: 2.5,
  /** Blossom only: the petals' albedo over the photograph's (Yoshino petals are nearly white). */
  blossomAlbedo: 1.3,
});

/** Template height (m): world.ts scales the kerb trees by .62-.76, so these stand 7.5-9 m on the street. */
const TEMPLATE_HEIGHT = 12;
const TAU = Math.PI * 2;
type V3 = THREE.Vector3;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- geometry

/** One mesh's streams. */
class Streams {
  readonly position: number[] = []; readonly normal: number[] = []; readonly uv: number[] = []; readonly color: number[] = [];
  /** Leaves: crown centre (template frame) and radius, for the lamp lobe and the dark interior. */
  readonly crown: number[] = [];
  readonly index: number[] = [];
  get count(): number { return this.position.length / 3; }
  geometry(leaves: boolean): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    if (leaves) g.setAttribute('natureCrown', new THREE.Float32BufferAttribute(this.crown, 4));
    g.setIndex(this.index); g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}

/** A tapered tube along a polyline (bark UVs: u round the circumference, v metres along it / 1.6). */
function tube(s: Streams, points: readonly V3[], radii: readonly number[], sides: number, tint: readonly [number, number, number], shade: number): void {
  const frames: { t: V3; n: V3; b: V3 }[] = [];
  let reference = Math.abs(points[1]!.clone().sub(points[0]!).normalize().y) < .9 ? v3(0, 1, 0) : v3(1, 0, 0);
  for (let i = 0; i < points.length; i++) {
    const t = points[Math.min(points.length - 1, i + 1)]!.clone().sub(points[Math.max(0, i - 1)]!).normalize();
    const n = v3().crossVectors(reference, t).normalize(), b = v3().crossVectors(t, n);
    reference = b.clone();
    frames.push({ t, n, b });
  }
  let along = 0;
  const base = s.count, p = v3(), normal = v3();
  for (let i = 0; i < points.length; i++) {
    if (i) along += points[i]!.distanceTo(points[i - 1]!);
    const r = radii[i]!, { n, b } = frames[i]!;
    // Around the circumference: enough bark repeats that a 30 cm trunk shows its furrows at their real size.
    const around = Math.max(1, Math.round(r * TAU / .5));
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * TAU;
      normal.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a));
      p.copy(points[i]!).addScaledVector(normal, r);
      s.position.push(p.x, p.y, p.z); s.normal.push(normal.x, normal.y, normal.z);
      s.uv.push(k / sides * around, along / 1.6);
      // Darker toward the foot (the ground's and the crown's shade).
      const foot = .62 + .38 * Math.min(1, Math.max(0, points[i]!.y / 3));
      s.color.push(tint[0] * shade * foot, tint[1] * shade * foot, tint[2] * shade * foot);
      s.crown.push(0, 0, 0, 0);
    }
  }
  for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < sides; k++) {
    const a = base + i * (sides + 1) + k, b = a + sides + 1;
    // Counter-clockwise seen from outside: the face normals agree with the authored ones (FrontSide shows the near wall).
    s.index.push(a, a + 1, b, a + 1, b + 1, b);
  }
}

/** A curved limb: from `from` along `dir`, bending toward `bend` (unit) by its end; returns its points. */
function limbPoints(from: V3, dir: V3, length: number, bend: V3, bendAmount: number, segments: number, random: () => number, crook = .12): V3[] {
  const points = [from.clone()], d = dir.clone().normalize(), p = from.clone();
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    d.lerp(bend, bendAmount / segments).normalize();
    d.x += (random() - .5) * crook; d.y += (random() - .5) * crook * .5; d.z += (random() - .5) * crook; d.normalize();
    p.addScaledVector(d, length / segments);
    points.push(p.clone());
    void t;
  }
  return points;
}

/** UV rectangles of a 2048 atlas of 4 x 4 cells of 512 (flipY): row r, column c. */
function atlasCell(row: number, column: number): Cell {
  return [column / 4, 1 - (row + 1) / 4, (column + 1) / 4, 1 - row / 4];
}
type Cell = readonly [number, number, number, number];
/** UV rectangle of a 1024 atlas of 2 x 2 cells of 512 (the blossom's): row r, column c. */
function halfCell(row: number, column: number): Cell {
  return [column / 2, 1 - (row + 1) / 2, (column + 1) / 2, 1 - row / 2];
}
/**
 * The foliage atlases: Tokyo's street species and shrubs; the mountain forests' species and verge plants; the spring
 * cherry's blossom (Somei-Yoshino clusters).
 */
export type NatureAtlas = 'street' | 'mountain' | 'blossom';
/** Texels across each atlas (cells of 512 in all three). */
const ATLAS_SIZE: Record<NatureAtlas, number> = { street: 2048, mountain: 2048, blossom: 1024 };
/** Every tree kind: the street species, the mountain forests' broadleaves and sugi, and the cherry in blossom. */
export type TreeKind = StreetSpecies | 'oak' | 'beech' | 'maple' | 'sugi' | 'sakura';
const LEAF_CELLS: Record<TreeKind | 'shrub', readonly Cell[]> = {
  ginkgo: [0, 1, 2, 3].map(c => atlasCell(0, c)),
  keyaki: [0, 1, 2, 3].map(c => atlasCell(1, c)),
  plane: [0, 1, 2, 3].map(c => atlasCell(2, c)),
  cherry: [0, 1].map(c => atlasCell(3, c)),
  shrub: [2, 3].map(c => atlasCell(3, c)),
  // mountain-leaves: sugi sprays; maples crimson, scarlet, orange, gold; beech (autumn) and mizunara oak (summer).
  sugi: [0, 1, 2, 3].map(c => atlasCell(0, c)),
  maple: [0, 1, 2, 3].map(c => atlasCell(1, c)),
  beech: [0, 1].map(c => atlasCell(2, c)),
  oak: [2, 3].map(c => atlasCell(2, c)),
  // blossom-leaves: a dense mass, a spray along its twig, a looser cluster with more twig, a cluster with bronze leaves.
  sakura: [halfCell(0, 0), halfCell(0, 1), halfCell(1, 0), halfCell(1, 1)],
};
const ATLAS_OF: Record<TreeKind, NatureAtlas> = { ginkgo: 'street', keyaki: 'street', plane: 'street', cherry: 'street',
  oak: 'mountain', beech: 'mountain', maple: 'mountain', sugi: 'mountain', sakura: 'blossom' };
/** Verge plants of the mountain atlas (row 3): kumazasa, fern, susuki leaves, mixed weeds. */
export const VERGE_CELLS: readonly Cell[] = [0, 1, 2, 3].map(c => atlasCell(3, c));

/**
 * The crown's ellipsoid in one float (the leaves' natureCrown.w): its horizontal radius in centimetres (integer part)
 * and its horizontal-to-vertical ratio over ten (fraction), so a broad flat crown (a cherry's umbrella) is not taken for
 * a sphere whose top and underside would count as its dark inside.
 */
export function packCrown(horizontal: number, vertical = horizontal): number {
  return Math.round(horizontal * 100) + Math.min(.999, Math.max(.01, horizontal / vertical / 10));
}

/** One leaf-cluster card, a quad of half-size `size` facing `facing` turned `turn` in its plane. */
function card(s: Streams, c: V3, facing: V3, volume: V3, size: number, turn: number, uv: readonly number[], shade: THREE.Color,
  crown: V3, crownRadius: number): void {
  const helper = Math.abs(facing.y) < .95 ? v3(0, 1, 0) : v3(1, 0, 0);
  const across = v3().crossVectors(helper, facing).normalize(), up = v3().crossVectors(facing, across);
  const a = across.clone().multiplyScalar(Math.cos(turn)).addScaledVector(up, Math.sin(turn)).multiplyScalar(size);
  const b = up.clone().multiplyScalar(Math.cos(turn)).addScaledVector(across, -Math.sin(turn)).multiplyScalar(size);
  // The lighting normal leans to the crown's outside: a crown shades as a mass, not as a scatter of planes.
  const n = facing.clone().multiplyScalar(.3).addScaledVector(volume, .7).normalize();
  const [u0, v0, u1, v1] = uv as [number, number, number, number], base = s.count, p = v3();
  const corners: [number, number, number, number][] = [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]];
  for (const [x, y, u, v] of corners) {
    p.copy(c).addScaledVector(a, x).addScaledVector(b, y);
    s.position.push(p.x, p.y, p.z); s.normal.push(n.x, n.y, n.z); s.uv.push(u, v);
    s.color.push(shade.r, shade.g, shade.b); s.crown.push(crown.x, crown.y, crown.z, crownRadius);
  }
  s.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

interface Twig { at: V3; dir: V3; level: number }
/** Level of detail: tube sides per branch order, how deep the branching goes, the card count and size factor. */
interface Detail { sides: readonly number[]; depth: number; cards: number; cardScale: number; segments: number }
const DETAIL: readonly Detail[] = [
  { sides: [9, 6, 4, 3], depth: 3, cards: 1, cardScale: 1, segments: 6 },
  { sides: [6, 4, 3, 3], depth: 2, cards: .42, cardScale: 1.45, segments: 3 },
  { sides: [5, 3, 3, 3], depth: 1, cards: .12, cardScale: 2.6, segments: 2 },
];

interface SpeciesShape {
  /** Height where the trunk forks (vase/spreading) or the crown begins (a leader). */
  readonly fork: number;
  /** Leader: the trunk runs on to the top and the limbs are whorled laterals. */
  readonly leader: boolean;
  readonly limbs: readonly [number, number];
  /** Limb angle from the vertical (radians). */
  readonly angle: readonly [number, number];
  readonly trunkRadius: number;
  /** Crown: centre height, horizontal and vertical radius (template metres). */
  readonly crown: readonly [number, number, number];
  readonly cards: number; readonly cardSize: readonly [number, number];
  /** Bark tint over the bark tile (linear multipliers). */
  readonly bark: readonly [number, number, number];
  readonly leaves: readonly [number, number, number];
  /** Tree height (the template's 12 m unless given). */
  readonly height?: number;
}
const SHAPES: Record<Exclude<TreeKind, 'sugi'>, SpeciesShape> = {
  ginkgo: { fork: 2.6, leader: true, limbs: [12, 15], angle: [.85, 1.15], trunkRadius: .3, crown: [7.2, 3.1, 4.8], cards: 300, cardSize: [.62, .9], bark: [.9, .88, .85], leaves: [.95, 1, .9] },
  keyaki: { fork: 2.9, leader: false, limbs: [6, 8], angle: [.32, .6], trunkRadius: .34, crown: [8, 4.4, 3.8], cards: 340, cardSize: [.72, 1.05], bark: [1, 1, 1], leaves: [.95, 1, .92] },
  plane: { fork: 3.2, leader: false, limbs: [4, 6], angle: [.55, .8], trunkRadius: .36, crown: [7.8, 4.3, 3.9], cards: 300, cardSize: [.75, 1.1], bark: [1.12, 1.08, .98], leaves: [1, 1, .92] },
  cherry: { fork: 2.5, leader: false, limbs: [5, 7], angle: [.55, .85], trunkRadius: .32, crown: [6.6, 4.6, 2.8], cards: 300, cardSize: [.7, 1.0], bark: [.72, .6, .58], leaves: [1, .98, .92] },
  // The mountain woods' broadleaves, about 13 m (forest-mass.ts's own): a taller bare trunk under a rounded crown.
  oak: { fork: 4.2, leader: false, limbs: [4, 6], angle: [.4, .7], trunkRadius: .36, crown: [8.6, 4.3, 3.6], cards: 300, cardSize: [.8, 1.15], bark: [.75, .74, .72], leaves: [.92, .96, .9], height: 13 },
  beech: { fork: 4.6, leader: false, limbs: [4, 6], angle: [.35, .6], trunkRadius: .34, crown: [9, 4, 3.9], cards: 300, cardSize: [.8, 1.15], bark: [1.15, 1.15, 1.12], leaves: [1, .96, .9], height: 13.5 },
  maple: { fork: 2.2, leader: false, limbs: [3, 5], angle: [.7, 1.0], trunkRadius: .26, crown: [5.6, 4, 2.6], cards: 620, cardSize: [.34, .52], bark: [.55, .52, .5], leaves: [1, .97, .95], height: 9 },
  // An old Somei-Yoshino in full bloom (Chidorigafuchi, Nikko's Sakura Pass): a low fork into a few thick limbs
  // spreading wide, an umbrella of blossom clusters with gaps through it, the dark wet bark of a cherry.
  sakura: { fork: 2.2, leader: false, limbs: [5, 7], angle: [.6, .9], trunkRadius: .38, crown: [5.6, 4.4, 2.4], cards: 420, cardSize: [.5, .78], bark: [.5, .44, .44], leaves: [1, 1, 1], height: 9 },
};

/** One tree at one level of detail: bark and leaves, in the template frame (y up, base at 0, about 12 m tall). */
export function buildStreetTree(species: TreeKind, seed: number, level: 0 | 1 | 2): { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
  if (species === 'sugi') return buildSugi(seed, level);
  const shape = SHAPES[species], detail = DETAIL[level]!, random = seeded(seed * 7919 + 17), bark = new Streams(), leaves = new Streams();
  // Every level grows the same tree: the structure (and the random numbers it takes) is always the nearest level's, the
  // coarser levels draw fewer orders of wood with fewer segments and a subset of its cards (larger), so nothing jumps
  // when a tree changes level.
  const full = DETAIL[0]!, step = Math.max(1, Math.round(full.segments / detail.segments));
  const thin = <T>(list: T[]): T[] => list.filter((_, i) => i % step === 0 || i === list.length - 1);
  const HEIGHT = shape.height ?? TEMPLATE_HEIGHT;
  const crownCentre = v3(0, shape.crown[0], 0), [, crownX, crownY] = shape.crown;
  const twigs: Twig[] = [];
  const lean = v3((random() - .5) * .12, 1, (random() - .5) * .12).normalize();
  // The trunk: to the fork, or to the top for a leader.
  const trunkTop = shape.leader ? HEIGHT * .93 : shape.fork;
  const trunkPoints = limbPoints(v3(0, -.35, 0), lean, trunkTop + .35, v3(0, 1, 0), .2, Math.max(2, full.segments), random);
  const trunkRadii = trunkPoints.map((_, i) => {
    const t = i / (trunkPoints.length - 1);
    // Root flare at the foot, then the taper (a leader thins to a whip at the top).
    return shape.trunkRadius * (1 + .35 * Math.max(0, 1 - t * 6)) * (shape.leader ? 1 - .82 * t : 1 - .25 * t);
  });
  tube(bark, thin(trunkPoints), thin(trunkRadii), detail.sides[0]!, shape.bark, 1);
  const along = (points: V3[], t: number) => {
    const f = t * (points.length - 1), i = Math.min(points.length - 2, Math.floor(f));
    return points[i]!.clone().lerp(points[i + 1]!, f - i);
  };
  /** A branch and (to `depth`) its children; twigs at its ends carry the leaf cards. */
  const inside = (p: V3) => Math.hypot(p.x / crownX, (p.y - crownCentre.y) / crownY, p.z / crownX);
  const branch = (from: V3, dir: V3, length: number, radius: number, order: number) => {
    // A branch ends inside the crown's envelope (its twigs carry the outer leaves), so no bare wood pokes out of it.
    for (let k = 0; k < 6 && inside(from.clone().addScaledVector(dir, length)) > .95; k++) length *= .8;
    const out = v3(dir.x, 0, dir.z).normalize();
    // Limbs curve upward toward their ends (a vase), laterals of a leader droop a little and rise at the tips.
    const bend = shape.leader ? v3(out.x * .6, .8, out.z * .6).normalize() : v3(out.x * .4, 1, out.z * .4).normalize();
    // Limbs and branches kink at every segment (a pruned street tree's wood is never straight).
    const points = limbPoints(from, dir, length, bend, shape.leader ? .25 : .35, Math.max(2, full.segments - order + 1), random, .38);
    const radii = points.map((_, i) => radius * (1 - .7 * i / (points.length - 1)));
    const tone = .95 + random() * .1;
    if (order <= detail.depth && detail.sides[order]) tube(bark, thin(points), thin(radii), detail.sides[order]!, shape.bark, tone);
    if (order >= full.depth) { twigs.push({ at: points.at(-1)!, dir: points.at(-1)!.clone().sub(points.at(-2)!).normalize(), level: order }); return; }
    const children = order === 0 ? 3 + Math.floor(random() * 2) : 2 + Math.floor(random() * 2);
    for (let k = 0; k < children; k++) {
      const t = .35 + .6 * (k + random() * .6) / children, at = along(points, t);
      const yaw = Math.atan2(out.z, out.x) + (random() - .5) * 2.2, up = .25 + random() * .7;
      const childDir = v3(Math.cos(yaw) * Math.cos(up), Math.sin(up), Math.sin(yaw) * Math.cos(up)).lerp(dir, .3).normalize();
      branch(at, childDir, length * (.45 + random() * .2), radius * .55, order + 1);
      // Twigs along the branch too, so the crown fills from inside, not only at the tips.
      if (order + 1 >= full.depth) twigs.push({ at, dir: childDir, level: order + 1 });
    }
    twigs.push({ at: points.at(-1)!, dir: points.at(-1)!.clone().sub(points.at(-2)!).normalize(), level: order });
  };
  const limbs = shape.limbs[0] + Math.floor(random() * (shape.limbs[1] - shape.limbs[0] + 1)), spin = random() * TAU;
  for (let i = 0; i < limbs; i++) {
    const yaw = spin + i / limbs * TAU * (shape.leader ? 2.4 : 1) + (random() - .5) * .6;
    const angle = shape.angle[0] + random() * (shape.angle[1] - shape.angle[0]);
    let from: V3, length: number;
    if (shape.leader) {
      // Whorled laterals up the leader, shorter toward the top (a cone).
      const t = (i + random() * .5) / limbs, y = shape.fork + t * (HEIGHT * .9 - shape.fork);
      from = along(trunkPoints, (y + .35) / (trunkTop + .35));
      length = crownX * (1.15 - .9 * t) + .5;
    } else {
      from = trunkPoints.at(-1)!.clone().add(v3((random() - .5) * .3, -random() * .5, (random() - .5) * .3));
      length = Math.hypot(crownX * .75, (shape.crown[0] + crownY * .55 - from.y)) * (.75 + random() * .15) / Math.max(.5, Math.cos(angle * .5));
    }
    const dir = v3(Math.cos(yaw) * Math.sin(angle), Math.cos(angle), Math.sin(yaw) * Math.sin(angle)).normalize();
    branch(from, dir, length, shape.trunkRadius * (shape.leader ? .3 : .44), 1);
  }
  // Leaf cards on the twigs: a card at each twig and a share spread around it, kept inside the crown's ellipsoid.
  const total = Math.max(14, Math.round(shape.cards * detail.cards)), cells = LEAF_CELLS[species];
  const shade = new THREE.Color(), facing = v3(), volume = v3(), c = v3();
  for (let k = 0; k < total; k++) {
    const twig = twigs[Math.floor(random() * twigs.length)]!;
    // The spread is the nearest level's, so a card kept at a coarser level stays where it was (only larger).
    const spread = .45 + .5 * full.cardScale;
    c.copy(twig.at).add(v3((random() - .5) * spread * 1.6, (random() - .35) * spread, (random() - .5) * spread * 1.6));
    // Keep the card inside the crown envelope (a little beyond it for a ragged silhouette).
    const rel = c.clone().sub(crownCentre), e = Math.hypot(rel.x / crownX, rel.y / crownY, rel.z / crownX);
    if (e > 1.08) c.copy(crownCentre).add(rel.multiplyScalar(1.08 / e));
    volume.copy(c).sub(crownCentre).set(volume.x / crownX, volume.y / crownY * 1.2 + .25, volume.z / crownX).normalize();
    facing.set(volume.x * .6 + (random() - .5) * .9, .7 + random() * .6, volume.z * .6 + (random() - .5) * .9).normalize();
    if (random() < .3) facing.set(random() - .5, (random() - .5) * .4, random() - .5).normalize();
    // The inside of the crown is in its own shade; the top and the outer shell take the light.
    const radial = Math.min(1.1, Math.hypot((c.x - crownCentre.x) / crownX, (c.y - crownCentre.y) / crownY, (c.z - crownCentre.z) / crownX));
    const height01 = THREE.MathUtils.clamp((c.y - (shape.crown[0] - crownY)) / (2 * crownY), 0, 1);
    const ao = THREE.MathUtils.clamp(.3 + .7 * Math.pow(radial, 1.6), .3, 1) * (.8 + .2 * height01);
    const tint = .88 + random() * .2;
    shade.setRGB(shape.leaves[0] * tint * ao, shape.leaves[1] * tint * ao, shape.leaves[2] * tint * ao);
    // A maple's leaves turn unevenly: each cluster its own depth of colour, crimson to scarlet (the photograph's hue,
    // shifted by the card's blue and green), so no two read as one flat colour.
    if (species === 'maple') { const turn = random(); shade.multiply(new THREE.Color(.78 + .3 * turn, .8 + .4 * random(), .7 + .55 * (1 - turn))); }
    const size = (shape.cardSize[0] + random() * (shape.cardSize[1] - shape.cardSize[0])) * detail.cardScale;
    card(leaves, c, facing, volume, size, random() * TAU, cells[Math.floor(random() * cells.length)]!, shade, crownCentre, packCrown(crownX, crownY));
  }
  return { bark: bark.geometry(false), leaves: leaves.geometry(true) };
}

/**
 * A sugi (Cryptomeria) about 20 m tall, as forest-mass.ts's: a straight russet trunk and, from a third of its height,
 * whorls of short branches each hung with drooping spray cards facing out, the crown narrowing to a spire. About 190
 * cards at the nearest level.
 */
function buildSugi(seed: number, level: 0 | 1 | 2): { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
  const random = seeded(seed * 4243 + 5), detail = DETAIL[level]!, bark = new Streams(), leaves = new Streams(), height = 20;
  const tint = [1.05, .78, .62] as const, cells = LEAF_CELLS.sugi;
  const trunk = [v3(0, -.5, 0), v3(0, height * .35, 0), v3((random() - .5) * .2, height * .7, (random() - .5) * .2), v3(0, height * .99, 0)];
  tube(bark, trunk, [.46, .34, .2, .04], detail.sides[0]!, tint, 1);
  const crownBase = height * (.3 + random() * .06), crownCentre = v3(0, (crownBase + height) / 2, 0), crownRadius = (height - crownBase) / 2;
  // Every level takes the same random numbers (the nearest level's whorls); the coarser ones draw every second or third
  // whorl, fewer branches in each and one larger spray per branch, so nothing jumps when a tree changes level.
  const keepWhorl = [1, 2, 3][level]!, perWhorl = [5, 4, 3][level]!;
  const shade = new THREE.Color(), facing = v3(), volume = v3(), c = v3();
  for (let y = crownBase, whorl = 0; y < height * .97; y += .75 * (.85 + random() * .3), whorl++) {
    const t = (y - crownBase) / (height - crownBase), radius = 2.6 * Math.pow(1 - t, .9) + .35, spin = random() * TAU;
    for (let k = 0; k < 5; k++) {
      const yaw = spin + k / 5 * TAU + (random() - .5) * .5, out = v3(Math.cos(yaw), 0, Math.sin(yaw));
      const sprays = [0, 1].map(() => ({ turn: (random() - .5) * 1.4, lift: .15 + random() * .25, size: random() * .2, spin: (random() - .5) * .5, cell: random() }));
      if (whorl % keepWhorl || k >= perWhorl) continue;
      const tip = v3(out.x * radius, y - radius * .18, out.z * radius);
      if (level === 0) tube(bark, [v3(0, y, 0), tip], [.05 + .06 * (1 - t), .015], 3, tint, .9);
      for (let n = 0; n < (level === 0 ? 2 : 1); n++) {
        const spray = sprays[n]!, along = level === 0 ? .45 + n * .45 : .7;
        c.set(out.x * radius * along, y - radius * .2 * along - .35 * detail.cardScale, out.z * radius * along);
        volume.set(out.x, .35, out.z).normalize();
        facing.copy(out).applyAxisAngle(v3(0, 1, 0), spray.turn).setY(spray.lift).normalize();
        const ao = (.42 + .45 * along) * (.75 + .25 * t);
        shade.setRGB(ao, ao, ao);
        const size = (.55 + radius * .16 + spray.size) * detail.cardScale;
        card(leaves, c, facing, volume, size, spray.spin, cells[Math.floor(spray.cell * cells.length)]!, shade, crownCentre, packCrown(crownRadius));
      }
    }
  }
  // The spire.
  for (let k = 0; k < 3; k++) {
    const yaw = k / 3 * TAU;
    c.set(Math.cos(yaw) * .2, height * .95, Math.sin(yaw) * .2);
    volume.set(Math.cos(yaw), .8, Math.sin(yaw)).normalize();
    card(leaves, c, v3(Math.cos(yaw), .2, Math.sin(yaw)).normalize(), volume, .7 * detail.cardScale, 0, cells[k % 4]!, shade.setRGB(.95, .95, .95), crownCentre, packCrown(crownRadius));
  }
  return { bark: bark.geometry(false), leaves: leaves.geometry(true) };
}

// ---------------------------------------------------------------- materials

const BASE = (typeof import.meta !== 'undefined' && (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) || '/';
/** The lamp heads the leaves take light from (the nearest to a point ahead of the camera). */
export const NATURE_LAMPS = 16;
/** Coverage-preserving cutoffs of each atlas's mip levels 5-9 (scripts/r26-nature-alpha-levels.mjs at a .5 cutoff). */
const MIP_CUTOFF: Record<NatureAtlas, readonly number[]> = { street: [.5, .476, .45, .43, .374], mountain: [.482, .468, .42, .346, .331],
  blossom: [.5, .5, .495, .437, .4] };

/** Shared uniforms of every nature material (one object, so a frame's update reaches every program). */
export const natureUniforms = {
  natureTime: { value: 0 },
  natureWind: { value: 1 },
  natureWet: { value: 0 },
  natureLamps: { value: Array.from({ length: NATURE_LAMPS }, () => new THREE.Vector4()) },
  natureLampColour: { value: new THREE.Color(1, .62, .28) },
  natureLampLevel: { value: 0 },
  natureTranslucency: { value: .9 },
  natureCrownDark: { value: 1 },
  natureWetSheen: { value: 1 },
  natureCutoff: { value: .5 },
  natureSpotShare: { value: .3 },
  natureAmbient: { value: .45 },
  natureBlossomLamp: { value: 6 },
  natureBlossomFill: { value: 2.5 },
  natureBlossomAlbedo: { value: 1.3 },
};

/** Wind (template frame, before instancing): a slow sway growing with height, and a small leaf flutter. Shared by the
 * colour and shadow programs, so shadows never detach from their leaves. */
const WIND_GLSL = /* glsl */ `
  {
    vec3 natureOrigin = vec3(0.);
    #ifdef USE_INSTANCING
      natureOrigin = (modelMatrix * instanceMatrix)[3].xyz;
    #else
      natureOrigin = modelMatrix[3].xyz;
    #endif
    float naturePhase = dot(natureOrigin.xz, vec2(.37, .61));
    float natureBend = max(transformed.y - 1.8, 0.) / ${(TEMPLATE_HEIGHT - 1.8).toFixed(1)};
    natureBend = min(natureBend * natureBend, 1.6);
    float natureSway = sin(natureTime * .83 + naturePhase) * .62 + sin(natureTime * 1.61 + naturePhase * 1.7) * .28;
    transformed.xz += vec2(.8, .6) * (natureSway * .075 * natureBend * natureWind);
    #ifdef NATURE_LEAVES
      float natureFlutter = sin(natureTime * 2.3 + dot(transformed, vec3(1.7, 2.3, 1.1)));
      transformed += objectNormal * (natureFlutter * .018 * natureBend * natureWind);
    #endif
  }`;

/** The alpha test: the base cutoff at full resolution, lower on the coarse mips so crowns keep their coverage. */
const alphaGlsl = (atlas: NatureAtlas) => /* glsl */ `
  {
    vec2 natureTexel = vMapUv * ${ATLAS_SIZE[atlas].toFixed(1)};
    // The level the sampler reads under 8x anisotropic filtering: the minor axis, or the major one over 8.
    float natureMajor = max(length(dFdx(natureTexel)), length(dFdy(natureTexel))), natureMinor = min(length(dFdx(natureTexel)), length(dFdy(natureTexel)));
    float natureLod = log2(max(max(natureMajor * .125, natureMinor), 1e-4));
    float natureCut = natureCutoff;
${MIP_CUTOFF[atlas].map((cut, i) => `    natureCut = mix(natureCut, natureCutoff * ${(cut / .5).toFixed(3)}, clamp(natureLod - ${(4 + i).toFixed(1)}, 0., 1.));`).join('\n')}
    if (diffuseColor.a < natureCut) discard;
  }`;

const UNIFORMS_GLSL = /* glsl */ `
uniform float natureTime, natureWind, natureWet, natureLampLevel, natureTranslucency, natureCrownDark, natureWetSheen, natureCutoff, natureSpotShare, natureAmbient;
uniform float natureBlossomLamp, natureBlossomFill, natureBlossomAlbedo;
uniform vec4 natureLamps[${NATURE_LAMPS}];
uniform vec3 natureLampColour;`;

/**
 * The lamps' light at a vertex (world space), as a restrained lobe: falling with distance, taken mostly by leaves that
 * face the lamp, and darkened through the crown for leaves on its far side (`crown`: centre and radius, world). Returns
 * the light (rgb) and writes the light-weighted direction to it.
 */
const LAMP_GLSL = /* glsl */ `
vec3 natureLampLight(vec3 world, vec3 normal, vec4 crown, float aspect, out vec3 toward) {
  vec3 sum = vec3(0.); toward = vec3(0.);
  if (natureLampLevel <= 0.) return sum;
  for (int i = 0; i < ${NATURE_LAMPS}; i++) {
    vec4 lamp = natureLamps[i];
    if (lamp.w <= 0.) continue;
    vec3 to = lamp.xyz - world;
    float d2 = dot(to, to);
    if (d2 > 144.) continue;
    vec3 l = to * inversesqrt(max(d2, 1e-4));
    // Near the inverse square (a lamp lights the leaves round its head, not the whole crown), to nothing at 12 m.
    float fall = 1. - d2 / 144.; fall *= fall; fall /= .6 + d2 * .5;
    // A street lamp's optic throws its light down and out: little reaches leaves level with its head, less above it.
    float emit = mix(.1, 1., smoothstep(-.05, .55, l.y));
    float face = dot(normal, l) * .5 + .5; face *= face;
    #ifdef NATURE_PETALS
      // Blossom clusters cup every way on bare twigs: a lamp among them lights the near side of each, whichever way
      // the crown's shell faces.
      face = .35 + .65 * face;
    #endif
    float occlusion = 1.;
    if (crown.w > 0.) {
      // The leaves between: the length (in crown radii) of the segment from the leaf to the lamp inside the crown's
      // ellipsoid. Leaves on the lamp's side of the crown take its light; the inside and the far side stay dark.
      vec3 stretch = vec3(1., aspect, 1.);
      vec3 p = (world - crown.xyz) * stretch / crown.w, seg = to * stretch / crown.w;
      float reach = length(seg);
      vec3 dir = seg / max(reach, 1e-4);
      float b = dot(p, dir), c = dot(p, p) - 1., disc = b * b - c, path = 0.;
      if (disc > 0.) {
        float root = sqrt(disc);
        path = max(0., min(-b + root, reach) - max(-b - root, 0.));
      }
      #ifdef NATURE_PETALS
        // A cherry in bloom is a thin shell of clusters with sky between them: light reaches further in.
        occlusion = mix(1., exp(-1.4 * path), natureCrownDark);
      #else
        occlusion = mix(1., exp(-3.2 * path), natureCrownDark);
      #endif
    }
    float w = lamp.w * fall * emit * face * occlusion;
    sum += vec3(w); toward += l * w;
  }
  // A soft knee: the leaves beside a lamp glow, never burn white.
  float lit = sum.x * natureLampLevel;
  toward *= natureLampLevel / (1. + .45 * lit);
  return natureLampColour * (lit / (1. + .45 * lit));
}`;


const SPOT_GLSL = (shell: string) => /* glsl */ `
#if NUM_SPOT_LIGHTS > 0
void natureSpotInfo( const in SpotLight spot, const in vec3 position, out IncidentLight incident ) {
  getSpotLightInfo( spot, position, incident );
  incident.color *= natureSpotShare * ${shell};
}
#endif`;

type NatureMaterials = { foliage: THREE.MeshStandardMaterial; bark: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial; barkDepth: THREE.MeshDepthMaterial };
const shared = new Map<NatureAtlas, NatureMaterials>();
let barkShared: { bark: THREE.MeshStandardMaterial; barkDepth: THREE.MeshDepthMaterial } | null = null;

function loadTexture(file: string, colour: boolean, repeat: boolean): THREE.Texture {
  // Outside a browser (tests) a 1-texel stand-in.
  const texture = typeof document === 'undefined' ? new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
    : new THREE.TextureLoader().load(`${BASE}assets/r26/nature/${file}`);
  texture.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 8;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.name = `r26 nature ${file}`;
  return texture;
}

/** World position and normal of a vertex for the lamp loop (instanced or not), after `transformed` is final. */
const WORLD_GLSL = /* glsl */ `
    mat4 natureModel = modelMatrix;
    #ifdef USE_INSTANCING
      natureModel = modelMatrix * instanceMatrix;
    #endif
    vec3 natureWorld = (natureModel * vec4(transformed, 1.)).xyz;
    // three's normal (inverse-transpose of the instance and model scale), back from view to world.
    vec3 natureNormal = normalize((vec4(transformedNormal, 0.) * viewMatrix).xyz);`;

/** The materials shared by every street tree (and the planters' shrubs). */
export function natureMaterials(atlas: NatureAtlas = 'street'): NatureMaterials {
  const cached = shared.get(atlas);
  if (cached) return cached;
  const leafMap = loadTexture(`${atlas}-leaves-color.webp`, true, false), leafNormal = loadTexture(`${atlas}-leaves-normal.webp`, false, false);
  const foliage = new THREE.MeshStandardMaterial({ map: leafMap, normalMap: leafNormal, normalScale: new THREE.Vector2(.7, .7), vertexColors: true,
    alphaTest: .5, side: THREE.DoubleSide, roughness: .62, metalness: 0 });
  foliage.name = `r26-${atlas}-crown`;
  foliage.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, natureUniforms);
    shader.defines = { ...shader.defines, NATURE_LEAVES: '', ...(atlas === 'blossom' ? { NATURE_PETALS: '' } : {}) };
    // Pale petals over a lit street take its bounce light as the walls do (world-gi.ts's fill), so a cherry away from a
    // lamp still reads as dim pale blossom, not as a dark crown.
    if (atlas === 'blossom') {
      shareWorldGiUniforms(shader);
      shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${WORLD_GI_GLSL}\nvoid main() {`);
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\n${LAMP_GLSL}\nattribute vec4 natureCrown;\nvarying vec3 vNatureLamp;\nvarying vec3 vNatureToward;\nvarying float vNatureShell;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${WIND_GLSL}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
  {
${WORLD_GLSL}
    vec3 natureCrownWorld = (natureModel * vec4(natureCrown.xyz, 1.)).xyz;
    // The crown's ellipsoid (packCrown): horizontal radius, scaled as the tree is, and its flatness.
    float natureCrownRadius = floor(natureCrown.w) * .01 * (length(natureModel[0].xyz) + length(natureModel[1].xyz) + length(natureModel[2].xyz)) / 3.;
    float natureAspect = fract(natureCrown.w) * 10.;
    // How far out in the crown the leaf sits: the spot lights (head lamps) reach the outer shell, not the inside.
    vec3 natureFromCrown = (natureWorld - natureCrownWorld) * vec3(1., natureAspect, 1.);
    vNatureShell = mix(1., smoothstep(.45, .95, length(natureFromCrown) / max(natureCrownRadius, 1e-3)), natureCrownDark);
    vec3 natureToward;
    vNatureLamp = natureLampLight(natureWorld, natureNormal, vec4(natureCrownWorld, natureCrownRadius), natureAspect, natureToward);
    vNatureToward = (viewMatrix * vec4(natureToward, 0.)).xyz;
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\nvarying vec3 vNatureLamp;\nvarying vec3 vNatureToward;\nvarying float vNatureShell;`)
      .replace('#include <alphatest_fragment>', alphaGlsl(atlas))
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${SPOT_GLSL('vNatureShell')}`)
      .replace('#include <lights_fragment_begin>', '#define getSpotLightInfo( a, b, c ) natureSpotInfo( a, b, c )\n#include <lights_fragment_begin>\n#undef getSpotLightInfo')
      // A card's two faces share the crown's lighting normal (no flip to its back).
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      // The normal map read once: its alpha is the leaf's thinness (translucency below).
      .replace('#include <normal_fragment_maps>', 'vec4 natureNormalTexel = texture2D(normalMap, vNormalMapUv);\n' + THREE.ShaderChunk.normal_fragment_maps
        .replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN = natureNormalTexel.xyz * 2.0 - 1.0;'))
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, .3, natureWet * natureWetSheen);
#ifdef NATURE_PETALS
  // Yoshino petals are nearly white: the photograph's colour lifted, short of white.
  diffuseColor.rgb = min(diffuseColor.rgb * natureBlossomAlbedo, vec3(.92));
#endif`)
      // The sky's and the city glow's light: the crown's inside sees little of it, and at night the crowns stand dark
      // against the sky (natureAmbient), lit where a lamp reaches them.
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#ifdef NATURE_PETALS
  // Pale petals: the night sky's light as on any surface (they read pale grey under the city's clouds), a lighter inside,
  // and the lit street's bounce (the world's fill, LIGHT's level), less inside the crown.
  reflectedLight.indirectDiffuse *= mix(.65, 1., vNatureShell);
  totalEmissiveRadiance += diffuseColor.rgb * soraGiFill * (soraGiLevel.y * natureBlossomFill) * mix(.3, 1., vNatureShell);
#else
  reflectedLight.indirectDiffuse *= mix(1., natureAmbient, clamp(natureLampLevel, 0., 1.)) * mix(.4, 1., vNatureShell);
#endif`)
      .replace('#include <opaque_fragment>', /* glsl */ `
  {
    // The lamps' light on the leaves near them: what a leaf reflects, and (thin leaves) what passes through it,
    // greener and warmer (the leaf's colour twice over). Twigs (normal map alpha 0) take none through. Light through a
    // leaf shows only where the viewer looks through it toward the lamp, on the crown's outer leaves.
    float natureThin = natureNormalTexel.a;
    vec3 natureAlbedo = diffuseColor.rgb;
    float natureLampPower = length(vNatureToward);
    vec3 natureView = normalize(vViewPosition);
    float natureBack = natureLampPower > 1e-4 ? max(dot(-natureView, vNatureToward / natureLampPower), 0.) : 0.;
    float natureSeen = (.08 + .92 * natureBack * natureBack) * vNatureShell;
    #ifdef NATURE_PETALS
      // Pale petals pass about half the light they take, scarcely tinted.
      vec3 natureThrough = natureAlbedo * .5 * natureThin * natureTranslucency * natureSeen;
    #else
      vec3 natureThrough = natureAlbedo * natureAlbedo * 3.2 * natureThin * natureTranslucency * natureSeen;
    #endif
    #ifdef NATURE_PETALS
      outgoingLight += vNatureLamp * natureBlossomLamp * (natureAlbedo * .9 + natureThrough);
    #else
      outgoingLight += vNatureLamp * (natureAlbedo * .9 + natureThrough);
    #endif
    // The sun through the leaves (by day): the outer leaves glow in their own colour, twice over, where the viewer looks
    // through them toward the sun, each as thin as its photograph says; the crown's inside stays in its shade.
    #if NUM_DIR_LIGHTS > 0
      float natureSunBack = max(dot(-natureView, directionalLights[0].direction), 0.);
      natureSunBack *= natureSunBack; natureSunBack *= natureSunBack;
      outgoingLight += directionalLights[0].color * natureAlbedo * natureAlbedo * natureThin * natureTranslucency * natureSunBack
        * vNatureShell * vNatureShell;
    #endif
    // Wet leaves: small, sharp glints of the lamps on the water film of the outer leaves.
    if (natureWet > 0. && natureLampPower > 1e-4) {
      vec3 natureHalf = normalize(vNatureToward / natureLampPower + natureView);
      float natureGlint = pow(max(dot(normal, natureHalf), 0.), 60.) * natureWet * natureWetSheen * vNatureShell;
      outgoingLight += natureLampColour * natureLampPower * natureGlint * 2.2;
    }
  }
#include <opaque_fragment>`);
  };
  foliage.customProgramCacheKey = () => `r26-${atlas}-crown-v6`;
  // The real picture's gloss channel (PIPELINE's helper): wet leaves are a little glossy, never a mirror.
  decorateRealGloss(foliage, '.12 * natureWet * natureWetSheen');

  if (!barkShared) barkShared = barkMaterials(loadTexture('bark-street-color.webp', true, true), loadTexture('bark-street-normal.webp', false, true));
  // Shadows: the same wind and the same coverage-preserving cutoff as the colour pass.
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafMap, alphaTest: .5, side: THREE.DoubleSide });
  depth.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, natureUniforms);
    shader.defines = { ...shader.defines, NATURE_LEAVES: '' };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}`)
      .replace('#include <begin_vertex>', `#include <beginnormal_vertex>\n#include <begin_vertex>\n${WIND_GLSL}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}`)
      .replace('#include <alphatest_fragment>', alphaGlsl(atlas));
  };
  depth.customProgramCacheKey = () => `r26-${atlas}-crown-depth-v1`;
  const materials = { foliage, depth, ...barkShared };
  shared.set(atlas, materials);
  return materials;
}

/**
 * The period city's flora in the real picture (`period-city/flora.ts`: the old capitals' maples, sugi, pines, willows,
 * susuki and grass tufts): the mountain atlas's photographs in place of the painted cells (flora.ts remaps each card to
 * its photographed cell). A maple takes the photographed colour its instance tint names (crimson, scarlet, orange, gold;
 * a green one the oak's leaves), at the tint's brightness, so the photograph's own colour is never tinted twice; grass
 * and susuki keep the tint (the autumn routes' straw).
 */
const FLORA_CELL_GLSL = /* glsl */ `
  {
    #ifdef USE_BATCHING_COLOR
      vec3 natureTint = getBatchingColor( getIndirectIndex( gl_DrawID ) ).rgb;
    #else
      vec3 natureTint = vec3(1.);
    #endif
    float natureTop = max(max(natureTint.r, natureTint.g), max(natureTint.b, 1e-3));
    if (vMapUv.y > .5 && vMapUv.y < .75) {
      float natureU = fract(vMapUv.x * 4.), natureRatio = natureTint.g / max(natureTint.r, 1e-3);
      if (natureTint.g > natureTint.r) vMapUv = vec2((2. + step(.5, fract(vMapUv.x * 2.)) + natureU) * .25, vMapUv.y - .25);
      else vMapUv.x = ((natureRatio < .1 ? 0. : natureRatio < .22 ? 1. : natureRatio < .4 ? 2. : 3.) + natureU) * .25;
    }
    // The relief from the same photographed cell as the colour.
    #ifdef USE_NORMALMAP
      vNormalMapUv = vMapUv;
    #endif
    natureFloraTint = vMapUv.y < .25 ? natureTint / natureTop : vec3(1.);
    natureFloraTint *= clamp(natureTop / .9, .45, 1.1);
  }`;
let floraShared: { foliage: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } | null = null;
/** The flora's photographed foliage and its shadow material (real picture). */
export function realFloraMaterials(): { foliage: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  if (floraShared) return floraShared;
  const { foliage: crowns } = natureMaterials('mountain');
  const map = crowns.map!, normalMap = crowns.normalMap!;
  const foliage = new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(.7, .7), vertexColors: true, alphaTest: .5,
    side: THREE.DoubleSide, roughness: .66, metalness: 0 });
  foliage.name = 'r26-flora-crown';
  foliage.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, natureUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}`)
      .replace('#include <color_vertex>', `vec3 natureFloraTint;\n${FLORA_CELL_GLSL}\n#include <color_vertex>
  #ifdef USE_BATCHING_COLOR
    vColor.rgb = color * natureFloraTint;
  #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}`)
      .replace('#include <alphatest_fragment>', alphaGlsl('mountain'))
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      // Ground cover (the verge row: bamboo grass, weeds, susuki) has depth: each tuft dark at its foot, in the shade of
      // its own blades and its neighbours', lit toward the tips.
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb *= 1. - .25 * natureWet;
if (vMapUv.y < .25) diffuseColor.rgb *= mix(.3, 1., smoothstep(.02, .62, fract(vMapUv.y * 4.)));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .3, natureWet * natureWetSheen);');
  };
  foliage.customProgramCacheKey = () => 'r26-flora-crown-v3';
  decorateRealGloss(foliage, '.12 * natureWet * natureWetSheen');
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .5, side: THREE.DoubleSide });
  depth.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, natureUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>\nvec3 natureFloraTint;\n${FLORA_CELL_GLSL}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}`)
      .replace('#include <alphatest_fragment>', alphaGlsl('mountain'));
  };
  depth.customProgramCacheKey = () => 'r26-flora-crown-depth-v1';
  return floraShared = { foliage, depth };
}

/** The mountain atlas's cell (row, column) with a 2-texel inset (no bleeding; corners classify unambiguously). */
export function realFloraCell(row: number, column: number): readonly [number, number, number, number] {
  const [u0, v0, u1, v1] = atlasCell(row, column), e = 2 / 2048;
  return [u0 + e, v0 + e, u1 - e, v1 - e];
}

/** The bark every tree shares: the generated bark tile, tinted per species by vertex colour. */
function barkMaterials(barkMap: THREE.Texture, barkNormal: THREE.Texture) {
  const bark = new THREE.MeshStandardMaterial({ map: barkMap, normalMap: barkNormal, normalScale: new THREE.Vector2(1.2, 1.2), vertexColors: true,
    roughness: .9, metalness: 0 });
  bark.name = 'r26-street-bark';
  bark.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, natureUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\n${LAMP_GLSL}\nvarying vec3 vNatureLamp;\nvarying vec3 vNatureToward;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${WIND_GLSL}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
  {
${WORLD_GLSL}
    vec3 natureToward;
    vNatureLamp = natureLampLight(natureWorld, natureNormal, vec4(0.), 1., natureToward);
    vNatureToward = (viewMatrix * vec4(natureToward, 0.)).xyz;
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\nvarying vec3 vNatureLamp;\nvarying vec3 vNatureToward;`)
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${SPOT_GLSL('1.')}`)
      .replace('#include <lights_fragment_begin>', '#define getSpotLightInfo( a, b, c ) natureSpotInfo( a, b, c )\n#include <lights_fragment_begin>\n#undef getSpotLightInfo')
      // Wet bark: darker (water fills the furrows) and glossier on the ridges.
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1. - .45 * natureWet;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .42, natureWet * natureWetSheen);')
      .replace('#include <opaque_fragment>', `outgoingLight += vNatureLamp * diffuseColor.rgb * .12;
  {
    // A wet trunk in the rain: the water film on the bark's ridges takes a narrow sheen along the lamp's side (the
    // relief breaks it up), so a trunk reads as round and wet, not as a black cut-out.
    float natureLampPower = length(vNatureToward);
    if (natureWet > 0. && natureLampPower > 1e-4) {
      vec3 natureHalf = normalize(vNatureToward / natureLampPower + normalize(vViewPosition));
      float natureSheen = pow(max(dot(normal, natureHalf), 0.), 24.) * natureWet * natureWetSheen;
      outgoingLight += natureLampColour * natureLampPower * natureSheen * 1.2;
    }
  }
#include <opaque_fragment>`);
  };
  bark.customProgramCacheKey = () => 'r26-street-bark-v5';
  decorateRealGloss(bark, '.3 * natureWet * natureWetSheen');

  const barkDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  barkDepth.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, natureUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}`)
      .replace('#include <begin_vertex>', `#include <beginnormal_vertex>\n#include <begin_vertex>\n${WIND_GLSL}`);
  };
  barkDepth.customProgramCacheKey = () => 'r26-street-bark-depth-v1';
  return { bark, barkDepth };
}

// ---------------------------------------------------------------- trees

/** LOD switch distances (m from the camera) of the three levels. */
export const STREET_TREE_LOD = [0, 30, 75] as const;
const VARIANTS = 2;
const templates = new Map<string, { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry }>();
const KIND_SEED: Record<TreeKind, number> = { ginkgo: 0, keyaki: 1, plane: 2, cherry: 3, oak: 4, beech: 5, maple: 6, sugi: 7, sakura: 8 };
function template(species: TreeKind, variant: number, level: 0 | 1 | 2) {
  const key = `${species}:${variant}:${level}`;
  let t = templates.get(key);
  if (!t) templates.set(key, t = buildStreetTree(species, 101 + variant * 37 + KIND_SEED[species] * 1009, level));
  return t;
}

/**
 * A street-tree group holding every species (one visible at a time: `setStreetSpecies`), each a three-level LOD of
 * shared geometry and materials, so `TreeBatch` instances them. The species of a planting is chosen where it is placed.
 */
export function createRealStreetTree(seed: number, species: readonly TreeKind[] = ['ginkgo', 'keyaki'], scale = natureOptions.treeScale!, planter = true): THREE.Group {
  const group = new THREE.Group(), variant = Math.abs(seed) % VARIANTS;
  group.name = 'r26-street-tree';
  for (const kind of species) {
    const { foliage, bark, depth, barkDepth } = natureMaterials(ATLAS_OF[kind]);
    const lod = new THREE.LOD();
    lod.name = `r26-street-${kind}`;
    for (const level of [0, 1, 2] as const) {
      const { bark: barkGeometry, leaves: leafGeometry } = template(kind, variant, level);
      const holder = new THREE.Group();
      const trunk = new THREE.Mesh(barkGeometry, bark), crown = new THREE.Mesh(leafGeometry, foliage);
      trunk.name = `r26 ${kind} bark ${level}`; crown.name = `r26 ${kind} crown ${level}`;
      trunk.customDepthMaterial = barkDepth; crown.customDepthMaterial = depth;
      for (const mesh of [trunk, crown]) { mesh.castShadow = true; mesh.receiveShadow = true; }
      holder.add(trunk, crown);
      lod.addLevel(holder, STREET_TREE_LOD[level], .1);
    }
    lod.userData.streetSpecies = kind;
    group.add(lod);
  }
  // A seeded turn within the group, like the authored trees (world placement sets the root's own yaw).
  for (const child of group.children) { child.rotation.y = seed * 2.399963229728653; child.scale.setScalar(scale); }
  // Kerb trees stand in a planting box (world.ts plants them at .66-.76).
  if (planter) group.add(kerbPlanter(1 / .7));
  setStreetSpecies(group, species[0]!);
  return group;
}

/**
 * The roadside woods' trees (world.ts's forest and woodland pools on the mountain roads and the palace side): sugi,
 * mizunara oak, beech and maple in one group, one shown at a time (`realForestKind` picks it where it is planted).
 * Scaled so world.ts's 1.35-2.06 planting scales give 11-17 m broadleaves and 17-25 m sugi.
 */
export function createRealForestTree(seed: number): THREE.Group {
  return createRealStreetTree(seed, ['oak', 'sugi', 'beech', 'maple'], .62, false);
}

/**
 * The flowering trees (world.ts's cherry pool: Chidorigafuchi's moat, Nikko's Sakura Pass, the autumn routes' maples):
 * a cherry in blossom, an autumn maple, or the cherry in summer leaf, one shown at a time (`realFloweringKind`). Sized
 * for world.ts's 1.15-1.39 planting: 9-11 m blossoming umbrellas, maples alike, the summer cherry a little taller.
 */
export function createRealFloweringTree(seed: number): THREE.Group {
  const group = createRealStreetTree(seed, ['sakura', 'maple', 'cherry'], .78, false);
  for (const child of group.children) if (child.userData.streetSpecies === 'cherry') child.scale.setScalar(.62);
  return group;
}

/** The flowering pool's species: autumn maples on the momiji routes, the summer cherry in a summer story, else blossom. */
export function realFloweringKind(momiji: boolean, summer: boolean): TreeKind {
  return momiji ? 'maple' : summer ? 'cherry' : 'sakura';
}

/** The species of a woods' planting: half sugi in summer; maples, beech and sugi in autumn. */
export function realForestKind(station: number, side: number, autumn: boolean): TreeKind {
  const r = (((Math.imul(station | 0, 2654435761) ^ Math.imul(side > 0 ? 7 : 3, 40503)) >>> 0) % 1000) / 1000;
  if (autumn) return r < .3 ? 'sugi' : r < .7 ? 'maple' : 'beech';
  return r < .5 ? 'sugi' : 'oak';
}

/**
 * forest-mass.ts's templates in the real picture, in its slot order: broadleaf (mizunara oak) close, near, far; sugi
 * close, near, far; maple close, near, far (autumn's broadleaf). Copies, so the forest's instanced attributes stay off
 * the shared templates.
 */
export function realForestTemplates(): { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry }[] {
  return (['oak', 'sugi', 'maple'] as const).flatMap(kind => ([0, 1, 2] as const).map(level => {
    const t = template(kind, 0, level);
    return { bark: t.bark.clone(), leaves: t.leaves.clone() };
  }));
}

/**
 * Shows one species of a street-tree group (others hidden); a group without it keeps its first. `planter`: the kerb
 * planting box's yaw within the group (so it lies square to the kerb whatever the tree's own turn), or null for none.
 */
export function setStreetSpecies(group: THREE.Object3D, species: TreeKind, planter: number | null = null): void {
  const trees = group.children.filter(child => child.userData.streetSpecies);
  const has = trees.some(child => child.userData.streetSpecies === species);
  trees.forEach((child, i) => { child.visible = has ? child.userData.streetSpecies === species : i === 0; });
  const box = group.children.find(child => child.userData.kerbPlanter);
  if (box) { box.visible = planter !== null; if (planter !== null) box.rotation.y = planter; }
}

/**
 * The kerb planting box round a Tokyo street tree's foot (植樹桝): a low precast concrete kerb 1.9 x 1.15 m, soil, and
 * clipped azalea and box shrubs mounded in it (the shrub cells of the street atlas), in metres before the tree's
 * planting scale (`unscale` undoes it). Its long side runs along the kerb (the group's x after `setStreetSpecies`).
 */
export function buildKerbPlanter(seed = 1): { kerb: THREE.BufferGeometry; soil: THREE.BufferGeometry; shrubs: THREE.BufferGeometry } {
  const random = seeded(seed * 613 + 9), halfX = .95, halfZ = .575, wall = .1, height = .26;
  const kerbParts: THREE.BufferGeometry[] = [];
  for (const [w, d, x, z] of [[halfX * 2, wall, 0, halfZ - wall / 2], [halfX * 2, wall, 0, -halfZ + wall / 2],
    [wall, halfZ * 2 - wall * 2, halfX - wall / 2, 0], [wall, halfZ * 2 - wall * 2, -halfX + wall / 2, 0]] as const) {
    const box = new THREE.BoxGeometry(w, height, d).toNonIndexed(); box.translate(x, height / 2 - .02, z);
    // Scan UVs at a metre per tile, from world-ish position (so the four kerbs don't stretch one tile).
    const pos = box.getAttribute('position'), nor = box.getAttribute('normal'), uv = box.getAttribute('uv');
    for (let i = 0; i < pos.count; i++) {
      const ax = Math.abs(nor.getX(i)) > .5 ? pos.getZ(i) : pos.getX(i), ay = Math.abs(nor.getY(i)) > .5 ? pos.getZ(i) : pos.getY(i);
      uv.setXY(i, ax, ay);
    }
    kerbParts.push(box);
  }
  const kerb = mergeBoxes(kerbParts);
  const soil = new THREE.PlaneGeometry((halfX - wall) * 2, (halfZ - wall) * 2).rotateX(-Math.PI / 2).translate(0, height - .08, 0);
  // A clipped azalea and box hedge (刈込み) filling the box: a rounded block about 60 cm high, its flat top and four
  // sides clad in leaf cards facing out (a mound of cards peaked in the middle read as a pyramid at the kerb).
  const shrubs = new Streams(), shade = new THREE.Color(), facing = v3(), volume = v3(), c = v3(), centre = v3(0, height + .1, 0);
  const hx = halfX - wall - .04, hz = halfZ - wall - .04, top = .64, round = .12;
  for (let k = 0; k < 78; k++) {
    const face = random(), u = random() * 2 - 1, v = random();
    if (face < .5) {
      // The top: flat, falling away over its rounded edge.
      const x = u * hx, z = (random() * 2 - 1) * hz, edge = Math.max(0, Math.max(Math.abs(x) / hx, Math.abs(z) / hz) - .8) / .2;
      c.set(x, top - round * edge * edge + (random() - .5) * .05, z);
      volume.set(x / hx * .5 * edge, 1, z / hz * .5 * edge).normalize();
      facing.set(volume.x + (random() - .5) * .5, 1, volume.z + (random() - .5) * .5).normalize();
    } else {
      // A side: long sides twice as often as the ends.
      const long = face < .83, sign = random() < .5 ? -1 : 1, y = height + .04 + v * (top - round - height - .02);
      if (long) { c.set(u * hx, y, sign * hz); volume.set(0, .15, sign); }
      else { c.set(sign * hx, y, u * hz); volume.set(sign, .15, 0); }
      volume.normalize();
      facing.copy(volume).add(v3((random() - .5) * .5, (random() - .2) * .5, (random() - .5) * .5)).normalize();
    }
    // The foot and the inside of the clipped block are in its own shade.
    const ao = .5 + .5 * Math.min(1, (c.y - height) / (top - height));
    shade.setRGB(ao * (.9 + random() * .15), ao * (.92 + random() * .15), ao * (.88 + random() * .15));
    // A small 'crown' inside the block: every card counts as its outer shell (lit, the spot lights' share).
    card(shrubs, c, facing, volume, .2 + random() * .1, random() * TAU, LEAF_CELLS.shrub[Math.floor(random() * 2)]!, shade, centre, packCrown(.25));
  }
  return { kerb, soil, shrubs: shrubs.geometry(true) };
}
function mergeBoxes(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv'] as const) {
    const size = parts[0]!.getAttribute(name).itemSize, arrays = parts.map(p => p.getAttribute(name).array as Float32Array);
    const all = new Float32Array(arrays.reduce((n, a) => n + a.length, 0));
    let o = 0; for (const a of arrays) { all.set(a, o); o += a.length; }
    out.setAttribute(name, new THREE.BufferAttribute(all, size));
  }
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}

let planterShared: { kerb: THREE.BufferGeometry; soil: THREE.BufferGeometry; shrubs: THREE.BufferGeometry; concrete: THREE.MeshStandardMaterial; earth: THREE.MeshStandardMaterial } | null = null;
/** A kerb planter for a street-tree group (hidden until `setStreetSpecies` asks for it); `unscale` cancels the group's planting scale. */
function kerbPlanter(unscale: number): THREE.Group {
  if (!planterShared) {
    const real = typeof document !== 'undefined';
    const concreteSet = real ? scannedSurface('concrete_pavement_03') : null, soilSet = real ? scannedSurface('forest_ground_04') : null;
    const concrete = new THREE.MeshStandardMaterial({ color: '#b9b5ac', roughness: .92, map: concreteSet?.map ?? null, normalMap: concreteSet?.normalMap ?? null });
    concrete.name = 'r26-kerb-planter-concrete';
    const earth = new THREE.MeshStandardMaterial({ color: '#6f655c', roughness: 1, map: soilSet?.map ?? null, normalMap: soilSet?.normalMap ?? null });
    earth.name = 'r26-kerb-planter-soil';
    // Wet in the rain: darker, and the gloss channel of the real picture.
    for (const material of [concrete, earth]) {
      material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, natureUniforms);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}`)
          .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1. - .4 * natureWet;')
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .35, natureWet);');
      };
      material.customProgramCacheKey = () => `${material.name}-v1`;
      decorateRealGloss(material, '.35 * natureWet');
    }
    planterShared = { ...buildKerbPlanter(), concrete, earth };
  }
  const { kerb, soil, shrubs, concrete, earth } = planterShared, { foliage, depth } = natureMaterials('street');
  const group = new THREE.Group();
  group.name = 'r26-kerb-planter'; group.userData.kerbPlanter = true;
  const kerbMesh = new THREE.Mesh(kerb, concrete), soilMesh = new THREE.Mesh(soil, earth), shrubMesh = new THREE.Mesh(shrubs, foliage);
  shrubMesh.customDepthMaterial = depth;
  for (const mesh of [kerbMesh, soilMesh, shrubMesh]) { mesh.receiveShadow = true; mesh.castShadow = mesh !== soilMesh; group.add(mesh); }
  kerbMesh.name = 'r26 kerb planter'; soilMesh.name = 'r26 kerb planter soil'; shrubMesh.name = 'r26 kerb planter shrubs';
  group.scale.setScalar(unscale);
  group.visible = false;
  return group;
}

// ---------------------------------------------------------------- per frame

const lampOrder: { index: number; d2: number }[] = [];
/** The street lamp's luminous intensity (cd) at which the crowns take their full tuned lamp light (the night-rain sodium). */
export const NATURE_LAMP_CD = 520;
let lightSeen = 0;
const ahead = new THREE.Vector3(), reference = new THREE.Vector3();
/**
 * This frame's wind, wetness and lamps. `lamps` are the course's lamp heads (world); the NATURE_LAMPS nearest a point
 * 25 m ahead of the camera light the crowns, each fading out toward the edge of the set's 90 m reach (so none pops).
 * `level`: the lamps' share tonight (0 by day); `wet`: 0..1 water on the leaves; `moving`: the lamps are a moving window
 * of the course's (off the period city), which they enter and leave at its edge.
 */
export function updateRealNature(time: number, camera: THREE.Camera, lamps: readonly THREE.Vector3[], colour: THREE.Color, level: number, wet: number,
  moving = false): void {
  const u = natureUniforms, o = natureOptions;
  // One fixture, one radiance: while LIGHT publishes the real picture's light this frame, its street-lamp colour and
  // candela drive the crowns (the pools and halos take the same), and its rain wets the leaves even on a dry road.
  const live = realLight.frame > 0 && realLight.frame !== lightSeen;
  lightSeen = realLight.frame;
  if (live) { colour = realLight.lamps.colour; level = realLight.lamps.intensity / NATURE_LAMP_CD; wet = Math.max(realLight.wet, realLight.rain); }
  updateRealWater(); updateRealTerrain(); updateRealLitter();
  u.natureTime.value = time; u.natureWind.value = o.wind!; u.natureWet.value = THREE.MathUtils.clamp(wet, 0, 1);
  u.natureTranslucency.value = o.translucency!; u.natureCrownDark.value = o.crownDark!; u.natureWetSheen.value = o.wetSheen!;
  u.natureCutoff.value = o.leafCutoff!; u.natureSpotShare.value = o.spotShare!; u.natureAmbient.value = o.ambient!;
  u.natureBlossomLamp.value = Math.max(0, o.blossomLamp!); u.natureBlossomFill.value = Math.max(0, o.blossomFill!);
  u.natureBlossomAlbedo.value = THREE.MathUtils.clamp(o.blossomAlbedo!, 0, 2);
  u.natureLampLevel.value = Math.max(0, level) * o.lampLeaves!;
  u.natureLampColour.value.copy(colour);
  camera.getWorldDirection(ahead); ahead.y = 0; if (ahead.lengthSq() > 1e-8) ahead.normalize();
  reference.copy(camera.position).addScaledVector(ahead, 25);
  lampOrder.length = 0;
  for (let i = 0; i < lamps.length; i++) {
    const l = lamps[i]!, dx = l.x - reference.x, dz = l.z - reference.z, d2 = dx * dx + dz * dz;
    if (d2 < 90 * 90) lampOrder.push({ index: i, d2 });
  }
  lampOrder.sort((a, b) => a.d2 - b.d2);
  const slots = u.natureLamps.value;
  // The first lamp left out of the set: the set's members fade out toward its distance, so two lamps trading the last
  // place swap from nothing (no crown switches on in one frame).
  // `moving`: the lamps are a moving window of the course's (lamps enter and leave it at its edge), so its farthest
  // member stands for the first one left out.
  const omitted = lampOrder[NATURE_LAMPS] ?? (moving && lampOrder.length > 1 ? lampOrder[lampOrder.length - 1] : undefined);
  const cut = omitted ? Math.sqrt(omitted.d2) : Infinity;
  for (let i = 0; i < NATURE_LAMPS; i++) {
    const pick = lampOrder[i];
    if (!pick) { slots[i]!.set(0, 0, 0, 0); continue; }
    const l = lamps[pick.index]!, d = Math.sqrt(pick.d2);
    // Fade toward the reach so a lamp entering or leaving the set does so from nothing.
    const fade = Math.min(THREE.MathUtils.smoothstep(90 - d, 0, 22), Number.isFinite(cut) ? THREE.MathUtils.smoothstep(cut - d, 0, 8) : 1);
    slots[i]!.set(l.x, l.y, l.z, fade * o.lampGain!);
  }
}
