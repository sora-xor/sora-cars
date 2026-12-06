import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { giRadianceSize } from '../src/game/three/pixel-art/gi-radiance';
import { createPixelArtPass, PIXEL_ART_DEBUG_VIEWS } from '../src/game/three/pixel-art/pass';

interface Draw {
  material: THREE.RawShaderMaterial;
  target: THREE.WebGLRenderTarget | null;
  hdr: THREE.Texture | null;
  graded: THREE.Texture | null;
  previousRadiance?: THREE.Texture;
  debugAux?: THREE.Texture;
}

/** Submit the real pass and record each draw's bindings before the next stage changes them. */
function observePass() {
  const draws: Draw[] = [];
  const compiled: THREE.RawShaderMaterial[] = [];
  let target: THREE.WebGLRenderTarget | null = null;
  let sceneTarget: THREE.WebGLRenderTarget | null = null;
  const noop = () => {};
  const renderer = {
    capabilities: { maxSamples: 4 }, xr: { enabled: false }, toneMappingExposure: 1, toneMapping: THREE.NeutralToneMapping,
    getRenderTarget: () => target, setRenderTarget(next: typeof target) { target = next; },
    getDrawingBufferSize: (size: THREE.Vector2) => size.set(1670, 940), getPixelRatio: () => 1, setDrawingBufferSize: noop,
    getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, getScissorTest: () => false, setScissorTest: noop,
    getViewport: noop, setViewport: noop, getScissor: noop, setScissor: noop, getClearAlpha: () => 0,
    getClearColor: noop, setClearColor: noop, clear: noop,
    async compileAsync(object: THREE.Object3D) {
      if (object instanceof THREE.Mesh && object.material instanceof THREE.RawShaderMaterial) compiled.push(object.material);
    },
    render(object: THREE.Object3D) {
      if (object === scene) sceneTarget = target;
      if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.RawShaderMaterial)) return;
      const material = object.material;
      draws.push({
        material, target, hdr: material.uniforms.hdr?.value, graded: material.uniforms.graded?.value,
        previousRadiance: material.uniforms.giPreviousRadiance?.value, debugAux: material.uniforms.debugAux?.value,
      });
    },
  };
  const pass = createPixelArtPass(renderer as unknown as THREE.WebGLRenderer);
  pass.setNight(1);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 16 / 9, .1, 600);
  return {
    pass, draws, compiled, sceneTarget: () => sceneTarget,
    prepare() { return pass.prepare(scene, camera, 1670, 940, 0); },
    render(width = 1670, height = 940) { draws.length = 0; pass.render(scene, camera, width, height, 0); },
    draw(name: string) {
      const draw = draws.find(item => item.material.name === 'SORA pixel-art ' + name);
      assert.ok(draw, name + ' draw missing');
      return draw;
    },
    giDraws: () => draws.filter(item => item.material.name.startsWith('SORA pixel-art GI ')),
  };
}

/**
 * Round 25: the atmosphere stage (pixel-art/atmosphere.ts) runs right after the grade. It must read exactly the fused
 * grade's image, and the car paint must read the atmosphere's.
 */
function assertPaintGraded(capture: ReturnType<typeof observePass>, graded: THREE.Texture | undefined) {
  const atmosphere = capture.draw('atmosphere');
  assert.equal(atmosphere.graded, graded);
  assert.equal(capture.draw('car paint').graded, atmosphere.target!.texture);
}

