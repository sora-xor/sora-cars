import assert from 'node:assert/strict';
import test from 'node:test';
import { facetView, lampImageShare, LAMP_IMAGE_GLSL, LAMP_STREAK_GLSL, LAMP_WATER } from '../src/game/three/real/lamp-image';
import { readFileSync } from 'node:fs';
import { CARS_DEFAULTS } from '../src/game/three/real/car-layer';
import { reflectComposeFragment, reflectFragment, STRETCH_FRAGMENT } from '../src/game/three/real/pipeline-glsl';
import { WATER_BANDS } from '../src/game/three/real/ground-detail';
import { WHEEL_EXPOSURE_GLSL } from '../src/game/three/real/wheel-exposure';

type Pair = readonly [number, number];
/** GGX's slope distribution over the lens's box of tilts, summed directly. */
function bruteForce(tilt: Pair, half: Pair, alpha: number, n = 160): number {
  let sum = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = tilt[0] + half[0] * (2 * (i + .5) / n - 1), y = tilt[1] + half[1] * (2 * (j + .5) / n - 1);
    sum += alpha * alpha / (Math.PI * (alpha * alpha + x * x + y * y) ** 2);
  }
  return sum * 4 * half[0] * half[1] / (n * n);
}

test('A small lens in rough water returns the share of facets that mirror it', () => {
  for (const alpha of [.06, .12, .235]) for (const tilt of [[0, 0], [.05, 0], [0, .1], [.12, .08]] as Pair[]) {
    const half: Pair = [alpha * .12, alpha * .2], share = lampImageShare(tilt, half, alpha), truth = bruteForce(tilt, half, alpha);
    assert.ok(Math.abs(share / truth - 1) < .09, `alpha ${alpha}, tilt ${tilt}: ${share} against ${truth}`);
  }
});

test('A lens many facets wide stays within a third of the direct sum near its centre', () => {
  for (const half of [[.014, .116], [.02, .38]] as Pair[]) {
    const share = lampImageShare([0, 0], half, LAMP_WATER.film), truth = bruteForce([0, 0], half, LAMP_WATER.film, 400);
    assert.ok(share / truth > .67 && share / truth < 1.34, `${half}: ${share} against ${truth}`);
  }
});

test('Roughness spreads the image and never adds light', () => {
  // The integral over every tilt is the lens's own area, on a mirror and on bare stones alike.
  const half: Pair = [.02, .06];
  for (const alpha of [LAMP_WATER.pool, LAMP_WATER.film, LAMP_WATER.stones]) {
    let sum = 0; const reach = 5, n = 1400, step = 2 * reach / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) sum += lampImageShare([-reach + (i + .5) * step, -reach + (j + .5) * step], half, alpha);
    assert.ok(Math.abs(sum * step * step / (4 * half[0] * half[1]) - 1) < .03, `alpha ${alpha}`);
  }
  assert.ok(lampImageShare([0, 0], half, .001) > .99, 'a flat pool returns the whole lens');
  for (let a = .01, last = 2; a < .3; a += .01) { const s = lampImageShare([0, 0], half, a); assert.ok(s < last); last = s; }
});

test('From behind the car the two tail lamps stay two columns with dark road between them', () => {
  // The camera of the braking close-up: 11 cm over the road, 2.4 m behind lenses .75 m up and .55 m off the centre line.
  const eye = [0, .11, -2.4], lenses = [-.55, .55];
  const light = (x: number, z: number) => lenses.reduce((sum, lx) => {
    const v = [eye[0]! - x, eye[1]!, eye[2]! - z], l = [lx - x, .75, -z], vn = Math.hypot(...v), ln = Math.hypot(...l);
    const up = v[1]! / vn + l[1]! / ln, along = -(v[2]! / vn + l[2]! / ln), across = v[0]! / vn + l[0]! / ln;
    const tilt: Pair = [along / up, across / up];
    return sum + lampImageShare(tilt, [.5 * .052 * (1 + tilt[0] ** 2) / ln, .17 / (up * ln)], LAMP_WATER.film) * facetView(v[1]! / vn, tilt[0], LAMP_WATER.film);
  }, 0);
  for (const z of [-1.2, -1.6, -2]) {
    // The column runs from the lens to the point under the eye, so it lies between them on the road.
    const t = -z / 2.4, peak = Math.max(...Array.from({ length: 60 }, (_, i) => light(.55 * (1 - t) - .15 + i * .005, z)));
    assert.ok(light(0, z) < peak * .5 || t > .8, `z ${z}: ${light(0, z)} between, ${peak} in the column`);
    assert.ok(light(1.4, z) < peak * .08, `z ${z}: the next lane stays dark`);
  }
});

