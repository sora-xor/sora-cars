import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { runnerImport } from 'vite';
import { carGrid, gridClipRemap } from '../src/game/three/real/car-fallback';
import { realGlossFragment, realGlossKey } from '../src/game/three/real/gloss';
import { cubeUvSize, GRAIN_BYTES_PER_UNIT, grainTile, jitterTerms, reprojectUv, shadowUnlit, temporalWeights } from '../src/game/three/real/pass-math';
import { realGroundSlope, setRealGroundSlope } from '../src/game/three/real/ground-detail';
import { REAL_GRADE_GLSL, reflectFragment } from '../src/game/three/real/pipeline-glsl';
import { createScaleController, haltonJitter, QUALITY_LADDER, rungCost } from '../src/game/three/real/scale';
import { createFrameTimer } from '../src/game/three/real/frame-timer';

const physical = THREE.ShaderLib.physical.fragmentShader;
const basic = THREE.ShaderLib.basic.fragmentShader;

test('gloss: written to alpha after the last built-in chunk, computed after the lights, env specular removed once', () => {
  const out = realGlossFragment(physical, 'wetness * 0.9');
  assert.ok(out.startsWith('uniform float soraRealSsrOn;\nfloat soraRealGloss = 0.0;\n'));
  const lights = out.indexOf('#include <lights_fragment_end>');
  const compute = out.indexOf('soraRealGloss = clamp(float(wetness * 0.9), 0.0, 1.0);');
  const remove = out.indexOf('reflectedLight.indirectSpecular *= 1.0 - soraRealGloss * soraRealSsrOn;');
  const dithering = out.indexOf('#include <dithering_fragment>');
  const write = out.indexOf('gl_FragColor.a = 1.0 - soraRealGloss;');
  assert.ok(lights > 0 && compute > lights && remove > compute, 'gloss is computed after the lights, then removes env specular');
  assert.ok(write > dithering && write > out.indexOf('#include <premultiplied_alpha_fragment>'), 'alpha is written after premultiplied alpha and dithering');
  assert.equal(out.split('gl_FragColor.a = 1.0 - soraRealGloss;').length, 2, 'one alpha write');
  assert.match(out, /clearcoatSpecularIndirect \*= 1\.0 - soraRealGloss \* soraRealSsrOn;/);
});

test('gloss: materials without lights compute it before opaque_fragment; unknown layouts are refused', () => {
  const out = realGlossFragment(basic, '0.5');
  assert.ok(out.indexOf('soraRealGloss = clamp(float(0.5), 0.0, 1.0);') < out.indexOf('#include <opaque_fragment>'));
  assert.ok(!out.includes('reflectedLight.indirectSpecular *='), 'no lights, nothing to remove');
  assert.throws(() => realGlossFragment('void main() { gl_FragColor = vec4(1.0); }', '1.0'), /opaque_fragment/);
  assert.notEqual(realGlossKey('a'), realGlossKey('b'), 'each expression is its own program');
});

test('car grid: whole-pixel square cells from the output height, covering the output from its top-left', () => {
  assert.deepEqual(carGrid(1920, 1080), { cell: 3, cellsWide: 640, cellsHigh: 360 });
  assert.deepEqual(carGrid(2560, 1440), { cell: 4, cellsWide: 640, cellsHigh: 360 });
  assert.deepEqual(carGrid(1672, 941), { cell: 3, cellsWide: 558, cellsHigh: 314 });
  assert.deepEqual(carGrid(300, 200), { cell: 1, cellsWide: 300, cellsHigh: 200 });
  for (const [w, h] of [[1672, 941], [1366, 768], [3456, 2234]] as const) {
    const grid = carGrid(w, h);
    assert.ok(grid.cellsWide * grid.cell >= w && (grid.cellsWide - 1) * grid.cell < w);
    assert.ok(grid.cellsHigh * grid.cell >= h && (grid.cellsHigh - 1) * grid.cell < h);
  }
});

