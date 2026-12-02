import * as THREE from 'three';
import { ManagedTextureLoader } from '../asset-texture-loader';
import { hashInts, poseAt, seeded, type PeriodCityLayout, type PeriodDistrict, type PeriodLocals, type PeriodSide } from './layout';
import { cityNight } from './materials';
import { streetCrossings } from './street';
import { SPRITE_CELL, SPRITE_COLUMNS, SPRITE_LADDER_ROWS, SPRITE_LAYOUT, SPRITE_PIXELS_PER_METRE, SPRITE_ROWS, ladderRow, spriteLadder, spriteRow } from './street-sprites';

/**
 * People on the 1986 streets as pixel-art sprites (street-sprites.ts):
 * salarymen, office ladies, police officers (some signalling traffic at the
 * crossings), schoolgirls and sukeban, gakuran schoolboys, bosozoku gangs
 * lounging by their bikes, SORA's crew and fans (cheering with SORA's flag at
 * the start), shoppers, obaachan, yukata strollers in the onsen town, school
 * trips in Nikko, dock workers on the quay, cyclists on mamachari and stray
 * cats; and each route's locals: maiko in Gion, deer in Nara Park, monkeys on
 * the Irohazaka guard rails. Each sprite turns to the camera and shows its front, back or side
 * (mirrored for the other side) for the way it faces, walking, cheering and
 * pedalling on the render clock, with a soft shadow at its feet.
 * Presentation only: deterministic per course position and the clock.
 */
const CAPACITY = 640;
/** Spacing of the candidate spots along each side, and how far around the player they live. */
const STATION = 6, BEHIND = 40, AHEAD = 230;
/** One cyclist per this many metres of each pavement, riding either way. */
const RIDE = 55;
const RIDER_BASE_SPEED = 3.4, RIDER_SPEED_RANGE = 1.8;
/** The pavement (infrastructure.ts): its top from 0.31 m to 1.6 m beyond the road edge, the guard rail at 0.6 m. */
const PAVEMENT = { top: .18, edge: 1.67, ground: -.08 } as const;
/** Fans gather this far either side of the start line. */
const START_CROWD = 130;
/** A sprite cell's height in the world. */
const CELL_HEIGHT = SPRITE_CELL.height / SPRITE_PIXELS_PER_METRE;

/**
 * How the crowd is drawn and cast (round 21). Every field at 0 gives the round-20 picture: the shipped atlas sampled
 * trilinearly, one camera-facing normal, the shipped rows and crowds.
 */
export interface PeopleLook {
  /** 1: draw from the size ladder, one texel of the level nearest the figure's size to each art cell (needs the ladder image). */
  crisp: number;
  /** Ladder levels toward the finer (+) or coarser (-) level than the nearest. */
  levelBias: number;
  /** 1: set each figure's foot on the art grid, so its texels keep to the same cells while it stands still on screen. */
  snap: number;
  /** 0-1: bend the shading normal across a figure (up to about 32 degrees) so a lamp or shop lights its near side; needs `crisp`. */
  shape: number;
  /** 0-1: ink the silhouette's rim in the figure's own darkened colour, where no light catches it. */
  ink: number;
  /** Direct light (irradiance, after the cap) at which a rim texel starts to turn from ink to a lit rim (0: never). */
  rim: number;
  /** The night's ceiling on a figure's direct light (irradiance; it rolls off toward it; 0: none), so a shop front cannot bleach a face. */
  cap: number;
  /** The night's lift of a figure's own colour, toward violet with `crisp` (the round-20 picture has an even 0.1). */
  lift: number;
  /** 1: repainted rows stand in for their shipped rows (needs `crisp`: only the ladder holds them). */
  painted: number;
  /** 1: the round's crowds: more umbrellas on wet nights (standing figures too), shoppers, fuller shopping streets. */
  crowd: number;
}
export const PEOPLE_LOOK_OFF: PeopleLook = { crisp: 0, levelBias: 0, snap: 0, shape: 0, ink: 0, rim: 0, cap: 0, lift: .1, painted: 0, crowd: 0 };
export const PEOPLE_LOOK: PeopleLook = { crisp: 1, levelBias: 0, snap: 1, shape: .8, ink: .7, rim: .45, cap: 2, lift: .3, painted: 1, crowd: 1 };
/** Repainted rows (ladder only) and the shipped rows they stand in for. */
const PAINTED: Readonly<Record<string, string>> = { obaachan: 'obaachan-painted' };

type Cast = readonly (readonly [string, number])[];
interface Crowd { readonly density: number; readonly cast: Cast; readonly cats: number; readonly gangs?: boolean }
/** Who walks each district, how thickly, and how many cats. Kanda's 1980s shopping streets are busiest. */
const CROWDS: Partial<Record<PeriodDistrict, Crowd>> = {
  kanda: { density: .92, cats: .05, gangs: true, cast: [['salaryman', 10], ['trench', 4], ['office-lady', 7], ['schoolgirl', 6], ['sukeban', 1],
    ['schoolboy', 5], ['youth', 4], ['denim', 4], ['housewife', 4], ['obaachan', 2], ['old-man', 2], ['crew', 1], ['fan', 2], ['drunk', 1], ['police', 1]] },
  residential: { density: .4, cats: .14, gangs: true, cast: [['housewife', 6], ['obaachan', 5], ['old-man', 4], ['schoolgirl', 3], ['schoolboy', 3],
    ['salaryman', 3], ['youth', 2], ['denim', 2], ['sukeban', 1], ['drunk', 1]] },
  office: { density: .45, cats: .01, cast: [['salaryman', 12], ['trench', 6], ['office-lady', 8], ['police', 1], ['old-man', 1]] },
  government: { density: .18, cats: 0, cast: [['salaryman', 8], ['trench', 4], ['office-lady', 3], ['police', 3]] },
  onsen: { density: .6, cats: .1, cast: [['yukata-woman', 6], ['yukata-man', 6], ['tourist', 4], ['obaachan', 2], ['old-man', 2], ['housewife', 1]] },
  nikko: { density: .5, cats: .08, cast: [['tourist', 6], ['schoolgirl', 4], ['schoolboy', 4], ['obaachan', 2], ['old-man', 2], ['yukata-woman', 1]] },
  town: { density: .45, cats: .1, cast: [['salaryman', 4], ['obaachan', 4], ['schoolgirl', 4], ['schoolboy', 4], ['old-man', 3], ['office-lady', 2], ['tourist', 2]] },
  harbour: { density: .16, cats: .08, gangs: true, cast: [['dock', 8], ['salaryman', 2], ['denim', 2], ['youth', 1]] },
  moat: { density: .16, cats: .02, cast: [['salaryman', 3], ['office-lady', 2], ['youth', 2], ['denim', 2], ['old-man', 2], ['tourist', 1]] },
  park: { density: .14, cats: .06, cast: [['old-man', 3], ['obaachan', 2], ['housewife', 2], ['youth', 2], ['schoolgirl', 1], ['denim', 1]] },
  shrine: { density: .2, cats: .12, cast: [['tourist', 3], ['obaachan', 3], ['old-man', 2], ['schoolgirl', 1], ['yukata-woman', 1]] },
  temple: { density: .18, cats: .14, cast: [['tourist', 3], ['obaachan', 3], ['old-man', 2], ['schoolgirl', 2]] },
  pond: { density: .12, cats: .1, cast: [['tourist', 3], ['obaachan', 2], ['old-man', 2]] },
};
const FANS: Cast = [['fan', 5], ['crew', 3], ['youth', 2], ['denim', 2], ['schoolgirl', 2], ['schoolboy', 1]];
/** Friends who walk together. */
const COMPANIONS: Readonly<Record<string, readonly string[]>> = {
  schoolgirl: ['schoolgirl', 'schoolgirl', 'sukeban'], schoolboy: ['schoolboy', 'schoolgirl'], youth: ['denim', 'youth'], denim: ['youth'],
  'yukata-woman': ['yukata-man', 'yukata-woman'], tourist: ['tourist', 'obaachan', 'old-man'], 'office-lady': ['office-lady', 'salaryman'],
  salaryman: ['salaryman', 'trench', 'office-lady'], maiko: ['maiko'], shopper: ['shopper', 'office-lady', 'housewife'],
};
const CATS = ['calico', 'orange-tabby', 'black-cat'] as const;
/** Walkers who open an umbrella when the road is wet, and how wet (0-1) it must be. */
const UMBRELLAS: Readonly<Record<string, string>> = { salaryman: 'umbrella-salaryman', trench: 'umbrella-salaryman', 'office-lady': 'umbrella-woman',
  housewife: 'umbrella-woman', maiko: 'umbrella-maiko' };
