import * as THREE from 'three';
import { realOptions } from './options';
import { realLight } from './light-state';
import { realLightFrame, whiteBalance, type RealLightFrame, type RealLightInput, type Rgb } from './light-moods';
import { RealSky } from './light-sky';
import { RealHalos } from './light-halos';
import { worldGi } from '../world-gi';
import { setSignGlow, setWindowLights } from '../scenery';
import { setShopfrontGlow } from '../shopfronts';
import { setPeriodCityLighting } from '../period-city';

/**
 * The real picture's light rig (round 26, LIGHT). `RaceWorld.draw` runs the old mood machinery for every picture and,
 * while the real picture draws, calls `apply` once after it: this overrides the key, fill, environment, fog, sky, lamp
 * pools, shop spill, lit windows and the world bounce fill with the photograph's values (real/light-moods.ts), and
 * publishes `realLight` for the pipeline and the other areas. `release` puts back what it changed when the picture is
 * switched away, so the pixel and clean pictures never see a value of ours.
 *
 * Live switches: `window.__soraReal.configure('light', { ... })`.
 */
export const lightOptions = realOptions('light', {
  /** 1 the real rig, 0 the clean picture's rig (A/B). */
  rig: 1,
  /** Rain falling in the picture: -1 follows the mood (Tokyo's night rains) and the race's weather, 0..1 forces it. */
  rain: -1,
  /** Cloud cover: -1 follows the mood, 0..1 forces it. */
  cloud: -1,
  /** The real sky (and its environment) instead of the painted sky and the dusk HDRI. */
  sky: 1,
  /** Multipliers (A/B and tuning): exposure, street-lamp intensity, shop spill, window gain, fog density, ambient fill. */
  exposure: 1, lamps: 1, shops: 1, windows: 1, fog: 1, fill: 1, environment: 1,
  /** Lamp halos and cores in wet air (real/light-halos.ts), 0 off. */
  halos: 1,
  /** 0 neutral white balance (WYSIWYG through any tone map), 1 the mood's photographic white balance. */
  whiteBalance: 0,
});

/** What `apply` changes, handed over by `RaceWorld` (its own objects; nothing is created here but the sky and halos). */
export interface RealLightTargets {
  readonly scene: THREE.Scene;
  readonly camera: THREE.Camera;
  readonly keyLight: THREE.DirectionalLight;
  readonly fill: THREE.HemisphereLight;
  readonly fog: THREE.FogExp2;
  /** The street-lamp pool lights (drawn analytically by the street-pools field in the real picture). */
  readonly lampPools: readonly THREE.SpotLight[];
  /** Which pool lights stand on a lamp this frame. */
  readonly lampPoolsLit: (index: number) => boolean;
  /** The shop-front spill lights (analytic in the real picture too). */
  readonly shopLights: readonly THREE.SpotLight[];
  /** The visible street-lamp heads this frame (lens centres), nearest first. */
  readonly lampHeads: readonly THREE.Vector3[];
  /** The painted sky's switch (off while the real sky draws). */
  readonly paintedSky: { setEnabled(enabled: boolean): void };
}

export interface RealLightApply extends RealLightInput {
  /** The key's unit direction (toward the light) world.ts placed this frame. */
  readonly keyDirection: THREE.Vector3;
  /** The road's wetness world.ts set (0..1). */
  readonly wet: number;
  /** Seconds (render clock). */
  readonly time: number;
  /** The output's height in pixels (the halos' smallest lens). */
  readonly height: number;
}

/** Defaults we override on shared objects, restored by `release`. */
interface Saved { giFill: THREE.Vector3; paintedSky: boolean }

/** The analytic light layout (world-gi.ts giSpotLevel) the real picture uses: every lamp pool and shop spill drawn by the
 * world-space street-pools field, none as a three.js spot light; null leaves world.ts's own choice. */
export function realSpotLevel(): 2 | null { return lightOptions.rig > 0 ? 2 : null; }

