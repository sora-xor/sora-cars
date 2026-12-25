import { poseAt, type PeriodCityCourse, type PeriodLot } from '../period-city/layout';
import { MARK_BUCKET } from './road-marks';
import { PASS_KEY_AZIMUTH, KEY_LOWEST } from './sunrise';

/** A grove projected onto the existing road table. Each row of pavement
 * has 32 samples across its actual width, packed four to a texel. There
 * are 16 such rows per bucket. No new texture unit or per-frame upload. */
const SAMPLES = 32;
export const CHERRY_ROWS = MARK_BUCKET * SAMPLES / 4;
export type CherryCrown = { p: number; wx: number; wz: number; ground: number; scale: number };

/** Cast towards the low key that lights the buildings and flowers. For
 * every metre of road near the tree, measure how far the ray passes
 * from its trunk and from the centre of an ellipsoidal crown. These
 * silhouettes stay in place across scenery loads and replay seeks. */
export function bakeCherryShade(field: Float32Array, width: number, course: PeriodCityCourse, trees: Iterable<CherryCrown>) {
  const dx = Math.cos(PASS_KEY_AZIMUTH), dz = Math.sin(PASS_KEY_AZIMUTH), slope = Math.tan(KEY_LOWEST);
  const samples = width * MARK_BUCKET;
  for (const tree of trees) {
    const radius = 4.45 * tree.scale, h = 6.4 * tree.scale;
    const lo = Math.max(0, Math.floor(tree.p - 75)), hi = Math.min(samples - 1, tree.p + 75);
    for (let p = lo; p <= hi; p++) {
      const at = poseAt(course, p);
      const x = tree.wx - at.x, z = tree.wz - at.z;
      const along = dx * x + dz * z, across = dz * x - dx * z;
      if (Math.abs(across) > radius + at.width || along < -at.width) continue;
      const c = Math.cos(at.heading), s = Math.sin(at.heading);
      const alongStep = dx * c - dz * s, acrossStep = dz * c + dx * s;
      const bucket = Math.floor(p / MARK_BUCKET);
      const base = 4 * bucket + (p % MARK_BUCKET) * SAMPLES * width;
      for (let j = 0; j < SAMPLES; j++) {
        const u = at.width * (2 * j / (SAMPLES - 1) - 1);
        const d = along - u * alongStep, y = d * slope + at.y - tree.ground;
        if (d <= 0 || y < 0 || y > h + radius) continue;
        const lateral = Math.abs(across - u * acrossStep);
        const trunk = Math.max(0, 1 - lateral / .56) * Math.min(1, Math.max(0, h - y));
        const q = (y - h) / .73;
        const crown = Math.min(1, Math.max(0, 1.32 - (lateral * lateral + q * q) / (radius * radius)));
        const index = base + Math.floor(j / 4) * width * 4 + j % 4;
        field[index] = Math.max(field[index]!, crown * .84, trunk);
      }
    }
  }
}

export type Frontage = Pick<PeriodLot, 'p' | 'x' | 'z' | 'yaw' | 'base' | 'width' | 'storeys' | 'row' | 'typology'>;

/** The same rays against the first row of eaves. Intersect the facade plane
 * in world metres so that setbacks, changes of grade and alleys all affect
 * the fall of light. Soften the silhouette by the projected sample width.
 * A separate field lets the shader break up only the shadows cast by trees. */
export function bakeEaveShade(field: Float32Array, width: number, course: PeriodCityCourse, lots: readonly Frontage[]) {
  const dx = Math.cos(PASS_KEY_AZIMUTH), dz = Math.sin(PASS_KEY_AZIMUTH), slope = Math.tan(KEY_LOWEST);
  for (const lot of lots) {
    if (lot.row !== 1 || lot.typology === 'parking') continue;
    const ux = Math.cos(lot.yaw), uz = -Math.sin(lot.yaw);
    const incidence = dz * ux - dx * uz;
    if (incidence < .16) continue;
    const drift = dx * ux + dz * uz, eave = lot.base + 3.05 * lot.storeys + .52;
    const lo = Math.max(0, Math.floor(lot.p - 85)), hi = Math.min(width * MARK_BUCKET - 1, lot.p + 85);
    for (let p = lo; p <= hi; p++) {
      const at = poseAt(course, p), x = lot.x - at.x, z = lot.z - at.z;
      const c = Math.cos(at.heading), s = Math.sin(at.heading);
      const depth = (z * ux - x * uz) / incidence, dDepth = (s * ux + c * uz) / incidence;
      const along = x * ux + z * uz - depth * drift, dAlong = s * uz - c * ux - dDepth * drift;
      if (Math.abs(along) > lot.width * .5 + at.width * Math.abs(dAlong) + 2) continue;
      const base = 4 * Math.floor(p / MARK_BUCKET) + (p % MARK_BUCKET) * SAMPLES * width;
      for (let j = 0; j < SAMPLES; j++) {
        const u = at.width * (2 * j / (SAMPLES - 1) - 1), d = depth + u * dDepth;
        if (d <= 0) continue;
        const top = (eave - at.y - d * slope) / .72;
        const edge = (.5 * lot.width + .28 - Math.abs(along + u * dAlong)) / (1 + .01 * d);
        const index = base + Math.floor(j / 4) * width * 4 + j % 4;
        field[index] = Math.max(field[index]!, Math.min(1, .5 + top, .5 + edge));
      }
    }
  }
}

export const CHERRY_SHADE = /* glsl */ `
vec2 soraCherrySample(int along, int across) {
  int row = 5 + (along % ${MARK_BUCKET}) * ${SAMPLES / 4} + across / 4;
  ivec2 p = ivec2(along / ${MARK_BUCKET}, row);
  float crown = texelFetch(soraRealCrossings, p, 0)[across % 4];
  float eaves = textureSize(soraRealCrossings, 0).y > ${5 + CHERRY_ROWS}
    ? texelFetch(soraRealCrossings, p + ivec2(0, ${CHERRY_ROWS}), 0)[across % 4] : 0.;
  return vec2(crown, eaves);
}
vec2 soraCherryShade(vec2 road, float halfRoad) {
  // The other routes and scenery without the grove have only five rows.
  if (textureSize(soraRealCrossings, 0).y <= 5) return vec2(0.);
  vec2 uv = vec2(clamp(road.y, 0., soraRealCrossingBuckets * ${MARK_BUCKET}. - 1.),
    clamp(.5 + .5 * road.x / max(.01, halfRoad), 0., 1.) * ${SAMPLES - 1}.);
  ivec2 lo = ivec2(floor(uv)), hi = ivec2(ceil(uv));
  return mix(mix(soraCherrySample(lo.x, lo.y), soraCherrySample(lo.x, hi.y), fract(uv.y)),
    mix(soraCherrySample(hi.x, lo.y), soraCherrySample(hi.x, hi.y), fract(uv.y)), fract(uv.x));
}
`;
