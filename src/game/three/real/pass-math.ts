/** Pure helpers of the real pass (tested without a GPU). */

/** CubeUV sizing defines for a PMREM texture of the given height (as three r186's WebGLProgram computes them). */
export function cubeUvDefines(imageHeight: number): Record<string, string> {
  const maxMip = Math.log2(imageHeight) - 2;
  const texelHeight = 1 / imageHeight;
  const texelWidth = 1 / (3 * Math.max(2 ** maxMip, 7 * 16));
  return { CUBEUV_TEXEL_WIDTH: String(texelWidth), CUBEUV_TEXEL_HEIGHT: String(texelHeight), CUBEUV_MAX_MIP: `${maxMip}.0` };
}

/**
 * The projection-matrix change that shifts the image by (jx, jy) world pixels (positive = right/up), so that world
 * texel k holds the scene at k + .5 - jitter: subtract these from elements 8 and 9 (column-major, three.js).
 */
export function jitterTerms(jitterX: number, jitterY: number, width: number, height: number,
  out: [number, number] = [0, 0]): [number, number] {
  out[0] = 2 * jitterX / width; out[1] = 2 * jitterY / height;
  return out;
}

type Mat4 = ArrayLike<number>;
const apply = (m: Mat4, x: number, y: number, z: number, w: number): [number, number, number, number] => [
  m[0]! * x + m[4]! * y + m[8]! * z + m[12]! * w, m[1]! * x + m[5]! * y + m[9]! * z + m[13]! * w,
  m[2]! * x + m[6]! * y + m[10]! * z + m[14]! * w, m[3]! * x + m[7]! * y + m[11]! * z + m[15]! * w];

/**
 * The temporal resolve's reprojection (mirrors TEMPORAL_FRAGMENT): an output uv and its depth-buffer value through
 * the current inverse view-projection to the world, then through last frame's view-projection to last frame's uv.
 * Returns null behind last frame's camera.
 */
export function reprojectUv(u: number, v: number, depth: number, currentToWorld: Mat4, previousViewProjection: Mat4): [number, number] | null {
  const [x, y, z, w] = apply(currentToWorld, u * 2 - 1, v * 2 - 1, depth * 2 - 1, 1);
  const [px, py, , pw] = apply(previousViewProjection, x / w, y / w, z / w, 1);
  if (pw <= 0) return null;
  return [(px / pw) * 0.5 + 0.5, (py / pw) * 0.5 + 0.5];
}
