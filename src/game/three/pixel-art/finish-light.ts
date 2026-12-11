import * as THREE from 'three';
import { artTarget, stageMaterial, type PixelArtFrame, type PixelArtSharedUniforms, type PixelArtStage } from './stages';
import type { LampHeads } from './surfaces';

/**
 * Graphics round 25, second pass (light): the last word on the finished frame, after every stage that reprojects
 * history (temporal) and after the linework, glow and sparkle. Its output is only shown: no stage reads it next frame.
 *
 * Light on the subject. The paintings put one warm edge on a car where the light reaches it: a low sun on the roof line
 * and the shoulder facing it at dawn and dusk (sunrise-kiss, the Aizu and Kudan cars), the nearest street lamps' amber
 * along the roof and the side under them at night. Car body cells (the car mask) that face such a light, at a grazing
 * angle or along the car's own silhouette toward the light, take its warm light in linear light, in proportion to their
 * own paint. Ink (silhouettes, panel lines) is never painted over.
 *
 * Value framing. The paintings keep their light where the eye goes and let the frame's edges and foot fall away
 * (ch06-victory-opening's foreground almost black, kudan-wide and community-wide with dark corners). OKLab L falls toward
 * the edges and the foot, most at night and dusk and lightly by day. Bright cells (lamps, lit windows, white road
 * markings) keep most of their value, so the edges deepen without greying their lights. The HUD is drawn on the 2D
 * canvas after the WebGL frame and is not touched.
 *
 * Every amount at 0 skips the stage: the frame is the one before.
 */
export interface FinishLightOptions {
  /** Value framing at night (0 off): the share of a dark cell's OKLab L taken in the frame's corners. */
  framing: number;
  /** The same at dusk (daylight .45). */
  framingDusk: number;
  /** The same at dawn and by day. */
  framingDay: number;
  /** The foot's darkening as a share of the corners' (the bottom row; gone by `framingFootHeight`). */
  framingFoot: number;
  /** Height of the darkened foot, as a share of the frame. */
  framingFootHeight: number;
  /** Where the edge falloff starts: radius from the centre of light (1 at the middle of the side edges). */
  framingStart: number;
  /** Height of the centre of light (0 bottom, 1 top): the road ahead just above the hero car. */
  framingCentre: number;
  /** Warm edge from a low warm key (the sun at dawn and dusk; 0 off). */
  carRimSun: number;
  /** Warm edge from the nearest street lamps (0 off). */
  carRimLamp: number;
  /** Distance (m) at which a lamp's edge light falls to half. */
  carRimLampReach: number;
  /**
   * Round 27 (the real picture's car layer): 1 keeps the edge light off the cabin seen through the glass (the lamps' warm
   * edge lit the seats and the parcel shelf through the rear screen). Written into the program only when on: 0 compiles
   * the pixel picture's text unchanged.
   */
  carRimCabin: number;
}

/**
 * The values under trial (not yet judged on every mood's before | after | target sheets): only Kanda by night was
 * captured, where the framing reads at full-frame size and the lamp edge lifts the white car's roof. Off by default
 * until judged; `configure(FINISH_LIGHT_CANDIDATE)` turns them on.
 */
export const FINISH_LIGHT_CANDIDATE: FinishLightOptions = {
  framing: .3, framingDusk: .26, framingDay: .1, framingFoot: .4, framingFootHeight: .2, framingStart: .45, framingCentre: .45,
  carRimSun: 1.6, carRimLamp: 2.4, carRimLampReach: 9, carRimCabin: 0,
};

/** Off (the frame before): every amount 0, the shape options at the candidate's. */
export const FINISH_LIGHT_DEFAULTS: FinishLightOptions = {
  ...FINISH_LIGHT_CANDIDATE, framing: 0, framingDusk: 0, framingDay: 0, carRimSun: 0, carRimLamp: 0,
};

