import type { Texture } from 'three';

/**
 * The real picture's "late" layer: objects on three.js layer `REAL_LATE_LAYER` (and on no other layer) are drawn
 * AFTER the world's anti-aliasing and the reflections, at output resolution, depth-tested against the world and the
 * cars, before bloom and the tone map. Use it for things that move on their own (rain, spray): drawn there they never
 * ghost in temporal history and are never mirrored twice. Scene lights do not reach this layer: use unlit, emissive or
 * additive materials writing linear HDR radiance.
 */
export const REAL_LATE_LAYER = 4;

/** The finished surface under late lights. The main view binds it only
 * during drawLate, so mirrors and previews never read another view's road. */
export const lateSurface = {
  image: { value: null as Texture | null },
  active: { value: false },
};
