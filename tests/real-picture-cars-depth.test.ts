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
  // Reject hidden centres before the ink filter samples neighbouring cells.
  assert.match(CAR_LAYER_GLSL, /if \(depth > 0\. && !carLayerInFront\(depth, worldViewDepth\)\) return vec4\(0\.\);\s*if \(vehicle\.y > 0\.\) colour = carLayerInk\(/);
  const pipeline = source('real/pipeline-glsl.ts');
  assert.ok(pipeline.includes('float sceneDepth = textureLod(worldDepth, depthUv(vUv, worldRect, depthJitter), 0.0).r;'), 'visible world depth');
  assert.ok(pipeline.includes('float sceneZ = viewDistance(sceneDepth, projection);'), 'use the same sample for the car depth test');
  assert.ok(pipeline.includes('float onCar = carLayerInFront(carZ, sceneZ)'), 'bloom and linework');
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
  panel?: [number, number, number, number];
}
interface Composited { coverage: number; inFront: number; distance: number; emission: number }

// Each probe gets an isolated page and WebGL context. Keep the GPU process for the suite
// so comparing several lighting settings does not spend most of a test launching Chrome.
let testBrowser: import('playwright').Browser | undefined;
test.after(async () => { await testBrowser?.close(); });

/**
 * Codex review 3 #6: the layer's export stage (EXPORT_FRAGMENT after the pass's shared GLSL, as the stage compiles it)
 * run in WebGL2 (headless Chromium) on a small grid of hand-made cells, then the pipeline's composite (CAR_LAYER_GLSL:
 * carLayerAt, carLayerDistanceAt, carLayerInFront) over its three outputs with one cell per output pixel, at each world
 * depth. Returns per world depth and cell: the composite's coverage, the shared test's verdict, the car's distance.
 */
