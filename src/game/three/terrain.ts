import * as THREE from 'three';
import { MAPLE_LEAF_GLSL } from './maple-leaf-glsl';
import { ManagedTextureLoader } from './asset-texture-loader';
import { scannedSurface } from './surfaces';
import { isRealPicture } from './graphics';
import { slopeCut } from './slope-cut';
import { REAL_CANOPY_TILE, REAL_FLOOR_AFTER, REAL_FLOOR_BEFORE, REAL_ROCK_FRAGMENT, realLeafCarpet, REAL_ROCK_HEADER, REAL_ROCK_NORMAL, REAL_ROCK_UNDER_CANOPY, REAL_ROCK_VERTEX, REAL_ROCK_VERTEX_HEADER, realCanopyTile,
  REAL_BANK_HEADER, REAL_CANOPY_FRAGMENT, REAL_CANOPY_NORMAL, shareRealTerrainUniforms } from './real/nature-terrain';

export interface TerrainPose { x: number; y: number; z: number; heading: number; width: number; p: number }

const CLEARANCES = [18, 27, 48, 82, 145] as const;
const HEIGHTS = [0, 1.4, 7.5, 16, 22] as const;
const SEGMENTS = CLEARANCES.slice(1).map((x, i) => x - CLEARANCES[i]!);
const GRADIENTS = SEGMENTS.map((width, i) => (HEIGHTS[i + 1]! - HEIGHTS[i]!) / width);
const TANGENTS = [0, ...[1, 2, 3].map(i => {
  const before = SEGMENTS[i - 1]!, after = SEGMENTS[i]!;
  const a = 2 * after + before, b = after + 2 * before;
  return (a + b) / (a / GRADIENTS[i - 1]! + b / GRADIENTS[i]!);
}), 0];
const GROUND_OFFSET = -0.03;
const clamp = THREE.MathUtils.clamp;

