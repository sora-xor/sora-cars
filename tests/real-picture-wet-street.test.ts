import assert from 'node:assert/strict';
import test from 'node:test';
import { MathUtils, Vector3 } from 'three';
import { reflectComposeFragment } from '../src/game/three/real/pipeline-glsl';
import { POCKET_CELL, REAL_GROUND_GLSL } from '../src/game/three/real/road-glsl';
import { WET_RESOLVE_GLSL } from '../src/game/three/real/wet-resolve';

test('water between stones receives the local ray colour and keeps the vehicle lens ownership split', () => {
  const compose = reflectComposeFragment('', 3);
  assert.ok(compose.includes('resolveWetStreet(colour, gathered, own.rgb, reflections * gloss, gloss, worldZ, major, carShare)'));
  assert.ok(compose.includes('fragColor = vec4(colour, 1.0 - carShare);'));
  const street = WET_RESOLVE_GLSL.slice(WET_RESOLVE_GLSL.indexOf('vec3 resolveWetStreet('));
  assert.ok(street.includes('if (clearFilm <= 0. || carShare > 0.) return rough;'));
  assert.ok(street.includes('(.028 + .6 * dot(broad,luma)) / max(.001,dot(narrow - broad,luma))'));
  assert.ok(street.includes('return mix(rough, surface + gain * narrow, clearFilm * coverage);'));
  assert.doesNotMatch(street, /texture|texelFetch/, 'both lobes use the existing gather');
  assert.match(WET_RESOLVE_GLSL, /clearFilm = 0\.;\s*float wet = [^;]+;\s*if \(wetDetail <= 0\./);

  // Two equally bright panes make the same blurred stripe. The local
  // return still distinguishes the lit shop and the blue sign beside it.
  const luma = new Vector3(.2126, .7152, .0722);
  const amber = new Vector3(.32, .16, .035), blue = new Vector3(.024, .17, .46);
  blue.multiplyScalar(amber.dot(luma) / blue.dot(luma));
  const broad = amber.clone().lerp(blue, .5), surface = new Vector3(.04, .025, .02);
  const rough = surface.clone().add(broad);
  const film = (narrow: Vector3, weight: number) => {
    const excess = narrow.dot(luma) - broad.dot(luma);
    const coverage = Math.min(1, (.028 + .6 * broad.dot(luma)) / Math.max(.001, excess));
    return rough.clone().lerp(surface.clone().add(narrow), weight * coverage);
  };
  for (const weight of [.14, .37, .69]) {
    const warm = film(amber, weight), cool = film(blue, weight);
    assert.ok(warm.x > rough.x && cool.z > rough.z);
    assert.ok(warm.clone().lerp(cool, .5).distanceTo(rough) < 1e-12, 'energy and mean colour preserved');
    assert.ok(film(broad, weight).distanceTo(rough) < 1e-12, 'a constant source is unchanged');
    const bulb = film(amber.clone().multiplyScalar(1000), weight).sub(surface);
    assert.ok(bulb.dot(luma) < .028 + 1.6 * broad.dot(luma), 'one hot sample cannot light the whole footprint');
  }
});

test('the clear area follows the water basin, falls with slope, rain and travel, and uses no extra field', () => {
  assert.ok(REAL_GROUND_GLSL.includes('soraRGNoiseTex(p / .16 + 1.9, footprint / .16).x'));
  assert.ok(WET_RESOLVE_GLSL.includes('vec2 centre = turn * p / .16 + 1.9;'));
  assert.ok(WET_RESOLVE_GLSL.includes('float hollowFill = smoothstep(.17,.83,hollow.x);'));
  const weights = /mix\(levelArea,([\d.]+),pond\) \* \(1\. - ([\d.]+) \* smoothstep/.exec(WET_RESOLVE_GLSL);
  assert.ok(weights);
  const [, clear, drops] = weights.map(Number);
  const area = (height: number, slope: number, pooled: number, rain: number, travel: number) => {
    const level = (.14 + .46 * MathUtils.smoothstep(height, .17, .83)) / (1 + 1.3 * slope * slope);
    return MathUtils.lerp(level, clear, pooled) * (1 - drops * MathUtils.smoothstep(rain, 0, .8)) /
      Math.sqrt(1 + 12 * travel * travel);
  };
  const still = area(.75, 0, 0, 0, 0);
  assert.ok(still > area(.25, 0, 0, 0, 0));
  assert.ok(still > area(.75, 1, 0, 0, 0));
  assert.ok(still > area(.75, 0, 0, .8, 0));
  assert.ok(still > area(.75, 0, 0, 0, .22));
  assert.equal(area(.75, 0, 0, 0, .22), area(.75, 0, 0, 0, -.22));
  assert.ok(still < area(.75, 0, 1, 0, 0));
  assert.ok(clear > .9 && clear <= 1, 'still water should resolve the image of the window');
  assert.ok(area(.75, 0, 1, 1, 0) > .5, 'the reflection survives the rain');
});

test('a skipped pocket cannot contribute a rim or slope, and roughness still includes its lost variance', () => {
  assert.ok(REAL_GROUND_GLSL.includes('w < 1. && keepA > 0. ? soraRGPocketOctave'));
  assert.ok(REAL_GROUND_GLSL.includes('w > 0. && keepB > 0. ? soraRGPocketOctave'));
  assert.ok(REAL_GROUND_GLSL.includes('if (keep <= 0.) return vec2(0.);'));
  assert.ok(REAL_GROUND_GLSL.includes('(1. - keep * keep)'));
  let skipped = 0;
  for (let k = 0; k <= 6; k++) for (let speed = 0; speed <= 110; speed++) {
    const size = Number(POCKET_CELL) * 2 ** k, travel = speed / 60;
    const stretch = Math.min(1 + 2 * travel / size, 32);
    const weight = 1 - MathUtils.smoothstep(travel / (size * stretch), .5, 1);
    if (weight > 0) continue;
    assert.equal(1 - MathUtils.smoothstep(travel / size, .18, .45), 0);
    skipped++;
  }
  assert.ok(skipped > 0);
});
