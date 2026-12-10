import * as THREE from 'three';
import { seeded } from '../period-city/layout';
import { realOptions } from './options';
import { scannedSurface } from '../surfaces';
import { decorateRealGloss } from './gloss';
import { realLight } from './light-state';
import { updateRealWater } from './nature-water';
import { updateRealTerrain } from './nature-terrain';
import { decorateWorldGi, GI_EMITTERS, GI_SHOPS, shareWorldGiUniforms, WORLD_GI_GLSL, worldGi } from '../world-gi';
import { updateRealLitter } from './nature-litter';
import { realRouteAutumn, updateRealFarAutumn } from './nature-farland';
import { streetLampProfile } from '../street-pools';
import { realThinWire } from './thin-wires';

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
  /**
   * The mountain atlas's tree cards (sugi, maple, beech, oak) fade out in their cell's outer band by the photograph's own
   * detail, so a spray cut by its card's straight edge ends ragged at the crown's silhouette (critique 2 C5; 0: the cut).
   */
  cardEdge: 1,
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
  blossomFill: 4,
  /** Blossom only: the petals' albedo over the photograph's (Yoshino petals are nearly white). */
  blossomAlbedo: 1.3,
  /**
   * Blossom only: the street's light on the petals at night, the lamps' and the fill's (as `spill` is the leaves'; both
   * are nothing by day, so a day frame is unchanged). At 1 the cherries at tokyo:0:0.25 stood near-white, flat and
   * brighter than the lit shop fronts and the lamp's own halo (coordinator m6c).
   */
  blossomSpill: .5,
  /**
   * Blossom only: light that reaches a petal through the crown (from a lamp on its far side, the street's fill inside it)
   * has passed other petals, so it takes their colour again: a dusky rose where the lamp side is pale warm pink (0: the
   * outer petals' colour everywhere, as before; A/B).
   */
  blossomRose: 1,
  /**
   * Bark only (LIGHT, critique 2's B8): the street lamps' light on trunks and limbs, their direct pool and its spill (at 1
   * a wet limb by a lamp took its full sodium as bright orange plastic, tokyo:0:0.62). Wet bark is also darker and greyer
   * (water fills the furrows: albedo near .04) and its film shines only toward grazing (water's Fresnel), not as a broad
   * gloss.
   */
  barkSpill: .5,
  /**
   * Leaves and bark (not petals): the street's spill on them, as on the ground (world-gi.ts: the lamp heads' and lit shop
   * fronts' bounce at LIGHT's levels and reach, and the night fill), on the leaves facing it, glinting on wet leaves
   * (0: none; 1: the ground's share). LIGHT's balance since its Tokyo night fill (.075, .08, .095 at full share) and its
   * lamps' spill on the walls (four times world.ts's level): at 1.5 every crown at 0:0.95 stood an even yellow-green as
   * by day, brighter than the lit shop fronts (crown luma 94-120 against the target's 36); at .25 a crown is dark green
   * (32-44) with warm leaves only toward its lamp, the leaf shapes still read (output/r26/light/sweep/crowns1).
   */
  spill: .25,
  /** The share of the spill the inside of a crown keeps (the outer leaves take all of it). */
  spillInside: .25,
  /**
   * The period city's plants (azaleas, grass, ferns, susuki): the street lamps' direct light on them as on the road
   * beside them (1: the road's pools, LIGHT's candela, lamp profile and 30 m reach; 0: none).
   */
  floraLamps: 1,
  /** Leaves (not petals): the share of the photographs' colour kept, the rest going to its grey (1: as photographed). */
  leafColour: .78,
  /**
   * Round 27: the autumn maples' share of their photographs' colour (the mountain atlas's maple cells; `leafColour` for
   * the rest). At .78 Irohazaka's crimson and orange maples read dusty rose against the target's deep reds.
   */
  mapleColour: 1,
  /**
   * Round 27: on the autumn routes (Nara, Irohazaka's town end, every momiji route) the street trees turn as the maples
   * do: the ginkgo a clear yellow, the zelkova (keyaki) rust to orange tree by tree, the plane a yellow-brown, the summer
   * cherry red-orange (0 keeps their summer green). The route's season comes from nature-farland.ts's route share.
   */
  streetAutumn: .92,
  /**
   * Round 27 pass 3: at night the street trees' lower leaves take the light thrown up from the lit street below them
   * (the shop fronts, the lamp pools, a wet road's reflections) in the lamps' colour, the top of the crown left dark, as
   * the target's tree right of centre; with the lamps' level (none by day or at golden hour), stronger in the rain.
   */
  streetUnderLight: .55,
  /**
   * By day the crown shades its own inside and far side from the sun: the sun's light on a leaf falls with the depth of
   * crown between it and the sun (0: evenly lit cards, 1: full self-shading).
   */
  crownShade: 1,
  /** Round 27 pass 5: the narrowest a twig is drawn, in world pixels (`barkThin`; 0: every limb as modelled). */
  twigPixels: 1,
});
/** LIGHT's live switches (the lamp pools' cone, penumbra): read, never written. */
const lightValues = realOptions<Record<string, number>>('light', {});
/** world.ts's lamp pool (LAMP_POOL): its reach (m), and its cone and penumbra while LIGHT leaves them. */
const POOL_REACH = 30, POOL_ANGLE = 1.05, POOL_PENUMBRA = .7;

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
  /** Bark: the tube's radius at the vertex (template metres) and its polygon's inscribed share, cos(pi / sides). */
  readonly barkRadius: number[] = [];
  readonly index: number[] = [];
  get count(): number { return this.position.length / 3; }
  geometry(leaves: boolean): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    if (leaves) g.setAttribute('natureCrown', new THREE.Float32BufferAttribute(this.crown, 4));
    else if (this.barkRadius.length === this.count * 2) g.setAttribute('natureBarkRadius', new THREE.Float32BufferAttribute(this.barkRadius, 2));
    g.setIndex(this.index); g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}

/** A tapered tube along a polyline (bark UVs: u round the circumference, v metres along it / 1.6). */
function tube(s: Streams, points: readonly V3[], radii: readonly number[], sides: number, tint: readonly [number, number, number], shade: number,
  fibre?: { around: number; along: number }): void {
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
    // `fibre` (a sugi's bark, peeling in long vertical strips): a fixed count of repeats round it, stretched along it,
    // so the strips run unbroken up the trunk as it tapers.
    const around = fibre ? fibre.around : Math.max(1, Math.round(r * TAU / .5));
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * TAU;
      normal.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a));
      p.copy(points[i]!).addScaledVector(normal, r);
      s.position.push(p.x, p.y, p.z); s.normal.push(normal.x, normal.y, normal.z);
      s.uv.push(k / sides * around, along / (fibre ? fibre.along : 1.6));
      // Darker toward the foot (the ground's and the crown's shade).
      const foot = .62 + .38 * Math.min(1, Math.max(0, points[i]!.y / 3));
      s.color.push(tint[0] * shade * foot, tint[1] * shade * foot, tint[2] * shade * foot);
      s.crown.push(0, 0, 0, 0);
      s.barkRadius.push(r, Math.cos(Math.PI / sides));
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
 * cherry's blossom (Somei-Yoshino clusters); round 27's conifers (sugi tufts composited from the mountain atlas's sugi
 * sprays, and procedural black pine brushes: scripts/build-r27-nature-conifer.mjs).
 */
export type NatureAtlas = 'street' | 'mountain' | 'blossom' | 'conifer' | 'ground';
/** Texels across each atlas (cells of 512 in all). */
const ATLAS_SIZE: Record<NatureAtlas, number> = { street: 2048, mountain: 2048, blossom: 1024, conifer: 2048, ground: 2048 };
/** Where each atlas's files are (round 26's three, round 27's conifers and ground cover). */
const ATLAS_DIR: Record<NatureAtlas, string> = { street: 'r26', mountain: 'r26', blossom: 'r26', conifer: 'r27', ground: 'r27' };
/**
 * The ground-cover atlas (round 27, scripts/build-r27-nature-ground.mjs), every plant growing from its cell's bottom
 * centre: grass tufts gold, tawny, turning and green (row 0); kumazasa (1, 0-1), a green fern and rust bracken (1, 2-3);
 * red and orange weeds (2, 0-1), moss and ivy (2, 2), a heap of fallen maple leaves (2, 3); clipped azalea (3, 0).
 */
export const GROUND = {
  grass: [0, 1, 2, 3].map(c => atlasCell(0, c)),
  sasa: [0, 1].map(c => atlasCell(1, c)),
  fern: atlasCell(1, 2),
  bracken: atlasCell(1, 3),
  weeds: [0, 1].map(c => atlasCell(2, c)),
  moss: atlasCell(2, 2),
  heap: atlasCell(2, 3),
  azalea: atlasCell(3, 0),
} as const;
/**
 * The conifer atlas (round 27): sugi tufts (row 0), wide sugi tiers (row 1, cells 0-1), the sugi spire (1, 2), a dense sugi
 * patch opaque edge to edge (1, 3: the crown's core); black pine pads from the side (row 2), pine brushes end-on (3, 0-1)
 * and a dense pine patch (3, 2).
 */
export const CONIFER = {
  tufts: [0, 1, 2, 3].map(c => atlasCell(0, c)),
  tiers: [0, 1].map(c => atlasCell(1, c)),
  spire: atlasCell(1, 2),
  sugiPatch: atlasCell(1, 3),
  pads: [0, 1, 2, 3].map(c => atlasCell(2, c)),
  brushes: [0, 1].map(c => atlasCell(3, c)),
  pinePatch: atlasCell(3, 2),
} as const;
/** Every tree kind: the street species, the mountain forests' broadleaves and sugi, the cherry in blossom, the castle pines. */
export type TreeKind = StreetSpecies | 'oak' | 'beech' | 'maple' | 'sugi' | 'sakura' | 'pine';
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
  // conifer-leaves (round 27): the black pine's needle pads.
  pine: CONIFER.pads,
};
const ATLAS_OF: Record<TreeKind, NatureAtlas> = { ginkgo: 'street', keyaki: 'street', plane: 'street', cherry: 'street',
  oak: 'mountain', beech: 'mountain', maple: 'mountain', sugi: 'conifer', sakura: 'blossom', pine: 'conifer' };
/** The atlas a kind's leaves are cut from (its foliage material: `natureMaterials(natureAtlasOf(kind))`). */
export const natureAtlasOf = (kind: TreeKind): NatureAtlas => ATLAS_OF[kind];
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

/**
 * A card of a tuft (round 27, the conifers): as `card`, but each corner's lighting normal bends away from the tuft's
 * heart (`heart`), over the crown's outward `volume`, so a tuft shades as a rounded mass (its top lit, its underside and
 * its far flank in its own shade) rather than as one flat plane.
 */
