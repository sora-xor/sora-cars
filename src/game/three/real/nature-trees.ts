import * as THREE from 'three';
import { seeded } from '../period-city/layout';
import { realOptions } from './options';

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
  lampGain: 7,
  /**
   * The share of three's spot lights (lamp pools, shop spots, head lamps) the trees take. LIGHT moves the lamp pools and
   * shop spots to analytic fields in the real picture; the lamps reach the crowns through the lamp heads above instead
   * (one fixture, one light), so the spot cones, which blew the bark under them out white, keep only a share.
   */
  spotShare: .3,
  /** Street-tree size (1: the template's 12 m before world.ts's .62-.76 planting scale). */
  treeScale: .86,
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
function tube(s: Streams, points: readonly V3[], radii: readonly number[], sides: number, shade: number): void {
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
      s.color.push(shade, shade, shade);
      s.crown.push(0, 0, 0, 0);
    }
  }
  for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < sides; k++) {
    const a = base + i * (sides + 1) + k, b = a + sides + 1;
    s.index.push(a, b, a + 1, a + 1, b, b + 1);
  }
}

/** A curved limb: from `from` along `dir`, bending toward `bend` (unit) by its end; returns its points. */
function limbPoints(from: V3, dir: V3, length: number, bend: V3, bendAmount: number, segments: number, random: () => number): V3[] {
  const points = [from.clone()], d = dir.clone().normalize(), p = from.clone();
  for (let i = 1; i <= segments; i++) {
    const t = i / segments;
    d.lerp(bend, bendAmount / segments).normalize();
    d.x += (random() - .5) * .12; d.z += (random() - .5) * .12; d.normalize();
    p.addScaledVector(d, length / segments);
    points.push(p.clone());
    void t;
  }
  return points;
}

/** UV rectangles of the street-leaves atlas (2048 square, 4 x 4 cells of 512, flipY): row r, column c. */
function atlasCell(row: number, column: number): readonly [number, number, number, number] {
  return [column / 4, 1 - (row + 1) / 4, (column + 1) / 4, 1 - row / 4];
}
const LEAF_CELLS: Record<StreetSpecies | 'shrub', readonly (readonly [number, number, number, number])[]> = {
  ginkgo: [0, 1, 2, 3].map(c => atlasCell(0, c)),
  keyaki: [0, 1, 2, 3].map(c => atlasCell(1, c)),
  plane: [0, 1, 2, 3].map(c => atlasCell(2, c)),
  cherry: [0, 1].map(c => atlasCell(3, c)),
  shrub: [2, 3].map(c => atlasCell(3, c)),
};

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
  readonly bark: number;
  readonly leaves: readonly [number, number, number];
}
const SHAPES: Record<StreetSpecies, SpeciesShape> = {
  ginkgo: { fork: 2.6, leader: true, limbs: [12, 15], angle: [.85, 1.15], trunkRadius: .3, crown: [7.2, 3.1, 4.8], cards: 300, cardSize: [.62, .9], bark: .9, leaves: [.95, 1, .9] },
  keyaki: { fork: 2.9, leader: false, limbs: [6, 8], angle: [.32, .6], trunkRadius: .34, crown: [8, 4.4, 3.8], cards: 340, cardSize: [.72, 1.05], bark: 1, leaves: [.95, 1, .92] },
  plane: { fork: 3.2, leader: false, limbs: [4, 6], angle: [.55, .8], trunkRadius: .36, crown: [7.8, 4.3, 3.9], cards: 300, cardSize: [.75, 1.1], bark: 1.08, leaves: [1, 1, .92] },
  cherry: { fork: 2.1, leader: false, limbs: [4, 6], angle: [.85, 1.1], trunkRadius: .32, crown: [6.2, 5, 2.8], cards: 300, cardSize: [.7, 1.0], bark: .7, leaves: [1, .98, .92] },
};