for (const benchmark of [false, true]) {
  test('MSAA switches publish the scene target and ' + (benchmark ? 'reuse it for paired benchmarks' : 'release the previous target'), t => {
    if (benchmark) {
      const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
      Object.defineProperty(globalThis, 'window', { configurable: true, value: { location: { search: '?pixelBench=msaa' } } });
      t.after(() => { if (previous) Object.defineProperty(globalThis, 'window', previous); else Reflect.deleteProperty(globalThis, 'window'); });
    }
    const capture = observePass(); t.after(capture.pass.dispose);
    const seen: THREE.WebGLRenderTarget[] = [];
    capture.pass.insertStage({
      name: 'observe scene', enabled: true, setSize() {}, dispose() {},
      render(frame) {
        const scene = frame.targets.scene;
        assert.equal(scene, capture.sceneTarget());
        assert.equal(frame.uniforms.sceneColor.value, scene.texture);
        assert.equal(frame.uniforms.sceneDepth.value, scene.depthTexture);
        assert.deepEqual([scene.width, scene.height], [frame.grid.sceneWidth, frame.grid.sceneHeight]);
        seen.push(scene);
      },
    }, 'resolve');
    capture.render();
    const original = seen[0]!;
    assert.equal(original.samples, 4);
    let originalDisposals = 0, directDisposals = 0;
    original.addEventListener('dispose', () => { originalDisposals++; });
    capture.pass.configure({ sceneSamples: 0 });
    assert.equal(originalDisposals, benchmark ? 0 : 1);
    capture.render();
    const direct = seen[1]!;
    assert.notEqual(direct, original);
    assert.equal(direct.samples, 0);
    direct.addEventListener('dispose', () => { directDisposals++; });
    capture.pass.configure({ sceneSamples: 4 });
    capture.render();
    assert.equal(seen[2] === original, benchmark);
    assert.equal(directDisposals, benchmark ? 0 : 1);
    capture.render(700, 1000);
    assert.equal(seen[3], seen[2]);
    assert.equal(directDisposals, 1, 'resize releases the benchmark spare');
    let finalDisposals = 0;
    seen[3]!.addEventListener('dispose', () => { finalDisposals++; });
    capture.pass.configure({ sceneSamples: 0 });
    capture.render(700, 1000);
    assert.notEqual(seen[4], direct, 'the old-size target was discarded');
    let activeDisposals = 0;
    seen[4]!.addEventListener('dispose', () => { activeDisposals++; });
    capture.pass.dispose();
    assert.equal(finalDisposals, 1);
    assert.equal(activeDisposals, 1);
  });
}

test('daytime preparation compiles all four GI programs before a night frame can request them', async t => {
  for (const giBounce of [0, .75]) {
    const capture = observePass(); t.after(capture.pass.dispose);
    capture.pass.setNight(0);
    capture.pass.configure({ giBounce });
    await capture.prepare();
    assert.equal(capture.draws.length, 0);
    const programs = new Set(capture.compiled.filter(m => m.name.startsWith('SORA pixel-art GI ')));
    assert.deepEqual([...programs].map(m => m.name), ['GI source', 'GI reduce', 'GI coarse filter', 'GI composite']
      .map(name => 'SORA pixel-art ' + name));
    capture.render();
    assert.equal(capture.giDraws().length, giBounce > 0 ? 1 : 0);
    capture.pass.setNight(1);
    capture.pass.configure({ giBounce: .75 });
    capture.render();
    assert.deepEqual(new Set(capture.giDraws().map(draw => draw.material)), programs);
  }
});

test('GI source reads sky ownership from the resolved layer and scales lamp energy by its coverage', t => {
  const capture = observePass(); t.after(capture.pass.dispose);
  capture.render();
  const resolve = capture.draw('cell resolve').material.fragmentShader;
  assert.match(resolve, /outData = vec4\(depth, float\(owner\) \/ float\(n\), nearest, sky \/ float\(n\)\)/);
  for (const name of ['GI source', 'GI composite']) {
    const shader = capture.draw(name).material.fragmentShader;
    assert.match(shader, /skyOwner = data\.w > 0\. && data\.x >= artLinearDepth\(1\.\)/);
    assert.match(shader, /if \(skyOwner \|\| artMaterialCounts\(cell\) != 0\) return true/);
  }
  // A 2x2 cell won by two, three, then four equally bright lamp samples emits 1/2, 3/4, then full energy.
  assert.match(capture.draw('GI source').material.fragmentShader, /return vec4\(hue \* energy \* weight \* data\.y, data\.x\)/);
});

