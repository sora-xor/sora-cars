import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Round 26 (CARS, Codex review 1 #8): the car composite, the bloom's car mask, the reflection trace's stored distance and
// the late layer's depth decide "car or world in front" by one predicate, so glare, reflections and rain agree with
// what the composite shows (a car cell at 10 m passed the composite against a rail at 9.9 m while the others took the
// rail).

const source = (path: string) => readFileSync(new URL(`../src/game/three/${path}`, import.meta.url), 'utf8');

test('one visibility test for every consumer of the car layer\'s depth', async () => {
  const { CAR_LAYER_GLSL } = await import('../src/game/three/real/car-layer');
  for (const [name, glsl] of [['car layer', CAR_LAYER_GLSL], ['fallback', source('real/car-fallback.ts')]] as const) {
    assert.match(glsl, /bool carLayerInFront\(float carZ, float world\w+\) \{ return carZ > 0\.0? && carZ <= world\w+ \* /, `${name}: the predicate`);
    assert.match(glsl, /float carLayerFrontDepth\(float carZ, float world\w+\) \{ return carLayerInFront\(carZ, world\w+\) \? carZ : world\w+; \}/, name);
  }
  // The composite itself uses it.
  assert.match(CAR_LAYER_GLSL, /return depth > 0\. && !carLayerInFront\(depth, worldViewDepth\) \? vec4\(0\.\) : colour;/);
  const pipeline = source('real/pipeline-glsl.ts');
  assert.ok(pipeline.includes('float onCar = carLayerInFront(carZ, viewDistance('), 'bloom');
  // The trace: each footprint pixel's car against that pixel's own world depth; its distance signed (negative: a car
  // shows), which the reflection march reads instead of re-deciding (PIPELINE, Codex review 1 #8).
  assert.ok(pipeline.includes('if (carLayerInFront(z, pixelWorldZ)) { carZ = z; carPx = px; carWorldZ = pixelWorldZ; }'), 'trace');
  assert.ok(pipeline.includes('fragColor = vec4(radiance, carZ > 0.0 ? -carZ : worldZ);'), 'trace distance');
  assert.ok(pipeline.includes('if (gloss < 0.02 || here.a < 0.0 || here.a >= skyDistance)'), 'reflection receivers');
  assert.ok(pipeline.includes('bool carHit = hitSigned < 0.0;'), 'reflection hits');
  assert.ok(pipeline.includes('float depth = carLayerInFront(carZ, worldZ) ? 0.5 * (projection.y / carZ - projection.x) + 0.5 : rawDepth;'), 'late layer');
  // No consumer keeps a private comparison of its own.
  assert.ok(!/carZ < worldZ|min\(carZ, worldZ\)|carZ < viewDistance|\* 0\.995 - 0\.02/.test(pipeline));
});

/**
 * One art cell of the export's inputs: the car mask (id, kind, feature), the resolve's depth and sky share, the display
 * colour, the finish's marks (r ink, g catches and lettering, b glows).
 */
interface Cell {
  x: number; y: number; id: number; kind: number; feature: number; depth: number; sky: number; display: [number, number, number];
  marks?: [number, number, number];
}
interface Composited { coverage: number; inFront: number; distance: number }

/**
 * Codex review 3 #6: the layer's export stage (EXPORT_FRAGMENT after the pass's shared GLSL, as the stage compiles it)
 * run in WebGL2 (headless Chromium) on a small grid of hand-made cells, then the pipeline's composite (CAR_LAYER_GLSL:
 * carLayerAt, carLayerDistanceAt, carLayerInFront) over its three outputs with one cell per output pixel, at each world
 * depth. Returns per world depth and cell: the composite's coverage, the shared test's verdict, the car's distance.
 */
async function exportAndComposite(cells: Cell[], width: number, height: number, carDepths: number[], worldDepths: number[],
  uniforms: Record<string, number[]> = {}): Promise<{ colour: number[]; composite: Composited[][] }> {
  const { EXPORT_FRAGMENT, CAR_LAYER_GLSL } = await import('../src/game/three/real/car-layer');
  const { PIXEL_ART_COMMON } = await import('../src/game/three/pixel-art/glsl');
  const { launchChromium } = await import('../scripts/lib/browser-launch.mjs');
  const exportGlsl = `#version 300 es\n${PIXEL_ART_COMMON}\n${EXPORT_FRAGMENT}`;
  const compositeGlsl = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
${CAR_LAYER_GLSL}
uniform float worldDepth;
out vec4 outResult;
void main() {
  vec4 colour = carLayerAt(gl_FragCoord.xy, worldDepth);
  float z = carLayerDistanceAt(gl_FragCoord.xy);
  outResult = vec4(colour.a, carLayerInFront(z, worldDepth) ? 1. : 0., z, 1.);
}`;
  const browser = await launchChromium({ headless: true });
  try {
    const page = await browser.newPage();
    const args = { exportGlsl, compositeGlsl, cells, width, height, carDepths, worldDepths, uniforms };
    // A plain script (the test runner's keepNames helpers do not exist in the page).
    return await page.evaluate(`((args) => { const { exportGlsl, compositeGlsl, cells, width, height, carDepths, worldDepths, uniforms } = args;
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const gl = canvas.getContext('webgl2');
      if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('no float render targets');
      function shader(type, source) {
        const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'compile');
        return s;
      }
      const vertex = '#version 300 es\\nout vec2 vUv;\\nvoid main() { vUv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(vUv * 2. - 1., 0., 1.); }';
      function program(fragment) {
        const p = gl.createProgram();
        gl.attachShader(p, shader(gl.VERTEX_SHADER, vertex)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fragment));
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
        return p;
      }
      function texture(internal, format, type, data) {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, internal, width, height, 0, format, type, data);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        return t;
      }
      const n = width * height;
      const cars = new Uint8Array(n * 4), data = new Float32Array(n * 4), image = new Uint8Array(n * 4);
      const lit = new Float32Array(n * 4), normals = new Float32Array(n * 4), marks = new Uint8Array(n * 4);
      for (let i = 0; i < n; i++) { data[i * 4 + 3] = 1; cars[i * 4 + 3] = 255; normals[i * 4 + 2] = 1; }
      for (const c of cells) {
        const i = c.y * width + c.x;
        cars.set([c.id, c.kind, c.feature, 255], i * 4);
        data.set([c.depth, 1, c.depth, c.sky], i * 4);
        image.set([Math.round(c.display[0] * 255), Math.round(c.display[1] * 255), Math.round(c.display[2] * 255), 255], i * 4);
        if (c.marks) marks.set([Math.round(c.marks[0] * 255), Math.round(c.marks[1] * 255), Math.round(c.marks[2] * 255), 255], i * 4);
        lit.set([.2, .2, .2, 1], i * 4);
      }
      const inputs = {
        cars: texture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cars), resolvedData: texture(gl.RGBA32F, gl.RGBA, gl.FLOAT, data),
        image: texture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image), resolvedColor: texture(gl.RGBA32F, gl.RGBA, gl.FLOAT, lit),
        normals: texture(gl.RGBA32F, gl.RGBA, gl.FLOAT, normals), marks: texture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, marks),
      };
      const outputs = [0, 1, 2].map(function () { return texture(gl.RGBA32F, gl.RGBA, gl.FLOAT, null); });
      const exportFbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, exportFbo);
      outputs.forEach(function (t, i) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); });
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
      gl.viewport(0, 0, width, height);
      const exporter = program(exportGlsl);
      gl.useProgram(exporter);
      const at = function (p, name) { return gl.getUniformLocation(p, name); };
      Object.keys(inputs).forEach(function (name, unit) {
        gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, inputs[name]);
        gl.uniform1i(at(exporter, name), unit);
      });
      gl.uniform2f(at(exporter, 'artSize'), width, height);
      gl.uniform1f(at(exporter, 'artCarsReady'), 1);
      gl.uniform1f(at(exporter, 'layerExposure'), 1);
      gl.uniform2f(at(exporter, 'layerGrade'), 1, 1);
      gl.uniform1i(at(exporter, 'layerTone'), 0);
      gl.uniform4f(at(exporter, 'layerLamp'), 6, 25, 1.6, 1);
      gl.uniform1f(at(exporter, 'layerLampReflect'), 0);
      gl.uniform1f(at(exporter, 'layerLampMirror'), .25);
      gl.uniform1f(at(exporter, 'layerLift'), 1);
      gl.uniform1i(at(exporter, 'layerGlassReach'), 40);
      gl.uniform1f(at(exporter, 'layerInhabitants'), 1);
      gl.uniform4f(at(exporter, 'layerBeads'), 0, 0, .03, 0);
      gl.uniform1f(at(exporter, 'layerBeadLevel'), .6);
      const carDepth = at(exporter, 'layerCarDepth');
      if (carDepth) gl.uniform4fv(carDepth, new Float32Array(carDepths));
      const partLift = at(exporter, 'layerPartLift');
      if (partLift) gl.uniform3f(partLift, 1, 1, 0);
      for (const name of Object.keys(uniforms)) {
        const v = uniforms[name], u = at(exporter, name);
        if (!u) throw new Error('no uniform ' + name);
        if (v.length === 1) gl.uniform1f(u, v[0]); else if (v.length === 3) gl.uniform3fv(u, v); else gl.uniform4fv(u, v);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readBuffer(gl.COLOR_ATTACHMENT0);
      const colour = new Float32Array(n * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, colour);
      // The composite at output resolution, one output pixel per cell (no lift).
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const result = texture(gl.RGBA32F, gl.RGBA, gl.FLOAT, null);
      const compositeFbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, compositeFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, result, 0);
      const composite = program(compositeGlsl);
      gl.useProgram(composite);
      ['carLayerColor', 'carLayerRadiance', 'carLayerDepth'].forEach(function (name, i) {
        gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, outputs[i]);
        gl.uniform1i(at(composite, name), i);
      });
      gl.uniform4f(at(composite, 'carLayerGrid'), 1, 0, width, height);
      const composited = worldDepths.map(function (world) {
        gl.uniform1f(at(composite, 'worldDepth'), world);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const pixels = new Float32Array(n * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, pixels);
        return Array.from({ length: n }, function (_, i) {
          return { coverage: pixels[i * 4], inFront: pixels[i * 4 + 1], distance: pixels[i * 4 + 2] };
        });
      });
      return { colour: Array.from(colour), composite: composited };
    })(${JSON.stringify(args)})`) as { colour: number[]; composite: Composited[][] };
  } finally { await browser.close(); }
}

test('a glass cell with no opaque cell of its car in reach takes the car\'s depth, so a rail in front covers it (Codex review 3 #6)', { timeout: 120_000 }, async () => {
  const width = 16, height = 8;
  const grey: [number, number, number] = [.5, .5, .5], glass: [number, number, number] = [.12, .12, .16];
  const cells: Cell[] = [
    // Car 1: a body cell at 10 m with two glass cells over it (glazing writes no depth: the resolve sees the sky).
    { x: 3, y: 2, id: 1, kind: 1, feature: 0, depth: 10, sky: 0, display: grey },
    { x: 3, y: 3, id: 1, kind: 2, feature: 3, depth: 0, sky: 1, display: glass },
    { x: 3, y: 4, id: 1, kind: 2, feature: 3, depth: 0, sky: 1, display: glass },
    // Car 1: a glass cell with no cell of its car beside it in any of the search's four directions.
    { x: 11, y: 4, id: 1, kind: 2, feature: 3, depth: 0, sky: 1, display: glass },
    // Car 2 (no depth known for its slot): the same.
    { x: 13, y: 6, id: 2, kind: 2, feature: 3, depth: 0, sky: 1, display: glass },
  ];
  // The car's own depth per mover slot (its box's centre along the view); slot 2 unknown.
  const carDepths = [10.4, 0, 0, 0, 0, 0, 0, 0];
  const rail = 3, beyond = 60;
  const [front, back] = (await exportAndComposite(cells, width, height, carDepths, [rail, beyond])).composite;
  const at = (rows: Composited[], x: number, y: number) => rows[y * width + x]!;
  // Every pixel: what the composite draws is what bloom, the trace and the late layer take for the car (one test).
  for (const [name, rows, world] of [['rail in front', front!, rail], ['world beyond', back!, beyond]] as const) {
    for (let i = 0; i < rows.length; i++) {
      const { coverage, inFront, distance } = rows[i]!;
      assert.equal(coverage > 0, inFront > 0, `${name}: cell (${i % width}, ${Math.floor(i / width)}) composite ${coverage}, `
        + `shared test ${inFront} at car distance ${distance} against the world at ${world} m`);
    }
  }
  // The glass found its body: the body's depth.
  assert.equal(at(front!, 3, 4).distance, 10);
  assert.equal(at(back!, 3, 4).coverage, 1);
  // The lone glass cell: a rail 3 m away in front of the car covers it; the world 60 m beyond does not.
  assert.equal(at(front!, 11, 4).coverage, 0, 'a rail in front of the car covers its glass');
  assert.equal(at(back!, 11, 4).coverage, 1, 'the glass shows over the world behind the car');
  assert.ok(Math.abs(at(back!, 11, 4).distance - 10.4) < 1e-3, `the car's own depth, ${at(back!, 11, 4).distance}`);
  // No depth at all: the cell stays empty rather than drawing over everything.
  assert.equal(at(front!, 13, 6).coverage, 0);
  assert.equal(at(back!, 13, 6).coverage, 0);
});

