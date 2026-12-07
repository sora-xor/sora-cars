import * as THREE from 'three';
import { poseAt, type PeriodCityLayout } from '../period-city/layout';

/**
 * The real picture's street canyon (round 26, LIGHT; critique 2's C1): how much of the sky each point of the street
 * sees, from the city's own lots, so the foot of a wall, a narrow street and the walls facing each other across it take
 * less of the sky's light than the open road. Ambient occlusion's half-metre reach cannot give this metre-scale shade
 * (PIPELINE measured its rework at 2.5 ms and dropped it).
 *
 * The street is taken as a canyon: at each metre of the course, each side's frontage stands `d` metres from the centre
 * line (the nearest lot covering that metre) and as high as the steepest lot on that side looks from the road (a taller
 * block behind a low frontage raises it). Around the car a 512 m square map (2 m texels) holds, for each texel, its
 * distance to each side's frontage, the frontage tops and the street's cross direction, written from the course's
 * cross-sections (`SkyView.update`, again each 32 m the car moves). Every lit three.js material then takes, in
 * `lights_fragment_end` (`installSkyView`, patched once while a real world lives, as the fog is, and put back by
 * `uninstallSkyView`):
 *
 *   an upward face:        (cos eL + cos eR) / 2         (eL, eR: each frontage top's elevation across the street)
 *   a wall across it:      1 - sin e                     (e: the opposite frontage top's), against an open wall's half sky
 *   a wall along it:       1 - 3/8 (sin eL + sin eR)
 *
 * blended by the normal, of its ambient and environment light (the sky's, the hemisphere fill's), the blocked share
 * replaced by the frontage's own light (`skyViewBounce`); its environment reflection likewise where the reflected ray
 * meets a frontage below its top. Outside the map's last 24 m, and on open sides (moats, parks), nothing changes.
 *
 * What it does not know: eaves, canopies and arcades (not in the lots), tree crowns, the far ends of side streets.
 * Cost: two texture reads and some 40 ALU per lit fragment; the map's writing on the CPU every 32 m.
 */
export const SKY_VIEW_TEXELS = 256;
/** Metres per texel. */
export const SKY_VIEW_TEXEL = 2;
/** The map's centre this far ahead of the car (m): the camera looks down the road. */
const AHEAD = 150;
/** The map is written again when its wanted centre has moved this far (m). */
const RECENTRE = 32;
/** The cross-section's reach either side of the centre line (m). */
const REACH = 64;
/** The course written behind and ahead of the car (m). */
const BEHIND = 140, BEYOND = 430;
/** The map's edge fade (m). */
const EDGE = 24;
/** A storey (m) and the roof or parapet over the last. */
const STOREY = 3.2, ROOF = 1;
/** A side with no frontage: its distance (m). */
const OPEN = 1000;

/** Each course metre's frontage on the + side (along (cos heading, -sin heading)) and the - side. */
export interface SkyViewSections {
  readonly start: number; readonly length: number; readonly circuit: boolean;
  /** Distance from the centre line (m; OPEN where none) and top (absolute y) of each side's frontage, per metre. */
  readonly plusDistance: Float32Array; readonly plusTop: Float32Array;
  readonly minusDistance: Float32Array; readonly minusTop: Float32Array;
}

/** The course's cross-sections from the layout's lots (once per layout). */
export function skyViewSections(layout: PeriodCityLayout): SkyViewSections {
  const { course } = layout, start = course.circuit ? 0 : course.poses[0]!.p;
  const end = course.circuit ? course.length : course.poses.at(-1)!.p, length = Math.max(1, Math.ceil(end - start) + 1);
  const plusDistance = new Float32Array(length).fill(OPEN), minusDistance = new Float32Array(length).fill(OPEN);
  const plusSlope = new Float32Array(length), minusSlope = new Float32Array(length);
  const plusTop = new Float32Array(length), minusTop = new Float32Array(length);
  for (const lot of layout.lots) {
    const pose = poseAt(course, lot.p), ax = Math.cos(pose.heading), az = -Math.sin(pose.heading);
    const lateral = (lot.x - pose.x) * ax + (lot.z - pose.z) * az, distance = Math.abs(lateral);
    if (distance < 1) continue;
    const top = lot.base + lot.storeys * STOREY + ROOF, slope = Math.max(top - pose.y, 0) / distance;
    const nearest = lateral > 0 ? plusDistance : minusDistance, steepest = lateral > 0 ? plusSlope : minusSlope;
    const from = Math.ceil(lot.p - lot.width / 2 - start), to = Math.floor(lot.p + lot.width / 2 - start);
    for (let m = from; m <= to; m++) {
      const i = course.circuit ? ((m % length) + length) % length : m;
      if (i < 0 || i >= length) continue;
      nearest[i] = Math.min(nearest[i]!, distance);
      steepest[i] = Math.max(steepest[i]!, slope);
    }
  }
  for (let i = 0; i < length; i++) {
    const y = poseAt(course, start + i).y;
    plusTop[i] = plusDistance[i]! < OPEN ? y + plusDistance[i]! * plusSlope[i]! : -OPEN;
    minusTop[i] = minusDistance[i]! < OPEN ? y + minusDistance[i]! * minusSlope[i]! : -OPEN;
  }
  return { start, length, circuit: course.circuit, plusDistance, plusTop, minusDistance, minusTop };
}

