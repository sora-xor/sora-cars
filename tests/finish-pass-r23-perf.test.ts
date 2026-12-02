import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { addDetailLevels, detailLevels, selectDetailByScreen } from '../src/game/three/detail-levels';
import { createPaintedSky } from '../src/poc/painted-sky';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');

/** A finely tessellated shell, like a coupe surface: far away most of its triangles are smaller than a pixel. */
async function shell() {
  const geometry = new THREE.SphereGeometry(0.5, 160, 120);
  assert.equal(await addDetailLevels(geometry, { lockBorder: true }), true);
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry), camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.12, 600);
  mesh.position.set(0, 0, -300); mesh.updateMatrixWorld(true); camera.updateMatrixWorld(true);
  const renderer = { getRenderTarget: () => ({ height: 940 }), getDrawingBufferSize: (v: THREE.Vector2) => v.set(1920, 1080) } as unknown as THREE.WebGLRenderer;
  const draw = () => {
    const scene = new THREE.Scene(), group = new THREE.Group(), material = mesh.material as THREE.Material;
    mesh.onBeforeRender(renderer, scene, camera, geometry, material, group);
    const drawn = { ...geometry.drawRange };
    mesh.onAfterRender(renderer, scene, camera, geometry, material, group);
    return drawn;
  };
  return { geometry, mesh, draw, levels: detailLevels(geometry)! };
}

test('round twenty-three: a detail switch at 0 draws the full mesh, at 1 the level the draw allows, and flips live', async () => {
  const { geometry, mesh, draw, levels } = await shell();
  const enabled = { value: 1 };
  selectDetailByScreen(mesh, enabled);
  const full = { start: 0, count: levels[0]!.count }, coarse = { start: levels.at(-1)!.start, count: levels.at(-1)!.count };
  assert.ok(coarse.count < full.count / 4);
  assert.deepEqual(draw(), coarse);
  // Off: the draw range is never touched, so the frame draws exactly the triangles it drew before the levels existed.
  enabled.value = 0;
  assert.deepEqual(draw(), full);
  assert.deepEqual({ ...geometry.drawRange }, full);
  enabled.value = 1;
  assert.deepEqual(draw(), coarse);
  // The full range is restored after every draw either way (the shadow pass and other users of the shared geometry).
  assert.deepEqual({ ...geometry.drawRange }, full);
  // The first level is the original index, untouched and in order: off is the same triangles in the same order.
  const plain = new THREE.SphereGeometry(0.5, 160, 120);
  assert.deepEqual(Array.from(geometry.index!.array.slice(0, full.count)), Array.from(plain.index!.array));
});

test('round twenty-three: without a switch the levels always apply (the drivers), and a geometry without levels is left alone', async () => {
  const { mesh, draw, levels } = await shell();
  selectDetailByScreen(mesh);
  assert.deepEqual(draw(), { start: levels.at(-1)!.start, count: levels.at(-1)!.count });
  // A damaged coupe surface draws its own grouped view of the buffers: no levels are registered for it.
  const view = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(mesh.geometry.attributes)) view.setAttribute(name, attribute);
  view.setIndex(mesh.geometry.index); view.addGroup(0, 300, 0);
  const renderer = { getRenderTarget: () => ({ height: 940 }) } as unknown as THREE.WebGLRenderer;
  mesh.onBeforeRender(renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), view, mesh.material as THREE.Material, new THREE.Group());
  assert.deepEqual({ ...view.drawRange }, { start: 0, count: Infinity });
  mesh.onAfterRender(renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), view, mesh.material as THREE.Material, new THREE.Group());
  assert.deepEqual({ ...view.drawRange }, { start: 0, count: Infinity });
});

test('round twenty-three: the coupe takes its levels last in the template and each surface mesh selects by the shared switch', async () => {
  const [car, world] = await Promise.all([source('game/three/asset-car.ts'), source('game/three/world.ts')]);
  assert.ok(car.includes('export const CAR_DETAIL = { value: 1 };'));
  // After the shadow index check, the decal projections and the panel sort, which all read a surface's whole index.
  const sort = car.indexOf('const breakage = prepareBreakage(surfaces, left);'), levels = car.indexOf('await addDetailLevels(surface.geometry, { lockBorder: true })');
  const check = car.indexOf('shadow.sourceIndexCount === geometry.index?.count'), decal = car.lastIndexOf('projectCarDecal(');
  assert.ok(check > 0 && decal > check && sort > decal && levels > sort);
  assert.ok(car.indexOf('return { surfaces, wheels, decals, decalRuns', levels) > levels);
  // Small surfaces keep one level.
  assert.ok(car.includes('const CAR_DETAIL_MIN_INDICES = 4500;') && car.includes('if (surface.geometry.index!.count < CAR_DETAIL_MIN_INDICES) continue;'));
  assert.ok(car.includes('if (detailLevels(surface.geometry)) selectDetailByScreen(mesh, CAR_DETAIL);'));
  // A damaged surface swaps to its own grouped geometry (no levels registered), and the shadow pass keeps its own index.
  assert.ok(car.includes('mesh.geometry = grouped; mesh.material = [body.material];'));
  assert.ok(car.includes('geometry.setIndex(surface.shadowIndex!);'));
  // The live switch for comparisons.
  assert.ok(world.includes('readonly carDetail = CAR_DETAIL;'));
});