async function exportAndComposite(cells: Cell[], width: number, height: number, carDepths: number[], worldDepths: number[],
  uniforms: Record<string, number[]> = {}, signed = false): Promise<{ colour: number[]; composite: Composited[][] }> {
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
  outResult = vec4(colour.a, carLayerInFront(z, worldDepth) ? 1. : 0., z, carLayerEmissionAt(gl_FragCoord.xy));
}`;
  if (!testBrowser?.isConnected()) testBrowser = await launchChromium({ headless: true });
  const page = await testBrowser.newPage();
  try {
    const args = { exportGlsl, compositeGlsl, cells, width, height, carDepths, worldDepths, uniforms, signed };
    // A plain script (the test runner's keepNames helpers do not exist in the page).
    return await page.evaluate(`((args) => { const { exportGlsl, compositeGlsl, cells, width, height, carDepths, worldDepths, uniforms, signed } = args;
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
      const panel = cells.some(c => c.panel) ? new Float32Array(n * 4) : null;
      for (let i = 0; i < n; i++) { data[i * 4 + 3] = 1; cars[i * 4 + 3] = 255; normals[i * 4 + 2] = 1; }
      for (const c of cells) {
        const i = c.y * width + c.x;
        cars.set([c.id, c.kind, c.feature, 255], i * 4);
        data.set([c.depth, 1, c.depth, c.sky], i * 4);
        image.set([Math.round(c.display[0] * 255), Math.round(c.display[1] * 255), Math.round(c.display[2] * 255), 255], i * 4);
        if (c.marks) marks.set([Math.round(c.marks[0] * 255), Math.round(c.marks[1] * 255), Math.round(c.marks[2] * 255), 255], i * 4);
        lit.set([.2, .2, .2, 1], i * 4);
        if (c.panel) panel.set(c.panel, i * 4);
      }
      const z = new Float32Array(n);
      if (signed) for (let i = 0; i < n; ++i)
        z[i] = data[i * 4 + 3] >= .5 ? -2000 : data[i * 4];
      const inputs = {
        cars: texture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cars),
        resolvedData: signed ? texture(gl.R32F, gl.RED, gl.FLOAT, z) : texture(gl.RGBA32F, gl.RGBA, gl.FLOAT, data),
        image: texture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image), resolvedColor: texture(gl.RGBA32F, gl.RGBA, gl.FLOAT, lit),
        normals: texture(gl.RGBA32F, gl.RGBA, gl.FLOAT, normals), marks: texture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, marks),
      };
      if (panel) inputs.sceneColor = texture(gl.RGBA32F, gl.RGBA, gl.FLOAT, panel);
      if (uniforms.layerPlateBox) {
        // Left half of the texture holds the registrations. Simulate a
        // missing upload on one side, dark green ink and white on the other.
        const print = new Uint8Array(n * 4);
        for (let i = 0; i < n; i++) {
          const u = (i % width + .5) / width;
          if (u >= .25 && u < .5) print.set(u < .3125 ? [46,90,71,255] : [244,241,230,255], i * 4);
        }
        inputs.layerPrint = texture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, print);
      }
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
      gl.uniform1i(at(exporter, 'artSignedDepth'), signed ? 1 : 0);
      if (uniforms.layerLens || uniforms.layerHatch || uniforms.layerPlateBox) {
        const identity = new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
        for (const name of ['artCameraWorld', 'artProjectionInverse', 'layerToLocal[0]'])
          gl.uniformMatrix4fv(at(exporter, name), false, identity);
        gl.uniform1f(at(exporter, 'artCellWorldScale'), 2 / width);
      }
      if (uniforms.layerOptic) {
        // Look along the car's +Z axis at lamps on the rear panel (Z = -2).
        gl.uniformMatrix4fv(at(exporter, 'artCameraWorld'), false, new Float32Array([-1,0,0,0, 0,1,0,0, 0,0,-1,0, 0,0,-4,1]));
      }
      if (uniforms.layerHatch) {
        // A camera 1.25 m behind a test pane, looking squarely through its centre.
        gl.uniform1f(at(exporter, 'artCameraPerspective'), 1);
        gl.uniformMatrix4fv(at(exporter, 'artProjectionInverse'), false, new Float32Array([1,0,0,0, 0,1,0,0, 0,0,-1,0, 0,0,0,1]));
        gl.uniformMatrix4fv(at(exporter, 'artCameraWorld'), false, new Float32Array([-1,0,0,0, 0,.8,.6,0, 0,.6,-.8,0, 0,.75,-1.3,1]));
      }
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
      const body = at(exporter, 'layerBody');
      if (body) gl.uniform4f(body, 1, 1, 1, 1);
      ['layerPlateTint', 'layerPaneTint'].forEach(function (name) { const u = at(exporter, name); if (u) gl.uniform3f(u, 1, 1, 1); });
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
          return { coverage: pixels[i * 4], inFront: pixels[i * 4 + 1], distance: pixels[i * 4 + 2], emission: pixels[i * 4 + 3] };
        });
      });
      return { colour: Array.from(colour), composite: composited };
    })(${JSON.stringify(args)})`) as { colour: number[]; composite: Composited[][] };
  } finally { await page.close(); }
}

test('a glass cell with no opaque cell of its car in reach takes the car\'s depth, so a rail in front covers it (Codex review 3 #6)', { timeout: 120_000 }, async () => {
  const width = 16, height = 8;
  const grey: [number, number, number] = [.5, .5, .5], glass: [number, number, number] = [.12, .12, .16];
  const cells: Cell[] = [
    // Car 1: a body cell at 10 m with two glass cells over it (glazing writes no depth: the resolve sees the sky).
    { x: 3, y: 2, id: 1, kind: 1, feature: 0, depth: 10, sky: 0, display: grey },
    { x: 3, y: 3, id: 1, kind: 2, feature: 3, depth: 0, sky: 1, display: glass },
    { x: 3, y: 4, id: 1, kind: 2, feature: 3, depth: 0, sky: 1, display: glass },
    // A right-angle corner with a different vehicle touching its left side.
    { x: 5, y: 1, id: 3, kind: 1, feature: 0, depth: 10, sky: 0, display: grey },
    { x: 6, y: 1, id: 1, kind: 1, feature: 0, depth: 10, sky: 0, display: grey },
    { x: 7, y: 1, id: 1, kind: 1, feature: 0, depth: 10, sky: 0, display: grey },
    { x: 6, y: 2, id: 1, kind: 1, feature: 0, depth: 10, sky: 0, display: grey },
    // Car 1: a glass cell with no cell of its car beside it in any of the search's four directions.
    { x: 11, y: 4, id: 1, kind: 2, feature: 3, depth: 0, sky: 1, display: glass },
    // Car 2 (no depth known for its slot): the same.
    { x: 13, y: 6, id: 2, kind: 2, feature: 3, depth: 0, sky: 1, display: glass },
  ];
  // The car's own depth per mover slot (its box's centre along the view); slot 2 unknown.
  const carDepths = [10.4, 0, 0, 0, 0, 0, 0, 0];
  const rail = 3, beyond = 60;
  const reference = await exportAndComposite(cells, width, height, carDepths, [rail, beyond]);
  const packed = await exportAndComposite(cells, width, height, carDepths, [rail, beyond], {}, true);
  assert.deepEqual(packed, reference, 'R32F sky and body cells preserve glass, occlusion and colour');
  const [front, back] = reference.composite;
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
  // Only the corner is antialiased, keeping the narrow extension and the rail occlusion intact.
  const corner = at(back!, 6, 1).coverage;
  assert.ok(corner > .6 && corner < .9, `corner coverage ${corner}`);
  assert.equal(at(back!, 7, 1).coverage, 1);
  assert.equal(at(front!, 6, 1).coverage, 0);
  // The lone glass cell: a rail 3 m away in front of the car covers it; the world 60 m beyond does not.
  assert.equal(at(front!, 11, 4).coverage, 0, 'a rail in front of the car covers its glass');
  assert.equal(at(back!, 11, 4).coverage, 1, 'the glass shows over the world behind the car');
  assert.ok(Math.abs(at(back!, 11, 4).distance - 10.4) < 1e-3, `the car's own depth, ${at(back!, 11, 4).distance}`);
  // No depth at all: the cell stays empty rather than drawing over everything.
  assert.equal(at(front!, 13, 6).coverage, 0);
  assert.equal(at(back!, 13, 6).coverage, 0);
});