/** One texture shared by every program (three clones a built-in material's uniforms: this one clones to itself). */
function shared<T extends { clone(): unknown }>(value: T): T { (value as { clone: () => T }).clone = () => value; return value; }

const SIZE = SKY_VIEW_TEXELS * SKY_VIEW_TEXEL;
/**
 * One texture (a material can bind only 16, and the real road already binds 15 or 16): the left half per texel the
 * distance (m) to the + and - frontage and their tops (absolute y), the right half the street's + direction (x, z).
 */
const W = SKY_VIEW_TEXELS * 2;
/** The map's texels (1 MiB): allocated on the first real use, never by a pixel or clean load (review 3 #12). */
let mapData: Uint16Array | null = null;
function texture(): THREE.DataTexture {
  const map = new THREE.DataTexture(null, W, SKY_VIEW_TEXELS, THREE.RGBAFormat, THREE.HalfFloatType);
  map.magFilter = map.minFilter = THREE.LinearFilter; map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  map.generateMipmaps = false; map.colorSpace = THREE.NoColorSpace;
  return shared(map);
}
/** The map's texels, given to the shared texture the first time they are wanted (installing the canyon, or a write). */
function skyMapData(): Uint16Array {
  if (mapData) return mapData;
  mapData = new Uint16Array(W * SKY_VIEW_TEXELS * 4);
  const map = skyViewUniforms.soraSkyMap.value;
  map.image.data = mapData; map.needsUpdate = true;
  return mapData;
}
/** The uniforms every lit program shares (exported for tests). */
export const skyViewUniforms = {
  /** The frontages (left half) and the street's direction (right half). */
  soraSkyMap: { value: texture() },
  /** The map's corner (x, z), 1 / its size (m), strength (0: no change at all). */
  soraSkyFrame: { value: shared(new THREE.Vector4(0, 0, 1 / SIZE, 0)) },
  /** The blocked sky's replacement (diffuse, reflection; a share of the sky's light), the edge fade (as a share of the map). */
  soraSkyShape: { value: shared(new THREE.Vector4(.35, .35, EDGE / SIZE, 0)) },
};

/** The shader side (exported for tests): declarations, and the factor's use before the indirect light is applied. */
export const SKY_VIEW_PARS = /* glsl */ `
uniform sampler2D soraSkyMap; uniform vec4 soraSkyFrame; uniform vec4 soraSkyShape;
// The street canyon's share of the sky (real/light-skyview.ts): x for the diffuse light, y for the reflection.
vec2 soraSkyView( vec3 viewPosition, vec3 viewNormal, vec3 viewDir ) {
	if ( soraSkyFrame.w <= 0.0 ) return vec2( 1.0 );
	vec3 world = ( vec4( viewPosition, 0.0 ) * viewMatrix ).xyz + cameraPosition;
	vec2 uv = ( world.xz - soraSkyFrame.xy ) * soraSkyFrame.z;
	vec2 edge = min( uv, 1.0 - uv );
	float inside = clamp( min( edge.x, edge.y ) / soraSkyShape.z, 0.0, 1.0 ) * soraSkyFrame.w;
	if ( inside <= 0.0 ) return vec2( 1.0 );
	// Each half sampled within its own texel centres (no bleeding across the seam).
	vec2 cell = vec2( 0.5 * clamp( uv.x, 0.5 / ${SKY_VIEW_TEXELS}.0, 1.0 - 0.5 / ${SKY_VIEW_TEXELS}.0 ), uv.y );
	vec4 facade = texture( soraSkyMap, cell );
	vec2 axis = texture( soraSkyMap, cell + vec2( 0.5, 0.0 ) ).xy;
	axis *= inversesqrt( max( dot( axis, axis ), 1e-4 ) );
	vec2 rise = max( facade.zw - world.y, 0.0 ), away = max( facade.xy, 0.25 );
	vec2 slant = inversesqrt( away * away + rise * rise );
	vec2 sine = rise * slant, cosine = away * slant;
	vec3 n = ( vec4( viewNormal, 0.0 ) * viewMatrix ).xyz;
	float level = length( n.xz ), across = level > 1e-3 ? dot( n.xz, axis ) / level : 0.0;
	float wall = mix( 1.0 - 0.375 * ( sine.x + sine.y ), 1.0 - ( across > 0.0 ? sine.x : sine.y ), across * across );
	float sky = mix( wall, 0.5 * ( cosine.x + cosine.y ), max( n.y, 0.0 ) );
	vec3 ray = ( vec4( reflect( - viewDir, viewNormal ), 0.0 ) * viewMatrix ).xyz;
	float rayFlat = length( ray.xz ), rayAcross = rayFlat > 1e-3 ? dot( ray.xz, axis ) / rayFlat : 0.0;
	float slope = ( rayAcross > 0.0 ? rise.x / away.x : rise.y / away.y ) * abs( rayAcross );
	float open = smoothstep( - 0.06, 0.06, ray.y - rayFlat * slope );
	return vec2( mix( 1.0, mix( soraSkyShape.x, 1.0, sky ), inside ), mix( 1.0, mix( soraSkyShape.y, 1.0, open ), inside ) );
}
`;
export const SKY_VIEW_APPLY = /* glsl */ `
#if defined( RE_IndirectDiffuse )
	{
		vec2 soraSky = soraSkyView( geometryPosition, geometryNormal, geometryViewDir );
		irradiance *= soraSky.x;
		iblIrradiance *= soraSky.x;
		#if defined( RE_IndirectSpecular )
			radiance *= soraSky.y;
		#endif
	}
#endif
`;

