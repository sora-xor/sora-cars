import * as THREE from 'three';
import { closeSprays, retractSpray, ShootSites } from './ha-shoots';
import grove from './yamanami.json';
import { cedarWaist, leafPanel, stemWidth, type Stem } from './nature-miki';
import kozue from './kozue.json';
import { frameLaterals } from './nature-edawake';
import { corkChart, corkSample, corkSurface } from './nature-kiguchi';
import { continueLeader, joinStems } from './nature-junctions';
import { crownSky, shootLight } from './shoot-light';
import { crownTransfer } from './nature-transfer';
import { pineBrushes, pineSection, sprayShape, turnCedar, grazingSprays } from './nature-shigemi';
import { bindBoughs, boughLayer } from './nature-edaha';
import { bindNeedles, cedarNeedles } from './needle-sprays';
import { blossomPattern, crownDetailGlsl, YOSHINO_GLSL } from './flower-glsl';
import { seeded } from '../period-city/layout';
import { kerbCrossingClear } from '../period-planting';
import { realOptions } from './options';
import { scannedSurface } from '../surfaces';
import { decorateRealGloss } from './gloss';
import { realFrame } from './frame';
import { realLight } from './light-state';
import { photoCourse } from './photo-course';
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
  /** Variation in the bark, moss on the lower trunk and colour from the old needles to the growing tips. */
  woodland: 1,
  /** Wind sway (0: still). */
  wind: 1,
  /** Wet highlights on leaves and bark in rain (0: dry look). */
  wetSheen: 1,
  /** Alpha cutoff of the leaf cards at full resolution (coverage-preserving per mip level below it). */
  leafCutoff: .5,
  /**
   * The mountain and blossom tree cards fade out in their cell's outer band by the photograph's own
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
  readonly stems: Stem[] = [];
  readonly sites?: ShootSites;
  constructor(readonly near = false, species?: TreeKind, readonly habit = species) {
    if (species) this.sites = new ShootSites(species);
  }
  readonly position: number[] = []; readonly normal: number[] = []; readonly uv: number[] = []; readonly color: number[] = [];
  /** Leaves: crown centre (template frame) and radius, for the lamp lobe and the dark interior. */
  readonly crown: number[] = [];
  /** Bark: the tube's radius at the vertex (template metres) and its polygon's inscribed share, cos(pi / sides). */
  readonly barkRadius: number[] = [];
  readonly index: number[] = [];
  get count(): number { return this.position.length / 3; }
  geometry(leaves: boolean, woodBudget=0): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    if (leaves) g.setAttribute('natureCrown', new THREE.Float32BufferAttribute(this.crown, 4));
    else if (this.barkRadius.length === this.count * 2) g.setAttribute('natureBarkRadius', new THREE.Float32BufferAttribute(this.barkRadius, 2));
    if (!leaves && this.stems.length) joinStems(g, this.stems, this.index, woodBudget);
    g.setIndex(this.index); g.computeBoundingBox(); g.computeBoundingSphere();
    this.sites?.attach(g);
    return g;
  }
}

/** The terminal loop recedes from the bud, so the rounded pole
 * of the Blender form still reaches the exact planted shoot. */
function capTip(s: Streams, pole: V3, axis: V3) {
  const stem=s.stems.at(-1)!;
  const { sides, first, rings }=stem;
  const base=first+(rings-1)*(sides+1);
  stem.pole=s.count;
  for (let k=0;k<sides;k+=2) {
    // Split the UVs at the pole, just as on the cylindrical seam.
    s.position.push(pole.x,pole.y,pole.z);
    s.normal.push(axis.x,axis.y,axis.z);
    s.uv.push(s.uv[2*(base+k)]!,s.uv[2*base+1]!+.018);
    s.color.push(s.color[3*base]!,s.color[3*base+1]!,s.color[3*base+2]!);
    s.barkRadius.push(0,Math.cos(Math.PI/sides));
  }
}