test('the race preserves linear headlamp detail and separates brake light from the adjacent clear cover', { timeout: 120_000 }, async () => {
  const { BEAM_ALPHA } = await import('../src/game/three/period-cars/beam-optics');
  const { STOP_GLASS_ALPHA, PASSIVE_GLASS_ALPHA } = await import('../src/game/three/period-cars/tail-lamps');
  const cells: Cell[] = [BEAM_ALPHA, BEAM_ALPHA, STOP_GLASS_ALPHA, PASSIVE_GLASS_ALPHA].map((tag,x) => ({
    x, y: 0, id: 1, kind: 1, feature: x < 2 ? 0 : 1, depth: 1.4, sky: 0, display: [.9,.12,.06],
    panel: [x === 0 ? 8 : 2, .4, .15, tag],
  }));
  const { colour, composite } = await exportAndComposite(cells,4,1,[1.4,0,0,0],[5],{
    layerFinish: [1,1,1], layerLevelExposure: [1], layerBraking: [1,0,0,0], layerSpan: [.72,.81,0,1],
  });
  assert.ok(Math.abs(colour[0] - 8) < .001 && Math.abs(colour[4] - 2) < .001, 'different highlights above display white');
  assert.ok(composite[0][2].emission > 0);
  assert.equal(composite[0][3].emission,0, 'warm highlights on the passive insert have no light of their own');
});

test('HDR tail lamps follow dusk and braking independently of paint, plates and road reflections', { timeout: 120_000 }, async () => {
  const cells: Cell[] = [1, 1, 0, 2, 1].map((feature, x) => ({
    x, y: 0, id: x === 1 ? 2 : 1, kind: 1, feature, depth: 10, sky: 0,
    display: x === 3 ? [1, 1, 1] : x === 4 ? [.15, .01, .01] : [.95, .1, .1],
  }));
  const read = async (level: number) => (await exportAndComposite(cells, 5, 1, [10, 10, 0, 0], [30], {
    layerFinish: [0, level, level], layerBraking: [0, 1, 0, 0],
  })).composite[0]!.map(c => c.emission);
  const day = await read(0), night = await read(1);
  assert.equal(day[0], 0);
  assert.ok(night[0]! > 0 && night[0]! < night[1]!);
  assert.ok(day[1]! > 0, 'brake lamps still light in daylight');
  assert.deepEqual(night.slice(2), [0, 0, 0], 'red paint, white plate and dark housing');
});

test('the painted body, the plate\'s background, the glass\'s dark pane and the lens\'s red take their own share of the night (critique 3 D)', { timeout: 120_000 }, async () => {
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
    emblem: cell(9, 0, [.7, .12, .14], [0, .6, 0]),
  };
  const cells = Object.values(parts), depths = [10, 0, 0, 0, 0, 0, 0, 0];
  const night = { layerLift: [3], layerBeads: [0, 0, .03, 0], layerPale: [1, 0, 0, 0, 0, 0, 0, 0], layerWarm: [1, 0, 0, 0, 0, 0, 0, 0] };
  const today = (await exportAndComposite(cells, width, height, depths, [], { ...night, layerPartLift: [1, 1, 0] })).colour;
  const proposal = (await exportAndComposite(cells, width, height, depths, [], { ...night, layerPartLift: [1 / 3, 1 / 3, .2], layerBody: [1.5, 1.1, 1, .75] })).colour;
  const ratio = (part: Cell, channel = 0) => proposal[part.x * 4 + channel]! / today[part.x * 4 + channel]!;
  // The defaults (round 26's body experiment): a pale body brighter and warmer at full night, the plate's background
  // just under it, the dark pane (round 27) at .6 of the body's old lift and the lens as finished.
  assert.deepEqual([CARS_DEFAULTS.bodyLift, CARS_DEFAULTS.bodyWarm, CARS_DEFAULTS.plateLift, CARS_DEFAULTS.paneLift, CARS_DEFAULTS.lensDeep],
    [2.15, 2, .27, .6, 0]);
  const near = (a: number, b: number, name: string) => assert.ok(Math.abs(a - b) < 1e-3, `${name}: ${a} against ${b}`);
  near(ratio(parts.plate), 1 / 3, 'the plate\'s background at its finished colour');
  near(ratio(parts.pane), 1 / 3, 'the dark pane at its finished colour');
  near(ratio(parts.lens), .8, 'the lens\'s red a fifth deeper');
  near(ratio(parts.body), 1.65, 'the painted body\'s own light, warmer');
  near(ratio(parts.body, 2), 1.125, 'and less blue');
  // A deep paint keeps today's body.
  const deep = (await exportAndComposite(cells, width, height, depths, [], { ...night, layerPale: [0, 0, 0, 0, 0, 0, 0, 0],
    layerPartLift: [1, 1, 0], layerBody: [1.5, 1.1, 1, .75] })).colour;
  near(deep[parts.body.x * 4]! / today[parts.body.x * 4]!, 1, 'a deep livery\'s body');
  // A pale but cool paint (silver, sky blue, mint) takes the light and keeps its own colour: warmed it read as cream.
  const cool = (await exportAndComposite(cells, width, height, depths, [], { ...night, layerWarm: [0, 0, 0, 0, 0, 0, 0, 0],
    layerPartLift: [1, 1, 0], layerBody: [1.5, 1.1, 1, .75] })).colour;
  for (const channel of [0, 1, 2]) near(cool[parts.body.x * 4 + channel]! / today[parts.body.x * 4 + channel]!, 1.5, `a cool pale livery's body, channel ${channel}`);
  for (const name of ['lettering', 'border', 'strip', 'catch', 'bulb', 'emblem'] as const) near(ratio(parts[name]), 1, `${name} keeps its light`);
});