const UMBRELLA_WETNESS = .7;
/** The round-21 crowd's umbrellas (ladder rows): everyone keeps their own clothes under one, and schoolchildren, youths and the old open theirs too. */
const UMBRELLAS_R21: Readonly<Record<string, string>> = { ...UMBRELLAS, trench: 'umbrella-trench', 'office-lady': 'umbrella-office-lady',
  housewife: 'umbrella-housewife', shopper: 'umbrella-woman', schoolgirl: 'umbrella-schoolgirl', schoolboy: 'umbrella-schoolboy', youth: 'umbrella-youth',
  denim: 'umbrella-denim', obaachan: 'umbrella-obaachan', 'old-man': 'umbrella-old-man' };
/** The round-21 crowd: shoppers among each shopping street's walkers (their share), and how much fuller its pavements are. */
const SHOPPING: Partial<Record<PeriodDistrict, { readonly shoppers: number; readonly fuller: number }>> = {
  kanda: { shoppers: .09, fuller: .8 }, town: { shoppers: .06, fuller: .6 }, onsen: { shoppers: .03, fuller: .6 }, nikko: { shoppers: .03, fuller: .5 },
  residential: { shoppers: .04, fuller: .15 }, office: { shoppers: 0, fuller: .2 },
};
const GANG = ['bosozoku', 'bosozoku-black'] as const;
const CYCLED: ReadonlySet<PeriodDistrict> = new Set(['kanda', 'residential', 'office', 'onsen', 'nikko']);
/** Walker actions (the shader's spriteA.z): standing, walking, a drunk's sway; cats sit, walk or curl up (a monkey eats);
 * deer also graze, bow and lie down. */
const ACT = { stand: 0, walk: 1, sway: 2, sit: 0, prowl: 1, curl: 2, graze: 2, bow: 3, lie: 4 } as const;
/** The guard rail (world.ts): 0.6 m beyond the road edge, its top 0.84 m up, 0.66 m above the pavement's height there. */
const RAIL = { e: .6, lift: .66 } as const;
const DEER_SHADOW = [.32, .75] as const, MONKEY_SHADOW = [.22, .2] as const;

function pick(cast: Cast, random: () => number): string {
  let total = 0; for (const [, w] of cast) total += w;
  let roll = random() * total;
  for (const [name, w] of cast) { roll -= w; if (roll < 0) return name; }
  return cast[0]![0];
}

interface Figure {
  p: number; side: PeriodSide; e: number; row: number; action: number; scale: number;
  /** Where a walker is along its pacing (0-2), and where its animation is in its cycle (0-1). */ phase: number; step: number;
  /** Walkers: +1 or -1 along the road. Everyone else: yaw from the road's heading. */
  facing: number;
  /** Walkers pace `span` metres at `speed`. */ span: number; speed: number;
  /** The same walker under an open umbrella, for wet roads (-1 none). */ wet: number;
  /** Animation cycles per second. */ rate: number;
  /** Ground shadow: half-width and half-length in metres. */ shadow: readonly [number, number];
  /** Metres above the pavement, for a monkey on the guard rail (no shadow). */ lift?: number;
}
interface Rider { p: number; side: PeriodSide; e: number; dir: 1 | -1; speed: number; phase: number; row: number; scale: number }

const mod = (value: number, length: number) => ((value % length) + length) % length;
const riderCache = new WeakMap<PeriodCityLayout, readonly Rider[]>();
/** The course's cyclists, each riding its pavement on from where it started (deterministic per course). */
function ridersOf(layout: PeriodCityLayout): readonly Rider[] {
  const cached = riderCache.get(layout); if (cached) return cached;
  const { course } = layout, start = course.circuit ? 0 : course.poses[0]!.p, end = course.circuit ? course.length : course.poses.at(-1)!.p;
  const list: Rider[] = [];
  for (const side of [-1, 1] as PeriodSide[]) for (let i = 0; start + i * RIDE < end; i++) {
    const random = seeded(hashInts(i, side, 4242));
    if (random() < .25) continue;
    list.push({ p: start + (i + random() * .8) * RIDE, side, e: 1.05 + random() * .3, dir: random() < .5 ? 1 : -1, speed: RIDER_BASE_SPEED + random() * RIDER_SPEED_RANGE,
      phase: random(), row: spriteRow(random() < .55 ? 'rider-housewife' : 'rider-schoolboy'), scale: .95 + random() * .08 });
  }
  riderCache.set(layout, list);
  return list;
}
function riderProgress(rider: Rider, start: number, length: number, time: number): number {
  return start + mod(rider.p - start + rider.dir * rider.speed * time, length);
}
/** Bosozoku gather at least 150 m apart, chunk-independent like the street banners. */
const gangDraw = (k: number) => seeded(hashInts(k, 77))();
function gangStation(k: number): boolean {
  const own = gangDraw(k);
  if (own >= .03) return false;
  for (let j = k - 25; j <= k + 25; j++) if (j !== k && gangDraw(j) < Math.min(.03, own)) return false;
  return true;
}

