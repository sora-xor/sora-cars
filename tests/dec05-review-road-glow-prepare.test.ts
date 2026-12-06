import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import * as THREE from 'three';
import { pixelArtGrid } from '../src/game/three/pixel-art/grid';
import { PIXEL_PALETTE } from '../src/game/three/pixel-art/palette';
import { createSharedUniforms, type PixelArtFrame, type PixelArtStage } from '../src/game/three/pixel-art/stages';
import { createSurfaces, SURFACE_DEFAULTS } from '../src/game/three/pixel-art/surfaces';

/** The surface stages with captured draws (as tests/finish-pass-r25-road.test.ts), traversed as pass.ts does it. */
function surfaceFrame(t: TestContext) {
  const shared = createSharedUniforms();
  const surfaces = createSurfaces(shared, PIXEL_PALETTE, {
    exposure: { value: 1 }, lutWeights: { value: new THREE.Vector2() }, band: { paletteFull: { value: 1 } },
  });
  const image = new THREE.WebGLRenderTarget(1, 1);
  const camera = new THREE.PerspectiveCamera();
  t.after(() => { for (const stage of Object.values(surfaces.stages)) stage.dispose(); image.dispose(); });
  const draws: string[] = [];
  const frame = {
    renderer: {} as THREE.WebGLRenderer, scene: new THREE.Scene(), camera,
    grid: pixelArtGrid(1672, 941), time: 0, targets: {} as PixelArtFrame['targets'], uniforms: shared,
    draw(material) { draws.push(material.name); },
    beginImageWrite: () => image, endImageWrite() {},
  } satisfies PixelArtFrame;
  surfaces.stages.surface.setSize(frame.grid);
  shared.artHasPrevious.value = 1;
  const stages: PixelArtStage[] = [surfaces.stages.surface, surfaces.stages.reflect, surfaces.stages.sparkle];
  /** pass.ts renderStages: every stage's beginFrame, then `prepare` when compiling (if the stage has one), else render if enabled. */
  function run(compiling: boolean) {
    camera.updateMatrixWorld(true);
    draws.length = 0;
    for (const stage of stages) stage.beginFrame?.(frame);
    for (const stage of stages) {
      if (compiling && stage.prepare) stage.prepare(frame);
      else if (stage.enabled) stage.render(frame);
    }
    frame.time += 1 / 60;
    return [...draws];
  }
  return { surfaces, run };
}

const GLOW = 'SORA pixel-art road glow', GATHER = 'SORA pixel-art road glow gather', COMPOSITE = 'SORA pixel-art wet composite';

test('compile frames build the road glow programs on a dry or daylit start, so rain or nightfall never compiles them mid-race', t => {
  // Every Arcade race starts dry (environment.ts rain schedule: rain from tick 300-900); the scene is prepared then.
  for (const [wetness, night] of [[0, 1], [.9, 0]] as const) {
    const { surfaces, run } = surfaceFrame(t);
    surfaces.configure({ ...SURFACE_DEFAULTS, wetRoadGlow: 1 });
    surfaces.setWetness(wetness, 0); surfaces.setNight(night);
    const compiled = run(true);
    assert.ok(compiled.includes(GATHER) && compiled.includes(GLOW), `wetness ${wetness}, night ${night}: compiled ${compiled.join(', ')}`);
    assert.ok(compiled.includes(COMPOSITE), 'the wet composite is still compiled');
    // A real frame in the same weather draws no glow: preparing changed nothing.
    const drawn = run(false);
    assert.ok(!drawn.includes(GATHER) && !drawn.includes(GLOW), `wetness ${wetness}, night ${night}: drew ${drawn.join(', ')}`);
  }
  // Switched off, nothing extra is compiled.
  const { surfaces, run } = surfaceFrame(t);
  surfaces.configure({ ...SURFACE_DEFAULTS, wetRoadGlow: 0 });
  surfaces.setWetness(0, 0); surfaces.setNight(1);
  assert.ok(!run(true).includes(GLOW));
});
