import * as THREE from 'three';
import { REAL_LATE_LAYER } from './late';
import { ADD_LIGHT_KEEP_ALPHA } from './light-halos';

/**
 * Rain you can see (round 26, LIGHT): falling drops in the space between things, as a photograph at 1/250 s
 * records them: each drop a fine streak along its motion RELATIVE TO THE CAMERA during the exposure (so the streaks lean
 * with the wind and with the car's speed), as thin as the drop is (under a pixel far away, its energy kept by coverage),
 * and only as bright as the light it scatters. A drop is lit by the lamps and shop fronts near it, most strongly when the
 * light is BEHIND it (water drops scatter forward), so rain shows as bright streaks in front of lamps and lit shops and
 * all but vanishes against the dark; a faint share of the sky's light keeps the nearest drops readable.
 *
 * World-anchored: every drop has a fixed seed in a box that wraps round a point ahead of the camera, three boxes for
 * three depth bands (near, middle, far), each centred ahead by its own depth, so the rain parallaxes and streams past at
 * speed instead of sliding with the lens. A fourth share of the drops is spent in small boxes round the lights the rain
 * catches (lamp lenses, shop fronts, head-lamp beams), where drops are backlit against the dark: importance sampling,
 * not more rain. Each drawn drop stands for the drops of its box's volume at one density (`representation`), so every
 * box shows the same rain. One instanced draw (two triangles a drop), additive into the HDR world before the tone map, depth tested.
 * Splashes and ripples on the ground belong to ROAD; the head lamps' beams catch the rain here (as two of the lights).
 *
 * Cost: one draw, up to RAIN_DROPS instances (8 vertices of work each incl. the light loop over RAIN_LIGHTS), fragment
 * work only on the streaks' few pixels.
 */
export const RAIN_DROPS = 24000;
export const RAIN_LIGHTS = 16;
/**
 * The boxes (m): near streaks, the street's middle distance, the far rain in front of the towers, and the boxes round
 * each of the first LIGHT_BOXES lights. Each depth band's box is centred AHEAD by that share of its own size.
 */
const BANDS = [9, 26, 70, 5] as const;
const BAND_SHARE = [0.24, 0.28, 0.13, 0.35] as const;
const BAND_AHEAD = 0.42;
export const LIGHT_BOXES = 12;
/**
 * The rain's density in drawn-drop terms (1.5 mm drops per cubic metre), and the most drops one drawn streak may stand
 * for (the far band reaches it; beyond it the rain is the haze's; at 60 the middle band, the rain across the frame, drew
 * a sixth of its drops' light). A 25 mm/h downpour (Marshall-Palmer) takes
 * about 2e-3 of a beam per metre, some 500 of these drops' cross-sections; 75 is a steady rain's seventh of that, the
 * rest left to the haze, so the streaks read across the dark as the target's and brightest in the lamps (5 drew them a
 * tenth as bright, all but invisible away from the lamps; 50, at 1/40 s, a little fainter than the target's).
 */
export const RAIN_DENSITY = 75, RAIN_REPRESENTATION_CAP = 400;
/**
 * The exposure the streaks are drawn with (s). A night photograph's 1/40 s draws each drop as a long, thin, faint line:
 * the target's rain, dense and near vertical, bright only where a lamp stands behind it. The drop's light is the same
 * at any shutter (coverage), spread along a longer line. (1/250 s drew sparse short bright strokes that read as snow or
 * sparks.)
 */
export const RAIN_SHUTTER = 1 / 40;
/**
 * The share of the camera's own motion the streaks record: the target holds its rain near vertical at speed (the full
 * share at 1/40 s drew a radial zoom of long lines out of the vanishing point).
 */
export const RAIN_CAMERA_SHARE = 0.3;
/**
 * The brightest a streak's line is drawn (scene-linear luminance, before exposure): a drop in front of a lamp's lens
 * would otherwise outshine the halo it crosses (a spark), however few the drops it stands for.
 */
export const RAIN_PEAK = 0.12;

/** How many drops of the rain's density one drawn drop of each box stands for (its volume over its drawn drops). */
export function rainRepresentation(density = RAIN_DENSITY, drops = RAIN_DROPS): [number, number, number, number] {
  return BANDS.map((box, band) => {
    const count = Math.max(Math.round(drops * BAND_SHARE[band]!) / (band === 3 ? LIGHT_BOXES : 1), 1);
    return Math.min(Math.max(density * box ** 3 / count, 0), RAIN_REPRESENTATION_CAP);
  }) as [number, number, number, number];
}