function tuftCard(s: Streams, c: V3, facing: V3, volume: V3, size: number, turn: number, uv: Cell, shade: THREE.Color,
  crown: V3, crownRadius: number, heart: V3, round = .6): void {
  const helper = Math.abs(facing.y) < .95 ? v3(0, 1, 0) : v3(1, 0, 0);
  const across = v3().crossVectors(helper, facing).normalize(), up = v3().crossVectors(facing, across);
  const a = across.clone().multiplyScalar(Math.cos(turn)).addScaledVector(up, Math.sin(turn)).multiplyScalar(size);
  const b = up.clone().multiplyScalar(Math.cos(turn)).addScaledVector(across, -Math.sin(turn)).multiplyScalar(size);
  const [u0, v0, u1, v1] = uv as [number, number, number, number], base = s.count, p = v3(), n = v3();
  const corners: [number, number, number, number][] = [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, u0, v1]];
  for (const [x, y, u, v] of corners) {
    p.copy(c).addScaledVector(a, x).addScaledVector(b, y);
    n.copy(p).sub(heart).multiplyScalar(round / size).addScaledVector(volume, 1).addScaledVector(facing, .15).normalize();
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
  /**
   * The coarser levels' card share and size factor ([near share, near size, far share, far size]) where they differ from
   * DETAIL's: a crown of many small clusters keeps the old crowns' few large cards from 30 m (the same cover, its cost).
   */
  readonly coarse?: readonly [number, number, number, number];
}
const SHAPES: Record<Exclude<TreeKind, 'sugi' | 'pine'>, SpeciesShape> = {
  ginkgo: { fork: 2.6, leader: true, limbs: [12, 15], angle: [.85, 1.15], trunkRadius: .3, crown: [7.2, 3.5, 5], cards: 520, cardSize: [.66, .96], bark: [.9, .88, .85], leaves: [.95, 1, .9] },
  keyaki: { fork: 2.9, leader: false, limbs: [6, 8], angle: [.32, .6], trunkRadius: .34, crown: [8, 5, 4.2], cards: 600, cardSize: [.76, 1.1], bark: [1, 1, 1], leaves: [.95, 1, .92] },
  plane: { fork: 3.2, leader: false, limbs: [4, 6], angle: [.55, .8], trunkRadius: .36, crown: [7.8, 4.8, 4.2], cards: 520, cardSize: [.78, 1.14], bark: [1.12, 1.08, .98], leaves: [1, 1, .92] },
  cherry: { fork: 2.5, leader: false, limbs: [5, 7], angle: [.55, .85], trunkRadius: .32, crown: [6.6, 4.6, 2.8], cards: 300, cardSize: [.7, 1.0], bark: [.72, .6, .58], leaves: [1, .98, .92] },
  // The mountain woods' broadleaves, about 13 m (forest-mass.ts's own): a taller bare trunk under a rounded crown.
  oak: { fork: 4.2, leader: false, limbs: [4, 6], angle: [.4, .7], trunkRadius: .3, crown: [8.6, 4.3, 3.6], cards: 300, cardSize: [.8, 1.15], bark: [.75, .74, .72], leaves: [.92, .96, .9], height: 13 },
  beech: { fork: 4.6, leader: false, limbs: [4, 6], angle: [.35, .6], trunkRadius: .26, crown: [9, 4, 3.9], cards: 300, cardSize: [.8, 1.15], bark: [.92, .92, .88], leaves: [1, .96, .9], height: 13.5 },
  // Its clusters a hand of leaves each (cards .38-.58 m across: leaves about 8-11 cm, as an iroha-momiji's; critique 2 C6).
  // Round 27: a broad, full dome (the repaints roof the road with them): wider and deeper, its limbs spreading lower.
  maple: { fork: 2.1, leader: false, limbs: [4, 6], angle: [.8, 1.1], trunkRadius: .2, crown: [5.9, 5.2, 3.2], cards: 2300, cardSize: [.2, .29], bark: [.46, .42, .38], leaves: [1, .9, .8], height: 9.5,
    coarse: [.19, 2.2, .055, 4.1] },
  // An old Somei-Yoshino in full bloom (Chidorigafuchi, Nikko's Sakura Pass): a low fork into a few thick limbs
  // spreading wide, an umbrella of blossom clusters with gaps through it, the dark wet bark of a cherry.
  sakura: { fork: 2.2, leader: false, limbs: [5, 7], angle: [.6, .9], trunkRadius: .38, crown: [5.6, 4.4, 2.4], cards: 420, cardSize: [.5, .78], bark: [.5, .44, .44], leaves: [1, 1, 1], height: 9 },
};

/** A smooth value noise in [0, 1] over template metres (trilinear between hashed lattice points). */
function noise3(x: number, y: number, z: number, salt: number): number {
  const hash = (i: number, j: number, k: number) => ((Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791) ^ Math.imul(salt, 2654435761)) >>> 0) % 10007 / 10007;
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), fx = x - i, fy = y - j, fz = z - k;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const plane = (kk: number) => lerp(lerp(hash(i, j, kk), hash(i + 1, j, kk), u), lerp(hash(i, j + 1, kk), hash(i + 1, j + 1, kk), u), v);
  return lerp(plane(k), plane(k + 1), w);
}

/**
 * The maple variants' own colours (the mountain atlas's maple cells: crimson, scarlet, orange, gold): a crimson, a scarlet,
 * an orange and (round 27) a gold tree, so a row of maples varies tree to tree (each a step toward gold inside).
 */
const MAPLE_BASE = [0, 1, 2, 3] as const;
/** The number of template variants of a species (maples have four colours; the others two shapes). */
export function treeVariants(species: TreeKind): number { return species === 'maple' ? MAPLE_BASE.length : 2; }

/**
 * The atlas cell of a maple's leaf card at `at` (template metres): the variant's own colour on the crown's sunlit shell
 * and top, one step toward gold inside it, the step moved up or down a little by a noise 1.6 m across (the shell 86-100%
 * its own colour, the inside a fifth to two thirds). Never more than one step: two (a crimson tree's gold inside) read,
 * darkened by the crown's shade, as olive grey through its red shell.
 */
function mapleCell(variant: number, at: V3, radial: number, height01: number): Cell {
  const exposure = THREE.MathUtils.clamp(.65 * radial + .35 * height01, 0, 1);
  const wander = noise3(at.x / 1.6, at.y / 1.6, at.z / 1.6, 31 + variant) - .5;
  const step = THREE.MathUtils.clamp(Math.floor((1 - exposure) * 2.1 + wander * .7 + .1), 0, 1);
  return LEAF_CELLS.maple[THREE.MathUtils.clamp(MAPLE_BASE[variant % MAPLE_BASE.length]! + step, 0, 3)]!;
}

/** One tree at one level of detail: bark and leaves, in the template frame (y up, base at 0, about 12 m tall). */
export function buildStreetTree(species: TreeKind, seed: number, level: 0 | 1 | 2, variant = 0, cardShare = 1): { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
  if (species === 'sugi') return buildSugi(seed, level);
  if (species === 'pine') return buildPine(seed, level);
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
  const share = level && shape.coarse ? shape.coarse[(level - 1) * 2]! : detail.cards;
  // `cardShare` (the forest's close maples, round 27): that share of the cards, each larger by its square root's inverse.
  const scale = (level && shape.coarse ? shape.coarse[(level - 1) * 2 + 1]! : detail.cardScale) / Math.sqrt(cardShare);
  const total = Math.max(14, Math.round(shape.cards * share * cardShare)), cells = LEAF_CELLS[species];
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
    // A maple's inside is in deep shade (its small leaves stack densely), so its outer shell reads against it.
    const floor = species === 'maple' ? .16 : .3;
    const ao = THREE.MathUtils.clamp(floor + (1 - floor) * Math.pow(radial, species === 'maple' ? 1.8 : 1.6), floor, 1) * (.8 + .2 * height01);
    const tint = .74 + random() * .36;
    shade.setRGB(shape.leaves[0] * tint * ao, shape.leaves[1] * tint * ao, shape.leaves[2] * tint * ao);
    const size = (shape.cardSize[0] + random() * (shape.cardSize[1] - shape.cardSize[0])) * scale;
    const turn = random() * TAU, pick = random();
    // A maple turns by branch and by the sun it gets (critique 2 C6): the tree's own colour on its sunlit shell, a step
    // toward orange and gold inside it, the step varying over the crown a metre or two at a time; never a card's own
    // random hue (the confetti of the first maples). Other species pick any of their cells.
    const cell = species === 'maple' ? mapleCell(variant, c, radial, height01) : cells[Math.floor(pick * cells.length)]!;
    // The crimson photograph (sRGB 189, 36, 39) holds as much blue as green, so the leaves' grey share (leafColour) and
    // the sky's blue fill turned a crimson tree dusty rose: less blue keeps it a deep red.
    if (cell === LEAF_CELLS.maple[0]) shade.b *= .72;
    card(leaves, c, facing, volume, size, turn, cell, shade, crownCentre, packCrown(crownX, crownY));
  }
  return { bark: bark.geometry(false), leaves: leaves.geometry(true) };
}

/**
 * The sugi's crown outline: its radius (template metres) a share `t` of the way up from the crown's foot (0) to its top
 * (1), for a crown `widest` metres at its widest. A narrow cone, a little convex, widest a sixth of the way up (the lowest
 * branches are shaded and die back), to a point.
 */
export function sugiCrownRadius(t: number, widest: number): number {
  const u = THREE.MathUtils.clamp(t, 0, 1);
  return widest * Math.pow(1 - u, .82) * (.7 + .3 * THREE.MathUtils.smoothstep(u, 0, .17)) + .22 * (1 - u);
}

/** The sugi's level-of-detail ladder: tuft card size over the nearest level's, every n-th branch kept, its tufts. */
const SUGI_DETAIL = [{ size: 1, every: 1, inner: true, top: true }, { size: 1.42, every: 2, inner: false, top: false },
  { size: 1.6, every: 2, inner: false, top: false }] as const;
/** A sugi tuft's colour over the photographs' (the sprays shot in flat light read a lighter, yellower green). */
const SUGI_TONE = [.8, .9, .84] as const;

/**
 * A sugi (Cryptomeria japonica) about 20 m tall (round 27; critique 3: the round 26 tree read by day as a bare pole hung
 * with strips). A straight, buttressed trunk of red-brown bark in long vertical fibres, a few dead stubs below the crown,
 * and from about a third of its height a narrow conical crown of branches set spirally round the trunk (the golden angle,
 * one every 25 cm), the low ones drooping and the high ones rising. Every branch ends in a tuft of foliage (the conifer
 * atlas's composited sprays: a dense rounded mound whose lower edge breaks into hanging tips) drawn as a cross of two
 * upright cards turned either side of the branch, so a tuft on the crown's edge reads from any side; the nearest level adds
 * a tuft halfway along the longer branches and a tier card over each tip seen from below. Inside, an opaque core of dense
 * needles (the atlas's patch) stands in for the crown's depth, so the sky shows only between the outer tufts, never through
 * the middle. Each tuft lights against its own height's slice of the crown (an ellipsoid round the trunk at that height),
 * so the sun's side and the far side of a narrow cone read, not those of one sphere round the whole crown.
 *
 * The levels draw the same branches (the same random numbers): the middle level only the tip tufts, a fifth larger, the far
 * level every second branch's at 1.6 times, the core the same at all three, so a tree does not change shape between levels.
 */