function hash(x: number, y: number): number {
  let value = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  value = Math.imul(value ^ value >>> 13, 1274126177);
  return ((value ^ value >>> 16) >>> 0) / 4294967295;
}
function noise(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Actual bank surface height relative to the road's elevation. Clearance is
 * measured OUTWARD from the road edge, independent of the left/right sign.
 * Use this for forest and understory roots; it includes the -3 cm ground offset.
 * The old 18/27/48/82/145 m control heights and longitudinal envelope are kept.
 */
export function terrainHeightAt(clearance: number, progress: number, side: number): number {
  if (!Number.isFinite(clearance) || !Number.isFinite(progress)) return GROUND_OFFSET;
  return terrainBankAt(clearance, progress, side, terrainBankFactor(progress, side));
}
/** The part of `terrainHeightAt` that depends only on where along the road and which side: the longitudinal envelope
 * times the course's relief. Ground that samples many points beside one road station computes it once. */
export function terrainBankFactor(progress: number, side: number): number {
  const signedSide = side < 0 ? -1 : 1;
  return (0.72 + 0.28 * Math.sin(progress * 0.013 + signedSide * 2)) * (relief?.(progress, signedSide) ?? 1);
}
/** `terrainHeightAt` with its `terrainBankFactor` already found. */
export function terrainBankAt(clearance: number, progress: number, side: number, factor: number): number {
  const distance = clamp(clearance, CLEARANCES[0], CLEARANCES.at(-1)!);
  let band = 0;
  while (band < CLEARANCES.length - 2 && distance > CLEARANCES[band + 1]!) band++;
  const width = SEGMENTS[band]!, t = (distance - CLEARANCES[band]!) / width;
  const t2 = t * t, t3 = t2 * t;
  const profile = (2 * t3 - 3 * t2 + 1) * HEIGHTS[band]!
    + (t3 - 2 * t2 + t) * width * TANGENTS[band]!
    + (-2 * t3 + 3 * t2) * HEIGHTS[band + 1]!
    + (t3 - t2) * width * TANGENTS[band + 1]!;
  const signedSide = side < 0 ? -1 : 1;
  // Low earth irregularity disappears with zero derivative at the preserved
  // control stations. It never creates ridges along the band boundaries.
  const blend = Math.sin(t * Math.PI) ** 2;
  const roughness = (noise(progress * 0.12 + signedSide * 41, distance * 0.24) - 0.5)
    * Math.min(0.28, width * 0.025) * blend;
  return profile * factor + roughness + GROUND_OFFSET;
}

/** How the banks stand beside a road cut into a real hillside: a factor on the bank's height for each side at a
 * progress. 1 is the plain bank, more a steeper hill, and a negative factor a slope falling away to a valley floor.
 * It must vary smoothly along the road. The world sets it for the course it is drawing (null: both banks alike). */
let relief: ((progress: number, side: -1 | 1) => number) | null = null;
export function setTerrainRelief(shape: ((progress: number, side: -1 | 1) => number) | null): void { relief = shape; }

type GroundMaps = { map: THREE.Texture; normalMap: THREE.Texture; roughnessMap: THREE.Texture; aoMap: THREE.Texture };
const groundMaps = new Map<string, GroundMaps>();
function groundScan(source: 'aerial_grass_rock' | 'sparse_grass') {
  const cached = groundMaps.get(source);
  if (cached) return cached;
  const loader = new ManagedTextureLoader();
  const load = (name: string, color = false) => {
    const texture = loader.load(`${import.meta.env.BASE_URL}assets/materials/${source}/${name}.jpg`);
    texture.name = `Poly Haven ${source} ${name}`;
    texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    return texture;
  };
  const arm = load('arm');
  const maps = { map: load('color', true), normalMap: load('normal'), roughnessMap: arm, aoMap: arm };
  groundMaps.set(source, maps);
  return maps;
}

/**
 * Late-autumn leaf litter laid over the moss (linear colours, about as bright as the moss scans they cover): crimson,
 * orange, gold and russet in drifts about a metre across with ragged edges, speckled leaf by leaf, the moss showing
 * between them. The autumn cutscenes and their race repaints carpet every verge so (iroha-wide, nara-detail).
 */
const AUTUMN_LITTER = /* glsl */ `
  {
    vec2 q = vSoraWorld.xz;
    // An open lawn on the hillside (terrainLawn: Wakakusa-yama's summit) is late-autumn grass gone to straw, the far
    // land's golden tan (period-city/far-land.ts), its edge ragged. Near the car it grows tufts about 20 cm across, tawny
    // between the blades and gold where they catch the light, with fresh leaves blown onto it from the trees, as the
    // summit's repaint paints its grass. Both fade where a scene pixel spans more ground than they do: there they only
    // shimmered as the car moved (the lawn's cells blinked in 28% of frames, as against 15% under the litter; faded, 15%).
    float lawn = smoothstep(.25, .75, vTerrainLawn + (soraNoise(q / 3.1 + 5.) - .5) * .5);
    float tufts = lawn * (1. - smoothstep(.05, .12, max(fwidth(q.x), fwidth(q.y))));
    float blades = soraNoise(q / .19 + 3.) * .65 + soraNoise(q / .11 - 11.) * .35;
    vec3 straw = mix(vec3(.323, .231, .08), mix(vec3(.1, .05, .02), vec3(.46, .3, .08), smoothstep(.38, .62, blades)), tufts);
    // Finish pass, round ten: the lawn in broad patches, paler where the grass stands long and deeper where it is
    // grazed short, with russet stretches where it has died back, each several metres across so they hold at any
    // distance. One even straw tone read as a slab of sand (Wakakusa's summit).
    float sweep = soraNoise(q / 9.3 + 3.) * .6 + soraNoise(q / 2.9 - 7.) * .4;
    straw *= mix(1., mix(.7, 1.22, smoothstep(.3, .7, sweep)), soraAutumnFinish.y);
    straw = mix(straw, vec3(.19, .075, .03), smoothstep(.6, .76, soraNoise(q / 4.7 + 19.)) * .5 * soraAutumnFinish.y);
    diffuseColor.rgb = mix(diffuseColor.rgb, straw * clamp(dot(diffuseColor.rgb, vec3(.2126, .7152, .0722)) / .085, .7, 1.3), lawn);
    float drift = soraNoise(q / 1.1) * .7 + soraNoise(q / .37 + 9.) * .3;
    float cover = mix(smoothstep(.36, .5, drift), smoothstep(.72, .8, soraNoise(q / .23 + 31.)) * tufts, lawn) * soraAutumn;
    float pick = soraNoise(q / 2.3 - 41.);
    vec3 leaf = pick < .32 ? vec3(.30, .035, .02) : pick < .58 ? vec3(.38, .10, .02) : pick < .8 ? vec3(.30, .16, .03) : vec3(.17, .06, .025);
    // Most fallen leaves have browned on the forest floor; fresh colour is the lesser share, so the slopes under the wood
    // read as dark russet ground under their golden grass (the grass tufts, period-city/flora.ts) rather than a bright
    // orange plane (Umagaeshi's bank: lightness .43 against the repaint's .34). Those on a lawn have just fallen.
    leaf = mix(leaf, vec3(.09, .046, .024), .6 * (1. - lawn));
    diffuseColor.rgb = mix(diffuseColor.rgb, leaf * (.38 + .7 * soraNoise(q / .13 + 17.)), cover);
    // Finish pass, round ten: the newest leaves lie on top as maple leaves, each drawn whole (soraCarpetLeaf), in the
    // road leaves' own colours, as the repaints carpet every verge; the browned litter under them read as a flat
    // orange-brown plane. A repaint draws a bank's leaves about as large on the canvas wherever they lie, so the
    // carpet is drawn at three sizes, true size by the car and two and four times that further off, each fading in
    // as the one before it grows too small for its lobes, all anchored in the world. Past the largest they melt into
    // their mean colour over the share of ground they cover. The footprint is the root of a scene pixel's area on
    // the ground, so a bank seen at a low angle keeps its leaves.
    if (soraAutumnFinish.x > 0.) {
      float footprint = sqrt(abs(dFdx(q.x) * dFdy(q.y) - dFdx(q.y) * dFdy(q.x)));
      float share = mix(.7, .45, lawn) * soraAutumn * soraAutumnFinish.x;
      float octave = max(0., log2(max(footprint, 1e-4) / .01134)), level = min(floor(octave), 2.), t = octave - level;
      float size = .42 * exp2(level);
      float here = (level < .5 ? 1. : smoothstep(0., .55, t)) * (1. - smoothstep(1., 1.5, t));
      float below = level < .5 ? 0. : 1. - smoothstep(0., .5, t);
      for (int layer = 0; layer < 2; layer++) {
        vec4 leafHere = soraCarpetLeaf(q, size, float(layer) + level * 3., footprint, share);
        diffuseColor.rgb = mix(diffuseColor.rgb, leafHere.rgb, leafHere.a * here);
        if (below > 0.) {
          vec4 leafBelow = soraCarpetLeaf(q, size * .5, float(layer) + level * 3. - 3., footprint, share);
          diffuseColor.rgb = mix(diffuseColor.rgb, leafBelow.rgb, leafBelow.a * below);
        }
      }
      // Far off: the leaves' mean colour over the ground they cover (a leaf covers about a quarter of its square,
      // the square four fifths of its cell; two layers).
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .11, .02), share * .1 * (1. - clamp(here + below, 0., 1.)));
    }
  }`;

const AUTUMN_HEADER = /* glsl */ `varying vec3 vSoraWorld;
varying float vTerrainLawn;
uniform float soraAutumn;
uniform vec2 soraAutumnFinish;
uniform float soraAutumnGolden;
float soraHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float soraNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(soraHash(i), soraHash(i + vec2(1., 0.)), u.x), mix(soraHash(i + vec2(0., 1.)), soraHash(i + vec2(1., 1.)), u.x), u.y);
}
${MAPLE_LEAF_GLSL}
// One leaf of the banks' carpet at q (metres), on a grid of cells size metres across of which share hold a leaf,
// placed and turned by its cell: its colour, and in alpha how far the point is covered by it.
vec4 soraCarpetLeaf(vec2 q, float size, float salt, float footprint, float share) {
  vec2 at = (q + salt * vec2(7.31, 3.17)) / size, cell = floor(at);
  float h = soraHash(cell + salt * 17.3 + 3.1);
  if (fract(h * 3.77) >= share) return vec4(0.);
  float radius = .4 + .1 * fract(h * 7.13), turn = fract(h * 91.7) * 6.2832;
  vec2 centre = vec2(.5) + (vec2(fract(h * 13.7), fract(h * 31.1)) - .5) * (1. - 2. * radius);
  vec2 local = (at - cell - centre) / radius;
  local = vec2(cos(turn) * local.x - sin(turn) * local.y, sin(turn) * local.x + cos(turn) * local.y);
  float span = footprint / (radius * size);
  vec2 outline = mapleLeaf(local);
  float rib = (1. - smoothstep(0., max(.04, span * .7), outline.y)) * (1. - smoothstep(.04, .1, span));
  float tone = fract(h * 53.3), bright = .8 + .4 * fract(h * 23.9);
  // Crimson, scarlet, vermilion, orange and browned, as on the road (period-city/street.ts LEAF_TONES), with more
  // orange among them than the road's so a bank does not read as one red; in the golden hours a quarter gold (as the
  // afternoon routes' road leaves; lamp-lit, gold leaves speckled the night verges).
  vec3 colour = tone < .26 * soraAutumnGolden ? vec3(.694, .356, .033) : tone < .34 ? vec3(.366, .019, .011) : tone < .48 ? vec3(.456, .026, .012)
    : tone < .62 ? vec3(.539, .05, .012) : tone < .9 ? vec3(.694, .138, .014) : vec3(.209, .036, .012);
  float on = smoothstep(0., max(span * .6, .02), outline.x);
  // Each leaf's own shadow, a dark rim round it while it is a few cells wide, lifts it off litter of its own colour,
  // as a painter outlines a leaf.
  float rim = smoothstep(-.2, -.06, outline.x) * (1. - on) * (1. - smoothstep(.07, .15, span));
  return vec4(mix(vec3(.03, .014, .012), colour * bright * (1. + .45 * rib) * (local.x > 0. ? .84 : 1.06), on), max(on, rim * .65));
}
`;

/**
 * Round twenty-five (GFX-NATURE): the forest canopy on the banks. The cutscenes paint a wooded bank as a mass of crowns,
 * lit on top, dark in the gaps between them (hakone-forest's banks); Hakone's and Nikko's banks beyond the verge showed
 * the bare moss scan, a flat purple or grey-brown plane behind a few trees. Beyond the verge (`terrainCanopy` attribute:
 * 0 to 18 m from the road edge, where the Arcade banks begin, 1 from 34 m) the ground's colour becomes a painted tile of crowns (`canopyTile`:
 * lit tops, shaded skirts, leaf clumps, a few dark conifer spires over a dark understory), repeating every CANOPY_TILE
 * metres and mapped by world position from three sides, whichever the bank faces most. It lives in the world: it cannot
 * slide or smear with the view (a relief-marched height field tried first smeared into streaks at grazing angles).
 * The switchback hillsides (slope terrain) keep their ground: their open lawns and litter are what the repaints show.
 * Value 0 is the bare moss exactly (A/B captures); 1 the canopy.
 */
export const terrainCanopy = { value: 1 };
/** The canopy tile's size on the ground (m). */
export const CANOPY_TILE = 36;

/** How far a point `beyond` metres from the road edge lies under the canopy (0 the verge, 1 the wood). */
export function terrainCanopyAt(beyond: number): number {
  return Number.isFinite(beyond) ? THREE.MathUtils.smoothstep(beyond, 18, 34) : 0;
}

const canopyTiles: (THREE.Texture | null)[] = [null, null];
/** The painted crowns, in summer greens or (`autumn`) late-autumn crimson, orange and gold among green and conifers. */
function canopyTile(autumn: boolean): THREE.Texture {
  const key = autumn ? 1 : 0, cached = canopyTiles[key];
  if (cached) return cached;
  if (typeof document === 'undefined') return canopyTiles[key] = new THREE.Texture();
  const size = 512, canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  let state = key ? 2511 : 2510;
  const random = () => { state = (state + 0x6D2B79F5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  g.fillStyle = key ? '#1e140e' : '#101a10'; g.fillRect(0, 0, size, size);
  const summer = ['#2c4824', '#365a28', '#24401f', '#3f5f2c'], fall = ['#8a2414', '#a8461a', '#a07020', '#3a4a22', '#7a2a18'];
  const tones = key ? fall : summer;
  const crowns = Array.from({ length: 150 }, () => {
    const conifer = random() < (key ? .18 : .3);
    const x = random() * size, y = random() * size, r = (conifer ? 15 : 24) + random() * (conifer ? 8 : 16);
    const tone = conifer ? (random() < .5 ? '#16261a' : '#1c2e1c') : tones[Math.floor(random() * tones.length)]!;
    // Each crown's leaf clumps are drawn once, so its wrapped copies match across the tile's edges (no seam).
    const clumps = Array.from({ length: 9 }, () => ({ a: random() * Math.PI * 2, d: Math.sqrt(random()) * .72, r: .15 + random() * .13 }));
    return { x, y, r, conifer, tone, clumps };
  });
  // Upper crowns first (farther up a bank): the lower ones overlap them, as nearer crowns do.
  crowns.sort((a, b) => a.y - b.y);
  const hex = (c: THREE.Color) => `#${c.getHexString()}`;
  for (const c of crowns) for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
    const x = c.x + dx, y = c.y + dy, r = c.r;
    if (x < -2 * r || x > size + 2 * r || y < -2 * r || y > size + 2 * r) continue;
    const base = new THREE.Color(c.tone), shade = base.clone().multiplyScalar(.4);
    const lit = base.clone().lerp(new THREE.Color(key ? '#f4c870' : '#a8c868'), .5);
    if (c.conifer) {
      g.fillStyle = hex(shade); g.beginPath(); g.moveTo(x, y - r * 1.7); g.lineTo(x + r * .75, y + r); g.lineTo(x - r * .75, y + r); g.fill();
      g.fillStyle = c.tone; g.beginPath(); g.moveTo(x, y - r * 1.6); g.lineTo(x + r * .2, y + r * .8); g.lineTo(x - r * .6, y + r * .8); g.fill();
      continue;
    }
    // A dark skirt under the crown, the crown lit from above, and leaf clumps lit on their upper sides.
    g.fillStyle = hex(shade); g.beginPath(); g.ellipse(x, y + r * .3, r * 1.08, r * .95, 0, 0, Math.PI * 2); g.fill();
    const body = g.createRadialGradient(x - r * .2, y - r * .5, r * .1, x, y, r);
    body.addColorStop(0, hex(lit)); body.addColorStop(.5, c.tone); body.addColorStop(1, hex(shade));
    g.fillStyle = body; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    for (const { a, d, r: cr } of c.clumps) {
      g.fillStyle = hex((Math.sin(a) < 0 ? lit : shade).clone().lerp(base, .45));
      g.beginPath(); g.arc(x + Math.cos(a) * d * r, y + Math.sin(a) * d * r, cr * r, 0, Math.PI * 2); g.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  return canopyTiles[key] = texture;
}

const CANOPY_HEADER = /* glsl */ `uniform float soraCanopy;
uniform sampler2D soraCanopyMap;
varying vec4 vSoraCanopy;
varying vec3 vSoraCanopyNormal;
// The crown tile from three sides by world position, weighted by how squarely the ground faces each (its smooth
// vertex normal, so the weights carry no triangle edges): a bank's face takes the upright planes (the tile's lit tops
// up), level ground the plan view.
vec3 soraCanopyColour(vec3 w) {
  vec3 b = pow(abs(vSoraCanopyNormal), vec3(4.));
  b /= b.x + b.y + b.z + 1e-6;
  return texture2D(soraCanopyMap, w.zy / ${CANOPY_TILE}.).rgb * b.x + texture2D(soraCanopyMap, w.xz / ${CANOPY_TILE}.).rgb * b.y
    + texture2D(soraCanopyMap, w.xy / ${CANOPY_TILE}.).rgb * b.z;
}
`;

/** The canopy over the ground's colour beyond the verge. */
const canopyFragment = () => /* glsl */ `
  // Under the live control only (uniform): the tile's mip levels need the whole 2x2 quad to take the branch.
  if (soraCanopy > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, soraCanopyColour(vSoraCanopy.xyz), soraCanopy * vSoraCanopy.w);`;

/** The autumn banks' finish (round ten), for A/B captures: x the carpet of maple leaves over the litter (0 off), y the
 * lawn's broad patches (0 the one even straw tone). */
export const terrainAutumnFinish = { value: new THREE.Vector2(1, 1) };
/** How far a late-day route's golden hours have come (0-1; world.ts, every frame): the carpet's share of gold leaves. */
export const terrainAutumnGolden = { value: 0 };
/** How much of the sun's and the sky's mirror reflection the banks' grass, moss and soil keep (0-1; finish pass, round
 * ten). Looking toward a low sun the rough ground still mirrored it at a grazing angle, and Nikkō's hillside at
 * sunrise stood as a pale peach sheet behind the station where every repaint paints dark grass. 1 for A/B captures. */
export const terrainGroundGlare = { value: 0 };

/** `autumn` (0-1) lays late-autumn leaf litter over the moss, and dries its open lawns to straw (slope terrain of the
 * autumn routes only). */
/** The banks' scanned moss and grass (vertex colours and `terrainBlend` attributes), for ground built elsewhere. */
export const terrainGroundMaterial = (autumn = 0, canopy: GroundCanopy = 'summer'): THREE.MeshStandardMaterial => groundMaterial(autumn, canopy);
/** The canopy's crowns on a ground material (round twenty-five): none (no canopy code at all), summer or autumn. */
export type GroundCanopy = 'none' | 'summer' | 'autumn';
function groundMaterial(autumn = 0, canopy: GroundCanopy = 'none'): THREE.MeshStandardMaterial {
  const moss = groundScan('aerial_grass_rock'), grass = groundScan('sparse_grass');
  const material = new THREE.MeshStandardMaterial({ ...moss, color: '#ffffff',
    vertexColors: true, roughness: 0.96, metalness: 0, normalScale: new THREE.Vector2(0.62, 0.62), aoMapIntensity: 0.7 });
  material.name = 'SORA scanned moss, grass and damp soil';
  // Keep all six original CC0 maps visible to asset readiness checks. The packed
  // surface texture is sampled once and shared by the roughness and AO paths.
  material.userData.terrainTextures = [moss.map, moss.normalMap, moss.roughnessMap,
    grass.map, grass.normalMap, grass.roughnessMap];
  // The canopy's season is only a uniform (its tile): one program serves both.
  const canopied = canopy !== 'none';
  // Round 26: the real picture's photographed canopy and bare rock on steep banks (real/nature-terrain.ts).
  const real = isRealPicture();
  // Queue the shared verge scan with the terrain, before program warm-up.
  const bankSoil = real && canopied ? scannedSurface('forest_ground_04').map : undefined;
  material.customProgramCacheKey = () => (autumn > 0 ? 'sora-forest-ground-blend-v3-autumn' : 'sora-forest-ground-blend-v2') + (canopied ? '-canopy' : '')
    + (real ? '-r26-real-v5' : '');
  material.onBeforeCompile = shader => {
    shader.uniforms.soraAutumnFinish = terrainAutumnFinish; shader.uniforms.soraGroundGlare = terrainGroundGlare;
    shader.uniforms.soraAutumnGolden = terrainAutumnGolden;
    shader.uniforms.soraGrassColor = { value: grass.map };
    shader.uniforms.soraGrassNormal = { value: grass.normalMap };
    shader.uniforms.soraGrassSurface = { value: grass.roughnessMap };
    shader.uniforms.soraAutumn = { value: autumn };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 terrainBlend;\nvarying vec2 vTerrainBlend;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvTerrainBlend = terrainBlend;');
    // Round twenty-five: the canopy's world position, normal and share (banks only; the hillsides carry no canopy code).
    if (canopied) {
      shader.uniforms.soraCanopy = terrainCanopy;
      shader.uniforms.soraCanopyMap = { value: real ? realCanopyTile(canopy === 'autumn') : canopyTile(canopy === 'autumn') };
      if (bankSoil) shader.uniforms.natureBankSoil = { value: bankSoil };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float terrainCanopy;\nvarying vec4 vSoraCanopy;\nvarying vec3 vSoraCanopyNormal;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvSoraCanopy = vec4((modelMatrix * vec4(transformed, 1.)).xyz, terrainCanopy);\nvSoraCanopyNormal = normalize(mat3(modelMatrix) * objectNormal);');
    }
    if (real) {
      shareRealTerrainUniforms(shader);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${REAL_ROCK_VERTEX_HEADER}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n${REAL_ROCK_VERTEX}`);
    }
    if (autumn > 0) shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSoraWorld;\nattribute float terrainLawn;\nvarying float vTerrainLawn;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSoraWorld = (modelMatrix * vec4(transformed, 1.)).xyz;\nvTerrainLawn = terrainLawn;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vTerrainBlend;
uniform float soraGroundGlare;
uniform sampler2D soraGrassColor;
uniform sampler2D soraGrassNormal;
uniform sampler2D soraGrassSurface;
// Two independently oriented 2 m grass samples break the 15 m moss scan's
// repeated patches. All PBR channels use exactly the same transforms/weights.
const mat2 soraGrassRotationA = mat2(0.3713907, 0.9284767, -0.9284767, 0.3713907);
const mat2 soraGrassRotationB = mat2(-0.8137335, 0.5812382, -0.5812382, -0.8137335);
vec4 soraGrassSample(sampler2D source, vec2 uvA, vec2 uvB) {
  return mix(texture2D(source, uvA), texture2D(source, uvB), vTerrainBlend.y);
}
${autumn > 0 ? AUTUMN_HEADER : ''}${canopied ? (real ? REAL_BANK_HEADER + CANOPY_HEADER.replaceAll(`/ ${CANOPY_TILE}.)`, `/ ${REAL_CANOPY_TILE}.)`) : CANOPY_HEADER) : ''}${real ? REAL_ROCK_HEADER : ''}vec3 soraGrassNormalSample(vec2 uvA, vec2 uvB) {
  vec3 a = texture2D(soraGrassNormal, uvA).xyz * 2.0 - 1.0;
  vec3 b = texture2D(soraGrassNormal, uvB).xyz * 2.0 - 1.0;
  // Row-vector multiplication applies the inverse rotation, keeping each
  // sample's tangent-space relief aligned with its rotated albedo.
  a.xy = a.xy * soraGrassRotationA;
  b.xy = b.xy * soraGrassRotationB;
  return normalize(mix(a, b, vTerrainBlend.y));
}`)
      .replace('#include <map_fragment>', `
vec2 soraGrassUvA = soraGrassRotationA * vMapUv * 7.5 + vec2(17.31, 41.97);
vec2 soraGrassUvB = soraGrassRotationB * vMapUv * 7.5 + vec2(-29.73, 11.23);
vec4 soraTerrainSurface = mix(texture2D(roughnessMap, vRoughnessMapUv),
  soraGrassSample(soraGrassSurface, soraGrassUvA, soraGrassUvB), vTerrainBlend.x);
${THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )',
  'mix(texture2D(map, vMapUv), soraGrassSample(soraGrassColor, soraGrassUvA, soraGrassUvB), vTerrainBlend.x)')}${autumn > 0 && real ? REAL_FLOOR_BEFORE : ''}${autumn > 0 ? AUTUMN_LITTER : ''}${autumn > 0 && real ? REAL_FLOOR_AFTER : ''}${real ? REAL_ROCK_FRAGMENT : ''}${canopied ? real ? REAL_CANOPY_FRAGMENT : canopyFragment() : ''}${real && canopied ? REAL_ROCK_UNDER_CANOPY : ''}`)
      .replace('#include <roughnessmap_fragment>', THREE.ShaderChunk.roughnessmap_fragment
        .replace('texture2D( roughnessMap, vRoughnessMapUv )', 'soraTerrainSurface'))
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps
        .replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
          'vec3 mapN = normalize(mix(texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0, soraGrassNormalSample(soraGrassUvA, soraGrassUvB), vTerrainBlend.x));')
        + (real ? REAL_ROCK_NORMAL : '') + (real && canopied ? REAL_CANOPY_NORMAL : ''))
      .replace('#include <aomap_fragment>', THREE.ShaderChunk.aomap_fragment
        .replace('texture2D( aoMap, vAoMapUv ).r', 'soraTerrainSurface.r'))
      // Grass, moss and soil mirror nothing (terrainGroundGlare).
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular *= soraGroundGlare; reflectedLight.indirectSpecular *= soraGroundGlare;');
    // Round 26: the real picture's leaf carpet at true size (real/nature-terrain.ts).
    if (autumn > 0 && real) shader.fragmentShader = realLeafCarpet(shader.fragmentShader);
  };
  return material;
}

