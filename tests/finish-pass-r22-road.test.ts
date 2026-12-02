import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { pixelArtGrid } from '../src/game/three/pixel-art/grid';
import { PIXEL_PALETTE } from '../src/game/three/pixel-art/palette';
import { createSharedUniforms, type PixelArtFrame } from '../src/game/three/pixel-art/stages';
import { createSurfaces, SURFACE_DEFAULTS } from '../src/game/three/pixel-art/surfaces';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');

/** The public stage lifecycle without a GPU: the programs each configuration submits. */
function capture() {
  const shared = createSharedUniforms();
  const surfaces = createSurfaces(shared, PIXEL_PALETTE,
    { exposure: { value: 1 }, lutWeights: { value: null } as never, band: { paletteFull: { value: 1 } } });
  const imageTarget = new THREE.WebGLRenderTarget(1, 1);
  const materials = new Map<string, THREE.RawShaderMaterial>();
  const frame: PixelArtFrame = {
    renderer: {} as THREE.WebGLRenderer, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(),
    grid: pixelArtGrid(960, 540), time: 0, uniforms: shared, targets: {} as PixelArtFrame['targets'],
    draw(material) { materials.set(material.name, material as THREE.RawShaderMaterial); },
    beginImageWrite: () => imageTarget, endImageWrite() {},
  };
  const render = () => {
    surfaces.stages.surface.beginFrame?.(frame);
    surfaces.stages.surface.render(frame);
    surfaces.stages.reflect.render(frame);
    surfaces.stages.sparkle.render(frame);
  };
  return { surfaces, materials, render, dispose() {
    for (const stage of Object.values(surfaces.stages)) stage.dispose();
    imageTarget.dispose();
  } };
}
const uniform = (material: THREE.RawShaderMaterial, name: string) => material.uniforms[name]!.value;

test('round twenty-two: streaks come from the light that stands out, within the ranges the sheets were judged at', () => {
  const d = SURFACE_DEFAULTS;
  assert.equal(d.wetPaintPeaks, 1);
  // A peak stands clear of its row's mean: it starts above the mean and is full within a few times it.
  assert.ok(d.wetPaintPeakStart > 1 && d.wetPaintPeakFull > d.wetPaintPeakStart && d.wetPaintPeakFull <= 6);
  // A dim window alone on a dark wall is no peak: the mean counts as a real share of a core's clip light.
  assert.ok(d.wetPaintPeakFloor > .05 && d.wetPaintPeakFloor < .5);
  // A broad mirror dies out within the column's reach (over 1: it reaches zero before the frame's foot), and well
  // before a peak's streak does; between its streaks it keeps only a little (a glow near the threshold flickered).
  assert.ok(d.wetPaintBroadFade > 1 && d.wetPaintBroadFade > 2 * d.wetPaintPeakFade && d.wetPaintPeakFade < 1);
  assert.ok(d.wetPaintBroadKeep >= 0 && d.wetPaintBroadKeep <= .2);
  // The blur at speed keeps a mirror's light over a few cells of slide only.
  assert.ok(d.wetPaintSmear > 0 && d.wetPaintSmear <= 8);
  // Round twenty-one's painted road is still the base: its own options keep their values.
  assert.equal(d.wetPaint, 1); assert.equal(d.wetPaintSpread, 6); assert.equal(d.wetPaintFull, 6.5); assert.equal(d.wetPaintBroad, .92);
  assert.equal(d.wetPaintFade, .6);
});