test('round twenty-three: switching the scene MSAA count swaps cached targets instead of reallocating one', async () => {
  const [pass, stages] = await Promise.all([source('game/three/pixel-art/pass.ts'), source('game/three/pixel-art/stages.ts')]);
  assert.ok(stages.includes('export function createSceneTarget(samples: number): THREE.WebGLRenderTarget {'));
  assert.ok(stages.includes('const scene = createSceneTarget(Math.min(4, renderer.capabilities.maxSamples));'));
  // The default stays four samples.
  assert.match(pass, /upscaleSoftness: 0\.4, sceneSamples: 4,/);
  assert.ok(pass.includes('const sceneTargets = new Map<number, THREE.WebGLRenderTarget>([[sceneTarget.samples, sceneTarget]]);'));
  // A new count makes its target once, at the grid's size, and both the colour and the depth uniforms follow it.
  assert.ok(pass.includes('next = createSceneTarget(samples);') && pass.includes('if (grid) next.setSize(grid.sceneWidth, grid.sceneHeight);'));
  assert.ok(pass.includes('const bindScene = () => { shared.sceneColor.value = sceneTarget.texture; shared.sceneDepth.value = sceneTarget.depthTexture; };'));
  assert.ok(pass.includes('renderer.setRenderTarget(sceneTarget);'));
  // Only the target in use survives a resize, and every one is released with the pass.
  assert.ok(pass.includes('for (const [samples, target] of sceneTargets) if (target !== sceneTarget) { disposeScene(target); sceneTargets.delete(samples); }'));
  assert.ok(pass.includes('for (const target of sceneTargets.values()) disposeScene(target);'));
  assert.ok(!pass.includes('targets.scene.dispose()'));
});

/** A renderer that records what the art-cell sky asks of it. */
function recorder() {
  let target: unknown = null;
  const log: string[] = [], seen: { stars: number; footprint: number; material: string; autoClear: boolean }[] = [];
  const renderer = {
    autoClear: false, xr: { enabled: true },
    getRenderTarget: () => target, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    setRenderTarget(next: unknown) { target = next; log.push(next ? `target ${(next as THREE.WebGLRenderTarget).width}x${(next as THREE.WebGLRenderTarget).height}` : 'target none'); },
    render(scene: THREE.Scene) {
      const mesh = scene.children[0] as THREE.Mesh, material = mesh.material as THREE.ShaderMaterial;
      seen.push({ stars: material.uniforms.skyRaceStars!.value.z, footprint: material.uniforms.skyFootprint!.value, material: material.name, autoClear: renderer.autoClear });
      log.push(`render ${scene.children.length}`);
    },
  };
  return { renderer: renderer as unknown as THREE.WebGLRenderer, log, seen, raw: renderer };
}