/** A tapered tube along a polyline (bark UVs: u round the circumference, v metres along it / 1.6). */
function tube(s: Streams, points: readonly V3[], radii: readonly number[], sides: number, tint: readonly [number, number, number], shade: number,
  fibre?: { around: number; along: number; trunkPhase?: number; sampled?: boolean; leader?: number }, finish = false): void {
  // Keep the original knots at the branch sockets. Fit the flare,
  // exposed forks and the first few bends above them with short
  // Hermite spans. The fine twigs use their own measured profile.
  // The pine shaft already follows a sampled spline.
  const fork = !fibre && sides === DETAIL[0]!.sides[1] && radii[0]! > .05;
  if (s.near && (fork || (fibre && !fibre.sampled && radii[0]! > .1)) && points.length >= 3) {
    const smooth: V3[] = [], widths: number[] = [];
    const slope = (i: number) => (radii[i+1]! - radii[i]!) / Math.max(.001, points[i+1]!.distanceTo(points[i]!));
    const taper = (i: number) => {
      if (!i || i === points.length-1) return slope(i ? i-1 : 0);
      const a = slope(i-1), b = slope(i);
      // Flatten the tangent at the crest of a swollen joint. The harmonic
      // mean elsewhere avoids an overshoot on either side of the collar.
      return a*b > 0 ? 2*a*b/(a+b) : 0;
    };
    for (let j = 0; j < points.length; j++) {
      const a = points[j]!, b = points[j+1];
      smooth.push(a); widths.push(radii[j]!);
      if (b && fibre?.leader && fibre.leader>10 && b.y>2 && a.distanceTo(b)>1.5) {
        // Keep the windows for the 9 cm ginkgo arms close to
        // the width of the limb, even high on the central leader.
        for (const t of [1/7,2/7,3/7,4/7,5/7,6/7]) {
          smooth.push(a.clone().lerp(b,t));
          widths.push(THREE.MathUtils.lerp(radii[j]!,radii[j+1]!,t));
        }
        continue;
      }
      if (!b || b.y < -.1 || (fork ? j >= 3 : a.y > 4.5)) continue;
      const length = a.distanceTo(b);
      if (length < (fork ? .1 : .32)) continue;
      const before = points[Math.max(0,j-1)]!, after = points[Math.min(points.length-1,j+2)]!;
      const left = b.clone().sub(before).normalize(), right = after.clone().sub(a).normalize();
      if ((fork ? j > 0 : a.y > 1.05) && left.dot(right) > .992 && !(fibre?.leader && length > .8)) continue;
      smooth.push(a.clone().lerp(b,.5).addScaledVector(left.sub(right), length*.125));
      widths.push((radii[j]! + radii[j+1]!) * .5 + length*.125*(taper(j)-taper(j+1)));
    }
    points = smooth; radii = widths;
  }
  const tip=points.at(-1)!;
  if (finish) {
    const width=radii.at(-1)! * kozue.tip[0]!;
    const previous=points.at(-2)!;
    const recess=Math.min(.28*tip.distanceTo(previous),width*kozue.tip[1]!);
    const last=tip.clone().addScaledVector(previous.clone().sub(tip).normalize(),recess);
    points=[...points.slice(0,-1),last];
    radii=[...radii.slice(0,-1),width];
  }
  if (s.near) s.stems.push({ first: s.count, sides, rings: points.length });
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
  // Hold the same integer number of repeats the whole way up each limb.
  // Changing it at a taper shears the grain and splits the seam between rings.
  const around = fibre?.around ?? Math.max(1, Math.round(radii[0]! * TAU / 1.05));
  // A full-grown trunk tile stretched along a pencil-thin twig
  // produces threadlike streaks. Keep the grain at twig scale.
  const repeat=fibre?.along ?? (finish ? THREE.MathUtils.clamp(radii[0]!*8,.22,1.6) : 1.6);
  const phase = fibre?.trunkPhase;
  const uvOffset = points[0]!.y * .71 + points[0]!.x * .33;
  for (let i = 0; i < points.length; i++) {
    if (i) along += points[i]!.distanceTo(points[i - 1]!);
    const r = radii[i]!, { n, b } = frames[i]!;
    const height = Math.max(0, points[i]!.y);
    const foot = .62 + .38 * Math.min(1, height / 3);
    const flare = Math.max(0, 1 - height / 1.15) ** 2;
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * TAU;
      normal.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a));
      let radius = r, light = shade * foot, moss = 0;
      if (phase !== undefined) {
        // The close trunk follows the modelled buttresses, including
        // the narrow hollows between them. The lower-resolution shafts
        // retain a single wider fold across several sides.
        let ridge: number;
        if (s.near) {
          const profile = stemWidth(a + phase/3, height);
          // Buttresses disappear into the round, thinner wood of the
          // leading limb. Keep the grain but ease out the radial ridges.
          radius *= fibre?.leader ? THREE.MathUtils.lerp(profile, 1, THREE.MathUtils.smoothstep(height, .75*fibre.leader, fibre.leader)) : profile;
          ridge = THREE.MathUtils.clamp(.5 + (profile-1-.155*flare) / (.118+.36*flare), .08, .94);
        } else {
          ridge = .5 + .32 * Math.cos(3 * a + phase + .31 * along) + .18 * Math.sin(4 * a - phase);
          radius *= 1 + .14 * (ridge - .5) + .54 * flare * ridge;
        }
        light *= (.53 + .84 * ridge) * (1 - .43 * flare);
        moss = (.37 + .63 * flare) * Math.max(0, .57 - ridge);
      }
      p.copy(points[i]!).addScaledVector(normal, radius);
      s.position.push(p.x, p.y, p.z); s.normal.push(normal.x, normal.y, normal.z);
      s.uv.push(k / sides * around + uvOffset, along / repeat + uvOffset);
      s.color.push(tint[0] * light * (1 - moss), tint[1] * light * (1 + moss * .65), tint[2] * light * (1 - moss * .58));
      s.crown.push(0, 0, 0, 0);
      s.barkRadius.push(radius, Math.cos(Math.PI / sides));
    }
  }
  for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < sides; k++) {
    const a = base + i * (sides + 1) + k, b = a + sides + 1;
    // Counter-clockwise seen from outside: the face normals agree with the authored ones (FrontSide shows the near wall).
    s.index.push(a, a + 1, b, a + 1, b + 1, b);
  }
  if (finish) capTip(s,tip,frames.at(-1)!.t);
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
  // The vertex shader identifies maple sprays by row, then shifts an entire card by column.
  // Corners on a cell boundary would fail the row test or shift the right edge into another column.
  maple: [0, 1, 2, 3].map(c => {
    const [u0, v0, u1, v1] = atlasCell(1, c), inset = .5 / ATLAS_SIZE.mountain;
    return [u0 + inset, v0 + inset, u1 - inset, v1 - inset] as const;
  }),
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
  crown: V3, crownRadius: number, halfWidth = size): void {
  const helper = Math.abs(facing.y) < .95 ? v3(0, 1, 0) : v3(1, 0, 0);
  const across = v3().crossVectors(helper, facing).normalize(), up = v3().crossVectors(facing, across);
  const a = across.clone().multiplyScalar(Math.cos(turn)).addScaledVector(up, Math.sin(turn)).multiplyScalar(halfWidth);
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

/** At arm's length a long spray bows out from the supporting wood. Fit
 * the middle section of the Blender fan between the existing endpoints,
 * retaining exactly the same collar, tip and image patch at the next LOD.
 * Small forks and distant boughs keep a twist at both ends. */
function cedarPanel(s: Streams, start: number, bow: boolean): void {
  const a = start, b = a + 1, c = a + 2, d = a + 3;
  turnCedar(s.position,s.normal,start);
  if (!s.near || !bow) {
    s.index.push(a,b,c,a,c,d);
    return;
  }
  const mid = s.count;
  const point = (i: number) => v3().fromArray(s.position,3*i);
  const lo = point(a).lerp(point(b),.5), hi = point(d).lerp(point(c),.5);
  const up = hi.clone().sub(lo).multiplyScalar(.5);
  const along = point(b).add(point(c)).sub(point(a)).sub(point(d));
  const fold = along.cross(up).normalize().multiplyScalar(.76 * up.length());
  for (let k = 0; k < 2; k++) {
    const left = k ? d : a, right = k ? c : b;
    const [, lift, depth] = cedarWaist[k]!;
    const p = (k ? hi : lo).addScaledVector(up,lift!).addScaledVector(fold,depth!);
    const n = v3().fromArray(s.normal,3*left).add(v3().fromArray(s.normal,3*right));
    n.y += k ? .24 : -.14;
    n.normalize();
    s.position.push(p.x,p.y,p.z);
    s.normal.push(n.x,n.y,n.z);
    s.uv.push(.5 * (s.uv[left*2]! + s.uv[right*2]!), s.uv[left*2+1]!);
    for (let ch = 0; ch < 3; ch++) s.color.push(.5 * (s.color[left*3+ch]! + s.color[right*3+ch]!));
    s.crown.push(0,p.y,0,s.crown[4*left+3]!);
  }
  s.index.push(a,mid,mid+1,a,mid+1,d, mid,b,c,mid,c,mid+1);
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
  // The four corners of the modelled spray twist in opposite directions.
  // Keep their centroid on the same twig and the UVs in the same cell,
  // and carry the model's curved normals through the two triangles.
  const curl = s.near ? .74 + .22*Math.cos(turn*3 + c.y) : 0;
  const shape = s.habit && sprayShape(s.habit, turn, c.y);
  const axis = shape ? facing.clone().addScaledVector(a, -shape.tilt / size)
    .addScaledVector(b, -shape.droop / size).normalize() : facing;
  if (shape) {
    // Turn the whole spray before folding it. This keeps both diagonals
    // at their botanical size, even for a steeply drooping maple.
    const swing = new THREE.Quaternion().setFromUnitVectors(facing, axis);
    a.applyQuaternion(swing);
    b.applyQuaternion(swing);
  }
  const inset = s.habit === 'pine' || s.habit === 'sugi' ? 5 / ATLAS_SIZE.conifer : 0;
  for (let j = 0; j < 4; j++) {
    const [x, y, u, v] = corners[j]!;
    const panel = leafPanel[j]!;
    // The two sides grow at different depths. Their displacements sum
    // to zero, so the twig stays at the centre.
    const depth = shape ? x*y*shape.fold : curl*panel[2]!;
    p.copy(c).addScaledVector(a, x + curl*(panel[0]!-x)).addScaledVector(b, y + curl*(panel[1]!-y))
      .addScaledVector(axis, size*depth);
    n.copy(p).sub(heart).multiplyScalar(round / size).addScaledVector(volume, 1).addScaledVector(axis, .15);
    if (shape) {
      n.addScaledVector(a,-.42*y*shape.fold/size)
        .addScaledVector(b,-.42*x*shape.fold/size);
    }
    if (s.near) {
      n.addScaledVector(a, .67*curl*panel[3]!/size).addScaledVector(b, .67*curl*panel[4]!/size)
        .addScaledVector(axis, curl*(panel[5]!-1));
    }
    n.normalize();
    s.position.push(p.x, p.y, p.z); s.normal.push(n.x, n.y, n.z);
    // Leave the outer texels to the neighbouring atlas cell. Oblique
    // reads otherwise pull a dotted seam into the sky beside the spray.
    s.uv.push(u - inset*x, v - inset*y);
    s.color.push(shade.r, shade.g, shade.b); s.crown.push(crown.x, crown.y, crown.z, crownRadius);
  }
  s.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

interface Twig { at: V3; dir: V3; level: number }
/** Level of detail: tube sides per branch order, how deep the branching goes, the card count and size factor. */
interface Detail { sides: readonly number[]; depth: number; cards: number; cardScale: number; segments: number }
const DETAIL: readonly Detail[] = [
  { sides: [20, 8, 4, 3], depth: 3, cards: 1, cardScale: 1, segments: 6 },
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
  oak: { fork: 4.2, leader: false, limbs: [4, 6], angle: [.4, .7], trunkRadius: .3, crown: [8.6, 4.3, 3.6], cards: 512, cardSize: [.55, .84], bark: [.75, .74, .72], leaves: [.92, .96, .9], height: 13,
    coarse: [.246, 2, .07, 3.55] },
  beech: { fork: 4.6, leader: false, limbs: [4, 6], angle: [.35, .6], trunkRadius: .26, crown: [9, 4, 3.9], cards: 300, cardSize: [.8, 1.15], bark: [.92, .92, .88], leaves: [1, .96, .9], height: 13.5 },
  // Its clusters a hand of leaves each (cards .38-.58 m across: leaves about 8-11 cm, as an iroha-momiji's; critique 2 C6).
  // Round 27: a broad, full dome (the repaints roof the road with them): wider and deeper, its limbs spreading lower.
  maple: { fork: 2.1, leader: false, limbs: [4, 6], angle: [.62, .95], trunkRadius: .24, crown: [5.6, 5.2, 3.1], cards: 2300, cardSize: [.2, .29], bark: [.38, .32, .31], leaves: [1, .71, .65], height: 9.5,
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

/** Low maple scrub. The lower fans catch red light reflected off fallen leaves.
 * Three overlapping, tilted crowns share one trunk footprint and the same leaf
 * atlas as the trees above them. The full silhouette stays within .69 m of the
 * root, the radius reserved for an autumn tuft. */
export function mapleScrub(): THREE.BufferGeometry {
  const leaves = new Streams(), random = seeded(8301), crown = v3(0, .4, 0);
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3, radius = i === 0 ? .075 : .224;
    const heart = v3(radius * Math.cos(a), .74 - i * .145, radius * Math.sin(a));
    for (let k = 0; k < 9; k++) {
      const az = a + k * 2.4, lift = (k + random()) / 9;
      const n = v3(Math.cos(az), 1.5 * lift - .38, Math.sin(az)).normalize();
      const at = heart.clone().addScaledVector(n, .12 + .045 * random());
      const tone = (.42 + .87 * lift) * (1.45 - .24 * i);
      const cell = LEAF_CELLS.maple[lift > .64 ? 3 : i === 2 ? 1 : 2]!;
      const colour = new THREE.Color(1.3 * tone, tone, .75 * tone);
      tuftCard(leaves, at, n, v3(n.x, n.y + .45, n.z).normalize(), .17 + .04 * random(),
        random() * TAU, cell, colour, crown, packCrown(.46, .52), heart);
    }
  }
  return leaves.geometry(true);
}

/** One tree at one level of detail: bark and leaves, in the template frame (y up, base at 0, about 12 m tall). */
export function buildStreetTree(species: TreeKind, seed: number, level: 0 | 1 | 2, variant = 0, cardShare = 1): { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
  if (species === 'sugi') return buildSugi(seed, level, variant);
  if (species === 'pine') return buildPine(seed, level);
  const shape = SHAPES[species], detail = DETAIL[level]!, random = seeded(seed * 7919 + 17), bark = new Streams(level === 0), leaves = new Streams(level === 0, level === 0 ? species : undefined, species);
  // Every level grows the same tree: the structure (and the random numbers it takes) is always the nearest level's, the
  // coarser levels draw fewer orders of wood with fewer segments and a subset of its cards (larger), so nothing jumps
  // when a tree changes level.
  const full = DETAIL[0]!, step = Math.max(1, Math.round(full.segments / detail.segments));
  const thin = <T>(list: T[]): T[] => list.filter((_, i) => i % step === 0 || i === list.length - 1);
  const HEIGHT = shape.height ?? TEMPLATE_HEIGHT;
  const crownCentre = v3(0, shape.crown[0], 0), [, crownX, crownY] = shape.crown;
  const twigs: Twig[] = [];
  const tallFork = species === 'oak' || species === 'beech' || species === 'keyaki' || species === 'plane';
  const leanRange = species === 'maple' ? .28 : .12;
  const lean = v3((random() - .5) * leanRange, 1, (random() - .5) * leanRange).normalize();
  // The trunk: to the fork, or to the top for a leader.
  // Mature maples keep a sinuous central limb through several tiers of lateral
  // branches. Stagger their junctions along it so the shoulder isn't a bare V.
  const trunkTop = species === 'maple' ? 4.45 + .25 * (variant % 4) : shape.leader ? HEIGHT * .93 : shape.fork * (tallFork ? 1.16 : 1);
  const trunkPoints = limbPoints(v3(0, -.35, 0), lean, trunkTop + .35, v3(0, 1, 0), .2, Math.max(2, full.segments), random);
  if (species === 'maple') {
    for (let i = 1; i < trunkPoints.length; i++) {
      const bow = Math.sin(i * .95) * .19;
      trunkPoints[i]!.x += bow * Math.cos(seed);
      trunkPoints[i]!.z += bow * Math.sin(seed);
    }
  }
  const trunkRadii = trunkPoints.map((_, i) => {
    const t = i / (trunkPoints.length - 1);
    // Root flare at the foot, then the taper (a leader thins to a whip at the top).
    if (species === 'maple') return .29 * (1 + .44 * Math.max(0, 1 - t * 4)) * (1 - .74 * t ** 1.65);
    return shape.trunkRadius * (1 + .35 * Math.max(0, 1 - t * 6)) * (shape.leader ? 1 - .82 * t : 1 - .25 * t - (tallFork ? .25 * t ** 5 : 0));
  });
  const stem = thin(trunkPoints), widths = thin(trunkRadii);
  // A ring just above the soil keeps the foot from tapering straight up
  // to the first shoulder on tall trees. Leave the branching path untouched.
  if (level !== 2 && stem[1]!.y > .31) {
    const t = (.12 - stem[0]!.y) / (stem[1]!.y - stem[0]!.y);
    stem.splice(1, 0, stem[0]!.clone().lerp(stem[1]!, t));
    widths.splice(1, 0, Math.max(1.09 * shape.trunkRadius, widths[1] + .01));
  }
  // Finish growing the leading limb before sweeping its trunk. This
  // keeps the bark and the interior of the fork one continuous mesh.
  type Limb = { wood: V3[]; widths: number[]; order: number; tone: number; parent?: Limb; stem?: Stem };
  const branches: Limb[] = [];
  const along = (points: V3[], t: number) => {
    const f = t * (points.length - 1), i = Math.min(points.length - 2, Math.floor(f));
    return points[i]!.clone().lerp(points[i + 1]!, f - i);
  };
  /** A branch and (to `depth`) its children; twigs at its ends carry the leaf cards. */
  const inside = (p: V3) => Math.hypot(p.x / crownX, (p.y - crownCentre.y) / crownY, p.z / crownX);
  const branch = (from: V3, dir: V3, length: number, radius: number, order: number, parent?: Limb) => {
    // A fork below the canopy can miss it altogether. Shortening such
    // a limb strands its entire family of twigs at the trunk. Bring the
    // tip just inside the crown instead, leaving the collar where it grew.
    if (order === 1 && tallFork && from.y < crownCentre.y - crownY) {
      const target = from.clone().addScaledVector(dir, length), reach = inside(target);
      if (reach > .95) {
        target.sub(crownCentre).multiplyScalar(.9 / reach).add(crownCentre);
        length = target.distanceTo(from);
        dir = target.sub(from).normalize();
      }
    }
    // A branch ends inside the crown's envelope (its twigs carry the outer leaves), so no bare wood pokes out of it.
    for (let k = 0; k < 6 && inside(from.clone().addScaledVector(dir, length)) > .95; k++) length *= .8;
    const out = v3(dir.x, 0, dir.z).normalize();
    // Limbs curve upward toward their ends (a vase), laterals of a leader droop a little and rise at the tips.
    const bend = shape.leader ? v3(out.x * .6, .8, out.z * .6).normalize() : v3(out.x * .4, 1, out.z * .4).normalize();
    // Limbs and branches kink at every segment (a pruned street tree's wood is never straight).
    const points = limbPoints(from, dir, length, bend, shape.leader ? .25 : .35, Math.max(2, full.segments - order + 1), random, .38);
    // Mature primary limbs bow out from the fork before turning up. Keep both ends
    // fixed and branch from the bent path, including at the coarser levels.
    if ((species === 'maple' || tallFork) && order === 1) {
      const bow = v3(out.x * .49, -.33, out.z * .49).multiplyScalar(length / (tallFork ? 6 : 4));
      for (let i = 1; i < points.length - 1; i++) points[i]!.addScaledVector(bow, Math.sin(Math.PI * i / (points.length - 1)));
    }
    const radii = points.map((_, i) => radius * (1 - .7 * i / (points.length - 1)));
    // The short, swollen collar where the limb grows out of its parent.
    if (order === 1) { radii[0] *= 1.46; radii[1] *= 1.1; }
    const tone = .95 + random() * .1;
    let limb: Limb | undefined;
    if (order <= detail.depth && detail.sides[order]) {
      const wood = thin(points), widths = thin(radii);
      limb={ wood, widths, order, tone, parent };
      branches.push(limb);
    }
    if (order >= full.depth) { twigs.push({ at: points.at(-1)!, dir: points.at(-1)!.clone().sub(points.at(-2)!).normalize(), level: order }); return; }
    const children = order === 0 ? 3 + Math.floor(random() * 2) : 2 + Math.floor(random() * 2);
    for (let k = 0; k < children; k++) {
      const t = .35 + .6 * (k + random() * .6) / children, at = along(points, t);
      // Maples fan out sideways on their smaller branches. Give the forks room to fill the
      // space between the main limbs instead of stacking every spray along the same diagonal.
      const yaw = Math.atan2(out.z, out.x) + (random() - .5) * (species === 'maple' ? 3.8 : 2.2), up = .25 + random() * .7;
      const childDir = v3(Math.cos(yaw) * Math.cos(up), Math.sin(up), Math.sin(yaw) * Math.cos(up)).lerp(dir, species === 'maple' ? .12 : .3).normalize();
      branch(at, childDir, length * (.45 + random() * .2), radius * .55, order + 1, limb);
      // Twigs along the branch too, so the crown fills from inside, not only at the tips.
      if (order + 1 >= full.depth) twigs.push({ at, dir: childDir, level: order + 1 });
    }
    twigs.push({ at: points.at(-1)!, dir: points.at(-1)!.clone().sub(points.at(-2)!).normalize(), level: order });
  };
  const limbs = shape.limbs[0] + Math.floor(random() * (shape.limbs[1] - shape.limbs[0] + 1)), spin = random() * TAU;
  for (let i = 0; i < limbs; i++) {
    const yaw = spin + i / limbs * TAU * (shape.leader ? 2.4 : 1) + (random() - .5) * .6;
    let angle = shape.angle[0] + random() * (shape.angle[1] - shape.angle[0]);
    let from: V3, length: number;
    if (shape.leader) {
      // Whorled laterals up the leader, shorter toward the top (a cone).
      const t = (i + random() * .5) / limbs, y = shape.fork + t * (HEIGHT * .9 - shape.fork);
      from = along(trunkPoints, (y + .35) / (trunkTop + .35));
      length = crownX * (1.15 - .9 * t) + .5;
    } else if (species === 'maple') {
      const tier = i / (limbs - 1);
      from = along(trunkPoints, .43 + .57 * tier);
      angle += .15 - .64 * tier ** 3;
      length = (5.12 - 1.84 * tier) * (.88 + random() * .19);
    } else {
      if (tallFork) {
        // Stagger the limbs along the stem. The lower ones spread, the
        // last one continues upright, closing the top of the trunk.
        const tier = i / (limbs - 1);
        angle += .12 * (1 - tier) - .29 * tier ** 3 + (random() - .5) * .12;
        const t = .68 + .32 * tier + (random() - .5) * .045;
        from = along(trunkPoints, i === limbs - 1 ? 1 : t);
        from.addScaledVector(v3(Math.cos(yaw), 0, Math.sin(yaw)), random() * .07);
      } else {
        from = trunkPoints.at(-1)!.clone().add(v3((random() - .5) * .3, -random() * .5, (random() - .5) * .3));
      }
      length = Math.hypot(crownX * .75, (shape.crown[0] + crownY * .55 - from.y)) * (.75 + random() * .15) / Math.max(.5, Math.cos(angle * .5));
    }
    const dir = v3(Math.cos(yaw) * Math.sin(angle), Math.cos(angle), Math.sin(yaw) * Math.sin(angle)).normalize();
    branch(from, dir, length, species === 'maple' ? .157 - .067 * i / (limbs - 1) : shape.trunkRadius * (shape.leader ? .3 : .44), 1);
  }
  if (level === 0 && !shape.leader) {
    // The highest lateral is the leader even when a broad branch leans
    // further out than its parent. Retain all the original twig sockets.
    let leader = 0;
    for (let i=1; i<branches.length; i++) {
      const b = branches[i]!;
      if (b.order === 1 && b.wood[0]!.y > branches[leader]!.wood[0]!.y) leader=i;
    }
    const arm = branches.splice(leader,1)[0]!;
    continueLeader(stem,widths,arm.wood,arm.widths);
  }
  tube(bark, stem, widths, detail.sides[0]!, shape.bark, 1,
    { around: 2, along: 1.84, trunkPhase: seed * 2.399963, leader: trunkTop });
  // Form the older boughs first. The close twigs can then grow into
  // the free panels of their parents, even in a crowded whorl.
  let tips=0;
  if (!level) {
    // Short stems have less curvature to resolve. Process these
    // first so that any spare bends go to the longest shoots.
    const reach=(b:Limb)=>b.wood[0]!.distanceToSquared(b.wood.at(-1)!);
    branches.sort((a,b)=>a.order-b.order || (a.order===3 ? reach(a)-reach(b) : 0));
    tips=branches.filter(b=>b.order===3).length;
  }
  let tipsLeft=tips, caps=0;
  for (const b of branches) {
    const lateral=!level && b.order===2, twig=!level && b.order===3;
    if (!level && b.order<3) {
      frameLaterals(b.wood,b.widths,branches.filter(child=>child.parent===b),
        lateral ? 2 : 0, lateral && shape.leader ? 1 : Infinity);
    }
    if (lateral && !shape.leader) {
      for (const i of [0,2]) {
        b.wood.splice(i+1,0,b.wood[i]!.clone().lerp(b.wood[i+1]!,.5));
        b.widths.splice(i+1,0,(b.widths[i]!+b.widths[i+1]!)*.5);
      }
    }
    if (twig) {
      // Each extra bend costs twelve faces. A tall ginkgo can carry
      // over a hundred tips. Keep all of them and simplify the course
      // of the shortest stems first, leaving both ends in place.
      const cards=2*Math.max(14,Math.round(shape.cards*cardShare));
      const spare=11998-cards-bark.index.length/3-caps;
      const bends=Math.max(2,Math.min(5,Math.floor((spare/tipsLeft-6)/12)));
      if (bends===5) {
        b.wood.splice(1,0,b.wood[0]!.clone().lerp(b.wood[1]!,.5));
        b.widths.splice(1,0,(b.widths[0]!+b.widths[1]!)*.5);
      } else if (bends<4) {
        const keep=(_v:unknown,i:number)=>i!==1 && (i!==3 || bends===3);
        b.wood=b.wood.filter(keep);
        b.widths=b.widths.filter(keep);
      }
      tipsLeft--;
    }
    const sides=lateral || twig ? 6 : detail.sides[b.order]!;
    tube(bark,b.wood,b.widths,sides,shape.bark,b.tone,undefined,!level);
    if (!level) {
      caps+=sides;
      b.stem=bark.stems.at(-1)!;
      if (lateral || twig) b.stem.parent=b.parent?.stem ?? bark.stems[0];
      if (twig) b.stem.young=true;
    }
  }
  // Leaf cards on the twigs: a card at each twig and a share spread around it, kept inside the crown's ellipsoid.
  const share = level && shape.coarse ? shape.coarse[(level - 1) * 2]! : detail.cards;
  // `cardShare` (the forest's close maples, round 27): that share of the cards, each larger by its square root's inverse.
  // At 75 m the old avenue trees traded a handful of enormous flat
  // rectangles for several hundred little sprays. Keep more of their
  // outer fans at the last level, at the same projected leaf area.
  const street = ATLAS_OF[species] === 'street' || species === 'sakura';
  const density = level !== 2 ? 1 : street ? 1.69 : species === 'maple' ? 1.18 : 1.32;
  const scale = (level && shape.coarse ? shape.coarse[(level - 1) * 2 + 1]! : detail.cardScale) / Math.sqrt(cardShare * density);
  const total = Math.max(14, Math.round(shape.cards * share * cardShare * density)), cells = LEAF_CELLS[species];
  const shade = new THREE.Color(), facing = v3(), volume = v3(), c = v3();
  for (let k = 0; k < total; k++) {
    // Tips are collected limb by limb. Visit every eighth of the tree
    // before picking a second spray on the same arm. A distant crown is
    // a prefix of the close one, with the same forks still occupied.
    const quantile = ((k * 5) % 8 + random()) / 8;
    const twig = twigs[Math.floor(quantile * twigs.length)]!;
    // The spread is the nearest level's, so a card kept at a coarser level stays where it was (only larger).
    const spread = species === 'maple' ? 1.24 : .45 + .5 * full.cardScale;
    c.copy(twig.at).add(v3((random() - .5) * spread * 1.6, (random() - .35) * spread, (random() - .5) * spread * 1.6));
    // A handful of the oak's lateral sprays arch back down towards the
    // lower forks. Take the same shoots at every level of detail.
    if (species === 'oak' && k % 5 === 2) {
      c.addScaledVector(twig.dir, -.57);
      c.y -= .45 + .28 * twig.dir.y;
    }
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
    const reference = species === 'maple' || species === 'sakura' ? 'maple'
      : species === 'beech' || species === 'ginkgo' || species === 'plane' ? 'beech' : 'oak';
    const sky = crownSky(reference, height01, Math.atan2(c.z-crownCentre.z, c.x-crownCentre.x) + seed * .37);
    const tint = (.74 + random() * .36) * (.26 + .74 * sky);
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
    leaves.sites?.add(twig.at, c, leaves.count);
    if (species === 'maple' || species === 'beech') {
      // Repeated silhouettes are most apparent under the low lamps. Let
      // clusters on neighbouring forks age together and turn each normal
      // out around the spray. Use its own centre so the many small maple
      // sprays keep the same roundness as the isolated, larger beech tips.
      const flush = noise3(twig.at.x, twig.at.y, twig.at.z, seed + 31);
      shade.r *= .61 + .69 * flush;
      shade.g *= .67 + .71 * flush;
      shade.b *= 1.18 - .32 * flush;
      tuftCard(leaves, c, facing, volume, size, turn, cell, shade, crownCentre, packCrown(crownX, crownY), c, .47);
    } else if (species === 'oak' || species === 'sakura' || ATLAS_OF[species] === 'street') {
      // Each shoot rounds away from its own stem. Low branches see warm
      // street light under cooler, thinner new growth at the top.
      const tone = noise3(c.x * .91, c.y * .91, c.z * .91, seed);
      shade.r *= .65 + .65 * tone;
      shade.g *= .7 + .48 * tone;
      shade.b *= 1.3 - .29 * tone;
      tuftCard(leaves, c, facing, volume, size, turn, cell, shade, crownCentre, packCrown(crownX, crownY), twig.at, .53);
    } else card(leaves, c, facing, volume, size, turn, cell, shade, crownCentre, packCrown(crownX, crownY));
  }
  // The smaller avenue trees use the study with the closest habit.
  // Match the crown centre and the vertical and horizontal radii before
  // sampling. This also registers all three detail levels to one field.
  const study = species === 'maple' || species === 'sakura' || species === 'cherry' ? 'maple'
    : species === 'beech' || species === 'ginkgo' || species === 'plane' ? 'beech' : 'oak';
  const [cy, width, height] = SHAPES[study].crown;
  const vertical = height / crownY;
  return { bark: bark.geometry(false,11998-leaves.index.length/3),
    leaves: crownTransfer(leaves.geometry(true), study, width / crownX, vertical, cy - crownCentre.y * vertical) };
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

// In the light above the lower boughs, limbs fill out the centre of the
// crown. A mature tree keeps this width farther up towards the leader.
// Leave the low sprays and the final upright shoot at their planted size.
function upperWhorl(t: number): number {
  const spread = THREE.MathUtils.smoothstep(t, .17, .31);
  const taper = 1 - .16 * THREE.MathUtils.smoothstep(t, .31, .68);
  const shoulder = .33 * THREE.MathUtils.smoothstep(t, .74, .89);
  return spread * (taper + shoulder) * (1 - THREE.MathUtils.smoothstep(t, .88, .985));
}

/** At a distance, one spray per branch instead of two on alternating branches.
 * Keep each branch in place and follow the spiral right up to the leader. */
const SUGI_DETAIL = [{ size: 1, inner: true, top: true }, { size: 1.28, inner: false, top: false },
  { size: 1.28, inner: false, top: false }] as const;
/** A sugi tuft's colour over the photographs' (the sprays shot in flat light read a lighter, yellower green). */
const SUGI_TONE = [.64, .99, 1.16] as const;

/**
 * A sugi (Cryptomeria japonica) about 20 m tall (round 27; critique 3: the round 26 tree read by day as a bare pole hung
 * with strips). A straight, buttressed trunk of red-brown bark in long vertical fibres, a few dead stubs below the crown,
 * and from about a third of its height a narrow conical crown of branches set spirally round the trunk (the golden angle,
 * one every 25 cm), the low ones drooping and the high ones rising. Every branch carries a tapering spray of needles
 * from the trunk to the hanging tip, with more light on its outward growth. The nearest level adds a second spray
 * on the other side, a pair of forks on longer branches, and an upper fan seen from below. Inside, an opaque core of dense
 * needles (the atlas's patch) stands in for the crown's depth, so the sky shows only between the outer tufts, never through
 * the middle. Each tuft lights against its own height's slice of the crown (an ellipsoid round the trunk at that height),
 * so the sun's side and the far side of a narrow cone read, not those of one sphere round the whole crown.
 *
 * The lower detail levels each keep a single spray spanning the whole branch.
 * Skipping alternate branches caused gaps at regular intervals near the spire.
 */
function buildSugi(seed: number, level: 0 | 1 | 2, variant: number): { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
  const random = seeded(seed * 4243 + 5), detail = SUGI_DETAIL[level]!, bark = new Streams(level === 0), leaves = new Streams(level === 0, level === 0 ? 'sugi' : undefined, 'sugi'), height = 20;
  // The mature tree has shed more of its lower branches. The narrower stem
  // still carries them lower down, with a longer sweep toward the light.
  const slender = variant % 2 !== 0, girth = slender ? .257 : .375, shoulder = slender ? .63 : 1.47;
  const tint = slender ? [.88, .8, .71] as const : [1, .78, .64] as const, up = v3(0, 1, 0);
  const crownBase = height * ((slender ? .235 : .3) + random() * .06), span = height * .975 - crownBase, widest = 2.4 + random() * .45;
  const sweep = slender ? .65 : .3, sweepX = (random() - .5) * sweep, sweepZ = (random() - .5) * sweep;
  const trunkAt = (y: number, out = v3()) => out.set(sweepX * Math.sin(Math.PI * y / height), y, sweepZ * Math.sin(Math.PI * y / height));
  // tube() flutes the base. Keep even the outer ridges inside the former
  // root envelope so the additional relief cannot reach the carriageway.
  const trunkRadius = (y: number) => girth * Math.pow(Math.max(0, 1 - y / height), .9) + .015;
  const heights = level === 0 ? [-.5, 0, .4, 1, 2, 3.5, crownBase, crownBase + span * .3, crownBase + span * .6, crownBase + span * .85, height * .985]
    : level === 1 ? [-.5, .4, 1.6, crownBase, crownBase + span * .5, height * .985] : [-.5, 1, crownBase + span * .3, height * .985];
  tube(bark, heights.map(y => trunkAt(y)), heights.map(trunkRadius), DETAIL[level]!.sides[0]!, tint, 1,
    { around: slender ? 3 : 4, along: 3.2, trunkPhase: seed * 2.399963 });
  // Low buttress roots return into the soil inside the planting envelope.
  // A separate seed keeps the branches registered on a change of detail.
  if (level === 0) {
    const root = seeded(seed * 781 + 31);
    const count = slender ? 4 : 6;
    for (let i = 0; i < count; i++) {
      const yaw = TAU * (i + .46 * root()) / count + seed;
      const spread = girth + .32 + .113 * root(), width = girth * (.38 + .15 * root());
      const at = (r: number, y: number) => v3(r * Math.cos(yaw), y, r * Math.sin(yaw));
      tube(bark, [at(girth * .48, .59 + root() * .39), at(girth + .1, .25), at(spread, -.18)],
        [width, width * .83, width * .32], 7, tint, .83, { around: 1, along: 2.5 });
    }
  }
  // Dead branch stubs below the crown (a forest sugi self-prunes its shaded lower branches).
  const stubs = Array.from({ length: 6 }, () => [random(), random(), random()] as const);
  if (level === 0) for (const [a, b, c] of stubs) {
    const y = 2.6 + a * (crownBase - 3.2), yaw = b * TAU, from = trunkAt(y), length = .25 + c * .45;
    tube(bark, [from, from.clone().add(v3(Math.cos(yaw) * length, -length * .25, Math.sin(yaw) * length))], [.035, .012], 5, [.62, .56, .52], .8);
  }
  const branches = Math.round((span - (slender ? height * .065 : 0)) / .25);
  const facing = v3(), volume = v3(), centre = v3(), shade = new THREE.Color(), out = v3(), dir = v3(), base = v3(), tip = v3(), mid = v3(), crown = v3();
  // Run each spray from the branch collar out to the growing end. A broad
  // root of older needles, a sweep to the side and a narrow drooping end
  // give the branch a continuous profile against the sky. At close range
  // the forks on either side and the upper fan fill it out in depth.
  const across = v3(), p = v3(), n = v3();
  const spray = (size: number, ao: number, cell: Cell, slice: number, side: number, skew: number, fork: boolean, bow = false) => {
    const [u0, v0, u1, v1] = cell, start = leaves.count, packed = packCrown(slice, slice * 2);
    const reach = size * (fork ? .75 : 1);
    const leader = THREE.MathUtils.smoothstep(base.y, 14, 18.8);
    const offset = side * reach * (fork ? .96 : .59 + .32 * skew) * (1 - .28 * leader);
    for (const corner of [0, 1, 2, 3]) {
      const end = corner === 1 || corner === 2, upper = corner >= 2;
      if (end) {
        p.copy(tip);
        if (fork) p.lerp(mid, .53);
        p.addScaledVector(out, reach * (fork ? .12 : .68 - .31 * leader));
        p.lerp(base, .31 * leader);
        p.addScaledVector(across, offset);
        p.y -= reach * (.22 + .16 * skew);
      } else {
        // Overlap the leader even when filtering removes the first
        // few texels of a spray on a backlit, very narrow branch.
        p.copy(base).lerp(mid, fork ? .83 : .46 - .79 * leader);
        p.addScaledVector(across, -offset * .34 * (1 - leader));
      }
      // The last twigs hang away from the woody axis. A twist exposes
      // the upper needles to the sky and turns the lower fringe under.
      // The last fork is a hanging fan. A thick end here leaves a
      // solid mitten against the sky, particularly after mip filtering.
      const depth = reach * (end ? .36 + .22 * skew + .1 * THREE.MathUtils.smoothstep(base.y, 8, 11) : 1.02);
      p.y += depth * (upper ? .94 : -1.17);
      p.addScaledVector(across, depth * side * (upper ? -.84 : .84));
      n.copy(out).multiplyScalar(end ? .94 : .55).addScaledVector(across, side * (fork ? .67 : .32))
        .addScaledVector(up, upper ? .88 : -.25).normalize();
      const light = ao * (end ? 1.32 : .82) * (upper ? 1.14 : .82);
      leaves.position.push(p.x, p.y, p.z);
      leaves.normal.push(n.x, n.y, n.z);
      leaves.uv.push(end ? u1 : u0, upper ? v1 : v0);
      leaves.color.push(SUGI_TONE[0] * light, SUGI_TONE[1] * light, SUGI_TONE[2] * light);
      leaves.crown.push(0, p.y, 0, packed);
    }
    if (leaves.sites) {
      const end = v3().fromArray(leaves.position, (start+1)*3).lerp(v3().fromArray(leaves.position, (start+2)*3), .5);
      leaves.sites.add(mid.clone().lerp(tip,.47), end.lerp(base,.13), start, bow);
    }
    cedarPanel(leaves, start, bow);
  };
  // Sample the upper whorls of the two modelled cedars. Retain the
  // planting's original branch count and sequence across all levels.
  const study = slender ? grove.sugiYoung : grove.sugiOld;
  const top = slender ? 18 : 21, foot = slender ? 3.8 : 7.4;
  const whorls = study.fans.filter(([, h]) => h / 100 > foot + (top - foot) * .54);
  for (let i = 0; i < branches; i++) {
    // Every level takes every branch's random numbers, so the coarser ones keep the nearest level's branches.
    const r = Array.from({ length: 9 }, () => random());
    const t = (i + .3 + .4 * r[0]!) / branches;
    const [x, , z, width, , light] = whorls[Math.floor(Math.max(0, (t - .54) / .46) * whorls.length)];
    const upper = THREE.MathUtils.smoothstep(t, .55, .74) * (1 - THREE.MathUtils.smoothstep(t, .9, 1));
    const y = crownBase + t * span + upper * .081 * Math.sin(.13 * z);
    const yaw = i * 2.399963 + (r[1]! - .5) * .5 + .34 * upper * Math.atan2(z, x);
    // Neighbouring crowns suppress a run of branches on one side, leaving
    // a few long sprays over shorter tiers. All LODs keep the same gaps.
    const crowded = Math.max(0, Math.cos(yaw + seed + t * 5)) * (1 - t);
    const narrow = sugiCrownRadius(t, widest);
    const growth = (.73 + .25 * r[2]!) * (1 - .32 * crowded);
    // A mature cedar carries broad upper whorls beneath its leader. Put
    // that growth into the existing boughs, including the woody axis, so
    // their tips and sprays stay together across all three detail levels.
    const radius = narrow + upperWhorl(t) * shoulder;
    const length = radius * growth;
    // Low branches droop, high ones rise toward the spire.
    const sweep = THREE.MathUtils.smoothstep(t, .18, .47);
    const elevation = THREE.MathUtils.lerp(-.3, .45 - .11 * sweep, t) + (r[3]! - .5) * (.22 + .13 * sweep);
    out.set(Math.cos(yaw), 0, Math.sin(yaw));
    dir.copy(out).multiplyScalar(Math.cos(elevation)).addScaledVector(up, Math.sin(elevation));
    trunkAt(y, base);
    tip.copy(base).addScaledVector(dir, length).addScaledVector(up, -length * .1);
    mid.copy(base).addScaledVector(dir, length * .55).addScaledVector(up, length * .01);
    // Stop the exposed wood where the bough forks into flexible sprays.
    // Carrying it all the way out left bright bare sticks showing past
    // the needles when the stand closed in on one side.
    if (level === 0) tube(bark, [base.clone(), mid.clone(), mid.clone().lerp(tip, .47)], [.022 + .06 * (1 - t), .022, .008], 6, tint, .53, undefined, true);
    const slice = radius * 1.12 + .25, exposure = (.74 + .34 * t) * (1 - .22 * crowded);
    // Shorten the sprays toward the leader. Oversized cards at a distance
    // otherwise turn the upper third into a second, blunt crown.
    const taper = 1 - .21 * THREE.MathUtils.smoothstep(t, .41, .77) - .46 * THREE.MathUtils.smoothstep(t, .76, 1);
    const fullness = 1 + upper * (.22 + width * .003);
    const size = Math.max(.45, .62 + .5 * length / widest) * detail.size * taper * fullness;
    across.crossVectors(out, up);
    const first = r[7]! < .5 ? 1 : -1;
    // The oldest needles on a shaded tier recede into the crown. Keep
    // a distinct lighter lip above them when the texture is minified.
    const sky = crownSky(slender ? 'sugiYoung' : 'sugiOld', t, yaw + seed * .81);
    const ao = (.3 + .7 * sky) * exposure * (.76 + .44 * r[4]!) * (1 - .12 * crowded) * (1 + upper * (light / 760 - .37));
    const cell = CONIFER.tufts[Math.floor(r[5]! * 4)]!;
    const tier = CONIFER.tiers[Math.floor(r[8]! * 2)]!;
    spray(size, ao, cell, slice, first, r[6]! - .5, false, i < 32);
    if (detail.inner) {
      if (upper > .08) {
        // Turn the return spray across the bough. Its lit fan masks
        // the spindle, including from above a low roof.
        centre.copy(base).lerp(tip, .39);
        facing.copy(out).addScaledVector(up, .12).normalize();
        volume.copy(out).addScaledVector(up, .48).normalize();
        shade.setRGB(...SUGI_TONE).multiplyScalar(ao * .94);
        tuftCard(leaves, centre, facing, volume, size * .74, -.3 + r[4]! * .6, tier, shade,
          base, packCrown(slice, slice * 2), centre, .46);
      } else spray(size * .91, ao, tier, slice, -first, r[4]! - .5, false);
      // Keep forks on the older limbs. The longer upper shoots remain single sprays.
      if (narrow * growth > .8) {
        spray(size, ao * .87, CONIFER.tufts[Math.floor(r[8]! * 4)]!, slice, 1, r[5]! - .5, true);
        spray(size, ao * .82, cell, slice, -1, r[7]! - .5, true);
      }
    }
    if (detail.top && t < .8) {
      centre.copy(mid).lerp(tip, .54);
      crown.set(0, centre.y, 0);
      facing.copy(out).multiplyScalar(.46).addScaledVector(up, .89).normalize();
      volume.copy(out).addScaledVector(up, .42).normalize();
      shade.setRGB(SUGI_TONE[0] * ao, SUGI_TONE[1] * ao, SUGI_TONE[2] * ao);
      tuftCard(leaves, centre, facing, volume, size * .81, Math.PI + r[6]! - .5, tier, shade, crown, packCrown(slice, slice * 2), mid);
    }
  }
  // The spire: the leader's upright top tuft, two crossed cards.
  const spire = 1.04, leaderWidth = slender ? .265 : .316;
  out.set(1, 0, 0);
  for (const turn of [0, Math.PI / 2]) {
    facing.set(Math.cos(turn), 0, Math.sin(turn));
    crown.set(0, height * .93, 0);
    shade.setRGB(SUGI_TONE[0] * .95, SUGI_TONE[1] * .95, SUGI_TONE[2] * .95);
    card(leaves, trunkAt(height * .985 - spire * .78, centre), facing, volume.set(facing.x, .6, facing.z).normalize(), spire, 0, CONIFER.spire, shade, crown, packCrown(.8, 1.6), leaderWidth);
  }
  // The core, last in the index (the tufts in front of it are drawn first).
  const coreFrom = leaves.index.length;
  sugiCore(leaves, seeded(seed * 131 + 7), level, crownBase + .14 * span, crownBase + .977 * span, crownBase, span, widest, shoulder);
  const geometry = crownTransfer(leaves.geometry(true), slender ? 'sugiYoung' : 'sugiOld',
    slender ? .82 : 1.05, slender ? .91 : 1.06);
  geometry.userData.coreFrom = coreFrom;
  return { bark: bark.geometry(false,11998-leaves.index.length/3), leaves: geometry };
}

/** A triangle wave in [0, 1] of period 2 (0 at 0, 1 at 1): mirrored repeats of a texture window, seamless at every turn. */
const tri = (x: number) => 1 - Math.abs((((x % 2) + 2) % 2) - 1);

/**
 * A sugi crown's core: a closed spindle at .56 of the crown's radius from `from` to `to` (template metres), drawn in to a
 * point at both ends, its surface stepped in skirts (each 90 cm tier widest at its hem) and jittered in radius, height,
 * normal and shade, so it lights as a broken mass of needles; textured with the conifer atlas's dense sugi patch (nine
 * tenths covered, mirrored round and up the spindle; the closed spindle's far wall shows through its gaps) in the crown's
 * inner shade. At the nearest level give the core 12 sides but only 9
 * vertical rings. The 64 triangles saved pay for the 32 arched boughs.
 */
function sugiCore(s: Streams, random: () => number, level: 0 | 1 | 2, from: number, to: number, crownBase: number, span: number, widest: number, shoulder: number): void {
  const rings = [9, 8, 6][level]!, sides = [12, 8, 6][level]!, start = s.count, n = v3();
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
    // Recess the solid centre enough to show the inner spray forks. A
    // perfectly round core hides them behind a dark, unbroken cone.
    const radius = sugiCrownRadius(t, widest) + shoulder * upperWhorl(t);
    // Keep the first ring inside the inner forks. Seen from underneath,
    // a full-width cap looks like a dark collar fixed to the trunk.
    const collar = .26 + .74 * THREE.MathUtils.smoothstep(k, 0, .25);
    const taper = 1 - .42 * THREE.MathUtils.smoothstep(t, .64, 1);
    const r = collar * taper * .56 * radius * Math.pow(Math.sin(Math.PI * (.08 + .84 * k)), .4) * skirt, slice = radius * 1.12 + .25;
    for (let j = 0; j < sides; j++) {
      const a = twist + j / sides * TAU;
      const rr = r * (s.near ? .84 + .32 * random() + .09*Math.cos(3*a + i*.53) : .67 + .66 * random());
      // Mirror at the ring itself. A fixed metre repeat can sample almost
      // the same V on adjacent rings at distance and smear one row of
      // needles over several metres. Offset each seam a little to avoid
      // aligning sprays on the opposite sides of a tier.
      const v = tri(i + .13 * Math.sin(j * TAU / sides + i * 2.4));
      vertex(Math.cos(a) * rr, y + (random() - .5) * .35, Math.sin(a) * rr, Math.cos(a), .3, Math.sin(a), .64 + .21 * t, tri(j), v, slice);
    }
  }
  // Mirror once more across each end ring so the cap has UV area too.
  const bottom = s.count; vertex(0, from - .7, 0, 0, -1, 0, .3, .5, 1, 1);
  const top = s.count; vertex(0, to + .6, 0, 0, 1, 0, .5, .5, tri(rings), .6);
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
  // Keep the clipped flat pads of the black pine level at every distance.
  const random = seeded(seed * 5651 + 3), detail = PINE_DETAIL[level]!, bark = new Streams(level === 0), leaves = new Streams(false, level === 0 ? 'pine' : undefined, 'pine');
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
  // Share the last ring with the young leader inside the pad. Two
  // independent tapers leave a sliver of sky at the bend.
  const radii = trunk.map((p, i) => trunkRadius(i / samples, p.y));
  tube(bark, [...trunk, top.clone().addScaledVector(up, .51)], [...radii, .014],
    DETAIL[level]!.sides[0]!, tint, .9);
  const pads: { base: V3; previous: V3; at: V3; radius: number; out: V3; flat: number }[] = [{ base:top, previous:trunk.at(-2)!, at: top.clone().add(v3(0, .35, 0)), radius: 1.3 + random() * .35, out: lean.clone(), flat: .6 }];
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
    // At the far level retain a narrow supporting limb. Project its
    // heel onto the trunk polyline used by that level.
    if (level) {
      const u = t * samples, a = Math.floor(u);
      points[0] = trunk[a]!.clone().lerp(trunk[a+1]!, u-a);
    }
    tube(bark, points, points.map((_, k) => (.11 - .05 * t) * (1 - .6 * k / (points.length - 1))), level ? 3 : 6, tint, .8);
    const end = limb.at(-1)!;
    pads.push({ base:end, previous:limb[2]!, at: end.clone().add(v3(0, .22, 0)), radius: 1.05 + r[4]! * .55 + .35 * (1 - t), out, flat: .46 });
    if (length > 2.2 && r[5]! < .75) {
      const side = v3(-out.z, 0, out.x).multiplyScalar((r[6]! - .5) * 1.1);
      pads.push({ base:limb[2]!, previous:limb[1]!, at: from.clone().lerp(end, .52).add(side).add(v3(0, .28, 0)), radius: (.75 + r[7]! * .35) * (1.1 - .4 * t), out, flat: .48 });
    }
  }
  // Give even the farthest pads a stem. Where several small pads
  // overlap, trade hidden sides of the smallest cores for this wood.
  for (const pad of pads.slice(1)) {
    const tip = pad.at.clone().addScaledVector(up, .09);
    tube(bark, [pad.base, tip], [.028,.008], 3, tint, .77);
  }
  const small = level === 0 ? { ...detail, rings: 3, sides: 6 } : { ...detail, sides: 4 };
  const cost = 2 * (detail.rings * detail.sides + detail.rim + detail.brushes);
  const saving = 2 * (detail.rings * detail.sides - small.rings * small.sides);
  const excess = cost * pads.length + bark.index.length / 3 - [1999,999,799][level]!;
  const compact = new Set(excess > 0
    ? pads.slice().sort((a,b) => a.radius - b.radius).slice(0, Math.ceil(excess / saving)) : []);
  for (const [n, pad] of pads.entries()) {
    pinePad(leaves, seeded(seed * 977 + n * 13), compact.has(pad) ? small : detail,
      pad.at, pad.radius, pad.out, pad.flat, up, pad.base, pad.previous);
  }
  return { bark: bark.geometry(false), leaves: leaves.geometry(true) };
}

/**
 * One cloud pad of a black pine (`radius` across, `flat` its height over its width): a closed lens of the dense pine
 * patch (a little smaller than the pad, its underside flatter and darker), end-on needle brushes over its top and pad
 * cards round its rim facing out; every card lit against the pad's own flat ellipsoid. Draws the same random numbers at
 * every level.
 */
function pinePad(s: Streams, random: () => number, detail: { size: number; rim: number; brushes: number; sides: number; rings: number }, at: V3, radius: number, out: V3, flat: number, up: V3, base: V3, previous: V3): void {
  const crownPack = packCrown(radius, radius * flat * 1.6), shade = new THREE.Color(), facing = v3(), volume = v3(), c = v3(), heart = at.clone().addScaledVector(up, -radius * .25);
  // Distribute new shoots along the actual last segment of the limb.
  // A secondary pad can be offset a long way from the original chord.
  const socket = (t: number) => base.clone().lerp(previous, .55*t);
  const tone = (ao: number) => shade.setRGB(PINE_TONE[0] * ao, PINE_TONE[1] * ao, PINE_TONE[2] * ao);
  const spin = random() * TAU, own = .9 + random() * .2;
  // The lens: rings from its underside to its crown, sides even (the patch mirrored once a face round it: seamless).
  const [u0, v0, u1, v1] = CONIFER.pinePatch, start = s.count, n = v3(), rings = detail.rings, sides = detail.sides;
  const jitter = Array.from({ length: 4 * 8 }, () => random());
  const section = v3();
  const widestRing = Math.max(...Array.from({ length: rings }, (_, i) => Math.cos(-Math.PI / 2 + Math.PI * (i + .5) / rings)));
  const vertex = (x: number, y: number, z: number, ny: number, ao: number, fu: number, fv: number) => {
    s.position.push(at.x + x, at.y + y, at.z + z);
    n.set(x / radius, ny, z / radius).normalize(); s.normal.push(n.x, n.y, n.z);
    s.uv.push(u0 + (.04 + .92 * fu) * (u1 - u0), v0 + (.04 + .92 * fv) * (v1 - v0));
    tone(ao * own); s.color.push(shade.r, shade.g, shade.b); s.crown.push(at.x, at.y, at.z, crownPack);
  };
  for (let i = 0; i < rings; i++) {
    const k = (i + .5) / rings, phi = -Math.PI / 2 + Math.PI * k, y = Math.sin(phi) * radius * flat * (phi < 0 ? .55 : .9);
    const ring = Math.cos(phi) / widestRing * radius;
    for (let j = 0; j < sides; j++) {
      const a = spin + j / sides * TAU;
      const {x:width,y:low,z:high} = pineSection(a,k,jitter[i*8+j]!,section);
      const rr = ring * width;
      // Keep the lower fans against their branch. A deep mirrored
      // underside breaks into a detached skirt once gaps are visible.
      const h = y*(y < 0 ? .28 : 1.07) + radius*flat*((1-k)*(low+.23)+k*(high-.18))*1.22;
      // Mirror once per ring. Previously the two centre rings shared V
      // and stretched a single row of texels over the side of the pad.
      vertex(Math.cos(a)*rr,h,Math.sin(a)*rr,Math.sin(phi)*1.6,.62+.35*k,tri(j),tri(i));
    }
  }
  const bottom = s.count; vertex(0,radius*flat*.11,0,-1,.58,.5,1);
  const crownTop = s.count; vertex(0,radius*flat*1.11,0,1,.85,.5,tri(rings));
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < sides; j++) {
    const a = start + i * sides + j, b = start + i * sides + (j + 1) % sides;
    s.index.push(a, b, b + sides, a, b + sides, a + sides);
  }
  for (let j = 0; j < sides; j++) {
    s.index.push(bottom, start + (j + 1) % sides, start + j);
    s.index.push(crownTop, start + (rings - 1) * sides + j, start + (rings - 1) * sides + (j + 1) % sides);
  }
  s.sites?.pad(start,s.count,at,radius);
  // End-on brushes lying over the top, tilted a little out (the pad's sunlit crown).
  const brushes = Array.from({ length: 3 }, () => [random(), random(), random()] as const);
  for (let b = 0; b < detail.brushes; b++) {
    const [ra, rb, rc] = brushes[b]!, a = spin + ra * TAU, off = b ? radius * .38 : 0;
    c.copy(at).add(v3(Math.cos(a) * off, radius * flat * (.62 - .1 * rb), Math.sin(a) * off));
    facing.copy(out).multiplyScalar(.22).addScaledVector(up, 1).normalize();
    volume.set(Math.cos(a) * .3, 1, Math.sin(a) * .3).normalize();
    s.sites?.add(socket(ra), c, s.count);
    tuftCard(s, c, facing, volume, radius * (b ? .62 : .82) * detail.size, rc * TAU, CONIFER.brushes[Math.floor(rb * 2)]!, tone((.95 + .1 * rc) * own), at, crownPack, heart, .5);
  }
  // Pad cards round the rim, facing out (their needles fan up from the rim's stems).
  const rim = Array.from({ length: 6 }, () => [random(), random(), random()] as const);
  for (let k = 0; k < detail.rim; k++) {
    const [ra, rb, rc] = rim[k]!, a = spin + (k + .3 * ra) / detail.rim * TAU;
    const radial = v3(Math.cos(a), 0, Math.sin(a));
    // Larger cards on the coarser levels stand further in, so the pad's outer edge stays where it was.
    c.copy(at).addScaledVector(radial, radius * (.58 - .8 * (detail.size - 1))).addScaledVector(up, radius * flat * (.3 + .15 * rb));
    facing.copy(radial).applyAxisAngle(up, (rc - .5) * .5).addScaledVector(up, -.13 - .17*ra).normalize();
    volume.copy(radial).addScaledVector(up, .45).normalize();
    s.sites?.add(socket(ra), c, s.count);
    tuftCard(s, c, facing, volume, radius * .8 * detail.size, (rb - .5) * .2, CONIFER.pads[Math.floor(rc * 4)]!, tone((.78 + .14 * ra) * own), at, crownPack, heart, .5);
  }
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
  natureSkyDirection: { value: realLight.key.direction },
  natureAirTint: { value: realLight.fog },
  natureNight: { get value() { return realLight.night; } },
  natureTime: { value: 0 },
  natureWind: { value: 1 },
  natureWet: { value: 0 },
  natureLamps: { value: Array.from({ length: NATURE_LAMPS }, () => new THREE.Vector4()) },
  natureLampColour: { value: new THREE.Color(1, .62, .28) },
  natureLampLevel: { value: 0 },
  natureTranslucency: { value: .9 },
  natureCrownDark: { value: 1 },
  natureWoodland: { value: 1 },
  naturePhoto: photoCourse,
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
  // RaceWorld publishes the route after placing the trees. Read it at
  // material upload so a cut or course change doesn't borrow a frame.
  natureWetAvenue: { get value(): number {
    if (realFrame.courseStyle !== 1 && realFrame.route !== 'tokyo-1986') return 0;
    return THREE.MathUtils.smoothstep(realLight.night, .44, .92)
      * THREE.MathUtils.smoothstep(Math.max(realLight.rain, realLight.wet), .08, .86);
  } },
  natureUnder: { value: 0 },
  natureInnLight: { value: 0 },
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
    #ifdef NATURE_NEEDLES
      // Neighbouring trees shade some sides of a sugi more than others.
      // Shorten runs of branches facing the gap's sheltered side. Keep the
      // woody axis, the upper leader and the planting envelope intact.
      // The same plant-space deformation runs before wind at every LOD and
      // in the depth pass. The lower rows of this atlas belong to black pine.
      if (uv.y > .5) {
        float height = smoothstep(4.8, 18.8, position.y);
        float phase = naturePhase * 1.93 + height * 3.7;
        vec2 outward = position.xz * inversesqrt(dot(position.xz, position.xz) + .035);
        float closed = smoothstep(-.48, .87, dot(outward, vec2(cos(phase), sin(phase))));
        float tier = .5 + .5 * sin(naturePhase * 3.14 + position.y * 2.07);
        float tip = smoothstep(.12, .78, length(position.xz)) * (1. - smoothstep(18.5, 19.8, position.y));
        // Trees in the same stand share a mesh. Vary the spread of the
        // upper whorls by planting position, keeping the tip intact. Batch
        // order and the active detail level cannot change this profile.
        float habit = fract(dot(natureOrigin.xz, vec2(.3587, .6631)));
        float shoulder = smoothstep(10. + 6.2 * (1. - habit), 18.5, position.y);
        // A gap in the stand opens one side of a crown. Keep the outer
        // sprays on the lit side and pull in a few adjacent whorls on
        // the opposite side. The height and side vary independently of
        // the overall slenderness, even for two copies of the same tree.
        float gapSeed = fract(dot(natureOrigin.xz, vec2(.0713, -.1169)));
        float band = 1. - smoothstep(.55, 2.65, abs(position.y - (12.3 + 4.1 * gapSeed)));
        float openSide = (1. - closed) * smoothstep(.23, .83, gapSeed);
        // In the open, a broad crown retains most of its outer branches.
        // In a crowded stand more of the inner tiers die back together.
        float sheltered = smoothstep(.19, .82, habit);
        float inset = shoulder * (.45 * sheltered + .04 * closed) * (1. - .83 * openSide);
        float missing = band * closed * (.12 + .25 * gapSeed);
        float trim = closed * (.03 + (.15 + .2 * sheltered) * tier) + inset + missing;
        float lower = 1. - smoothstep(7., 16., position.y);
        float skirt = lower * (.06 + .25 * gapSeed) * (1. - habit);
        transformed.xz *= 1. - tip * min(trim * (.75 + .32 * habit) + skirt, .78);
        transformed.y += tip * ((.36 + .15 * height) * (tier - .5) - .18 * closed) * (1. - .57 * height);
      }
    #elif defined(NATURE_LEAVES)
      // The outer sprays die back on the side facing a neighbour.
      // Bend a succession of forks together. Base this on the planting
      // position, so the depth pass and all three detail levels agree.
      // Keep the centre, low limbs and clearance over the road intact.
      float reach = length(position.xz);
      float outer = smoothstep(1.6, 4.9, reach) * smoothstep(3.8, 7.5, position.y);
      float habit = fract(dot(natureOrigin.xz, vec2(.1853, .4279)));
      float angle = naturePhase + position.y * (.06 + .21 * habit);
      float side = dot(position.xz, vec2(cos(angle), sin(angle))) / max(reach, .01);
      float shelter = outer * smoothstep(-.33, .89, side);
      transformed.xz *= 1. - (.07 + .21 * habit) * shelter;
      transformed.y -= shelter * (.65 - .38 * habit);
    #endif
    #ifdef NATURE_LEAVES
      ${retractSpray}
    #endif
    float natureBend = max(transformed.y - 1.8, 0.) / ${(TEMPLATE_HEIGHT - 1.8).toFixed(1)};
    natureBend = min(natureBend * natureBend, 1.6);
    float natureSway = sin(natureTime * .83 + naturePhase) * .62 + sin(natureTime * 1.61 + naturePhase * 1.7) * .28;
    transformed.xz += vec2(.8, .6) * (natureSway * .075 * natureBend * natureWind);
    #ifdef NATURE_LEAVES
      float natureFlutter = sin(natureTime * 2.3 + dot(transformed, vec3(1.7, 2.3, 1.1)));
      transformed += objectNormal * ((1. - haShare) * natureFlutter * .018 * natureBend * natureWind);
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
    #ifdef NATURE_PETALS
    // The lamp can pick out a whole spray seen edge-on at night.
    // Against the rising sun thin the narrowest ones, only nearby.
    if (natureLampLevel > 0. || natureLod < 5.6) {
    #elif defined(NATURE_MAPLES)
    if (natureInnLight > 0. && vMapUv.y > .25 && vMapUv.y < .5 && vMapUv.x > .5) {
    #else
    if (!(vMapUv.x > .75 && vMapUv.y > .5 && vMapUv.y < .75)) {
    #endif
      vec3 natureFace = cross(dFdx(vViewPosition), dFdy(vViewPosition));
      float natureSee = abs(dot(natureFace, vViewPosition)) * inversesqrt(max(dot(natureFace, natureFace) * dot(vViewPosition, vViewPosition), 1e-12));
      #if defined(NATURE_PETALS) || defined(NATURE_MAPLES)
      float sliver = (1. - smoothstep(.035, .17, natureSee)) * (1. - smoothstep(4., 5.6, natureLod));
      #ifdef NATURE_PETALS
      sliver = mix(sliver, 1. - smoothstep(.12, .33, natureSee), smoothstep(0., .45, natureLampLevel));
      #endif
      natureCut = mix(natureCut, 1.01, sliver);
      #else
      natureCut = mix(1.01, natureCut, smoothstep(.12, .36, natureSee));
      #endif
    }`;
/**
 * Round 27 (coordinator pass 2 item 5): the sugi's core is a solid for the crown seen from 15 m and more; under a tree
 * beside the road (Irohazaka 0:0.3) its spindle read as flat textured planes with hard edges among the tufts. Within
 * 14 m it thins away (its cutoff rises with nearness, gone at 6 m), leaving the trunk and the tufts round it as a sugi's
 * underside looks. Its shadow keeps it (the depth programs do not take this).
 */
const CORE_NEAR_GLSL = /* glsl */ `
    if (vMapUv.x > .75 && vMapUv.y > .5 && vMapUv.y < .75) natureCut = mix(1.01, natureCut, smoothstep(6., 14., length(vViewPosition)));`;
// The small hanging sprays merge first, then the larger forks. Fade each
// scale out separately as the camera pulls away. Use the wider footprint
// too, since a foreshortened branch can be just a few pixels across even
// while the atlas's anisotropic sampler still reads the detailed needles.
const cedarFans = (colour: boolean) => /* glsl */ `
    float fanDetail = 1. - smoothstep(5.55, 6.77, natureLod);
    fanDetail *= 1. - smoothstep(75., 161., natureMajor);
    if (fanDetail > 0. && natureAlpha > .14 && (vMapUv.y > .75 || (vMapUv.y > .5 && vMapUv.x < .5))) {
      vec2 card = fract(vMapUv * 4.);
      float cell = floor(vMapUv.x * 4.) + 4. * step(vMapUv.y, .75);
      // Branch collar at left, growing end at right. The lower forks
      // droop, the upper ones arch back towards the light. Keep the
      // woody axis continuous, breaking only the margin of the fan.
      float offset = card.y - (.52 - .08 * card.x);
      float along = card.x - abs(offset) * (.88 - .54 * abs(offset));
      float fork = along * (3.24 + .17 * cell) + .39 * cell;
      float notch = abs(fract(fork) - .5) * 2.;
      float tip = smoothstep(.23, .8, card.x);
      float edge = smoothstep(.025, .39, abs(offset) + tip * .08);
      float split = smoothstep(.38, .96, notch + .31 * edge);
      float fine = (1. - smoothstep(4.1, 5.6, natureLod)) * (1. - smoothstep(28., 72., natureMajor));
      float stem = along * 9.6 + .29 * cell + .26 * offset;
      float lengthSeed = fract((floor(stem) + 1.) * (12.713 + .17 * cell));
      float finger = abs(fract(stem) - .5) * 2.;
      float gap = smoothstep(.25, .95, finger + .43 * lengthSeed);
      float cut = split * (1. - .38 * fine) + gap * .71 * fine;
      natureAlpha -= (cut * .97 - .105) * edge * fanDetail;
      ${colour ? `diffuseColor.rgb *= 1. + (.47 - .91 * cut) * (.48 + .52 * edge) * fanDetail;` : ''}
    }`;
const alphaGlsl = (atlas: NatureAtlas, defer = false, tree = true) => /* glsl */ `
  bool natureDrop = false;
  {
    vec2 natureTexel = vMapUv * ${ATLAS_SIZE[atlas].toFixed(1)};
    // The level the sampler reads under 8x anisotropic filtering: the minor axis, or the major one over 8.
    float natureMajor = max(length(dFdx(natureTexel)), length(dFdy(natureTexel))), natureMinor = min(length(dFdx(natureTexel)), length(dFdy(natureTexel)));
    float natureLod = log2(max(max(natureMajor * .125, natureMinor), 1e-4));
    float natureCut = natureCutoff;
${MIP_CUTOFF[atlas].map((cut, i) => `    natureCut = mix(natureCut, natureCutoff * ${(cut / .5).toFixed(3)}, clamp(natureLod - ${(4 + i).toFixed(1)}, 0., 1.));`).join('\n')}
    float natureAlpha = diffuseColor.a;${atlas === 'mountain' ? CARD_EDGE_GLSL : ''}${atlas === 'conifer' && defer ? EDGE_ON_GLSL + CORE_NEAR_GLSL : ''}${(atlas === 'blossom' || atlas === 'mountain') && tree && defer ? EDGE_ON_GLSL : ''}
    ${atlas === 'conifer' ? cedarFans(defer) + cedarNeedles(defer) + pineBrushes(defer) : tree ? crownDetailGlsl(atlas, defer) : ''}
    ${tree && atlas !== 'conifer' && atlas !== 'ground' ? grazingSprays : ''}
    ${tree ? boughLayer(atlas, defer) : ''}
    natureDrop = natureAlpha < natureCut;
  }
  ${defer ? '' : 'if (natureDrop) discard;'}`;
/** Where a deferred alpha test discards: after the normal map's derivatives. */
const NATURE_DROP = '\n  if (natureDrop) discard;';

// A sightline across a ravine leaves the road's mist well before it
// reaches the higher trees. Keep a little of their local radiance.
// Bark and foliage share the same path through the atmosphere.
const TREE_FOG = /* glsl */ `
  vec3 natureSurface = gl_FragColor.rgb;
  #include <fog_fragment>
  #ifdef USE_FOG
    float rise = -(vec4(vViewPosition, 0.) * viewMatrix).y;
    float ridge = smoothstep(690., 840., cameraPosition.y + rise)
      * smoothstep(6., 41., rise) * smoothstep(145., 370., length(vViewPosition));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, natureSurface, .54 * ridge);
  #endif`;

const UNIFORMS_GLSL = /* glsl */ `
uniform vec3 natureSkyDirection, natureAirTint;
uniform float natureNight;
uniform float natureTime, natureWind, natureWet, natureLampLevel, natureTranslucency, natureCrownDark, natureWetSheen, natureCutoff, natureCardEdge, natureSpotShare, natureAmbient;
uniform float natureBlossomLamp, natureBlossomFill, natureBlossomAlbedo, natureBlossomSpill, natureBlossomRose, natureSpill, natureSpillInside;
uniform vec4 natureLamps[${NATURE_LAMPS}];
uniform vec3 natureLampColour;
uniform vec2 natureFloraLamp, natureLampCone;
uniform float natureLeafColour, natureMapleColour, natureCrownShade, natureStreetAutumn, natureUnder, natureInnLight, natureWoodland, naturePhoto, natureWetAvenue;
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
  if (soraGiOutside(world,soraShopExtent) && soraGiOutside(world,soraLampExtent)) return sum;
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

let branchAtlas: THREE.Texture | undefined;

/** The materials shared by every street tree (and the planters' shrubs). */
export function natureMaterials(atlas: NatureAtlas = 'street'): NatureMaterials {
  const cached = shared.get(atlas);
  if (cached) return cached;
  const leafMap = loadTexture(`${atlas}-leaves-color.webp`, true, false, ATLAS_DIR[atlas]), leafNormal = loadTexture(`${atlas}-leaves-normal.webp`, false, false, ATLAS_DIR[atlas]);
  const boughs = atlas === 'ground' ? null : (branchAtlas ??= loadTexture('edaha.png',false,false,'r37'));
  const needles = atlas === 'conifer' ? loadTexture('koeda.png', false, false, 'r31') : null;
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
      .replace('void main() {', `${WORLD_GI_GLSL}\n${SPILL_GLSL}\n${FOREST_TINT_PARS_GLSL}\nattribute vec4 natureTransfer;\nvoid main() {`)
      .replace('#include <color_vertex>', `#include <color_vertex>\n${FOREST_TINT_GLSL}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${WIND_GLSL}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
  {
${WORLD_GLSL}
    vec3 natureCrownWorld = (natureModel * vec4(natureCrown.xyz, 1.)).xyz;
    vNatureTree = fract(sin(dot(floor(natureCrownWorld.xz * 2.), vec2(12.9898, 78.233))) * 43758.5453);
    #ifdef NATURE_NEEDLES
      // Sugi crown centres follow a leaning stem. Seed the colour at its
      // foot so every branch belongs to the same tree, even at a chunk seam.
      if (uv.y > .5) vNatureTree = fract(dot(natureModel[3].xz, vec2(.3587, .6631)));
    #endif
    // The crown's ellipsoid (packCrown): horizontal radius, scaled as the tree is, and its flatness.
    float natureCrownRadius = floor(natureCrown.w) * .01 * (length(natureModel[0].xyz) + length(natureModel[1].xyz) + length(natureModel[2].xyz)) / 3.;
    float natureAspect = fract(natureCrown.w) * 10.;
    // How far out in the crown the leaf sits: the spot lights (head lamps) reach the outer shell, not the inside.
    vec3 natureFromCrown = (natureWorld - natureCrownWorld) * vec3(1., natureAspect, 1.);
    vNatureShell = mix(1., smoothstep(.45, .95, length(natureFromCrown) / max(natureCrownRadius, 1e-3)), natureCrownDark);
    // The leaf in the crown's unit sphere (flattened as the crown is), for the sun's path through the crown.
    vNatureCrownAt = vec4(natureFromCrown / max(natureCrownRadius, 1e-3), natureAspect);
    // Neighbouring crowns of the same species hold different amounts
    // of young growth. Tint whole crowns rather than individual cards.
    float newGrowth = smoothstep(.08, .93, vNatureTree);
    vec3 shoot = mix(vec3(.75,.83,.96), vec3(1.24,1.18,1.02), newGrowth);
    vColor.rgb *= mix(vec3(1.), shoot, smoothstep(2., 8., position.y));
    #if defined(NATURE_NEEDLES) || defined(NATURE_MAPLES)
      // The upper, outward-facing sprays see open sky. The lower boughs
      // see skylight filtered by a second layer of leaves. Keep the same
      // broad light gradient when the individual sprays reach their mip tail.
      float canopyTop = smoothstep(3., 18., position.y);
      float openSky = clamp(.45 * canopyTop + .31 * vNatureShell
        + .24 * (.5 + .5 * natureNormal.y), 0., 1.);
      vec3 exposureTint = mix(vec3(.49, .64, .72), vec3(1.35, 1.29, 1.08), openSky);
      vColor.rgb *= mix(vec3(1.), exposureTint, natureWoodland);
    #endif
    vec3 natureToward;
    vNatureLamp = natureLampLight(natureWorld, natureNormal, vec4(natureCrownWorld, natureCrownRadius), natureAspect, natureToward);
    #ifdef NATURE_STREET
      // The lit street below: the crown's lower half, the leaves facing down most, the top in the dark.
      vNatureLamp += natureLampColour * (natureUnder * natureLampLevel * (1. + .6 * natureWet)
        * (1. - smoothstep(-.75, .35, natureFromCrown.y / max(natureCrownRadius, 1e-3))) * (.4 + .6 * max(0., -natureNormal.y)));
    #endif
    #ifdef NATURE_MAPLES
      // The clipped oaks in front of Yumoto's dining rooms share the mountain atlas.
      // Paper lamps light the outside leaves from below, leaving the upper forks blue.
      if (natureInnLight > 0.) {
        float lower = 1. - smoothstep(-.78, .62, vNatureCrownAt.y);
        float edge = smoothstep(.38, 1., length(vNatureCrownAt.xyz));
        vNatureLamp += natureLampColour * vec3(.99, .74, .59) * natureInnLight * natureLampLevel
          * (.16 + .92 * lower) * (.09 + .91 * edge) * (.6 - .56 * natureNormal.y);
      }
      // On the autumn avenues, thin maple leaves catch a warm reflection from the wet
      // pavement below. Use the outer part of each crown, keeping the fork in shadow.
      if (uv.y > .5 && uv.y < .75) {
        float bounce = natureStreetAutumn * natureUnder * natureLampLevel * (.45 + 1.48 * natureWet);
        // The crown's rim picks up the reflected sky even above the street
        // lamps. On the inner boughs the same light has crossed more leaves.
        float rim = smoothstep(.55, 1., length(vNatureCrownAt.xyz));
        vNatureLamp += natureLampColour * bounce * vNatureShell * (.64 + .65 * rim - .29 * natureNormal.y);
      }
    #endif
    vNatureDeep = natureLampDeep;
    vNatureToward = (viewMatrix * vec4(natureToward, 0.)).xyz;
    vec3 natureSpillToward;
    #ifdef NATURE_PETALS
      vNatureSpill = vec3(0.); natureSpillToward = vec3(0.);
    #else
      vNatureSpill = natureSpillLight(natureWorld, natureNormal, .35, natureSpillToward) * natureSpill;
    #endif
    // Rotate the directional visibility with this tree. The first moment
    // of the Blender rays points through breaks in the crown, including
    // down into the street. Unprobed ground cover has no such attribute.
    #ifndef NATURE_PETALS
      vNatureDeep = 0.;
    #endif
    if (dot(natureTransfer.xyz, vec3(1.)) > .01) {
      vec3 gaps = mat3(natureModel) * (natureTransfer.xyz - .5) / max(.01, length(natureModel[1].xyz));
      float meanLight = natureTransfer.w;
      float sky = clamp(meanLight + gaps.y, 0., 1.);
      float sun = clamp(meanLight + 1.5 * dot(gaps, natureSkyDirection), 0., 1.);
      float open = mix(sun, sky, .44 + .5 * natureNight);
      float weight = natureWoodland * natureCrownDark;
      vec3 shade = mix(vec3(.57, .69, .82), vec3(1.16, 1.12, 1.04), smoothstep(.18, .89, open));
      #ifdef NATURE_PETALS
        weight *= .52;
      #else
        vNatureDeep = sky * weight;
      #endif
      vColor.rgb *= mix(vec3(1.), shade, weight);
      // Up-light from the road and shop fronts reaches the undersides.
      // A direct lamp can enter from the side through the same openings.
      vec3 toLamp = natureToward + vec3(0., -.045, 0.);
      float direct = meanLight + 1.5 * dot(gaps, toLamp) / max(.01, length(toLamp));
      float lower = clamp(meanLight - gaps.y, 0., 1.);
      vNatureLamp *= mix(1., .39 + .72 * smoothstep(.12, .92, direct), weight);
      vNatureSpill *= mix(1., .48 + .67 * lower, weight);
    }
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
${YOSHINO_GLSL}
#else
  // Leaves in the light of a real day are less saturated than the clusters photographed against white; the autumn maples
  // (the mountain atlas's maple row) keep their own share (round 27: deep reds, not dusty rose).
  #ifdef NATURE_NEEDLES
    // New growth catches the sky at the ends of sprays. Older needles
    // inside a crown trend toward a darker, cooler green. Use the stable
    // crown seed, never the screen position or the order of instances.
    float shoot = clamp(.72 * vNatureShell + .28 * vNatureCrownAt.y, 0., 1.);
    vec3 needles = mix(vec3(.61, .78, .84), vec3(1.06, 1.16, .94), shoot);
    needles *= mix(vec3(.81, .94, .98), vec3(1.16, 1.08, .86), vNatureTree);
    if (vMapUv.y > .5) {
      // Allow the blue-grey wax of shaded needles to show beneath the
      // brighter, yellow-green growth. The atlas contains its own shadows.
      // Recover their half-tones before adding the tree's self-occlusion.
      vec3 albedo = max(diffuseColor.rgb, vec3(0.));
      vec3 litNeedles = sqrt(albedo) * vec3(.168, .176, .145) + albedo * .63;
      diffuseColor.rgb = mix(albedo, litNeedles, natureWoodland);
      needles *= mix(vec3(.79, .9, .98), vec3(1.04, 1.07, .91), vNatureTree);
    }
    diffuseColor.rgb *= mix(vec3(1.), needles, natureWoodland);
    if (naturePhoto > .5) {
      // Sugi is among the darkest greens in a landscape: a sunlit spray returns some 6% of the light. The lifts above
      // left the tips at two or three times that, pale beads along every distant spire. Roll them off, keep the depths.
      float needleLight = dot(diffuseColor.rgb, vec3(.2126, .7152, .0722));
      diffuseColor.rgb *= vec3(.93, 1., 1.06) / (1. + max(needleLight, 0.) / .085);
    }
  #endif
  #ifdef NATURE_MAPLES
    if (vMapUv.y > .5 && vMapUv.y < .75) {
      // A twig viewed through several leaf layers retains cooler shade.
      // Use the pigment and coverage already sampled for the silhouette.
      // Preserve colour separation when a lamp lights the entire crown.
      float blade = dot(sampledDiffuseColor.rgb, vec3(.39,.54,.07));
      float tips = smoothstep(.08, .42, blade) * (.62 + .38 * vNatureShell);
      vec3 folded = mix(vec3(.54, .67, .89), vec3(1.22, 1.27, 1.08), tips);
      float rim = 1. - smoothstep(.42, .96, sampledDiffuseColor.a);
      diffuseColor.rgb *= mix(vec3(1.), folded + vec3(.14,.134,.08) * rim, natureWoodland);
    }
  #endif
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
  #if NUM_DIR_LIGHTS > 0
    // Sunrise passes through several sprays on the near side of a tree.
    // Keep the lit outer petals pale and let the sheltered buds retain
    // their deeper colour. The street lights still reach the lower boughs.
    vec3 blossomLight = (vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz;
    float sunny = smoothstep(-.67, .48, dot(vNatureCrownAt.xyz, blossomLight));
    float layers = (1. - sunny) * (1. - .58 * vNatureShell);
    float bloom = clamp(1. - natureLampLevel, 0., 1.);
    vec3 shade = mix(vec3(.72, .68, .87), vec3(1., .98, .94), sunny);
    reflectedLight.directDiffuse *= mix(vec3(1.), shade * (1. - .67 * layers), bloom);
    reflectedLight.indirectDiffuse *= mix(vec3(1.), vec3(.75, .81, .97), layers * bloom);
  #endif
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
      * mix(vec3(1.), vec3(1.92, 1.18, 1.03), clamp(natureLampLevel, 0., 1.))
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
    #ifndef NATURE_PETALS
      // At dusk retain reflected sky in the upward-facing sprays, even
      // on a shadowed ridge beyond the last lamp. Wind and wet highlights
      // still move across the photographic normals.
      float upward = clamp(.47 + .53 * dot(normal, viewMatrix[1].xyz), 0., 1.);
      float exposure = vNatureDeep * (.18 + .82 * upward) * (.25 + .75 * vNatureShell);
      vec3 skylight = min(natureAirTint, vec3(.11)) * vec3(.59,.84,1.06);
      vec3 reflectedSky = .69 * sqrt(max(natureAlbedo, vec3(0.)));
      #ifdef NATURE_NEEDLES
        // A fan of waxy needles also reflects the sky off the cuticle.
        // This cool component is independent of the dark green pigment.
        reflectedSky = reflectedSky * 1.48 + vec3(.23,.29,.26);
      #endif
      outgoingLight += skylight * reflectedSky * (exposure * natureNight);
    #endif
    // The sun through the leaves (by day): the outer leaves glow in their own colour, twice over, where the viewer looks
    // through them toward the sun, each as thin as its photograph says; the crown's inside stays in its shade.
    #if NUM_DIR_LIGHTS > 0
      float natureSunBack = max(dot(-natureView, directionalLights[0].direction), 0.);
      #ifdef NATURE_NEEDLES
        // Diffuse transmission through porous fringes. A spray gathers
        // daylight from many needles turned away from its mean normal.
        if (vMapUv.y > .5) {
          float fringe = smoothstep(.12, .93, vNatureShell);
          vec3 key = directionalLights[0].color;
          float illuminance = dot(key, vec3(.2126,.7152,.0722));
          // Cool diffuse skylight in the sheltered heart. Only the thin
          // silhouette of a spray sees the warm sun through the foliage.
          // Reuse the photographic coverage and the per-crown normal.
          vec3 axis = normalize(vNormal);
          float skyward = (vec4(axis, 0.) * viewMatrix).y;
          float openSky = clamp(.46 + .43 * skyward + .24 * fringe, .19, 1.);
          float veil = 1. - smoothstep(.49, .99, sampledDiffuseColor.a);
          float facing = dot(axis, directionalLights[0].direction);
          float rim = fringe * (.23 + .77 * veil) * (.43 + .57 * max(0., facing));
          vec3 sky = illuminance * vec3(.77, .96, 1.19) * (.09 + .245 * openSky);
          vec3 through = key * vec3(1.31, 1.08, .64) * rim * (.45 + 1.18 * natureSunBack);
          outgoingLight += (sky + through) * natureAlbedo * natureWoodland;
        }
      #endif
      natureSunBack *= natureSunBack; natureSunBack *= natureSunBack;
      #ifdef NATURE_PETALS
        // Transmission through a spray is strongest at its fine, porous
        // margin. Scattered light reaches the backs of open flowers too,
        // especially where the crown turns towards the rising sun.
        float openPetals = 1. - smoothstep(.59, 1., sampledDiffuseColor.a);
        natureSunBack *= .39 + .61 * openPetals;
        float scatter = (.14 + .86 * sunny) * (.31 + .69 * vNatureShell)
          * (.39 + .61 * smoothstep(-.67, .28, vNatureCrownAt.y));
        vec3 throughPetals = sqrt(natureAlbedo) * vec3(1., .65, 1.48);
        outgoingLight += directionalLights[0].color * throughPetals * scatter * natureThin
          * natureTranslucency * bloom * (.19 + .34 * openPetals + .22 * natureSunBack);
      #endif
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
      #ifdef NATURE_MAPLES
        // Warm window light passing through the oaks in front of the inns.
        // Only exposed leaves catch a glint on the waxy upper surface. The
        // time-varying lamp field and the photographic relief break it up.
        if (natureInnLight > 0.) {
          float slope = abs(dot(normal, natureView));
          float grazing = (1. - slope) * (1. - slope);
          float outer = vNatureShell * natureThin * natureWet;
          vec3 reflected = vNatureLamp * vec3(1., .81, .64);
          outgoingLight += reflected * (.031 + .32 * grazing) * outer * natureWetSheen;
        }
      #endif
      // The street's spill (lamp heads, lit shop fronts: their bounce at LIGHT's levels and reach) and the night fill, as
      // the ground beside the tree takes them: the leaves facing them lit in their own colour, through the thin ones toward
      // the source, glinting when wet; the inside keeps a share.
      vec3 natureFill = soraGiFill * (soraGiLevel.y * 1.2 * natureSpill);
      outgoingLight += (vNatureSpill + natureFill) * natureAlbedo * mix(natureSpillInside, 1., vNatureShell);
      #ifdef NATURE_STREET
        // A broad window reflected in the film only resolves on the
        // turned tips. Use the relief in the leaf photograph, so the
        // highlights move with each spray of leaves. Exclude the hedges.
        if (natureWetAvenue > 0. && (vMapUv.y > .25 || vMapUv.x < .5)) {
          float blade = smoothstep(.035, .21, dot(sampledDiffuseColor.rgb, vec3(.26, .65, .09)));
          float exposed = natureWetAvenue * natureWetSheen * natureThin * vNatureShell;
          float rim = 1. - min(1., abs(dot(normal, natureView)));
          float tilt = dot(normal, viewMatrix[1].xyz);
          vec3 warm = vNatureLamp * .28 + vNatureSpill * .68;
          vec3 sky = vec3(.033, .064, .094) * smoothstep(-.2, .76, tilt);
          float film = (.12 + .88 * blade) * (.06 + .94 * rim * rim);
          outgoingLight += exposed * (film * (warm + sky) +
            natureAlbedo * vec3(.53, .85, .62) * (.22 + blade) * (warm + .78 * sky));
        }
      #endif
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
      #ifdef NATURE_MAPLES
        // The broad paper windows illuminate the undersides of the
        // mizunara at Yumoto. Hold the colour in the wet, bright fringes.
        // Use one gain for all channels so the lamp keeps its amber hue.
        if (natureInnLight > 0. && vMapUv.y > .25 && vMapUv.y < .5 && vMapUv.x > .5) {
          float window = min(1., natureInnLight * .38) * natureWoodland * natureLampLevel;
          float leaf = smoothstep(.034, .22, dot(sampledDiffuseColor.rgb, vec3(.31, .58, .11)));
          float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
          float tilt = .5 - .5 * (vec4(normal, 0.) * viewMatrix).y;
          float veil = (.14 + .97 * leaf) * (.44 + .56 * natureThin) * (.23 + .91 * tilt);
          outgoingLight *= mix(vec3(1.), vec3(.92, 1.04, .86) * veil / (1. + .79 * peak), window);
        }
      #endif
    #endif
  }
#include <opaque_fragment>`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', TREE_FOG);
    closeSprays(shader);
    if (needles) bindNeedles(shader, needles);
    if (boughs) bindBoughs(shader,boughs);
    if (atlas === 'blossom') blossomPattern(shader);
  };
  foliage.customProgramCacheKey = () => `r26-${atlas}-crown-v29`;
  // Round 27: forest-mass.ts's crowns, each tree its own tint (FOREST_TINT_GLSL): the same material with the tint on.
  const forestFoliage = foliage.clone(), leafCompile = foliage.onBeforeCompile;
  forestFoliage.name = `${foliage.name}-forest`;
  forestFoliage.onBeforeCompile = function (shader, renderer) {
    leafCompile.call(this, shader, renderer);
    shader.defines = { ...shader.defines, NATURE_FOREST_TINT: '' };
  };
  forestFoliage.customProgramCacheKey = () => `r26-${atlas}-crown-v29-forest`;
  forestShared.set(atlas, forestFoliage);
  // The real picture's gloss channel (PIPELINE's helper): wet leaves are a little glossy, never a mirror.
  decorateRealGloss(foliage, '.12 * natureWet * natureWetSheen');
  decorateRealGloss(forestFoliage, '.12 * natureWet * natureWetSheen');

  if (!barkShared) barkShared = barkMaterials(loadTexture('bark-street-color.webp', true, true), loadTexture('bark-street-normal.webp', false, true));
  // Shadows: the same wind and the same coverage-preserving cutoff as the colour pass.
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafMap, alphaTest: .5, side: THREE.DoubleSide });
  depth.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, natureUniforms);
    shader.defines = { ...shader.defines, NATURE_LEAVES: '', ...(atlas === 'blossom' ? { NATURE_PETALS: '' } : {}), ...(atlas === 'conifer' ? { NATURE_NEEDLES: '' } : {}) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}`)
      .replace('#include <begin_vertex>', `#include <beginnormal_vertex>\n#include <begin_vertex>\n${WIND_GLSL}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}`)
      .replace('#include <alphatest_fragment>', alphaGlsl(atlas));
    closeSprays(shader);
    if (needles) bindNeedles(shader, needles);
    if (boughs) bindBoughs(shader,boughs);
    if (atlas === 'blossom') blossomPattern(shader);
  };
  depth.customProgramCacheKey = () => `r26-${atlas}-crown-depth-v9`;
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
      .replace('#include <alphatest_fragment>', alphaGlsl('mountain', true, false))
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
      .replace('#include <alphatest_fragment>', alphaGlsl('mountain', false, false));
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
        transformed += normalize(normal) * (natureTo - natureTube.x);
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
varying vec4 vBarkSite;
#ifdef USE_TANGENT
attribute vec3 natureBarkNormal;
attribute vec3 natureSocket;
attribute vec4 natureCork;
varying vec4 vNatureCork;
varying vec3 vNatureSocket;
#endif
attribute vec2 natureBarkRadius;\nuniform float soraWireHeight;\nuniform float natureBarkPixels;\nuniform float natureBarkCut;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
#ifdef USE_TANGENT
    objectNormal = normalize(natureBarkNormal);
    vNatureSocket = natureSocket;
    vNatureCork = natureCork;
#endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${BARK_THIN_GLSL}\n${WIND_GLSL}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
  {
${WORLD_GLSL}
    vec3 natureToward;
    // Preserve local height above the root on slopes. Climate varies
    // with the world position, so neighbouring instances differ.
    vec2 site = natureModel[3].xz;
    float phase = fract(dot(mod(floor(site * 3.), 157.), vec2(.31831, .75488)));
    vBarkSite = vec4(position.y, natureBarkRadius.x, phase, .5 - .5 * natureNormal.x);
    vNatureLamp = natureLampLight(natureWorld, natureNormal, vec4(0.), 1., natureToward);
    vNatureToward = (viewMatrix * vec4(natureToward, 0.)).xyz;
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\nuniform float natureBarkSpill;\nvarying vec4 vBarkSite;\nvarying vec3 vNatureLamp;\nvarying vec3 vNatureToward;
#ifdef USE_TANGENT
varying vec3 vNatureSocket;
#else
const vec3 vNatureSocket = vec3(0.);
#endif
${corkChart}
#ifdef USE_TANGENT
// Fine, short lenticels break up the smoother, reddish young wood.
// Wrap the random cells around each circumference so there is no seam.
float twigPores(vec2 at) {
  vec2 point=at*vec2(13.,19.);
  vec2 cell=floor(point);
  cell.x=mod(cell.x,13.);
  vec3 h=fract(cell.xyx * vec3(.1043,.1179,.0857));
  h+=dot(h,h.yzx+31.32);
  vec3 variation=fract((h.xxy+h.yzz)*h.zyx);
  vec2 d=fract(point)-.5-(variation.xy-.5)*vec2(.37,.71);
  float edge=length(d*vec2(3.6,10.));
  return (1.-smoothstep(.38,1.,edge))*smoothstep(.57,.88,variation.z);
}
#endif
// The collar starts on the shaft's grain, including the normal map.
// Blend the texels instead of interpolating across the branch UV seam.
vec4 barkSampleAt(sampler2D tile, vec2 original, vec2 offset, vec2 endScale) {
  vec4 value = texture2D(tile, original);
  #ifdef USE_TANGENT
    vec2 x = dFdx(offset), y = dFdy(offset);
    if (vNatureSocket.z > 0.) value = mix(value,textureGrad(tile, offset, x, y),vNatureSocket.z);
    ${corkSample}
  #endif
  return value;
}
vec4 barkSample(sampler2D tile, vec2 original, vec2 offset) {
  return barkSampleAt(tile,original,offset,vec2(1.));
}`)
      .replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'barkSample(map,vMapUv,vNatureSocket.xy)'))
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )','barkSample(normalMap,vNormalMapUv,vNatureSocket.xy)').replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * mix(.29, 1., smoothstep(.01, .065, vBarkSite.y));\n#ifdef USE_TANGENT\n  mapN.xy *= 1. - .9 * barkEndMix();\n#endif\n' ))
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${SPOT_GLSL('natureBarkSpill')}`)
      .replace('#include <lights_fragment_begin>', '#define getSpotLightInfo( a, b, c ) natureSpotInfo( a, b, c )\n#include <lights_fragment_begin>\n#undef getSpotLightInfo')
      // Wet bark: darker and greyer (water fills the furrows: some .04 albedo), its ridges a rough film.
      .replace('#include <color_fragment>', `#include <color_fragment>
// A second reading of the bark relief breaks up the tile repeats on
// straight trunks. Integer wraps around the trunk keep its seam closed.
// Use gradients from the unwrapped UV and fade out before the mip tail.
vec2 barkUv = vMapUv * vec2(2., 1.79) + vec2(vBarkSite.z, .31);
float barkSpan = max(length(dFdx(barkUv)), length(dFdy(barkUv)));
float stem = natureWoodland * smoothstep(.055, .17, vBarkSite.y);
float localMask = stem * (1. - smoothstep(.04, .34, barkSpan));
vec3 barkGrain = barkSampleAt(map,barkUv,vNatureSocket.xy*vec2(2.,1.79)+vec2(vBarkSite.z,.31),vec2(2.34,2.91)).rgb;
float grainMask = smoothstep(.035, .32, dot(barkGrain, vec3(.4, .5, .1)));
float ground = 1. - smoothstep(.02, .5 + .6 * vBarkSite.z, vBarkSite.x);
float damp = 1. - smoothstep(.3, 1.4 + 2.8 * vBarkSite.w, vBarkSite.x);
float colony = smoothstep(.23, .56, (.7 - grainMask) * .57 + .31 * damp + .2 * vBarkSite.w);
diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.58,.75,.83),vec3(1.09,.94,.87), vBarkSite.z), stem);
diffuseColor.rgb *= 1. - .45 * ground * stem + .45 * (grainMask - .43) * localMask;
vec3 moss = vec3(.45, .83, .21) * (.03 + .42 * dot(diffuseColor.rgb, vec3(.45, .45, .1)));
diffuseColor.rgb = mix(diffuseColor.rgb, moss, .79 * damp * colony * localMask);
#ifdef USE_TANGENT
float youngWood = (1. - smoothstep(.013,.068,vBarkSite.y)) * (1. - smoothstep(.015,.12,barkSpan));
if (youngWood>0.) {
  vec3 chestnut = diffuseColor.rgb * vec3(.74,.56,.38) + vec3(.046,.016,.006);
  ${corkSurface}
  diffuseColor.rgb = mix(diffuseColor.rgb,chestnut,youngWood);
}
#endif
vec3 barkColour = diffuseColor.rgb;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.2126, .7152, .0722))), .5 * natureWet) * (1. - .6 * natureWet);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .5, natureWet * natureWetSheen);')
      .replace('#include <opaque_fragment>', `outgoingLight += vNatureLamp * diffuseColor.rgb * .12 * natureBarkSpill;
  {
    // Warm light from the inn windows grazes the bark's ridges. The
    // base is damp and in contact shadow, the upper forks see less glass.
    if (natureInnLight > 0.) {
      float window = min(1., .38 * natureInnLight) * natureLampLevel * natureWoodland
        * smoothstep(.014, .097, vBarkSite.y) * (1. - smoothstep(4., 11., vBarkSite.x));
      vec3 street = (vec4(normal, 0.) * viewMatrix).xyz;
      float light = .23 + .74 * (.5 - .5 * street.y);
      vec3 view = normalize(vViewPosition);
      float rim = 1. - clamp(dot(normalize(vNormal), view), 0., 1.);
      float ridge = 1. - clamp(dot(normal, view), 0., 1.);
      float gleam = rim * (.16 + .84 * ridge) * (.21 + .79 * grainMask) * natureWet * natureWetSheen;
      outgoingLight += (barkColour * vec3(.41, .235, .15) + vec3(.19, .112, .06) * gleam) * window * light;
    }
    // The nearby pavement leaves a broken line in the wet ridges
    // between the roots and the first forks. Keep the heart of the
    // trunk dark and the exposed edge cooler away from the lamp.
    if (natureWetAvenue > 0.) {
      float foot = smoothstep(.08, .84, vBarkSite.x) * (1. - smoothstep(3.8, 8., vBarkSite.x));
      float rim = 1. - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0., 1.);
      float ridges = (.24 + .76 * grainMask) * (.12 + .88 * rim * rim);
      vec3 street = vec3(.042, .058, .079) + vNatureLamp * .61 * natureBarkSpill;
      outgoingLight += street * ridges * foot * stem * natureWetAvenue * natureWetSheen;
    }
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
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', TREE_FOG);
  };
  bark.customProgramCacheKey = () => 'r26-street-bark-v14';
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

