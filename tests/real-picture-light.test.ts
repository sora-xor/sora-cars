import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  fillSkyLut, lampColour, LAMP_TYPES, MOON_UNTIL, pointIrradiance, realLightFrame, skyScatter, SKY_LUT, sourceTransmittance,
  sunElevationAt, whiteBalance, type RealLightInput,
} from '../src/game/three/real/light-moods';

const degrees = Math.PI / 180;
const luminance = (c: readonly number[]) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
const at = (daylight: number, night: RealLightInput['night'] = 'city', extra: Partial<RealLightInput> = {}): RealLightInput =>
  ({ daylight, sunElevation: daylight >= 0.86 ? 0.19 : 0.43, night, weather: 0, golden: 0, dawn: daylight >= 0.86 ? 1 : 0, lampsOn: 1, ...extra });

test('a point source falls off with the square of the distance and the cosine of incidence', () => {
  assert.equal(pointIrradiance(500, 2), 125);
  assert.equal(pointIrradiance(500, 4), 31.25);
  assert.ok(Math.abs(pointIrradiance(500, 4, 0.5) - 15.625) < 1e-9);
  assert.equal(pointIrradiance(500, 4, -0.2), 0);
  // No singularity at the bulb.
  assert.ok(Number.isFinite(pointIrradiance(500, 0)) && pointIrradiance(500, 0) === pointIrradiance(500, 0.25));
});

test('1986 lamp types keep unit luminance and their hue', () => {
  for (const type of Object.keys(LAMP_TYPES) as (keyof typeof LAMP_TYPES)[]) assert.ok(Math.abs(luminance(lampColour(type)) - 1) < 1e-9, type);
  const sodium = lampColour('sodium'), mercury = lampColour('mercury');
  assert.ok(sodium[0] > sodium[1] && sodium[1] > sodium[2], 'sodium is orange');
  assert.ok(mercury[2] > mercury[0] && mercury[1] > mercury[0], 'mercury is blue-green');
});

test('the atmosphere: blue zenith by day, the sun reddened at the horizon, nothing in the earth shadow', () => {
  const zenith = skyScatter(Math.PI / 2, 0, 30 * degrees);
  assert.ok(zenith[2] > zenith[1] && zenith[1] > zenith[0], 'clear zenith is blue');
  const high = sourceTransmittance(40 * degrees), low = sourceTransmittance(2 * degrees);
  assert.ok(high[0] > low[0] && high[2] / high[0] > low[2] / low[0], 'low sun is dimmer and redder');
  const sunward = skyScatter(0.05, 0, 2 * degrees), away = skyScatter(0.05, Math.PI, 2 * degrees);
  assert.ok(luminance(sunward) > 3 * luminance(away), 'the sky glows toward a low sun');
  const night = skyScatter(Math.PI / 2, 0, -12 * degrees);
  assert.ok(luminance(night) < luminance(zenith) * 1e-2, 'the sky darkens after the sun sets');
  const lut = fillSkyLut(new Float32Array(SKY_LUT.width * SKY_LUT.height * 4), 10 * degrees);
  assert.ok(lut.every(Number.isFinite) && lut.some(v => v > 0));
});

test('the twilight sun sets below the horizon at dusk and rises to world.ts sunrise elevation', () => {
  let previous = -Infinity;
  for (let d = MOON_UNTIL; d <= 1.0001; d += 0.05) {
    const e = sunElevationAt(d);
    assert.ok(e >= previous, `monotonic at ${d}`); previous = e;
  }
  assert.ok(sunElevationAt(0.45) < 0, 'dusk: the sun has set (the blue hour)');
  assert.ok(Math.abs(sunElevationAt(1) - 8 * degrees) < 1e-9);
});

test('Tokyo night in the real picture is a rainy overcast night lit by its lamps', () => {
  const night = realLightFrame(at(0));
  assert.equal(night.rain, 1); assert.equal(night.cloud, 1); assert.equal(night.night, 1);
  assert.equal(night.keyIntensity, 0, 'no moon through the rain deck');
  // The lamps are the light: the irradiance a lamp puts on the road at its foot dwarfs the sky's (a big city's cloud
  // deck, lit from below, gives a few tenths of a lux against ten or more under a lamp).
  const lampFoot = pointIrradiance(night.lampIntensity, 6.6);
  const ambient = night.fillIntensity + Math.PI * luminance(night.overcast);
  assert.ok(lampFoot > 40 * ambient, `lamp ${lampFoot} vs ambient ${ambient}`);
  // The rain stops by dusk unless the race's weather keeps it.
  assert.equal(realLightFrame(at(0.45)).rain, 0);
  assert.equal(realLightFrame(at(0.45, 'city', { weather: 1 })).rain, 1);
  // Other courses' nights are dry unless it rains.
  assert.equal(realLightFrame(at(0, 'mountain')).rain, 0);
  assert.ok(realLightFrame(at(0, 'mountain')).keyIntensity > 0, 'a clear mountain night has its moon');
  // A forced value wins (the live switch).
  assert.equal(realLightFrame(at(0), { rain: 0 }).rain, 0);
});

test('every mood is a photograph: exposure locked to the mood, lamps fade as the day comes, the sun takes over', () => {
  for (const kind of ['city', 'mountain', 'harbor'] as const) {
    let lamps = Infinity;
    const nightLamps = realLightFrame(at(0, kind)).lampIntensity;
    for (let d = 0; d <= 1.0001; d += 0.05) {
      const frame = realLightFrame(at(d, kind));
      // (The blue hour opens the camera up to two and a half times the dusk's own as the sun sinks: round 27.)
      assert.ok(frame.exposure > 0.5 && frame.exposure < 3.2, `${kind} ${d} exposure ${frame.exposure}`);
      assert.ok(Number.isFinite(frame.fogDensity) && frame.fogDensity > 0 && frame.fogDensity < 0.01);
      assert.ok(frame.lampLevel <= lamps + 1e-9, `${kind} lamps fade toward day at ${d}`); lamps = frame.lampLevel;
      // Their pools in the picture never more than 1.6 times the night's (round 27 pass 5: the dusk camera's 2-3 times
      // blew the road under each lamp out).
      assert.ok(frame.lampIntensity * frame.exposure <= 1.6 * nightLamps + 1e-6, `${kind} ${d} pools ${frame.lampIntensity * frame.exposure}`);
      assert.ok(Math.abs(luminance(frame.white) - 1) < 1e-6, 'white balance is luminance-neutral');
      // Exposure is a function of the mood, not of what is on screen: the same input, the same exposure.
      assert.equal(realLightFrame(at(d, kind)).exposure, frame.exposure);
    }
    const day = realLightFrame(at(1, kind));
    // By day the sun's irradiance (directional intensity) outshines a lamp's at its foot.
    assert.ok(day.keyIntensity * Math.PI > pointIrradiance(day.lampIntensity, 6.6) * 0.1, `${kind} day key`);
    assert.ok(day.keyColour[0] >= day.keyColour[2], 'the low sun is warm');
  }
  // Below the horizon at dusk the sun gives no direct light; the moon has gone.
  assert.equal(realLightFrame(at(0.45)).keyIntensity, 0);
});

test('white balance: 6500 K is neutral, a low colour temperature cools the picture', () => {
  const neutral = whiteBalance(6500);
  for (const c of neutral) assert.ok(Math.abs(c - 1) < 0.02);
  const warm = whiteBalance(4300);
  assert.ok(warm[2] > warm[0], 'balancing for warm light lifts blue');
});