test('GI uses the live pass settings and follows reflect in the HDR stage list', t => {
  const capture = observePass(); t.after(capture.pass.dispose);
  const { pass } = capture;
  assert.equal(pass.options().giBounce, .75);
  assert.equal(pass.options().giAmbient, .8);
  const names = pass.stageNames();
  assert.deepEqual(names.slice(names.indexOf('reflect'), names.indexOf('grade') + 1), ['reflect', 'gi', 'grade']);
  pass.setDebugView('gi');
  assert.equal(pass.debugView(), 'gi');
  capture.render();
  const debug = capture.draw('debug view'), gi = capture.draw('GI composite');
  assert.equal(debug.material.uniforms.debugView.value, PIXEL_ART_DEBUG_VIEWS.indexOf('gi'));
  assert.equal(debug.hdr, gi.target!.texture);
  assert.equal(debug.debugAux, gi.hdr, 'debug subtracts the pre-GI HDR from the current result');
  const material = gi.material;
  const version = material.version;
  pass.configure({ giBounce: .3, giAmbient: .2 });
  capture.render();
  assert.equal(capture.draw('GI composite').material, material);
  assert.equal(material.version, version);
  assert.equal(material.uniforms.giBounce.value, .3);
  assert.equal(material.uniforms.giAmbient.value, .2);
  pass.configure({ giBounce: 0 });
  capture.render();
  const disabledDebug = capture.draw('debug view');
  assert.equal(disabledDebug.debugAux, disabledDebug.hdr, 'debug delta is zero even after inspecting an enabled frame');
});

test('setting giBounce to zero restores the original wet HDR and fused grade after a live toggle', t => {
  const capture = observePass(); t.after(capture.pass.dispose);
  const { pass } = capture;
  pass.configure({ giBounce: 0, temporalAccumulate: 1 });
  function renderOff() {
    capture.render();
    assert.equal(capture.giDraws().length, 0);
    assert.ok(!capture.draws.some(d => d.material.name === 'SORA pixel-art grade'), 'wet composite already graded');
    const wet = capture.draw('wet composite');
    assert.equal(wet.material.uniforms.compositeGrade.value, 1);
    const paint = capture.draw('car paint');
    assert.equal(paint.hdr, wet.target!.textures[0]);
    assertPaintGraded(capture, wet.target!.textures[1]);
    return wet;
  }
  const original = renderOff();
  pass.configure({ giBounce: .75 });
  capture.render();
  const wet = capture.draw('wet composite'), gi = capture.draw('GI composite');
  assert.equal(wet.target!.texture.type, THREE.FloatType, 'protected cells retain the precision of the fused grade');
  assert.equal(wet.material.uniforms.compositeGrade.value, 0);
  assert.equal(gi.hdr, wet.target!.texture, 'GI receives reflected HDR');
  const paint = capture.draw('car paint');
  assert.equal(paint.hdr, gi.target!.textures[0]);
  assertPaintGraded(capture, gi.target!.textures[1]);
  assert.ok(!capture.draws.some(d => d.material.name === 'SORA pixel-art grade'), 'GI composite already graded');
  capture.render();
  assert.equal(capture.draw('OKLab accumulation').material.uniforms.accumValid.value, 1);
  assert.equal(capture.draw('temporal').material.uniforms.temporalValid.value, 1);
  pass.configure({ giBounce: 0 });
  const restored = renderOff();
  assert.equal(capture.draw('OKLab accumulation').material.uniforms.accumValid.value, 0);
  assert.equal(capture.draw('temporal').material.uniforms.temporalValid.value, 0);
  assert.equal(restored.material, original.material);
  assert.equal(restored.target, original.target);
  // With reflect skipped, changing GI live must still grade exactly once using this frame's HDR.
  pass.configure({ surfaceField: 0 });
  capture.render();
  const resolve = capture.draw('cell resolve');
  assert.equal(capture.draw('grade').hdr, resolve.target!.texture);
  pass.configure({ giBounce: .75 });
  capture.render();
  assert.equal(capture.draw('GI composite').hdr, resolve.target!.texture);
  assert.ok(!capture.draws.some(d => d.material.name === 'SORA pixel-art grade'));
});