/** The old Yoshinos along the Daiya have a knotted central leader. Laterals
 * reach out from staggered heights, then lift at the tip. Leave open sky
 * between the flowering spurs so the wood is visible against the dawn. */
function avenueCherry(variant: number) {
  const key = `avenue-cherry:${variant}`;
  const cached = templates.get(key);
  if (cached) return cached;
  const bark = new Streams(true), leaves = new Streams(true, 'sakura'), random = seeded(1631 + variant * 463);
  const spur = seeded(12191 + variant * 661);
  const wood: [number, number, number] = [.55, .43, .47];
  const spin = TAU * random(), crown = v3(0, 6.56, 0), radius = packCrown(4.44, 2.74);
  const trunk = [v3(0, -.33, 0), v3(0, .13, 0), v3(.07, .87, .04), v3(.08, 1.72, .07)];
  const widths = [.41, .39, .32, .29];
  for (let i = 0; i < 9; i++) {
    // A slow bend through the fork, separate from the faster phyllotaxis
    // of the limbs. The lower trunk should read as one continuous volume.
    const t = i / 8, a = spin + .83 * i;
    trunk.push(v3(.15 * Math.cos(a) + t * .23, 2.49 + 3.42 * t, .15 * Math.sin(a) - t * .18));
    widths.push(.29 - .20 * t ** 1.4);
  }
  // The avenue leader already has thirteen sampled rings. Spend the
  // available faces on its silhouette and fluted bark below the fork.
  tube(bark, trunk, widths, 16, wood, 1, { around: 2, along: 1.69, trunkPhase: spin, sampled: true });

  // Rotate successive sprays around the twig. A lower inclination leaves
  // the flowers legible from the road as the camera passes below them.
  const spurs: { heart: V3; radiusSq: number; density: number }[] = [];
  const spray = (heart: V3, n: number, base: number, pick = random) => {
    spurs.push({ heart, radiusSq: (3.65 * base) ** 2, density: n / 5 });
    const pitch = TAU * pick(), rose = .72 + .39 * pick();
    // A single spur opens as a group. Younger, sheltered flowers remain
    // pinker for longer while the outer sprays have opened nearly white.
    const opening = noise3(heart.x * .63, heart.y * .63, heart.z * .63, variant + 277);
    for (let i = 0; i < n; i++) {
      const angle = pitch + 2.4 * i, extent = base * (.25 + 1.38 * Math.sqrt(pick()));
      const pos = heart.clone().add(v3(Math.cos(angle) * extent, (pick() * 1.76 - .84) * base, Math.sin(angle) * extent));
      const face = v3(Math.cos(angle), (pick() - .39) * 1.18, Math.sin(angle)).normalize();
      const light = pos.clone().sub(crown);
      light.y = light.y * 1.48 + .58;
      const shell = Math.min(1, light.length() / 4);
      const shade = (.59 + .41 * pick()) * (.69 + .44 * shell);
      const hue = new THREE.Color(shade * (1.04 + .13 * opening), shade * rose * (.76 + .55 * opening),
        shade * (1.04 + .34 * opening));
      const cell = LEAF_CELLS.sakura[Math.floor(pick() * 4)]!;
      const size = base * (.81 + .5 * pick());
      // Keep the lowest hanging clusters clear of the street, allowing
      // for a square spray tilted all the way onto its diagonal.
      pos.y = Math.max(pos.y, 4.05 + Math.SQRT2 * size);
      leaves.sites?.add(heart, pos, leaves.count);
      tuftCard(leaves, pos, face, light.normalize(), size, TAU * pick(), cell, hue,
        crown, radius, heart, .61);
    }
  };
  for (let i = 0; i < 9; i++) {
    const t = i / 8, start = trunk[i + 4]!, a = spin + i * 2.4 + (random() - .5) * .53;
    const reach = (3.37 - 2.13 * t ** 3) * (.84 + .32 * random());
    const rise = 2.56 - 1.03 * t + .42 * random();
    const at = (origin: V3, along: number, height: number, side: number) => origin.clone().add(
      v3(Math.cos(a) * along - Math.sin(a) * side, height, Math.sin(a) * along + Math.cos(a) * side));
    const bend = (random() - .5) * .71;
    const limb = [start, at(start, .39, .57, bend * .37), at(start, .39 * reach, .47 * rise, bend),
      at(start, .64 * reach, .56 * rise, -.14), at(start, .82 * reach, .71 * rise, .06), at(start, reach, rise, .23)];
    const thick = .21 - .103 * t;
    tube(bark, limb, [1.19, .89, .72, .59, .43, .18].map(r => r * thick), 6, wood, .86);
    for (let k = 0; k < 3; k++) {
      const base = limb[2 + k]!, sign = k % 2 ? -1 : 1;
      const spread = sign * (.59 + random() * .69), up = .88 + .63 * random();
      const split = [base, at(base, .17, .43 * up, spread * .33),
        at(base, .46, .51 * up, spread * .69), at(base, .63, up, spread)];
      tube(bark, split, [.079, .053, .034, .012], 3, wood, .85);
      spray(split[3]!, 6, .52);
      // The outside of a mature crown is not all vertical shoots. Lower,
      // short flowering spurs hang off the woody forks. Their three-sided
      // stems use the triangles saved on the slim laterals above.
      if (k !== 1) {
        const joint = split[1]!, tip = at(joint, .38 + .63 * spur(), .37 * spur() - .31, sign * (.2 + .71 * spur()));
        tip.y = Math.max(4.73, tip.y);
        tube(bark, [joint, tip], [.031, .006], 3, wood, .78);
        spray(tip, 3, .35, spur);
      }
      for (const dir of [-1, 1]) {
        const from = split[dir + 1]!;
        const end = at(from, .79, 1.03 + .27 * random(), dir * .57);
        // Both terminal twigs end inside the flower clusters. One
        // taper keeps their sockets and tips in the same positions.
        tube(bark, [from, end], [.046, .009], 3, wood, .8);
        if (dir < 0) spray(from.clone().lerp(end, .2), 3, .38, spur);
        spray(end, 5, .44);
      }
    }
    spray(limb[5]!, 5, .44);
  }
  // Nearby sprays absorb skylight. Bake a soft shadow once per variant,
  // evaluated at the four corners so one end of a spray can emerge from
  // under its neighbour. Lower flowers contribute less than those above.
  const corner = v3();
  for (let i = 0; i < leaves.position.length; i += 3) {
    corner.fromArray(leaves.position, i);
    let depth = 0;
    for (const { heart, radiusSq, density } of spurs) {
      const d2 = corner.distanceToSquared(heart);
      if (d2 >= radiusSq) continue;
      depth += density * (1 - d2 / radiusSq) ** 2 * (.58 + .39 * (heart.y - corner.y));
    }
    // The pink buds in the recesses receive cooler, scattered light.
    const sky = Math.exp(-.52 * depth);
    leaves.color[i] *= .31 + .93 * sky;
    leaves.color[i + 1] *= .24 + 1.26 * sky;
    leaves.color[i + 2] *= .41 + 1.04 * sky;
  }
  const tree = { bark: bark.geometry(false), leaves: crownTransfer(leaves.geometry(true), 'maple', 1.18, 1.14, -1.88) };
  templates.set(key, tree);
  return tree;
}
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
  if (planter) group.add(kerbPlanter());
  setStreetSpecies(group, species[0]!);
  return group;
}

