import test from 'node:test';
import assert from 'node:assert/strict';
import { LIGHT_BOXES, RAIN_DENSITY, RAIN_DROPS, RAIN_REPRESENTATION_CAP, rainRepresentation } from '../src/game/three/real/rain';
import { streetLampProfile } from '../src/game/three/street-pools';
import * as THREE from 'three';
import { realLightFrame, realRoadWetness, skyScatter, twilightScatter, type RealLightInput } from '../src/game/three/real/light-moods';
import { natureMaterials, natureUniforms } from '../src/game/three/real/nature-trees';
import { lightOptions } from '../src/game/three/real/light';

/** The batwing as street-pools.ts's real gather evaluates it (cosine of the angle from nadir). */
function batwing(cosine: number, floor: number): number {
  const [, peak, cutStart, cutEnd] = streetLampProfile.value.toArray();
  const ss = (a: number, b: number, x: number) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  const rise = 1 - ss(peak!, 1, cosine);
  return (floor + (1 - floor) * rise * rise) * ss(cutEnd!, cutStart!, cosine);
}

test('street lamps: a road luminaire\'s batwing, off unless the real rig sets it', () => {
  // The pixel and clean pictures never see it: the field's lamp slots carry it only when x > 0 in a real page.
  assert.equal(streetLampProfile.value.x, 0);
  const deg = (d: number) => Math.cos(d * Math.PI / 180), floor = 0.12;
  // Little straight down, the peak 60-70 degrees from nadir along the road, nothing near the horizontal.
  assert.ok(Math.abs(batwing(1, floor) - floor) < 1e-9);
  assert.ok(batwing(deg(37), floor) < 0.25, `37 degrees ${batwing(deg(37), floor)}`);
  assert.ok(batwing(deg(65), floor) > 0.99);
  assert.equal(batwing(deg(85), floor), 0);
  for (let d = 0; d < 64; d++) assert.ok(batwing(deg(d + 1), floor) >= batwing(deg(d), floor) - 1e-12, `rises to the peak at ${d}`);
  // The road under a 420 cd Tokyo lamp 6.6 m up stays charcoal; the light thrown along the road is the lamp's peak.
  const tokyo = realLightFrame({ daylight: 0, sunElevation: 0.6, night: 'city', weather: 0, golden: 0, dawn: 0, lampsOn: 1 } as RealLightInput);
  assert.equal(tokyo.lampIntensity, 420);
  assert.ok(tokyo.lampIntensity * batwing(1, floor) / 6.6 ** 2 < 1.5, 'under the lamp');
});

test('street lamps: a pool under each lamp over a skirt that keeps the lane paint lit between them', () => {
  // The default rig: the 34-degree cone over a flat skirt (street-pools.ts, profile x < 0), not the cone alone.
  assert.equal(lightOptions.lampFloor, 0);
  const skirt = lightOptions.lampSkirt, cone = lightOptions.lampCone;
  assert.ok(cone > 0 && skirt >= 0.2 && skirt <= 0.6, `cone ${cone} skirt ${skirt}`);
  const deg = (d: number) => Math.cos(d * Math.PI / 180);
  const [, , cutStart, cutEnd] = streetLampProfile.value.toArray();
  const ss = (a: number, b: number, x: number) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
  const cosCone = deg(cone), cosInner = deg(cone * (1 - lightOptions.lampPenumbra));
  const shape = (c: number) => Math.max(ss(cosCone, cosInner, c), skirt * ss(cutEnd!, cutStart!, c));
  // Halfway between two Tokyo lamps 22 m apart, 6.6 m up (59 degrees from nadir): white paint (albedo .7) reads, the wet
  // asphalt (.06) stays charcoal; the long streaks' angles (65-75 degrees) are still lit; nothing at the horizontal.
  const tokyo = realLightFrame({ daylight: 0, sunElevation: 0.6, night: 'city', weather: 0, golden: 0, dawn: 0, lampsOn: 1 } as RealLightInput);
  const theta = Math.atan(11 / 6.6), c = Math.cos(theta);
  const e = tokyo.lampIntensity * shape(c) * c ** 3 / 6.6 ** 2;
  assert.ok(e * 0.7 / Math.PI > 0.05, `paint between the pools ${e}`);
  assert.ok(e * 0.06 / Math.PI < 0.02, `asphalt between the pools ${e}`);
  for (const d of [65, 70]) assert.ok(shape(deg(d)) >= skirt * 0.99, `streak light at ${d}`);
  assert.equal(shape(deg(85)), 0);
  assert.equal(shape(1), 1);
});

