import test from 'node:test';
import assert from 'node:assert/strict';
import { LIGHT_BOXES, RAIN_DENSITY, RAIN_DROPS, RAIN_REPRESENTATION_CAP, rainRepresentation } from '../src/game/three/real/rain';
import { streetLampProfile } from '../src/game/three/street-pools';
import { realLightFrame, type RealLightInput } from '../src/game/three/real/light-moods';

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

test('rain: every drawn drop stands for its box\'s volume at one density, capped; the light boxes share the drops', () => {
  const [near, middle, far, box] = rainRepresentation();
  const shares = [0.24, 0.28, 0.13, 0.35], sizes = [9, 26, 70, 5];
  const expect = sizes.map((s, i) => Math.min(RAIN_DENSITY * s ** 3 / (Math.round(RAIN_DROPS * shares[i]!) / (i === 3 ? LIGHT_BOXES : 1)), RAIN_REPRESENTATION_CAP));
  [near, middle, far, box].forEach((n, i) => assert.ok(Math.abs(n! - expect[i]!) < 1e-9, `band ${i}: ${n} vs ${expect[i]}`));
  // A near drop and a light box's drop stand for a few drops each; a far one for at most the cap; none for less than nothing.
  assert.ok(near! > 1 && near! < 10 && box! > 1 && box! < 10);
  assert.equal(far, RAIN_REPRESENTATION_CAP);
  assert.deepEqual(rainRepresentation(0), [0, 0, 0, 0]);
});