test('car grid: the clip remap keeps the output top-left and pixel scale when the grid overhangs right and bottom', () => {
  const [sx, ox, sy, oy] = gridClipRemap(1672, 941, 1674, 942);
  const toGrid = (ndc: number, s: number, o: number) => ndc * s + o;
  // Output left edge and top edge stay at the grid's left and top edges.
  assert.ok(Math.abs(toGrid(-1, sx, ox) + 1) < 1e-12);
  assert.ok(Math.abs(toGrid(1, sy, oy) - 1) < 1e-12);
  // The output's right edge lands 2 px short of the grid's right edge, its bottom 1 px above the grid's bottom.
  assert.ok(Math.abs((toGrid(1, sx, ox) + 1) / 2 * 1674 - 1672) < 1e-9);
  assert.ok(Math.abs((1 - toGrid(-1, sy, oy)) / 2 * 942 - 941) < 1e-9);
});


test('scale controller (GPU timer): steps down under sustained load at once, up only with predicted headroom', () => {
  const c = createScaleController({ downFrames: 4, upFrames: 10 });
  // A GPU over budget slows the frames to its pace (fifth pass: a GPU time over its interval is not the GPU's).
  const feed = (frames: number, gpu: number | null, interval = Math.max(16.7, gpu ?? 0)) => { for (let i = 0; i < frames; i++) c.update(interval, gpu); };
  assert.equal(c.scale, 1);
  feed(3, 19);
  assert.equal(c.scale, 1, 'a short spike does not step down');
  feed(1, 19);
  assert.equal(c.scale, 0.9, 'four frames over budget: one step down');
  feed(60, 13.5);
  assert.equal(c.scale, 0.9, '13.5 ms at .9 predicts ~16 ms at 1.0: over the headroom, stay');
  feed(30, 9);
  assert.equal(c.scale, 1, 'plenty of headroom: back up');
  // A GPU at 40 ms at full scale whose time follows the scale (the default costs: three quarters with the pixels).
  for (let i = 0; i < 400; i++) { const gpu = 40 * (0.25 + 0.75 * c.scale ** 2); c.update(Math.max(16.7, gpu), gpu); }
  assert.equal(c.scale, 0.5, 'never below the last step');
  c.reset();
  assert.equal(c.scale, 1);
});

test('scale controller (frame intervals only): down on dropped frames, probes up, backs off after a failed probe', () => {
  const c = createScaleController({ downFrames: 4, upFrames: 10 });
  const feed = (frames: number, interval: number) => { for (let i = 0; i < frames; i++) c.update(interval, null); };
  feed(4, 33.3);
  assert.equal(c.scale, 0.9);
  feed(4 + 9, 16.7);
  assert.equal(c.scale, 0.9, 'cool-down, then waits out the probe interval');
  feed(1, 16.7);
  assert.equal(c.scale, 1, 'probes up after the wait');
  feed(4 + 4, 33.3);
  assert.equal(c.scale, 0.9, 'the probe dropped frames: back down');
  feed(4 + 19, 16.7);
  assert.equal(c.scale, 0.9, 'the next probe waits twice as long');
  feed(1, 16.7);
  assert.equal(c.scale, 1);
  assert.equal(c.update(Number.NaN, null), 1, 'bad samples change nothing');
});

test('fifth pass: a GPU time longer than its frame\'s interval is not the GPU\'s work; the interval decides then', () => {
  // Round 27, M1 Ultra (ANGLE Metal): the timer read 14-28 ms for frames that drew back to back in 6-11 ms and held
  // 60 Hz; a GPU cannot finish more than an interval's work per interval for long.
  const c = createScaleController({ downFrames: 4, upFrames: 10 });
  for (let i = 0; i < 200; i++) c.update(16.7, 24);
  assert.equal(c.index, 0, 'a 24 ms timer while every frame comes on time does not step down');
  for (let i = 0; i < 4; i++) c.update(33.3, 24);
  assert.equal(c.index, 1, 'frames dropping, the timer within their interval: one step down');
  for (let i = 0; i < 4 + 9; i++) c.update(16.7, 24);
  assert.equal(c.index, 1, 'on time again, the timer over the interval: the frame-interval wait');
  c.update(16.7, 24);
  assert.equal(c.index, 0, 'then the frame-interval probe climbs back');
  // A timer within its interval still leads, a little rAF jitter allowed: 19 ms of GPU in 18.5 ms intervals steps down.
  const d = createScaleController({ downFrames: 4, upFrames: 10 });
  for (let i = 0; i < 4; i++) d.update(18.5, 19);
  assert.equal(d.index, 1);
});