test('the car\'s night tones fade in over the night\'s last half: dusk, dawn and day never change', async () => {
  const { layerBodyTone } = await import('../src/game/three/real/car-layer');
  const options = { bodyLift: 2, bodyWarm: 1, plateLift: .3, paneLift: .5, lensDeep: .2 };
  for (const night of [0, .3, .5, NaN]) {
    const tone = layerBodyTone(night, options);
    assert.deepEqual([tone.body, tone.plate, tone.pane], [1, 1, 1], `night ${night}`);
    assert.deepEqual(tone.tint, [1, 1, 1], `night ${night}: no tint`);
  }
  const full = layerBodyTone(1, options);
  assert.deepEqual([full.body, full.plate, full.pane, full.lens], [2, .3, .5, .2]);
  const [r, g, b] = full.tint;
  assert.ok(Math.abs(.2126 * r + .7152 * g + .0722 * b - 1) < 1e-12 && r > g && b < g, 'warmer at the same luminance');
  const half = layerBodyTone(.75, options);
  assert.ok(half.body > 1 && half.body < 2 && half.plate < 1 && half.plate > .3);
  for (const night of [0, .5]) {
    const tone = layerBodyTone(night);
    assert.deepEqual([tone.body, tone.plate, tone.pane, tone.lens, ...tone.tint], [1, 1, 1, 0, 1, 1, 1], `the defaults at night ${night}: unchanged`);
  }
  const fullNight = layerBodyTone(1), [tr, tg, tb] = fullNight.tint;
  assert.deepEqual([fullNight.body, fullNight.plate, fullNight.pane, fullNight.lens], [2.15, .27, .6, 0], 'the defaults at full night');
  assert.ok(tr > tg && tb < tg, 'the defaults\' pale body: warmer');
});

test('a pale livery takes the body\'s night tone, a deep one keeps today\'s', async () => {
  const { paleLivery } = await import('../src/game/three/real/car-layer');
  for (const hex of ['#efe8de', '#a9e0cd']) assert.equal(paleLivery(hex), 1, `${hex}: pearl and mint, all of it`);
  for (const hex of ['#e04a30', '#d8402c', '#71202e', '#1d1d24', '#22305a']) assert.equal(paleLivery(hex), 0, `${hex}: the reds, wine, black, blue keep today's`);
  for (const hex of ['#b6babf', '#cfba94', '#ee9cb6']) assert.ok(paleLivery(hex) > .5 && paleLivery(hex) < 1, `${hex}: silver, beige, pink most of it`);
  assert.equal(paleLivery('not a colour'), 0);
});

test('only a warm paint takes the night tone\'s warmth: silver, sky blue and mint keep their colour', async () => {
  const { warmLivery } = await import('../src/game/three/real/car-layer');
  for (const hex of ['#f0e9dc', '#efe8de', '#cfba94', '#c9b089', '#ee9cb6']) assert.equal(warmLivery(hex), 1, `${hex}: cream, pearl, beige, champagne, pink`);
  for (const hex of ['#b6babf', '#8fc0e2', '#a9e0cd', '#4ac8ba']) assert.equal(warmLivery(hex), 0, `${hex}: silver, sky blue, mint, teal`);
  assert.equal(warmLivery('not a colour'), 0);
});

test('a glass cell over a street figure keeps the glass\'s depth, so a rail between car and figure never covers the window (round 27)', { timeout: 120_000 }, async () => {
  const width = 8, height = 8;
  const grey: [number, number, number] = [.5, .5, .5], glass: [number, number, number] = [.12, .12, .16];
  const cells: Cell[] = [
    // The car's roof at 10 m above three glass cells; behind the glass a pedestrian at 20 m (the resolve sees her).
    { x: 3, y: 5, id: 1, kind: 1, feature: 0, depth: 10, sky: 0, display: grey },
    { x: 3, y: 4, id: 1, kind: 2, feature: 3, depth: 20, sky: 0, display: glass },
    { x: 3, y: 3, id: 1, kind: 2, feature: 3, depth: 20, sky: 0, display: glass },
    { x: 3, y: 2, id: 1, kind: 2, feature: 3, depth: 20, sky: 0, display: glass },
  ];
  const rail = 15;
  const [between] = (await exportAndComposite(cells, width, height, [10.4, 0, 0, 0, 0, 0, 0, 0], [rail])).composite;
  for (const y of [2, 3, 4]) {
    const cell = between![y * width + 3]!;
    assert.equal(cell.distance, 10, `glass (3, ${y}) at the roof's depth, not the figure's (${cell.distance})`);
    assert.equal(cell.coverage, 1, `a rail at ${rail} m, behind the car, leaves the window drawn`);
  }
});