function buildSugi(seed: number, level: 0 | 1 | 2): { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
  const random = seeded(seed * 4243 + 5), detail = SUGI_DETAIL[level]!, bark = new Streams(), leaves = new Streams(), height = 20;
  const tint = [1, .72, .58] as const, up = v3(0, 1, 0);
  const crownBase = height * (.3 + random() * .06), span = height * .975 - crownBase, widest = 2.4 + random() * .45;
  // The trunk: buttressed at the foot, straight, with a slight sweep; bark in long fibres.
  const sweepX = (random() - .5) * .3, sweepZ = (random() - .5) * .3;
  const trunkAt = (y: number, out = v3()) => out.set(sweepX * Math.sin(Math.PI * y / height), y, sweepZ * Math.sin(Math.PI * y / height));
  const trunkRadius = (y: number) => .4 * Math.pow(Math.max(0, 1 - y / height), .9) + .2 * Math.exp(-Math.max(0, y) / .55) + .015;
  const heights = level === 0 ? [-.5, 0, .4, 1, 2, 3.5, crownBase, crownBase + span * .3, crownBase + span * .6, crownBase + span * .85, height * .985]
    : level === 1 ? [-.5, .4, 1.6, crownBase, crownBase + span * .5, height * .985] : [-.5, 1, crownBase + span * .3, height * .985];
  tube(bark, heights.map(y => trunkAt(y)), heights.map(trunkRadius), DETAIL[level]!.sides[0]!, tint, 1, { around: 3, along: 4.2 });
  // Dead branch stubs below the crown (a forest sugi self-prunes its shaded lower branches).
  const stubs = Array.from({ length: 6 }, () => [random(), random(), random()] as const);
  if (level === 0) for (const [a, b, c] of stubs) {
    const y = 2.6 + a * (crownBase - 3.2), yaw = b * TAU, from = trunkAt(y), length = .25 + c * .45;
    tube(bark, [from, from.clone().add(v3(Math.cos(yaw) * length, -length * .25, Math.sin(yaw) * length))], [.035, .012], 3, [.62, .56, .52], .8);
  }
  const branches = Math.round(span / .25);
  const facing = v3(), volume = v3(), centre = v3(), shade = new THREE.Color(), out = v3(), dir = v3(), base = v3(), tip = v3(), mid = v3(), crown = v3();
  /** A tuft: two upright cards turned either side of the branch, and (`top`) a tier card over it, tips outward. */
  const tuft = (at: V3, size: number, ao: number, cell: Cell, turn: number, spin: number, slice: number, top: boolean, tier: Cell) => {
    crown.set(0, at.y, 0);
    const packed = packCrown(slice, slice * 2);
    volume.copy(out).addScaledVector(up, .35).normalize();
    shade.setRGB(SUGI_TONE[0] * ao, SUGI_TONE[1] * ao, SUGI_TONE[2] * ao);
    for (const side of [-1, 1]) {
      facing.copy(out).applyAxisAngle(up, side * (.85 + turn)).normalize();
      // The mound's heart at the branch's end: its hanging tips fall below it. The two cards stand a little apart (each
      // off the tuft's axis along its own face and round it), so their crossing never shows as a straight line.
      centre.copy(at).addScaledVector(up, -size * (.22 + .06 * side)).addScaledVector(facing, size * .16 * side)
        .addScaledVector(out, size * .1 * side);
      tuftCard(leaves, centre, facing, volume, size, spin * side, cell, shade, crown, packed, at);
    }
    if (top) {
      facing.copy(out).multiplyScalar(Math.sin(.5)).addScaledVector(up, Math.cos(.5)).normalize();
      tuftCard(leaves, at, facing, volume, size * 1.05, Math.PI + spin, tier, shade, crown, packed, centre.copy(at).addScaledVector(up, -size * .4));
    }
  };
  for (let i = 0; i < branches; i++) {
    // Every level takes every branch's random numbers, so the coarser ones keep the nearest level's branches.
    const r = Array.from({ length: 9 }, () => random());
    const t = (i + .3 + .4 * r[0]!) / branches, y = crownBase + t * span, yaw = i * 2.399963 + (r[1]! - .5) * .5;
    const radius = sugiCrownRadius(t, widest), length = radius * (.8 + .32 * r[2]!);
    // Low branches droop, high ones rise toward the spire.
    const elevation = THREE.MathUtils.lerp(-.3, .45, t) + (r[3]! - .5) * .22;
    out.set(Math.cos(yaw), 0, Math.sin(yaw));
    dir.copy(out).multiplyScalar(Math.cos(elevation)).addScaledVector(up, Math.sin(elevation));
    trunkAt(y, base);
    tip.copy(base).addScaledVector(dir, length).addScaledVector(up, -length * .1);
    mid.copy(base).addScaledVector(dir, length * .55).addScaledVector(up, length * .01);
    if (i % detail.every) continue;
    if (level === 0) tube(bark, [base.clone(), mid.clone(), tip.clone()], [.022 + .06 * (1 - t), .022, .01], 3, tint, .85);
    const slice = radius * 1.12 + .25, exposure = .9 + .1 * t;
    const size = Math.max(.45, .62 + .5 * length / widest) * detail.size;
    tuft(tip, size, exposure * (.88 + .24 * r[4]!), CONIFER.tufts[Math.floor(r[5]! * 4)]!, (r[6]! - .5) * .5, (r[7]! - .5) * .3, slice,
      detail.top && t < .8, CONIFER.tiers[Math.floor(r[8]! * 2)]!);
    if (detail.inner && length > .8)
      tuft(mid, size * .78, exposure * .66, CONIFER.tufts[Math.floor(r[8]! * 4)]!, (r[5]! - .5) * .5, (r[4]! - .5) * .3, slice, false, CONIFER.tiers[0]!);
  }
  // The spire: the leader's upright top tuft, two crossed cards.
  const spire = .78 * Math.min(detail.size, 1.25);
  out.set(1, 0, 0);
  for (const turn of [0, Math.PI / 2]) {
    facing.set(Math.cos(turn), 0, Math.sin(turn));
    crown.set(0, height * .93, 0);
    shade.setRGB(SUGI_TONE[0] * .95, SUGI_TONE[1] * .95, SUGI_TONE[2] * .95);
    card(leaves, trunkAt(height * .985 - spire * .78, centre), facing, volume.set(facing.x, .6, facing.z).normalize(), spire, 0, CONIFER.spire, shade, crown, packCrown(.8, 1.6));
  }
  // The core, last in the index (the tufts in front of it are drawn first).
  const coreFrom = leaves.index.length;
  sugiCore(leaves, seeded(seed * 131 + 7), level, crownBase + .14 * span, crownBase + .9 * span, crownBase, span, widest);
  const geometry = leaves.geometry(true);
  geometry.userData.coreFrom = coreFrom;
  return { bark: bark.geometry(false), leaves: geometry };
}

/** A triangle wave in [0, 1] of period 2 (0 at 0, 1 at 1): mirrored repeats of a texture window, seamless at every turn. */
const tri = (x: number) => 1 - Math.abs((((x % 2) + 2) % 2) - 1);

/**
 * A sugi crown's core: a closed spindle at .64 of the crown's radius from `from` to `to` (template metres), drawn in to a
 * point at both ends, its surface stepped in skirts (each 90 cm tier widest at its hem) and jittered in radius, height,
 * normal and shade, so it lights as a broken mass of needles; textured with the conifer atlas's dense sugi patch (nine
 * tenths covered, mirrored round and up the spindle; the closed spindle's far wall shows through its gaps) in the crown's
 * inner shade. 280 triangles at the nearest level, 128 and 72 at the others; the same outline at all three.
 */
function sugiCore(s: Streams, random: () => number, level: 0 | 1 | 2, from: number, to: number, crownBase: number, span: number, widest: number): void {
  const rings = [14, 8, 6][level]!, sides = [10, 8, 6][level]!, start = s.count, n = v3();
  const [u0, v0, u1, v1] = CONIFER.sugiPatch;
  const vertex = (x: number, y: number, z: number, nx: number, ny: number, nz: number, shade: number, fu: number, fv: number, slice: number) => {
    s.position.push(x, y, z);
    n.set(nx + (random() - .5) * 1.1, ny + (random() - .5) * .9, nz + (random() - .5) * 1.1).normalize(); s.normal.push(n.x, n.y, n.z);
    s.uv.push(u0 + (.06 + .88 * fu) * (u1 - u0), v0 + (.06 + .88 * fv) * (v1 - v0));
    const own = shade * (.82 + .36 * random());
    s.color.push(SUGI_TONE[0] * own, SUGI_TONE[1] * own, SUGI_TONE[2] * own); s.crown.push(0, y, 0, packCrown(slice, slice * 2));
  };
  for (let i = 0; i < rings; i++) {
    const k = i / (rings - 1), y = from + (to - from) * k, t = (y - crownBase) / span, twist = (random() - .5) * .25;
    // Skirts: each tier widest at its hem (the tufts hang over the next tier down).
    const skirt = .86 + .14 * (1 - ((y - from) / .9 % 1));
    const r = .64 * sugiCrownRadius(t, widest) * Math.pow(Math.sin(Math.PI * (.08 + .84 * k)), .55) * skirt, slice = sugiCrownRadius(t, widest) * 1.12 + .25;
    for (let j = 0; j < sides; j++) {
      const a = twist + j / sides * TAU, rr = r * (.8 + .4 * random());
      // The patch mirrored once a face round the spindle and every 1.4 m up it (sides are even: seamless).
      vertex(Math.cos(a) * rr, y + (random() - .5) * .35, Math.sin(a) * rr, Math.cos(a), .3, Math.sin(a), .3 + .14 * t, tri(j), tri((y - from) / 1.4), slice);
    }
  }
  const bottom = s.count; vertex(0, from - .7, 0, 0, -1, 0, .3, .5, 0, 1);
  const top = s.count; vertex(0, to + .6, 0, 0, 1, 0, .5, .5, tri((to + .6 - from) / 1.4), .6);
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < sides; j++) {
    const a = start + i * sides + j, b = start + i * sides + (j + 1) % sides, c = a + sides, d = b + sides;
    s.index.push(a, b, d, a, d, c);
  }
  for (let j = 0; j < sides; j++) {
    s.index.push(bottom, start + (j + 1) % sides, start + j);
    s.index.push(top, start + (rings - 1) * sides + j, start + (rings - 1) * sides + (j + 1) % sides);
  }
}

/** The black pine's level-of-detail ladder: rim cards per pad, card size over the nearest level's, top brushes, core sides. */
const PINE_DETAIL = [{ rim: 6, size: 1, brushes: 3, sides: 8, rings: 4 }, { rim: 4, size: 1.18, brushes: 1, sides: 6, rings: 3 },
  { rim: 3, size: 1.3, brushes: 1, sides: 6, rings: 2 }] as const;
/** A black pine's needles over the procedural pads' colour (a deep blue-green). */
const PINE_TONE = [.8, .88, .82] as const;

/**
 * A Japanese black pine (黒松) about 9 m tall (round 27), the castle moats' pines of Tsuruga-jō, Nijō-jō and the palace
 * (flora.ts plants them on the walls; the painted pine was a crooked pole with a few flat card clusters): a crooked trunk
 * of dark plated bark leaning out over the water (along +x, as the painted pine's) and turning up at its top, seven to
 * nine limbs from its upper part reaching out nearly level, each ending in a flat cloud pad of needles, the longer ones a
 * second pad along them, and a domed pad at the top. A pad (`pinePad`) is a flattened closed lens of the conifer atlas's
 * dense pine patch (its solid mass, dark below), end-on needle brushes lying over its top and needle-pad cards standing
 * round its rim, each pad lit as its own flat ellipsoid; so the tiers read as the solid, flat-topped clouds of a pruned
 * pine from the road, with sky between them. The levels draw the same limbs and pads (the same random numbers), with
 * fewer, larger rim cards and one brush, so a pine does not change its outline between levels.
 */
function buildPine(seed: number, level: 0 | 1 | 2): { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
  const random = seeded(seed * 5651 + 3), detail = PINE_DETAIL[level]!, bark = new Streams(), leaves = new Streams();
  const tint = [.6, .56, .55] as const, up = v3(0, 1, 0);
  const leanYaw = (random() - .5) * .6, lean = v3(Math.cos(leanYaw), 0, Math.sin(leanYaw));
  // The trunk: four crooked rises leaning out, the lean easing toward the top (the crown turns up to the light).
  const knots = [v3(0, -.3, 0)];
  for (const [s, out] of [.55, .8, .65, .3].entries()) {
    const kink = v3((random() - .5) * .7, 0, (random() - .5) * .7);
    knots.push(knots[s]!.clone().add(v3(0, 1.95 + random() * .45, 0)).addScaledVector(lean, out + random() * .25).add(kink));
  }
  const curve = new THREE.CatmullRomCurve3(knots), samples = [12, 6, 4][level]!, top = knots.at(-1)!;
  const trunk = curve.getPoints(samples);
  const trunkRadius = (t: number, y: number) => .3 * Math.pow(1 - t, .75) + .07 + .12 * Math.exp(-Math.max(0, y) / .45);
  tube(bark, trunk, trunk.map((p, i) => trunkRadius(i / samples, p.y)), DETAIL[level]!.sides[0]!, tint, .9);
  const pads: { at: V3; radius: number; out: V3; flat: number }[] = [{ at: top.clone().add(v3(0, .35, 0)), radius: 1.3 + random() * .35, out: lean.clone(), flat: .6 }];
  const limbs = 7 + Math.floor(random() * 3);
  for (let i = 0; i < limbs; i++) {
    const r = Array.from({ length: 8 }, () => random());
    const t = .3 + .6 * (i + r[0]!) / limbs, from = curve.getPoint(t);
    const yaw = leanYaw + i * 2.399963 + (r[1]! - .5) * .6, elevation = (r[2]! - .5) * .3 - .04;
    const out = v3(Math.cos(yaw), 0, Math.sin(yaw));
    const length = (1.5 + r[3]! * 1.9) * (1.12 - .55 * t);
    const dir = out.clone().multiplyScalar(Math.cos(elevation)).addScaledVector(up, Math.sin(elevation));
    // The limb dips a little and turns up toward its pad (a pruned pine's branches hold their pads level).
    // The nearest level's limb at every level (its pad stays put); the middle level draws it in two segments.
    const limb = limbPoints(from, dir, length, v3(out.x * .7, .7, out.z * .7).normalize(), .3, 3, seeded(seed * 31 + i * 7), .3);
    const points = level ? [limb[0]!, limb[2]!, limb[3]!] : limb;
    if (level < 2) tube(bark, points, points.map((_, k) => (.11 - .05 * t) * (1 - .6 * k / (points.length - 1))), level ? 3 : 5, tint, .8);
    const end = limb.at(-1)!;
    pads.push({ at: end.clone().add(v3(0, .22, 0)), radius: 1.05 + r[4]! * .55 + .35 * (1 - t), out, flat: .46 });
    if (length > 2.2 && r[5]! < .75) {
      const side = v3(-out.z, 0, out.x).multiplyScalar((r[6]! - .5) * 1.1);
      pads.push({ at: from.clone().lerp(end, .52).add(side).add(v3(0, .28, 0)), radius: (.75 + r[7]! * .35) * (1.1 - .4 * t), out, flat: .48 });
    }
  }
  for (const [n, pad] of pads.entries()) pinePad(leaves, seeded(seed * 977 + n * 13), level, detail, pad.at, pad.radius, pad.out, pad.flat, up);
  return { bark: bark.geometry(false), leaves: leaves.geometry(true) };
}