/** Street lamps whose light can reach a car's edge (the nearest to the camera). */
export const RIM_LAMPS = 4;
/** Round 27: where carRimCabin's test is written in (after the body test). */
const RIM_CABIN_ANCHOR = 'id > 0 && artCarKind(cell) == 1';
/** Linear colours: a low sun's warm light and a street lamp's amber (display #ffc890, #ffb45a). */
const SUN_RIM = new THREE.Color(1, .784, .565).convertSRGBToLinear();
const LAMP_RIM = new THREE.Color(1, .706, .353).convertSRGBToLinear();

/**
 * The framing amount for the hour (pure, for tests): `daylight` is world.ts's mood daylight (0 night, .45 dusk, 1 dawn
 * and day).
 */
export function framingAmount(options: Pick<FinishLightOptions, 'framing' | 'framingDusk' | 'framingDay'>, daylight: number): number {
  const d = THREE.MathUtils.clamp(Number.isFinite(daylight) ? daylight : 0, 0, 1);
  const finite = (value: number) => Math.max(0, Number.isFinite(value) ? value : 0);
  const amount = d <= .45 ? THREE.MathUtils.lerp(finite(options.framing), finite(options.framingDusk), d / .45)
    : THREE.MathUtils.lerp(finite(options.framingDusk), finite(options.framingDay), THREE.MathUtils.smoothstep(d, .55, .9));
  return Math.min(.6, amount);
}

/**
 * The share of a cell's L the framing takes (pure, for tests; the shader's formula): `x`, `y` the cell centre as a share
 * of the frame (y up), `L` its OKLab lightness.
 */
export function framingDim(x: number, y: number, L: number, amount: number, options: Pick<FinishLightOptions,
  'framingFoot' | 'framingFootHeight' | 'framingStart' | 'framingCentre'>): number {
  const centre = THREE.MathUtils.clamp(options.framingCentre, .05, .95);
  const qx = (x - .5) * 2, qy = (y - centre) / (y < centre ? centre : 1 - centre);
  const edge = THREE.MathUtils.smoothstep(Math.hypot(qx, qy), Math.min(options.framingStart, 1.3), 1.4);
  const foot = 1 - THREE.MathUtils.smoothstep(y, 0, Math.max(options.framingFootHeight, 1e-3));
  const dim = Math.min(.6, amount * (edge + Math.max(0, options.framingFoot) * foot));
  return dim * THREE.MathUtils.clamp((1 - L) / .65, 0, 1);
}

