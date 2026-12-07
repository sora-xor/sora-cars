/** Pure helpers of the real pass (tested without a GPU). */

/** CubeUV sizing defines for a PMREM texture of the given height (as three r186's WebGLProgram computes them). */
export function cubeUvDefines(imageHeight: number): Record<string, string> {
  const maxMip = Math.log2(imageHeight) - 2;
  const texelHeight = 1 / imageHeight;
  const texelWidth = 1 / (3 * Math.max(2 ** maxMip, 7 * 16));
  return { CUBEUV_TEXEL_WIDTH: String(texelWidth), CUBEUV_TEXEL_HEIGHT: String(texelHeight), CUBEUV_MAX_MIP: `${maxMip}.0` };
}
