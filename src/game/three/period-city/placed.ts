import { Vector3 } from 'three';
import type { CityMeshBuilder } from './geometry';

/** Draw in a frame moved to (x, y, z) in the current one and turned from it, then return to the current frame. */
export function placed(b: CityMeshBuilder, x: number, y: number, z: number, turn: number, draw: () => void): void {
  const home = b.world(new Vector3()), ahead = b.world(new Vector3(0, 0, 1)).sub(home), at = b.world(new Vector3(x, y, z)), yaw = Math.atan2(ahead.x, ahead.z);
  b.frame(at.x, at.y, at.z, yaw + turn);
  draw();
  b.frame(home.x, home.y, home.z, yaw);
}

/** Ground that rises evenly along x. */
export function sloped(b: CityMeshBuilder, key: 'ground' | 'wall' | 'stone', x0: number, x1: number, z0: number, z1: number, lift: number, grade: number): void {
  const n = Math.hypot(1, grade);
  b.face(key, [[x0, x0 * grade + lift, z0], [x1, x1 * grade + lift, z0], [x1, x1 * grade + lift, z1], [x0, x0 * grade + lift, z1]], [-grade / n, 1 / n, 0]);
}
