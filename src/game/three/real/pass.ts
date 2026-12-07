import * as THREE from 'three';
import { createCinematicPass } from '../cinematic';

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
  return {
    prepare: (scene, camera, width, height, time) => cinematic.prepare(scene, camera, width, height, time),
    render: (scene, camera, width, height, time) => cinematic.render(scene, camera, width, height, time),
    setMovers: () => {},
    resetHistory: () => {},
    dispose: () => cinematic.dispose(),
  };
}