/** One tree at one level of detail: bark and leaves, in the template frame (y up, base at 0, 12 m tall). */
export function buildStreetTree(species: StreetSpecies, seed: number, level: 0 | 1 | 2): { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry } {
  const shape = SHAPES[species], detail = DETAIL[level]!, random = seeded(seed * 7919 + 17), bark = new Streams(), leaves = new Streams();
  const crownCentre = v3(0, shape.crown[0], 0), [, crownX, crownY] = shape.crown;
  const twigs: Twig[] = [];
  const lean = v3((random() - .5) * .12, 1, (random() - .5) * .12).normalize();
  // The trunk: to the fork, or to the top for a leader.
  const trunkTop = shape.leader ? TEMPLATE_HEIGHT * .93 : shape.fork;
  const trunkPoints = limbPoints(v3(0, -.35, 0), lean, trunkTop + .35, v3(0, 1, 0), .2, Math.max(2, detail.segments), random);
  const trunkRadii = trunkPoints.map((_, i) => {
    const t = i / (trunkPoints.length - 1);
    // Root flare at the foot, then the taper (a leader thins to a whip at the top).
    return shape.trunkRadius * (1 + .35 * Math.max(0, 1 - t * 6)) * (shape.leader ? 1 - .82 * t : 1 - .25 * t);
  });
  tube(bark, trunkPoints, trunkRadii, detail.sides[0]!, shape.bark);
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
    const points = limbPoints(from, dir, length, bend, shape.leader ? .25 : .35, Math.max(2, detail.segments - order), random);
    const radii = points.map((_, i) => radius * (1 - .7 * i / (points.length - 1)));
    if (detail.sides[order]) tube(bark, points, radii, detail.sides[order]!, shape.bark * (.95 + random() * .1));
    if (order >= detail.depth) { twigs.push({ at: points.at(-1)!, dir: points.at(-1)!.clone().sub(points.at(-2)!).normalize(), level: order }); return; }
    const children = order === 0 ? 3 + Math.floor(random() * 2) : 2 + Math.floor(random() * 2);
    for (let k = 0; k < children; k++) {
      const t = .35 + .6 * (k + random() * .6) / children, at = along(points, t);
      const yaw = Math.atan2(out.z, out.x) + (random() - .5) * 2.2, up = .25 + random() * .7;
      const childDir = v3(Math.cos(yaw) * Math.cos(up), Math.sin(up), Math.sin(yaw) * Math.cos(up)).lerp(dir, .3).normalize();
      branch(at, childDir, length * (.45 + random() * .2), radius * .55, order + 1);
      // Twigs along the branch too, so the crown fills from inside, not only at the tips.
      if (order + 1 >= detail.depth) twigs.push({ at, dir: childDir, level: order + 1 });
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
      const t = (i + random() * .5) / limbs, y = shape.fork + t * (TEMPLATE_HEIGHT * .9 - shape.fork);
      from = along(trunkPoints, (y + .35) / (trunkTop + .35));
      length = crownX * (1.15 - .9 * t) + .5;
    } else {
      from = trunkPoints.at(-1)!.clone().add(v3((random() - .5) * .3, -random() * .5, (random() - .5) * .3));
      length = Math.hypot(crownX * .75, (shape.crown[0] + crownY * .55 - from.y)) * (.75 + random() * .15) / Math.max(.5, Math.cos(angle * .5));
    }
    const dir = v3(Math.cos(yaw) * Math.sin(angle), Math.cos(angle), Math.sin(yaw) * Math.sin(angle)).normalize();
    branch(from, dir, length, shape.trunkRadius * (shape.leader ? .3 : .55), 1);
  }
  // Leaf cards on the twigs: a card at each twig and a share spread around it, kept inside the crown's ellipsoid.
  const total = Math.max(14, Math.round(shape.cards * detail.cards)), cells = LEAF_CELLS[species];
  const shade = new THREE.Color(), facing = v3(), volume = v3(), c = v3();
  for (let k = 0; k < total; k++) {
    const twig = twigs[Math.floor(random() * twigs.length)]!;
    const spread = .45 + .5 * detail.cardScale;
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
    const size = (shape.cardSize[0] + random() * (shape.cardSize[1] - shape.cardSize[0])) * detail.cardScale;
    card(leaves, c, facing, volume, size, random() * TAU, cells[Math.floor(random() * cells.length)]!, shade, crownCentre, Math.max(crownX, crownY));
  }
  return { bark: bark.geometry(false), leaves: leaves.geometry(true) };
}

// ---------------------------------------------------------------- materials