/**
 * One cloud pad of a black pine (`radius` across, `flat` its height over its width): a closed lens of the dense pine
 * patch (a little smaller than the pad, its underside flatter and darker), end-on needle brushes over its top and pad
 * cards round its rim facing out; every card lit against the pad's own flat ellipsoid. Draws the same random numbers at
 * every level.
 */
function pinePad(s: Streams, random: () => number, level: 0 | 1 | 2, detail: typeof PINE_DETAIL[number], at: V3, radius: number, out: V3, flat: number, up: V3): void {
  const crownPack = packCrown(radius, radius * flat * 1.6), shade = new THREE.Color(), facing = v3(), volume = v3(), c = v3(), heart = at.clone().addScaledVector(up, -radius * .25);
  const tone = (ao: number) => shade.setRGB(PINE_TONE[0] * ao, PINE_TONE[1] * ao, PINE_TONE[2] * ao);
  const spin = random() * TAU, own = .9 + random() * .2;
  // The lens: rings from its underside to its crown, sides even (the patch mirrored once a face round it: seamless).
  const [u0, v0, u1, v1] = CONIFER.pinePatch, start = s.count, n = v3(), rings = detail.rings, sides = detail.sides;
  const jitter = Array.from({ length: 4 * 8 }, () => random());
  const widestRing = Math.max(...Array.from({ length: rings }, (_, i) => Math.cos(-Math.PI / 2 + Math.PI * (i + .5) / rings)));
  const vertex = (x: number, y: number, z: number, ny: number, ao: number, fu: number, fv: number) => {
    s.position.push(at.x + x, at.y + y, at.z + z);
    n.set(x / radius, ny, z / radius).normalize(); s.normal.push(n.x, n.y, n.z);
    s.uv.push(u0 + (.04 + .92 * fu) * (u1 - u0), v0 + (.04 + .92 * fv) * (v1 - v0));
    tone(ao * own); s.color.push(shade.r, shade.g, shade.b); s.crown.push(at.x, at.y, at.z, crownPack);
  };
  for (let i = 0; i < rings; i++) {
    const k = (i + .5) / rings, phi = -Math.PI / 2 + Math.PI * k, y = Math.sin(phi) * radius * flat * (phi < 0 ? .55 : .9);
    // The widest ring at .8 of the pad at every level (whatever its ring count), so the solid mass keeps its width.
    const ring = Math.cos(phi) / widestRing * radius * .8;
    for (let j = 0; j < sides; j++) {
      const a = spin + j / sides * TAU, rr = ring * (.85 + .3 * jitter[(i * 8 + j) % jitter.length]!);
      vertex(Math.cos(a) * rr, y, Math.sin(a) * rr, Math.sin(phi) * 1.6, .34 + .3 * k, tri(j), tri(k * 2));
    }
  }
  const bottom = s.count; vertex(0, -radius * flat * .55, 0, -1, .3, .5, 0);
  const crownTop = s.count; vertex(0, radius * flat * .9, 0, 1, .66, .5, 1);
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < sides; j++) {
    const a = start + i * sides + j, b = start + i * sides + (j + 1) % sides;
    s.index.push(a, b, b + sides, a, b + sides, a + sides);
  }
  for (let j = 0; j < sides; j++) {
    s.index.push(bottom, start + (j + 1) % sides, start + j);
    s.index.push(crownTop, start + (rings - 1) * sides + j, start + (rings - 1) * sides + (j + 1) % sides);
  }
  // End-on brushes lying over the top, tilted a little out (the pad's sunlit crown).
  const brushes = Array.from({ length: 3 }, () => [random(), random(), random()] as const);
  for (let b = 0; b < detail.brushes; b++) {
    const [ra, rb, rc] = brushes[b]!, a = spin + ra * TAU, off = b ? radius * .38 : 0;
    c.copy(at).add(v3(Math.cos(a) * off, radius * flat * (.62 - .1 * rb), Math.sin(a) * off));
    facing.copy(out).multiplyScalar(.22).addScaledVector(up, 1).normalize();
    volume.set(Math.cos(a) * .3, 1, Math.sin(a) * .3).normalize();
    tuftCard(s, c, facing, volume, radius * (b ? .62 : .82) * detail.size, rc * TAU, CONIFER.brushes[Math.floor(rb * 2)]!, tone((.95 + .1 * rc) * own), at, crownPack, heart, .5);
  }
  // Pad cards round the rim, facing out (their needles fan up from the rim's stems).
  const rim = Array.from({ length: 6 }, () => [random(), random(), random()] as const);
  for (let k = 0; k < detail.rim; k++) {
    const [ra, rb, rc] = rim[k]!, a = spin + (k + .3 * ra) / detail.rim * TAU;
    const radial = v3(Math.cos(a), 0, Math.sin(a));
    // Larger cards on the coarser levels stand further in, so the pad's outer edge stays where it was.
    c.copy(at).addScaledVector(radial, radius * (.58 - .8 * (detail.size - 1))).addScaledVector(up, radius * flat * (.3 + .15 * rb));
    facing.copy(radial).applyAxisAngle(up, (rc - .5) * .5);
    volume.copy(radial).addScaledVector(up, .45).normalize();
    tuftCard(s, c, facing, volume, radius * .8 * detail.size, (rb - .5) * .2, CONIFER.pads[Math.floor(rc * 4)]!, tone((.78 + .14 * ra) * own), at, crownPack, heart, .5);
  }
  void level;
}

// ---------------------------------------------------------------- materials

