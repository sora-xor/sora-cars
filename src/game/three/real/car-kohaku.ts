import type * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { decodeModel } from '../period-city/baked-model';
import { carPartBytes } from './car-part-bytes';

// The new pieces sit inside the existing lamp surround on the fixed rear
// panel. Merge once per tint so the whole cluster keeps its single draw.
let inserts: THREE.BufferGeometry | undefined, loading: Promise<void> | undefined;
const pairs = new WeakMap<THREE.BufferGeometry, { clear?: THREE.BufferGeometry; smoked?: THREE.BufferGeometry }>();

export function loadLampInserts(base: string) {
  return loading ??= carPartBytes(base, 'kohaku/inserts.glb').then(decodeModel).then(geometry => {
    // The local origin is near the face of the mould, retaining the depth
    // of the small prism cuts through mesh compression.
    inserts = geometry.translate(0, 0, -2);
  }).catch(error => {
    loading = undefined;
    console.warn('Keeping the original combination lamps.', error);
  });
}

export function rearLampCluster(surround: THREE.BufferGeometry, smoked: boolean): THREE.BufferGeometry {
  if (!inserts) return surround;
  const tint = smoked ? 'smoked' : 'clear';
  const pair = pairs.get(surround) ?? {};
  const cached = pair[tint];
  if (cached) return cached;
  const combined = mergeGeometries([surround, inserts]);
  if (!combined) return surround;
  if (smoked) {
    // Only the inner acrylic is behind the smoked lens. Leave the frame,
    // plate lighting and metal screws untouched. A .65 display tint is
    // roughly .42 in the linear colour used by the original lens material.
    const finish = combined.getAttribute('_finish'), color = combined.getAttribute('color');
    for (let i = surround.getAttribute('position').count; i < color.count; i++) {
      if (finish.getX(i) > .5) continue;
      color.setXYZ(i, .42 * color.getX(i), .42 * color.getY(i), .42 * color.getZ(i));
    }
  }
  pair[tint] = combined;
  pairs.set(surround, pair);
  return combined;
}
