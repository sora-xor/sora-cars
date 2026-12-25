import * as THREE from 'three';

/**
 * The real picture's frame snapshot (integration rule F1) and the light inputs of its finish.
 *
 * `RaceWorld.draw` fills `realFrame` once per frame, after the camera, cars, weather and emitters are placed and just
 * before `real.render`. Other areas READ it (never write it) instead of each reading different moments of `draw()`.
 */
export interface RealEmitter { position: THREE.Vector3; color: THREE.Color; intensity: number }

export interface RealFrame {
  /** Increments every published frame. */
  serial: number;
  camera: THREE.PerspectiveCamera | null;
  view: import('../../renderer').ReplayCamera;
  cockpit?: import('./cockpit').CockpitCamera;
  /** Arcade course artwork index. Street scenes use their own lighting. */
  courseStyle?: number;
  /** Street's authored light curve runs from night through twilight to day. */
  route?: string;
  daylight?: number;
  /** Blend from town to open road, including later groups of shops. */
  openRoad?: number;
  /** Seconds of presentation time. */
  time: number;
  /** The visible car groups (index = slot) and the player's slot. */
  cars: readonly THREE.Object3D[];
  playerSlot: number;
  /** 0 dry .. 1 raining (smoothed). */
  rain: number;
  /** Road wetness 0..1 as the road finish receives it. */
  wetness: number;
  /** 0 day .. 1 full night. */
  night: number;
  /** Street lamps and lit shop fronts nearest the camera, nearest first (positions of the lamp heads / shop windows). */
  lamps: readonly RealEmitter[];
  /** A cut, seek, course change or picture change happened this frame. */
  reset: boolean;
}

export const realFrame: RealFrame = {
  serial: 0, camera: null, view: 'chase', time: 0, cars: [], playerSlot: 0, rain: 0, wetness: 0, night: 0, lamps: [],
  reset: true,
};

const lampPool: RealEmitter[] = [];
const lamps: RealEmitter[] = [];

/**
 * Called by `RaceWorld.draw` only. `lampSources` are copied into a persistent pool (no per-frame allocation once warm);
 * every emitter takes the given colour and intensity.
 */
export function publishRealFrame(values: Omit<RealFrame, 'serial' | 'lamps'>, lampSources: Iterable<{ readonly lens: THREE.Vector3 }>,
  lampColor: THREE.Color, lampIntensity: number): void {
  realFrame.courseStyle = undefined;
  realFrame.route = undefined;
  realFrame.daylight = undefined;
  realFrame.openRoad = 0;
  realFrame.cockpit = undefined;
  Object.assign(realFrame, values);
  // Written by index and trimmed once (round 27, second pass): emptying with length = 0 dropped the list's store.
  let count = 0;
  for (const source of lampSources) {
    const lamp = lampPool[count] ??= { position: new THREE.Vector3(), color: new THREE.Color(), intensity: 0 };
    lamp.position.copy(source.lens); lamp.color.copy(lampColor); lamp.intensity = lampIntensity;
    lamps[count++] = lamp;
  }
  lamps.length = count;
  realFrame.lamps = lamps;
  realFrame.serial++;
}

/**
 * Lets go of the frame published with `camera`, when its world is disposed (review 3 #5): the frame's camera and car
 * groups, and through the groups' parents the whole scene, stayed reachable after a switch to pixel or clean.
 */
export function releaseRealFrame(camera: THREE.Camera): void {
  if (realFrame.camera !== camera) return;
  Object.assign(realFrame, { camera: null, cockpit: undefined, cars: [], reset: true });
  lamps.length = 0;
}

/**
 * Per-mood light inputs of the finish (LIGHT owns the values; the pipeline reads them every frame).
 * - exposure: linear multiplier on scene-linear HDR before the tone map.
 * - white: per-channel white-balance multipliers.
 * - bloom: 0..1 share of glare for the mood (rain and mist more); scales the pipeline's base bloom strength.
 * - haze: the mood's fog colour (for others; the pass does not use it).
 */
export interface RealLight { exposure: number; white: THREE.Vector3; bloom: number; haze: THREE.Color; /** The mood's weight on the ambient occlusion (round 27, LIGHT; 1 as tuned). */ ao?: number }

const defaultLight: RealLight = { exposure: 1, white: new THREE.Vector3(1, 1, 1), bloom: 0.5, haze: new THREE.Color('#1a1c24') };
let light: RealLight = defaultLight;

/** LIGHT hands its live object over once; the pipeline reads its fields every frame. */
export function useRealLight(values: RealLight): void { light = values; }

/** The live light inputs (LIGHT's object, or neutral defaults until it registers). */
export function realLight(): RealLight { return light; }

/**
 * The local street probe (reflections.ts: a small HDR cube PMREM captured around the followed car, world-space
 * directions): the pipeline's reflections use it for rays that miss on screen, instead of the sky environment.
 */
export interface RealLocalProbe { readonly texture: THREE.Texture; readonly position: THREE.Vector3; readonly radius: number }
type ProbeSource = () => RealLocalProbe | null;
let probeSource: ProbeSource | null = null;

/** The probe's owner registers a getter (null until its first cube is filtered); `release` with the same getter. */
export function useRealLocalProbe(source: ProbeSource): void { probeSource = source; }
export function releaseRealLocalProbe(source: ProbeSource): void { if (probeSource === source) probeSource = null; }
/** The current local probe, or null. */
export function realLocalProbe(): RealLocalProbe | null { return probeSource?.() ?? null; }