test('sixth pass: a step that does not lower the measured cost by half its predicted saving goes back up and holds', () => {
  // Round 27 sixth pass, Irohazaka 0:0.3 on the M1 Ultra: frames bound by the CPU at 20 ms walked the ladder down to
  // half the world's resolution and stayed at 20.7 ms p50: no rung lowered the cost. Now a step whose saving is under
  // half its prediction goes back up and holds there, then tries again after a wait that doubles each time.
  const costs = QUALITY_LADDER.map(rung => rungCost(rung));
  const options = { steps: QUALITY_LADDER.map(rung => rung.scale), costs, downFrames: 4, upFrames: 10 };
  const c = createScaleController(options);
  let lowest = 0, tries = 0;
  for (let i = 0; i < 3000; i++) {
    const before = c.index;
    c.update(20, null);
    lowest = Math.max(lowest, c.index);
    if (c.index === 2 && before !== 2) tries++;
  }
  assert.ok(lowest <= 2, `the world's scale never drops for nothing (lowest rung ${lowest})`);
  assert.equal(c.index, 1, 'back on the rung before the step that saved nothing');
  assert.ok(tries >= 2 && tries <= 4, `it tries again, less and less often (${tries} tries in 3000 frames)`);
  // A small step (rung 1: the parked cars and half the leaves, a CPU saving a GPU timer cannot see) is never judged.
  assert.ok(QUALITY_LADDER[1]!.scale === 1 && QUALITY_LADDER[1]!.parked === false);
  // Steps that save what they predict go on until the frame fits.
  const d = createScaleController(options);
  for (let i = 0; i < 400; i++) d.update(20 * costs[d.index]! / costs[0]!, null);
  assert.equal(d.index, 3, 'down to the first rung that fits the budget, and no further');
  // With a GPU timer as well.
  const g = createScaleController(options);
  for (let i = 0; i < 3000; i++) g.update(20, 19.5);
  assert.equal(g.index, 1);
});