const BASE = (typeof import.meta !== 'undefined' && (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) || '/';
/** The lamp heads the leaves take light from (the nearest to a point ahead of the camera). */
export const NATURE_LAMPS = 16;
/** Coverage-preserving cutoffs of each atlas's mip levels 5-9 (scripts/r26-nature-alpha-levels.mjs at a .5 cutoff). */
const MIP_CUTOFF: Record<NatureAtlas, readonly number[]> = { street: [.5, .476, .45, .43, .374], mountain: [.482, .468, .42, .346, .331],
  blossom: [.5, .5, .495, .437, .4], conifer: [.5, .478, .453, .3, .263], ground: [.449, .456, .48, .291, .169] };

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
  natureCardEdge: { value: 1 },
  natureSpotShare: { value: .3 },
  natureAmbient: { value: .45 },
  natureBlossomLamp: { value: 6 },
  natureBlossomFill: { value: 4 },
  natureBlossomAlbedo: { value: 1.3 },
  natureBlossomSpill: { value: .5 },
  natureBlossomRose: { value: 1 },
  natureSpill: { value: 1.5 },
  natureSpillInside: { value: .25 },
  /** The plants' lamps: x the lamps' candela times `floraLamps`, y the slots' gain (natureLamps.w over it is the fade). */
  natureFloraLamp: { value: new THREE.Vector2() },
  /** The lamp pools' cone: cos of its edge and of its full-light angle. */
  natureLampCone: { value: new THREE.Vector2(Math.cos(POOL_ANGLE), Math.cos(POOL_ANGLE * (1 - POOL_PENUMBRA))) },
  natureLampProfile: streetLampProfile,
  natureLeafColour: { value: .78 }, natureMapleColour: { value: 1 },
  natureCrownShade: { value: 1 },
  natureStreetAutumn: { value: 0 },
  natureUnder: { value: 0 },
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

/**
 * The alpha test: the base cutoff at full resolution, lower on the coarse mips so crowns keep their coverage. `defer`:
 * the colour passes only decide here and discard after the normal map (`NATURE_DROP`), whose tangent frame takes screen
 * derivatives, which a discarded neighbour would leave undefined at the cut-out's edge (Codex review2). Shadow passes
 * discard at once.
 */
/**
 * The mountain atlas's tree cells (its rows of sugi sprays, maples, beech and oak; not the verge plants, which stand on
 * their card's lower edge): the alpha fades out toward the card's edges along a ragged line (the photograph's own detail),
 * so a spray or cluster cut by its photograph's frame shows no straight card edge at a crown's silhouette (critique 2 C5;
 * `cardEdge`). The middle 62% of the card is untouched.
 */
const CARD_EDGE_GLSL = /* glsl */ `
    #ifdef USE_MAP
    vec2 natureFromEdge = abs(fract(vMapUv * 4.) - .5) * 2.;
    float natureEdge = length(max(natureFromEdge - .62, 0.)) / .38;
    if (vMapUv.y > .25 && natureEdge > .17 && natureCardEdge > 0.) {
      // The photograph's own detail for the ragged edge (its texel's colour, scrambled): no noise to compute, and the
      // colour and shadow passes read the same texel, so a leaf's shadow keeps its edge.
      float natureRag = fract(dot(sampledDiffuseColor.rgb, vec3(17.3, 23.9, 11.1)));
      natureAlpha *= 1. - natureCardEdge * smoothstep(.4, 1., natureEdge + (natureRag - .5) * .45);
    }
    #endif`;
/**
 * The conifer atlas's cards in the colour pass (round 27): a card seen edge-on (a tuft's upright card from below, its tier
 * card from the side) drew as a streak of needles through the tuft. Its cutoff rises to nothing as the card turns
 * within about 20 degrees of edge-on (the face's own normal, from screen derivatives, taken before any discard), so a
 * tuft shows only the cards that face the eye. Not the core (the dense patch, row 1 cell 3), which is a closed solid.
 */
const EDGE_ON_GLSL = /* glsl */ `
    if (!(vMapUv.x > .75 && vMapUv.y > .5 && vMapUv.y < .75)) {
      vec3 natureFace = cross(dFdx(vViewPosition), dFdy(vViewPosition));
      float natureSee = abs(dot(natureFace, vViewPosition)) * inversesqrt(max(dot(natureFace, natureFace) * dot(vViewPosition, vViewPosition), 1e-12));
      natureCut = mix(1.01, natureCut, smoothstep(.12, .36, natureSee));
    }`;
/**
 * Round 27 (coordinator pass 2 item 5): the sugi's core is a solid for the crown seen from 15 m and more; under a tree
 * beside the road (Irohazaka 0:0.3) its spindle read as flat textured planes with hard edges among the tufts. Within
 * 14 m it thins away (its cutoff rises with nearness, gone at 6 m), leaving the trunk and the tufts round it as a sugi's
 * underside looks. Its shadow keeps it (the depth programs do not take this).
 */
const CORE_NEAR_GLSL = /* glsl */ `
    if (vMapUv.x > .75 && vMapUv.y > .5 && vMapUv.y < .75) natureCut = mix(1.01, natureCut, smoothstep(6., 14., length(vViewPosition)));`;
const alphaGlsl = (atlas: NatureAtlas, defer = false) => /* glsl */ `
  bool natureDrop = false;
  {
    vec2 natureTexel = vMapUv * ${ATLAS_SIZE[atlas].toFixed(1)};
    // The level the sampler reads under 8x anisotropic filtering: the minor axis, or the major one over 8.
    float natureMajor = max(length(dFdx(natureTexel)), length(dFdy(natureTexel))), natureMinor = min(length(dFdx(natureTexel)), length(dFdy(natureTexel)));
    float natureLod = log2(max(max(natureMajor * .125, natureMinor), 1e-4));
    float natureCut = natureCutoff;
${MIP_CUTOFF[atlas].map((cut, i) => `    natureCut = mix(natureCut, natureCutoff * ${(cut / .5).toFixed(3)}, clamp(natureLod - ${(4 + i).toFixed(1)}, 0., 1.));`).join('\n')}
    float natureAlpha = diffuseColor.a;${atlas === 'mountain' ? CARD_EDGE_GLSL : ''}${atlas === 'conifer' && defer ? EDGE_ON_GLSL + CORE_NEAR_GLSL : ''}
    natureDrop = natureAlpha < natureCut;
  }
  ${defer ? '' : 'if (natureDrop) discard;'}`;
/** Where a deferred alpha test discards: after the normal map's derivatives. */
const NATURE_DROP = '\n  if (natureDrop) discard;';

const UNIFORMS_GLSL = /* glsl */ `
uniform float natureTime, natureWind, natureWet, natureLampLevel, natureTranslucency, natureCrownDark, natureWetSheen, natureCutoff, natureCardEdge, natureSpotShare, natureAmbient;
uniform float natureBlossomLamp, natureBlossomFill, natureBlossomAlbedo, natureBlossomSpill, natureBlossomRose, natureSpill, natureSpillInside;
uniform vec4 natureLamps[${NATURE_LAMPS}];
uniform vec3 natureLampColour;
uniform vec2 natureFloraLamp, natureLampCone;
uniform float natureLeafColour, natureMapleColour, natureCrownShade, natureStreetAutumn, natureUnder;
uniform vec4 natureLampProfile;`;

/**
 * The sun's (or moon's) light inside a crown (leaves, not petals): the depth of crown, in crown radii, from the leaf
 * toward the light (the leaf's ray through the crown's flattened sphere), each radius letting through about a sixth, the
 * deepest leaves a fifth of it. The shadow map's texels are coarser than a crown, so without this a crown's inside and
 * its far side are lit as its sunlit face is.
 */
const CROWN_SHADE_GLSL = /* glsl */ `
#if NUM_DIR_LIGHTS > 0 && !defined(NATURE_PETALS)
  if (natureCrownShade > 0.) {
    vec3 natureSun = (vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz * vec3(1., vNatureCrownAt.w, 1.);
    natureSun /= max(length(natureSun), 1e-4);
    float natureB = dot(vNatureCrownAt.xyz, natureSun), natureC = dot(vNatureCrownAt.xyz, vNatureCrownAt.xyz) - 1.;
    float natureDisc = natureB * natureB - natureC, natureDepth = 0.;
    if (natureDisc > 0.) {
      float natureRoot = sqrt(natureDisc);
      natureDepth = max(0., -natureB + natureRoot - max(-natureB - natureRoot, 0.));
    }
    float natureShade = mix(1., max(exp(-1.8 * natureDepth), .2), natureCrownShade * natureCrownDark);
    reflectedLight.directDiffuse *= natureShade; reflectedLight.directSpecular *= natureShade;
  }
#endif`;

/**
 * The street lamps' direct light on the period city's plants (irradiance at a vertex, world space): as LIGHT's lamp
 * pools light the road beside them (street-pools.ts, physical receivers), the lamp's candela over the square of the
 * distance, its profile from straight below (a batwing, or the pool's cone over a skirt), out to the pool's reach. A
 * thin card takes light on either face (leaves and blades pass it through).
 */
const FLORA_LAMP_GLSL = /* glsl */ `
vec3 natureFloraLampLight(vec3 world, vec3 normal) {
  if (natureFloraLamp.x <= 0.) return vec3(0.);
  float sum = 0.;
  for (int i = 0; i < ${NATURE_LAMPS}; i++) {
    vec4 lamp = natureLamps[i];
    if (lamp.w <= 0.) continue;
    vec3 to = lamp.xyz - world;
    float d2 = dot(to, to), relative = d2 / ${(POOL_REACH * POOL_REACH).toFixed(1)};
    if (relative >= 1.) continue;
    vec3 l = to * inversesqrt(max(d2, 1e-4));
    float cosine = l.y, cut = smoothstep(natureLampProfile.w, natureLampProfile.z, cosine), shape;
    if (natureLampProfile.x > 0.) {
      float rise = 1. - smoothstep(natureLampProfile.y, 1., cosine);
      shape = mix(natureLampProfile.x, 1., rise * rise) * cut;
    } else {
      shape = smoothstep(natureLampCone.x, natureLampCone.y, cosine);
      if (natureLampProfile.x < 0.) shape = max(shape, -natureLampProfile.x * cut);
    }
    float edge = 1. - relative * relative;
    sum += lamp.w / natureFloraLamp.y * shape * edge * edge / max(.01, d2) * (.35 + .65 * abs(dot(normal, l)));
  }
  return natureLampColour * (natureFloraLamp.x * sum);
}`;

/**
 * The lamps' light at a vertex (world space), as a restrained lobe: falling with distance, taken mostly by leaves that
 * face the lamp, and darkened through the crown for leaves on its far side (`crown`: centre and radius, world). Returns
 * the light (rgb) and writes the light-weighted direction to it.
 */
const LAMP_GLSL = /* glsl */ `
// The light-weighted share of the lamps' light that came through the crown (0: straight from the lamp; petals tint it).
float natureLampDeep;
vec3 natureLampLight(vec3 world, vec3 normal, vec4 crown, float aspect, out vec3 toward) {
  vec3 sum = vec3(0.); toward = vec3(0.); natureLampDeep = 0.;
  if (natureLampLevel <= 0.) return sum;
  float natureDeepSum = 0.;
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
    sum += vec3(w); toward += l * w; natureDeepSum += w * (1. - occlusion);
  }
  natureLampDeep = sum.x > 0. ? natureDeepSum / sum.x : 0.;
  // A soft knee: the leaves beside a lamp glow, never burn white.
  float lit = sum.x * natureLampLevel;
  toward *= natureLampLevel / (1. + .45 * lit);
  return natureLampColour * (lit / (1. + .45 * lit));
}`;


/**
 * The world's lamp heads and lit shop fronts (world-gi.ts's emitters, at LIGHT's levels and reach) on a leaf: their
 * bounce as `soraGiShops` + `soraGiLamps` give it, and where it comes from (luminance-weighted, for glints and light
 * through the leaf). Needs WORLD_GI_GLSL before it.
 */
const SPILL_GLSL = /* glsl */ `
vec3 natureSpillLight(vec3 world, vec3 normal, float wrap, out vec3 toward) {
  vec3 sum = vec3(0.); toward = vec3(0.);
  for (int i = 0; i < ${GI_EMITTERS}; i++) {
    float level = i < ${GI_SHOPS} ? soraGiLevel.x : soraGiLevel.w;
    if (level <= 0.) continue;
    vec3 light = soraGiEmitter(i, world, normal, wrap) * level;
    float power = dot(light, vec3(.3333));
    if (power <= 0.) continue;
    toward += normalize(texelFetch(soraGiEmitters, ivec2(i, 0), 0).xyz - world) * power;
    sum += light;
  }
  return sum;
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
const forestShared = new Map<NatureAtlas, THREE.MeshStandardMaterial>();

/** The crown material of forest-mass.ts's instanced trees: the atlas's own, taking each tree's tint (FOREST_TINT_GLSL). */
export function natureForestFoliage(atlas: NatureAtlas): THREE.MeshStandardMaterial {
  natureMaterials(atlas);
  return forestShared.get(atlas)!;
}

/**
 * Round 27: forest-mass.ts gives each tree a tint (linear), from its season's list: for autumn crimson, vermilion,
 * orange, gold, a russet brown and a late olive. The real picture's forest maples are one template (variant 0, a
 * crimson tree with a scarlet inside), so each tree's cards move along the mountain atlas's maple row by its tint's
 * green over red: crimson stays, vermilion and russet a step (scarlet), orange two, gold and olive to the gold cell,
 * the inside a step further where it can go; the russet and olive are darker. A hillside of maples is then red, orange
 * and gold tree by tree, among its dark sugi, instead of one crimson. Other rows (the oak's leaves) are untouched.
 */
export const FOREST_TINT_STEPS = [.11, .2, .35] as const;
/**
 * The maple cells a forest tint (linear red and green) moves by: 0 (crimson) to 3 (gold). Round 27 pass 3: the dark
 * tints (russet, olive: neither channel over FOREST_TINT_DARK) move a cell further toward gold and keep nearly their
 * brightness, so Irohazaka 0:0.3's mix reads orange and gold, not mud; the sugi stay the dark evergreens among them.
 */
export function forestTintShift(red: number, green: number): number {
  const ratio = green / Math.max(red, 1e-3);
  return Math.min(3, FOREST_TINT_STEPS.filter(step => ratio >= step).length + (Math.max(red, green) < FOREST_TINT_DARK ? 1 : 0));
}
/** Below this (linear, either channel) a forest tint is a dark one (forestTintShift). */
export const FOREST_TINT_DARK = .25;
const FOREST_TINT_PARS_GLSL = /* glsl */ `
#ifdef NATURE_FOREST_TINT
  attribute vec3 forestTint;
#endif`;
const FOREST_TINT_GLSL = /* glsl */ `
#ifdef NATURE_FOREST_TINT
  {
    float natureRatio = forestTint.g / max(forestTint.r, 1e-3);
    float natureShift = min(3., step(${FOREST_TINT_STEPS[0]}, natureRatio) + step(${FOREST_TINT_STEPS[1]}, natureRatio) + step(${FOREST_TINT_STEPS[2]}, natureRatio)
      + step(max(forestTint.r, forestTint.g), ${FOREST_TINT_DARK.toFixed(2)}));
    // A card's corners all lie in its cell (the row is .5-.75 in v; a cell a quarter across): its column from its middle.
    if (uv.y > .5 && uv.y < .75 && natureShift > 0.) {
      float natureColumn = floor(clamp(uv.x * 4., 0., 3.999));
      float natureMove = (min(natureColumn + natureShift, 3.) - natureColumn) * .25;
      #ifdef USE_MAP
        vMapUv.x += natureMove;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv.x += natureMove;
      #endif
      vColor.rgb *= mix(.9, 1., smoothstep(.08, .25, max(forestTint.r, forestTint.g)));
    }
  }
#endif`;
let barkShared: { bark: THREE.MeshStandardMaterial; barkDepth: THREE.MeshDepthMaterial } | null = null;

/** Atlas images still downloading (round 27: the world waits for them before it warms its shaders and captures the
 * cars' reflections, which drew the conifer atlas's first sugi untextured on one build and textured on the next). */
let naturePending = 0;
/** Whether any of the real picture's tree atlases is still loading. */
export function realNatureTexturesLoading(): boolean {
  return naturePending > 0;
}
/** How long (ms) an atlas may hold the worlds' readiness before it counts as settled (failed or not). */
export const NATURE_LOAD_TIMEOUT = 20000;
/**
 * Counts one atlas as loading until the returned callback runs (on load or error) or `timeout` ms pass, whichever comes
 * first, once (review, round 27: a request that never settled held every world's readiness, pixel and clean too).
 */
export function trackNatureLoad(timeout = NATURE_LOAD_TIMEOUT): () => void {
  naturePending++;
  let settled = false;
  const done = () => { if (settled) return; settled = true; naturePending = Math.max(0, naturePending - 1); clearTimeout(timer); };
  const timer = setTimeout(done, timeout);
  return done;
}

function loadTexture(file: string, colour: boolean, repeat: boolean, round = 'r26'): THREE.Texture {
  // Outside a browser (tests) a 1-texel stand-in.
  const done = typeof document !== 'undefined' ? trackNatureLoad() : () => {};
  const texture = typeof document === 'undefined' ? new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
    : new THREE.TextureLoader().load(`${BASE}assets/${round}/nature/${file}`, done, undefined, done);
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
  const leafMap = loadTexture(`${atlas}-leaves-color.webp`, true, false, ATLAS_DIR[atlas]), leafNormal = loadTexture(`${atlas}-leaves-normal.webp`, false, false, ATLAS_DIR[atlas]);
  const foliage = new THREE.MeshStandardMaterial({ map: leafMap, normalMap: leafNormal, normalScale: new THREE.Vector2(.7, .7), vertexColors: true,
    // Round 27: dry leaves and needles are rough (at .62 the sky's sheen on the upturned cards washed Irohazaka's red
    // maples to pale pink); wet ones take their film below (natureWet). The petals keep theirs.
    alphaTest: .5, side: THREE.DoubleSide, roughness: atlas === 'blossom' ? .62 : atlas === 'conifer' ? .84 : .88, metalness: 0 });
  foliage.name = `r26-${atlas}-crown`;
  foliage.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, natureUniforms);
    shader.defines = { ...shader.defines, NATURE_LEAVES: '', ...(atlas === 'blossom' ? { NATURE_PETALS: '' } : {}), ...(atlas === 'conifer' ? { NATURE_NEEDLES: '' } : {}), ...(atlas === 'mountain' ? { NATURE_MAPLES: '' } : {}), ...(atlas === 'street' ? { NATURE_STREET: '' } : {}) };
    // The street's bounce light (world-gi.ts): pale petals take its fill as the walls do, so a cherry away from a lamp
    // still reads as dim pale blossom; leaves take the lamp heads' and shop fronts' spill and the night fill.
    shareWorldGiUniforms(shader);
    shader.uniforms.soraGiEmitters = worldGi.emitters;
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `${WORLD_GI_GLSL}\nvoid main() {`);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\n${LAMP_GLSL}\nattribute vec4 natureCrown;\nvarying vec3 vNatureLamp;\nvarying vec3 vNatureToward;\nvarying float vNatureShell;\nvarying vec3 vNatureSpill;\nvarying vec3 vNatureSpillToward;\nvarying vec4 vNatureCrownAt;\nvarying float vNatureDeep;\nvarying float vNatureTree;`)
      .replace('void main() {', `${WORLD_GI_GLSL}\n${SPILL_GLSL}\n${FOREST_TINT_PARS_GLSL}\nvoid main() {`)
      .replace('#include <color_vertex>', `#include <color_vertex>\n${FOREST_TINT_GLSL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${WIND_GLSL}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
  {
${WORLD_GLSL}
    vec3 natureCrownWorld = (natureModel * vec4(natureCrown.xyz, 1.)).xyz;
    vNatureTree = fract(sin(dot(floor(natureCrownWorld.xz * 2.), vec2(12.9898, 78.233))) * 43758.5453);
    // The crown's ellipsoid (packCrown): horizontal radius, scaled as the tree is, and its flatness.
    float natureCrownRadius = floor(natureCrown.w) * .01 * (length(natureModel[0].xyz) + length(natureModel[1].xyz) + length(natureModel[2].xyz)) / 3.;
    float natureAspect = fract(natureCrown.w) * 10.;
    // How far out in the crown the leaf sits: the spot lights (head lamps) reach the outer shell, not the inside.
    vec3 natureFromCrown = (natureWorld - natureCrownWorld) * vec3(1., natureAspect, 1.);
    vNatureShell = mix(1., smoothstep(.45, .95, length(natureFromCrown) / max(natureCrownRadius, 1e-3)), natureCrownDark);
    // The leaf in the crown's unit sphere (flattened as the crown is), for the sun's path through the crown.
    vNatureCrownAt = vec4(natureFromCrown / max(natureCrownRadius, 1e-3), natureAspect);
    vec3 natureToward;
    vNatureLamp = natureLampLight(natureWorld, natureNormal, vec4(natureCrownWorld, natureCrownRadius), natureAspect, natureToward);
    #ifdef NATURE_STREET
      // The lit street below: the crown's lower half, the leaves facing down most, the top in the dark.
      vNatureLamp += natureLampColour * (natureUnder * natureLampLevel * (1. + .6 * natureWet)
        * (1. - smoothstep(-.75, .35, natureFromCrown.y / max(natureCrownRadius, 1e-3))) * (.4 + .6 * max(0., -natureNormal.y)));
    #endif
    vNatureDeep = natureLampDeep;
    vNatureToward = (viewMatrix * vec4(natureToward, 0.)).xyz;
    vec3 natureSpillToward;
    #ifdef NATURE_PETALS
      vNatureSpill = vec3(0.); natureSpillToward = vec3(0.);
    #else
      vNatureSpill = natureSpillLight(natureWorld, natureNormal, .35, natureSpillToward) * natureSpill;
    #endif
    vNatureSpillToward = (viewMatrix * vec4(natureSpillToward, 0.)).xyz;
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\nvarying vec3 vNatureLamp;\nvarying vec3 vNatureToward;\nvarying float vNatureShell;\nvarying vec3 vNatureSpill;\nvarying vec3 vNatureSpillToward;\nvarying vec4 vNatureCrownAt;\nvarying float vNatureDeep;\nvarying float vNatureTree;`)
      .replace('#include <alphatest_fragment>', alphaGlsl(atlas, true))
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${SPOT_GLSL('vNatureShell')}`)
      .replace('#include <lights_fragment_begin>', '#define getSpotLightInfo( a, b, c ) natureSpotInfo( a, b, c )\n#include <lights_fragment_begin>\n#undef getSpotLightInfo')
      // A card's two faces share the crown's lighting normal (no flip to its back).
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      // The normal map read once: its alpha is the leaf's thinness (translucency below).
      .replace('#include <normal_fragment_maps>', 'vec4 natureNormalTexel = texture2D(normalMap, vNormalMapUv);\n' + THREE.ShaderChunk.normal_fragment_maps
        .replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN = natureNormalTexel.xyz * 2.0 - 1.0;') + NATURE_DROP)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
#ifdef NATURE_NEEDLES
  roughnessFactor = mix(roughnessFactor, .5, natureWet * natureWetSheen);
#else
  roughnessFactor = mix(roughnessFactor, .3, natureWet * natureWetSheen);
#endif
#ifdef NATURE_PETALS
  // Yoshino petals are nearly white: the photograph's colour lifted, short of white.
  diffuseColor.rgb = min(diffuseColor.rgb * natureBlossomAlbedo, vec3(.92));
#else
  // Leaves in the light of a real day are less saturated than the clusters photographed against white; the autumn maples
  // (the mountain atlas's maple row) keep their own share (round 27: deep reds, not dusty rose).
  float natureKeep = natureLeafColour;
  #ifdef NATURE_MAPLES
    if (vMapUv.y > .5 && vMapUv.y < .75) natureKeep = natureMapleColour;
  #endif
  diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.2126, .7152, .0722))), diffuseColor.rgb, natureKeep);
  #ifdef NATURE_STREET
    // Autumn (streetAutumn): each leaf keeps its photograph's light and shade, in its species' turned colour and the
    // brightness of a turned leaf (a yellow ginkgo leaf reflects two to three times what a green one does). The shrubs'
    // cells (row 3, right) stay evergreen.
    if (natureStreetAutumn > 0. && (vMapUv.y > .25 || vMapUv.x < .5)) {
      float natureGrey = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
      vec4 natureTurn = vMapUv.y > .75 ? vec4(.7, .42, .035, 2.4)
        : vMapUv.y > .5 ? vec4(mix(vec3(.5, .085, .03), vec3(.64, .26, .045), vNatureTree), 1.7)
        : vMapUv.y > .25 ? vec4(.5, .34, .1, 1.6) : vec4(.56, .13, .05, 1.6);
      vec3 natureTurned = natureTurn.rgb * (natureGrey * natureTurn.a / dot(natureTurn.rgb, vec3(.2126, .7152, .0722)));
      diffuseColor.rgb = mix(diffuseColor.rgb, min(natureTurned, vec3(.85)), natureStreetAutumn * mix(.9, 1., fract(vNatureTree * 7.31)));
    }
  #endif
