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
  let target: THREE.WebGLRenderTarget | null = null;
  const noop = () => {};
  const renderer = {
    capabilities: { maxSamples: 4 }, xr: { enabled: false }, toneMappingExposure: 1, toneMapping: THREE.NeutralToneMapping,
    getRenderTarget: () => target, setRenderTarget(next: typeof target) { target = next; },
    getDrawingBufferSize: (size: THREE.Vector2) => size.set(1670, 940), getPixelRatio: () => 1, setDrawingBufferSize: noop,
    getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, getScissorTest: () => false, setScissorTest: noop,
    getViewport: noop, setViewport: noop, getScissor: noop, setScissor: noop, getClearAlpha: () => 0,
    getClearColor: noop, setClearColor: noop, clear: noop,
    render(object: THREE.Object3D) {
      if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.RawShaderMaterial)) return;
      const material = object.material;
      draws.push({
        material, target, hdr: material.uniforms.hdr?.value, graded: material.uniforms.graded?.value,
        previousRadiance: material.uniforms.giPreviousRadiance?.value, debugAux: material.uniforms.debugAux?.value,
      });
    },
  };
  const pass = createPixelArtPass(renderer as unknown as THREE.WebGLRenderer);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 16 / 9, .1, 600);
  return {
    pass, draws,
    render(width = 1670, height = 940) { draws.length = 0; pass.render(scene, camera, width, height, 0); },
    draw(name: string) {
      const draw = draws.find(item => item.material.name === 'SORA pixel-art ' + name);
      assert.ok(draw, name + ' draw missing');
      return draw;
    },
    giDraws: () => draws.filter(item => item.material.name.startsWith('SORA pixel-art GI ')),
  };
}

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
    assert.equal(paint.graded, wet.target!.textures[1]);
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
  assert.equal(paint.graded, gi.target!.textures[1]);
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

test('radiance levels cover the last row and column of odd and tiny art grids', () => {
  const levels = [1, 2, 3, 4] as const;
  assert.deepEqual(levels.map(level => giRadianceSize(835, 470, level)), [
    { width: 418, height: 235 }, { width: 209, height: 118 }, { width: 105, height: 59 }, { width: 53, height: 30 },
  ]);
  assert.deepEqual(giRadianceSize(1, 1, 4), { width: 1, height: 1 });
  assert.deepEqual(giRadianceSize(1, 17, 4), { width: 1, height: 2 });
  assert.deepEqual(giRadianceSize(32, 16, 4), { width: 2, height: 1 });
});

test('GI draws at four shrinking half-float sizes and composites once at art resolution', t => {
  const capture = observePass(); t.after(capture.pass.dispose);
  for (const [width, height] of [[1670, 940], [700, 1000], [2, 2]]) {
    capture.render(width, height);
    const { artWidth, artHeight } = capture.pass.grid()!;
    const draws = capture.giDraws();
    assert.equal(draws.length, 5);
    const resolve = capture.draw('cell resolve').target!;
    assert.equal(draws[0].material.uniforms.resolvedColor.value, resolve.textures[0]);
    assert.equal(draws[0].material.uniforms.resolvedData.value, resolve.textures[1]);
    assert.equal(draws[0].material.uniforms.materialCoverage.value, resolve.textures[2]);
    for (let level = 1; level < 4; level++) {
      assert.equal(draws[level].previousRadiance, draws[level - 1].target!.texture);
    }
    for (const [i, draw] of draws.entries()) {
      const target = draw.target!;
      const { width, height } = i === 4 ? { width: artWidth, height: artHeight }
        : giRadianceSize(artWidth, artHeight, (i + 1) as 1 | 2 | 3 | 4);
      assert.equal(target.width, width); assert.equal(target.height, height);
      assert.equal(target.texture.type, THREE.HalfFloatType); assert.equal(target.samples, 0);
      assert.equal(target.texture.generateMipmaps, false);
    }
    assert.equal(draws[4].material.uniforms.giFineRadiance.value, draws[1].target!.texture);
    assert.equal(draws[4].material.uniforms.giCoarseRadiance.value, draws[3].target!.texture);
  }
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