test('the plate\'s background and the dark pane take their own night tint; their lettering and catches keep the body\'s (round 27)', { timeout: 120_000 }, async () => {
  const width = 6, height = 2;
  const cell = (x: number, feature: number, display: [number, number, number], marks?: [number, number, number]): Cell =>
    ({ x, y: 0, id: 1, kind: 1, feature, depth: 10, sky: 0, display, marks });
  const parts = {
    plate: cell(0, 2, [.82, .82, .8]), lettering: cell(1, 2, [.3, .5, .4], [0, .6, 0]),
    pane: cell(2, 3, [.12, .12, .16]), catch: cell(3, 3, [.15, .15, .2], [0, .6, 0]), body: cell(4, 0, [.5, .45, .4]),
  };
  const cells = Object.values(parts);
  const night = { layerLift: [3], layerBeads: [0, 0, .03, 0], layerPartLift: [1, 1, 0] };
  const plain = (await exportAndComposite(cells, width, height, [10, 0, 0, 0, 0, 0, 0, 0], [], night)).colour;
  const tinted = (await exportAndComposite(cells, width, height, [10, 0, 0, 0, 0, 0, 0, 0], [],
    { ...night, layerPlateTint: [1.3, 1, .8], layerPaneTint: [1.1, 1, .7] })).colour;
  const ratio = (part: Cell, channel: number) => tinted[part.x * 4 + channel]! / plain[part.x * 4 + channel]!;
  const near = (a: number, b: number, name: string) => assert.ok(Math.abs(a - b) < 1e-3, `${name}: ${a} against ${b}`);
  [1.3, 1, .8].forEach((v, c) => near(ratio(parts.plate, c), v, `the plate, channel ${c}`));
  [1.1, 1, .7].forEach((v, c) => near(ratio(parts.pane, c), v, `the pane, channel ${c}`));
  for (const name of ['lettering', 'catch', 'body'] as const) for (const c of [0, 1, 2]) near(ratio(parts[name], c), 1, `${name} keeps its light`);
});

test('the cabin seen through the rear screen (dark body cells between the glass) takes the glass\'s tone, not the body\'s (round 27)', { timeout: 120_000 }, async () => {
  const width = 16, height = 3;
  const pane: [number, number, number] = [.12, .12, .16], seat: [number, number, number] = [.08, .08, .09], roof: [number, number, number] = [.5, .5, .5];
  const cell = (x: number, y: number, kind: number, feature: number, display: [number, number, number]): Cell =>
    ({ x, y, id: 1, kind, feature, depth: 10, sky: 0, display });
  const glass = (x: number, y: number) => cell(x, y, 2, 3, pane), dark = (x: number) => cell(x, 0, 1, 0, seat);
  const cells = [
    // The seats seen through the screen: glass left, right and above.
    glass(0, 0), glass(1, 0), dark(2), dark(3), glass(4, 0), ...[0, 1, 2, 3, 4].map(x => glass(x, 1)),
    // A dark trim with glass on one side only (beside the screen) stays the body's.
    dark(6), dark(7), glass(8, 0), ...[6, 7, 8].map(x => glass(x, 1)),
    // Review 4: a pillar between the side glass and the screen has the roof above it, not glass: it stays the body's.
    glass(10, 0), dark(11), dark(12), glass(13, 0), ...[10, 11, 12, 13].map(x => cell(x, 1, 1, 0, roof)),
  ];
  const night = { layerLift: [3], layerBeads: [0, 0, .03, 0] };
  const run = async (cabin: number) => {
    const plain = (await exportAndComposite(cells, width, height, [10, 0, 0, 0, 0, 0, 0, 0], [], { ...night, layerPartLift: [1, 1, 0], layerCabinGlass: [cabin] })).colour;
    const pane5 = (await exportAndComposite(cells, width, height, [10, 0, 0, 0, 0, 0, 0, 0], [], { ...night, layerPartLift: [1, .5, 0], layerCabinGlass: [cabin] })).colour;
    return (x: number) => pane5[x * 4]! / plain[x * 4]!;
  };
  const ratio = await run(1);
  for (const x of [2, 3]) assert.ok(Math.abs(ratio(x) - .5) < 1e-3, `the seat at ${x} takes the pane's share: ${ratio(x)}`);
  for (const x of [6, 7]) assert.ok(Math.abs(ratio(x) - 1) < 1e-3, `the trim at ${x} keeps the body's: ${ratio(x)}`);
  for (const x of [11, 12]) assert.ok(Math.abs(ratio(x) - 1) < 1e-3, `the pillar at ${x} keeps the body's: ${ratio(x)}`);
  // A parked car (layerCabinGlass 0): a van's dark side panel between its windows stays the body's.
  const parked = await run(0);
  for (const x of [2, 3]) assert.ok(Math.abs(parked(x) - 1) < 1e-3, `parked: the cell at ${x} keeps the body's: ${parked(x)}`);
});