test('the moon lights the night sky at the night\'s own gain until the sky turns (no day-bright sky under the moon)', () => {
  for (const night of ['city', 'mountain', 'harbor'] as const) {
    const at = (daylight: number) => realLightFrame({ daylight, sunElevation: 0.35, night, weather: 0, golden: 0, dawn: 0, lampsOn: 1 } as RealLightInput);
    const midnight = at(0);
    for (const d of [0.1, 0.22, 0.29]) {
      const f = at(d);
      assert.equal(f.moon, 1, `${night} ${d}`);
      assert.equal(f.skyGain, midnight.skyGain, `${night} at daylight ${d}: ${f.skyGain}`);
    }
    // From the turn the twilight sun takes over, well below the horizon.
    assert.equal(at(0.31).moon, 0);
    assert.ok(at(0.31).skyElevation < -0.12);
  }
});

test('the blue hour: the set sun\'s sky stays deep blue all round, falling about ten times per 3 degrees; no change by day', () => {
  const rad = (d: number) => d * Math.PI / 180;
  // By day the calibrated single-scattering sky alone.
  for (const sun of [6, 10, 30]) assert.deepEqual(twilightScatter(rad(45), 0, rad(sun)), [0, 0, 0]);
  // Away from a sun 5 degrees down, low over the horizon: lit, and blue.
  const away = twilightScatter(rad(3), Math.PI, rad(-5));
  assert.ok(away[2] > away[1] && away[1] > away[0] && away[0] > 0, `${away}`);
  // The zenith falls with the sun, ten times per 3 degrees below 3 down.
  const zenith = (sun: number) => twilightScatter(rad(90), 0, rad(sun))[1];
  assert.ok(Math.abs(zenith(-3) / zenith(-6) - 10) < 1e-6);
  for (let d = -2; d > -10; d--) assert.ok(zenith(d) <= zenith(d + 1) + 1e-15, `falls at ${d}`);
});

test('rain: every drawn drop stands for its box\'s volume at one density, capped; the light boxes share the drops', () => {
  const [near, middle, far, box] = rainRepresentation();
  const shares = [0.24, 0.28, 0.13, 0.35], sizes = [9, 26, 70, 5];
  const expect = sizes.map((s, i) => Math.min(RAIN_DENSITY * s ** 3 / (Math.round(RAIN_DROPS * shares[i]!) / (i === 3 ? LIGHT_BOXES : 1)), RAIN_REPRESENTATION_CAP));
  [near, middle, far, box].forEach((n, i) => assert.ok(Math.abs(n! - expect[i]!) < 1e-9, `band ${i}: ${n} vs ${expect[i]}`));
  // A near drop and a light box's drop stand for a few dozen drops each, under the cap (so they are not the haze's);
  // a far one for at most the cap; none for less than nothing.
  assert.ok(near! > 1 && near! < RAIN_REPRESENTATION_CAP && box! > 1 && box! < RAIN_REPRESENTATION_CAP, `${near} ${box}`);
  assert.equal(far, RAIN_REPRESENTATION_CAP);
  assert.deepEqual(rainRepresentation(0), [0, 0, 0, 0]);
});