test('A puddle in a shower carries the lamp as wet asphalt does, not as a hole in its red', () => {
  // A tail lens .7 m up, 6 m away, and a tilt three lens widths beside its image: calm water shows nothing there.
  const half: Pair = [.0045, .03], beside: Pair = [.02, .1];
  const spread = (rain: number) => Math.hypot(LAMP_WATER.pool, LAMP_WATER.waves * Math.sqrt(1 + .3 * rain), LAMP_WATER.rain * Math.sqrt(rain));
  const film = Math.hypot(LAMP_WATER.film * Math.sqrt(.33), LAMP_WATER.waves);
  const wet = lampImageShare(beside, half, spread(1)), asphalt = lampImageShare(beside, half, film);
  assert.ok(wet > .6 * asphalt && wet < 1.6 * asphalt, `${wet} in the puddle, ${asphalt} on the film round it`);
  // The glass's own outline, all that calm water shows, ends well short of here (lampPoolShare).
  const edge = half.map(h => Math.max(spread(1), .22 * h));
  assert.ok(beside[1] > half[1] + edge[1]! * .9, 'the point lies outside the outline');
  // Calm water keeps the outline of the glass: without rain nothing is mixed in.
  assert.match(LAMP_STREAK_GLSL, /if \(struck > 0\.\) still = mix\(still, lampImageShare\(tilt, wide, ruffled\)/);
  assert.match(LAMP_STREAK_GLSL, /struck = smoothstep\(0\., \.6, soraRealRain\)/);
});

test('Facets turned from a low eye are hidden and those turned toward it show', () => {
  assert.equal(facetView(.05, -.06, .08), 0);
  assert.ok(facetView(.05, .1, .08) > 1.5);
  assert.ok(Math.abs(facetView(.8, 0, .01) - 1) < .01, 'from above the road every facet counts the same');
});

test('The shader states the same formula, is on by default and hands no lens to the trace', () => {
  assert.match(LAMP_IMAGE_GLSL, /1\.27324 \* extent\.x \* extent\.y \* inversesqrt\(spread\.x \* spread\.y\) \/ \(q \* q\)/);
  assert.match(LAMP_STREAK_GLSL, /pow\(1\. - incidence, 5\.\)/);
  assert.equal(CARS_DEFAULTS.streakOptics, 1);
  assert.equal(CARS_DEFAULTS.lampReflect, 0);
});

test('The road under a lamp image is measured from the camera, not from the far origin', () => {
  // At 3 km a float steps by a quarter of a millimetre: a pixel's width with the lens 10 cm above the road.
  assert.ok(Math.fround(3000 + 1e-4) - 3000 < 1e-9, 'such a step is lost in a world position');
  assert.doesNotMatch(LAMP_STREAK_GLSL, /(?:dFdx|dFdy|fwidth)\(vStreakPos/);
  assert.match(LAMP_STREAK_GLSL, /cross\(dFdx\(vStreakNear\), dFdy\(vStreakNear\)\)/);
});

test('The side of a mirrored car spreads as the image of its lamp does', () => {
  // The same water as the lamps' images: the film's slope, its share on a full sheet, and none where water stands.
  const slope = LAMP_WATER.film.toFixed(4).replace('.', '\\.');
  for (const shader of [STRETCH_FRAGMENT, reflectComposeFragment('', 4)]) {
    assert.match(shader, new RegExp(`4\\.0 \\* ${slope} \\* mix\\(1\\.0, \\.577,`));
    assert.match(shader, new RegExp(`1\\.0 - smoothstep\\(${WATER_BANDS.pooledFrom}, ${WATER_BANDS.pooledFull}, gloss\\)`));
  }
  assert.match(STRETCH_FRAGMENT, /stagger = \(float\(\(y & 1\) \* 4 \+ \(y & 2\) \+ \(y >> 2\)\) \+ 0\.5\) \/ 8\.0 - 0\.5/);
  assert.match(STRETCH_FRAGMENT, /reach \* max\(0\.0, 1\.0 - abs\(u\) \* reach\)/);
  // The gather as the shader sums it. `mirror(column)` gives a texel's light and how far away what it mirrors stands.
  const gather = (at: number, side: number, eye: number, mirror: (column: number) => Pair) => {
    let sum = 0, weight = 0;
    for (let y = 0; y < 8; y++) for (let x = -1; x < 2; x++) {
      const row = (y < 4 ? 2 * y + 1 : 15 - 2 * y) / 96, stagger = ((y & 1) * 4 + (y & 2) + (y >> 2) + .5) / 8 - .5;
      const u = (x + stagger) / 1.5, [light, away] = mirror(at + Math.floor(u * side + .5)), reach = 1 + eye / away;
      const w = row * reach * Math.max(0, 1 - Math.abs(u) * reach);
      sum += w * light; weight += w;
    }
    return sum / weight;
  };
  assert.ok(Math.abs(gather(100, 30, 2, () => [3, 4]) - 3) < 1e-12, 'an even reflection stays as bright as it was');
  // A dark car two metres on, right of column 100, against a street lamp's glow forty metres off.
  const edge = Array.from({ length: 81 }, (_, i) => gather(60 + i, 30, 2, column => column >= 100 ? [0, 2] : [1, 40]));
  const steps = edge.slice(1).map((v, i) => edge[i]! - v);
  assert.ok(Math.max(...steps) < .2 && Math.min(...steps) > -.03, `no trace pixel takes a fifth of the fall: ${Math.max(...steps)}`);
  assert.ok(edge.filter(v => v > .1 && v < .9).length >= 8, 'which spreads over eight of them or more');
  assert.ok(edge[0]! > .999 && edge[80]! < .001, 'and only near the edge');
  const wide = (away: number) => Array.from({ length: 81 }, (_, i) => gather(60 + i, 30, 2, column => column >= 100 ? [0, away] : [1, away])).filter(v => v > .1 && v < .9).length;
  assert.ok(wide(.5) < .6 * wide(20), `what stands close to the water keeps a tighter edge: ${wide(.5)}, ${wide(20)}`);
});

test('A ray skimming the road passes over the asphalt it left and still finds kerbs and cars', () => {
  const shader = reflectFragment('');
  const rule = /climb \* travelled < ([.\d]+) \+ ([.\d]+) \* travelled/.exec(shader);
  assert.ok(rule, 'the trace asks how far a ray has climbed');
  assert.match(shader, /ground && hitSigned > 0\.0/, 'cars (negative distance) are always hits');
  const clear = (travelled: number) => Number(rule[1]) + Number(rule[2]) * travelled;
  assert.ok(clear(4) < .1, 'the face of a 15 cm kerb 4 m on still mirrors');
  assert.ok(clear(20) > .1, 'a crown or a ridge 20 m on does not');
  assert.ok(clear(0) > .013 + 3 * .0028, 'the top leaf of a drift (nature-leaves.ts) hangs no slab in the water below it');
  assert.doesNotMatch(shader, /climb < /, 'at any angle');
});

test('A spinning wheel takes a pose every few pixels of its sweep, and none it does not need', () => {
  const rule = /clamp\(int\(arc \* ([.\d]+)\), (\d+), (\d+)\)/.exec(WHEEL_EXPOSURE_GLSL);
  assert.ok(rule);
  const poses = (arc: number) => 2 * (arc < 4 ? 1 : arc < 10 ? 2 : Math.min(Number(rule[3]), Math.max(Number(rule[2]), Math.trunc(arc * Number(rule[1]))))) + 1;
  assert.equal(poses(8), 5, 'a wheel in the chase view costs what it did');
  assert.ok(150 / poses(150) < 5, 'a close wheel leaves under five pixels between poses');
  assert.ok(poses(4000) <= 33, 'and never more than 33');
});

test('Spray noise gives way to its mean before it is finer than a pixel', () => {
  const source = readFileSync(new URL('../src/game/three/driving-effects.ts', import.meta.url), 'utf8');
  const detail = source.slice(source.indexOf('if (sprayDetail) {'), source.indexOf('float edge = max(0., 1. - r2'));
  const scale = (name: string) => Math.max(...new RegExp(name).exec(detail)!.slice(1, 4).map(Number));
  const fine = scale('mistDensity\\(sprayFlow \\* vec3\\(([.\\d]+), ([.\\d]+), ([.\\d]+)\\)'), thread = scale('strands = sprayFlow \\* vec3\\(([.\\d]+), ([.\\d]+), ([.\\d]+)\\)');
  // `cell` is how much of a noise cell one pixel spans at the base scale; each octave multiplies it.
  assert.match(detail, /1\. - smoothstep\(\.1, \.27, cell\)/);
  assert.match(detail, /1\. - smoothstep\(\.035, \.1, cell\)/);
  assert.ok(.27 * fine < 1 && .1 * thread < 1, `gone before a cell per pixel (${.27 * fine}, ${.1 * thread})`);
});

test('No shader of this round names a variable with a word GLSL ES keeps for itself', () => {
  // TypeScript cannot see inside the strings; a browser rejects the whole program, and with it every lamp image.
  const reserved = 'attribute varying coherent restrict readonly writeonly resource atomic_uint noperspective patch sample subroutine common partition active asm class union enum typedef template this goto inline noinline public static extern external interface long short double half fixed unsigned superp input output hvec2 hvec3 hvec4 dvec2 dvec3 dvec4 fvec2 fvec3 fvec4 sampler3DRect filter sizeof cast namespace using';
  const declared = new RegExp(`\\b(?:float|int|uint|bool|[biu]?vec[234]|mat[234])\\s+(?:[^;(){}]*,\\s*)?(${reserved.split(' ').join('|')})\\b\\s*[=;,]`);
  for (const file of ['real/lamp-image', 'tail-streaks', 'driving-effects', 'real/pipeline-glsl', 'real/wet-lights', 'real/volumetric',
    'real/night-air', 'real/rain', 'real/wheel-exposure', 'real/tyre-sheet', 'real/tyre-droplets', 'real/car-enamel', 'real/car-layer']) {
    const source = readFileSync(new URL(`../src/game/three/${file}.ts`, import.meta.url), 'utf8');
    for (const [index, line] of source.split('\n').entries()) {
      assert.doesNotMatch(line.replace(/\/\/.*/, ''), declared, `${file}.ts:${index + 1}`);
    }
  }
  assert.match('float cast = 1.;', declared, 'the rule finds the word that slipped through once');
});

test('Still water reads the half-resolution trace through a filter without corners', () => {
  const shader = reflectComposeFragment('', 4);
  assert.match(shader, /k < 9;/);
  // The quadratic spline of the shader: weights that add to one, and no kink where the nearest texel changes.
  const weights = (f: number) => [.5 * (.5 - f) ** 2, .75 - f * f, .5 * (.5 + f) ** 2];
  for (const f of [-.5, -.2, 0, .37, .5]) assert.ok(Math.abs(weights(f).reduce((a, b) => a + b) - 1) < 1e-12);
  assert.match(shader, /columns = vec3\(0\.5 \* \(0\.5 - f\.x\) \* \(0\.5 - f\.x\), 0\.75 - f\.x \* f\.x, 0\.5 \* \(0\.5 \+ f\.x\) \* \(0\.5 \+ f\.x\)\)/);
  const [, middle, right] = weights(.5), [left, next] = weights(-.5);
  assert.ok(Math.abs(middle! - left!) < 1e-12 && Math.abs(right! - next!) < 1e-12, 'continuous from texel to texel');
});
