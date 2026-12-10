import * as THREE from 'three';
import { useRealLight } from './frame';

/**
 * The real picture's light for this frame, published by LIGHT (`real/light.ts`, written by `RaceWorld.draw` before the
 * real pass renders) and read by the other areas. Read-only for everyone else.
 *
 * - PIPELINE: `exposure` (linear multiplier on the scene-linear HDR before the one tone map, times the pipeline's own
 *   base `pipeline.exposure`), `white` (per-channel white
 *   balance, luminance-neutral), `bloom` (the mood's glare share: wet air and rain scatter more of each lamp).
 * - ROAD / NATURE / CARS: `rain` is the rain falling IN THE PICTURE (the race's weather, or the mood's own rainy night),
 *   `wet` the road's wetness, `night` 0 day .. 1 night, `cloud` 0 clear .. 1 overcast.
 * - Everyone: `lamps` the street-lamp fixture LIGHT calibrated this frame (colour at unit luminance and intensity in cd),
 *   `fog` the haze colour (linear radiance), its exp2 density and the ground mist under it (the scene's fog draws both;
 *   a shader of your own with `fog: false` can use `airTransmittance` from real/light-fog.ts).
 */
const fog = new THREE.Color(0, 0, 0);
export const realLight = {
  /** Relative to the pipeline's own base exposure (its `pipeline.exposure`): 1 = as tuned. */
  exposure: 1,
  white: new THREE.Vector3(1, 1, 1),
  bloom: 1,
  /** The mood's weight on the pipeline's ambient occlusion (round 27 pass 4: a quarter through the golden hours; 1 as tuned). */
  ao: 1,
  rain: 0,
  wet: 0,
  night: 1,
  cloud: 1,
  fog,
  /** The same colour under the pipeline's name for it. */
  haze: fog,
  fogDensity: 0,
  /** The ground mist's density at the ground (1/m; scale height 6 m, real/light-fog.ts airTransmittance). */
  mist: 0,
  /**
   * `lens` (round 27 pass 4): the lamps' glow at the lens (cd, as `intensity`), what their halos draw: through the golden
   * hours the lamps glow at the lens while `intensity`, the light they throw, is 0 (the lens's emission and the cars'
   * glass glints read it).
   */
  lamps: { colour: new THREE.Color(1, 0.56, 0.2), intensity: 900, halo: 1, lens: 900 },
  /**
   * The key light (the sun or the moon) as lit this frame (round 27, for CARS' layer): its colour at unit luminance, its
   * intensity (three's DirectionalLight, scene-linear before the exposure) and the unit direction toward it (world).
   */
  key: { colour: new THREE.Color(1, 1, 1), intensity: 0, direction: new THREE.Vector3(0, 1, 0) },
  /** The hemisphere fill as lit this frame: its sky and ground colours and intensity (scene-linear before the exposure). */
  fill: { sky: new THREE.Color(1, 1, 1), ground: new THREE.Color(1, 1, 1), intensity: 0 },
  /** Increments every frame the real picture's light is applied (consumers can tell a stale snapshot). */
  frame: 0,
};
export type RealLight = typeof realLight;

// The pipeline reads our object every frame (real/frame.ts).
useRealLight(realLight);