#endif`)
      // The sky's and the city glow's light: the crown's inside sees little of it, and at night the crowns stand dark
      // against the sky (natureAmbient), lit where a lamp reaches them.
      .replace('#include <lights_fragment_end>', `${CROWN_SHADE_GLSL}
#include <lights_fragment_end>
#ifdef NATURE_PETALS
  // Pale petals: the night sky's light as on any surface (they read pale grey under the city's clouds), a lighter inside,
  // and the lit street's bounce (the world's fill, LIGHT's level, the petals' spill): less inside the crown and on its
  // top, which faces the dark sky rather than the street. A cluster's petals light each other, so the fill reaches a
  // petal partly off its neighbours, in the petals' colour twice over: on the crown's shell at its brightness (a dusky
  // rose, not the grey-mauve of the cool fill on pale pink), inside the crown, where it has crossed more petals, darker.
  reflectedLight.indirectDiffuse *= mix(.65, 1., vNatureShell);
  {
    float natureBelow = clamp(.5 - .5 * (vec4(normalize(vNormal), 0.) * viewMatrix).y, 0., 1.);
    vec3 natureTwice = diffuseColor.rgb / max(dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)), 1e-3);
    vec3 natureInside = mix(vec3(1.), mix(diffuseColor.rgb, natureTwice, vNatureShell), natureBlossomRose);
    totalEmissiveRadiance += diffuseColor.rgb * natureInside * soraGiFill * (soraGiLevel.y * natureBlossomFill * natureBlossomSpill)
      * mix(.3, 1., vNatureShell) * mix(1., .55 + .45 * natureBelow, natureBlossomRose);
  }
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
      // The lamp's light that came through the crown (its far side, its inside) the petals' colour twice over.
      vec3 natureRose = mix(vec3(1.), natureAlbedo * natureAlbedo, natureBlossomRose * vNatureDeep);
      outgoingLight += vNatureLamp * natureBlossomLamp * natureBlossomSpill * (natureAlbedo * natureRose * .9 + natureThrough);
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
    #ifndef NATURE_PETALS
      // The street's spill (lamp heads, lit shop fronts: their bounce at LIGHT's levels and reach) and the night fill, as
      // the ground beside the tree takes them: the leaves facing them lit in their own colour, through the thin ones toward
      // the source, glinting when wet; the inside keeps a share.
      vec3 natureFill = soraGiFill * (soraGiLevel.y * 1.2 * natureSpill);
      outgoingLight += (vNatureSpill + natureFill) * natureAlbedo * mix(natureSpillInside, 1., vNatureShell);
      float natureSpillPower = length(vNatureSpillToward);
      if (natureSpillPower > 1e-4) {
        vec3 natureSpillDir = vNatureSpillToward / natureSpillPower;
        float natureSpillBack = max(dot(-natureView, natureSpillDir), 0.);
        outgoingLight += vNatureSpill * natureAlbedo * natureAlbedo * 3.2 * natureThin * natureTranslucency
          * (.08 + .92 * natureSpillBack * natureSpillBack) * vNatureShell;
        if (natureWet > 0.) {
          float natureSpillGlint = pow(max(dot(normal, normalize(natureSpillDir + natureView)), 0.), 60.) * natureWet * natureWetSheen * vNatureShell;
          outgoingLight += vNatureSpill * natureSpillGlint * 2.2;
        }
      }
    #endif
  }
#include <opaque_fragment>`);
  };
  foliage.customProgramCacheKey = () => `r26-${atlas}-crown-v14`;
  // Round 27: forest-mass.ts's crowns, each tree its own tint (FOREST_TINT_GLSL): the same material with the tint on.
  const forestFoliage = foliage.clone(), leafCompile = foliage.onBeforeCompile;
  forestFoliage.name = `${foliage.name}-forest`;
  forestFoliage.onBeforeCompile = function (shader, renderer) {
    leafCompile.call(this, shader, renderer);
    shader.defines = { ...shader.defines, NATURE_FOREST_TINT: '' };
  };
  forestFoliage.customProgramCacheKey = () => `r26-${atlas}-crown-v14-forest`;
  forestShared.set(atlas, forestFoliage);
  // The real picture's gloss channel (PIPELINE's helper): wet leaves are a little glossy, never a mirror.
  decorateRealGloss(foliage, '.12 * natureWet * natureWetSheen');
  decorateRealGloss(forestFoliage, '.12 * natureWet * natureWetSheen');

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
  depth.customProgramCacheKey = () => `r26-${atlas}-crown-depth-v3`;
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
/**
 * The real picture's period-city maples (flora.ts): their painted pads are cards up to two metres across, which close
 * to the camera show the photograph's leaves as large flat stars. Each card becomes `count` cards of `scale` its size,
 * scattered over its area (more, smaller clusters with sky between them), each turned up to `turn` radians about the
 * card's up edge (so a tuft of grass cards stands in depth, not as one flat photograph) and a little lighter or darker.
 * `grounded` keeps each new card's foot on the painted card's (grass). Every vertex attribute is carried over; the quads
 * must be four vertices each in order (flora.ts's `card`).
 */
