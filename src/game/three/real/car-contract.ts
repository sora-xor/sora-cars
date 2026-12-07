import type * as THREE from 'three';

/**
 * The interface between the real picture's pipeline (`real/pass.ts`) and the pixel-art car layer (CARS:
 * `real/car-layer.ts`; `real/car-fallback.ts` until it lands). Agreed in output/r26/plans/{PIPELINE,CARS}-plan.md.
 */
export interface CarLayerOutput {
  /** Art grid, NEAREST: linear HDR premultiplied rgb + coverage a. */
  color: THREE.Texture;
  /** Art grid, NEAREST: the layer's depth (its GLSL knows how to read it). */
  depth: THREE.Texture;
  /** Output pixels per art cell (whole number), grid anchored at the output's top-left. */
  cell: number;
  cellsWide: number;
  cellsHigh: number;
}

export interface CarLayer {
  /** The cars (one group each). */
  setMovers(objects: readonly THREE.Object3D[]): void;
  /** Pixel-art inhabitants drawn with the cars. */
  setExtras(objects: readonly THREE.Object3D[]): void;
  /**
   * Hides the cars and inhabitants for the world pass; returns the restore. `reflections`: this frame's effective
   * reflection strength (0 when the trace does not run, e.g. on the lowest ladder rung); omitted, the configured one.
   */
  hideForWorld(reflections?: number): () => void;
  /** Called with the UNJITTERED camera, after the world pass (shadow maps are current and must not be re-rendered). */
  render(scene: THREE.Scene, camera: THREE.Camera, outputWidth: number, outputHeight: number, time: number): CarLayerOutput;
  prepare(scene: THREE.Scene, camera: THREE.Camera, outputWidth: number, outputHeight: number, time: number): Promise<void>;
  resetHistory(): void;
  dispose(): void;
}

export interface CarLayerModule {
  createCarLayer(renderer: THREE.WebGLRenderer): CarLayer;
  /**
   * GLSL 3 (`texture()`, `texelFetch()`): uniforms plus `vec4 carLayerAt(vec2 fragCoordPx, float worldViewZ)`, where
   * fragCoordPx is gl_FragCoord.xy of an OUTPUT-size draw (bottom-left origin, centres at .5) and worldViewZ the
   * world's distance along the view axis in metres there. Returns premultiplied linear rgb + coverage, zero where the
   * world hides the car. Also `float carLayerDistanceAt(vec2 fragCoordPx)`: the car's view distance in metres there,
   * 0 where no car covers it (the reflections trace against it, so a ray from the road meets the car's own lamps);
   * `bool carLayerInFront(float carZ, float worldViewZ)`: the one visibility test carLayerAt uses, for every consumer
   * that decides whether the car or the world is in front (bloom, trace, late layer: Codex review 1 #8); and
   * `float carLayerFrontDepth(float carZ, float worldViewZ)`: the view distance kept there (the car's where it shows).
   */
  CAR_LAYER_GLSL: string;
  /** Adds/updates the layer's uniforms in a material's uniforms table for one output. */
  bindCarLayer(uniforms: Record<string, THREE.IUniform>, output: CarLayerOutput): void;
}
