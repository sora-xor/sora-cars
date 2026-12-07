import type * as THREE from 'three';

/**
 * Round 26 (Codex review #5): a count of the period city's scene changes. It rises by one for every object attached to
 * or detached from the city's group (period-city/index.ts): a chunk built whole or streamed in, a chunk evicted, the sky,
 * skyline and people on a course change. A pass that caches a plan of the scene's objects (the real picture's car layer,
 * real/car-layer.ts, whose hide plan descends into the city's group for its pixel-art people) compares it with the count
 * it planned at to know a chunk has come or gone since. Showing or hiding a chunk's objects changes nothing here.
 */
export const periodCityAttachments = { value: 0 };

/** Count every child attached to or detached from `group` (the city's own group; its constructor calls this). */
export function countAttachments(group: THREE.Object3D): void {
  const changed = () => { periodCityAttachments.value++; };
  group.addEventListener('childadded', changed); group.addEventListener('childremoved', changed);
}