/** A tree of the period city's flora in the real picture (flora.ts): its species, template variant, placement and tint. */
export interface RealFloraTree { species: TreeKind; variant: number; matrix: THREE.Matrix4; colour: THREE.Color }

// Mature cedars in a stand reach for openings in the canopy. Use each
// planting's seed, independent of the camera or active LOD. The local
// horizontal axes only contract. Tilt about the foot of the tree without
// displacing the root, shearing normals or skewing the shadow pass.
export function cedarHabit(matrix: THREE.Matrix4, seed: number): THREE.Matrix4 {
  const hash = Math.imul((seed ^ (seed >>> 16)) + 73, 0x9e3779b1) >>> 0;
  const spread = .79 + .21 * (hash & 1023) / 1023;
  const width = .84 + .16 * ((hash >>> 10) & 1023) / 1023;
  const sine = ((hash >>> 20) / 4095 - .5) * .073;
  const cosine = Math.sqrt(1 - sine * sine);
  const m = matrix.elements;
  const height = m[5]!, size = Math.hypot(m[0]!, m[2]!);
  if (!size) return matrix;
  // Input is T * yaw * scale with no pitch. Keep that scale on each
  // rotated axis so the normal transform remains orthogonal.
  m[4] = m[0]! * sine * height / size;
  m[5] = height * cosine;
  m[6] = m[2]! * sine * height / size;
  m[0] *= cosine * spread;
  m[1] = -size * sine * spread;
  m[2] *= cosine * spread;
  m[8] *= width;
  m[10] *= width;
  return matrix;
}
/** Template height over the painted plant's (flora.ts): a planting keeps its painted height (maple 6.5 m, its crown's top 6.9-7.3 m
 * with the small clusters of critique 2; sugi 24 m; the black pine 9 m). */