const BASE = (typeof import.meta !== 'undefined' && (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) || '/';
/** The lamp heads the leaves take light from (the nearest to a point ahead of the camera). */
export const NATURE_LAMPS = 16;
/** Coverage-preserving cutoffs of the street-leaves atlas's mip levels 6-9 (scripts/r26-nature-alpha-levels.mjs). */
const MIP_CUTOFF = [.476, .45, .43, .374] as const;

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
    natureBend *= natureBend;
    float natureSway = sin(natureTime * .83 + naturePhase) * .62 + sin(natureTime * 1.61 + naturePhase * 1.7) * .28;
    transformed.xz += vec2(.8, .6) * (natureSway * .075 * natureBend * natureWind);
    #ifdef NATURE_LEAVES
      float natureFlutter = sin(natureTime * 2.3 + dot(transformed, vec3(1.7, 2.3, 1.1)));
      transformed += objectNormal * (natureFlutter * .018 * natureBend * natureWind);
    #endif
  }`;

/** The alpha test: the base cutoff at full resolution, lower on the coarse mips so crowns keep their coverage. */
const ALPHA_GLSL = /* glsl */ `
  {
    vec2 natureTexel = vMapUv * 2048.;
    vec2 natureDx = dFdx(natureTexel), natureDy = dFdy(natureTexel);
    float natureLod = .5 * log2(max(max(dot(natureDx, natureDx), dot(natureDy, natureDy)), 1e-8));
    float natureCut = natureCutoff;
    natureCut = mix(natureCut, ${MIP_CUTOFF[0]}, clamp(natureLod - 5., 0., 1.));
    natureCut = mix(natureCut, ${MIP_CUTOFF[1]}, clamp(natureLod - 6., 0., 1.));
    natureCut = mix(natureCut, ${MIP_CUTOFF[2]}, clamp(natureLod - 7., 0., 1.));
    natureCut = mix(natureCut, ${MIP_CUTOFF[3]}, clamp(natureLod - 8., 0., 1.));
    if (diffuseColor.a < natureCut) discard;
  }`;

const UNIFORMS_GLSL = /* glsl */ `
uniform float natureTime, natureWind, natureWet, natureLampLevel, natureTranslucency, natureCrownDark, natureWetSheen, natureCutoff, natureSpotShare;
uniform vec4 natureLamps[${NATURE_LAMPS}];
uniform vec3 natureLampColour;`;

/**
 * The lamps' light at a vertex (world space), as a restrained lobe: falling with distance, taken mostly by leaves that
 * face the lamp, and darkened through the crown for leaves on its far side (`crown`: centre and radius, world). Returns
 * the light (rgb) and writes the light-weighted direction to it.
 */
const LAMP_GLSL = /* glsl */ `
vec3 natureLampLight(vec3 world, vec3 normal, vec4 crown, out vec3 toward) {
  vec3 sum = vec3(0.); toward = vec3(0.);
  if (natureLampLevel <= 0.) return sum;
  for (int i = 0; i < ${NATURE_LAMPS}; i++) {
    vec4 lamp = natureLamps[i];
    if (lamp.w <= 0.) continue;
    vec3 to = lamp.xyz - world;
    float d2 = dot(to, to);
    if (d2 > 144.) continue;
    vec3 l = to * inversesqrt(max(d2, 1e-4));
    float fall = 1. - d2 / 144.; fall *= fall; fall /= 1. + d2 * .3;
    float face = dot(normal, l) * .5 + .5; face *= face;
    float occlusion = 1.;
    if (crown.w > 0.) {
      // Leaves on the crown's far side from the lamp sit in the shade of the leaves between.
      float depth = dot(world - crown.xyz, -l) / crown.w;
      occlusion = mix(1., exp(-2.6 * max(0., depth + .3)), natureCrownDark);
    }
    float w = lamp.w * fall * face * occlusion;
    sum += vec3(w); toward += l * w;
  }
  return sum * natureLampColour * natureLampLevel;
}`;


const SPOT_GLSL = /* glsl */ `
#if NUM_SPOT_LIGHTS > 0
void natureSpotInfo( const in SpotLight spot, const in vec3 position, out IncidentLight incident ) {
  getSpotLightInfo( spot, position, incident );
  incident.color *= natureSpotShare;
}
#endif`;