let installed = false;
/** Patches three's light chunks and the lit materials' uniforms (idempotent). Call before the first real program compiles. */
export function installSkyView(): void {
  if (installed) return;
  const chunk = THREE.ShaderChunk as unknown as Record<string, string>;
  if (!chunk.lights_fragment_end!.includes('RE_IndirectDiffuse( irradiance') || !chunk.lights_fragment_begin!.includes('vec3 iblIrradiance')) {
    console.warn('real picture: unexpected three.js light chunks; street canyon off');
    return;
  }
  installed = true;
  // Every lit program binds the map from here on: its texels exist before any of them uploads it.
  skyMapData();
  const stock = { lights_pars_begin: chunk.lights_pars_begin!, lights_fragment_end: chunk.lights_fragment_end! };
  chunk.lights_pars_begin += SKY_VIEW_PARS;
  chunk.lights_fragment_end = SKY_VIEW_APPLY + chunk.lights_fragment_end;
  for (const name of SKY_VIEW_LIBS) Object.assign(THREE.ShaderLib[name].uniforms, skyViewUniforms);
  saved = { stock, patched: { lights_pars_begin: chunk.lights_pars_begin!, lights_fragment_end: chunk.lights_fragment_end! } };
}
export function skyViewInstalled(): boolean { return installed; }
/** The lit materials the street canyon reaches. */
const SKY_VIEW_LIBS = ['standard', 'physical', 'lambert', 'phong', 'toon'] as const;
type LightChunk = 'lights_pars_begin' | 'lights_fragment_end';
let saved: { readonly stock: Record<LightChunk, string>; readonly patched: Record<LightChunk, string> } | null = null;

/**
 * Puts three's light chunks and the lit materials' uniforms back as shipped (review 2 #4; real/light.ts calls it when the
 * last real world is disposed). A chunk someone patched again since is left as it is, with a warning.
 */
export function uninstallSkyView(): void {
  if (!installed || !saved) return;
  const chunk = THREE.ShaderChunk as unknown as Record<string, string>;
  for (const name of ['lights_pars_begin', 'lights_fragment_end'] as const) {
    if (chunk[name] === saved.patched[name]) chunk[name] = saved.stock[name];
    else console.warn(`real picture: ${name} was patched again after the street canyon; left as it is`);
  }
  const keys = Object.keys(skyViewUniforms) as (keyof typeof skyViewUniforms)[];
  for (const name of SKY_VIEW_LIBS) {
    const uniforms = THREE.ShaderLib[name].uniforms;
    for (const key of keys) if (uniforms[key] === skyViewUniforms[key]) delete uniforms[key];
  }
  installed = false; saved = null;
}

/** Half-float bits of a value (finite, in range). */
const halfView = new Float32Array(1), halfBits = new Uint32Array(halfView.buffer);
function half(value: number): number {
  halfView[0] = value;
  const x = halfBits[0]!, sign = (x >>> 16) & 0x8000, exponent = ((x >>> 23) & 0xff) - 112, mantissa = (x >>> 13) & 0x3ff;
  if (exponent <= 0) return sign;
  if (exponent >= 31) return sign | 0x7bff;
  return sign | (exponent << 10) | mantissa;
}
const OPEN_HALF = half(OPEN), LOW_HALF = half(-OPEN), ONE_HALF = half(1);

