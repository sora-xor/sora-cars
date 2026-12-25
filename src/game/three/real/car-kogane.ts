import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { decodeModel } from '../period-city/baked-model';
import { carPartBytes } from './car-part-bytes';

let extractors: BufferGeometry | undefined, loading: Promise<void> | undefined;
const fitted = new WeakMap<BufferGeometry, BufferGeometry>();

export function loadExtractors(base: string) {
  return loading ??= carPartBytes(base, 'kogane/extractors.glb').then(decodeModel).then(pair => {
    // The modeller centred the pressings on the middle of the rear pillars.
    extractors = pair.translate(0, 0, -1.424);
  }).catch(error => {
    loading = undefined;
    console.warn('Keeping the plain rear pillars.', error);
  });
}

// Append after lens tinting. The louvre rails use the same mounting strip,
// and the coupe's hatch damage mask removes the inboard edge of each pillar.
export function withExtractors(fixed: BufferGeometry, detached: number, louvers: boolean): BufferGeometry {
  if (!extractors || louvers || (detached & (1 << 7))) return fixed;
  const existing = fitted.get(fixed);
  if (existing) return existing;
  const assembled = mergeGeometries([fixed, extractors]) ?? fixed;
  fitted.set(fixed, assembled);
  return assembled;
}
