import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import * as THREE from 'three';
import { pixelArtGrid } from '../src/game/three/pixel-art/grid';
import { PIXEL_PALETTE } from '../src/game/three/pixel-art/palette';
import { createSharedUniforms, type PixelArtFrame } from '../src/game/three/pixel-art/stages';
import { createSurfaces, resolveWetFineWidth, SURFACE_DEFAULTS } from '../src/game/three/pixel-art/surfaces';
import { WET_FINE_GLSL } from '../src/game/three/pixel-art/wet-fine';
import { TailStreaks } from '../src/game/three/tail-streaks';

/** Capture the material and target of each real draw submitted by the surface stages. */
function roadFrame(t: TestContext) {
  const shared = createSharedUniforms();
  const surfaces = createSurfaces(shared, PIXEL_PALETTE, {
    exposure: { value: 1 }, lutWeights: { value: new THREE.Vector2() }, band: { paletteFull: { value: 1 } },
  });
  const image = new THREE.WebGLRenderTarget(1, 1);
  t.after(() => {
    for (const stage of Object.values(surfaces.stages)) stage.dispose();
    image.dispose();
  });
  const draws: { material: THREE.RawShaderMaterial; target: THREE.WebGLRenderTarget | null }[] = [];
  const frame = {
    renderer: {} as THREE.WebGLRenderer, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(),
    grid: pixelArtGrid(960, 540), time: 0, targets: {} as PixelArtFrame['targets'], uniforms: shared,
    draw(material, target) { draws.push({ material, target }); },
    beginImageWrite: () => image, endImageWrite() {},
  } satisfies PixelArtFrame;
  surfaces.setWetness(.9, 0);
  surfaces.setNight(1);
  function render() {
    draws.length = 0;
    for (const stage of [surfaces.stages.surface, surfaces.stages.reflect, surfaces.stages.sparkle]) {
      if (stage.enabled) {
        stage.beginFrame?.(frame);
        stage.render(frame);
      }
    }
    frame.time += 1 / 60;
    return draws.map(d => d.material.name);
  }
  function submitted(name: string) {
    const draw = draws.find(d => d.material.name === 'SORA pixel-art ' + name);
    assert.ok(draw, 'missing draw for ' + name);
    return draw;
  }
  return { surfaces, render, submitted };
}

test('the fine wet road defaults to three art cells and respects each painted-road switch', () => {
  const d = SURFACE_DEFAULTS;
  assert.deepEqual([d.wetFine, d.wetFineWidth, d.wetFineGrain], [1, 3, 1]);
  assert.equal(resolveWetFineWidth(d), 3);
  for (const key of ['wetFine', 'wetGround', 'wetWaves', 'wetPaint', 'wetPaintSpread', 'wetPaintPeaks', 'wetPaintSmear'] as const) {
    assert.equal(resolveWetFineWidth({ ...d, [key]: 0 }), 0, key);
  }
  assert.equal(resolveWetFineWidth({ ...d, wetFineWidth: 1 }), 2);
  assert.equal(resolveWetFineWidth({ ...d, wetFineWidth: 9 }), 4);
  assert.equal(resolveWetFineWidth({ ...d, wetFineWidth: NaN }), d.wetFineWidth);
  assert.equal(resolveWetFineWidth({ ...d, wetPaintSpread: .49 }), 0, 'rounds down to no widening pass');
  assert.equal(resolveWetFineWidth({ ...d, wetPaintSpread: .5 }), 3);
  assert.equal(resolveWetFineWidth({ ...d, wetFineGrain: 0 }), 3, 'grain and streak width are independent');
});

test('the fine switch reuses the round 23 draws, reflection textures and peak/smear settings', t => {
  const { surfaces, submitted, render } = roadFrame(t);
  surfaces.configure({ ...SURFACE_DEFAULTS, wetFine: 0 });
  const baseline = render();
  const composite = submitted('wet composite').material;
  const trace = submitted('wet trace'), spread = submitted('wet ripple spread');
  assert.equal(composite.uniforms.uWetFine!.value.x, 0);
  assert.equal(composite.uniforms.paintPeak!.value.x, 1);
  assert.equal(trace.material.uniforms.traceSlide!.value, 1);
  assert.equal(spread.material.uniforms.paintSmear!.value, SURFACE_DEFAULTS.wetPaintSmear);
  for (const grain of [1, 0, 3, -1]) {
    surfaces.configure({ ...SURFACE_DEFAULTS, wetFineGrain: grain });
    assert.deepEqual(render(), baseline);
    assert.equal(submitted('wet composite').material, composite);
    assert.equal(composite.uniforms.wetTrace!.value, spread.target!.texture);
    assert.equal(composite.uniforms.wetTraceRaw!.value, trace.target!.texture);
    assert.equal(composite.uniforms.uWetFine!.value.x, 3);
    assert.equal(composite.uniforms.uWetFine!.value.y, THREE.MathUtils.clamp(grain, 0, 2));
  }
  surfaces.configure({ ...SURFACE_DEFAULTS, wetFine: 0 });
  assert.deepEqual(render(), baseline);
  assert.equal(composite.uniforms.uWetFine!.value.x, 0);
});

