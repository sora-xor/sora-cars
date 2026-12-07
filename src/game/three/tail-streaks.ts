import * as THREE from 'three';
import type { CarModel } from './car';
import { isRealPicture } from './graphics';
import { pavingUniforms } from './paving-joints';
import { carLayerInputs, carsOptions, lampRadiance, realSsrStrength, ssrLampCarry } from './real/car-layer';
import { realFrame } from './real/frame';
import { REAL_LATE_LAYER } from './real/late';

/**
 * Wet roads mirror the cars' tail lamps in long red streaks running from
 * each lamp toward the camera, as a light's reflection in wet asphalt does
 * (straight down the screen under the lamp; the user's rain-night target):
 * two soft additive bands on the road per car, strongest at the lamp, as
 * strong as the road is wet. Presentation only; kept apart from the car
 * groups so the pixel-art car stages never take them for bodywork.
 */
/** Refine round 4: WIDTH .4 (was .26), about the lamp cluster's own width, as the repaints draw each car's twin streaks. */
const LAMP = { x: .55, z: -2.02 } as const, WIDTH = .4;
/**
 * Each streak starts this far under the car: from the chase camera the road
 * just behind the bumper shows through the gap under the rear overhang, in
 * the car's shadow, and a streak starting at the bumper line read as floating
 * a hand's width below the car. Starting beneath it, the streak runs out from
 * under the bumper as the concept's do.
 */
const UNDER = .9, LENGTH = 7 + UNDER;
/**
 * Round 22 (cars): a braking car's streaks run this much longer and wider (the car model's `userData.tailLamp`, as the
 * pixel-art lamp drawing reads it); 1, 1 draws every streak alike, as before.
 */
export const tailBrake = { length: 1.3, width: 1.2 };
/**
 * Round 25 (cars, `carTailReflect`): each lamp's reflection keeps the lens's own width (round 24's fine branch capped
 * the whole streak, fringe included, to wetFineWidth cells: from the chase camera every car stood on two red threads
 * running to the frame's edge). A 2-3 cell hot core under the lens, a red shoulder as wide as the lens, broken into
 * ripple patches that let more asphalt through away from the bumper. Per instance (the flat plane's unused height
 * scale carries it): brighter and wider under braking, dimmer behind a smoked lens, and faded out as the rear lens
 * turns away from the camera (from the side or the nose a rear lamp lays no streak toward the viewer).
 */