let shared: { foliage: THREE.MeshStandardMaterial; bark: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial; barkDepth: THREE.MeshDepthMaterial } | null = null;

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
    vec3 natureNormal = normalize(mat3(natureModel) * objectNormal);`;

/** The materials shared by every street tree (and the planters' shrubs). */
export function natureMaterials() {
  if (shared) return shared;
  const leafMap = loadTexture('street-leaves-color.webp', true, false), leafNormal = loadTexture('street-leaves-normal.webp', false, false);
  const barkMap = loadTexture('bark-street-color.webp', true, true), barkNormal = loadTexture('bark-street-normal.webp', false, true);
  const foliage = new THREE.MeshStandardMaterial({ map: leafMap, normalMap: leafNormal, normalScale: new THREE.Vector2(.7, .7), vertexColors: true,
    alphaTest: .5, side: THREE.DoubleSide, roughness: .62, metalness: 0 });
  foliage.name = 'r26-street-crown';
  foliage.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, natureUniforms);
    shader.defines = { ...shader.defines, NATURE_LEAVES: '' };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\n${LAMP_GLSL}\nattribute vec4 natureCrown;\nvarying vec3 vNatureLamp;\nvarying vec3 vNatureToward;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${WIND_GLSL}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
  {
${WORLD_GLSL}
    vec3 natureCrownWorld = (natureModel * vec4(natureCrown.xyz, 1.)).xyz;
    float natureCrownRadius = natureCrown.w * length(natureModel[0].xyz);
    vec3 natureToward;
    vNatureLamp = natureLampLight(natureWorld, natureNormal, vec4(natureCrownWorld, natureCrownRadius), natureToward);
    vNatureToward = (viewMatrix * vec4(natureToward, 0.)).xyz;
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\nvarying vec3 vNatureLamp;\nvarying vec3 vNatureToward;`)
      .replace('#include <alphatest_fragment>', ALPHA_GLSL)
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${SPOT_GLSL}`)
      .replace('#include <lights_fragment_begin>', '#define getSpotLightInfo( a, b, c ) natureSpotInfo( a, b, c )\n#include <lights_fragment_begin>\n#undef getSpotLightInfo')
      // A card's two faces share the crown's lighting normal (no flip to its back).
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .3, natureWet * natureWetSheen);')
      .replace('#include <opaque_fragment>', /* glsl */ `
  {
    // The lamps' light on the leaves near them: what a leaf reflects, and (thin leaves) what passes through it,
    // greener and warmer (the leaf's colour twice over). Twigs (normal map alpha 0) take none through.
    float natureThin = texture2D(normalMap, vNormalMapUv).a;
    vec3 natureAlbedo = diffuseColor.rgb;
    vec3 natureThrough = natureAlbedo * natureAlbedo * 3.2 * natureThin * natureTranslucency;
    outgoingLight +=vNatureLamp * (natureAlbedo * .9 + natureThrough);
    // Wet leaves: a small, sharp glint of the lamps on the water film.
    float natureLampPower = length(vNatureToward);
    if (natureWet > 0. && natureLampPower > 1e-4) {
      vec3 natureHalf = normalize(vNatureToward / natureLampPower + normalize(vViewPosition));
      float natureGlint = pow(max(dot(normal, natureHalf), 0.), 70.) * natureWet * natureWetSheen;
      outgoingLight += natureLampColour * natureLampLevel * natureLampPower * natureGlint * 1.4;
    }
  }
#include <opaque_fragment>
  // The real picture's gloss channel (alpha = 1 - gloss): wet leaves are a little glossy, never a mirror.
  gl_FragColor.a = 1. - .12 * natureWet;`);
  };
  foliage.customProgramCacheKey = () => 'r26-street-crown-v1';

  const bark = new THREE.MeshStandardMaterial({ map: barkMap, normalMap: barkNormal, normalScale: new THREE.Vector2(1.2, 1.2), vertexColors: true,
    roughness: .9, metalness: 0 });
  bark.name = 'r26-street-bark';
  bark.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, natureUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\n${LAMP_GLSL}\nvarying vec3 vNatureLamp;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${WIND_GLSL}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
  {
${WORLD_GLSL}
    vec3 natureToward;
    vNatureLamp = natureLampLight(natureWorld, natureNormal, vec4(0.), natureToward);
  }`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}\nvarying vec3 vNatureLamp;`)
      .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${SPOT_GLSL}`)
      .replace('#include <lights_fragment_begin>', '#define getSpotLightInfo( a, b, c ) natureSpotInfo( a, b, c )\n#include <lights_fragment_begin>\n#undef getSpotLightInfo')
      // Wet bark: darker (water fills the furrows) and glossier on the ridges.
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1. - .45 * natureWet;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .42, natureWet * natureWetSheen);')
      .replace('#include <opaque_fragment>', `outgoingLight += vNatureLamp * diffuseColor.rgb * .25;
#include <opaque_fragment>
  gl_FragColor.a = 1. - .3 * natureWet * natureWetSheen;`);
  };
  bark.customProgramCacheKey = () => 'r26-street-bark-v1';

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
      .replace('#include <alphatest_fragment>', ALPHA_GLSL);
  };
  depth.customProgramCacheKey = () => 'r26-street-crown-depth-v1';
  const barkDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  barkDepth.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, natureUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${UNIFORMS_GLSL}`)
      .replace('#include <begin_vertex>', `#include <beginnormal_vertex>\n#include <begin_vertex>\n${WIND_GLSL}`);
  };
  barkDepth.customProgramCacheKey = () => 'r26-street-bark-depth-v1';
  return shared = { foliage, bark, depth, barkDepth };
}