export function realSplitCards(geometry: THREE.BufferGeometry, count: number, scale: number, seed: number, turn = 0, grounded = false): THREE.BufferGeometry {
  const random = seeded(seed), position = geometry.getAttribute('position') as THREE.BufferAttribute;
  const quads = Math.floor(position.count / 4), names = Object.keys(geometry.attributes);
  const out: Record<string, number[]> = Object.fromEntries(names.map(n => [n, []]));
  const indices: number[] = [];
  const p = [0, 1, 2, 3].map(() => new THREE.Vector3()), c = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Vector3();
  const turned = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
  for (let quad = 0; quad < quads; quad++) {
    for (let k = 0; k < 4; k++) p[k]!.fromBufferAttribute(position, quad * 4 + k);
    // card(): p0 = c - a - b, p1 = c + a - b, p2 = c + a + b, p3 = c - a + b.
    a.subVectors(p[1]!, p[0]!).multiplyScalar(.5); b.subVectors(p[3]!, p[0]!).multiplyScalar(.5);
    for (let n = 0; n < count; n++) {
      // `grounded` (grass): every blade card keeps the painted card's foot on the ground.
      const s = .5 * (1 - scale) * (random() * 2 - 1), t = grounded ? -.5 * (1 - scale) : .5 * (1 - scale) * (random() * 2 - 1), shade = .82 + random() * .3;
      c.copy(p[0]!).add(a).add(b).addScaledVector(a, s * 2).addScaledVector(b, t * 2);
      // The card's across edge, turned about its up edge.
      const angle = turn * (random() * 2 - 1);
      up.copy(b).normalize(); side.crossVectors(up, a);
      turned.copy(a).multiplyScalar(Math.cos(angle)).addScaledVector(side, Math.sin(angle));
      const base = out.position!.length / 3;
      for (let k = 0; k < 4; k++) {
        const sa = k === 1 || k === 2 ? 1 : -1, sb = k >= 2 ? 1 : -1;
        q.copy(c).addScaledVector(turned, sa * scale).addScaledVector(b, sb * scale);
        for (const name of names) {
          if (name === 'position') { out.position!.push(q.x, q.y, q.z); continue; }
          const attribute = geometry.getAttribute(name) as THREE.BufferAttribute, i = quad * 4 + k;
          for (let e = 0; e < attribute.itemSize; e++) out[name]!.push(attribute.array[i * attribute.itemSize + e]! * (name === 'color' ? shade : 1));
        }
      }
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const split = new THREE.BufferGeometry();
  for (const name of names) {
    const attribute = geometry.getAttribute(name) as THREE.BufferAttribute;
    split.setAttribute(name, new THREE.Float32BufferAttribute(out[name]!, attribute.itemSize));
  }
  split.setIndex(indices); split.computeBoundingBox(); split.computeBoundingSphere();
  return split;
}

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
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\n${FLORA_LAMP_GLSL}\nvarying vec3 vNatureFloraLamp;`)
      .replace('#include <color_vertex>', `vec3 natureFloraTint;\n${FLORA_CELL_GLSL}\n#include <color_vertex>
  #ifdef USE_BATCHING_COLOR
    vColor.rgb = color * natureFloraTint;
  #endif`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
  {
    vec4 natureAt = vec4(transformed, 1.);
    mat3 natureTurn = mat3(modelMatrix);
    #ifdef USE_BATCHING
      natureAt = batchingMatrix * natureAt; natureTurn = natureTurn * mat3(batchingMatrix);
    #endif
    #ifdef USE_INSTANCING
      natureAt = instanceMatrix * natureAt; natureTurn = natureTurn * mat3(instanceMatrix);
    #endif
    vNatureFloraLamp = natureFloraLampLight((modelMatrix * natureAt).xyz, normalize(natureTurn * objectNormal));
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\nvarying vec3 vNatureFloraLamp;`)
      // The lamps' direct light (irradiance, per vertex) through the leaf's Lambert reflectance, as the road's pools.
      .replace('#include <opaque_fragment>', 'outgoingLight += vNatureFloraLamp * BRDF_Lambert(diffuseColor.rgb);\n#include <opaque_fragment>')
      .replace('#include <alphatest_fragment>', alphaGlsl('mountain', true))
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${NATURE_DROP}`)
      // Ground cover (the verge row: bamboo grass, weeds, susuki) has depth: each tuft dark at its foot, in the shade of
      // its own blades and its neighbours', lit toward the tips.
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(.2126, .7152, .0722))), diffuseColor.rgb, natureLeafColour);
diffuseColor.rgb *= 1. - .25 * natureWet;
if (vMapUv.y < .25) diffuseColor.rgb *= mix(.3, 1., smoothstep(.02, .62, fract(vMapUv.y * 4.)));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .3, natureWet * natureWetSheen);');
  };
  foliage.customProgramCacheKey = () => 'r26-flora-crown-v10';
  // The street lamps and shop fronts light the plants as they light the ground the plants stand on (the period city's
  // ground share, materials.ts), turned-away leaves keeping more of it: the moat's azaleas and the verge's grass catch
  // the lamp beside them and fall dark between lamps, never brighter than the ground's pool.
  decorateWorldGi(foliage, { fill: 1.2, shops: 1, lamps: 1, wrap: .6, key: 'r26-flora-v1' });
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
  depth.customProgramCacheKey = () => 'r26-flora-crown-depth-v3';
  return floraShared = { foliage, depth };
}

/** The mountain atlas's cell (row, column) with a 2-texel inset (no bleeding; corners classify unambiguously). */
export function realFloraCell(row: number, column: number): readonly [number, number, number, number] {
  const [u0, v0, u1, v1] = atlasCell(row, column), e = 2 / 2048;
  return [u0 + e, v0 + e, u1 - e, v1 - e];
}

/** Bark's own share of the lamps (`barkSpill`). */
const barkSpill = { value: .5 };

/**
 * Round 27, fifth pass (FRAME's trace of Irohazaka's "dashed line" in the sky): twigs at least a world pixel across.
 * The world target has no MSAA, so a twig thinner than a pixel is drawn only where a pixel centre falls inside it, and
 * breaks into dashes that crawl as the car moves, as the overhead cables did (thin-wires.ts). Each bark vertex knows its
 * tube's radius (`natureBarkRadius`): where the limb's narrowest width across is under `pixels` world pixels at its depth
 * it grows along its normal to that width, a one-pixel line as a painter draws a bare twig; where it would be under
 * `cut` pixels as modelled (too little of the twig in the pixel to darken it) it narrows to nothing over the next half of
 * `cut`, so a far tree's finest tips go and its limbs stay, and no crown of them turns to a dark mat. Near, every limb
 * is drawn as modelled. Shadows keep the modelled radius (barkDepth). `pixels` 0 draws every limb as modelled.
 */
export const barkThin = { pixels: { value: 1 }, cut: { value: .2 } };
const BARK_THIN_GLSL = `
  {
    vec2 natureTube = natureBarkRadius;
    if (natureTube.x > 0. && natureBarkPixels > 0.) {
#ifdef USE_INSTANCING
      mat4 natureView = modelViewMatrix * instanceMatrix;
#else
      mat4 natureView = modelViewMatrix;
#endif
      float natureScale = length(natureView[0].xyz);
      float natureDepth = max(-(natureView * vec4(transformed, 1.)).z, 1e-3);
      float naturePixel = 2. * natureDepth / (projectionMatrix[1][1] * soraWireHeight);
      // Its narrowest width across as modelled, in world pixels.
      float natureWide = 2. * natureTube.x * natureTube.y * natureScale / naturePixel;
      if (natureWide < natureBarkPixels) {
        float natureDrawn = natureBarkPixels * smoothstep(natureBarkCut, natureBarkCut * 1.5, natureWide);
        float natureTo = .5 * natureDrawn * naturePixel / (natureTube.y * natureScale);
        transformed += normalize(objectNormal) * (natureTo - natureTube.x);
      }
    }
  }`;

/** The bark every tree shares: the generated bark tile, tinted per species by vertex colour. */
function barkMaterials(barkMap: THREE.Texture, barkNormal: THREE.Texture) {
  const bark = new THREE.MeshStandardMaterial({ map: barkMap, normalMap: barkNormal, normalScale: new THREE.Vector2(1.2, 1.2), vertexColors: true,
    roughness: .9, metalness: 0 });
  bark.name = 'r26-street-bark';
  bark.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, natureUniforms);
    shader.uniforms.natureBarkSpill = barkSpill;
    shader.uniforms.soraWireHeight = realThinWire.height;
    shader.uniforms.natureBarkPixels = barkThin.pixels;
    shader.uniforms.natureBarkCut = barkThin.cut;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\n${LAMP_GLSL}\nvarying vec3 vNatureLamp;\nvarying vec3 vNatureToward;
attribute vec2 natureBarkRadius;\nuniform float soraWireHeight;\nuniform float natureBarkPixels;\nuniform float natureBarkCut;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${BARK_THIN_GLSL}\n${WIND_GLSL}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
  {
${WORLD_GLSL}
    vec3 natureToward;
    vNatureLamp = natureLampLight(natureWorld, natureNormal, vec4(0.), 1., natureToward);
    vNatureToward = (viewMatrix * vec4(natureToward, 0.)).xyz;
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\nuniform float natureBarkSpill;\nvarying vec3 vNatureLamp;\nvarying vec3 vNatureToward;`)
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${SPOT_GLSL('natureBarkSpill')}`)
      .replace('#include <lights_fragment_begin>', '#define getSpotLightInfo( a, b, c ) natureSpotInfo( a, b, c )\n#include <lights_fragment_begin>\n#undef getSpotLightInfo')
      // Wet bark: darker and greyer (water fills the furrows: some .04 albedo), its ridges a rough film.
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.2126, .7152, .0722))), .5 * natureWet) * (1. - .6 * natureWet);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .5, natureWet * natureWetSheen);')
      .replace('#include <opaque_fragment>', `outgoingLight += vNatureLamp * diffuseColor.rgb * .12 * natureBarkSpill;
  {
    // A wet trunk in the rain: the water film on the bark's ridges takes a narrow sheen along the lamp's side (the
    // relief breaks it up), so a trunk reads as round and wet, not as a black cut-out.
    float natureLampPower = length(vNatureToward);
    if (natureWet > 0. && natureLampPower > 1e-4) {
      vec3 natureHalf = normalize(vNatureToward / natureLampPower + normalize(vViewPosition));
      // Water's Fresnel: the film shines toward grazing, the limb's outline, not across its face.
      float natureFresnel = .02 + .98 * pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 5.);
      float natureSheen = pow(max(dot(normal, natureHalf), 0.), 24.) * natureWet * natureWetSheen * natureFresnel;
      outgoingLight += natureLampColour * natureLampPower * natureSheen * 6. * natureBarkSpill;
    }
  }
#include <opaque_fragment>`);
  };
  bark.customProgramCacheKey = () => 'r26-street-bark-v7';
  // The street's spill on the trunks and limbs, as on the ground beside them (world-gi.ts at LIGHT's levels), the lamps'
  // at bark's own share (`barkSpill`'s default).
  decorateWorldGi(bark, { fill: 1.2, shops: 1, lamps: .5, wrap: .4, key: 'r26-bark-spill-v2' });
  decorateRealGloss(bark, '.15 * natureWet * natureWetSheen');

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
const templates = new Map<string, { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry }>();
const KIND_SEED: Record<TreeKind, number> = { ginkgo: 0, keyaki: 1, plane: 2, cherry: 3, oak: 4, beech: 5, maple: 6, sugi: 7, sakura: 8, pine: 9 };
function template(species: TreeKind, variant: number, level: 0 | 1 | 2, thin = 1) {
  variant %= treeVariants(species);
  const key = `${species}:${variant}:${level}:${thin}`;
  let t = templates.get(key);
  if (!t) templates.set(key, t = buildStreetTree(species, 101 + variant * 37 + KIND_SEED[species] * 1009, level, variant, thin));
  return t;
}