test('Tokyo\'s rainy night: a blue-grey deck lifting into lit haze at the horizon, and a fill that keeps unlit walls off black', () => {
  const f = realLightFrame({ daylight: 0, sunElevation: 0.35, night: 'city', weather: 0, golden: 0, dawn: 0, lampsOn: 1 } as RealLightInput);
  assert.equal(f.cloud, 1);
  // Blue-grey: blue over green over red, the deck's zenith at the target's sampled level (about .03-.05 red through the
  // pipeline between and on the banks).
  const [r, g, b] = f.overcast;
  assert.ok(b > g && g > r && r > 0.03 && r < 0.06, `deck ${f.overcast}`);
  // The sky at the horizon (the CIE deck a third of its zenith, the city's glow at 1.7 at night under it) is the glow's,
  // warm; some 15 degrees up (the deck at .506, the glow at .38: kept low since round 27 pass 4) the deck's blue leads.
  const horizon = f.overcast.map((c, i) => c / 3 + f.cityGlow[i]! * 1.7);
  const up15 = f.overcast.map((c, i) => c * 0.506 + f.cityGlow[i]! * 0.38);
  assert.ok(horizon[0]! > 1.2 * up15[0]!, `red: ${horizon[0]} vs ${up15[0]}`);
  assert.ok(up15[2]! > horizon[2]! && up15[2]! > up15[0]!, `blue: ${up15[2]} vs ${horizon[2]}, red ${up15[0]}`);
  // The night's bounce on every wall and crown away from the lamps: dark, not black (a quarter-albedo tile under it
  // and the deck's own light lands near the target's unlit walls, sRGB 30-45).
  const fill = f.giFill.map(c => c * f.giFillShare);
  assert.ok(fill.every(c => c > 0.06 && c < 0.15), `fill ${fill}`);
});

test('rain at a night photograph\'s 1/40 s: a near drop draws a long thin line, near vertical at speed', async () => {
  const { RAIN_SHUTTER, RAIN_CAMERA_SHARE, RAIN_PEAK } = await import('../src/game/three/real/rain');
  // A drop falling at 8.2 m/s seen 6 m away through a 1080-row, 50-degree lens: tens of pixels long.
  const pixelsPerMetre = 540 / Math.tan(25 * Math.PI / 180) / 6;
  const length = 8.2 * RAIN_SHUTTER * pixelsPerMetre;
  assert.ok(length > 20 && length < 60, `streak ${length.toFixed(1)} px`);
  // At 63 km/h the camera's own motion leans a streak at the frame's edge less than 20 degrees off vertical.
  const lean = Math.atan(17.5 * RAIN_CAMERA_SHARE / (8.2 * 2.14)) * 180 / Math.PI;
  assert.ok(lean < 20, `lean ${lean.toFixed(1)} degrees`);
  // No line outshines a lamp's halo: its peak stays under the halo's tight shell (scene-linear .8 at the lens's edge).
  assert.ok(RAIN_PEAK > 0 && RAIN_PEAK < 0.8);
});

test('Arcade night starts retain water after rain while the dry sunrise and street moods keep their own weather', () => {
  const input = (night: RealLightInput['night'], daylight: number, weather = 0) =>
    ({ daylight, sunElevation: 0.6, night, weather, golden: 0, dawn: 0, lampsOn: 1 } as RealLightInput);
  // Hakone keeps the clear sky over a soaked road.
  const moonlit = realLightFrame(input('mountain', 0));
  assert.equal(moonlit.rain, 0);
  assert.equal(realRoadWetness(0.6, 0, moonlit), 1);
  assert.equal(realRoadWetness(0.6, 0, moonlit, 'nara-1986'), 0);
  const mist = realRoadWetness(0.6, 0, moonlit, 'irohazaka-1986');
  assert.ok(mist > .89 && mist < .92, 'the damp pass reflects less than soaked Hakone');
  // The race's rain wets it all the same (world.ts's wetness then rises with the weather).
  assert.ok(realRoadWetness(1, 1, realLightFrame(input('mountain', 0, 1))) >= 0.99);
  assert.ok(realRoadWetness(0.8, 0.5, realLightFrame(input('mountain', 0, 0.5))) >= 0.5);
  // Tokyo and the port are soaked. Day and dusk keep their own moisture.
  assert.ok(realRoadWetness(0.3, 0, realLightFrame(input('city', 0))) >= 0.99);
  assert.equal(realRoadWetness(0.85, 0, realLightFrame(input('harbor', 0))), 1);
  assert.equal(realRoadWetness(0.45, 0, realLightFrame(input('mountain', 1))), 0.45);
  assert.equal(realRoadWetness(0.45, 0, realLightFrame(input('mountain', 0.45))), 0.45);
});