// ---------------------------------------------------------------- trees

/** LOD switch distances (m from the camera) of the three levels. */
export const STREET_TREE_LOD = [0, 30, 75] as const;
const VARIANTS = 2;
const templates = new Map<string, { bark: THREE.BufferGeometry; leaves: THREE.BufferGeometry }>();
function template(species: StreetSpecies, variant: number, level: 0 | 1 | 2) {
  const key = `${species}:${variant}:${level}`;
  let t = templates.get(key);
  if (!t) templates.set(key, t = buildStreetTree(species, 101 + variant * 37 + STREET_SPECIES.indexOf(species) * 1009, level));
  return t;
}

/**
 * A street-tree group holding every species (one visible at a time: `setStreetSpecies`), each a three-level LOD of
 * shared geometry and materials, so `TreeBatch` instances them. The species of a planting is chosen where it is placed.
 */
export function createRealStreetTree(seed: number, species: readonly StreetSpecies[] = ['ginkgo', 'keyaki']): THREE.Group {
  const group = new THREE.Group(), { foliage, bark, depth, barkDepth } = natureMaterials(), variant = Math.abs(seed) % VARIANTS;
  group.name = 'r26-street-tree';
  for (const kind of species) {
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
  for (const child of group.children) { child.rotation.y = seed * 2.399963229728653; child.scale.setScalar(natureOptions.treeScale!); }
  setStreetSpecies(group, species[0]!);
  return group;
}

/** Shows one species of a street-tree group (others hidden); a group without it keeps its first. */
export function setStreetSpecies(group: THREE.Object3D, species: StreetSpecies): void {
  const has = group.children.some(child => child.userData.streetSpecies === species);
  group.children.forEach((child, i) => { child.visible = has ? child.userData.streetSpecies === species : i === 0; });
}

// ---------------------------------------------------------------- per frame

const lampOrder: { index: number; d2: number }[] = [];
const ahead = new THREE.Vector3(), reference = new THREE.Vector3();
/**
 * This frame's wind, wetness and lamps. `lamps` are the course's lamp heads (world); the NATURE_LAMPS nearest a point
 * 25 m ahead of the camera light the crowns, each fading out toward the edge of the set's 90 m reach (so none pops).
 * `level`: the lamps' share tonight (0 by day); `wet`: 0..1 water on the leaves.
 */
export function updateRealNature(time: number, camera: THREE.Camera, lamps: readonly THREE.Vector3[], colour: THREE.Color, level: number, wet: number): void {
  const u = natureUniforms, o = natureOptions;
  u.natureTime.value = time; u.natureWind.value = o.wind!; u.natureWet.value = THREE.MathUtils.clamp(wet, 0, 1);
  u.natureTranslucency.value = o.translucency!; u.natureCrownDark.value = o.crownDark!; u.natureWetSheen.value = o.wetSheen!;
  u.natureCutoff.value = o.leafCutoff!; u.natureSpotShare.value = o.spotShare!;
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
  for (let i = 0; i < NATURE_LAMPS; i++) {
    const pick = lampOrder[i];
    if (!pick) { slots[i]!.set(0, 0, 0, 0); continue; }
    const l = lamps[pick.index]!, d = Math.sqrt(pick.d2);
    // Fade toward the reach so a lamp entering or leaving the set does so from nothing.
    const fade = THREE.MathUtils.smoothstep(90 - d, 0, 22);
    slots[i]!.set(l.x, l.y, l.z, fade * o.lampGain!);
  }
}