test('a deep coloured paint\'s darker body cells take its own lift; its ink and its bright cells keep theirs (round 27)', { timeout: 120_000 }, async () => {
  const width = 6, height = 2;
  const cell = (x: number, display: [number, number, number], marks?: [number, number, number]): Cell =>
    ({ x, y: 0, id: 1, kind: 1, feature: 0, depth: 10, sky: 0, display, marks });
  const dark = cell(0, [.02, .02, .045]), ink = cell(1, [.02, .02, .03], [1, 0, 0]), bright = cell(2, [.8, .8, .82]);
  const night = { layerLift: [3], layerBeads: [0, 0, .03, 0], layerPartLift: [1, 1, 0], layerDeep: [1, 0, 0, 0, 0, 0, 0, 0] };
  const plain = (await exportAndComposite([dark, ink, bright], width, height, [10, 0, 0, 0, 0, 0, 0, 0], [], { ...night, layerDeepLift: [1] })).colour;
  const deep = (await exportAndComposite([dark, ink, bright], width, height, [10, 0, 0, 0, 0, 0, 0, 0], [], { ...night, layerDeepLift: [2] })).colour;
  const ratio = (part: Cell) => deep[part.x * 4 + 2]! / plain[part.x * 4 + 2]!;
  assert.ok(Math.abs(ratio(dark) - 2) < 1e-3, `the dark paint cell: ${ratio(dark)}`);
  assert.ok(Math.abs(ratio(ink) - 1) < 1e-3, `the ink: ${ratio(ink)}`);
  assert.ok(Math.abs(ratio(bright) - 1) < 1e-3, `a bright cell: ${ratio(bright)}`);
});


test('concept ink keeps plate type dark, both bulbs on the lens and street silhouettes clipped to their depth', { timeout: 120_000 }, async () => {
  const width = 100;
  const lamp = (x: number): Cell => ({ x, y: 53, id: 1, kind: 1, feature: 1, depth: 2, sky: 0, display: [.9, .12, .1] });
  const cells: Cell[] = [
    lamp(59), lamp(40), lamp(74),
    { ...lamp(16), feature: 2, display: [1, 1, 1] },
    { ...lamp(17), feature: 2, marks: [0, .6, 0] },
    { ...lamp(4), id: 0, kind: 0, feature: 0, display: [.15, .13, .11] },
  ];
  const { colour, composite } = await exportAndComposite(cells, width, width, [2, 0, 0, 0, 0, 0, 0, 0], [1, 3], {
    layerFinish: [1, .8, 1], layerCabinGlass: [1], layerLens: [0, 1, -.5, .5],
  });
  const offset = (x: number) => 53 * width + x;
  const green = (x: number) => colour[offset(x) * 4 + 1]!;
  assert.ok(green(59) > green(74) * 2, 'bright incandescent centre inside a red housing');
  assert.ok(Math.abs(green(59) - green(40)) < .001, 'left and right bulbs align in car coordinates');
  assert.ok(green(16) > green(17) * 3, 'type stays legible under the number plate lamp');
  assert.equal(composite[0]![offset(4)]!.coverage, 0);
  assert.equal(composite[1]![offset(4)]!.coverage, 1);
  assert.equal(composite[1]![offset(5)]!.coverage, 0);
});

test('the registration atlas keeps valid ink and falls back to the slot serial if the upload is blank', { timeout: 120_000 }, async () => {
  const plate = (x: number, letter: boolean): Cell => ({
    x, y: 49, id: 1, kind: 1, feature: 2, depth: 2, sky: 0, display: [.7, .7, .7],
    marks: [0, letter ? .6 : 0, 0],
  });
  // An orthographic test view spanning two metres. At the left of the
  // plate, deliberately disagree with the compact serial to test both paths.
  const cells = [plate(44, true), plate(49, false), plate(50, false), plate(51, true)];
  for (const width of [32, 24, 18, 14]) {
    const half = width / 100;
    const { colour } = await exportAndComposite(cells, 100, 100, [2, 0, 0, 0, 0, 0, 0, 0], [], {
      layerFinish: [1, 0, 0], layerPlateBox: [-half, -.5 * half, half, .5 * half],
    });
    const green = (x: number) => colour[(4900 + x) * 4 + 1]!;
    assert.ok(green(50) > green(51) * 3, `empty sample at ${width} cells retains enamel and type`);
    if (width >= 22) assert.ok(green(44) > green(49) * 3, 'the atlas takes over before 27 cells');
    if (width === 18) assert.ok(green(44) > green(51) && green(44) < green(50), 'filtered transition');
    if (width === 14) assert.ok(green(49) > green(44) * 3, 'the compact serial wins at a distance');
  }
});