/** Writes the map around the car and drives the uniforms (RealLighting owns one). */
export class SkyView {
  private layout: PeriodCityLayout | null = null;
  private sections: SkyViewSections | null = null;
  private centre = new THREE.Vector2(Infinity, Infinity);
  private readonly nearest = new Float32Array(SKY_VIEW_TEXELS * SKY_VIEW_TEXELS);
  /** Map writes so far (tests). */
  writes = 0;

  /**
   * `progress`: the car's course position (m); `strength` 0 turns it off; `bounce` / `glint`: the blocked sky's
   * replacement for the diffuse light and the reflection.
   */
  update(layout: PeriodCityLayout | null, progress: number, strength: number, bounce: number, glint: number): void {
    const frame = skyViewUniforms.soraSkyFrame.value;
    skyViewUniforms.soraSkyShape.value.set(bounce, glint, EDGE / SIZE, 0);
    if (!layout || !(strength > 0) || !Number.isFinite(progress)) { frame.w = 0; return; }
    if (layout !== this.layout) { this.layout = layout; this.sections = skyViewSections(layout); this.centre.set(Infinity, Infinity); }
    // The map's centre: the course's point AHEAD metres on; written again when that has moved RECENTRE, or the car nears its edge.
    const at = poseAt(layout.course, progress), ahead = poseAt(layout.course, progress + AHEAD);
    const wantX = Math.round(ahead.x), wantZ = Math.round(ahead.z);
    if (Math.hypot(wantX - this.centre.x, wantZ - this.centre.y) > RECENTRE || Math.hypot(at.x - this.centre.x, at.z - this.centre.y) > SIZE / 2 - EDGE - 40) {
      this.write(layout, progress, wantX, wantZ); this.centre.set(wantX, wantZ);
    }
    frame.set(this.centre.x - SIZE / 2, this.centre.y - SIZE / 2, 1 / SIZE, strength);
  }

  release(): void { skyViewUniforms.soraSkyFrame.value.w = 0; this.layout = null; this.sections = null; this.centre.set(Infinity, Infinity); }

  private write(layout: PeriodCityLayout, progress: number, centreX: number, centreZ: number): void {
    const s = this.sections!, { course } = layout, nearest = this.nearest, n = SKY_VIEW_TEXELS, mapData = skyMapData();
    const x0 = centreX - SIZE / 2, z0 = centreZ - SIZE / 2;
    for (let i = 0; i < n * n; i++) {
      const row = Math.floor(i / n), f = (row * W + (i % n)) * 4, a = f + n * 4;
      mapData[f] = mapData[f + 1] = OPEN_HALF; mapData[f + 2] = mapData[f + 3] = LOW_HALF;
      mapData[a] = mapData[a + 1] = mapData[a + 2] = 0; mapData[a + 3] = ONE_HALF;
    }
    nearest.fill(Infinity);
    for (let m = Math.floor(progress - BEHIND); m <= progress + BEYOND; m++) {
      if (!course.circuit && (m < s.start || m > s.start + s.length - 1)) continue;
      const pose = poseAt(course, m), ax = Math.cos(pose.heading), az = -Math.sin(pose.heading);
      const i = s.circuit ? (((m - s.start) % s.length) + s.length) % s.length : m - s.start;
      const dPlus = s.plusDistance[i]!, dMinus = s.minusDistance[i]!, tPlus = s.plusTop[i]!, tMinus = s.minusTop[i]!;
      const ex = half(ax), ez = half(az);
      for (let step = -REACH; step <= REACH; step++) {
        const tx = Math.floor((pose.x + ax * step - x0) / SKY_VIEW_TEXEL), tz = Math.floor((pose.z + az * step - z0) / SKY_VIEW_TEXEL);
        if (tx < 0 || tz < 0 || tx >= n || tz >= n) continue;
        // Each texel takes the course metre nearest its centre, at the centre's own place across the street.
        const t = tz * n + tx, dx = x0 + (tx + .5) * SKY_VIEW_TEXEL - pose.x, dz = z0 + (tz + .5) * SKY_VIEW_TEXEL - pose.z;
        const reach = dx * dx + dz * dz, l = dx * ax + dz * az;
        if (reach >= nearest[t]!) continue;
        nearest[t] = reach;
        // Beyond a side's frontage (inside or behind its blocks) that side is open: roofs and back walls see past it.
        const plus = l < dPlus + 1 ? dPlus - l : OPEN, minus = -l < dMinus + 1 ? dMinus + l : OPEN;
        const f = (tz * W + tx) * 4, a = f + n * 4;
        mapData[f] = half(plus); mapData[f + 1] = half(minus);
        mapData[f + 2] = plus < OPEN ? half(tPlus) : LOW_HALF; mapData[f + 3] = minus < OPEN ? half(tMinus) : LOW_HALF;
        mapData[a] = ex; mapData[a + 1] = ez;
      }
    }
    skyViewUniforms.soraSkyMap.value.needsUpdate = true;
    this.writes++;
  }
}