export const REAL_FLORA_TREE_SCALE: Partial<Record<TreeKind, number>> = { maple: .79, oak: .52, beech: .52, sugi: 1.18, pine: 1, sakura: 1 };

/** Height above the planting origin, including the outer needle cards.
 * Match the same variant, lean and aspect as realFloraTrees. Yaw about
 * world up does not change the height of the tilted leader. */
export function realCedarHeight(seed: number): number {
  const pos = template('sugi', seed, 0).leaves.getAttribute('position');
  const m = cedarHabit(new THREE.Matrix4(), seed).elements;
  let top = 0;
  for (let i = 0; i < pos.count; ++i)
    top = Math.max(top, pos.getX(i) * m[1]! + pos.getY(i) * m[5]!);
  return top * REAL_FLORA_TREE_SCALE.sugi!;
}

interface FloraLevels {
  readonly bark: THREE.InstancedMesh;
  readonly crown: THREE.InstancedMesh;
  readonly species: TreeKind;
  readonly variant: number;
  readonly full: { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry };
  current: 0 | 1 | 2;
}
const floraLevels = new WeakMap<THREE.InstancedMesh, FloraLevels>();

/**
 * Choose one shared template for each pair of instanced draws. Measure
 * from the nearest trunk, not the chunk origin (a verge can cross a seam).
 * Keep a 10% overlap for reversing or swaying near a transition. The
 * city and its shadow casters always use the same branches.
 */
