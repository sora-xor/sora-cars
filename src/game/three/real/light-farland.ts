import * as THREE from 'three';
import { realFogUniforms } from './light-fog';
import { realLight } from './light-state';

/**
 * The far land in the real picture (round 26, LIGHT; coordinator m7g). period-city/far-land.ts draws a route's land to
 * the horizon in the cutscene repaints' paint: a lavender haze, blue-violet ridges, a pink day tint, all fixed colours
 * outside the scene's light (`fog: false`, its own haze reach). Under the real picture's exposure they came out a
 * saturated violet (Irohazaka's valley, Aizu's range). Here the land takes the real air instead: it fades into the
 * scene's own haze colour (the horizon away from the sky's light, toward it the warm colour C3 publishes), over the
 * plan's own reach, and its own colours (dark forest, fields, the autumn crowns) are lit at a dark forest's share of that
 * horizon (FOREST_SHARE): a slope of conifers some kilometres out stands at about a fifth of the sky behind it, its
 * fields brighter, and goes pale with distance toward the horizon's blue-grey. The plan's ridges keep their shape (the
 * mottle, spurs and gullies) in the forest's own green, and its snow is the light's white.
 */
export interface FarLandUniforms {
  readonly landTint: THREE.IUniform<THREE.Color>;
  readonly hazeColour: THREE.IUniform<THREE.Color>;
  readonly hazeSunward: THREE.IUniform<THREE.Color>;
  readonly farDayGain: THREE.IUniform<number>;
  readonly farRidgeAway: THREE.IUniform<THREE.Color>;
  readonly farRidgeToward: THREE.IUniform<THREE.Color>;
  readonly farSnow: THREE.IUniform<THREE.Color>;
}

/** On (light.ts sets it from its `farLand` switch each frame; false keeps the repaints' paint, A/B). */
export const realFarLandOn = { value: true };
/** A conifer slope's radiance as a share of the horizon sky's (albedo about .06 under sun and sky: about .2). */
export const FOREST_SHARE = 0.2;
/** far-land.ts's forest colour (#29352f) in linear: its luminance is what FOREST_SHARE puts at that share. */
const FOREST = new THREE.Color('#29352f');
/** The share of the way to C3's toward-the-light haze the far land's broad sunward side takes. */
const TOWARD_SHARE = 1 / 3;
const scratch = new THREE.Color();
const luminance = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const FOREST_LUMINANCE = luminance(FOREST);

/**
 * Overwrites the far land's colours for this frame with the real picture's (called by FarLand.update after its own,
 * in a real world). False, leaving the plan's paint, until LIGHT has published a haze colour.
 */
export function realFarLand(u: FarLandUniforms): boolean {
  const fog = realLight.fog, level = luminance(fog);
  if (!realFarLandOn.value || !(realLight.frame > 0) || !(level > 0)) return false;
  // Away from the light the scene's haze; toward it (the plan's own bearing, its low sun) part of the way to C3's warm
  // haze: far-land.ts's sunward lobe spans some 90 degrees (86% at 45 off the sun), the sky's own glow a few tens, so the
  // whole glow there lit Aizu's range brighter and oranger than the sky behind it.
  const toward = realFogUniforms.soraFogToward.value;
  u.hazeColour.value.copy(fog);
  u.hazeSunward.value.copy(fog);
  if (toward.w > 0.5) u.hazeSunward.value.lerp(scratch.setRGB(toward.x, toward.y, toward.z, THREE.LinearSRGBColorSpace), TOWARD_SHARE);
  // The land's own palette, lit at a forest's share of the horizon (neutral: the haze carries the hour's colour).
  const gain = FOREST_SHARE * level / FOREST_LUMINANCE;
  u.landTint.value.setRGB(gain, gain, gain, THREE.LinearSRGBColorSpace);
  u.farDayGain.value = 1;
  u.farRidgeAway.value.copy(FOREST).multiplyScalar(gain);
  u.farRidgeToward.value.copy(FOREST).multiplyScalar(gain * 1.25);
  // Snow: the light's white a little brighter than the horizon, a third of the way to the haze's own colour.
  u.farSnow.value.setRGB(1, 1, 1, THREE.LinearSRGBColorSpace).multiplyScalar(level).lerp(fog, 1 / 3).multiplyScalar(1.2);
  return true;
}
