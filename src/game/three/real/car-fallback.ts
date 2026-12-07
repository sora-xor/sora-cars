import * as THREE from 'three';
import type { CarLayer, CarLayerModule, CarLayerOutput } from './car-contract';

/**
 * PIPELINE's minimal stand-in for CARS' pixel-art car layer (`real/car-layer.ts`), same interface: the cars rendered
 * alone, lit by the scene's top-level lights, into a whole-cell art grid with single-sample nearest cells. The real
 * pass uses CARS' module automatically as soon as it exists on the branch.
 */
export const CAR_GRID_ROWS = 345;

/** Whole output pixels per art cell and the grid that covers the output from its top-left (exported for tests). */
export function carGrid(outputWidth: number, outputHeight: number, rows = CAR_GRID_ROWS): { cell: number; cellsWide: number; cellsHigh: number } {
  const cell = Math.max(1, Math.round(outputHeight / rows));
  return { cell, cellsWide: Math.max(1, Math.ceil(outputWidth / cell)), cellsHigh: Math.max(1, Math.ceil(outputHeight / cell)) };
}

/**
 * Clip-space remap from the output frame to a grid that extends past its right and bottom edges (anchored top-left):
 * x' = x * sx + w * ox, y' = y * sy + w * oy. Returns [sx, ox, sy, oy] (exported for tests).
 */
export function gridClipRemap(outputWidth: number, outputHeight: number, gridWidth: number, gridHeight: number): [number, number, number, number] {
  const sx = outputWidth / gridWidth, sy = outputHeight / gridHeight;
  return [sx, sx - 1, sy, 1 - sy];
}

interface FallbackOutput extends CarLayerOutput { projection: THREE.Vector2; outputHeight: number }

export const CAR_LAYER_GLSL = /* glsl */ `
uniform highp sampler2D carLayerColor;
uniform highp sampler2D carLayerDepth;
uniform vec4 carLayerGrid; // cell px, cells wide, cells high, output height px
uniform vec2 carLayerProjection; // projection elements 10 and 14
ivec2 carLayerTexel(vec2 fragCoordPx) {
  vec2 fromTop = vec2(fragCoordPx.x, carLayerGrid.w - fragCoordPx.y);
  ivec2 cell = ivec2(floor(fromTop / carLayerGrid.x));
  return ivec2(cell.x, int(carLayerGrid.z) - 1 - cell.y);
}
float carLayerDistanceAt(vec2 fragCoordPx) {
  ivec2 texel = carLayerTexel(fragCoordPx);
  if (texelFetch(carLayerColor, texel, 0).a <= 0.0) return 0.0;
  float ndc = texelFetch(carLayerDepth, texel, 0).r * 2.0 - 1.0;
  return carLayerProjection.y / (ndc + carLayerProjection.x);
}
// The one visibility test the composite, bloom, trace and late layer share (Codex review 1 #8).
bool carLayerInFront(float carZ, float worldViewZ) { return carZ > 0.0 && carZ <= worldViewZ * 1.003 + 0.03; }
float carLayerFrontDepth(float carZ, float worldViewZ) { return carLayerInFront(carZ, worldViewZ) ? carZ : worldViewZ; }
vec4 carLayerAt(vec2 fragCoordPx, float worldViewZ) {
  ivec2 texel = carLayerTexel(fragCoordPx);
  vec4 colour = texelFetch(carLayerColor, texel, 0);
  if (colour.a <= 0.0) return vec4(0.0);
  float ndc = texelFetch(carLayerDepth, texel, 0).r * 2.0 - 1.0;
  float viewZ = carLayerProjection.y / (ndc + carLayerProjection.x);
  return carLayerInFront(viewZ, worldViewZ) ? colour : vec4(0.0);
}
`;

export function bindCarLayer(uniforms: Record<string, THREE.IUniform>, output: CarLayerOutput): void {
  const out = output as FallbackOutput;
  (uniforms.carLayerColor ??= { value: null }).value = out.color;
  (uniforms.carLayerDepth ??= { value: null }).value = out.depth;
  ((uniforms.carLayerGrid ??= { value: new THREE.Vector4() }).value as THREE.Vector4).set(out.cell, out.cellsWide, out.cellsHigh, out.outputHeight);
  ((uniforms.carLayerProjection ??= { value: new THREE.Vector2() }).value as THREE.Vector2).copy(out.projection);
}