export function placeFloraTrees(meshes: readonly THREE.InstancedMesh[], origin: THREE.Vector3, camera: THREE.Vector3) {
  const x = camera.x - origin.x, z = camera.z - origin.z;
  for (const mesh of meshes) {
    const pair = floraLevels.get(mesh);
    if (!pair) continue;
    const m = mesh.instanceMatrix.array;
    let d2 = Infinity;
    for (let i = 0; i < mesh.count; i++) {
      const dx = m[16*i+12]! - x, dz = m[16*i+14]! - z;
      d2 = Math.min(d2, dx * dx + dz * dz);
    }
    const near = STREET_TREE_LOD[1] * (pair.current === 0 ? 1.1 : 1);
    const far = STREET_TREE_LOD[2] * (pair.current < 2 ? 1.1 : 1);
    const next = d2 < near * near ? 0 : d2 < far * far ? 1 : 2;
    if (pair.current === next) continue;
    const tree = next === 0 ? pair.full : template(pair.species, pair.variant, next);
    pair.current = next;
    pair.bark.geometry = tree.bark;
    pair.crown.geometry = tree.leaves;
    // Bounds belong to the instances, independently of the shared geometry.
    for (const part of [pair.bark, pair.crown]) {
      part.computeBoundingSphere();
      part.computeBoundingBox();
    }
  }
}