const radianceLevels = [1, 2, 3, 4, 5] as const;

test('radiance levels cover the last row and column of odd and tiny art grids', () => {
  assert.deepEqual(radianceLevels.map(level => giRadianceSize(835, 470, level)), [
    { width: 418, height: 235 }, { width: 209, height: 118 }, { width: 105, height: 59 }, { width: 53, height: 30 },
    { width: 27, height: 15 },
  ]);
  assert.deepEqual(giRadianceSize(1, 1, 5), { width: 1, height: 1 });
  assert.deepEqual(giRadianceSize(1, 33, 5), { width: 1, height: 2 });
  assert.deepEqual(giRadianceSize(64, 32, 5), { width: 2, height: 1 });
});

test('GI gathers the quarter and 1/32-resolution radiance into one art-resolution composite', t => {
  const capture = observePass(); t.after(capture.pass.dispose);
  for (const [width, height] of [[1670, 940], [700, 1000], [2, 2]]) {
    capture.render(width, height);
    const { artWidth, artHeight } = capture.pass.grid()!;
    const draws = capture.giDraws();
    assert.equal(draws.length, radianceLevels.length + 1);
    const resolve = capture.draw('cell resolve').target!;
    assert.equal(draws[0].material.uniforms.resolvedColor.value, resolve.textures[0]);
    assert.equal(draws[0].material.uniforms.resolvedData.value, resolve.textures[1]);
    assert.equal(draws[0].material.uniforms.materialCoverage.value, resolve.textures[2]);
    for (const [i, level] of radianceLevels.entries()) {
      const target = draws[i].target!;
      if (i > 0) assert.equal(draws[i].previousRadiance, draws[i - 1].target!.texture);
      const { width, height } = giRadianceSize(artWidth, artHeight, level);
      assert.equal(target.width, width); assert.equal(target.height, height);
      assert.equal(target.texture.type, THREE.HalfFloatType); assert.equal(target.samples, 0);
      assert.equal(target.texture.generateMipmaps, false);
      assert.equal(target.texture.minFilter, THREE.NearestFilter);
      assert.equal(target.texture.magFilter, THREE.NearestFilter);
    }
    const composite = capture.draw('GI composite');
    assert.equal(draws.at(-1), composite);
    assert.equal(composite.target!.width, artWidth); assert.equal(composite.target!.height, artHeight);
    assert.equal(composite.target!.texture.type, THREE.HalfFloatType); assert.equal(composite.target!.samples, 0);
    assert.equal(composite.target!.texture.generateMipmaps, false);
    assert.equal(composite.material.uniforms.giFineRadiance.value, draws[1].target!.texture);
    assert.equal(composite.material.uniforms.giCoarseRadiance.value, draws[4].target!.texture);
    const coarseCentre = draws[4].target!.textures[1];
    assert.ok(coarseCentre, 'broad spill must keep a representative emitter position');
    assert.equal(coarseCentre.type, THREE.HalfFloatType);
    assert.equal(coarseCentre.format, THREE.RGFormat);
    assert.equal(coarseCentre.minFilter, THREE.NearestFilter);
    assert.equal(coarseCentre.magFilter, THREE.NearestFilter);
    assert.equal(composite.material.uniforms.giCoarseCentre.value, coarseCentre);
  }
});

test('full daylight skips emitter gathering and a subsequent night rebuilds radiance for the current grid', t => {
  const capture = observePass(); t.after(capture.pass.dispose);
  capture.render();
  const material = capture.draw('GI composite').material;
  assert.equal(material.uniforms.giNight.value, 1);

  capture.pass.setNight(0);
  capture.render();
  assert.deepEqual(capture.giDraws().map(d => d.material.name), ['SORA pixel-art GI composite']);
  assert.equal(material.uniforms.giNight.value, 0);
  assertPaintGraded(capture, capture.draw('GI composite').target!.textures[1]);

  capture.pass.setNight(1);
  capture.render(700, 1000);
  const { artWidth, artHeight } = capture.pass.grid()!;
  const draws = capture.giDraws();
  assert.equal(draws.length, radianceLevels.length + 1);
  assert.equal(material.uniforms.giNight.value, 1);
  assert.equal(draws.at(-1)!.material, material);
  assert.deepEqual(giRadianceSize(artWidth, artHeight, 5), {
    width: draws[4].target!.width, height: draws[4].target!.height,
  });
  assert.equal(draws[4].previousRadiance, draws[3].target!.texture);
});