export class RealLighting {
  readonly sky: RealSky;
  readonly halos = new RealHalos();
  /** This frame's mood (inspection, tests in the page). */
  frame: RealLightFrame | null = null;
  private saved: Saved | null = null;
  private readonly scratch = new THREE.Color();
  private readonly skyDirection = new THREE.Vector3();

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.sky = new RealSky(renderer);
    scene.add(this.halos.mesh);
  }

  apply(input: RealLightApply, targets: RealLightTargets): void {
    const o = lightOptions;
    this.halos.mesh.visible = false;
    if (!(o.rig > 0)) return;
    const { scene, keyLight, fill, fog } = targets;
    if (!this.saved) this.saved = { giFill: worldGi.fill.value.clone(), paintedSky: false };
    const frame = this.frame = realLightFrame(input, { rain: o.rain >= 0 ? o.rain : undefined, cloud: o.cloud >= 0 ? o.cloud : undefined });
    const set = (colour: THREE.Color, rgb: Rgb, gain = 1) => colour.setRGB(rgb[0] * gain, rgb[1] * gain, rgb[2] * gain, THREE.LinearSRGBColorSpace);

    // Key (sun or moon through the air) and the hemisphere fill.
    set(keyLight.color, frame.keyColour);
    keyLight.intensity = frame.keyIntensity;
    set(fill.color, frame.fillSky); set(fill.groundColor, frame.fillGround);
    fill.intensity = frame.fillIntensity * o.fill;

    // The sky and the light it gives: our own radiance, not the painted sky or the dusk HDRI.
    if (o.sky > 0) {
      // What lights the sky: the key's azimuth at the photograph's own elevation (the sun below the horizon at dusk).
      const k = input.keyDirection, azimuth = Math.atan2(k.z, k.x), e = frame.skyElevation;
      this.skyDirection.set(Math.cos(azimuth) * Math.cos(e), Math.sin(e), Math.sin(azimuth) * Math.cos(e));
      const sunVisible = frame.moon ? 0 : THREE.MathUtils.smoothstep(e, -.01, .02);
      this.sky.update(frame, this.skyDirection, sunVisible);
      if (!this.saved.paintedSky) { targets.paintedSky.setEnabled(false); this.saved.paintedSky = true; }
      scene.background = this.sky.image.texture;
      scene.backgroundIntensity = 1;
      scene.environment = this.sky.environment ?? scene.environment;
      scene.environmentIntensity = frame.environment * o.environment;
      scene.backgroundRotation.set(0, 0, 0); scene.environmentRotation.set(0, 0, 0);
    }
    // Aerial perspective: distant things dissolve into the horizon's own radiance.
    const horizon = this.sky.horizon(frame);
    set(fog.color, horizon);
    fog.density = frame.fogDensity * o.fog;

    // Street lamps: one fixture, one radiance. The pool (analytic field), the bounce, the halo all scale from it.
    const lampIntensity = frame.lampIntensity * o.lamps;
    targets.lampPools.forEach((light, i) => {
      set(light.color, frame.lampColour);
      light.intensity = targets.lampPoolsLit(i) ? lampIntensity : 0;
    });
    // Shop fronts: warm incandescent spill on their pavement (their placement and cone stay world.ts's).
    for (const light of targets.shopLights) {
      set(light.color, frame.shopColour);
      light.intensity *= frame.shopIntensity * o.shops;
    }
    // Lit rooms, shop diffusers and signs: the brightest large areas of a night photograph.
    const gain = frame.windowGain * o.windows;
    setWindowLights(frame.windowsUpper, frame.windowsGround, gain, frame.windowCool);
    setShopfrontGlow(frame.diffuser * o.windows, frame.signs);
    setSignGlow(frame.signs);
    setPeriodCityLighting(frame.windowsUpper, frame.windowsGround, gain, frame.windowCool, frame.signs * 2.4,
      input.lampsOn, frame.signs * 1.1);
    // The world bounce fill (world-gi.ts): a faint neutral sky bounce, not the pixel art's violet.
    worldGi.fill.value.set(frame.giFill[0], frame.giFill[1], frame.giFill[2]).multiplyScalar(o.fill);

    // Halos round the lamp heads in the wet air.
    this.halos.mesh.visible = o.halos > 0 && frame.lampHalo > 0 && lampIntensity > 0;
    if (targets.camera instanceof THREE.PerspectiveCamera) this.halos.setResolution(input.height, targets.camera.fov);
    if (this.halos.mesh.visible) this.halos.update(targets.lampHeads, set(this.scratch, frame.lampColour), lampIntensity,
      frame.lampHalo * o.halos, frame.fogDensity * o.fog, horizon);

    // Publish.
    const white = o.whiteBalance > 0 ? frame.white : whiteBalance(6500);
    realLight.exposure = frame.exposure * o.exposure;
    realLight.white.set(white[0], white[1], white[2]).lerp(new THREE.Vector3(1, 1, 1), 1 - Math.min(Math.max(o.whiteBalance, 0), 1));
    realLight.bloom = frame.bloom;
    realLight.rain = frame.rain; realLight.wet = input.wet; realLight.night = frame.night; realLight.cloud = frame.cloud;
    realLight.fog.copy(fog.color); realLight.fogDensity = fog.density;
    set(realLight.lamps.colour, frame.lampColour); realLight.lamps.intensity = lampIntensity; realLight.lamps.halo = frame.lampHalo * o.halos;
    realLight.frame++;
  }

  /**
   * Puts back the shared values we changed (the picture switched away from real, or the rig is off): the bounce fill,
   * the painted sky and the dusk HDRI as background and environment (`hdr`; world.ts's colour until it has loaded).
   */
  release(scene: THREE.Scene, hdr: THREE.Texture | null, paintedSky: { setEnabled(enabled: boolean): void }): void {
    this.halos.mesh.visible = false;
    if (!this.saved) return;
    worldGi.fill.value.copy(this.saved.giFill);
    if (this.saved.paintedSky) paintedSky.setEnabled(true);
    scene.background = hdr ?? new THREE.Color('#202449');
    scene.environment = hdr;
    this.saved = null;
  }

  dispose(): void { this.sky.dispose(); this.halos.dispose(); }
}
