import * as THREE from 'three';
import { REAL_LATE_LAYER } from './late';
import { createWetLights, WET_LIGHT_GLSL } from './wet-lights';
import { ADD_LIGHT_KEEP_ALPHA } from './light-halos';

/**
 * Rain you can see (round 26, LIGHT): falling drops in the space between things, as a photograph at 1/40 s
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
 * Cost: one draw, up to RAIN_DROPS instances (4 vertices of work each incl. the light loop over RAIN_LIGHTS), fragment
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
 * The exposure at rest (s), shortened as the car accelerates. A night photograph's 1/40 s draws each drop as a long, thin, faint line:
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
export const RAIN_PEAK = 0.19;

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
  skirt?: number; outer?: number; headlamp?: boolean;
}

export class RealRain {
  readonly mesh: THREE.Mesh;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly lights = Array.from({ length: RAIN_LIGHTS }, () => new THREE.Vector4());
  private readonly colours = Array.from({ length: RAIN_LIGHTS }, () => new THREE.Vector3());
  private readonly beams = Array.from({ length: RAIN_LIGHTS }, () => new THREE.Vector4(0, -1, 0, -1));
  private readonly skirts = Array.from({ length: RAIN_LIGHTS }, () => new THREE.Vector2(0, 1));
  readonly wetLights = createWetLights();
  readonly uniforms = {
    ...this.wetLights.uniforms,
    rainRepresentation: { value: new THREE.Vector4(...rainRepresentation()) },
    rainBoxCount: { value: 0 },
    rainTime: { value: 0 },
    rainFall: { value: new THREE.Vector3(0, -8.5, 0) },
    rainCameraVelocity: this.wetLights.uniforms.wetCameraVelocity,
    rainCameraTurn: this.wetLights.uniforms.wetCameraTurn,
    rainLampShare: { value: 1 },
    rainShutter: { value: RAIN_SHUTTER },
    rainCameraShare: { value: RAIN_CAMERA_SHARE },
    rainPeak: { value: RAIN_PEAK },
    rainBox: { value: new THREE.Vector4(...BANDS) },
    rainAmount: { value: 0 },
    rainViewport: this.wetLights.uniforms.wetViewport,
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
  private lastCameraTime = NaN;
  private readonly forward = new THREE.Vector3();
  private readonly lastForward = new THREE.Vector3(0, 0, -1);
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
        // A few large drops among many fine ones. Pack the relative diameter
        // into the band's fraction. E[diameter²] ≈ 1 preserves the rain rate.
        const q = (n * 0.7548776662) % 1;
        seeds[k * 4 + 3] = band + .5 * (.54 + 1.19 * q * q);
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
        #define WET_RAIN_SHUTTER
        float rainElapsed;
        ${WET_LIGHT_GLSL}
        attribute vec4 rainSeed;
        uniform vec3 rainFall, rainCameraVelocity, rainCameraTurn;
        uniform vec4 rainBox, rainRepresentation;
        uniform int rainBoxCount;
        uniform float rainTime, rainShutter, rainCameraShare, rainLampShare, rainPeak, rainAmount, rainFog, rainGain, rainWidth;
        uniform vec2 rainViewport;
        uniform vec4 rainLights[${RAIN_LIGHTS}];
        uniform vec3 rainLightColours[${RAIN_LIGHTS}];
        uniform vec4 rainLightBeams[${RAIN_LIGHTS}];
        uniform vec2 rainLightSkirts[${RAIN_LIGHTS}];
        uniform vec3 rainWind;
        uniform int rainLightCount;
        uniform vec3 rainAmbient;
        varying vec3 vLight;
        varying vec4 vDrop;
        void main() {
          gl_Position = vec4(2., 2., 2., 1.);
          vLight = vec3(0.);
          vDrop = vec4(0.);
          // The rate gate and diameter are independent. Even a light shower
          // has an occasional large drop and a share in each light box.
          float rate = fract(dot(rainSeed.xyz, vec3(17., 73., 131.)));
          // Admit a small range gradually as a shower starts and stops.
          // The ramp is centred on the threshold to preserve mean density.
          float ramp = min(.04, min(rainAmount, 1. - rainAmount));
          if (rate > rainAmount + ramp) return;
          float wet = ramp > 0. ? 1. - smoothstep(rainAmount - ramp, rainAmount + ramp, rate) : 1.;
          int band = int(rainSeed.w);
          float box = rainBox[band], represents = rainRepresentation[band];
          float diameter = 2. * fract(rainSeed.w);
          // Wrap around the lens being drawn. The rear camera looks into
          // the opposite half of the same world-space drop distribution.
          vec3 forward = vec3(0.,0.,-1.) * mat3(viewMatrix);
          vec3 centre = cameraPosition + forward * box * ${BAND_AHEAD.toFixed(2)};
          int slot = gl_InstanceID % ${LIGHT_BOXES};
          if (band == 3) {
            if (slot >= rainBoxCount) return;
            vec4 aim = rainLightBeams[slot];
            centre = rainLights[slot].xyz + (aim.w > -.99 ? aim.xyz * box * .5 : vec3(0.));
          }
          // The heavy drops fall fastest and resist the crosswind. Apply
          // the same drag to wind displacement and instantaneous velocity.
          float size = diameter - .54;
          float speed = .62 + .88 * size / (1. + .95 * size);
          float drag = 1.21 - .24 * diameter;
          vec3 fall = rainFall * vec3(drag, speed, drag);
          vec3 seeded = rainSeed.xyz * box + vec3(0., fall.y * rainTime, 0.) + rainWind * drag;
          // A few centimetres of lateral drift in the moving air. Its
          // derivative bends the exposure continuously with the trajectory.
          float omega = 3.2 + 4.1 * rainSeed.x;
          float drift = 6.283185 * rainSeed.z + omega * rainTime;
          vec2 sway = .085 * drag * vec2(cos(drift), sin(drift));
          seeded.xz += sway;
          fall.xz += omega * vec2(-sway.y, sway.x);
          vec3 local = mod(seeded - centre, box) - .5 * box;
          vec3 world = centre + local;
          vec4 eye = viewMatrix * vec4(world, 1.);
          float distance = -eye.z;
          if (distance < .65) return;
          // The sparsely sampled middle and far volumes can overlap the
          // lens. Never draw a single foreground streak worth 400 drops.
          if (band == 1 || band == 2) {
            float depth = distance / rainBox[band - 1];
            represents = mix(rainRepresentation.x, represents, smoothstep(.34, .86, depth));
          }
          // Follow the camera through bends, limiting the angular sweep
          // of distant drops. Keep each end's own depth for occlusion.
          vec3 turn = cross(rainCameraTurn, world - cameraPosition) * min(1., 12. / distance);
          vec3 relative = fall - (rainCameraVelocity + turn) * rainCameraShare;
          vec4 head = projectionMatrix * eye;
          vec4 tail = projectionMatrix * (eye - vec4(mat3(viewMatrix) * relative * rainShutter, 0.));
          if (tail.w < .3) return;
          vec2 halfView = rainViewport * .5;
          vec2 sh = head.xy / head.w * halfView, st = tail.xy / tail.w * halfView;
          vec2 along = sh - st;
          // The streak's own direction however short (a sub-pixel streak padded the wrong way collapsed to nothing).
          float streak = length(along);
          vec2 dir = streak > 1e-4 ? along / streak : vec2(0., -1.);
          vec2 across = vec2(-dir.y, dir.x);
          // Filter over two pixels so a subpixel line shares energy across
          // adjacent pixels as it moves. Nearby drops slip out of focus.
          float pixelsPerMetre = halfView.y * projectionMatrix[1][1] / distance;
          float width = rainWidth * diameter * pixelsPerMetre;
          // A foreground circle of confusion for an 11 mm entrance pupil
          // and a focus distance of 4.5 m. It scales with the actual lens.
          float blur = min(.018 * rainViewport.y, .011 * pixelsPerMetre * max(0., 1. - distance / 4.5));
          float footprint = sqrt(4. + width * width + blur * blur);
          vec2 border = halfView + footprint;
          if (any(greaterThan(min(sh, st), border)) || any(lessThan(max(sh, st), -border))) return;
          vec4 clip = position.y < .5 ? head : tail;
          vec2 pad = dir * (.5 - position.y) * footprint;
          clip.xy += (across * position.x * footprint * .5 + pad) / halfView * clip.w;
          gl_Position = clip;
          // Light the drop: every light near it, inverse square, scattered forward (Henyey-Greenstein, g .7) when the
          // light stands behind the drop as the camera sees it, a little all round.
          // Two-point Gauss integration inside the exposure. Sampling at
          // the very ends often misses a narrow beam between them.
          float elapsed = mix(.211325, .788675, position.y) * rainShutter;
          vec3 sampleAt = world - fall * elapsed;
          vec3 view = normalize(world - cameraPosition - relative * elapsed);
          vec3 light = vec3(0.);
          for (int i = 0; i < ${RAIN_LIGHTS}; i++) {
            if (i >= rainLightCount) break;
            // Headlamp boxes concentrate drops in the beams. Evaluate the
            // paired cutoff once below, without adding two generic spots.
            if (rainLightSkirts[i].x < 0. && wetPairCount > 0) continue;
            vec3 to = rainLights[i].xyz - sampleAt;
            float d = length(to);
            vec3 l = to / max(d, 1e-3);
            // Inside the light's beam only (a head lamp lights nothing behind its housing).
            vec4 beam = rainLightBeams[i];
            float along = dot(-l, beam.xyz);
            vec2 skirt = rainLightSkirts[i];
            float inBeam = max(smoothstep(beam.w - .05, beam.w + .05, along), skirt.x * smoothstep(skirt.y - .05, skirt.y + .05, along));
            // A broad shoulder from the flattened larger drops catches
            // shop light outside the narrow forward peak. Keep ambient
            // and the near-lens veil unchanged.
            float mu = clamp(dot(l, view), -1., 1.);
            float forwardPeak = .0406 / pow(1.49 - 1.4 * mu, 1.5);
            float shoulder = (.024 + .048 * smoothstep(.8, 1.42, diameter))
              * smoothstep(-.65, .85, mu);
            float phase = forwardPeak + shoulder;
            light += rainLightColours[i] * (rainLights[i].w / max(d * d, .25) * phase * inBeam);
          }
          // Moving lamps have a different position at each shutter sample.
          // The same defocus applies to every colour, including stop lamps
          // between the camera and the bumper in a close tracking shot.
          rainElapsed = elapsed * rainLampShare;
          light += 3.6 * beamOnWater(sampleAt, view) + .145 * tailOnWater(sampleAt, view);
          // The drop focuses a small part of the light along its trail.
          // Keep its place fixed to the seed. Unresolved drops and blurred
          // foreground streaks lose this detail.
          float focus = smoothstep(3., 12., streak / footprint) * (1. - blur / footprint);
          float glint = focus * (.16 + .71 * smoothstep(.55, 1.5, diameter));
          vDrop = vec4(position.xy, .23 + .48 * rainSeed.y, glint);
          // Disk area over exposed area. The soft width and shutter
          // profiles integrate to about .5 and .72 respectively.
          float area = footprint * (streak + footprint) * .36;
          float coverage = min(1., .785398 * width * width / area);
          // Fade wraps on all six faces. This window admits 86% of each
          // box's volume, so keep the same average density in the overlap.
          vec3 edge = abs(local) / box;
          float window = 1. - smoothstep(.45, .5, max(edge.x, max(edge.y, edge.z)));
          float air = exp(-pow(rainFog * distance, 2.));
          float near = smoothstep(.65, 1.9, distance);
          vLight = (light + rainAmbient) * rainGain * represents * coverage * air / .86;
          // A soft shoulder keeps differences between bright drops and
          // leaves room for the strongest glint under the luminance cap.
          float level = dot(vLight, vec3(.2126, .7152, .0722)) * (1. + .72 * glint) / max(rainPeak, 1e-6);
          vLight *= inversesqrt(1. + level * level) * near * window * wet;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vLight;
        varying vec4 vDrop;
        void main() {
          float profile = 1. - smoothstep(0., 1., abs(vDrop.x));
          profile *= smoothstep(0., .2, vDrop.y) * (1. - smoothstep(.64, 1., vDrop.y));
          float glint = 1. - smoothstep(0., .18, abs(vDrop.y - vDrop.z));
          profile *= 1. + vDrop.w * (.96 * glint - .24);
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
    const u = this.uniforms;
    // The tyres can keep throwing spray after the rain stops. Keep their
    // shared camera motion and viewport current even with this draw hidden.
    const velocity = u.rainCameraVelocity.value, turn = u.rainCameraTurn.value;
    camera.getWorldDirection(this.forward);
    const travel = this.scratch.subVectors(camera.position, this.lastCamera);
    // Redrawing the same instant must keep the same shutter, even when the
    // rain draw is hidden. A seek or a new camera pose still resets it.
    if (still || !(dt >= 0 && dt < .25) || !(travel.lengthSq() <= (120 * dt) ** 2)
      || this.forward.dot(this.lastForward) < .9 || (dt === 0 && (time !== this.lastCameraTime || !this.forward.equals(this.lastForward)))) {
      velocity.set(0, 0, 0);
      turn.set(0, 0, 0);
    } else if (dt > 0) {
      const blend = 1 - Math.exp(-dt * 12);
      velocity.lerp(travel.divideScalar(dt), blend);
      turn.lerp(this.scratch.crossVectors(this.lastForward, this.forward).divideScalar(dt).clampLength(0, 1.25), blend);
    }
    this.lastCameraTime = time;
    this.lastCamera.copy(camera.position);
    this.lastForward.copy(this.forward);
    u.rainViewport.value.set(width, height);
    // Shorten the exposure at racing speed and ease the camera's recorded
    // translation toward a limit, so distant rain retains a downward fall.
    const speed = velocity.length();
    u.rainShutter.value = RAIN_SHUTTER * (1 - .42 * THREE.MathUtils.smoothstep(speed, 8, 56));
    u.rainCameraShare.value = RAIN_CAMERA_SHARE / Math.sqrt(1 + (speed / 46) ** 2);
    // A stationary roadside camera records a full pass. When tracking a
    // car, compress lamp travel by the same fraction as camera travel.
    u.rainLampShare.value = still ? 0 : THREE.MathUtils.lerp(1, u.rainCameraShare.value, THREE.MathUtils.smoothstep(speed, 0, 14));
    u.rainAmount.value = THREE.MathUtils.clamp(amount, 0, 1);
    if (!this.mesh.visible) return;
    u.rainTime.value = still ? 0 : time;
    u.rainFall.value.set(wind.x, -8.2, wind.z);
    // The wind's drift so far (integrated, so a gust bends the streaks without teleporting the drops).
    if (!still && dt > 0 && dt < 0.25) u.rainWind.value.addScaledVector(wind, dt);
    let count = 0;
    for (let i = 0; i < Math.min(lightCount, lights.length); i++) {
      const light = lights[i]!;
      if (count >= RAIN_LIGHTS || !(light.intensity > 0)) continue;
      this.lights[count]!.set(light.position.x, light.position.y, light.position.z, light.intensity);
      this.colours[count]!.set(light.colour.r, light.colour.g, light.colour.b);
      this.beams[count]!.set(light.direction.x, light.direction.y, light.direction.z, light.cone);
      this.skirts[count]!.set(light.headlamp ? -1 : light.skirt ?? 0, light.outer ?? 1);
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
    this.uniforms.rainCameraVelocity.value.set(0, 0, 0);
    this.uniforms.rainCameraTurn.value.set(0, 0, 0);
    this.uniforms.rainCameraShare.value = RAIN_CAMERA_SHARE;
    this.uniforms.rainLampShare.value = 1;
    this.uniforms.rainShutter.value = RAIN_SHUTTER;
    this.lastCamera.set(NaN, NaN, NaN);
    this.lastCameraTime = NaN;
  }

  dispose(): void { this.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