test('round twenty-three: the sky is painted once per art cell into its own target, and the scene pass reads it', () => {
  const sky = createPaintedSky(), painted = sky.mesh.material as THREE.ShaderMaterial;
  sky.setArtCell(2);
  const { renderer, log, seen, raw } = recorder(), camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.12, 600);
  assert.equal(painted.uniforms.skyFootprint!.value, 1);
  assert.equal(sky.beginArtCells(renderer, camera, 836, 470, 2), true);
  // One draw of the sky alone (its own one-mesh scene) into an art-sized target, then the renderer as it was.
  assert.deepEqual(log, ['target 836x470', 'render 1', 'target none']);
  assert.deepEqual([raw.autoClear, raw.xr.enabled], [false, true]);
  // During that draw: the full sky shader, one star cell per fragment, and filters half a fragment wide (the scene
  // pass's pixel), so the clouds keep the shapes they have per scene pixel.
  assert.deepEqual(seen, [{ stars: 1, footprint: 0.5, material: 'SORA painted dusk clouds', autoClear: true }]);
  assert.equal(painted.uniforms.skyRaceStars!.value.z, 2);
  assert.equal(painted.uniforms.skyFootprint!.value, 1);
  // The scene pass then draws the sky with the lookup: every scene pixel of a cell reads that cell.
  const lookup = sky.mesh.material as THREE.ShaderMaterial;
  assert.equal(lookup.name, 'SORA painted sky cells');
  assert.equal(lookup.uniforms.skyCellSize!.value, 2);
  assert.ok(lookup.fragmentShader.includes('texelFetch(skyCells, ivec2((gl_FragCoord.xy - skyViewport.xy) / skyCellSize), 0)'));
  assert.equal(lookup.uniforms.skyCells!.value.type, THREE.HalfFloatType);
  assert.equal(lookup.uniforms.skyViewport!.value, painted.uniforms.skyViewport!.value);
  // Same place in the frame as the painted sky: behind the scene's depth, no depth written, no tone map of its own.
  assert.deepEqual([lookup.depthTest, lookup.depthWrite, lookup.toneMapped, lookup.side], [painted.depthTest, false, false, THREE.BackSide]);
  sky.setDepthOccluded(true);
  assert.deepEqual([lookup.depthTest, painted.depthTest, sky.mesh.renderOrder], [true, true, 1e6]);
  sky.endArtCells();
  assert.equal(sky.mesh.material, painted);
  // A three-sample grid (larger canvases) and a resize follow the grid.
  assert.equal(sky.beginArtCells(renderer, camera, 640, 470, 3), true);
  assert.equal(log.at(-3), 'target 640x470');
  assert.deepEqual(seen.at(-1), { stars: 1, footprint: 1 / 3, material: 'SORA painted dusk clouds', autoClear: true });
  assert.equal((sky.mesh.material as THREE.ShaderMaterial).uniforms.skyCellSize!.value, 3);
  sky.endArtCells();
  // Per scene pixel: a scene-sized target, the scene pass's own star cell and filter widths, one texel per pixel.
  assert.equal(sky.beginArtCells(renderer, camera, 836, 470, 2, true), true);
  assert.equal(log.at(-3), 'target 1672x940');
  assert.deepEqual(seen.at(-1), { stars: 2, footprint: 1, material: 'SORA painted dusk clouds', autoClear: true });
  assert.equal((sky.mesh.material as THREE.ShaderMaterial).uniforms.skyCellSize!.value, 1);
  sky.endArtCells();
  // A hidden sky or an unknown grid draws nothing and leaves the mesh alone.
  const draws = log.length;
  sky.setEnabled(false);
  assert.equal(sky.beginArtCells(renderer, camera, 836, 470, 2), false);
  sky.setEnabled(true);
  assert.equal(sky.beginArtCells(renderer, camera, 0, 0, 2), false);
  assert.equal(log.length, draws);
  assert.equal(sky.mesh.material, painted);
  sky.dispose();
});

test('round twenty-three: the sky shader measures its filters in scene pixels through skyFootprint, and the race frame switches the cells', async () => {
  const [sky, world] = await Promise.all([source('poc/painted-sky.ts'), source('game/three/world.ts')]);
  // Both derivative filters and the strata's edge width scale with the footprint; an art cell's angle does not.
  assert.ok(sky.includes('vec2 footprint = fwidth(p) * skyFootprint;'));
  assert.ok(sky.includes('float edgeWidth = max(fwidth(field) * skyFootprint * .75, .0035);'));
  assert.ok(sky.includes('float pixelAngle = 2. / (abs(skyProjection[1][1]) * skyViewport.w) * skyFootprint;'));
  assert.ok(sky.includes('float cellAngle = pixelAngle * skyRaceStars.z / skyFootprint;'));
  assert.equal(sky.split('fwidth(').length, 3);
  // Pixel-art frames only, around the scene pass, restored whatever the pass does; both programs are warmed.
  assert.ok(world.includes('readonly skyCells = { value: SKY_CELLS_DEFAULT };'));
  // Default 2: the sky's own samples (7b75fd5f's picture, 0.00% of Kanda's pixels differ) painted outside the multisampled pass.
  assert.ok(world.includes('const SKY_CELLS_DEFAULT = 2;'));
  assert.ok(world.includes(`const skyCells = this.pixelArtActive && this.skyCells.value > 0
      && this.paintedSky.beginArtCells(this.renderer, this.camera, this.artGridCellsWide, this.artGridCellsHigh, this.artGridSupersample,
        this.skyCells.value >= 2);`));
  assert.ok(world.includes('} finally { if (skyCells) this.paintedSky.endArtCells(); }'));
  assert.ok(world.includes('if (this.pixelArtActive) warming.push(this.paintedSky.compileArtCells(this.renderer, this.camera, this.scene));'));
  assert.ok(world.includes('this.artGridSupersample = grid.supersample; this.artGridCellsWide = grid.artWidth; this.artGridCellsHigh = grid.artHeight;'));
});