test('reflection shader: three\'s cube-UV chunk and the ground slope stay separate lines; the slope takes the gloss', () => {
  const source = reflectFragment(realGroundSlope().glsl);
  for (const line of source.split('\n')) assert.ok(!/#\s*(endif|else)[^\s/]/.test(line), `directive glued to code: ${line}`);
  assert.match(source, /soraRealGroundSlope\(worldPosition, footprint, gloss\)/);
  assert.throws(() => setRealGroundSlope('vec2 soraRealGroundSlope(vec3 w, float f) { return vec2(0.); }'), /float gloss/);
});

test('quality ladder: full frame first, cost falls on every rung, reflections off last; the controller walks it both ways', () => {
  assert.deepEqual(QUALITY_LADDER[0], { scale: 1, ssrSteps: 28, ao: true });
  // Round 27 sixth pass: the CPU losses first (the parked cars, half the leaves), then the occlusion and the pockets at
  // full world scale; no later rung brings any back.
  assert.deepEqual(QUALITY_LADDER[1], { scale: 1, ssrSteps: 28, ao: true, parked: false, leaves: false });
  assert.deepEqual(QUALITY_LADDER[2], { scale: 1, ssrSteps: 28, ao: false, pockets: false, parked: false, leaves: false });
  assert.ok(QUALITY_LADDER.slice(2).every(rung => !rung.ao && rung.pockets === false && rung.parked === false && rung.leaves === false));
  assert.equal(rungCost(QUALITY_LADDER[0]!), 1);
  const costs = QUALITY_LADDER.map(rung => rungCost(rung));
  for (let i = 1; i < costs.length; i++) assert.ok(costs[i]! < costs[i - 1]!, `rung ${i} is cheaper than rung ${i - 1}`);
  assert.equal(QUALITY_LADDER.at(-1)!.ssrSteps, 0);
  const c = createScaleController({ steps: QUALITY_LADDER.map(rung => rung.scale), costs, downFrames: 4, upFrames: 10 });
  // A GPU far over budget whose time follows the rungs (each step saves what it predicts).
  for (let i = 0; i < 400; i++) c.update(60 * costs[c.index]!, 60 * costs[c.index]!);
  assert.equal(c.index, QUALITY_LADDER.length - 1, 'a GPU far over budget ends with the reflections off');
  // At the last rung the scale does not change going up one rung; the costs still predict the reflections' price.
  const last = costs.at(-1)!, previous = costs.at(-2)!;
  for (let i = 0; i < 30 && c.index === QUALITY_LADDER.length - 1; i++) c.update(16.7, 0.8 * 16.67 * 0.82 * last / previous);
  assert.equal(c.index, QUALITY_LADDER.length - 2, 'headroom for the reflections: they come back');
  for (let i = 0; i < 60; i++) c.update(16.7, 16.67 * 0.82 * (costs.at(-2)! / costs.at(-3)!) * 1.05);
  assert.equal(c.index, QUALITY_LADDER.length - 2, 'not enough headroom for the next rung: stay');
});

test('jitter: Halton(2,3) centred sub-pixel offsets, cycle of 8, mean near zero', () => {
  const samples = Array.from({ length: 8 }, (_, i) => haltonJitter(i));
  for (const [x, y] of samples) assert.ok(Math.abs(x) <= 0.5 && Math.abs(y) <= 0.5);
  assert.deepEqual(haltonJitter(8), haltonJitter(0));
  assert.deepEqual(samples[0], [0, 1 / 3 - 0.5]);
  const mean = samples.reduce((m, [x, y]) => [m[0] + x / 8, m[1] + y / 8], [0, 0]);
  assert.ok(Math.abs(mean[0]) < 0.07 && Math.abs(mean[1]) < 0.07);
});

test('cube-UV defines match three r186 for a 256-high PMREM', () => {
  assert.deepEqual(cubeUvSize(256, new THREE.Vector3()).toArray(), [1 / 336, 1 / 256, 6]);
});

test('temporal: native weights match the clamped 3×3 gather and retain the centre gloss at every phase', () => {
  const weights = new THREE.Matrix3();
  for (let frame = 0; frame < 8; frame++) {
    const [jx, jy] = haltonJitter(frame);
    temporalWeights(jx, jy, weights);
    for (const [w, h] of [[1, 1], [1440, 810], [1903, 941]]) {
      for (const x of [0, w >> 1, w - 1]) for (const y of [0, h >> 1, h - 1]) {
        const centre = weights.elements[4];
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const u = Math.min(w - 1, Math.max(0, Math.floor(x + .5 + jx) + i));
          const v = Math.min(h - 1, Math.max(0, Math.floor(y + .5 + jy) + j));
          const d2 = (u + .5 - jx - (x + .5)) ** 2 + (v + .5 - jy - (y + .5)) ** 2;
          const weight = weights.elements[(v - y + 1) * 3 + u - x + 1]!;
          assert.ok(Math.abs(weight - Math.exp(-2.29 * d2)) < 1e-12);
          assert.ok(weight <= centre && (weight < centre || (u === x && v === y)));
        }
      }
    }
  }
});

test('temporal: the jitter terms move a projected point by exactly the jitter in world pixels', () => {
  const camera = new THREE.PerspectiveCamera(58, 1920 / 1080, 0.12, 600);
  camera.position.set(0, 1.4, 5); camera.lookAt(0, 0.5, -20); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  const point = new THREE.Vector3(2.3, 0.2, -14);
  const toPixels = () => { const p = point.clone().project(camera); return [(p.x * 0.5 + 0.5) * 1920, (p.y * 0.5 + 0.5) * 1080]; };
  const [x0, y0] = toPixels();
  const [jx, jy] = jitterTerms(0.25, -0.375, 1920, 1080);
  camera.projectionMatrix.elements[8]! -= jx; camera.projectionMatrix.elements[9]! -= jy;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  const [x1, y1] = toPixels();
  assert.ok(Math.abs(x1 - x0 - 0.25) < 1e-6 && Math.abs(y1 - y0 + 0.375) < 1e-6, `moved ${x1 - x0}, ${y1 - y0}`);
});