/**
 * A light the rain catches: position, colour, intensity (cd) and its beam: `direction` (unit, where it shines) and
 * `cone` the cosine of its half-angle (-1 lights every direction), and optionally a skirt round it: `skirt` its share of
 * the intensity out to `outer` (cosine; a street lamp's skirt, street-pools.ts). Drops outside both take nothing.
 */
export interface RainLight {
  position: THREE.Vector3; colour: THREE.Color; intensity: number; direction: THREE.Vector3; cone: number;
  skirt?: number; outer?: number;
}

export class RealRain {
  readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly lights = Array.from({ length: RAIN_LIGHTS }, () => new THREE.Vector4());
  private readonly colours = Array.from({ length: RAIN_LIGHTS }, () => new THREE.Vector3());
  private readonly beams = Array.from({ length: RAIN_LIGHTS }, () => new THREE.Vector4(0, -1, 0, -1));
  private readonly skirts = Array.from({ length: RAIN_LIGHTS }, () => new THREE.Vector2(0, 1));
  readonly uniforms = {
    rainCentre: { value: new THREE.Vector3() },
    rainForward: { value: new THREE.Vector3(0, 0, -1) },
    rainRepresentation: { value: new THREE.Vector4(...rainRepresentation()) },
    rainBoxCount: { value: 0 },
    rainTime: { value: 0 },
    rainFall: { value: new THREE.Vector3(0, -8.5, 0) },
    rainCameraVelocity: { value: new THREE.Vector3() },
    rainShutter: { value: RAIN_SHUTTER },
    rainCameraShare: { value: RAIN_CAMERA_SHARE },
    rainPeak: { value: RAIN_PEAK },
    rainBox: { value: new THREE.Vector4(...BANDS) },
    rainAmount: { value: 0 },
    rainViewport: { value: new THREE.Vector2(1920, 1080) },
    rainLights: { value: this.lights },
    rainLightColours: { value: this.colours },
    rainLightBeams: { value: this.beams },
    rainLightSkirts: { value: this.skirts },
    rainLightCount: { value: 0 },
    rainAmbient: { value: new THREE.Color() },
    rainFog: { value: 0 },
    rainGain: { value: 1 },
    rainWidth: { value: 0.0015 },
    rainWind: { value: new THREE.Vector3() },
  };
  private readonly lastCamera = new THREE.Vector3(NaN, NaN, NaN);
  private readonly velocity = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly scratch = new THREE.Vector3();