/** A cast with `name` added as `share` of it. */
function withShare(cast: Cast, name: string, share: number): Cast {
  let total = 0; for (const [, w] of cast) total += w;
  return [...cast, [name, total * share / (1 - share)]];
}

/** Nara's deer or an Irohazaka monkey troop at the 6 m station `k`, from their own random stream so the people stay as they were. */
function animals(local: PeriodLocals, district: PeriodDistrict, k: number, side: PeriodSide): Figure[] {
  const random = seeded(hashInts(k, side, local.kind === 'deer' ? 1300 : 1400));
  if (local.kind === 'maiko' || random() >= local.density) return [];
  const list: Figure[] = [], p = k * STATION, still = { phase: 0, span: 0, speed: 0, rate: 0, wet: -1 };
  if (local.kind === 'deer') {
    // A few deer grazing, lying down, bowing for crackers, standing about or ambling: on the pavement, and back
    // across the grass to the curb in the park, by the ponds and before the temple walls.
    const room = district === 'park' || district === 'pond' || district === 'temple' ? 2.2 : 1.4;
    for (let i = 0, n = 1 + Math.floor(random() * 3); i < n; i++) {
      const row = spriteRow(random() < .3 ? 'deer-stag' : 'deer'), roll = random();
      const deer = { ...still, p: p + random() * STATION, side, e: 1.1 + random() * room, row, step: random(), scale: .92 + random() * .12, shadow: DEER_SHADOW };
      list.push(roll < .3 ? { ...deer, action: ACT.walk, facing: random() < .5 ? 1 : -1, phase: random() * 2, span: 2 + random() * 5, speed: .55, rate: 1.1 }
        : { ...deer, action: roll < .58 ? ACT.graze : roll < .8 ? ACT.lie : roll < .9 ? ACT.bow : ACT.stand, facing: random() * Math.PI * 2, rate: .45 });
    }
    return list;
  }
  // A troop: some perch on the guard rail watching the traffic, the rest sit, eat or amble on the verge behind it.
  for (let i = 0, n = 2 + Math.floor(random() * 4); i < n; i++) {
    const row = spriteRow(random() < .35 ? 'monkey-mother' : 'monkey'), perch = random() < .45, roll = random();
    const monkey = { ...still, p: p + random() * STATION, side, e: perch ? RAIL.e : 1.9 + random() * .7, lift: perch ? RAIL.lift : 0, row,
      step: random(), scale: .9 + random() * .15, shadow: MONKEY_SHADOW };
    list.push(roll < .25 ? { ...monkey, action: ACT.prowl, facing: random() < .5 ? 1 : -1, phase: random() * 2, span: 2 + random() * 4, speed: .5, rate: 1.2 }
      : { ...monkey, action: roll < .7 ? ACT.sit : ACT.curl, facing: perch ? -side * Math.PI / 2 + (random() - .5) * 2 : random() * Math.PI * 2 });
  }
  return list;
}

/** A soft round shadow for the sprites' feet. */
function shadowTexture(): THREE.DataTexture {
  const size = 32, data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot((x + .5) / size * 2 - 1, (y + .5) / size * 2 - 1);
    data[(y * size + x) * 4 + 3] = Math.round(Math.max(0, 1 - r * r) ** 1.4 * 255);
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.needsUpdate = true; texture.name = 'SORA crowd shadow';
  return texture;
}

/** Keep a single pending GPU upload, including any changes made since the last draw. */
function uploadInstances(attribute: THREE.InstancedBufferAttribute, first: number, end: number): void {
  const start = first * attribute.itemSize, limit = end * attribute.itemSize;
  const pending = attribute.updateRanges[0];
  if (pending) {
    const pastEnd = Math.max(pending.start + pending.count, limit);
    pending.start = Math.min(pending.start, start);
    pending.count = pastEnd - pending.start;
  } else attribute.addUpdateRange(start, limit - start);
  attribute.needsUpdate = true;
}

/** The sprite crowd for a course; `update` re-places it around the player each frame. */
export class PeriodPeople {
  readonly mesh: THREE.InstancedMesh;
  readonly shadows: THREE.InstancedMesh;
  private readonly cellA: THREE.InstancedBufferAttribute;
  private readonly cellB: THREE.InstancedBufferAttribute;
  private readonly time = { value: 0 };
  /** The look, as the shader reads it: (crisp, level bias, snap, shape) and (ink, rim, cap, lift). */
  private look: PeopleLook;
  private readonly lookA = { value: new THREE.Vector4() };
  private readonly lookB = { value: new THREE.Vector4() };
  /** Scene pixels to an art cell (0: no art grid), and the render target's size. */
  private readonly art = { value: new THREE.Vector3(0, 1, 1) };
  private readonly bufferSize = new THREE.Vector2();
  private readonly atlas: THREE.Texture;
  private atlasReady: Promise<void> | null = null;
  private readonly ladder = new THREE.Texture();
  private ladderReady: Promise<void> | null = null;
  /** Set when the ladder cannot be drawn (it failed to load, or is taller than the GPU's textures): the look stays on the atlas. */
  private ladderFailed = false;
  /** The renderer's MAX_TEXTURE_SIZE (world.ts sets it): a taller ladder would be rescaled by three.js and its palette indices lost. */
  maxTextureSize = Infinity;
  private readonly cache = new Map<number, Figure[]>();
  private layout: PeriodCityLayout | null = null;
  private firstStation = 0;
  private figureCount = 0;
  private readonly nearbyRiders: Rider[] = [];
  private riderWindowProgress = Infinity;
  private riderWindowTime = 0;
  private readonly matrix = new THREE.Matrix4();
  private readonly position = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private readonly scale = new THREE.Vector3();
  private readonly axis = new THREE.Vector3(0, 1, 0);
  private readonly identity = new THREE.Quaternion();
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly paintedRows: readonly (number | undefined)[] = SPRITE_LADDER_ROWS.map(row => PAINTED[row.name] === undefined ? undefined : ladderRow(PAINTED[row.name]!));