test('temporal: reprojection returns last frame\'s uv of a static point for a moving, turning camera', () => {
  const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.12, 600);
  const place = (z: number, yaw: number) => { camera.position.set(0.3, 1.3, z); camera.rotation.set(-0.08, yaw, 0); camera.updateMatrixWorld(); camera.updateProjectionMatrix(); };
  const viewProjection = () => new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const point = new THREE.Vector3(-1.7, 0, -22);
  place(0, 0.02);
  const previous = viewProjection();
  const before = point.clone().applyMatrix4(previous);
  place(-1.16, 0.035); // 250 km/h at 60 Hz, turning
  const current = viewProjection(), now = point.clone().applyMatrix4(current);
  const uv = [now.x * 0.5 + 0.5, now.y * 0.5 + 0.5], depth = now.z * 0.5 + 0.5;
  const back = reprojectUv(uv[0]!, uv[1]!, depth, current.clone().invert().elements, previous.elements);
  assert.ok(back);
  assert.ok(Math.abs(back[0] - (before.x * 0.5 + 0.5)) < 1e-5 && Math.abs(back[1] - (before.y * 0.5 + 0.5)) < 1e-5);
  // A point behind last frame's camera (it turned round) does not reproject.
  place(-1.16, 0.035 + Math.PI);
  assert.equal(reprojectUv(uv[0]!, uv[1]!, depth, current.clone().invert().elements, viewProjection().elements), null);
});

test('grade: contrast on luminance alone keeps colour ratios, and the exported inverse undoes it (cars land on their finished colours)', () => {
  // A line-by-line JS mirror of REAL_GRADE_GLSL (asserted to still read as written).
  assert.match(REAL_GRADE_GLSL, /float graded = 0\.18 \* pow\(max\(l, 1e-10\) \/ 0\.18, contrast\);\s+c \*= graded \/ max\(l, 1e-10\);/);
  assert.match(REAL_GRADE_GLSL, /float ungraded = 0\.18 \* pow\(max\(l, 1e-10\) \/ 0\.18, 1\.0 \/ max\(contrast, 1e-3\)\);\s+return c \* \(ungraded \/ max\(l, 1e-10\)\);/);
  const luma = (c: number[]) => 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
  const grade = (c: number[], k: number, s: number) => {
    const clamped = c.map(v => Math.max(v, 0)), l = luma(clamped), graded = 0.18 * (Math.max(l, 1e-10) / 0.18) ** k;
    const g = clamped.map(v => v * graded / Math.max(l, 1e-10));
    return g.map(v => Math.max(graded + (v - graded) * s, 0));
  };
  const inverse = (c: number[], k: number, s: number) => {
    const l = luma(c), u = c.map(v => Math.max(l + (v - l) / s, 0)), ungraded = 0.18 * (Math.max(l, 1e-10) / 0.18) ** (1 / k);
    return u.map(v => v * ungraded / Math.max(l, 1e-10));
  };
  // Exact inside the gamut the saturation keeps positive (a lens past it loses only the channel the grade clipped).
  for (const colour of [[0.02, 0.015, 0.01], [0.3, 0.25, 0.2], [1.2, 0.2, 0.1], [0.05, 0.06, 0.09], [0.004, 0.002, 0.001]]) {
    const back = inverse(grade(colour, 1.2, 1.1), 1.2, 1.1);
    colour.forEach((v, i) => assert.ok(Math.abs(back[i]! - v) < 1e-9 * Math.max(1, v), `${colour} -> ${back}`));
    // Contrast alone keeps every colour ratio (a per-channel power raised them to the contrast: orange darks).
    const contrastOnly = grade(colour, 1.2, 1);
    assert.ok(Math.abs(contrastOnly[0]! / contrastOnly[2]! - colour[0]! / colour[2]!) < 1e-9 * colour[0]! / colour[2]!);
  }
});

