import * as THREE from 'three';
import type { RealFrame } from './frame';

/**
 * Focus on the pack from the bumper, on the player's car in chase view.
 * Keep a fixed focus mark for each camera so a passing fence or a cut
 * cannot send the lens hunting. All lengths in metres, sensor height 32 mm.
 */
export function nightLens(out: THREE.Vector4, frame: Pick<RealFrame, 'view' | 'rain' | 'night'>,
  verticalScale: number, rows: number, strength: number) {
  const focus = frame.view === 'bumper' || frame.view === 'cockpit' ? 11 : frame.view === 'aerial' ? 38 : 7;
  // Keep the road signs readable at chase distance. Rain on the lens
  // still spreads bright points independently of geometric defocus.
  const gate = .032, aperture = 2.8;
  const focal = .5 * gate * verticalScale;
  // Circle of confusion diameter in output pixels per dioptre of defocus.
  const scale = rows * focal * focal / (gate * aperture * (1 - focal / focus));
  return out.set(THREE.MathUtils.smoothstep(frame.night, .32, .96) * THREE.MathUtils.clamp(strength, 0, 1),
    THREE.MathUtils.clamp(frame.rain, 0, 1), 1 / focus, scale);
}

export const NIGHT_LENS_GLSL = /* glsl */ `
uniform vec4 nightLens; // night response, rain, focus in dioptres, pixels per dioptre

// Light integrates over a finite pixel. Rotate the four samples slightly
// so even a one-pixel rain streak shares energy with diagonal neighbours.
// Field softness increases towards the corners of a wide-open lens.
vec2 opticalFootprint(vec2 uv, float z) {
  vec2 field = uv * 2. - 1.;
  float edge = min(1., .53 * dot(field, field));
  float coc = min(2., abs(1. / max(z,.25) - nightLens.z) * nightLens.w);
  float radius = min(1.4, .61 + .18 * edge + .34 * coc);
  float share = .28 + .08 * nightLens.y + .19 * edge + .11 * coc;
  return vec2(radius, min(.8,share) * nightLens.x);
}

// Keep a single hot filament from turning the entire pixel white. This
// shoulder acts on the incoming light only, preserving a uniform field.
vec3 integrateLight(vec3 centre, vec3 surround, float share) {
  float farPeak = maxOf(surround);
  float nearPeak = maxOf(centre);
  float excess = max(0., farPeak - nearPeak);
  return mix(centre, surround, share * (1.4 + nearPeak) / (1.4 + nearPeak + excess));
}

// A bright neon street is metered locally by the existing broad glare
// levels. Protect the low midtones in dark stretches, and retain colour
// in the wet road's intense red reflections and warm pools of light.
vec3 nightExposure(vec3 light, vec3 wide, float strength) {
  float level = realGradeLuma(light);
  float practicals = realGradeLuma(wide);
  float meter = practicals / (.44 + practicals);
  float shadows = 1. - smoothstep(.018,.19,level);
  float response = 1. - .25 * meter - .13 * shadows;
  // When illuminated rain fills the view, the summed haze and reflections
  // can expose asphalt like a light source. Meter the veiled street below
  // the lamps, keeping the filaments and saturated brake streaks bright.
  float veil = nightLens.y * smoothstep(.0, .25, meter);
  response *= 1. - .36 * veil * (1. - smoothstep(.19, 1.1, maxOf(light)));
  vec3 balanced = light * mix(vec3(1.), vec3(.92,1.01,.96), shadows);
  return mix(light, balanced * response, strength);
}
`;