/**
 * A street-tree group holding every species (one visible at a time: `setStreetSpecies`), each a three-level LOD of
 * shared geometry and materials, so `TreeBatch` instances them. The species of a planting is chosen where it is placed.
 */
export function createRealStreetTree(seed: number, species: readonly TreeKind[] = ['ginkgo', 'keyaki'], scale = natureOptions.treeScale!, planter = true): THREE.Group {
  const group = new THREE.Group(), variant = Math.abs(seed);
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
      // Every level casts its crown's own shadow (the leaf cards through the alpha-tested depth material: a crown-shaped,
      // dappled shadow); the far level's share was not measurable at Irohazaka (paired A/B, -0.5 [-1.6, 0.5] ms).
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

/** A tree of the period city's flora in the real picture (flora.ts): its species, template variant, placement and tint. */
export interface RealFloraTree { species: TreeKind; variant: number; matrix: THREE.Matrix4; colour: THREE.Color }
/** Template height over the painted plant's (flora.ts): a planting keeps its painted height (maple 6.5 m, its crown's top 6-6.6 m
 * with the small clusters of critique 2; sugi 24 m; the black pine 9 m). */
export const REAL_FLORA_TREE_SCALE: Partial<Record<TreeKind, number>> = { maple: .9, oak: .52, beech: .52, sugi: 1.18, pine: 1 };

/**
 * The period city's roadside and garden trees (flora.ts's maples and cedars) in the real picture: the street trees'
 * photographed trees at their nearest level, instanced per species and variant within the chunk (bark and crown; the crown
 * tinted per tree), casting their own cut-out shadows. The geometry is the shared templates': the chunk's disposal must
 * release only the instance buffers (`userData.sharedGeometry`).
 */
export function realFloraTrees(trees: readonly RealFloraTree[]): THREE.InstancedMesh[] {
  const groups = new Map<string, RealFloraTree[]>();
  for (const tree of trees) {
    const key = `${tree.species}:${tree.variant % treeVariants(tree.species)}`;
    const list = groups.get(key) ?? []; list.push(tree); groups.set(key, list);
  }
  const meshes: THREE.InstancedMesh[] = [];
  for (const [key, list] of groups) {
    const [species, variant] = key.split(':') as [TreeKind, string];
    const { bark: barkGeometry, leaves } = template(species, Number(variant), 0, species === 'maple' ? MAPLE_MASS_CARDS : 1);
    const { foliage, bark, depth, barkDepth } = natureMaterials(ATLAS_OF[species]);
    for (const [geometry, material, depthMaterial, part] of [[barkGeometry, bark, barkDepth, 'bark'], [leaves, foliage, depth, 'crown']] as const) {
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      mesh.name = `Period flora r26 ${species} ${part}`;
      list.forEach((tree, n) => { mesh.setMatrixAt(n, tree.matrix); if (part === 'crown') mesh.setColorAt(n, tree.colour); });
      mesh.customDepthMaterial = depthMaterial;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.sharedGeometry = true;
      mesh.computeBoundingSphere(); mesh.computeBoundingBox();
      meshes.push(mesh);
    }
  }
  return meshes;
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
  // Round 27: the maples a size up (with their wider crowns, the near ones reach over the road as in the repaints).
  for (const child of group.children) if (child.userData.streetSpecies === 'maple') child.scale.setScalar(.78 * 1.12);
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
/**
 * The share of a maple's cards the massed plantings keep, each card larger (the same cover): forest-mass.ts's close level
 * and the period city's flora maples (drawn at the nearest level, hundreds a chunk). With the fuller crowns of round 27's
 * second pass the maples were 2.1M triangles at Irohazaka 0:0.45, most of them the flora's.
 */
export const MAPLE_MASS_CARDS = .5;
export function realForestTemplates(): { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry; materials: NatureMaterials }[] {
  return (['oak', 'sugi', 'maple'] as const).flatMap(kind => ([0, 1, 2] as const).map(level => {
    // Round 27 pass 2: the close forest maples (within 35 m, hundreds of them on Irohazaka's slopes) take half the street
    // maple's cards, each larger (the same cover): the fuller crowns had made the maples 2.2M triangles there.
    const t = template(kind, 0, level, kind === 'maple' && level === 0 ? MAPLE_MASS_CARDS : 1);
    // Each kind's own atlas (round 27: the sugi's tufts are on the conifer atlas).
    const materials = natureMaterials(ATLAS_OF[kind]);
    return { bark: t.bark.clone(), leaves: t.leaves.clone(), materials: kind === 'sugi' ? materials : { ...materials, foliage: natureForestFoliage(ATLAS_OF[kind]) } };
  }));
}

/**
 * Shows one species of a street-tree group (others hidden); a group without it keeps its first. `planter`: the kerb
 * planting box's yaw within the group (so it lies square to the kerb whatever the tree's own turn), or null for none.
 */
/**
 * Round 27, fourth pass: the moat's curb trees in the real picture (world.ts's period trees, the near ones on the moat's
 * grass strip). The woods' mix stood there at a woods tree's size (cedars among them); Tokyo's sunrise repaint has a broad
 * spreading tree over the road's edge every few tens of metres, and Aizu's castle moat a row of turned maples. An oak (the
 * woods' broadleaf), or on the autumn routes a maple, MOAT_CURB_SCALE times its planting, a little more every third.
 */
export const MOAT_CURB_SCALE = 2;
export function setRealMoatCurbTree(group: THREE.Object3D, variant: number, autumn = false): void {
  setStreetSpecies(group, autumn ? 'maple' : 'oak');
  group.scale.setScalar(MOAT_CURB_SCALE + variant % 3 * .15);
}

/**
 * Round 27, fifth pass: the routes whose town pavements keep the kerb row in the real picture as Kanda's do (world.ts's
 * street trees: a young zelkova every 16 m in a planting strip of clipped azalea and box, KERB_BED_LENGTH long), and the
 * districts that count as town there. Kyoto's Gion, Shijo and Sanjo pavements and its office streets were bare paving.
 */
export const REAL_KERB_ROWS: Readonly<Record<string, readonly string[]>> = { 'kyoto-1986': ['nikko', 'town', 'office'] };
/** Whether a street tree at a district of a route (its id; none for the arcade's) stands in the kerb row in the real picture. */
export function realKerbRow(route: string | undefined, district: string | undefined): boolean {
  return !!route && !!district && !!REAL_KERB_ROWS[route]?.includes(district);
}

export function setStreetSpecies(group: THREE.Object3D, species: TreeKind, planter: number | null = null): void {
  const trees = group.children.filter(child => child.userData.streetSpecies);
  const has = trees.some(child => child.userData.streetSpecies === species);
  trees.forEach((child, i) => { child.visible = has ? child.userData.streetSpecies === species : i === 0; });
  const box = group.children.find(child => child.userData.kerbPlanter);
  if (box) { box.visible = planter !== null; if (planter !== null) box.rotation.y = planter; }
}

/**
 * Round 27 pass 3: the kerb planting box is a planting strip (植栽帯) 3.6 m along the kerb, its clipped azalea and box
 * hedge running between the street trees (it was a 1.9 m box at the tree's foot).
 */
export const KERB_BED_LENGTH = 3.6;
/**
 * The kerb planting box round a Tokyo street tree's foot (植樹桝): a low precast concrete kerb 1.9 x 1.15 m, soil, and
 * clipped azalea and box shrubs mounded in it (the shrub cells of the street atlas), in metres before the tree's
 * planting scale (`unscale` undoes it). Its long side runs along the kerb (the group's x after `setStreetSpecies`).
 */
export function buildKerbPlanter(seed = 1, length = KERB_BED_LENGTH): { kerb: THREE.BufferGeometry; soil: THREE.BufferGeometry; shrubs: THREE.BufferGeometry } {
  const random = seeded(seed * 613 + 9), halfX = length / 2, halfZ = .575, wall = .1, height = .26;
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
  for (let k = 0, cards = Math.round(78 * length / 1.9); k < cards; k++) {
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
  updateRealWater(); updateRealTerrain(); updateRealLitter(); updateRealFarAutumn();
  barkThin.pixels.value = Math.max(0, o.twigPixels!);
  u.natureTime.value = time; u.natureWind.value = o.wind!; u.natureWet.value = THREE.MathUtils.clamp(wet, 0, 1);
  u.natureTranslucency.value = o.translucency!; u.natureCrownDark.value = o.crownDark!; u.natureWetSheen.value = o.wetSheen!;
  u.natureCutoff.value = o.leafCutoff!; u.natureCardEdge.value = THREE.MathUtils.clamp(o.cardEdge!, 0, 1); u.natureSpotShare.value = o.spotShare!; u.natureAmbient.value = o.ambient!;
  u.natureBlossomLamp.value = Math.max(0, o.blossomLamp!); u.natureBlossomFill.value = Math.max(0, o.blossomFill!);
  u.natureBlossomAlbedo.value = THREE.MathUtils.clamp(o.blossomAlbedo!, 0, 2);
  u.natureBlossomSpill.value = Math.max(0, o.blossomSpill!); u.natureBlossomRose.value = THREE.MathUtils.clamp(o.blossomRose!, 0, 1);
  barkSpill.value = Math.max(0, o.barkSpill!);
  u.natureSpill.value = Math.max(0, o.spill!); u.natureSpillInside.value = THREE.MathUtils.clamp(o.spillInside!, 0, 1);
  // The plants take the lamps as the road does: LIGHT's candela (or the tuned level's), its pools' cone.
  u.natureStreetAutumn.value = realRouteAutumn() * THREE.MathUtils.clamp(o.streetAutumn!, 0, 1);
  u.natureUnder.value = Math.max(0, o.streetUnderLight!);
  u.natureLeafColour.value = THREE.MathUtils.clamp(o.leafColour!, 0, 1.5); u.natureMapleColour.value = THREE.MathUtils.clamp(o.mapleColour!, 0, 1.5); u.natureCrownShade.value = THREE.MathUtils.clamp(o.crownShade!, 0, 1);
  u.natureFloraLamp.value.set(Math.max(0, level) * NATURE_LAMP_CD * Math.max(0, o.floraLamps!), Math.max(o.lampGain!, 1e-3));
  const cone = (lightValues.lampCone ?? 0) > 0 && !((lightValues.lampFloor ?? 0) > 0) ? THREE.MathUtils.degToRad(Math.min(lightValues.lampCone!, 89)) : 0;
  const angle = cone || POOL_ANGLE, penumbra = cone ? THREE.MathUtils.clamp(lightValues.lampPenumbra ?? POOL_PENUMBRA, 0, 1) : POOL_PENUMBRA;
  u.natureLampCone.value.set(Math.cos(angle), Math.cos(angle * (1 - penumbra)));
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