  /**
   * `atlasUrl`: the street-people sprite atlas (public/assets/sprites/street-people.png); `ladderUrl`: its size ladder
   * (public/assets/r21/people/street-people-ladder-v1.png, scripts/build-street-sprites-r21.ts). With a ladder the
   * round's look is on and the atlas loads only if `configure` turns `crisp` off.
   */
  constructor(private readonly atlasUrl?: string, ladderUrl?: string) {
    const browser = typeof document !== 'undefined';
    this.look = ladderUrl ? { ...PEOPLE_LOOK } : { ...PEOPLE_LOOK_OFF, crowd: PEOPLE_LOOK.crowd };
    this.atlas = new THREE.Texture();
    this.atlas.colorSpace = THREE.SRGBColorSpace; this.atlas.magFilter = THREE.NearestFilter; this.atlas.minFilter = THREE.LinearMipmapLinearFilter;
    this.atlas.name = 'SORA street people';
    if (!ladderUrl) void this.loadAtlas();
    // One byte to a texel: the palette index, with the rim's ink bit (street-sprites.ts).
    const ladder = this.ladder;
    ladder.format = THREE.RedFormat; ladder.type = THREE.UnsignedByteType; ladder.colorSpace = THREE.NoColorSpace;
    ladder.magFilter = ladder.minFilter = THREE.NearestFilter; ladder.generateMipmaps = false; ladder.flipY = false; ladder.unpackAlignment = 1;
    ladder.name = 'SORA street people (size ladder)';
    const fail = (why: string, error?: unknown) => {
      console.error(`The street-people size ladder ${why}; drawing from the atlas.`, error ?? '');
      this.ladderFailed = true;
      return this.configure({ crisp: 0, painted: 0 });
    };
    if (ladderUrl && browser) this.ladderReady = new Promise(resolve => new ManagedTextureLoader().load(ladderUrl, texture => {
      const image = texture.image as { width?: number; height?: number } | undefined;
      if (Math.max(image?.width ?? 0, image?.height ?? 0) > this.maxTextureSize) { void fail(`exceeds this GPU's ${this.maxTextureSize}-texel textures`).then(resolve); return; }
      ladder.image = texture.image; ladder.needsUpdate = true; resolve();
    }, undefined, error => { void fail('failed to load', error).then(resolve); }));
    this.syncLook();
    const quad = new THREE.PlaneGeometry(1, 1); quad.translate(0, .5, 0);
    this.cellA = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4);
    this.cellB = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * 4), 4);
    for (const attribute of [this.cellA, this.cellB]) attribute.setUsage(THREE.DynamicDrawUsage);
    quad.setAttribute('spriteA', this.cellA); quad.setAttribute('spriteB', this.cellB);
    const material = new THREE.MeshStandardMaterial({ map: this.atlas, alphaTest: .5, roughness: 1, metalness: 0 });
    material.name = 'period-city-street-sprites';
    // The ladder reaches the shader only as a uniform: list it so the race's warm-up uploads it before GO (shader-warmup.ts).
    material.userData.warmTextures = [ladder];
    const L = SPRITE_LAYOUT, levels = spriteLadder(), glsl = (value: number) => Number.isInteger(value) ? `${value}.` : String(value);
    material.onBeforeCompile = shader => {
      shader.uniforms.spriteTime = this.time; shader.uniforms.spriteNight = cityNight;
      shader.uniforms.spriteLadder = { value: ladder }; shader.uniforms.spriteLook = this.lookA; shader.uniforms.spriteShade = this.lookB;
      shader.uniforms.spriteArt = this.art;
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', /* glsl */ `uniform float spriteTime; uniform vec4 spriteLook; uniform vec3 spriteArt;
attribute vec4 spriteA; attribute vec4 spriteB;
// The ladder: the frame's cell (texel origin and size) at the level chosen for the figure's size on screen; the row,
// +1 or -1 for a mirrored profile, the frame's width in cells and the figure's height in art cells; 1 for a person.
flat out vec4 vSpriteCell; flat out vec4 vSpriteInfo; flat out float vSpritePerson; out vec2 vSpriteUv;
const vec4 SPRITE_LEVELS[${levels.levels.length}] = vec4[${levels.levels.length}](${levels.levels.map(l => `vec4(${glsl(l.x)}, ${glsl(l.y)}, ${glsl(l.cellWidth)}, ${glsl(l.cellHeight)})`).join(', ')});
vec4 spriteFoot = vec4(0.);
// Toward the camera across the ground, from the sprite's foot.
vec2 spriteToCamera() {
  vec3 origin = (modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
  vec2 d = cameraPosition.xz - origin.xz;
  return length(d) > 1e-4 ? normalize(d) : vec2(0., 1.);
}
void main() {`)
        // Lit as if facing the camera and a little skyward, so the sun and the shop lights both reach it.
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ vec2 c = spriteToCamera(); objectNormal = normalize(vec3(c.x, .35, c.y)); }')
        .replace('#include <begin_vertex>', /* glsl */ `#include <begin_vertex>
        {
          vec2 toCam = spriteToCamera(), right = vec2(toCam.y, -toCam.x), facing = vec2(sin(spriteB.x), cos(spriteB.x));
          float front = dot(facing, toCam), across = dot(facing, right);
          float view = front > .707 ? 0. : front < -.707 ? 1. : 2.;
          float t = spriteTime * spriteB.y + spriteA.w, f4 = floor(fract(t) * 4.), f2 = floor(fract(t) * 2.);
          float sheet = spriteA.y, action = spriteA.z, column = 0., wide = 1., profile = view > 1.5 ? 1. : 0.;
          if (sheet < ${L.cheer - .5}) column = action > .5 ? (view < .5 ? 1. : view < 1.5 ? 6. : 11.) + f4 : view < .5 ? 0. : view < 1.5 ? 5. : 10.;
          else if (sheet < ${L.squat - .5}) { column = view < .5 ? f4 * 2. : (view < 1.5 ? 8. : 12.) + f2 * 2.; wide = 2.; }
          else if (sheet < ${L.signal - .5}) column = view < .5 ? 0. : view < 1.5 ? 2. : 1.;
          else if (sheet < ${L.cat - .5}) { column = (view < .5 ? 0. : view < 1.5 ? 4. : 8.) + f2 * 2.; wide = 2.; }
          else if (sheet < ${L.rider - .5}) {
            if (action > 1.5) { column = 7.; profile = 1.; }
            else column = action > .5 ? (view < .5 ? 5. : view < 1.5 ? 6. : 3. + f2) : view < .5 ? 0. : view < 1.5 ? 1. : 2.;
          }
          else if (sheet < ${L.bike - .5}) { if (view > 1.5) { column = f4 * 2.; wide = 2.; } else column = (view < .5 ? 8. : 10.) + f2; }
          else if (sheet < ${L.deer - .5}) { if (view > 1.5) { column = 0.; wide = 2.; } else column = view < .5 ? 2. : 3.; }
          else {
            // Deer graze, bow (dipping and rising again) and lie down side-on; they stand and walk from any side.
            if (action > 1.5) { column = action > 3.5 ? 10. : action > 2.5 ? 8. * f2 : 6.; wide = 2.; profile = 1.; }
            else if (view > 1.5) { column = action > .5 ? 2. + f2 * 2. : 0.; wide = 2.; }
            else column = (view < .5 ? 12. : 14.) + (action > .5 ? f2 : 0.);
          }
          // Sprites face right in profile: mirror them for those facing the viewer's left.
          float mirrored = profile > .5 && across < 0. ? 1. : 0.;
          float u = mirrored > .5 ? 1. - uv.x : uv.x;
          float height = spriteB.z, width = height * wide * ${(SPRITE_CELL.width / SPRITE_CELL.height).toFixed(4)};
          vec3 side = vec3(right.x, 0., right.y);
          transformed = side * position.x * width + vec3(0., position.y * height, 0.);
          if (sheet < .5 && action > 1.5) transformed += side * sin(spriteTime * 1.9 + spriteA.w * 6.283) * .08 * position.y * height;
          vMapUv = vec2((column + u * wide) / ${SPRITE_COLUMNS}., 1. - (spriteA.x + 1. - uv.y) / ${SPRITE_ROWS.length}.);
          // The ladder level whose cell is nearest the figure's height in art cells (scene pixels without an art grid).
          vec4 foot = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.);
          spriteFoot = projectionMatrix * viewMatrix * foot;
          vec4 head = projectionMatrix * viewMatrix * (foot + vec4(0., height, 0., 0.));
          float cells = abs(head.y / head.w - spriteFoot.y / spriteFoot.w) * .5 * spriteArt.z / max(spriteArt.x, 1.);
          int level = 0; float least = 1e9;
          for (int k = 0; k < ${levels.levels.length}; k++) {
            float miss = abs(log2(SPRITE_LEVELS[k].w / max(cells, .001)) - spriteLook.y);
            if (miss < least) { least = miss; level = k; }
          }
          vec4 at = SPRITE_LEVELS[level];
          vSpriteCell = vec4(at.x + column * at.z, at.y + spriteA.x * at.w, at.z * wide, at.w);
          vSpriteInfo = vec4(spriteA.x, mirrored > .5 ? -1. : 1., wide, cells * ${(117 / 144).toFixed(4)});
          vSpritePerson = sheet < ${L.cat - .5} || abs(sheet - ${L.rider}.) < .5 ? 1. : 0.;
          vSpriteUv = vec2(u, 1. - uv.y);
        }`)
        // The foot on the art grid: the figure's texels then fall on the same cells from frame to frame.
        .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
        if (spriteLook.z > .5 && spriteArt.x > 0. && spriteFoot.w > 0.) {
          vec2 pixel = (spriteFoot.xy / spriteFoot.w * .5 + .5) * spriteArt.yz;
          gl_Position.xy += (floor(pixel / spriteArt.x + .5) * spriteArt.x - pixel) / (spriteArt.yz * .5) * gl_Position.w;
        }`);
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', /* glsl */ `uniform float spriteNight; uniform sampler2D spriteLadder; uniform vec4 spriteLook; uniform vec4 spriteShade; uniform vec3 spriteArt;
flat in vec4 vSpriteCell; flat in vec4 vSpriteInfo; flat in float vSpritePerson; in vec2 vSpriteUv;
// The ladder texel's byte: the row's palette index (0 clear) and the rim's ink bit.
int spriteByte(ivec2 texel) { return int(texelFetch(spriteLadder, texel, 0).r * 255. + .5); }
float spriteClear(ivec2 local, ivec2 size, ivec2 origin) {
  return local.x < 0 || local.y < 0 || local.x >= size.x || local.y >= size.y ? 1. : float((spriteByte(origin + local) & 63) == 0);
}
vec3 spriteLinear(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
void main() {
  // Where the fragment sits across its figure (-1 to 1, the viewer's right positive), 1 on the inked rim, and which way is out of the figure there.
  float spriteAcross = 0., spriteRim = 0.; vec2 spriteOut = vec2(0.);`)
        // A sharper mip on far sprites, so faces and clothes stay clear in the distance (refine round 4). From the ladder
        // (round 21): the one texel under the art cell's centre, for every sample of the cell, in its row's palette.
        .replace('#include <map_fragment>', /* glsl */ `if (spriteLook.x < .5) {
${THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'texture2D( map, vMapUv, -1. )')}
} else {
  vec2 at = vSpriteUv;
  if (spriteArt.x > 0.) {
    vec2 toCentre = (floor(gl_FragCoord.xy / spriteArt.x) + .5) * spriteArt.x - gl_FragCoord.xy;
    at += dFdx(vSpriteUv) * toCentre.x + dFdy(vSpriteUv) * toCentre.y;
  }
  at = clamp(at, vec2(0.), vec2(.99999));
  ivec2 size = ivec2(vSpriteCell.zw), origin = ivec2(vSpriteCell.xy), local = ivec2(at * vSpriteCell.zw);
  int byte = spriteByte(origin + local), colour = byte & 63;
  if (colour == 0) discard;
  ivec2 entry = ivec2(${levels.palette.x} + colour * 3, ${levels.palette.y} + int(vSpriteInfo.x + .5));
  diffuseColor = vec4(diffuse * spriteLinear(vec3(texelFetch(spriteLadder, entry, 0).r, texelFetch(spriteLadder, entry + ivec2(1, 0), 0).r,
    texelFetch(spriteLadder, entry + ivec2(2, 0), 0).r)), 1.);
  spriteAcross = clamp((at.x - .5) * vSpriteInfo.z * 4.8, -1., 1.) * vSpriteInfo.y;
  if (byte >= 64) {
    spriteRim = 1.;
    spriteOut = vec2((spriteClear(local + ivec2(1, 0), size, origin) - spriteClear(local - ivec2(1, 0), size, origin)) * vSpriteInfo.y,
      spriteClear(local - ivec2(0, 1), size, origin) - spriteClear(local + ivec2(0, 1), size, origin));
  }
}`)
        // The shading normal bent across the figure (view space: x to the viewer's right), and turned outward on its rim,
        // so the street's own lamps and shop fronts light the near sleeve and cheek and catch the edge.
        .replace('#include <normal_fragment_begin>', /* glsl */ `#include <normal_fragment_begin>
  float spriteShape = spriteLook.x < .5 ? 0. : spriteLook.w * vSpritePerson * smoothstep(9., 26., vSpriteInfo.w);
  if (spriteShape > 0.) {
    normal = normalize(normal + vec3(spriteAcross * .62, 0., 0.) * spriteShape);
    if (spriteRim > .5 && dot(spriteOut, spriteOut) > 0.) normal = normalize(mix(normal, vec3(normalize(spriteOut), .12), .8 * spriteShape));
  }`)
        // At night the shop fronts and signs light the crowd a little.
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * spriteNight * (spriteLook.x < .5 ? vec3(.1) : spriteShade.w * vec3(.92, .86, 1.3));')
        // Ink on the rim where no light catches it (the figure's own colour, darkened toward plum), a lit rim where a
        // lamp does; and a limit on the direct light, so a shop front does not bleach a coat.
        .replace('#include <opaque_fragment>', /* glsl */ `if (spriteLook.x > .5) {
    const vec3 LUMA = vec3(.2126, .7152, .0722);
    float albedo = max(dot(diffuseColor.rgb, LUMA), .001), direct = dot(reflectedLight.directDiffuse, LUMA), lit = direct / albedo * 3.14159;
    // After dark the direct light rolls off toward the cap (by day the sun passes whole): lit sides keep their colour and their shape.
    float cap = spriteShade.z > 0. ? spriteShade.z / max(spriteNight, .05) : 0., kept = cap > 0. && lit > 0. ? cap * (1. - exp(-lit / cap)) : lit;
    if (kept < lit) outgoingLight -= reflectedLight.directDiffuse * (1. - kept / lit);
    if (spriteRim > .5) {
      float catchLight = spriteShade.y > 0. ? smoothstep(spriteShade.y, spriteShade.y * 2.5, kept) : 0.;
      float ink = spriteShade.x * vSpritePerson * smoothstep(12., 34., vSpriteInfo.w);
      outgoingLight = mix(outgoingLight, mix(outgoingLight * vec3(.3, .24, .4), outgoingLight, catchLight), ink);
    }
    // No one is a lamp: after dark a figure stays under the glow stage's emitter threshold (a white glove grew a halo).
    float top = .78 / max(spriteNight, .05), radiance = dot(outgoingLight, LUMA);
    if (spriteShade.z > 0. && radiance > top) outgoingLight *= top / radiance;
  }
#include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => 'period-city-street-sprites-v3';
    this.mesh = new THREE.InstancedMesh(quad, material, CAPACITY);
    this.mesh.name = 'SORA street people (1986 sprites)';
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // The size of whatever is being drawn into, for the figure's height in art cells.
    this.mesh.onBeforeRender = renderer => {
      const target = renderer.getRenderTarget();
      if (target) this.art.value.set(this.art.value.x, target.width, target.height);
      else { renderer.getDrawingBufferSize(this.bufferSize); this.art.value.set(this.art.value.x, this.bufferSize.x, this.bufferSize.y); }
    };
    const ground = new THREE.PlaneGeometry(2, 2); ground.rotateX(-Math.PI / 2);
    const shade = new THREE.MeshBasicMaterial({ map: shadowTexture(), color: 0x000000, transparent: true, opacity: .38, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
    shade.name = 'period-city-street-sprite-shadows';
    this.shadows = new THREE.InstancedMesh(ground, shade, CAPACITY);
    this.shadows.name = 'SORA street people shadows';
    this.shadows.count = 0; this.shadows.frustumCulled = false;
    this.shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  }

  /** The shipped atlas, fetched the first time it is needed (the ladder replaces it while `crisp` is on). */
  private loadAtlas(): Promise<void> {
    if (!this.atlasUrl || typeof document === 'undefined') return Promise.resolve();
    return this.atlasReady ??= new Promise(resolve => new ManagedTextureLoader().load(this.atlasUrl!, texture => {
      this.atlas.image = texture.image; this.atlas.needsUpdate = true; resolve();
    }, undefined, () => resolve()));
  }

  private syncLook(): void {
    const look = this.look;
    this.lookA.value.set(look.crisp, look.levelBias, look.snap, look.shape);
    this.lookB.value.set(look.ink, look.rim, look.cap, look.lift);
  }

  /** The look in use. */
  options(): PeopleLook { return { ...this.look }; }

  /** Settles once the image the look draws from has loaded or failed (the race waits for it before warming up). */
  ready(): Promise<void> { return this.look.crisp < .5 ? this.loadAtlas() : this.ladderReady ?? Promise.resolve(); }

  /** Change the look live; resolves once the image the new look draws from has loaded. PEOPLE_LOOK_OFF is the round-20 picture. */
  configure(look: Partial<PeopleLook>): Promise<void> {
    const before = this.look;
    this.look = { ...before, ...look };
    if (this.ladderFailed) { this.look.crisp = 0; this.look.painted = 0; }
    this.syncLook();
    // Rows and umbrellas follow the look: every figure is written again, and a new crowd is cast.
    if (this.look.crowd !== before.crowd) this.cache.clear();
    this.figureCount = 0; this.riderWindowProgress = Infinity;
    return (this.look.crisp < .5 ? this.loadAtlas() : this.ladderReady ?? Promise.resolve());
  }

  /** Scene pixels to an art cell while the pixel-art pass draws the race (0 otherwise): sprites then sample by art cell. */
  setArtCell(pixels: number): void { this.art.value.x = Math.max(0, pixels); }

  /** The row to draw `row` from: its repainted row with the ladder; without it, a ladder-only row falls back to `plain`. */
  private rowFor(row: number, plain: number): number {
    if (this.look.crisp < .5) return row < SPRITE_ROWS.length ? row : plain < SPRITE_ROWS.length ? plain : spriteRow('housewife');
    return this.look.painted >= .5 ? this.paintedRows[row] ?? row : row;
  }

  clear(): void {
    this.cache.clear(); this.layout = null; this.figureCount = 0;
    this.nearbyRiders.length = 0; this.riderWindowProgress = Infinity;
    this.mesh.count = this.shadows.count = 0;
  }

  /** A rider outside the padded window cannot reach the view until car and rider combined have covered the padding. */
  private ridersNear(layout: PeriodCityLayout, progress: number, time: number, start: number, length: number): readonly Rider[] {
    const travel = Math.abs(progress - this.riderWindowProgress) + Math.abs(time - this.riderWindowTime) * (RIDER_BASE_SPEED + RIDER_SPEED_RANGE);
    if (travel < RIDE) return this.nearbyRiders;
    this.riderWindowProgress = progress; this.riderWindowTime = time;
    this.nearbyRiders.length = 0;
    // Cyclists wrap at both circuit and sprint endpoints. Measure from the padded rear edge on that circle.
    const width = BEHIND + AHEAD + 2 * RIDE;
    for (const rider of ridersOf(layout)) {
      const p = riderProgress(rider, start, length, time);
      if (mod(p - progress + BEHIND + RIDE, length) <= width) this.nearbyRiders.push(rider);
    }
    return this.nearbyRiders;
  }

  /** Progress distance on the course (wrapping on circuits). */
  private static apart(layout: PeriodCityLayout, a: number, b: number): number {
    const { course } = layout;
    if (!course.circuit) return Math.abs(a - b);
    const d = mod(a - b, course.length);
    return Math.min(d, course.length - d);
  }

  /** The figures of the 6 m station `k` (both sides), deterministic per course. */
  private station(layout: PeriodCityLayout, k: number): Figure[] {
    const cached = this.cache.get(k); if (cached) return cached;
    const list: Figure[] = [];
    const crossing = streetCrossings(layout).find(c => c >= k * STATION - 3 && c < (k + 1) * STATION - 3);
    const start = layout.course.circuit ? 0 : layout.course.poses[0]!.p;
    const fans = PeriodPeople.apart(layout, k * STATION + STATION / 2, start) < START_CROWD;
    const person: readonly [number, number] = [.3, .2];
    for (const side of [-1, 1] as PeriodSide[]) {
      const p = k * STATION, district = layout.districtAt(p, side), crowd = CROWDS[district], local = layout.localsAt(p);
      if (local) list.push(...animals(local, district, k, side));
      if (!crowd) continue;
      // The round-21 crowd draws its own choices from a second stream, so the shipped crowd's stream stays as it was.
      const r21 = this.look.crowd >= .5, shopping = r21 ? SHOPPING[district] : undefined, extra = seeded(hashInts(k, side, 2101));
      const locals = local?.kind === 'maiko' ? withShare(crowd.cast, 'maiko', local.density) : crowd.cast;
      const cast = shopping?.shoppers ? withShare(locals, 'shopper', shopping.shoppers) : locals;
      const umbrellas = r21 ? UMBRELLAS_R21 : UMBRELLAS;
      const random = seeded(hashInts(k, side, 1986));
      /** Facing the road (yaw from the heading) with a little turn of its own. */
      const roadward = (turn: number) => -side * Math.PI / 2 + (random() - .5) * turn;
      // In the round-21 crowd those who stand about open their umbrellas on a wet road too.
      const stander = (row: string, at: number, e: number, facing: number, more: Partial<Figure> = {}): Figure => ({ p: at, side, e,
        row: ladderRow(row), action: ACT.stand, phase: 0, step: random(), scale: .94 + random() * .1, facing, span: 0, speed: 0, rate: 0, shadow: person,
        wet: r21 && umbrellas[row] && extra() < .85 ? ladderRow(umbrellas[row]!) : -1, ...more });
      if (crossing !== undefined) {
        // A knot of people waiting at the zebra crossing; a fan cheers the race; at some a police officer signals.
        for (let i = 0, n = 3 + Math.floor(random() * 4); i < n; i++) {
          const cheer = random() < .18;
          list.push(stander(cheer ? 'fan-cheer' : pick(cast, random), crossing - .4 + random() * 4.8, 1 + random() * .55, roadward(.5),
            cheer ? { rate: 1.6 } : {}));
        }
        if ((hashInts(Math.round(crossing), 9) >>> 0) % 3 === 0 && side === ((hashInts(Math.round(crossing), 10) >>> 0) % 2 ? 1 : -1))
          list.push(stander('police-signal', crossing - 2.2, 1, roadward(.2), { rate: .45 }));
        continue;
      }
      if (fans) {
        // Fans two deep along the kerb either side of the start, most of them waving SORA's flag.
        for (let i = 0, n = 2 + Math.floor(random() * 2); i < n; i++) {
          const look = pick(FANS, random), cheer = look === 'fan' || random() < .3;
          list.push(stander(cheer ? 'fan-cheer' : look, p + random() * STATION, 1 + random() * .6, roadward(.6), cheer ? { rate: 1.4 + random() * .5 } : {}));
        }
        continue;
      }
      if (crowd.gangs && side === (k % 2 ? 1 : -1) && gangStation(k)) {
        // A bosozoku gang by their parked bikes: some squat, the rest stand about.
        const bikes = 1 + Math.floor(random() * 2);
        for (let i = 0; i < bikes; i++) list.push(stander(random() < .5 ? 'bike-purple' : 'bike-black', p + i * 2.6, 1.15, random() < .5 ? 0 : Math.PI,
          { scale: 1, shadow: [.45, 1.05] }));
        for (let i = 0, n = 2 + Math.floor(random() * 3); i < n; i++) {
          const coat = GANG[Math.floor(random() * GANG.length)]!, squat = random() < .45;
          list.push(stander(squat ? `${coat}-squat` : coat, p - 1 + random() * (bikes * 2.6 + 1), 1.9 + random() * .8, random() * Math.PI * 2));
        }
        continue;
      }
      if (random() < crowd.cats) {
        // A stray cat by the shop fronts: sitting, curled up or prowling.
        const roll = random(), prowl = roll > .72;
        list.push(stander(CATS[Math.floor(random() * CATS.length)]!, p + random() * STATION, random() < .6 ? 2 + random() * .8 : 1.1 + random() * .4,
          prowl ? random() < .5 ? 1 : -1 : random() * Math.PI * 2, prowl ? { action: ACT.prowl, span: 3 + random() * 3, speed: .45, rate: 1.1, shadow: [.2, .14] }
            : { action: roll < .42 ? ACT.sit : ACT.curl, shadow: [.18, .14] }));
      }
      const shipped = random() < crowd.density ? 1 + (random() < crowd.density * .55 ? 1 : 0) + (random() < crowd.density * .25 ? 1 : 0) : 0;
      // Fuller shopping streets (round 21): another walker at some stations, and someone where the shipped crowd left a gap.
      const count = shipped + (shopping && extra() < crowd.density * shopping.fuller ? 1 : 0);
      if (shopping && extra() < crowd.density * shopping.fuller * .5) {
        // Two stopped before a shop front, half turned to each other: looking in, or out of the rain under the awning.
        const at = p + extra() * (STATION - 1), e = 2.25 + extra() * .5, turn = side * Math.PI / 2;
        for (let i = 0, n = 1 + (extra() < .6 ? 1 : 0); i < n; i++)
          list.push(stander(pick(cast, extra), at + i * .75, e + i * .12, turn + (i ? .9 : -.5) * (extra() < .5 ? 1 : -1) * (i ? 1 : extra())));
      }
      if (count > 1 && random() < .3) {
        // Friends stopped to talk before the shops, turned toward each other.
        const at = p + random() * (STATION - 1.5), e = 2 + random() * .5;
        for (let i = 0; i < count; i++) list.push(stander(pick(cast, random), at + (i % 2) * .8, e + (i > 1 ? .55 : 0),
          i > 1 ? side * Math.PI / 2 + Math.PI : (i % 2 ? -Math.PI / 2 : Math.PI / 2) + (random() - .5) * .4));
        continue;
      }
      for (let i = 0; i < count; i++) {
        const look = pick(cast, random), walking = random() < .72;
        if (!walking) {
          // Some stand by the guard rail, others before the shops.
          const kerb = random() < .5;
          list.push(stander(look, p + random() * STATION, kerb ? 1 + random() * .5 : 2 + random() * .7, kerb ? roadward(1) : side * Math.PI / 2 + (random() - .5)));
          continue;
        }
        const drunk = look === 'drunk', speed = drunk ? .6 + random() * .25 : 1.1 + random() * .5, facing = random() < .5 ? 1 : -1;
        // Most of those with an umbrella open it on a wet road; a few hurry on without.
        const umbrella = umbrellas[look] && random() < .8 ? ladderRow(umbrellas[look]!) : -1;
        const walker: Figure = { p: p + random() * STATION, side, e: 1 + random() * .5, row: ladderRow(look), action: drunk ? ACT.sway : ACT.walk,
          phase: random() * 2, step: random(), scale: .94 + random() * .1, facing, span: 8 + random() * 16, speed, rate: speed / (drunk ? 1.2 : 1.5), shadow: person,
          wet: umbrella };
        list.push(walker);
        const friends = COMPANIONS[look];
        if (friends && random() < .4) {
          // A friend alongside, keeping pace, on the other foot.
          const friend = friends[Math.floor(random() * friends.length)]!;
          list.push({ ...walker, row: ladderRow(friend), e: walker.e < 1.25 ? walker.e + .45 : Math.max(1, walker.e - .45),
            p: walker.p + (random() - .5) * .6, step: walker.step + .5, scale: .94 + random() * .1,
            wet: umbrellas[friend] && random() < .8 ? ladderRow(umbrellas[friend]!) : -1 });
        }
      }
    }
    if (this.cache.size > 4000) this.cache.clear();
    this.cache.set(k, list);
    return list;
  }

  /** Write sprite `n`: its foot at lateral `e` off the course pose `at`, `lift` above the pavement, its frame data and its shadow. */
  private put(n: number, at: { x: number; y: number; z: number; heading: number; width: number }, side: PeriodSide, e: number, yaw: number,
    row: number, action: number, phase: number, rate: number, scale: number, shadow: readonly [number, number], lift = 0): void {
    const lateral = side * (at.width + e);
    this.position.set(at.x + Math.cos(at.heading) * lateral, at.y + (e > PAVEMENT.edge ? PAVEMENT.ground : PAVEMENT.top) + lift, at.z - Math.sin(at.heading) * lateral);
    this.mesh.setMatrixAt(n, this.matrix.compose(this.position, this.identity, this.one));
    this.cellA.setXYZW(n, row, SPRITE_LAYOUT[SPRITE_LADDER_ROWS[row]!.layout], action, phase);
    this.cellB.setXYZW(n, yaw, rate, CELL_HEIGHT * scale, 0);
    // A monkey on the guard rail casts no shadow there.
    const shade = lift ? 0 : scale;
    this.position.y += .015; this.rotation.setFromAxisAngle(this.axis, yaw); this.scale.set(shadow[0] * shade, 1, shadow[1] * shade);
    this.shadows.setMatrixAt(n, this.matrix.compose(this.position, this.rotation, this.scale));
  }

  /** Place everyone near `progress` at render time `time` (seconds); on a road wetter than UMBRELLA_WETNESS umbrellas open. */
  update(layout: PeriodCityLayout | null, progress: number, time: number, wetness = 0): void {
    const wet = wetness >= UMBRELLA_WETNESS;
    this.time.value = time;
    if (!layout) { this.mesh.count = this.shadows.count = 0; return; }
    if (layout !== this.layout) { this.clear(); this.layout = layout; }
    const { course } = layout, stations = Math.ceil(course.length / STATION);
    const first = Math.floor((progress - BEHIND) / STATION);
    // The overlapping prefix stays in the same instance slots while the first station is unchanged.
    const retained = first === this.firstStation ? this.figureCount : 0;
    let n = 0, firstChanged = CAPACITY;
    for (let k = first; k * STATION < progress + AHEAD && n < CAPACITY; k++) {
      const station = course.circuit ? mod(k, stations) : k;
      if (!course.circuit && (k * STATION < course.poses[0]!.p || k * STATION > course.poses.at(-1)!.p)) continue;
      for (const figure of this.station(layout, station)) {
        if (n >= CAPACITY) break;
        // Stationary figures animate on the GPU. Their world pose and atlas row stay fixed.
        if (n < retained && figure.span === 0 && figure.wet < 0) { n++; continue; }
        firstChanged = Math.min(firstChanged, n);
        // Walkers pace a stretch of pavement and turn back; everyone else keeps their spot.
        const pacing = figure.span > 0, travel = pacing ? (time * figure.speed / figure.span + figure.phase) % 2 : 0;
        const forward = travel < 1, along = pacing ? (forward ? travel : 2 - travel) * figure.span * figure.facing : 0;
        const at = poseAt(course, figure.p + (k - station) * STATION + along);
        const yaw = at.heading + (pacing ? (forward === (figure.facing > 0) ? 0 : Math.PI) : figure.facing);
        this.put(n++, at, figure.side, figure.e, yaw, this.rowFor(wet && figure.wet >= 0 ? figure.wet : figure.row, figure.row), figure.action, figure.step, figure.rate,
          figure.scale, figure.shadow, figure.lift);
      }
    }
    this.firstStation = first; this.figureCount = n;
    firstChanged = Math.min(firstChanged, n);
    // Cyclists ride on through the town streets, either way along the pavement.
    const start = course.circuit ? 0 : course.poses[0]!.p, end = course.circuit ? course.length : course.poses.at(-1)!.p;
    for (const rider of this.ridersNear(layout, progress, time, start, end - start)) {
      if (n >= CAPACITY) break;
      const p = riderProgress(rider, start, end - start, time);
      const ahead = course.circuit ? mod(p - progress + course.length / 2, course.length) - course.length / 2 : p - progress;
      if (ahead < -BEHIND || ahead > AHEAD || !CYCLED.has(layout.districtAt(p, rider.side))) continue;
      const at = poseAt(course, p);
      this.put(n++, at, rider.side, rider.e, at.heading + (rider.dir > 0 ? 0 : Math.PI), this.rowFor(rider.row, rider.row), 0, rider.phase, rider.speed / 4, rider.scale, [.3, .85]);
    }
    this.mesh.count = this.shadows.count = n;
    if (firstChanged < n) {
      uploadInstances(this.mesh.instanceMatrix, firstChanged, n);
      uploadInstances(this.shadows.instanceMatrix, firstChanged, n);
      uploadInstances(this.cellA, firstChanged, n);
      uploadInstances(this.cellB, firstChanged, n);
    }
  }
}