/** Same conservative counting rule as the surface programs: a vector per scalar/vec, a column per matrix. */
function uniformVectors(fragment: string): number {
  const source = fragment.replace(/\/\/.*$/gm, '');
  const constants = new Map([...source.matchAll(/const\s+int\s+(\w+)\s*=\s*(\d+)\s*;/g)].map(m => [m[1], Number(m[2])]));
  let vectors = 0;
  for (const [, type, declarations] of source.matchAll(/uniform\s+(?:(?:lowp|mediump|highp)\s+)?(\w+)\s+([^;]+);/g)) {
    if (type.includes('sampler')) continue;
    const columns = /^mat([234])/.exec(type)?.[1];
    assert.ok(columns || /^(?:float|int|uint|bool|[iub]?vec[234])$/.test(type), 'unknown uniform type ' + type);
    for (const item of declarations.split(',')) {
      const length = /\[\s*(\w+)\s*\]/.exec(item)?.[1];
      const count = length ? Number(length) || constants.get(length) : 1;
      assert.ok(count, 'unknown array size in ' + item);
      vectors += Number(columns ?? 1) * count;
    }
  }
  return vectors;
}

test('all submitted GI fragment shaders fit the WebGL 2 uniform-vector guarantee', t => {
  const capture = observePass(); t.after(capture.pass.dispose);
  capture.render();
  const programs = new Set(capture.giDraws().map(d => d.material));
  assert.deepEqual([...programs].map(m => m.name), ['GI source', 'GI reduce', 'GI coarse filter', 'GI composite']
    .map(name => 'SORA pixel-art ' + name));
  for (const program of programs) {
    const vectors = uniformVectors(program.fragmentShader);
    assert.ok(vectors <= 224, program.name + ' needs ' + vectors + ' vectors');
  }
});

test('round twenty-three dusk: both facade fills ease in from dusk to full night, the spill keeps its own curve', async () => {
  const { readFile } = await import('node:fs/promises');
  const read = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
  const [world, gi, composite, pass] = await Promise.all([read('game/three/world.ts'), read('game/three/pixel-art/gi.ts'),
    read('game/three/pixel-art/gi-composite.ts'), read('game/three/pixel-art/pass.ts')]);
  assert.ok(world.includes('const GI_FILL_NIGHT = [.5, .9] as const;'));
  assert.ok(world.includes('giDuskFill = 1;'));
  // Off (giDuskFill 0): the fill takes the spill's night curve and the screen fill is whole, round 23 before the fix.
  assert.ok(world.includes('const fillNight = dusk ? THREE.MathUtils.smoothstep(this.periodCity.night, GI_FILL_NIGHT[0], GI_FILL_NIGHT[1]) : night;'));
  assert.ok(world.includes('this.pixelArt.setGiFill(dusk && this.periodCity.active ? fillNight : 1);'));
  assert.ok(world.includes('parts.fill * (night > 0 ? fillNight / night : 0)'));
  assert.ok(composite.includes('(giAmbient * giFill * ambientMask * shade / giExposure)'));
  assert.ok(gi.includes('const fill = { value: 1 };'));
  assert.ok(pass.includes('setGiFill: value => gi.setFill(value),'));
  // The curve: about a fifth at the dusk scenes (the city's night .61-.63), .6 at Iimoriyama (.73), all of it at night.
  const fill = (n: number) => THREE.MathUtils.smoothstep(n, .5, .9);
  assert.ok(fill(.611) < .25 && fill(.63) < .3);
  assert.ok(Math.abs(fill(.726) - .6) < .05);
  assert.equal(fill(1.08), 1);
});