test('shadows: a light that gives no light keeps its map undrawn, never before its map exists, and is drawn again once lit (critique 2 F1)', () => {
  const key = new THREE.DirectionalLight(0xffffff, 0);
  key.castShadow = true;
  // Never drawn: drawn this frame whatever its light (a receiver must not sample a missing map).
  assert.equal(shadowUnlit(key), false);
  key.shadow.map = new THREE.WebGLRenderTarget(4, 4);
  assert.equal(shadowUnlit(key), true, 'intensity 0 (Tokyo\'s overcast night)');
  // Dawn: the first frame with any light is drawn (no stale map under a lit key).
  key.intensity = 1e-6;
  assert.equal(shadowUnlit(key), false);
  key.color.setRGB(0, 0, 0);
  assert.equal(shadowUnlit(key), true, 'black colour');
  key.color.setRGB(0, 0, 1e-6);
  assert.equal(shadowUnlit(key), false, 'any channel lit');
  // Program-defining state is never touched.
  assert.equal(key.castShadow, true);
  key.shadow.map.dispose();
});

test('grain: the tile is clumped (2-3 px), unit variance per channel, the channels 90% shared, and it tiles (critique 2 B9)', () => {
  const size = 128, bytes = grainTile(size, 0.8);
  assert.deepEqual(grainTile(size, 0.8), bytes, 'deterministic');
  const field = (c: number) => Float64Array.from({ length: size * size }, (_, i) => (bytes[i * 4 + c]! - 128) / GRAIN_BYTES_PER_UNIT);
  const [r, g, b] = [0, 1, 2].map(field) as [Float64Array, Float64Array, Float64Array];
  const mean = (f: Float64Array) => f.reduce((a, v) => a + v, 0) / f.length;
  const covariance = (f: Float64Array, h: Float64Array) => { const mf = mean(f), mh = mean(h); let s = 0; for (let i = 0; i < f.length; i++) s += (f[i]! - mf) * (h[i]! - mh); return s / f.length; };
  for (const f of [r, g, b]) assert.ok(Math.abs(covariance(f, f) - 1) < 0.03, `variance ${covariance(f, f)}`);
  const correlation = covariance(r, b) / Math.sqrt(covariance(r, r) * covariance(b, b));
  assert.ok(correlation > 0.85 && correlation < 0.95, `channels ${correlation}`);
  // Autocorrelation along x (wrapping): high at 1 px, gone by 4 px (white noise: 0 at 1 px).
  const lag = (d: number) => { const shifted = Float64Array.from(r, (_, i) => r[Math.floor(i / size) * size + (i % size + d) % size]!); return covariance(r, shifted) / covariance(r, r); };
  assert.ok(lag(1) > 0.55 && lag(1) < 0.8, `lag 1 ${lag(1)}`);
  assert.ok(Math.abs(lag(4)) < 0.1, `lag 4 ${lag(4)}`);
  // It tiles: the wrap seam correlates as an inner pair does.
  let seam = 0, inner = 0;
  for (let y = 0; y < size; y++) { seam += r[y * size + size - 1]! * r[y * size]!; inner += r[y * size + 10]! * r[y * size + 11]!; }
  assert.ok(Math.abs(seam / size - inner / size) < 0.2, `seam ${seam / size} inner ${inner / size}`);
});

test('a race world that failed to build is built again when the picture family changes (review 2 #5)', async t => {
  // world.ts loads through Vite (its asset URLs); in node every build fails (no document), as a failed rebuild does in a
  // browser. Switching from a failed picture family back to one that may build must try again, not keep the null.
  const { module: { getRaceWorld, setPicture } } = await runnerImport<typeof import('./helpers/race-world-entry')>(
    fileURLToPath(new URL('./helpers/race-world-entry.ts', import.meta.url)));
  const warn = t.mock.method(console, 'warn', () => {});
  const attempts = () => warn.mock.calls.filter(call => String(call.arguments[0]).startsWith('3D renderer unavailable')).length;
  const canvas = { dataset: {} } as unknown as HTMLCanvasElement;
  setPicture('real');
  assert.equal(getRaceWorld(canvas), null);
  assert.equal(attempts(), 1);
  assert.equal(canvas.dataset.renderer, 'canvas-compatibility');
  getRaceWorld(canvas);
  assert.equal(attempts(), 1, 'the same family: the failure stands (no new build every frame)');
  setPicture('pixel');
  getRaceWorld(canvas);
  assert.equal(attempts(), 2, 'another family: built again');
  setPicture('clean');
  getRaceWorld(canvas);
  assert.equal(attempts(), 2, 'clean is pixel\'s family');
  setPicture('real');
  getRaceWorld(canvas);
  assert.equal(attempts(), 3, 'back to the real picture: built again');
});