test('round twenty-two: wetPaintPeaks 0 with wetPaintSmear 0 is round twenty-one’s painted road', async () => {
  const c = capture();
  try {
    c.surfaces.setWetness(.9, 0);
    c.surfaces.configure({ ...SURFACE_DEFAULTS, wetPaintPeaks: 0, wetPaintSmear: 0 });
    c.render();
    const trace = c.materials.get('SORA pixel-art wet trace')!, spread = c.materials.get('SORA pixel-art wet ripple spread')!;
    const composite = c.materials.get('SORA pixel-art wet composite')!;
    assert.equal(uniform(trace, 'traceSlide'), 0);
    assert.equal(uniform(spread, 'paintPeaks').x, 0); assert.equal(uniform(spread, 'paintSmear'), 0);
    assert.equal(uniform(composite, 'paintPeak').x, 0);
    // Round twenty-one's widening still runs.
    assert.equal(uniform(spread, 'paintSpread').x, SURFACE_DEFAULTS.wetPaintSpread);
    // On: each switch reaches its own program, and the trace shares the composite's camera travel.
    c.surfaces.configure(SURFACE_DEFAULTS);
    assert.equal(uniform(trace, 'traceSlide'), 1);
    assert.equal(uniform(spread, 'paintPeaks').x, 1); assert.equal(uniform(spread, 'paintSmear'), SURFACE_DEFAULTS.wetPaintSmear);
    assert.equal(uniform(spread, 'paintPeaks').y, SURFACE_DEFAULTS.wetPaintPeakStart);
    assert.equal(uniform(spread, 'paintPeaks').z, SURFACE_DEFAULTS.wetPaintPeakFull);
    assert.equal(uniform(composite, 'paintPeak').x, 1);
    assert.equal(uniform(composite, 'paintPeak').y, SURFACE_DEFAULTS.wetPaintBroadFade);
    assert.equal(uniform(composite, 'paintPeak').z, SURFACE_DEFAULTS.wetPaintBroadKeep);
    assert.equal(uniform(composite, 'paintPeak').w, SURFACE_DEFAULTS.wetPaintPeakFade);
    assert.equal(trace.uniforms.surfaceMotion, composite.uniforms.surfaceMotion);
    // The two halves switch apart (the A/B sheets isolate them).
    c.surfaces.configure({ ...SURFACE_DEFAULTS, wetPaintSmear: 0 });
    assert.equal(uniform(trace, 'traceSlide'), 0); assert.equal(uniform(spread, 'paintPeaks').x, 1);
    c.surfaces.configure({ ...SURFACE_DEFAULTS, wetPaintPeaks: 0 });
    assert.equal(uniform(trace, 'traceSlide'), 1); assert.equal(uniform(spread, 'paintPeaks').x, 0); assert.equal(uniform(composite, 'paintPeak').x, 0);
    // Both live in the painted road's spread pass: without its widening neither is on (the trace's alpha stays +-1).
    c.surfaces.configure({ ...SURFACE_DEFAULTS, wetPaintSpread: 0 });
    assert.equal(uniform(trace, 'traceSlide'), 0); assert.equal(uniform(spread, 'paintPeaks').x, 0); assert.equal(uniform(spread, 'paintSmear'), 0);
    assert.equal(uniform(composite, 'paintPeak').x, 0);
    // Neither applies to the stone field (wetPaint 0).
    c.surfaces.configure({ ...SURFACE_DEFAULTS, wetPaint: 0 });
    assert.equal(uniform(trace, 'traceSlide'), 0); assert.equal(uniform(spread, 'paintPeaks').x, 0); assert.equal(uniform(spread, 'paintSmear'), 0);
    assert.equal(uniform(composite, 'paintPeak').x, 0);
  } finally { c.dispose(); }
  const surfaces = await source('game/three/pixel-art/surfaces.ts');
  // Off, every round twenty-two statement is skipped and round twenty-one's expressions run as they were.
  assert.ok(surfaces.includes('if (traceSlide > .5) {') && surfaces.includes('if (traceSlide > .5) outTrace.a = 1.;'));
  assert.ok(surfaces.includes('if (paintPeaks.x > .5 || paintSmear > 0.) {'));
  assert.ok(surfaces.includes('    float reach = paintSpread.x + slide;\n    vec3 widest = own.rgb;'));
  assert.ok(surfaces.includes('if (paint && paintPeak.x > .5 && dy > 0) {'));
  assert.ok(surfaces.includes('vec3 value = trace.rgb * (1. - pow(abs(float(dy)) / reach, columnFade)) * (dy == 0 ? 1. : emitter);'));
  assert.ok(surfaces.includes('float peak = smoothstep(1.6, 4., own / max(beside, 1e-6));') && surfaces.includes('if (paintPeak.x > .5) peak = bestPeak;'));
  assert.ok(surfaces.includes('paintPeak.x > .5 ? paintPeak.z : paintStreak.y'));
  assert.ok(surfaces.includes('* (paintPeak.x > .5 ? 1. : 1. - paintExtra.z * run);'));
});

