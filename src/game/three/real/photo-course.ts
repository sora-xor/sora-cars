import * as THREE from 'three';

/**
 * Midnight Circuit and Sakura Pass are lit and exposed as photographs. Their road, paving, timber and night fill drop
 * the race artwork's pigment and take their look from material and light. The other courses keep the finishes that were
 * tuned against their own paintings, so every surface asks this one shared uniform (0 painted, 1 photographed).
 */
export const photoCourse = { value: 0 };
let course = 0, strength = 1;

/** Once per course, before its first frame. */
export function setPhotoCourse(photographed: boolean): void { course = photographed ? 1 : 0; photoCourse.value = course * strength; }

/** The live switch behind `road.photographic`, for A/B on one page. */
export function setPhotoStrength(value: number): void {
  strength = THREE.MathUtils.clamp(Number.isFinite(value) ? value : 1, 0, 1);
  photoCourse.value = course * strength;
}