/** The city shares each species and variant across its chunks. Release
 * the instance buffers on eviction, retaining the template geometry. */
export function realFloraTrees(trees: readonly RealFloraTree[], level: 0 | 1 = 0, cherryAvenue = false): THREE.InstancedMesh[] {
  const groups = new Map<string, RealFloraTree[]>();
  for (const tree of trees) {
    const key = `${tree.species}:${tree.variant % treeVariants(tree.species)}`;
    const list = groups.get(key) ?? []; list.push(tree); groups.set(key, list);
  }
  const meshes: THREE.InstancedMesh[] = [];
  for (const [key, list] of groups) {
    const [species, variant] = key.split(':') as [TreeKind, string];
    const { bark: barkGeometry, leaves } = cherryAvenue && !level && species === 'sakura'
      ? avenueCherry(Number(variant))
      : template(species, Number(variant), level, species === 'maple' && !level ? MAPLE_MASS_CARDS : 1);
    const { foliage, bark, depth, barkDepth } = natureMaterials(ATLAS_OF[species]);
    for (const [geometry, material, depthMaterial, part] of [[barkGeometry, bark, barkDepth, 'bark'], [leaves, foliage, depth, 'crown']] as const) {
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      mesh.name = `Period flora r26 ${species} ${part}`;
      const placement = new THREE.Matrix4();
      list.forEach((tree, n) => {
        mesh.setMatrixAt(n, species === 'sugi' ? cedarHabit(placement.copy(tree.matrix), tree.variant) : tree.matrix);
        if (part === 'crown') mesh.setColorAt(n, tree.colour);
      });
      mesh.customDepthMaterial = depthMaterial;
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.sharedGeometry = true;
      mesh.computeBoundingSphere(); mesh.computeBoundingBox();
      meshes.push(mesh);
    }
    // The lantern walk has its own pruned avenue silhouette. Do not
    // replace it with a free-standing cherry, even in the distance.
    if (!level && !(cherryAvenue && species === 'sakura')) {
      const stem = meshes[meshes.length - 2]!, crown = meshes[meshes.length - 1]!;
      floraLevels.set(stem, { bark: stem, crown, species, variant: Number(variant),
        full: { bark: barkGeometry, leaves }, current: 0 });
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
export function createRealFloweringTree(seed: number, mixedWoods = false): THREE.Group {
  const kinds: TreeKind[] = ['sakura', 'maple', 'cherry'];
  if (mixedWoods) kinds.push('oak', 'beech');
  const group = createRealStreetTree(seed, kinds, .78, false);
  for (const child of group.children) if (['cherry', 'oak', 'beech'].includes(child.userData.streetSpecies)) child.scale.setScalar(.62);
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
 * The share of a maple's cards the massed plantings keep, each card larger (the same cover): forest-mass.ts's close level
 * and the period city's flora maples (drawn at the nearest level, hundreds a chunk). With the fuller crowns of round 27's
 * second pass the maples were 2.1M triangles at Irohazaka 0:0.45, most of them the flora's.
 */
export const MAPLE_MASS_CARDS = .5;
/** Forest stands carry a reduction of the Blender studies at all three
 * distances. A limb is a chain of (x,y,z in cm, radius in mm). A fan gives
 * its centre, lateral reach, lift and access to light in hundredths. */
function woodlandTree(kind: 'maple' | 'beech' | 'oak' | 'sugi', level: 0 | 1 | 2) {
  const rig = grove[kind], cedar = kind === 'sugi', maple = kind === 'maple';
  const bark = new Streams(level === 0), leaves = new Streams(level === 0, level === 0 ? kind : undefined, kind), rng = seeded(6413 + KIND_SEED[kind] * 1327);
  const position = ([x, y, z]: number[]) => v3(x / 100, y / 100, z / 100);
  const tint = cedar ? [1, .78, .64] as const : SHAPES[kind].bark;
  const limbs = rig.limbs.map(points => points.map(position));
  limbs.forEach((limb, i) => {
    // Keep every crotch on the trunk. Only the branches inside the
    // canopy disappear, and only at the last level.
    if (level === 2 && i > (maple ? 5 : 10)) return;
    const shaft = !i, stride = level === 2 && !shaft ? 3 : 1;
    const keep = (_p: unknown, k: number) => k % stride === 0 || k === limb.length - 1;
    tube(bark, limb.filter(keep), rig.limbs[i].filter(keep).map(p => p[3] / 1000),
      DETAIL[level].sides[shaft ? 0 : 1], tint, shaft ? 1 : .78, shaft ? { around: 2, along: 1.84, trunkPhase: 2.4 } : undefined);
  });
  const near = level === 0;
  const shade = new THREE.Color();
  if (cedar) {
    // The outer and inner needle fans alternate along each bough.
    // Keep the 14 terminal shoots at all levels to retain the sharp leader.
    const top = rig.fans.length - 14;
    rig.fans.forEach((fan, i) => {
      const tip = position(fan), t = Math.min(1, Math.max(0, (tip.y - 5.7) / 14));
      const jitter = rng() - .5, pick = Math.floor(rng() * 4);
      if (!near && i < top - 12 && i % 2) return;
      const out = v3(tip.x, 0, tip.z).normalize();
      const centre = v3(0, tip.y, 0);
      const height = i >= top ? .37 + fan[3] * .01 : .57 + .66 * fan[3] / 100;
      const probe = shootLight(kind, i);
      const light = (.54 + fan[5] / 490 + jitter * .21) * probe.light;
      shade.setRGB(SUGI_TONE[0] * light, SUGI_TONE[1] * light, SUGI_TONE[2] * light);
      if (near && i < top && !(i % 2)) {
        const fork = centre.clone().lerp(tip, .45); fork.y -= .46 * (1 - t);
        tube(bark, [centre, fork, tip], [.057 * (1 - t) + .009, .024, .006], 6, tint, .53, undefined, true);
      }
      const yaw = Math.atan2(out.z, out.x) + jitter;
      // Retain the crossing fan on the longest shoots. It masks the
      // inner spindle when the main spray turns edge-on to the road.
      const crossing = i < top && !(i % 6) && t < .92;
      for (let j = 0; j < (near || crossing ? 2 : 1); j++) {
        const angle = yaw + j * 1.43;
        const facing = v3(Math.cos(angle), .17 + j * .6, Math.sin(angle)).normalize();
        const volume = out.clone().addScaledVector(v3(probe.x, probe.y, probe.z), .27 + t * .6).normalize();
        const size = height * (near ? .89 : 1.23);
        const cell = j ? CONIFER.tiers[pick % 2] : CONIFER.tufts[pick];
        if (!j && i < top) {
          // Connect each measured tip to the heart of the tree. An old
          // lower fan hangs under its attachment, while a younger one
          // reaches upwards. The outside half is thinner and sees more sky.
          const side = v3(-out.z, 0, out.x);
          const start = leaves.count;
          const packed = packCrown(1 + (1 - t) * 2, 4);
          const collar = tip.clone().multiplyScalar(.18);
          collar.y = tip.y + .51 - t * 1.08;
          const end = tip.clone().addScaledVector(out, size * (.86 - .29*t));
          end.y += size * (.5*t - .35);
          end.addScaledVector(side, size * jitter);
          for (let corner = 0; corner < 4; corner++) {
            const outer = corner === 1 || corner === 2, up = corner >= 2;
            const sign = up ? 1 : -1;
            const radius = size * (outer ? .48 + .29 * jitter : .96);
            const p = (outer ? end : collar).clone();
            p.y += sign * radius;
            p.addScaledVector(side, sign * radius * (.51 + .7 * jitter));
            const n = volume.clone().addScaledVector(side, sign * .48);
            n.y += up ? .82 : -.46;
            n.normalize();
            const exposure = (outer ? 1.22 : .68) * (up ? 1.16 : .77);
            leaves.position.push(p.x,p.y,p.z);
            leaves.normal.push(n.x,n.y,n.z);
            leaves.uv.push(outer ? cell[2] : cell[0], up ? cell[3] : cell[1]);
            leaves.color.push(shade.r*exposure,shade.g*exposure,shade.b*exposure);
            leaves.crown.push(0,p.y,0,packed);
          }
          leaves.sites?.add(i%2 ? centre : tip, end.clone().lerp(collar,.13), start, i < 64 && i % 2 === 0);
          cedarPanel(leaves, start, i < 64 && i % 2 === 0);
          continue;
        }
        if (i >= top) {
          // The last fourteen whorls follow the leaning leader in the
          // Blender model. Narrow the last sprays towards its growing tip.
          const height = size * (.71 + .38 * (1-t));
          const width = height * (.56 + .68 * (1 - THREE.MathUtils.smoothstep(t, .68, 1)));
          leaves.sites?.add(centre, tip, leaves.count);
          card(leaves, tip, facing, volume, height, .32*jitter, cell, shade,
            centre, packCrown(.84, 2.), width);
          continue;
        }
        leaves.sites?.add(i%2 ? centre : tip, tip.clone().addScaledVector(out,.16), leaves.count);
        tuftCard(leaves, tip, facing, volume, size, .49 * jitter, cell, shade, centre, packCrown(1 + (1 - t) * 2, 4), tip, .48);
      }
    });
    const core = leaves.index.length;
    sugiCore(leaves, seeded(6413), level, 7.5, 18.4, 5.7, 14, 2.25, .37);
    const foliage = crownTransfer(leaves.geometry(true), kind);
    foliage.userData.coreFrom = core;
    return { bark: bark.geometry(false,11998-leaves.index.length/3), leaves: foliage };
  }

  const shape = SHAPES[kind], [cy, width, height] = shape.crown;
  const crown = v3(0, cy, 0), packed = packCrown(width, height);
  // Select well-separated fans before revisiting one for its remaining
  // sprays. The step is coprime to the 132 anchors of each broadleaf.
  // At the last change keep more of the smaller outer sprays. Scale
  // by projected area so the canopy does not gain density as it recedes.
  const count = (maple ? [1150, 406, 146] : [420, 144, 102])[level];
  const scale = (maple ? [.385, .65, 1.02] : [.775, 1.32, 1.53])[level];
  for (let j = 0; j < count; j++) {
    const index = j * 53 % rig.fans.length;
    const fan = rig.fans[index], at = position(fan), twig = limbs[1 + Math.floor(index / 11)];
    const heart = twig[twig.length - 1];
    if (near && j < rig.fans.length) {
      const elbow = heart.clone().lerp(at, .49); elbow.y -= .11;
      tube(bark, [heart, elbow, at], [.034, .022, .007], 6, tint, .68, undefined, true);
    }
    const a = rng() * TAU, distance = fan[3] / 100 * Math.sqrt(rng());
    const c = at.clone().add(v3(Math.cos(a) * distance, (rng() - .45) * fan[4] / 96, Math.sin(a) * distance));
    const volume = c.clone().sub(crown).multiply(v3(1 / width, 1 / height, 1 / width));
    const radial = Math.min(1, volume.length());
    const probe = shootLight(kind, index);
    volume.x += probe.x * .47;
    volume.y += probe.y * .28;
    volume.z += probe.z * .47;
    volume.normalize();
    const facing = v3(Math.cos(a), rng() * 1.5 - .25, Math.sin(a)).normalize();
    const value = probe.light * (.44 + .52 * radial) * (.53 + fan[5] / 617) * (.86 + rng() * .28);
    shade.setRGB(shape.leaves[0] * value, shape.leaves[1] * value, shape.leaves[2] * value);
    const cell = maple ? mapleCell(0, c, radial, (c.y - cy + height) / (2 * height)) : LEAF_CELLS[kind][index % 2];
    if (cell === LEAF_CELLS.maple[0]) shade.b *= .72;
    leaves.sites?.add(at, c, leaves.count);
    tuftCard(leaves, c, facing, volume, scale * (.84 + .32 * rng()), rng() * TAU, cell, shade, crown, packed, at, .54);
  }
  return { bark: bark.geometry(false,11998-leaves.index.length/3), leaves: crownTransfer(leaves.geometry(true), kind) };
}

/** The instanced tint and lamp buffers are private to each course. */
export function realForestTemplates(): { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry; materials: NatureMaterials }[] {
  return (['oak', 'sugi', 'maple', 'beech'] as const).flatMap(kind => ([0, 1, 2] as const).map(level => {
    const geometry = woodlandTree(kind, level);
    const materials = natureMaterials(ATLAS_OF[kind]);
    return { ...geometry, materials: kind === 'sugi' ? materials : { ...materials, foliage: natureForestFoliage(ATLAS_OF[kind]) } };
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
const BED_ALONG = 1 / .7, BED_ACROSS = .8;

/** World footprint of the planting strip, including the cards extending past the rim. */
export function kerbBedFootprint(tree: THREE.Group, turn: number) {
  const heading = tree.rotation.y - turn;
  return { x: tree.position.x, z: tree.position.z, dx: Math.sin(heading), dz: Math.cos(heading),
    half: (KERB_BED_LENGTH / 2 + .2) * BED_ALONG * tree.scale.x, depth: (.575 + .25) * BED_ACROSS * tree.scale.z };
}
export type KerbBed = ReturnType<typeof kerbBedFootprint>;

/** The road frame's X axis points across the street. Turn the planting strip's
 * long axis onto the pavement and cancel the seeded turn of its parent tree.
 * The narrower depth keeps the hedge behind the pedestrian rail. */
export function setKerbTree(tree: THREE.Group, kind: TreeKind, turn: number, p: number,
  crossings: readonly number[], clear: (x: number, z: number, radius: number) => boolean, lap = 0): boolean {
  setStreetSpecies(tree, kind, Math.PI / 2 - turn);
  // The leaf cards extend up to 20 cm past the ends and 25 cm beyond the rim.
  const { half, depth, dx, dz } = kerbBedFootprint(tree, turn);
  if (!kerbCrossingClear(crossings, p, half, lap)) return false;
  // Four discs cover the full rectangular footprint, even on a tight inside bend.
  const radius = Math.hypot(half / 4, depth);
  for (let n = -3; n <= 3; n += 2) {
    const along = n * half / 4;
    if (!clear(tree.position.x + along * dx, tree.position.z + along * dz, radius)) return false;
  }
  return true;
}
/**
 * A planting box (植樹桝) with a low precast concrete kerb, soil and clipped azalea
 * and box shrubs. Local X runs the length of the bed before placement.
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
/** A kerb planter for a street-tree group, hidden until `setStreetSpecies` asks for it. */
function kerbPlanter(): THREE.Group {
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
  group.scale.set(BED_ALONG, BED_ALONG, BED_ACROSS);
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
  moving = false, innLight = 0): void {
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
  u.natureWoodland.value = THREE.MathUtils.clamp(o.woodland!, 0, 1);
  u.natureCutoff.value = o.leafCutoff!; u.natureCardEdge.value = THREE.MathUtils.clamp(o.cardEdge!, 0, 1); u.natureSpotShare.value = o.spotShare!; u.natureAmbient.value = o.ambient!;
  u.natureBlossomLamp.value = Math.max(0, o.blossomLamp!); u.natureBlossomFill.value = Math.max(0, o.blossomFill!);
  u.natureBlossomAlbedo.value = THREE.MathUtils.clamp(o.blossomAlbedo!, 0, 2);
  u.natureBlossomSpill.value = Math.max(0, o.blossomSpill!); u.natureBlossomRose.value = THREE.MathUtils.clamp(o.blossomRose!, 0, 1);
  barkSpill.value = Math.max(0, o.barkSpill!);
  u.natureSpill.value = Math.max(0, o.spill!); u.natureSpillInside.value = THREE.MathUtils.clamp(o.spillInside!, 0, 1);
  // The plants take the lamps as the road does: LIGHT's candela (or the tuned level's), its pools' cone.
  u.natureStreetAutumn.value = realRouteAutumn() * THREE.MathUtils.clamp(o.streetAutumn!, 0, 1);
  u.natureUnder.value = Math.max(0, o.streetUnderLight!);
  // The inns' windows and paper lamps light the lowest leaves of the oaks before them. At 4.8 the whole underside stood
  // as bright as under a floodlight, flat straw yellow; this leaves a dark crown with warm leaves only by the lamps.
  u.natureInnLight.value = u.natureUnder.value * .52 * innLight;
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