/** Continuous rural banks outside the existing 18 m clearance. Shared indexed
 * vertices and surface-derived normals avoid flat triangle/band shading.
 * Ground scans retain their measured 2/15 m scale, with independent orientations
 * and continuous world-space blending to suppress repeating texture rows.
 * Native road geometry, car motion, and collision widths are never modified.
 */
/** `skip(p, side)` leaves a side flat at a progress (a harbour, a river gorge); the flat route ribbon shows there.
 * `canopy` the season of the canopy's crowns beyond the verge (autumn on the autumn city routes' wooded hills). */
export function createTerrain(poses: readonly TerrainPose[], style: number, skip?: (p: number, side: number) => boolean,
  canopy: Exclude<GroundCanopy, 'none'> = 'summer', bank: 'rural' | 'town' = 'rural'): THREE.Group {
  const group = new THREE.Group(); group.name = 'SORA continuous forest banks';
  group.userData.terrainProfile = 'continuous-forest-bank-v1';
  if (style === 3 || poses.length < 2) return group;
  const material = groundMaterial(0, canopy);

  const stationAt = (p: number): TerrainPose => {
    let lo = 0, hi = poses.length - 1;
    const progress = clamp(p, poses[0]!.p, poses.at(-1)!.p);
    while (lo + 1 < hi) { const mid = (lo + hi) >>> 1; if (poses[mid]!.p <= progress) lo = mid; else hi = mid; }
    const a = poses[lo]!, b = poses[hi]!, t = (progress - a.p) / (b.p - a.p || 1);
    return { p: progress, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t,
      z: a.z + (b.z - a.z) * t, width: a.width + (b.width - a.width) * t,
      heading: a.heading + (b.heading - a.heading) * t };
  };
  const positionAt = (p: number, distance: number, side: number, out: THREE.Vector3): THREE.Vector3 => {
    const pose = stationAt(p), lateral = side * (pose.width + distance);
    // Town forest plots end between streets. Keep the root bed through the
    // last row of trees (53 m), then turn the bank down into the city floor.
    // A full rural flank crosses the next bend at Iimoriyama at roof height.
    const fall = bank === 'town' ? THREE.MathUtils.smoothstep(distance, 53, 72) : 0;
    return out.set(pose.x + Math.cos(pose.heading) * lateral,
      pose.y + THREE.MathUtils.lerp(terrainHeightAt(distance, pose.p, side), -4, fall), pose.z - Math.sin(pose.heading) * lateral);
  };
  const columns: number[] = [];
  for (let band = 0; band < CLEARANCES.length - 1; band++) {
    const begin = CLEARANCES[band]!, length = SEGMENTS[band]!;
    if (bank === 'town' && begin === 48) {
      columns.push(48, 51, 53, 55, 58, 61, 64, 67, 70);
      break;
    }
    const count = Math.ceil(length / [1.5, 2, 4, 7][band]!);
    for (let i = 0; i < count; i++) columns.push(begin + length * i / count);
  }
  columns.push(bank === 'town' ? 72 : CLEARANCES.at(-1)!);
  const stations: number[] = [];
  for (let i = 0; i < poses.length - 1; i++) {
    const a = poses[i]!, b = poses[i + 1]!, count = Math.max(1, Math.ceil((b.p - a.p) / 2.5));
    for (let j = 0; j < count; j++) stations.push(a.p + (b.p - a.p) * j / count);
  }
  stations.push(poses.at(-1)!.p);
  const position = new THREE.Vector3(), before = new THREE.Vector3(), after = new THREE.Vector3();
  const along = new THREE.Vector3(), outward = new THREE.Vector3(), normal = new THREE.Vector3();
  const epsilon = 0.04;
  let start = 0;
  while (start < stations.length - 1) {
    let end = start + 1;
    while (end < stations.length - 1 && stations[end]! - stations[start]! < 160) end++;
    for (const side of [-1, 1]) {
      if (bank === 'town' && skip && stations.slice(start, end + 1).every(p => skip(p, side))) continue;
      const positions: number[] = [], normals: number[] = [], uvs: number[] = [], colors: number[] = [], blends: number[] = [], indices: number[] = [];
      const canopy: number[] = [];
      for (let row = start; row <= end; row++) for (const distance of columns) {
        const p = stations[row]!;
        positionAt(p, distance, side, position); positions.push(position.x, position.y, position.z);
        positionAt(p - epsilon, distance, side, before); positionAt(p + epsilon, distance, side, after); along.subVectors(after, before);
        positionAt(p, distance - epsilon, side, before); positionAt(p, distance + epsilon, side, after); outward.subVectors(after, before);
        normal.crossVectors(along, outward).multiplyScalar(side).normalize();
        normals.push(normal.x, normal.y, normal.z);
        // Rotate the measured 15 m scan away from the longitudinal road grid.
        const u = (position.x * 0.9323 + position.z * 0.3616) / 15;
        const v = (-position.x * 0.3616 + position.z * 0.9323) / 15;
        uvs.push(u, v);
        const broad = noise(position.x * 0.055, position.z * 0.055);
        const local = noise(position.x * 0.19 + 63, position.z * 0.19 - 19);
        const shade = 0.8 + broad * 0.14 + local * 0.08;
        colors.push(shade * (style === 2 ? 1.015 : 1), shade, shade * 0.97);
        blends.push(0.25 + noise(position.x * 0.12 - 83, position.z * 0.12 + 27) * 0.35,
          0.12 + noise(position.x * 0.25 + 17, position.z * 0.25 - 91) * 0.76);
        canopy.push(terrainCanopyAt(distance));
      }
      for (let row = 0; row < end - start; row++) for (let column = 0; column < columns.length - 1; column++) {
        if (skip?.(stations[start + row]!, side) || skip?.(stations[start + row + 1]!, side)) continue;
        const a = row * columns.length + column, b = a + 1, c = a + columns.length, d = c + 1;
        indices.push(...(side > 0 ? [a, c, b, b, c, d] : [a, b, c, b, d, c]));
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geometry.setAttribute('terrainBlend', new THREE.Float32BufferAttribute(blends, 2));
      geometry.setAttribute('terrainCanopy', new THREE.Float32BufferAttribute(canopy, 1));
      geometry.setIndex(indices); geometry.computeBoundingBox(); geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.name = `Forest bank ${side < 0 ? 'left' : 'right'} ${stations[start]!.toFixed(1)}`;
      mesh.receiveShadow = true;
      mesh.userData.terrainSide = side; mesh.userData.stationStart = stations[start]; mesh.userData.stationEnd = stations[end];
      group.add(mesh);
    }
    start = end;
  }
  return group;
}

/** A road station on a switchback hillside. */
interface SlopeStation {
  readonly x: number; readonly y: number; readonly z: number; readonly width: number; readonly p: number; readonly heading: number; readonly index: number;
}
/** The side of the road a point lies on as seen from a road pose (-1 left, 1 right), as the period city decides it
 * (period-city/layout.ts periodCityRouteFrame). */
export function roadSide(x: number, z: number, at: { readonly x: number; readonly z: number; readonly heading: number }): -1 | 1 {
  return (x - at.x) * Math.cos(at.heading) - (z - at.z) * Math.sin(at.heading) < 0 ? -1 : 1;
}
export interface SlopeTerrain {
  readonly group: THREE.Group;
  /** Absolute ground height at a world point (NaN beyond the hillside's reach). */
  heightAt(x: number, z: number): number;
  /** Whether a point stays `margin` metres clear of every part of the road more than 30 m from `p`. */
  clearOfOtherLegs(x: number, z: number, p: number, margin: number): boolean;
}

/**
 * One continuous hillside for a mountain road that folds back on itself, such
 * as Irohazaka's stacked hairpins. Arcade banks rise beside each leg and would
 * roof over the legs above and below; here the ground everywhere is
 * interpolated from all nearby road stations, so each leg sits just above its
 * own cut and the slope runs on between them. `dips` sink the ground into the
 * gorges under bridges. `lawn(p, side)` marks the open lawns beside the road
 * (Wakakusa-yama's summit), which an autumn hillside grows as straw-coloured
 * grass rather than leaf litter; the nearest road station decides. Presentation only.
 */
export function createSlopeTerrain(poses: readonly TerrainPose[], dips: readonly ((x: number, z: number, height: number) => number)[] = [],
  keep?: (p: number) => boolean, autumn = 0, lawn?: (p: number, side: -1 | 1) => boolean): SlopeTerrain {
  const group = new THREE.Group(); group.name = 'SORA switchback hillside';
  const cellSize = 25, reach = 130, influence = reach + 20, step = 6, stations: SlopeStation[] = [];
  const cells = new Map<string, { x: number; z: number; stations: SlopeStation[] }>();
  let last = -Infinity;
  for (const pose of poses) if (pose.p - last >= 5) {
    last = pose.p; const station = { x: pose.x, y: pose.y, z: pose.z, width: pose.width, p: pose.p, heading: pose.heading, index: stations.length };
    stations.push(station);
    const x = Math.floor(pose.x / cellSize), z = Math.floor(pose.z / cellSize), key = `${x},${z}`;
    let cell = cells.get(key);
    if (!cell) { cell = { x, z, stations: [] }; cells.set(key, cell); }
    cell.stations.push(station);
  }
  // Index the finite support of each station's interpolation kernel. Every point in a cell can now sample its
  // candidates directly. Keep the original x-cell, z-cell, road order for sums and equidistant stations.
  const byCell = [...cells.values()].sort((a, b) => a.x - b.x || a.z - b.z);
  // Scenery asks for clearances of up to 9 m. Its 20 m search radius plus that margin
  // intersects at most two 25 m cells on either side, much less than the hillside kernel.
  const clearanceReach = 30, clearanceSpan = Math.ceil(clearanceReach / cellSize);
  type Neighborhood = { hillside: SlopeStation[][]; clearance: SlopeStation[][]; nearest?: SlopeStation[] };
  const influenceGrid = new Map<number, Map<number, Neighborhood>>();
  const span = Math.ceil(influence / cellSize);
  for (const cell of byCell) {
    for (let ix = cell.x - span; ix <= cell.x + span; ix++) {
      let column = influenceGrid.get(ix);
      if (!column) { column = new Map(); influenceGrid.set(ix, column); }
      for (let iz = cell.z - span; iz <= cell.z + span; iz++) {
        let bucket = column.get(iz);
        if (!bucket) { bucket = { hillside: [], clearance: [] }; column.set(iz, bucket); }
        bucket.hillside.push(cell.stations);
        if (Math.abs(ix - cell.x) <= clearanceSpan && Math.abs(iz - cell.z) <= clearanceSpan) bucket.clearance.push(cell.stations);
      }
    }
  }
  // From the cell centre to any query in the cell, each station's distance changes by at most
  // the half-diagonal r. If one station is D from the centre, only stations within D + 2r
  // can win a nearest query. Only those within reach + r can participate in the hillside mask.
  if (keep) for (const [ix, column] of influenceGrid) for (const [iz, bucket] of column) {
    const x = (ix + .5) * cellSize, z = (iz + .5) * cellSize;
    // Round the bound outwards, including the precision of the world-space cell centre.
    const radius = cellSize * Math.SQRT1_2 + 4 * Number.EPSILON * (Math.abs(x) + Math.abs(z) + influence);
    let upperSquared = Infinity;
    for (const source of bucket.hillside) {
      const s = source[0]!, dx = x - s.x, dz = z - s.z;
      upperSquared = Math.min(upperSquared, dx * dx + dz * dz);
    }
    const bound = Math.min(reach + radius, Math.sqrt(upperSquared) + 2 * radius);
    bucket.nearest = [];
    for (const source of bucket.hillside) for (const station of source) {
      const dx = x - station.x, dz = z - station.z;
      if (dx * dx + dz * dz <= bound * bound) bucket.nearest.push(station);
    }
  }
  const empty: readonly SlopeStation[][] = [];
  const cellAt = (x: number, z: number) => influenceGrid.get(Math.floor(x / cellSize))?.get(Math.floor(z / cellSize));
  /** The road under a point near station `s`: its height and half-width at the point's projection onto the leg on
   * either side of the station, and the distance to it. Stations stand 5 m apart, so on a 10% grade the nearest
   * station's own height is up to a quarter metre off the asphalt beside it, enough to lift the ground through it. */
  const roadNear = (x: number, z: number, s: SlopeStation, distance: number) => {
    let best = { distance, y: s.y, width: s.width };
    for (const other of [stations[s.index - 1], stations[s.index + 1]]) {
      if (!other) continue;
      const dx = other.x - s.x, dz = other.z - s.z, t = THREE.MathUtils.clamp(((x - s.x) * dx + (z - s.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const d = Math.hypot(x - s.x - dx * t, z - s.z - dz * t);
      if (d < best.distance) best = { distance: d, y: s.y + (other.y - s.y) * t, width: s.width + (other.width - s.width) * t };
    }
    return best;
  };
  /** The ground at a point: its height (NaN beyond the hillside's reach) and the road station nearest it. */
  const ground = (x: number, z: number): { height: number; station: SlopeStation | null } => {
    const cell = cellAt(x, z);
    if (!cell) return { height: NaN, station: null };
    let sum = 0, weight = 0, nearest = Infinity, closest: SlopeStation | null = null;
    if (keep) {
      // Test the mask before calculating the inverse-distance blend on excluded stretches.
      for (const station of cell.nearest!) {
        const dx = x - station.x, dz = z - station.z;
        if (Math.abs(dx) > nearest || Math.abs(dz) > nearest) continue;
        const distance = Math.hypot(dx, dz);
        if (distance < nearest) { nearest = distance; closest = station; }
      }
      if (!closest || nearest > reach || !keep(closest.p)) return { height: NaN, station: null };
    }
    for (const bucket of cell.hillside) for (const station of bucket) {
      const distance = Math.hypot(x - station.x, z - station.z);
      if (distance > influence) continue;
      const w = 1 / (distance * distance + 16) ** 1.5; sum += w * station.y; weight += w;
      if (distance < nearest) { nearest = distance; closest = station; }
    }
    if (!weight || !closest || nearest > reach) return { height: NaN, station: null };
    const road = roadNear(x, z, closest, nearest), nearestY = road.y, edge = road.width;
    nearest = road.distance;
    // Within a leg's own width the ground sits just under its asphalt; beyond,
    // the interpolated slope takes over with a little relief.
    const away = THREE.MathUtils.smoothstep(nearest - edge, 1, 9);
    let height = THREE.MathUtils.lerp(nearestY - .12, sum / weight, away);
    height += (noise(x * .045, z * .045) - .5) * 3 * away + (noise(x * .17 + 31, z * .17 - 7) - .5) * .8 * away;
    for (const dip of dips) height = dip(x, z, height);
    return { height: height + GROUND_OFFSET, station: closest };
  };
  const heightAt = (x: number, z: number): number => ground(x, z).height;
  const clearOfOtherLegs = (x: number, z: number, p: number, margin: number) => {
    const radius = 20 + margin;
    const cell = cellAt(x, z);
    const buckets = radius <= clearanceReach ? cell?.clearance : radius <= influence ? cell?.hillside : [stations];
    for (const bucket of buckets ?? empty) for (const station of bucket) {
      const dx = x - station.x, dz = z - station.z;
      const width = station.width + margin;
      if (Math.abs(dx) >= width || Math.abs(dz) >= width || !(Math.abs(station.p - p) > 30)) continue;
      const distance = Math.hypot(dx, dz);
      if (distance <= radius && distance < width) return false;
    }
    return true;
  };
  const material = groundMaterial(autumn);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const station of stations) {
    minX = Math.min(minX, station.x); maxX = Math.max(maxX, station.x); minZ = Math.min(minZ, station.z); maxZ = Math.max(maxZ, station.z);
  }
  const tile = 32, columns = Math.ceil((maxX - minX + 2 * reach) / step), rows = Math.ceil((maxZ - minZ + 2 * reach) / step);
  const x0 = minX - reach, z0 = minZ - reach;
  const cut = slopeCut(poses, x0, z0, step, rows);
  for (let ti = 0; ti < columns; ti += tile) for (let tj = 0; tj < rows; tj += tile) {
    const width = Math.min(tile, columns - ti) + 1, depth = Math.min(tile, rows - tj) + 1;
    const heights = new Float32Array(width * depth), lawns = new Float32Array(width * depth);
    let any = false;
    for (let i = 0; i < width; i++) for (let j = 0; j < depth; j++) {
      const x = x0 + (ti + i) * step, z = z0 + (tj + j) * step, { height, station } = ground(x, z);
      heights[i * depth + j] = height; any ||= Number.isFinite(height);
      if (lawn && station && lawn(station.p, roadSide(x, z, station))) lawns[i * depth + j] = 1;
    }
    if (!any) continue;
    const { indices, extra } = cut(ti, tj, width, depth, heights, lawns);
    if (!indices.length) continue;
    const count = heights.length + extra.length;
    const positions = new THREE.Float32BufferAttribute(count * 3, 3), normals = new THREE.Float32BufferAttribute(count * 3, 3);
    const uvs = new THREE.Float32BufferAttribute(count * 2, 2), colors = new THREE.Float32BufferAttribute(count * 3, 3);
    const blends = new THREE.Float32BufferAttribute(count * 2, 2), normal = new THREE.Vector3();
    const grass = new THREE.Float32BufferAttribute(count, 1);
    const vertex = (k: number, x: number, y: number, z: number, lawn: number) => {
      positions.setXYZ(k, x, y, z); grass.setX(k, lawn);
      uvs.setXY(k, (x * .9323 + z * .3616) / 15, (-x * .3616 + z * .9323) / 15);
      const shade = .8 + noise(x * .055, z * .055) * .14 + noise(x * .19 + 63, z * .19 - 19) * .08;
      colors.setXYZ(k, shade * 1.015, shade, shade * .97);
      blends.setXY(k, .25 + noise(x * .12 - 83, z * .12 + 27) * .35, .12 + noise(x * .25 + 17, z * .25 - 91) * .76);
    };
    for (let i = 0; i < width; i++) for (let j = 0; j < depth; j++) {
      const k = i * depth + j, x = x0 + (ti + i) * step, z = z0 + (tj + j) * step, h = heights[k]!;
      vertex(k, x, Number.isFinite(h) ? h : 0, z, lawns[k]!);
      if (extra.length) continue;
      const left = heights[Math.max(0, i - 1) * depth + j]!, right = heights[Math.min(width - 1, i + 1) * depth + j]!;
      const down = heights[i * depth + Math.max(0, j - 1)]!, up = heights[i * depth + Math.min(depth - 1, j + 1)]!;
      normal.set((Number.isFinite(left) ? left : h) - (Number.isFinite(right) ? right : h), 2 * step,
        (Number.isFinite(down) ? down : h) - (Number.isFinite(up) ? up : h)).normalize();
      normals.setXYZ(k, normal.x, normal.y, normal.z);
    }
    extra.forEach(({ x, y, z, lawn }, i) => vertex(heights.length + i, x, y, z, lawn));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', positions); geometry.setAttribute('normal', normals); geometry.setAttribute('uv', uvs);
    geometry.setAttribute('color', colors); geometry.setAttribute('terrainBlend', blends);
    geometry.setAttribute('terrainLawn', grass);
    geometry.setIndex(indices);
    if (extra.length) geometry.computeVertexNormals();
    geometry.computeBoundingBox(); geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material); mesh.name = `Switchback hillside ${ti},${tj}`; mesh.receiveShadow = true;
    group.add(mesh);
  }
  return { group, heightAt, clearOfOtherLegs };
}