export const TAIL_REFLECT = {
  /** Rear-lens facing (cosine toward the camera) where the reflection starts / is whole. */
  facing: [.1, .4] as const,
  /** Brightness under braking and behind a smoked lens. */
  braking: 1.3, smoked: .62,
  /** Share of the plane's length the reflection runs: it fades out before the camera. */
  reach: .78,
} as const;
/** The rear lens's facing toward the camera as the reflection's fade (0 hidden .. 1 whole). */
export function tailFacingFade(facing: number): number {
  const [a, b] = TAIL_REFLECT.facing;
  const t = Math.min(Math.max((facing - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
}

/**
 * Round 26 (the real picture): a tail lamp's reflection's peak radiance (scene-linear), the lamp's own radiance
 * (real/car-layer.ts lampRadiance) times the wet road's reflectance toward a low camera (`streakReflect`) and the
 * `streaks` gain, less the share the pipeline's screen-space reflections already carry (`ssrCarry`, real/car-layer.ts
 * ssrLampCarry, trusted by `streakSsr`): never both at full strength. A smoked lens is dimmer. Pure.
 */
export function realStreakGain(night: number, braking: boolean, smoked: boolean,
  options: Pick<typeof carsOptions, 'lampTail' | 'lampBrake' | 'lampDay' | 'streaks' | 'streakReflect' | 'streakSsr'> = carsOptions,
  ssrCarry = 0): number {
  const carried = THREE.MathUtils.clamp((Number.isFinite(ssrCarry) ? ssrCarry : 0) * Math.max(0, options.streakSsr), 0, 1);
  const share = Math.max(0, options.streaks) * Math.max(0, options.streakReflect) * (1 - carried);
  return lampRadiance(night, braking ? 1 : 0, options) * share * (smoked ? TAIL_REFLECT.smoked : 1);
}

/** Round 26: the rear lens's height above the road and its own height (m), for its place and size on screen. */
const LENS_Y = .75, LENS_HEIGHT = .14;
/** Round 26: the head lamps' place (car-local, m; +z is the nose) and the streak tints (instance colour g: 0 red, 1 white). */
const HEAD = { x: .6, z: 2.02 } as const;
const TAIL_TINT = new THREE.Color(1, 0, 0), HEAD_TINT = new THREE.Color(1, 1, 1), NO_TINT = new THREE.Color(1, 1, 1);

/**
 * Round 26: the tail lamps' glow in the rain (the real picture's late layer, after the pixel cars): a soft red halo
 * around each lit lens, its radius (m), how far it sits in front of the lens toward the camera (m, so the car's own
 * depth never hides it), and little light over the lens itself (the drawn cells stay readable).
 */
const GLOW = { radius: .6, toward: .35 } as const;
const GLOW_VERTEX = /* glsl */ `
varying vec2 vQuad;
varying float vGain;
void main() {
  // A camera-facing quad at the instance's position; its brightness rides in the instance's x scale.
  vGain = length(instanceMatrix[0].xyz);
  vQuad = position.xy * 2.;
  vec4 centre = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.);
  centre.xy += position.xy * ${(GLOW.radius * 2).toFixed(3)};
  gl_Position = projectionMatrix * centre;
}`;
const GLOW_FRAGMENT = /* glsl */ `
varying vec2 vQuad;
varying float vGain;
void main() {
  float r2 = dot(vQuad, vQuad);
  float glow = max(exp(-r2 * 3.5) - .55 * exp(-r2 * 30.), 0.) * (1. - smoothstep(.8, 1., r2));
  gl_FragColor = vec4(vec3(1., .07, .04) * vGain * glow, 1.);
}`;

/**
 * Round 26: the real picture's streak, smooth (no art cells): a gaussian across the lens's width with a hot
 * orange-white core near the bumper, a long falloff toward the camera, and broad world-space ripple bands (the wet
 * asphalt's waves) that brighten and dim it farther out. Its brightness rides in the plane's height scale.
 */
const REAL_STREAK = /* glsl */ `{
          // Road-fixed ripple bands (the wet asphalt's waves, ~.3 m deep): each band its own brightness and a small
          // sideways shift, soft gaps between them; solid under the bumper, more broken toward the camera.
          float y = vStreak.y;
          float along = dot(vStreakWorld, vStreakAxis);
          float phase = along / .3;
          float band = floor(phase);
          float h1 = fract(sin(band * 12.9898 + 4.1) * 43758.5453), h2 = fract(sin(band * 78.233 + 1.7) * 43758.5453);
          float broken = smoothstep(.06, .45, y);
          float x = (vStreak.x - .5) * 2. - (h2 - .5) * .5 * broken;
          float across = exp(-x * x * 7.);
          float core = exp(-x * x * 40.) * (1. - smoothstep(0., .35, y));
          float gap = smoothstep(0., .22, fract(phase)) * (1. - smoothstep(.72, 1., fract(phase)));
          float bandLevel = mix(1., mix(.08, 1., h1 * h1) * mix(.35, 1., gap), broken);
          float fall = pow(max(1. - y / .94, 0.), 1.5) * smoothstep(0., .06, y);
          float level = vStreakGain * fall * across * bandLevel;
          vec3 tint = mix(vec3(1., .05, .035), vec3(1., .3, .1), core + .35 * (1. - broken) * across);
#ifdef USE_COLOR
          tint = mix(tint, mix(vec3(1., .86, .66), vec3(1., .96, .88), core), vColor.g);
#endif
          gl_FragColor = vec4(tint * level, opacity);
          return;
        }`;

export class TailStreaks {
  readonly mesh: THREE.InstancedMesh;
  /** Round 26: the tail lamps' glow on the real picture's late layer (a child of `mesh`). */
  readonly glow: THREE.InstancedMesh;
  private readonly glowAt = new THREE.Vector3();
  private readonly glowScale = new THREE.Vector3();
  private readonly noTurn = new THREE.Quaternion();
  private readonly material: THREE.MeshBasicMaterial;
  private readonly matrix = new THREE.Matrix4();
  private readonly lamp = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly one = new THREE.Vector3(1, 1, 1);
  private readonly reach = new THREE.Vector3(1, 1, 1);
  /** Scene pixels per art cell while the pixel-art renderer draws (0 otherwise): the streak breaks on art-pixel rows. */
  private readonly artCell = { value: 0 };
  /** 1 while the pixel-art renderer paints the wet road (round twenty-one, wetPaint): the streak is drawn in its tones. */
  private readonly paint = { value: 0 };
  private readonly fineWidth = { value: 0 };
  /** Round 25: 1 draws the lens-wide reflection (carTailReflect), 0 the earlier branches exactly. */
  private readonly lookUniform = { value: 0 };
  private readonly rear = new THREE.Vector3();
  private readonly toCamera = new THREE.Vector3();
  private readonly lens = new THREE.Vector3();
  /** Round 26: the real picture's smooth streaks (follows the picture: a race world outlives a switch of picture). */
  private real: boolean;

  constructor(capacity = 16) {
    // Flat on the road, running back from the lamp (uv.y 0 at the lamp, 1 at the far end).
    const geometry = new THREE.PlaneGeometry(WIDTH, LENGTH); geometry.rotateX(-Math.PI / 2); geometry.translate(0, 0, -LENGTH / 2);
    this.material = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .035, .03), transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.material.name = 'Wet-road tail lamp streaks';
    // Round 26 (the real picture; update() follows a switch of picture): a light mirrored in wet asphalt as a photograph shows it,
    // smooth HDR radiance added to the world pass without touching its alpha (the real picture's gloss channel).
    this.real = isRealPicture();
    this.applyPicture();
    this.material.onBeforeCompile = shader => {
      shader.uniforms.tailArtCell = this.artCell;
      shader.uniforms.tailPaint = this.paint;
      shader.uniforms.tailFineWidth = this.fineWidth;
      shader.uniforms.tailLook = this.lookUniform;
      shader.uniforms.tailTravel = pavingUniforms.soraPavingTravel;
      shader.vertexShader = shader.vertexShader.replace('void main() {', `varying vec2 vStreak, vStreakWorld;
varying float vStreakGain;
void main() {
  vStreak = uv;
  // Round 25: the flat plane's height scale is its brightness (braking, smoked lens, facing).
  vStreakGain = length(instanceMatrix[1].xyz);
  vStreakWorld = (modelMatrix * instanceMatrix * vec4(position, 1.)).xz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `uniform float tailArtCell, tailPaint, tailFineWidth, tailLook;
uniform vec2 tailTravel;
varying vec2 vStreak, vStreakWorld;
varying float vStreakGain;
// Cycles per metre. Attenuate each world-space ripple over its art-cell footprint
// and the camera's travel per tick before it can alias into a blinking gap.
float tailRipple(vec2 frequency) {
  float phase = dot(vStreakWorld, frequency);
  float cycles = max(fwidth(phase) * tailArtCell, abs(dot(tailTravel, frequency)));
  return cos(6.2831853 * fract(phase)) * (1. - smoothstep(.12, .48, cycles));
}
void main() {`)
        // A long red streak, as a light mirrored in wet asphalt (the user's concept and the cutscene-style repaint
        // of a race frame): a hot yellow core down its axis near the lamp, saturated red either side, ragged edges
        // row by row and small dark holes through it, more toward the far end; solid out from under the bumper.
        // In pixel art its rows are the art grid's screen rows, and some whole rows go dark: the wet road's ripples
        // break it into horizontal strokes as they break every reflection (refine round 4 waves).
        // Round twenty-one (the painted wet road; Codex's critique named this mesh as the red ladder under each bumper:
        // whole art rows dropped to 12%): with tailPaint the streak is a bell about its axis, hottest at the lamp, in
        // five tones (pink-white core, orange-red, red, deep red, a dark red fringe), broken along ripple bands as the
        // pixel pass breaks every other reflection: bands two or three art rows deep whose stretches (5-12 cells) shift
        // sideways, step in level, crack along their first row or, a share of them, drop to dark road. Art cells on
        // screen, so it holds still under a still car.
        .replace('#include <alphamap_fragment>', /* glsl */ `#include <alphamap_fragment>${this.real ? `
        ${REAL_STREAK}` : ''}
        if (tailLook > .5 && tailPaint > .5 && tailArtCell > 0.) {
          // Round 25 (cars): the lens's own width. Ripple bands on the art grid's screen rows (2-3 rows deep, their
          // stretches 4-10 cells long shifting a cell sideways or dropping to the asphalt), as round 21's; a hot core
          // 2-3 cells wide under the lens near the bumper, a red shoulder across the lens, more of the asphalt showing
          // through farther from the bumper; nothing past TAIL_REFLECT.reach of the plane.
          vec2 art = floor(gl_FragCoord.xy / tailArtCell);
          float wander = fract(sin(floor(art.x / 9.) * 91.7) * 43758.5453), wanderNext = fract(sin((floor(art.x / 9.) + 1.) * 91.7) * 43758.5453);
          float v = art.y / 2.4 + mix(wander, wanderNext, smoothstep(0., 1., fract(art.x / 9.))) * 1.4;
          float band = floor(v);
          float span = mix(4., 10., fract(sin(band * 12.9898) * 43758.5453));
          float stretch = floor((art.x + fract(sin(band * 78.233) * 43758.5453) * span) / span);
          float roll = fract(sin(dot(vec2(band, stretch), vec2(12.9898, 78.233)) + 17.31) * 43758.5453);
          float roll2 = fract(sin(dot(vec2(band, stretch), vec2(39.346, 11.135))) * 43758.5453);
          float cellUv = max(length(vec2(dFdx(vStreak.x), dFdy(vStreak.x))) * tailArtCell, 1e-5);
          float x = abs(vStreak.x - .5 - floor((roll2 - .5) * 3. + .5) * cellUv) * 2.;
          float y = vStreak.y / ${TAIL_REFLECT.reach.toFixed(3)};
          float coreHalf = 2.5 * cellUv;
          float core = (1. - smoothstep(coreHalf, coreHalf + 2. * cellUv, x)) * (1. - smoothstep(.12, .5, y));
          float shoulder = exp(-2.2 * x * x) * (1. - x * x);
          // Away from the bumper more of each band's stretches drop to the asphalt.
          float drop = .18 + .4 * smoothstep(.1, .9, y);
          float gain = roll < drop ? mix(.0, .22, roll / drop) : mix(.72, 1.22, (roll - drop) / (1. - drop));
          if (fract(v) * 2.4 < 1. && roll2 < .4) gain *= .14;
          float level = pow(max(1. - y, 0.), 1.35) * smoothstep(0., .04, vStreak.y) * gain * vStreakGain
            * (.95 * shoulder + .55 * core);
          vec3 tone = vec3(.5, .02, .04) * .3 * smoothstep(.06, .08, level);
          tone = mix(tone, vec3(.78, .03, .04) * .6, smoothstep(.14, .18, level));
          tone = mix(tone, vec3(1., .05, .04), smoothstep(.3, .38, level));
          tone = mix(tone, vec3(1., .16, .07) * 1.5, smoothstep(.56, .68, level));
          tone = mix(tone, vec3(1., .42, .2) * 1.9, smoothstep(.84, 1., level));
          diffuseColor.rgb = tone;
          diffuseColor.a *= step(.06, level);
        } else if (tailFineWidth > 0. && tailPaint > .5 && tailArtCell > 0.) {
          // Cap the road reflection by both the lamp mesh's projected width and
          // its art-cell budget. A distant brake light can stay sub-cell wide.
          float cellUv = max(length(vec2(dFdx(vStreak.x), dFdy(vStreak.x))) * tailArtCell, 1e-6);
          float outer = min(.5, .5 * tailFineWidth * cellUv) * (1. - .25 * vStreak.y);
          float x = abs(vStreak.x - .5);
          float fringe = 1. - smoothstep(max(0., outer - cellUv), outer, x);
          float core = 1. - smoothstep(0., outer, x);
          float ripple = .54 * tailRipple(vec2(1.73, .61)) + .46 * tailRipple(vec2(-.53, 2.11));
          float gap = smoothstep(.26, .70, ripple);
          float along = pow(max(0., 1. - vStreak.y), .8) * smoothstep(0., .04, vStreak.y);
          diffuseColor.rgb = mix(vec3(.65, .012, .025), vec3(2.1, .19, .08), core * along);
          diffuseColor.a *= fringe * along * (1. - .89 * gap);
        } else if (tailPaint > .5 && tailArtCell > 0.) {
          vec2 art = floor(gl_FragCoord.xy / tailArtCell);
          float wander = fract(sin(floor(art.x / 9.) * 91.7) * 43758.5453), wanderNext = fract(sin((floor(art.x / 9.) + 1.) * 91.7) * 43758.5453);
          float v = art.y / 2.6 + mix(wander, wanderNext, smoothstep(0., 1., fract(art.x / 9.))) * 1.4;
          float band = floor(v);
          float span = mix(5., 12., fract(sin(band * 12.9898) * 43758.5453));
          float stretch = floor((art.x + fract(sin(band * 78.233) * 43758.5453) * span) / span);
          float roll = fract(sin(dot(vec2(band, stretch), vec2(12.9898, 78.233)) + 17.31) * 43758.5453);
          float roll2 = fract(sin(dot(vec2(band, stretch), vec2(39.346, 11.135))) * 43758.5453);
          float cellUv = max(abs(dFdx(vStreak.x)), 1e-5) * tailArtCell;
          float x = abs(vStreak.x - .5 - floor((roll2 - .5) * 3. + .5) * cellUv) * 2.;
          float gain = roll < .24 ? mix(.1, .28, roll / .24) : mix(.7, 1.3, (roll - .24) / .76);
          if (fract(v) * 2.6 < 1. && roll2 < .4) gain *= .14;
          float level = pow(max(1. - vStreak.y, 0.), 1.15) * exp(-3. * x * x) * (1. - x * x) * gain * 1.2 * smoothstep(0., .04, vStreak.y);
          // Eased thresholds: with hard steps the tones blinked as the car's own sub-cell motion moved the bell.
          vec3 tone = vec3(.5, .02, .04) * .28 * smoothstep(.06, .08, level);
          tone = mix(tone, vec3(.75, .03, .04) * .55, smoothstep(.14, .18, level));
          tone = mix(tone, vec3(1., .05, .04), smoothstep(.3, .38, level));
          tone = mix(tone, vec3(1., .14, .07) * 1.5, smoothstep(.55, .69, level));
          tone = mix(tone, vec3(1., .3, .2) * 1.8, smoothstep(.86, 1.04, level));
          diffuseColor.rgb = tone;
          diffuseColor.a *= step(.06, level);
        } else {
          float row = tailArtCell > 0. ? floor(gl_FragCoord.y / tailArtCell) : floor(vStreak.y * 40.);
          float sway = fract(sin(row * 12.9898) * 43758.5453) - .5, reach = fract(sin(row * 78.233) * 43758.5453);
          float halfWidth = mix(.32, .5, reach) * (1. - .35 * vStreak.y);
          float x = abs(vStreak.x - .5 - sway * .1);
          float body = smoothstep(halfWidth, halfWidth - .12, x);
          float speck = fract(sin(dot(vec2(row, floor(vStreak.x * 8.)), vec2(12.9898, 78.233))) * 43758.5453);
          body *= speck < .3 * smoothstep(.15, 1., vStreak.y) ? 0. : 1.;
          float ripple = fract(sin(row * 3.17 + 1.3) * 43758.5453);
          if (tailArtCell > 0. && ripple < .18 + .3 * smoothstep(.1, .8, vStreak.y)) body *= .12;
          float core = smoothstep(.15, .04, x) * (1. - smoothstep(0., .65, vStreak.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .72, .3), core * .85);
          diffuseColor.a *= body * (1. - vStreak.y) * 1.3;
        }`);
    };
    {
      // Round 26: the streak's axis on the road, for road-fixed ripple bands (the real picture's program only).
      const base = this.material.onBeforeCompile;
      this.material.onBeforeCompile = (shader, renderer) => {
        base.call(this.material, shader, renderer);
        if (!this.real) return;
        shader.vertexShader = shader.vertexShader.replace('void main() {', `varying vec2 vStreakAxis;
void main() {
  vStreakAxis = normalize((modelMatrix * instanceMatrix * vec4(0., 0., -1., 0.)).xz);`);
        shader.fragmentShader = shader.fragmentShader.replace('varying vec2 vStreak, vStreakWorld;', 'varying vec2 vStreak, vStreakWorld, vStreakAxis;');
      };
    }
    this.material.customProgramCacheKey = () => this.real ? 'sora-tail-streaks-v8-real2' : 'sora-tail-streaks-v8';
    // Room for the real picture's head-lamp reflections too (two per car facing the camera).
    this.mesh = new THREE.InstancedMesh(geometry, this.material, capacity * 2);
    this.mesh.name = 'Wet-road tail lamp streaks';
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Round 26: the lamps' glow, a child on the real picture's late layer (no other pass draws that layer).
    this.glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      name: 'SORA real tail lamp glow', vertexShader: GLOW_VERTEX, fragmentShader: GLOW_FRAGMENT,
      transparent: true, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    }), capacity);
    this.glow.name = 'SORA real tail lamp glow';
    this.glow.layers.set(REAL_LATE_LAYER);
    this.glow.count = 0; this.glow.frustumCulled = false; this.glow.visible = false;
    this.glow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.add(this.glow);
  }

  /**
   * Round 26: the real picture adds the smooth HDR streak without touching the world's gloss alpha; the other pictures
   * keep their additive streak and their programs exactly (a separate program cache key).
   */
  private applyPicture(): void {
    if (this.real) Object.assign(this.material, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    else this.material.blending = THREE.AdditiveBlending;
  }

  /** Scene pixels per art cell while the pixel-art renderer draws, 0 otherwise. */
  setArtCell(pixels: number): void { this.artCell.value = Math.max(0, pixels); }

  /** Whether the pixel-art renderer paints the wet road (PixelArtOptions.wetPaint): the streak takes the painted tones. */
  setPaint(on: boolean): void { this.paint.value = on ? 1 : 0; }

  /** Resolved wetFine width in art cells, or zero to use the earlier painted tail. */
  setFineWidth(cells: number): void { this.fineWidth.value = cells; }

  /** Round 25 (carTailReflect): 1 the lens-wide reflection, faded by facing and lit by brake and lens; 0 as before. */
  setLook(look: number): void { this.lookUniform.value = look > 0 ? 1 : 0; }
  get look(): number { return this.lookUniform.value; }

  /**
   * Round 26: how much of a rear lens's mirror image (car `matrix`, `side` -1/1) the pipeline's screen-space reflections
   * carry themselves: an on-screen lens big enough to trace (real/car-layer.ts ssrLampCarry).
   */
  private ssrCarry(matrix: THREE.Matrix4, side: number): number {
    const ssr = realSsrStrength(), view = realFrame.camera, height = carLayerInputs.outputHeight;
    if (ssr <= 0 || !view || height <= 0) return 0;
    this.lens.set(side * LAMP.x, LENS_Y, LAMP.z).applyMatrix4(matrix).applyMatrix4(view.matrixWorldInverse);
    const distance = -this.lens.z;
    if (distance <= .1) return 0;
    this.lens.applyMatrix4(view.projectionMatrix);
    const pixels = LENS_HEIGHT * view.projectionMatrix.elements[5]! * height / 2 / distance;
    return ssrLampCarry(pixels, this.lens.x, this.lens.y, ssr);
  }

  /** Round 26: the head lamps' reflections of a car facing the camera (white), from instance `n`; returns the next. */
  private headStreaks(car: CarModel, camera: THREE.Vector3, n: number): number {
    this.rear.set(0, 0, 1).applyQuaternion(car.group.quaternion);
    const gain = lampRadiance(carLayerInputs.night, 0) * Math.max(0, carsOptions.lampHead) * Math.max(0, carsOptions.streaks)
      * Math.max(0, carsOptions.streakReflect);
    for (const side of [-1, 1]) {
      if (gain <= 0 || n >= this.mesh.instanceMatrix.count) break;
      this.lamp.set(side * HEAD.x, .02, HEAD.z - UNDER).applyMatrix4(car.group.matrix);
      const fade = tailFacingFade(this.rear.dot(this.toCamera.subVectors(camera, this.lamp).setY(0).normalize()));
      if (fade <= 0) continue;
      this.turn.setFromAxisAngle(this.up, Math.atan2(this.lamp.x - camera.x, this.lamp.z - camera.z));
      this.mesh.setMatrixAt(n, this.matrix.compose(this.lamp, this.turn, this.reach.set(1.25 * fade, gain, .55 + .45 * fade)));
      this.mesh.setColorAt(n++, HEAD_TINT);
    }
    return n;
  }

  /** Follow the visible cars; `wetness` (0-1) is the road's; each streak points from its lamp toward `camera`. */
  update(cars: readonly CarModel[], wetness: number, camera: THREE.Vector3): void {
    const real = isRealPicture();
    if (real !== this.real) { this.real = real; this.applyPicture(); this.material.needsUpdate = true; }
    this.material.opacity = THREE.MathUtils.clamp((wetness - .3) / .55, 0, 1) * (this.real ? 1 : .85);
    let n = 0, g = 0;
    // Round 26: the glow is the lamps' own (wet or dry); the streaks need a wet road.
    if (this.material.opacity > 0 || (this.real && carsOptions.lampGlow > 0)) for (const car of cars) {
      if (!car.group.visible || n + 2 > this.mesh.instanceMatrix.count) continue;
      car.group.updateMatrix();
      for (const side of [-1, 1]) {
        this.lamp.set(side * LAMP.x, .02, LAMP.z + UNDER).applyMatrix4(car.group.matrix);
        // The streak's length runs along its local -Z: turn that toward the camera across the ground.
        this.turn.setFromAxisAngle(this.up, Math.atan2(this.lamp.x - camera.x, this.lamp.z - camera.z));
        const braking = (car.group.userData.tailLamp as { braking?: boolean } | undefined)?.braking === true;
        if (this.real) {
          // Round 26: brightness is the lamp's real radiance times the wet road's reflectance (the plane's height scale),
          // less the share the pipeline's screen-space reflection already mirrors; faded as the lens turns away.
          this.rear.set(0, 0, -1).applyQuaternion(car.group.quaternion);
          const fade = tailFacingFade(this.rear.dot(this.toCamera.subVectors(camera, this.lamp).setY(0).normalize()));
          const smoked = (car.group.userData.tailLamp as { smoked?: boolean } | undefined)?.smoked === true;
          const glow = lampRadiance(carLayerInputs.night, braking ? 1 : 0) * Math.max(0, carsOptions.lampGlow) * fade
            * (smoked ? TAIL_REFLECT.smoked : 1);
          if (glow > 0 && g < this.glow.instanceMatrix.count) {
            this.glowAt.set(side * LAMP.x, LENS_Y, LAMP.z).applyMatrix4(car.group.matrix);
            this.glowAt.addScaledVector(this.toCamera.subVectors(camera, this.glowAt).normalize(), GLOW.toward);
            this.glow.setMatrixAt(g++, this.matrix.compose(this.glowAt, this.noTurn, this.glowScale.set(glow, 1, 1)));
          }
          const gain = realStreakGain(carLayerInputs.night, braking, smoked, carsOptions, this.ssrCarry(car.group.matrix, side));
          if (fade <= 0 || gain <= 0) continue;
          this.reach.set((braking ? tailBrake.width : 1) * fade, gain, (braking ? tailBrake.length : 1) * (.55 + .45 * fade));
          this.mesh.setMatrixAt(n, this.matrix.compose(this.lamp, this.turn, this.reach));
          this.mesh.setColorAt(n++, TAIL_TINT);
          continue;
        }
        if (this.lookUniform.value > 0) {
          // Round 25: the rear lens's facing toward the camera fades the reflection; its brightness rides in the
          // flat plane's height scale (braking, a smoked lens).
          this.rear.set(0, 0, -1).applyQuaternion(car.group.quaternion);
          const facing = this.rear.dot(this.toCamera.subVectors(camera, this.lamp).setY(0).normalize());
          const fade = tailFacingFade(facing);
          if (fade <= 0) continue;
          const gain = (braking ? TAIL_REFLECT.braking : 1) * ((car.group.userData.tailLamp as { smoked?: boolean } | undefined)?.smoked === true ? TAIL_REFLECT.smoked : 1);
          this.reach.set((braking ? tailBrake.width : 1) * fade, gain, (braking ? tailBrake.length : 1) * fade);
          this.mesh.setMatrixAt(n++, this.matrix.compose(this.lamp, this.turn, this.reach));
          continue;
        }
        this.mesh.setMatrixAt(n++, this.matrix.compose(this.lamp, this.turn, braking ? this.reach.set(tailBrake.width, 1, tailBrake.length) : this.one));
      }
      // Round 26: a car facing the camera lays its head lamps' white reflections on the wet road the same way.
      if (this.real && this.material.opacity > 0 && carsOptions.lampHead > 0) n = this.headStreaks(car, camera, n);
    }
    this.mesh.count = this.material.opacity > 0 ? n : 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) {
      // After a switch of picture the other pictures' streaks take no tint (their diffuse is multiplied by it).
      if (!this.real) for (let i = 0; i < n; i++) this.mesh.setColorAt(i, NO_TINT);
      this.mesh.instanceColor.needsUpdate = true;
    }
    this.glow.count = g; this.glow.visible = this.real && g > 0;
    if (g > 0) this.glow.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.glow.geometry.dispose(); (this.glow.material as THREE.Material).dispose(); this.glow.dispose();
    this.mesh.geometry.dispose(); this.material.dispose(); this.mesh.dispose();
  }
}