test('the plate\'s background, the glass\'s dark pane and the lens\'s red take their own share of the night (critique 3 D)', { timeout: 120_000 }, async () => {
  const { CARS_DEFAULTS } = await import('../src/game/three/real/car-layer');
  const width = 12, height = 2;
  const cell = (x: number, feature: number, display: [number, number, number], marks?: [number, number, number]): Cell =>
    ({ x, y: 0, id: 1, kind: 1, feature, depth: 10, sky: 0, display, marks });
  const parts = {
    body: cell(0, 0, [.5, .45, .4]),
    plate: cell(1, 2, [.82, .82, .8]),
    lettering: cell(2, 2, [.3, .5, .4], [0, .6, 0]),
    border: cell(3, 2, [.2, .2, .2], [1, 0, 0]),
    pane: cell(4, 3, [.12, .12, .16]),
    strip: cell(5, 3, [.6, .6, .62]),
    catch: cell(6, 3, [.15, .15, .2], [0, .6, 0]),
    lens: cell(7, 1, [.9, .15, .12]),
    bulb: cell(8, 1, [.95, .6, .3]),
  };
  const cells = Object.values(parts), depths = [10, 0, 0, 0, 0, 0, 0, 0];
  const night = { layerLift: [3], layerBeads: [0, 0, .03, 0] };
  const today = (await exportAndComposite(cells, width, height, depths, [], { ...night, layerPartLift: [1, 1, 0] })).colour;
  const proposal = (await exportAndComposite(cells, width, height, depths, [], { ...night, layerPartLift: [0, 0, .2] })).colour;
  const ratio = (part: Cell) => proposal[part.x * 4]! / today[part.x * 4]!;
  // Today's look is the default: every part at the body's lift, the lens as finished.
  assert.deepEqual([CARS_DEFAULTS.plateLift, CARS_DEFAULTS.paneLift, CARS_DEFAULTS.lensDeep], [1, 1, 0]);
  const near = (a: number, b: number, name: string) => assert.ok(Math.abs(a - b) < 1e-3, `${name}: ${a} against ${b}`);
  near(ratio(parts.plate), 1 / 3, 'the plate\'s background at its finished colour');
  near(ratio(parts.pane), 1 / 3, 'the dark pane at its finished colour');
  near(ratio(parts.lens), .8, 'the lens\'s red a fifth deeper');
  for (const name of ['body', 'lettering', 'border', 'strip', 'catch', 'bulb'] as const) near(ratio(parts[name]), 1, `${name} keeps its light`);
});
