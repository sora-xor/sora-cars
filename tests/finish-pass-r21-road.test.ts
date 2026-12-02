import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { pixelArtGrid } from '../src/game/three/pixel-art/grid';
import { PIXEL_PALETTE } from '../src/game/three/pixel-art/palette';
import { createSharedUniforms, type PixelArtFrame } from '../src/game/three/pixel-art/stages';
import { createSurfaces, SURFACE_DEFAULTS, WET_PAINT_TONES } from '../src/game/three/pixel-art/surfaces';
import { TailStreaks } from '../src/game/three/tail-streaks';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');

/** The public stage lifecycle without a GPU: the programs and targets each configuration submits. */
function capture() {
  const shared = createSharedUniforms();
  const surfaces = createSurfaces(shared, PIXEL_PALETTE,
    { exposure: { value: 1 }, lutWeights: { value: null } as never, band: { paletteFull: { value: 1 } } });
  const imageTarget = new THREE.WebGLRenderTarget(1, 1);
  const materials = new Map<string, THREE.RawShaderMaterial>(), draws: string[] = [];
  const frame: PixelArtFrame = {
    renderer: {} as THREE.WebGLRenderer, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(),
    grid: pixelArtGrid(960, 540), time: 0, uniforms: shared, targets: {} as PixelArtFrame['targets'],
    draw(material) { materials.set(material.name, material as THREE.RawShaderMaterial); draws.push(material.name); },
    beginImageWrite: () => imageTarget, endImageWrite() {},
  };
  const render = () => {
    draws.length = 0;
    surfaces.stages.surface.beginFrame?.(frame);
    surfaces.stages.surface.render(frame);
    surfaces.stages.reflect.render(frame);
    surfaces.stages.sparkle.render(frame);
  };
  return { surfaces, materials, draws, render, dispose() {
    for (const stage of Object.values(surfaces.stages)) stage.dispose();
    imageTarget.dispose();
  } };
}
const uniform = (material: THREE.RawShaderMaterial, name: string) => material.uniforms[name]!.value;

test('round twenty-one: the wet road is painted by default, within the ranges the sheets were judged at', () => {
  const d = SURFACE_DEFAULTS;
  assert.equal(d.wetPaint, 1);
  // A reflection is widened before it stretches (the spread pass reaches at most 8 cells either side).
  assert.ok(d.wetPaintSpread >= 3 && d.wetPaintSpread <= 8);
  // A cream core needs several times the light of a gold body; the level is compressed, not linear.
  assert.ok(d.wetPaintFull >= 4 && d.wetPaintFull <= 30 && d.wetPaintGamma > .3 && d.wetPaintGamma < 1);
  // Eased thresholds (hard steps blinked a whole tone at speed), and a streak that loses level toward the camera.
  assert.ok(d.wetPaintSoft > 0 && d.wetPaintSoft <= .4 && d.wetPaintFade > 0 && d.wetPaintFade < 1);
  // A broad source's streaks stand well apart, with nearly dark road between them (the old streaks stood 3.5 cells apart).
  assert.ok(d.wetPaintStreak >= 7 && d.wetPaintStreak > d.wetWaveStreak && d.wetPaintGap < .2);
  // A broad reflection never reaches the cream core's level (the top tone starts at 1.02): that belongs to lamps and signs.
  assert.ok(d.wetPaintBroad < WET_PAINT_TONES[5].level && d.wetPaintBroad > WET_PAINT_TONES[4].level);
  // Ripple bands grow toward the camera; cracks and crosswise breaks cut a minority of them.
  assert.ok(d.wetPaintRowsNear > d.wetPaintRowsFar && d.wetPaintRowsFar >= 1);
  assert.ok(d.wetPaintCrack > 0 && d.wetPaintCrack < .8 && d.wetPaintBreak > 0 && d.wetPaintBreak < .4 && d.wetPaintWobble <= 4);
  // Debris and glitter are sparse (the complaint was salt-and-pepper speckle); wet asphalt keeps most of its own light.
  assert.ok(d.wetPaintDebris > 0 && d.wetPaintDebris <= 1 && d.wetPaintGlitter < .5 && d.wetPaintGround > .5 && d.wetPaintGround <= 1 && d.wetPaintLine >= 1);
  // The stone field's own options are untouched: wetPaint 0 is rounds 4-20's road.
  assert.equal(d.wetStones, 1); assert.equal(d.wetWaveStreak, 3.5); assert.equal(d.wetSpread, 2); assert.equal(d.wetReflectionKnee, 2.5);
});