  constructor() {
    const seeds = new Float32Array(RAIN_DROPS * 4);
    let k = 0;
    for (let band = 0; band < BANDS.length; band++) {
      const count = Math.round(RAIN_DROPS * BAND_SHARE[band]!);
      for (let i = 0; i < count && k < RAIN_DROPS; i++, k++) {
        // Low-discrepancy seeds (R3 sequence) fill each box evenly, no clumps.
        const n = k + 1;
        seeds[k * 4] = (0.5 + n * 0.8191725134) % 1;
        seeds[k * 4 + 1] = (0.5 + n * 0.6710436067) % 1;
        seeds[k * 4 + 2] = (0.5 + n * 0.5497004779) % 1;
        seeds[k * 4 + 3] = band + ((n * 0.7548776662) % 1) * 0.999;
      }
    }
    // A quad per drop: x across the streak (-1, 1), y along it (0 head, 1 tail).
    this.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
    // Counter-clockwise on screen (the across axis is the streak's direction turned left), so front faces.
    this.geometry.setIndex([0, 1, 2, 1, 3, 2]);
    this.geometry.setAttribute('rainSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    this.geometry.instanceCount = k;
    const material = new THREE.ShaderMaterial({
      name: 'Real rain', uniforms: this.uniforms,
      transparent: true, depthWrite: false, depthTest: true, ...ADD_LIGHT_KEEP_ALPHA, fog: false, toneMapped: false,
      vertexShader: /* glsl */ `
        attribute vec4 rainSeed;
        uniform vec3 rainCentre, rainForward, rainFall, rainCameraVelocity;
        uniform vec4 rainBox, rainRepresentation;
        uniform int rainBoxCount;
        uniform float rainTime, rainShutter, rainCameraShare, rainPeak, rainAmount, rainFog, rainGain, rainWidth;
        uniform vec2 rainViewport;
        uniform vec4 rainLights[${RAIN_LIGHTS}];
        uniform vec3 rainLightColours[${RAIN_LIGHTS}];
        uniform vec4 rainLightBeams[${RAIN_LIGHTS}];
        uniform vec2 rainLightSkirts[${RAIN_LIGHTS}];
        uniform vec3 rainWind;
        uniform int rainLightCount;
        uniform vec3 rainAmbient;
        varying vec3 vLight;
        varying float vSide;
        void main() {
          int band = int(rainSeed.w);
          float box = rainBox[band], represents = rainRepresentation[band];
          float jitter = fract(rainSeed.w);
          // The box's centre: ahead of the camera by its depth, or round its light (in the light's beam, half a box on).
          vec3 centre = rainCentre + rainForward * box * ${BAND_AHEAD.toFixed(2)};
          // The light a box drop belongs to: by instance, independent of the rain-rate gate below (at a light rain every
          // light still gets its share).
          int slot = gl_InstanceID % ${LIGHT_BOXES};
          if (band == 3) {
            if (slot >= rainBoxCount) { gl_Position = vec4(2., 2., 2., 1.); vLight = vec3(0.); vSide = 0.; return; }
            vec4 aim = rainLightBeams[slot];
            centre = rainLights[slot].xyz + (aim.w > -.99 ? aim.xyz * box * .5 : vec3(0.));
          }
          // Rain rate: drops beyond the amount are not drawn (collapsed off screen).
          if (jitter > rainAmount) { gl_Position = vec4(2., 2., 2., 1.); vLight = vec3(0.); vSide = 0.; return; }
          // Each drop falls at its own speed (terminal velocity 6-9 m/s for 1-3 mm drops); the wind's drift is integrated
          // over time (rainWind), so the drawn streak follows the drop's actual velocity.
          float speed = .8 + .35 * fract(jitter * 7.31);
          vec3 fall = vec3(rainFall.x, rainFall.y * speed, rainFall.z);
          vec3 seeded = rainSeed.xyz * box + vec3(0., rainFall.y * speed * rainTime, 0.) + rainWind;
          vec3 world = centre + mod(seeded - centre, box) - .5 * box;
          // The streak: where the drop is and where it was, relative to the camera (its share), during the exposure.
          vec3 relative = fall - rainCameraVelocity * rainCameraShare;
          vec4 head = projectionMatrix * viewMatrix * vec4(world, 1.);
          vec4 tail = projectionMatrix * viewMatrix * vec4(world - relative * rainShutter, 1.);
          float distance = -(viewMatrix * vec4(world, 1.)).z;
          if (head.w < .3 || tail.w < .3 || distance < .35) { gl_Position = vec4(2., 2., 2., 1.); vLight = vec3(0.); vSide = 0.; return; }
          vec2 halfView = rainViewport * .5;
          vec2 sh = head.xy / head.w * halfView, st = tail.xy / tail.w * halfView;
          vec2 along = sh - st;
          // The streak's own direction however short (a sub-pixel streak padded the wrong way collapsed to nothing).
          float streak = length(along);
          vec2 dir = streak > 1e-4 ? along / streak : vec2(0., -1.);
          vec2 across = vec2(-dir.y, dir.x);
          // The drop's true width in pixels; drawn at least a pixel wide with its light thinned to keep the energy.
          float pixelsPerMetre = halfView.y * projectionMatrix[1][1] / distance;
          float width = rainWidth * pixelsPerMetre;
          vec4 clip = position.y < .5 ? head : tail;
          // Half a pixel past each end, so a short streak is still a dot.
          vec2 pad = dir * (position.y < .5 ? .5 : -.5);
          clip.xy += (across * position.x * max(width, 1.) * .5 + pad) / halfView * clip.w;
          gl_Position = clip;
          vSide = position.x;
          // Light the drop: every light near it, inverse square, scattered forward (Henyey-Greenstein, g .7) when the
          // light stands behind the drop as the camera sees it, a little all round.
          vec3 view = normalize(world - cameraPosition), light = vec3(0.);
          for (int i = 0; i < ${RAIN_LIGHTS}; i++) {
            if (i >= rainLightCount) break;
            vec3 to = rainLights[i].xyz - world;
            float d = length(to);
            vec3 l = to / max(d, 1e-3);
            // Inside the light's beam only (a head lamp lights nothing behind its housing).
            vec4 beam = rainLightBeams[i];
            float along = dot(-l, beam.xyz);
            vec2 skirt = rainLightSkirts[i];
            float inBeam = max(smoothstep(beam.w - .05, beam.w + .05, along), skirt.x * smoothstep(skirt.y - .05, skirt.y + .05, along));
            float phase = .0406 / pow(1.49 - 1.4 * dot(l, view), 1.5);
            light += rainLightColours[i] * (rainLights[i].w / max(d * d, .25) * phase * inBeam);
          }
          // The exposure spreads the drop's light along its streak: the drop's area over the streak's drawn area (the
          // cross profile keeps .6 of a full-width quad), so a fast or far streak is fainter per pixel and no floor
          // makes energy.
          // (The drawn length is the true streak plus the half pixel padded at each end.)
          float coverage = min(1., 3.14159 * width * width / (4. * max(1., width) * (length(along) + 1.) * .6));
          float air = exp(-pow(rainFog * distance, 2.));
          float near = smoothstep(1., 2.5, distance);
          vLight = (light + rainAmbient) * rainGain * represents * coverage * air * near;
          // No line brighter than the halo it crosses.
          vLight *= min(1., rainPeak / max(dot(vLight, vec3(.2126, .7152, .0722)), 1e-6));
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vLight;
        varying float vSide;
        void main() {
          // A soft cross-section (no hard white line).
          float profile = 1. - smoothstep(.2, 1., abs(vSide));
          gl_FragColor = vec4(vLight * profile, 1.);
        }`,
    });
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.name = 'Real rain';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 20;
    this.mesh.visible = false;
    // Drawn by the pipeline after the world's anti-aliasing and reflections (no ghosts, never mirrored twice), depth
    // tested against the world and the cars (real/late.ts).
    this.mesh.layers.set(REAL_LATE_LAYER);
  }

  /**
   * This frame's rain. `amount` 0..1 (0 hides it), `wind` the world wind (m/s, horizontal), the lights near the camera
   * (lamp lenses, shop fronts, head lamps: colour times intensity in cd), the ambient light a drop scatters from the sky
   * and the fog density. `still` freezes the fall (reduced motion); `reset` (a cut, or a world rebuilt) starts over as
   * a fresh load does (`reset()`). Only the first `lightCount` lights are read (the caller's pool is reused, not sliced,
   * each frame).
   */
  update(camera: THREE.PerspectiveCamera, width: number, height: number, time: number, dt: number, amount: number, wind: THREE.Vector3,
    lights: readonly RainLight[], ambient: THREE.Color, fogDensity: number, gain: number, still: boolean, reset: boolean,
    lightCount = lights.length): void {
    if (reset) this.reset();
    this.mesh.visible = amount > 0.001;
    if (!this.mesh.visible) { this.lastCamera.set(NaN, NaN, NaN); return; }
    const u = this.uniforms;
    // The camera's velocity, smoothed (the streaks lean with it); a cut or a still frame has none.
    if (reset || still || !Number.isFinite(this.lastCamera.x) || !(dt > 0)) this.velocity.set(0, 0, 0);
    else {
      const measured = this.scratch.subVectors(camera.position, this.lastCamera).divideScalar(dt);
      if (measured.length() > 120) measured.set(0, 0, 0);
      this.velocity.lerp(measured, 1 - Math.exp(-dt * 12));
    }
    this.lastCamera.copy(camera.position);
    u.rainCameraVelocity.value.copy(this.velocity);
    camera.getWorldDirection(this.forward);
    // The depth bands' boxes wrap round points ahead of the camera (the shader centres each by its size).
    u.rainCentre.value.copy(camera.position);
    u.rainForward.value.copy(this.forward);
    u.rainTime.value = still ? 0 : time;
    u.rainFall.value.set(wind.x, -8.2, wind.z);
    // The wind's drift so far (integrated, so a gust bends the streaks without teleporting the drops).
    if (!still && dt > 0 && dt < 0.25) u.rainWind.value.addScaledVector(wind, dt);
    u.rainAmount.value = Math.min(Math.max(amount, 0), 1);
    u.rainViewport.value.set(width, height);
    let count = 0;
    for (let i = 0; i < Math.min(lightCount, lights.length); i++) {
      const light = lights[i]!;
      if (count >= RAIN_LIGHTS || !(light.intensity > 0)) continue;
      this.lights[count]!.set(light.position.x, light.position.y, light.position.z, light.intensity);
      this.colours[count]!.set(light.colour.r, light.colour.g, light.colour.b);
      this.beams[count]!.set(light.direction.x, light.direction.y, light.direction.z, light.cone);
      this.skirts[count]!.set(light.skirt ?? 0, light.outer ?? 1);
      count++;
    }
    u.rainLightCount.value = count;
    u.rainBoxCount.value = Math.min(count, LIGHT_BOXES);
    u.rainAmbient.value.copy(ambient);
    u.rainFog.value = fogDensity;
    u.rainGain.value = gain;
  }

  /**
   * Forgets the rain's history: the camera's last position and velocity and the wind's drift so far (round 27 pass 5:
   * the drift kept accumulating through a rebuilt or switched world, so its streaks differed from a fresh load's, FRAME's
   * switch proofs at Tokyo and Kyoto).
   */
  reset(): void {
    this.uniforms.rainWind.value.set(0, 0, 0);
    this.velocity.set(0, 0, 0);
    this.lastCamera.set(NaN, NaN, NaN);
  }

  dispose(): void { this.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