export function createFinishLightStage(shared: PixelArtSharedUniforms, key: {
  keyLightDirection: THREE.IUniform<THREE.Vector3>; keyLight: THREE.IUniform<THREE.Vector2>;
}) {
  const uniforms = {
    // x: amount this hour (corner share of L), y: foot share, z: falloff start radius, w: centre of light height.
    finishFraming: { value: new THREE.Vector4() },
    // Foot height (share of the frame).
    finishFootHeight: { value: .2 },
    // xyz: the low warm key's light (linear, 0 when cool, high or off); w: lamp edge amount.
    finishRimSun: { value: new THREE.Vector4() },
    finishRimLamps: { value: Array.from({ length: RIM_LAMPS }, () => new THREE.Vector4()) },
    // xyz: lamp amber (linear); w: 1 / reach^2.
    finishRimLampColour: { value: new THREE.Vector4(LAMP_RIM.r, LAMP_RIM.g, LAMP_RIM.b, 1 / 81) },
    keyLightDirection: key.keyLightDirection,
  };
  const material = stageMaterial('SORA pixel-art finish light', shared, /* glsl */ `
const int RIM_LAMPS = ${RIM_LAMPS};
uniform vec4 finishFraming;
uniform float finishFootHeight;
uniform vec4 finishRimSun;
uniform vec4 finishRimLamps[RIM_LAMPS];
uniform vec4 finishRimLampColour;
uniform vec3 keyLightDirection;
layout(location = 0) out vec4 outImage;
vec3 displayToLinear(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(vec3(.04045), c)); }
/** 1 when the cell's car does not cover the cell this many steps away (its silhouette lies that way). */
float openToward(ivec2 cell, int id, ivec2 step) {
  return artCarId(cell + step) != id || artCarId(cell + 2 * step) != id ? 1. : 0.;
}
void main() {
  ivec2 cell = artCell();
  vec4 texel = texelFetch(image, cell, 0);
  vec3 linear = displayToLinear(texel.rgb);
  vec2 centre = vec2(cell) + .5;
  // Light on the subject: car body cells, never ink.
  int id = artCarId(cell);
  if ((finishRimSun.w > 0. || dot(finishRimSun.xyz, vec3(1.)) > 0.) && id > 0 && artCarKind(cell) == 1
    && texelFetch(marks, cell, 0).r < .5) {
    vec4 data = texelFetch(resolvedData, cell, 0);
    vec3 n = texelFetch(normals, cell, 0).xyz;
    if (data.w < .5 && dot(n, n) > .25) {
      n = normalize(n);
      vec3 p = artWorldPosition(centre, data.x);
      vec3 toCamera = normalize(artCameraWorld[3].xyz - p);
      // A grazing surface (the roof seen from behind, a side turning away) and the car's own silhouette above and to
      // the sides carry the edge; a face turned to the camera does not.
      float grazing = smoothstep(.35, .9, 1. - max(dot(n, toCamera), 0.));
      float up = openToward(cell, id, ivec2(0, 1));
      float left = openToward(cell, id, ivec2(-1, 0)), right = openToward(cell, id, ivec2(1, 0));
      vec3 light = vec3(0.);
      // The low warm sun: the edges facing it.
      vec3 sunScreen = normalize(transpose(mat3(artCameraWorld)) * keyLightDirection + vec3(0., 1e-4, 0.));
      float sunEdge = max(up * max(sunScreen.y, .3), max(left * -sunScreen.x, right * sunScreen.x));
      light += finishRimSun.xyz * max(dot(n, keyLightDirection), 0.) * max(grazing, sunEdge);
      // The nearest street lamps (above the road): roof line and the sides under them.
      for (int i = 0; i < RIM_LAMPS; i++) {
        vec4 lamp = finishRimLamps[i];
        if (lamp.w <= 0.) continue;
        vec3 d = lamp.xyz - p;
        float d2 = max(dot(d, d), .25);
        vec3 l = d * inversesqrt(d2);
        float edge = max(up, max(left, right) * .6);
        light += finishRimLampColour.rgb * (finishRimSun.w * lamp.w * max(dot(n, l), 0.) * max(grazing, edge)
          / (1. + d2 * finishRimLampColour.w));
      }
      // In proportion to the paint: a white car's edge goes cream, a dark one's only warms.
      linear += light * (linear + .03);
    }
  }
  // Value framing: the edges and the foot fall away; bright cells keep most of their value.
  if (finishFraming.x > 0.) {
    vec2 uv = centre / artSize;
    float qy = (uv.y - finishFraming.w) / (uv.y < finishFraming.w ? finishFraming.w : 1. - finishFraming.w);
    float edge = smoothstep(finishFraming.z, 1.4, length(vec2((uv.x - .5) * 2., qy)));
    float foot = 1. - smoothstep(0., finishFootHeight, uv.y);
    float dim = min(.6, finishFraming.x * (edge + finishFraming.y * foot));
    vec3 lab = artLinearToOklab(linear);
    float take = dim * clamp((1. - lab.x) / .65, 0., 1.);
    lab.x *= 1. - take;
    // The darkened edges keep their hue and most of their colour, as the paintings' deep violets do.
    lab.yz *= 1. - .35 * take;
    linear = artOklabToLinear(lab);
  }
  outImage = vec4(artLinearToDisplay(linear), texel.a);
}`, uniforms);
  const output = artTarget(THREE.UnsignedByteType, 'SORA pixel-art finish light');
  // Round 27 (carRimCabin): the cabin's test is written in after the body test only when on.
  const baseText = material.fragmentShader;
  const settings: FinishLightOptions = { ...FINISH_LIGHT_DEFAULTS };
  let daylight = 0;
  let heads: LampHeads | null = null;
  const camera = new THREE.Vector3(), picked = new Float64Array(RIM_LAMPS);
  const finite = (value: number, fallback = 0) => Number.isFinite(value) ? value : fallback;
  const update = () => {
    uniforms.finishFraming.value.set(framingAmount(settings, daylight), Math.max(0, finite(settings.framingFoot)),
      THREE.MathUtils.clamp(finite(settings.framingStart, .45), 0, 1.3), THREE.MathUtils.clamp(finite(settings.framingCentre, .45), .05, .95));
    uniforms.finishFootHeight.value = Math.max(1e-3, finite(settings.framingFootHeight, .2));
    uniforms.finishRimSun.value.w = Math.max(0, finite(settings.carRimLamp));
    const reach = Math.max(1, finite(settings.carRimLampReach, 9));
    uniforms.finishRimLampColour.value.w = 1 / (reach * reach);
    stage.enabled = uniforms.finishFraming.value.x > 0 || settings.carRimSun > 0 || settings.carRimLamp > 0;
    const text = settings.carRimCabin > 0 ? baseText.replace(RIM_CABIN_ANCHOR, RIM_CABIN_ANCHOR + ' && artCarFeature(cell) != 3') : baseText;
    if (material.fragmentShader !== text) { material.fragmentShader = text; material.needsUpdate = true; }
  };
  /** This frame's low warm key and nearest lamps. */
  const lights = (frame: PixelArtFrame) => {
    const direction = key.keyLightDirection.value, k = key.keyLight.value;
    // A warm key low in the sky (dawn, dusk and the golden hours); not the moon, not a high sun.
    const sun = Math.max(0, finite(settings.carRimSun)) * k.x * k.y * (1 - THREE.MathUtils.smoothstep(direction.y, .45, .85));
    uniforms.finishRimSun.value.set(SUN_RIM.r * sun, SUN_RIM.g * sun, SUN_RIM.b * sun, uniforms.finishRimSun.value.w);
    const lamps = uniforms.finishRimLamps.value;
    for (const lamp of lamps) lamp.set(0, 0, 0, 0);
    if (!heads || !(settings.carRimLamp > 0)) return;
    camera.setFromMatrixPosition(frame.camera.matrixWorld);
    picked.fill(Infinity);
    for (let i = 0; i < heads.count; i++) {
      const head = heads.positions[i]!, level = heads.level[i] ?? 1;
      if (!(level > .05)) continue;
      const d = (head.x - camera.x) ** 2 + (head.y - camera.y) ** 2 + (head.z - camera.z) ** 2;
      let slot = -1;
      for (let j = 0; j < RIM_LAMPS; j++) if (d < picked[j]!) { slot = j; break; }
      if (slot < 0) continue;
      for (let j = RIM_LAMPS - 1; j > slot; j--) { picked[j] = picked[j - 1]!; lamps[j]!.copy(lamps[j - 1]!); }
      picked[slot] = d; lamps[slot]!.set(head.x, head.y, head.z, Math.min(1.5, level));
    }
  };
  const stage: PixelArtStage = {
    name: 'finishLight', enabled: true,
    setSize(grid) { output.setSize(grid.artWidth, grid.artHeight); },
    prepare(frame) { frame.draw(material, output); },
    render(frame: PixelArtFrame) {
      lights(frame);
      frame.draw(material, output);
      // Shown only: next frame starts again from the image ping-pong, so nothing reprojects the framing.
      frame.uniforms.image.value = output.texture;
    },
    dispose() { material.dispose(); output.dispose(); },
  };
  update();
  return {
    stage, uniforms,
    configure(options: FinishLightOptions) { Object.assign(settings, options); update(); },
    /** world.ts's mood daylight (0 night, .45 dusk, 1 dawn and day). */
    setDaylight(value: number) { daylight = THREE.MathUtils.clamp(finite(value), 0, 1); update(); },
    setLampHeads(value: LampHeads) { heads = value; },
  };
}