test('by day the sun stands to the sky as on a clear day: 2.5-4 times its light on level ground at 30 degrees', () => {
  const luminance = (c: readonly number[]) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
  const ratio = (degrees: number) => {
    const sun = degrees * Math.PI / 180;
    const frame = realLightFrame({ daylight: 1, sunElevation: sun, night: 'city', weather: 0, golden: 0, dawn: 0, lampsOn: 1 });
    // The sky's irradiance on level ground: its radiance (the lookup's, at the frame's gain) over the hemisphere.
    let sky = 0;
    const rows = 40, columns = 40;
    for (let i = 0; i < rows; i++) {
      const e = (i + 0.5) / rows * Math.PI / 2;
      for (let j = 0; j < columns; j++) {
        const azimuth = (j + 0.5) / columns * Math.PI, c = skyScatter(e, azimuth, sun), m = twilightScatter(e, azimuth, sun);
        sky += luminance([c[0] + m[0], c[1] + m[1], c[2] + m[2]]) * Math.sin(e) * Math.cos(e) * (Math.PI / 2 / rows) * (2 * Math.PI / columns);
      }
    }
    return frame.keyIntensity * luminance(frame.keyColour) * Math.sin(sun) / (frame.skyGain * sky);
  };
  // A clear city sky's diffuse share (turbidity 3-4): about as much as the sun's low down, 2.7 times less at 30 degrees,
  // 3.5 at 45 (gain 20 had given 1.3 at 30: a hazy day's flat grey shadows).
  const low = ratio(10), mid = ratio(30), high = ratio(45);
  assert.ok(low > 0.8 && low < 2, `10 degrees: ${low.toFixed(2)}`);
  assert.ok(mid > 2.5 && mid < 4, `30 degrees: ${mid.toFixed(2)}`);
  assert.ok(high > 3 && high < 5.5 && high > mid && mid > low, `45 degrees: ${high.toFixed(2)}`);
});

test('night blossom: the petals take the lamps\' and the fill\'s light at their own share, which never lights a day frame', () => {
  const shader = { uniforms: {} as Record<string, THREE.IUniform>, defines: {} as Record<string, unknown>,
    vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  natureMaterials('blossom').foliage.onBeforeCompile(shader as never, null as never);
  // Both the lamp heads' light on the petals and the street's fill go through the petals' spill (.5: at 1 the crowns
  // stood brighter than the lit shop fronts), the light that crossed the crown in the petals' colour again.
  assert.match(shader.fragmentShader, /vNatureLamp \* natureBlossomLamp \* natureBlossomSpill/);
  assert.match(shader.fragmentShader, /soraGiLevel\.y \* natureBlossomFill \* natureBlossomSpill/);
  assert.match(shader.fragmentShader, /natureBlossomRose \* vNatureDeep/);
  assert.equal(natureUniforms.natureBlossomSpill.value, 0.5);
  // By day neither reaches the petals (no fill share, the lamps out), so a day frame is as it was.
  const day = realLightFrame({ daylight: 1, sunElevation: 0.6, night: 'city', weather: 0, golden: 0, dawn: 0, lampsOn: 1 });
  assert.equal(day.giFillShare, 0);
  assert.equal(day.lampIntensity, 0);
});

test('Kyoto and Aizu retain a wet film under a clearing sky without adding rain', () => {
  const sky = { damp: 1, rain: 0 };
  for (const route of ['kyoto-1986', 'aizu-wakamatsu-1986']) {
    assert.ok(realRoadWetness(.45, 0, sky, route) > .95);
    assert.equal(realRoadWetness(1, 1, sky, route), 1);
  }
  assert.equal(realRoadWetness(.45, 0, sky, 'nara-1986'), .45);
  const pass = (moisture: number) => realRoadWetness(moisture, 0, sky, 'irohazaka-1986');
  assert.equal(pass(.25), .25, 'dry afternoon on the pass');
  assert.ok(pass(.65) > .95, 'lantern reflections in mountain mist');
  assert.equal(pass(1), 1);
  assert.equal(sky.rain, 0);
});