export function createCarLayer(renderer: THREE.WebGLRenderer): CarLayer {
  const depth = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  depth.minFilter = depth.magFilter = THREE.NearestFilter;
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    depthBuffer: true, depthTexture: depth, stencilBuffer: false, generateMipmaps: false, samples: 0,
  });
  target.texture.name = 'SORA real car layer (fallback)';
  let movers: readonly THREE.Object3D[] = [], extras: readonly THREE.Object3D[] = [];
  const output: FallbackOutput = { color: target.texture, depth, cell: 1, cellsWide: 1, cellsHigh: 1, projection: new THREE.Vector2(), outputHeight: 1 };
  const hidden: THREE.Object3D[] = [];
  const keep = new Set<THREE.Object3D>();
  const savedProjection = new THREE.Matrix4(), savedInverse = new THREE.Matrix4(), remap = new THREE.Matrix4();
  const clear = new THREE.Color();

  const hide = (objects: readonly THREE.Object3D[]) => {
    const restore: THREE.Object3D[] = [];
    for (const object of objects) if (object.visible) { object.visible = false; restore.push(object); }
    return () => { for (const object of restore) object.visible = true; };
  };

  function draw(scene: THREE.Scene, camera: THREE.Camera, outputWidth: number, outputHeight: number, compile: boolean): Promise<unknown> | null {
    const grid = carGrid(outputWidth, outputHeight);
    if (target.width !== grid.cellsWide || target.height !== grid.cellsHigh) target.setSize(grid.cellsWide, grid.cellsHigh);
    Object.assign(output, grid); output.outputHeight = outputHeight;
    output.projection.set(camera.projectionMatrix.elements[10]!, camera.projectionMatrix.elements[14]!);
    // Only the cars, their extras and the scene's top-level lights: everything else at the top level hides.
    keep.clear();
    for (const object of movers) keep.add(object);
    for (const object of extras) keep.add(object);
    for (const child of scene.children) {
      const target = (child as THREE.DirectionalLight).target;
      if ((child as THREE.Light).isLight && target) keep.add(target);
    }
    hidden.length = 0;
    for (const child of scene.children) {
      if (!child.visible || keep.has(child) || (child as THREE.Light).isLight) continue;
      child.visible = false; hidden.push(child);
    }
    const background = scene.background;
    scene.background = null;
    const [sx, ox, sy, oy] = gridClipRemap(outputWidth, outputHeight, grid.cellsWide * grid.cell, grid.cellsHigh * grid.cell);
    remap.set(sx, 0, 0, ox, 0, sy, 0, oy, 0, 0, 1, 0, 0, 0, 0, 1);
    savedProjection.copy(camera.projectionMatrix); savedInverse.copy(camera.projectionMatrixInverse);
    camera.projectionMatrix.premultiply(remap); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const savedTarget = renderer.getRenderTarget(), savedAuto = renderer.autoClear, savedAlpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    let pending: Promise<unknown> | null = null;
    try {
      if (compile) pending = renderer.compileAsync(scene, camera, scene);
      else {
        renderer.setRenderTarget(target);
        renderer.setClearColor(0x000000, 0);
        renderer.autoClear = false;
        renderer.clear(true, true, false);
        renderer.render(scene, camera);
      }
    } finally {
      camera.projectionMatrix.copy(savedProjection); camera.projectionMatrixInverse.copy(savedInverse);
      scene.background = background;
      for (const child of hidden) child.visible = true;
      renderer.setRenderTarget(savedTarget); renderer.autoClear = savedAuto; renderer.setClearColor(clear, savedAlpha);
    }
    return pending;
  }

  return {
    setMovers(objects) { movers = objects.slice(); },
    setExtras(objects) { extras = objects.slice(); },
    hideForWorld() { return hide([...movers, ...extras]); },
    render(scene, camera, outputWidth, outputHeight) { draw(scene, camera, outputWidth, outputHeight, false); return output; },
    async prepare(scene, camera, outputWidth, outputHeight) { await draw(scene, camera, outputWidth, outputHeight, true); },
    resetHistory() {},
    dispose() { target.dispose(); depth.dispose(); },
  };
}

export const fallbackCarLayer: CarLayerModule = { createCarLayer, CAR_LAYER_GLSL, bindCarLayer };
