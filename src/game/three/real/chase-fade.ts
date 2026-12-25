import type { Object3D } from 'three';
import { MAX_MOVERS } from '../pixel-art/surfaces';

/** A vehicle crossing the line of sight is cut out on the car grid so
 * the renderer can still see the player through it, including their lights.
 * Only the slots with partial coverage need a reconstruction in the lens. */
export function chaseCoverage(slots: Float32Array, movers: readonly Object3D[]): boolean {
  let partial = false;
  for (let i = 0; i < slots.length; i++) {
    const mover = movers[i];
    const opacity = mover?.visible ? mover.userData.chaseOpacity : 1;
    // The material discards thresholds >= opacity, starting at .5/16.
    const cells = Math.ceil(opacity * 16 - .5);
    slots[i] = cells > 0 && cells < 16 ? cells / 16 : 0;
    if (slots[i]) partial = true;
  }
  return partial;
}

export const CHASE_FADE_GLSL = /* glsl */ `
#ifdef CAR_LAYER_SCENERY
uniform bool chasePartial;
uniform float chaseFade[${MAX_MOVERS}];
// The first cell to survive the car's 4x4 Bayer discard is (0,0).
// Find its nearest repetition even when the current pixel sees through
// a hole. Use the uncut scene depth to reject occluded cars.
float chaseCover(vec2 pixel, float sceneZ) {
  if (!chasePartial) return 0.;
  ivec2 cell = carLayerCell(pixel);
  ivec2 anchor = ((cell + 2) / 4) * 4;
  ivec2 last = (ivec2(carLayerGrid.zw) - 1) / 4 * 4;
  vec2 hit = texelFetch(carLayerDepth, min(anchor, last), 0).rg;
  if (hit.y < 1. || hit.y > ${MAX_MOVERS}. || !carLayerInFront(hit.x, sceneZ)) return 0.;
  return chaseFade[int(hit.y) - 1];
}

// Integrate one full period of coverage in scene light. The nine bilinear
// samples form separable [1,2,2,2,1]/8 weights, cancelling all three
// harmonics without a half-pixel shift. At multiple pixels per art cell
// sample each phase once at the corresponding output resolution.
vec3 chaseLight(vec2 uv) {
  vec3 sum = vec3(0.);
  vec2 stepUV = carLayerGrid.x / resolution;
  if (carLayerGrid.x > 1.) {
    for (int j=0; j<4; j++) for (int i=0; i<4; i++) {
      sum += textureLod(hdr, uv + (vec2(i,j) - 1.5) * stepUV, 0.).rgb;
    }
    return sum * (1. / 16.);
  }
  for (int j=-1; j<=1; j++) for (int i=-1; i<=1; i++) {
    vec2 weight = vec2(i == 0 ? .25 : .375, j == 0 ? .25 : .375);
    sum += textureLod(hdr, uv + vec2(i,j) * (4. / 3.) * stepUV, 0.).rgb * weight.x * weight.y;
  }
  return sum;
}
#endif
`;