test('only the upper coupe bulbs emit, while passing streetlights reflect in the clear cover', { timeout: 120_000 }, async () => {
  const width = 160;
  // Give every part the same red sample. Even under brake spill the unlit
  // reversing window, lower reflector and amber side marker stay passive.
  const lens = (x: number, y: number): Cell => ({ x, y, id: 1, kind: 1, feature: 1, depth: 2, sky: 0, display: [.9, .12, .1] });
  const bulb = lens(111, 40), cup = lens(116, 40), reverse = lens(119, 37), reflector = lens(111, 37), amber = lens(137, 42);
  const opposite = lens(width - 1 - amber.x, amber.y);
  const divider = lens(119, 40), shoulder = lens(118, 40);
  const samples = [bulb, cup, reverse, reflector, amber, opposite, divider, shoulder];
  const read = async (lamp: number, { smoked = false, running = 1, brake = 1 } = {}) => {
    const { colour, composite } = await exportAndComposite(samples, width, 80, [2, 0, 0, 0], [3], {
      layerFinish: [1, running, running], layerLens: [.3, .8, -.1, .1], layerOptic: [.19, .591, .61, smoked ? -1 : 1],
      layerBraking: [brake, 0, 0, 0], layerStreetLights: [-6.55, 4.64, -5, lamp], layerStreetColour: [1, .7, .35],
    });
    return (cell: Cell) => {
      const k = width * cell.y + cell.x;
      return { emission: composite[0]![k]!.emission, r: colour[4 * k]!, g: colour[4 * k + 1]! };
    };
  };
  const dark = await read(0), lit = await read(1), smoked = await read(0, { smoked: true });
  assert.ok(dark(bulb).emission > smoked(bulb).emission && smoked(bulb).emission > 0);
  for (const cell of [reverse, reflector, amber, opposite]) assert.equal(lit(cell).emission, 0);
  assert.ok(dark(reverse).g > 2 * dark(reflector).g);
  assert.ok(lit(amber).g > dark(amber).g * 1.5);
  assert.ok(Math.abs(lit(opposite).g - dark(opposite).g) < .001);
  const day = await read(0, { running: 0, brake: 0 }), tail = await read(0, { brake: 0 });
  assert.equal(day(cup).emission, 0);
  assert.ok(day(cup).r > 1.5 * day(bulb).r, 'a dark socket inside the silvered cup in daylight');
  assert.ok(tail(bulb).g > 2 * tail(cup).g, 'the warm core stays concentrated');
  assert.ok(dark(cup).r > 1.5 * tail(cup).r, 'light spreads to the cup walls under braking');
  assert.ok(dark(bulb).r > dark(cup).r && dark(cup).r > dark(shoulder).r, 'the lit cup keeps its falloff');
  const seam = dark(divider).r / dark(shoulder).r;
  assert.ok(seam > .2 && seam < .85, 'a 5 mm web only partially occludes a 12.5 mm cell');
  assert.ok(dark(bulb).emission > tail(bulb).emission && tail(bulb).emission > 0);
});


test('Kakeru keeps the reversing cup, amber flutes and black web separate under brake spill', { timeout: 120_000 }, async () => {
  const width = 240;
  // Each cell spans 8.3 mm across the car. Even with the same red spill on
  // every face, only the pair of red apertures may light the road.
  const lens = (x: number, y: number): Cell =>
    ({ x, y, id: 1, kind: 1, feature: 1, depth: 2, sky: 0, display: [.9, .12, .1] });
  const reverse = lens(147, 57), socket = lens(147, 60), web = lens(151, 60);
  const amber = lens(157, 57), other = lens(width - 1 - amber.x, amber.y), stop = lens(174, 60);
  const lower = lens(174, 57), upper = lens(174, 62);
  const samples = [reverse, socket, web, amber, other, stop, lower, upper];
  const { colour, composite } = await exportAndComposite(samples, width, 120, [2, 0, 0, 0], [3], {
    layerFinish: [1, 1, 1], layerLens: [.3645, .727, -.07, .07], layerOptic: [.25, .75, .5, 2],
    layerBraking: [1, 0, 0, 0],
  });
  function read(cell: Cell) {
    const k = width * cell.y + cell.x;
    return { emission: composite[0]![k]!.emission, r: colour[4 * k]!, g: colour[4 * k + 1]!, b: colour[4 * k + 2]! };
  }
  for (const cell of [reverse, socket, web, amber, other]) assert.equal(read(cell).emission, 0);
  assert.ok(read(stop).emission > 0);
  assert.ok(read(stop).g > read(lower).g && read(lower).g > read(upper).g, 'the silvered cup returns light below the filament');
  assert.ok(read(reverse).b > read(reverse).r && read(reverse).b > 2 * read(socket).b);
  assert.ok(read(amber).r > 2 * read(amber).g && read(amber).g > 2 * read(amber).b);
  assert.ok(read(web).r < .25 * read(reverse).r);
  assert.ok(Math.abs(read(amber).r - read(other).r) < .001);
});