/**
 * A WebGL2 context's timer queries as a browser keeps them: a query finishes a frame after it ends; a lost context
 * takes its queries and enabled extensions with it (a dead query never reports a result, the extension's enums are
 * refused until it is fetched again).
 */
function timerContext() {
  const TIME_ELAPSED_EXT = 0x88bf, GPU_DISJOINT_EXT = 0x8fbb;
  const state = { generation: 0, enabled: false, frame: 0, active: null as null | { generation: number } };
  const ended = new Map<object, number>();
  const gl = {
    QUERY_RESULT_AVAILABLE: 0x8867, QUERY_RESULT: 0x8866, CURRENT_QUERY: 0x8865,
    createQuery: () => ({ generation: state.generation }),
    beginQuery(target: number, query: { generation: number }) { if (target === TIME_ELAPSED_EXT && state.enabled && query.generation === state.generation) state.active = query; },
    endQuery(target: number) { if (target === TIME_ELAPSED_EXT && state.enabled && state.active) { ended.set(state.active, state.frame); state.active = null; } },
    getQuery: (target: number) => target === TIME_ELAPSED_EXT && state.enabled ? state.active : null,
    getQueryParameter(query: { generation: number }, name: number) {
      if (query.generation !== state.generation || !ended.has(query)) return name === gl.QUERY_RESULT_AVAILABLE ? (query.generation === state.generation ? false : null) : null;
      return name === gl.QUERY_RESULT_AVAILABLE ? state.frame > ended.get(query)! : 5e6; // 5 ms
    },
    getParameter: (name: number) => name === GPU_DISJOINT_EXT && state.enabled ? false : null,
    deleteQuery(query: object) { ended.delete(query); },
  };
  const extension = { TIME_ELAPSED_EXT, GPU_DISJOINT_EXT };
  const canvas = new EventTarget();
  const renderer = { getContext: () => gl, domElement: canvas,
    extensions: { has: (name: string) => name === 'EXT_disjoint_timer_query_webgl2', get: () => { state.enabled = true; return extension; } } };
  return {
    renderer: renderer as unknown as THREE.WebGLRenderer, state,
    lose() { state.generation++; state.enabled = false; state.active = null; canvas.dispatchEvent(new Event('webglcontextlost')); },
    // Three makes a new extensions object on a restore; the timer's extension is enabled once fetched from it.
    restore() { renderer.extensions = { ...renderer.extensions }; canvas.dispatchEvent(new Event('webglcontextrestored')); },
  };
}

test('GPU frame timer: measures again after a lost and restored context, on frame intervals meanwhile (review 2 #6)', () => {
  const context = timerContext(), timer = createFrameTimer(context.renderer);
  const frames = (count: number) => {
    const times: (number | null)[] = [];
    for (let i = 0; i < count; i++) { times.push(timer.poll()); timer.begin(); context.state.frame++; timer.end(); }
    return times;
  };
  assert.ok(timer.available);
  assert.deepEqual(frames(4), [null, null, 5, 5], 'a frame\'s time arrives once its query has finished');
  // Lost in the middle of a frame, with queries waiting; restored. Its dead queries must not hold the timer up.
  timer.begin(); context.lose(); timer.end(); context.restore();
  const after = frames(12);
  assert.ok(after.slice(2).every(time => time === 5), `measured again after the restore: ${JSON.stringify(after)}`);
  // While the context is lost there is no timer: the ladder runs on frame intervals.
  context.lose();
  assert.equal(timer.available, false);
  assert.equal(timer.poll(), null);
  context.restore();
  assert.ok(timer.available, 'the timer is fetched again from the restored context');
  timer.dispose();
});