test('round twenty-one: a streak’s tones run from a deep red fringe to a cream core, each brighter than the last', () => {
  assert.equal(WET_PAINT_TONES.length, 6);
  const luminance = (c: readonly number[]) => .2126 * c[0]! + .7152 * c[1]! + .0722 * c[2]!;
  for (let i = 1; i < WET_PAINT_TONES.length; i++) {
    const a = WET_PAINT_TONES[i - 1]!, b = WET_PAINT_TONES[i]!;
    // Level thresholds and light rise together, at least 1.5 x a step: HDR, not six shades of one gold.
    assert.ok(b.level > a.level && b.light >= 1.5 * a.light, `tone ${i}`);
    // Toward the core the tone pales: green rises against red at every step, blue from the orange on.
    assert.ok(b.colour[1] / b.colour[0] > a.colour[1] / a.colour[0], `tone ${i} pales`);
    if (i > 1) assert.ok(b.colour[2] / b.colour[0] > a.colour[2] / a.colour[0], `tone ${i} pales (blue)`);
    assert.ok(b.white >= a.white);
  }
  const fringe = WET_PAINT_TONES[0], core = WET_PAINT_TONES[5];
  // The fringe is red (green under a third of red), the core cream (blue over 0.7 of red) and above the tone map's knee.
  assert.ok(fringe.colour[1] / fringe.colour[0] < .33 && core.colour[2] / core.colour[0] > .7 && luminance(core.colour) > .9);
  assert.ok(core.light > SURFACE_DEFAULTS.wetReflectionKnee && fringe.light < .15);
  // Other hues (tail lamps, neon) whiten only from the body up.
  assert.ok(WET_PAINT_TONES[2].white === 0 && core.white > .2 && core.white < .6);
});

test('round twenty-one: wetPaint 0 reads none of the painted road’s code, and the stone field’s expressions are unchanged', async () => {
  const c = capture();
  try {
    c.surfaces.configure({ ...SURFACE_DEFAULTS, wetPaint: 0 });
    c.surfaces.setWetness(.9, 0);
    c.render();
    const composite = c.materials.get('SORA pixel-art wet composite')!, spread = c.materials.get('SORA pixel-art wet ripple spread')!;
    const sparkle = c.materials.get('SORA pixel-art wet sparkles')!;
    assert.equal(uniform(composite, 'paintLevel').x, 0);
    assert.equal(uniform(spread, 'paintSpread').x, 0);
    assert.equal(uniform(sparkle, 'paintGlitter'), -1);
    // On: the switch, the widening and the glitter share are set; the spread pass draws for it even with wetSpread 0.
    c.surfaces.configure({ ...SURFACE_DEFAULTS, wetSpread: 0 });
    c.render();
    assert.equal(uniform(composite, 'paintLevel').x, 1);
    assert.equal(uniform(spread, 'paintSpread').x, SURFACE_DEFAULTS.wetPaintSpread);
    // A neighbour's mirror is clipped a little over a core's light before the bell (a lamp keeps a core and shoulders).
    assert.ok(uniform(spread, 'paintSpread').y > SURFACE_DEFAULTS.wetPaintFull && uniform(spread, 'paintSpread').y < 3 * SURFACE_DEFAULTS.wetPaintFull);
    assert.equal(uniform(sparkle, 'paintGlitter'), SURFACE_DEFAULTS.wetPaintGlitter);
    assert.ok(c.draws.includes('SORA pixel-art wet ripple spread'));
    // The composite then stretches the widened trace, not the raw one.
    assert.notEqual(uniform(composite, 'wetTrace'), uniform(spread, 'wetTraceRaw'));
    // Off with wetSpread 0: no spread draw at all, as before the round.
    c.surfaces.configure({ ...SURFACE_DEFAULTS, wetPaint: 0, wetSpread: 0 });
    c.render();
    assert.ok(!c.draws.includes('SORA pixel-art wet ripple spread'));
    // The painted road draws on the waves' screen-row frame: without them it stays off.
    c.surfaces.configure({ ...SURFACE_DEFAULTS, wetWaves: 0 });
    assert.equal(uniform(composite, 'paintLevel').x, 0); assert.equal(uniform(spread, 'paintSpread').x, 0);
  } finally { c.dispose(); }
  const surfaces = await source('game/three/pixel-art/surfaces.ts');
  // Every painted-road statement sits behind the switch; with it off the stones, the waves, the wet share, the Fresnel
  // normal, the knee and the glitter lift take exactly the earlier expressions.
  assert.ok(surfaces.includes('bool paint = paintLevel.x > .5 && waveParams.x > .5 && !water;'));
  assert.ok(surfaces.includes('bool stones = stoneShape.x > .5 && !water && !paint;'));
  assert.ok(surfaces.includes('float waveV = 0., wave = waveParams.x > .5 && !paint ? waveBand(at, waveV) : 1.;'));
  assert.ok(surfaces.includes('float wetShare = paint ? .65 * smoothstep(0., .3, fields.y) : fields.y;'));
  assert.ok(surfaces.includes('if (paint) cosine = abs(dot(ray, texelFetch(normals, cell, 0).xyz));'));
  assert.ok(surfaces.includes('if (!paint && (reflectionKnee.x > 0. || reflectionKnee.y != 1.)) {'));
  assert.ok(surfaces.includes('  } else if (waveParams.x > .5) {\n    float light = artLuminance(reflection) * surfaceExposure;\n    ivec2 sourceCell = artClamp(at + ivec2(jx, bestDy));'));
  assert.ok(surfaces.includes('if (paintGlitter >= 0. && artWaterShare(cell) <= .5) {'));
  assert.ok(surfaces.includes('if (lampPaint) {') && surfaces.includes('} else if (lampTones.w > 0.) {') && surfaces.includes('lampPaint = paint;'));
  // Water is not painted: it keeps the ripple spread and the lamp columns' dash rows.
  assert.ok(surfaces.includes('if (paintSpread.x >= .5 && artWaterShare(cell) <= .5) {'));
  assert.ok(surfaces.includes('int sourceX = paint ? clamp(at.x + jx, 0, int(artSize.x) - 1) : at.x + jx;'));
  // Round nineteen's trough mirror still reads the road-anchored wet weight (the stone path).
  assert.ok(surfaces.includes('vec3 kept = local * fresnel * fields.y * columnParams.z * troughMirror;'));
});

