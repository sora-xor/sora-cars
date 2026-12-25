import type { RealLightFrame, Rgb } from './light-moods';

// White balance must preserve each lamp's measured output, even while the
// weather crossfades between sources. All three channels are linear.
function illuminant(r: number, g: number, b: number): Rgb {
  const y = .2126 * r + .7152 * g + .0722 * b;
  return [r / y, g / y, b / y];
}
const dawnLamp = illuminant(1.85, .94, .335), dawnWindow = illuminant(1.73, .955, .412);
const nightLamp = illuminant(1.816, .917, .342), nightWindow = illuminant(1.81, .81, .289);

const blend = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t,
];

/** The clear valleys have separate sources for the open shade, the low
 * directional light and the reflected light. Work in scene radiance so
 * chrome, moving people and the view in the mirror see the same light.
 * The wet-weather rig takes over as the sky closes. */
export function valleyLight(frame: RealLightFrame, course?: number): RealLightFrame {
  const clear = 1 - Math.max(frame.rain, Math.max(0, (frame.cloud - .25) / .75));
  if (clear <= 0) return frame;
  if (course === 2 && frame.skyGrade && !frame.moon) {
    const dawn = clear * frame.skyGrade;
    return {
      ...frame,
      keyIntensity: frame.keyIntensity * (1 + .43 * dawn),
      fillSky: blend(frame.fillSky, [.731, .817, .982], dawn),
      fillGround: blend(frame.fillGround, [1.037, .797, .594], dawn),
      fillIntensity: frame.fillIntensity * (1 - .19 * dawn),
      environment: frame.environment * (1 - .31 * dawn),
      ao: frame.ao + .24 * dawn,
      lampColour: blend(frame.lampColour, dawnLamp, dawn),
      shopColour: blend(frame.shopColour, dawnWindow, dawn),
      shopIntensity: frame.shopIntensity * (1 - .1 * dawn),
      windowGain: frame.windowGain * (1 - .019 * dawn),
      // A lighted sign and a dark reveal should stay separate against the sky.
      mist: frame.mist * (1 + .12 * dawn),
      bloom: frame.bloom * (1 - .202 * dawn),
    };
  }
  if (course === 0 && frame.night) {
    const blue = clear * frame.night;
    return {
      ...frame,
      keyColour: blend(frame.keyColour, [.539, .742, 1.161], blue),
      keyIntensity: frame.keyIntensity * (1 + .4 * blue),
      fillSky: blend(frame.fillSky, [.532, .802, 1.198], blue),
      fillIntensity: frame.fillIntensity * (1 + .73 * blue),
      giFill: blend(frame.giFill, [.035, .049, .074], blue),
      cityGlow: blend(frame.cityGlow, [.051, .044, .05], blue),
      // Keep the luminaires bright. Attenuate the wash over the whole
      // street so the dark film between individual reflections reads blue.
      lampColour: blend(frame.lampColour, nightLamp, blue),
      shopColour: blend(frame.shopColour, nightWindow, blue),
      shopIntensity: frame.shopIntensity * (1 + .073 * blue),
      windowGain: frame.windowGain * (1 + .268 * blue),
      shopPoolFall: frame.shopPoolFall * (1 + .45 * blue),
      lampHalo: frame.lampHalo * (1 - .25 * blue),
      mist: frame.mist * (1 - .27 * blue),
      bloom: frame.bloom * (1 - .398 * blue),
    };
  }
  return frame;
}