test('dry cells, water, markings and non-road surfaces bypass the fine asphalt branch', t => {
  const { surfaces, submitted, render } = roadFrame(t);
  surfaces.configure(SURFACE_DEFAULTS);
  render();
  const composite = submitted('wet composite').material;
  for (const [wet, rain, expected] of [[0, 0, 0], [.6, 0, .6], [.2, .8, .8], [0, 0, 0]]) {
    surfaces.setWetness(wet, rain);
    render();
    assert.equal(composite.uniforms.uWetFine!.value.z, expected);
  }
  // Per-cell coverage lives in textures. Check the gates the submitted GLSL uses with these uniforms.
  const shader = composite.fragmentShader;
  const gate = /\bfineRoad\s*=\s*(uWetFine\.[^;]+);/.exec(shader);
  assert.ok(gate);
  const guards = gate[1].split('&&').map(term => term.replace(/\s+/g, ''));
  for (const required of ['uWetFine.x>0.', 'paint', 'marking<.5', 'artRoadShare(cell)>=.5']) {
    assert.ok(guards.includes(required), 'missing fine asphalt guard ' + required);
  }
  const wetness = guards.find(term => term.startsWith('uWetFine.z>'));
  assert.ok(wetness);
  const threshold = Number(wetness.slice('uWetFine.z>'.length));
  assert.ok(threshold >= 0 && threshold < .6, 'dry asphalt bypasses the effect and a damp road can enter');
  assert.match(shader, /bool paint\s*=[^;]*&& !water;/);
  const dryReturn = shader.indexOf('if (fields.y <= 0.) return;');
  assert.ok(dryReturn >= 0 && dryReturn < gate.index, 'dry samples leave before the fine-road branch');
  // Both widths need row displacement and brightness breaks, even when fineRoadBreak
  // filters to a constant on distant or fast-moving asphalt.
  assert.match(shader, /if \(paint\) paintBand\(cell, paintV, jx, paintGain,/);
  assert.match(shader, /\* profile \* paintGain \* fineRoadBreak\(world\.xz, footprint, travel\)/);
  assert.match(shader, /}\s*else if \(paint\) \{\s*float light = artLuminance\(reflection\)/);
});

test('a painted tail lamp can switch from its original width to fine cells and back on the same material', t => {
  const streaks = new TailStreaks(4);
  t.after(() => streaks.dispose());
  const material = streaks.mesh.material as THREE.MeshBasicMaterial;
  const shader = {
    uniforms: {} as Record<string, THREE.IUniform<number>>, vertexShader: 'void main() {',
    fragmentShader: 'void main() {\n#include <alphamap_fragment>',
  };
  material.onBeforeCompile(shader as never, {} as THREE.WebGLRenderer);
  assert.equal(shader.uniforms.tailFineWidth!.value, 0);
  assert.match(shader.fragmentShader, /if\s*\(tailFineWidth > 0\. && tailPaint > \.5 && tailArtCell > 0\.\)/);
  assert.match(shader.fragmentShader, /else if\s*\(tailPaint > \.5 && tailArtCell > 0\.\)/);
  streaks.setPaint(true);
  for (const width of [4, 0, 3]) {
    streaks.setFineWidth(width);
    assert.equal(shader.uniforms.tailFineWidth!.value, width);
    assert.equal(shader.uniforms.tailPaint!.value, 1);
  }
});

test('asphalt grain uses the road position and reflected fixtures keep their raw source colour', t => {
  const { surfaces, submitted, render } = roadFrame(t);
  surfaces.configure(SURFACE_DEFAULTS);
  render();
  const shader = submitted('wet composite').material.fragmentShader;
  assert.ok(shader.includes(WET_FINE_GLSL));
  assert.match(shader, /wetFineAsphalt\(world\.xz,/);
  // Frame time and screen coordinates must never reseed the aggregate under a stationary car.
  const grain = WET_FINE_GLSL.replace(/\/\/[^\n]*/g, '');
  assert.doesNotMatch(grain, /\b(?:artTime|gl_FragCoord|vUv|uniform|texture|texelFetch)\b/);
  // A dim coloured sign next to a brighter fixture needs the original RGB even when
  // the spread pass has selected the brighter neighbour in this cell.
  assert.match(shader, /vec4\s+\w+\s*=\s*texelFetch\(wetTraceRaw,\s*artClamp\(cell\)/);
  assert.match(shader, /fineSourceProfile\([^;]*?,\s*sourceLight\);/);
  assert.match(shader, /reflection\s*=\s*sourceLight\s*\*/);
});

/** Count declared non-sampler uniforms conservatively, including common and grade code in the submitted source. */
function fragmentVectors(fragment: string) {
  const source = fragment.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  const constants = new Map([...source.matchAll(/\bconst\s+int\s+(\w+)\s*=\s*(\d+)\s*;/g)]
    .map(match => [match[1], Number(match[2])]));
  let total = 0;
  for (const [, type, declarations] of source.matchAll(/\buniform\s+(?:(?:lowp|mediump|highp)\s+)?(\w+)\s+([^;]+);/g)) {
    if (type.includes('sampler')) continue;
    const columns = /^mat([234])(?:x[234])?$/.exec(type)?.[1];
    assert.ok(columns || /^(?:float|int|uint|bool|[iub]?vec[234])$/.test(type), 'unknown uniform type ' + type);
    for (const declarator of declarations.split(',')) {
      const parsed = /^\s*\w+\s*(?:\[\s*(\w+)\s*\])?\s*$/.exec(declarator);
      assert.ok(parsed, 'unknown uniform declaration ' + declarator);
      const extent = parsed[1];
      const count = extent ? Number(extent) || constants.get(extent) : 1;
      assert.ok(count, 'unknown array length in ' + declarator);
      total += Number(columns ?? 1) * count;
    }
  }
  return total;
}

test('the assembled wet composite fits WebGL 2’s 224 fragment uniform vectors', t => {
  const { surfaces, submitted, render } = roadFrame(t);
  surfaces.configure(SURFACE_DEFAULTS);
  render();
  const shader = submitted('wet composite').material.fragmentShader;
  const vectors = fragmentVectors(shader);
  assert.ok(vectors <= 224, 'wet composite needs ' + vectors + ' fragment uniform vectors');
});