test('round twenty-one: the painted road holds still at speed', async () => {
  const surfaces = await source('game/three/pixel-art/surfaces.ts');
  // Ripple bands, cracks, breaks and debris are screen cells (a still light gives a still streak).
  assert.ok(surfaces.includes('void paintBand(ivec2 cell, out float v, out int shift, out float gain, out float edge, out float crack) {'));
  assert.ok(surfaces.includes('v = stoneCourse(y, Y, paintStreak.z, paintStreak.w) + (artValueNoise(vec3(x * .045, 0., 0.), 941) - .5) * 1.4;'));
  // Cracks and breaks only where a band is deep enough to read, and a crack never cuts a streak's core.
  assert.ok(surfaces.includes('float near = smoothstep(1.3, 2.2, rows)') && surfaces.includes('paintRipple.y * smoothstep(1.7, 2.6, rows)'));
  assert.ok(surfaces.includes('if (paintCrack > .5) level *= mix(.18, 1., smoothstep(.55, .92, level));'));
  // A wide lamp column's streaks are laid out about its own centre alone, so a pan never re-rolls them.
  assert.ok(surfaces.includes('float across = (float(cell.x + jx) - lampColumn.x) / paintStreak.x;'));
  // The mirror is smeared over the cell's own sideways slide before it is widened, flat inside the slide.
  assert.ok(surfaces.includes('float reach = paintSpread.x + slide;') && surfaces.includes('if (dx == 0 || abs(dx) > span) continue;'));
  assert.ok(surfaces.includes('float d = max(abs(float(dx)) - slide, 0.) / (paintSpread.x + 1.);'));
  // Tone thresholds are eased, never hard steps.
  assert.ok(surfaces.includes('float soft = max(paintExtra.w, .01);'));
  // A dash that sits a tone lower does so continuously in the level.
  assert.ok(surfaces.includes('if (fine > .88) rungs -= clamp(rungs - 3., 0., 1.);'));
  // Lane paint is never painted over, and keeps (or lifts) its own light while the asphalt round it darkens.
  assert.ok(surfaces.includes('reflection *= 1. - marking;'));
  assert.ok(surfaces.includes('if (marking < .5) colour *= mix(1., paintRipple.w, smoothstep(0., .3, fields.y));'));
  assert.ok(surfaces.includes('else colour *= mix(1., paintExtra.x, smoothstep(0., .3, fields.y));'));
});

test('round twenty-one: the tail-lamp streaks take the painted tones only while the wet road is painted', async () => {
  const streaks = new TailStreaks(4);
  try {
    const material = streaks.mesh.material as THREE.MeshBasicMaterial;
    const shader = { uniforms: {} as Record<string, { value: number }>, vertexShader: 'void main() {', fragmentShader: 'void main() {\n#include <alphamap_fragment>' };
    material.onBeforeCompile(shader as never, {} as never);
    assert.equal(shader.uniforms.tailPaint!.value, 0);
    streaks.setPaint(true); assert.equal(shader.uniforms.tailPaint!.value, 1);
    streaks.setPaint(false); assert.equal(shader.uniforms.tailPaint!.value, 0);
    // The painted branch needs the art grid; otherwise the earlier row ladder runs unchanged.
    assert.ok(shader.fragmentShader.includes('if (tailPaint > .5 && tailArtCell > 0.) {'));
    assert.ok(shader.fragmentShader.includes('} else {\n          float row = tailArtCell > 0. ? floor(gl_FragCoord.y / tailArtCell) : floor(vStreak.y * 40.);'));
    assert.ok(shader.fragmentShader.includes('if (tailArtCell > 0. && ripple < .18 + .3 * smoothstep(.1, .8, vStreak.y)) body *= .12;'));
    assert.equal(material.customProgramCacheKey(), 'sora-tail-streaks-v8');
  } finally { streaks.dispose(); }
  const pass = await source('game/three/pixel-art/pass.ts'), world = await source('game/three/world.ts');
  assert.ok(pass.includes('get wetPaintActive() { return settings.wetPaint > 0 && settings.wetWaves > 0 && settings.wetGround > 0; },'));
  assert.ok(world.includes('this.tailStreaks.setPaint(this.pixelArtActive && this.pixelArt.wetPaintActive);'));
});
