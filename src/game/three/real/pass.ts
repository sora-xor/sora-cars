import * as THREE from 'three';
import { createCinematicPass } from '../cinematic';
import { createCarLayer } from './car-layer';
import { createCarLayerPreview } from './car-layer-preview';

/**
 * The real picture: a photorealistic world at display resolution with the cars kept as pixel art on purpose.
 * Same contract as the cinematic and pixel-art passes; `RaceWorld` calls it while `isRealPicture()` holds.
 */
export interface RealPass {
  /** Prepare the active scene and the pass's own programs without drawing a frame. */
  prepare(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, time: number): Promise<void>;
  /** Dimensions are physical output pixels. The caller owns camera projection. */
  render(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, time: number): void;
  /** The cars (one group each): drawn as the pixel-art layer, never by the photorealistic world pass. */
  setMovers(objects: readonly THREE.Object3D[]): void;
  /** A course change, seek or camera cut: drop every temporal history. */
  resetHistory(): void;
  dispose(): void;
}

/**
 * Round 26 foundation: the plain cinematic frame, so `?picture=real` draws from the first commit. The pipeline lead
 * replaces the inside with the real frame (world, pixel cars, reflections, bloom, tone map); the contract stays.
 */
export function createRealPass(renderer: THREE.WebGLRenderer): RealPass {
  const cinematic = createCinematicPass(renderer);
  // CARS (stand-alone until the pipeline lands): the world without the cars, then the pixel car layer over it.
  const cars = createCarLayer(renderer);
  const preview = createCarLayerPreview();
  return {
    prepare: async (scene, camera, width, height, time) => {
      const restore = cars.hideForWorld();
      try { await cinematic.prepare(scene, camera, width, height, time); } finally { restore(); }
      await cars.prepare(scene, camera, width, height, time);
    },
    render: (scene, camera, width, height, time) => {
      const restore = cars.hideForWorld();
      try { cinematic.render(scene, camera, width, height, time); } finally { restore(); }
      const debug = (globalThis as { __carLayerDebug?: { skip?: boolean; noPreview?: boolean } }).__carLayerDebug;
      if (debug?.skip) return;
      const out = cars.render(scene, camera, width, height, time);
      if (out && !debug?.noPreview) preview.draw(renderer, out, renderer.toneMappingExposure);
      preview.drawLate(renderer, scene, camera, width, height, renderer.toneMappingExposure);
    },
    setMovers: objects => cars.setMovers(objects),
    resetHistory: () => cars.resetHistory(),
    dispose: () => { cinematic.dispose(); cars.dispose(); preview.dispose(); },
  };
}
