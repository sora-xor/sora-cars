import * as THREE from 'three';

/** The light raking the pass comes from the open side of the valley.
 * The visible disc sits farther along the road, in the eastern saddle. */
export const PASS_KEY_AZIMUTH = 2.09;
/** A lower key would stretch the shadow texels by more than six times. */
export const KEY_LOWEST = 10 * Math.PI / 180;

/** Low morning sun above the eastern saddle. The world bearing drives both
 * the disc behind the hills and the shafts visible through nearby branches. */
export const PASS_SUN = new THREE.Vector3(.002, .159, 1).normalize();

/** Project a direction rather than a position. Moving the car along a straight
 * changes the occluders, never the sun's position on the lens. */
export function projectSunrise(target: THREE.Vector4, viewProjection: THREE.Matrix4, strength: number) {
  target.set(PASS_SUN.x, PASS_SUN.y, PASS_SUN.z, 0).applyMatrix4(viewProjection);
  if (target.w <= 0 || strength <= 0) return target.set(0, 0, 0, 0);
  const x = target.x / target.w, y = target.y / target.w;
  const edge = 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(x), Math.abs(y)), .78, 1);
  return target.set(.5 + .5 * x, .5 + .5 * y, strength * edge, 0);
}