test('round twenty-two: a mirror is measured against its row and blurred by its own source’s slide', async () => {
  const surfaces = await source('game/three/pixel-art/surfaces.ts');
  // The trace carries 1 + the mirrored point's sideways slide; cars travel with the camera and hold still; the sign
  // (canopy, dim sky: no column) is applied after it.
  assert.ok(surfaces.includes('if (artCarId(hit) == 0) {'));
  assert.ok(surfaces.includes('if (was.w > 1e-3) slide = min(abs(p.x - (was.x / was.w * .5 + .5) * artSize.x), 30.);'));
  assert.ok(surfaces.includes('outTrace.a = 1. + slide;'));
  const slideAt = surfaces.indexOf('outTrace.a = 1. + slide;'), signAt = surfaces.indexOf('outTrace.a = -outTrace.a;', slideAt);
  assert.ok(slideAt > 0 && signAt > slideAt);
  // The row's mean: six cells three apart to each side (18 cells), of the unclipped light's square root, squared, the
  // brighter side counting, with a floor.
  // Only taps on the image count, and the mean is never zero.
  assert.ok(surfaces.includes('if (cell.x - off >= 0) { sides.x += sqrt(artLuminance(texelFetch(wetTraceRaw, cell - ivec2(off, 0), 0).rgb)); taps.x += 1.; }'));
  assert.ok(surfaces.includes('int off = int(floor(float(k) * paintPeakStep + .5));'));
  assert.ok(surfaces.includes('sides /= max(taps, vec2(1.));') && surfaces.includes('float mean = max(sides.x, sides.y);'));
  assert.ok(surfaces.includes('mean = max(max(mean * mean, paintPeaks.w * clipLight), 1e-6);'));
  // Round twenty-one's dusk level cut is only read with the peaks off.
  assert.ok(surfaces.includes('if (paintPeak.x < .5) level *= 1. - paintCut.z * broad * smoothstep(1., 3., columnDay);'));
  // A moving mirror is spread over its own slide, flat inside it, and keeps smear / (smear + slide) of its light.
  assert.ok(surfaces.includes('float along = smear ? min(t.a - 1., 24.) : slide;'));
  assert.ok(surfaces.includes('float d = max(abs(float(dx)) - along, 0.) / (paintSpread.x + 1.);'));
  assert.ok(surfaces.includes('(smear ? smearKept(along) : 1.)'));
  assert.ok(surfaces.includes('return paintSmear / (paintSmear + slide) * (1. - smoothstep(min(3. * paintSmear, 12.), min(8. * paintSmear, 24.), slide));'));
  // What comes out says how far the winning mirror stands out (1 + 0..1), only for what may stretch into a column.
  assert.ok(surfaces.includes('if (alpha > 0.) alpha = 1. + (paintPeaks.x > .5 ? smoothstep(paintPeaks.y, paintPeaks.z, source / mean) : 0.);'));
  // The column search fades each candidate by how far it stands out, so the brightest surviving streak wins the cell.
  // Every candidate's measure is decoded (the cell's own mirror too); only the fade is kept to dy > 0.
  assert.ok(surfaces.includes('float peak = paint && paintPeak.x > .5 ? clamp(trace.a - 1., 0., 1.) : 0.;'));
  assert.ok(surfaces.includes('float lost = mix(broadLost, paintPeak.w, peak) * float(dy) / reach;'));
  assert.ok(surfaces.includes('float broadLost = mix(paintPeak.y, paintPeak.w, paintDuskRun * smoothstep(1., 3., columnDay));'));
  assert.ok(surfaces.includes('value = trace.rgb * pow(max(1. - lost, 0.), 1. / paintLevel.z) * emitter;'));
  // Off the painted road (water) the slide is taken out of the alpha again, with and without the ripple spread.
  assert.ok(surfaces.includes('if (paintSmear > 0.) outTrace.a = clamp(own.a, -1., 1.);'));
  assert.ok(surfaces.includes('outTrace = vec4(best, paintSmear > 0. ? clamp(bestAlpha, -1., 1.) : bestAlpha);'));
  // Only the sign of the trace's alpha is read anywhere else (the column test), so its size is free to carry these.
  assert.ok(surfaces.includes('return trace.a < 0. ? 0. : smoothstep(columnSource.x * columnDay, columnSource.y * columnDay, artLuminance(trace.rgb) * surfaceExposure);'));
});