test('the silhouette follows each car at a passing edge without expanding onto the road', { timeout: 120_000 }, async () => {
  const width = 32, cells: Cell[] = [];
  for (let y = 3; y < 8; y++) for (let x = 5; x < 15; x++) cells.push({
    x, y, id: x < 10 ? 1 : 2, kind: 1, feature: 0, depth: 3, sky: 0, display: [.88, .69, .52],
  });
  const { colour, composite } = await exportAndComposite(cells, width, 10, [3, 3, 0, 0, 0, 0, 0, 0], [4], {
    layerFinish: [1, .2, .5], artCellWorldScale: [.01],
  });
  const index = (x: number) => 5 * width + x;
  const red = (x: number) => colour[4 * index(x)]!;
  assert.ok(red(6) > 0 && Math.abs(red(5) - red(6)) < .001, 'edge keeps the body colour');
  assert.ok(Math.abs(red(9) - red(8)) < .001 && Math.abs(red(10) - red(11)) < .001, 'no black line between matching panels');
  for (const x of [5, 9, 10, 14])
    assert.ok(Math.abs(composite[0]![index(x)]!.coverage - .86) < .001, 'each silhouette gets its own edge coverage');
  assert.equal(composite[0]![index(6)]!.coverage, 1);
  assert.equal(composite[0]![index(4)]!.coverage, 0);
});

test('the rear window has lit glass between shaded seats, heater wires and a third stop light', { timeout: 120_000 }, async () => {
  const width = 200;
  const cells: Cell[] = [];
  for (let y = 60; y < 115; y++) for (let x = 55; x < 145; x++) cells.push({
    x, y, id: 1, kind: 1, feature: 3, depth: 1.3, sky: 0, display: [.12, .12, .15],
  });
  const { colour } = await exportAndComposite(cells, width, width, [1.25, 0, 0, 0, 0, 0, 0, 0], [], {
    layerFinish: [1, .8, 1], layerHatch: [.4, 0, -.4, -.6], layerSpan: [.57, .66, 0, 1], layerBraking: [1, 0, 0, 0],
  });
  const red = (x: number, y: number) => colour[(y * width + x) * 4]!;
  assert.ok(red(100, 92) > 1.5 * red(81, 92), 'dark left seat silhouette');
  assert.ok(red(100, 92) > 1.5 * red(119, 92), 'dark right seat silhouette');
  assert.ok(red(100, 70) > red(100, 92) * 2, 'recessed red light under braking');
  const seat = Array.from({ length: 10 }, (_, i) => red(81, 86 + i));
  assert.ok(Math.max(...seat) > 1.6 * Math.min(...seat), 'fine copper lines across the seat');
});

test('the measured coupe glass keeps its reflections and shows the recessed lamp only under braking', { timeout: 120_000 }, async () => {
  const { GLASS_ALPHA } = await import('../src/game/three/real/car-enamel');
  const width = 200, cells: Cell[] = [];
  for (let y = 65; y < 94; y++) for (let x = 74; x < 126; x++) cells.push({
    x, y, id: 1, kind: 1, feature: 3, depth: 1.3, sky: 0, display: [.12, .12, .15],
    panel: [.025,.063,.21,GLASS_ALPHA],
  });
  const read = async (brake: number) => {
    const { colour } = await exportAndComposite(cells, width, width, [1.25, 0, 0, 0, 0, 0, 0, 0], [], {
      layerFinish: [1, 1, 1], layerLevelExposure: [1], layerHatch: [.4, 0, -.4, -.6],
      layerSpan: [.57, .66, 0, 3], layerBraking: [brake, 0, 0, 0],
    });
    return (y: number, channel = 0) => colour[(y * width + 100) * 4 + channel]!;
  };
  const off = await read(0), on = await read(1);
  assert.ok(on(70) > off(70) * 3 && on(70) > on(70, 1) * 2);
  assert.ok(on(92, 2) > 2 * on(92), 'the blue reflection survives outside the lamp');
  assert.equal(off(92, 2), on(92, 2));
});

test('bright trim behind the hatch takes the glass tint while the strip, pillars and wiper stay exposed', { timeout: 120_000 }, async () => {
  const width = 200, cells: Cell[] = [];
  // The glass is 1.25 m from the camera. Both pieces have the same pale colour
  // and body mask, so the original luminance-based seat mask cannot tell them apart.
  for (let y = 88; y < 130; y++) for (let x = 44; x < 106; x++) cells.push({
    x, y, id: 1, kind: 1, feature: 0, depth: x >= 100 ? 1.22 : 1.6, sky: 0, display: [.88, .76, .66],
  });
  const { colour } = await exportAndComposite(cells, width, width, [1.25, 0, 0, 0, 0, 0, 0, 0], [], {
    layerFinish: [1, .8, 1], layerCabinGlass: [1], layerHatch: [.4, 0, -.4, -.6], layerSpan: [.57, .66, 0, 1],
  });
  const red = (x: number, y: number) => colour[(y * width + x) * 4]!;
  const dash = red(98, 92);
  assert.ok(dash > 0 && red(102, 92) > dash * 4, 'wiper in front of the pane');
  assert.ok(red(48, 92) > dash * 4, 'pillar beyond the tapered edge');
  assert.ok(red(98, 125) > dash * 4, 'club strip at the top');
});
