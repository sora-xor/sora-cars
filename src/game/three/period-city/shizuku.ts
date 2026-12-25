import * as THREE from 'three';
import { decodeModel } from './baked-model';

export async function loadOrbits(signal: AbortSignal) {
  const response = await fetch(import.meta.env.BASE_URL + 'assets/models/shizuku/orbits.glb', { signal });
  if (!response.ok) throw Error('orbits.glb: ' + response.status);
  return decodeModel(await response.arrayBuffer());
}

// The two tear surfaces share the lash instance. If the optional detail
// cannot be decoded, keep the original opening underneath and all the hair.
export async function wetEyes(signal: AbortSignal, load: typeof loadOrbits | null) {
  if (!load) return;
  let source: THREE.BufferGeometry | undefined;
  try {
    source = await load(signal);
    if (signal.aborted) return;
    const p = source.getAttribute('position'), n = source.getAttribute('normal');
    const tag = source.getAttribute('_finish'), index = source.index;
    if (!p || !index || !index.count || !p.count || p.count > 20000 ||
        [n, tag].some(a => !a || a.count !== p.count || a.itemSize < 3)) throw Error('Incomplete eye surface');
    for (let i = 0; i < index.count; i++) if (index.getX(i) >= p.count) throw Error('Invalid orbit index');
    // Copy the compact data before disposing the temporary loader geometry.
    const part = new THREE.BufferGeometry();
    const attribute = (name: string, width = 3) => {
      const attr = new THREE.BufferAttribute(new Float32Array(p.count * width), width);
      part.setAttribute(name, attr);
      return attr;
    };
    const point = attribute('position'), normal = attribute('normal'), color = attribute('color');
    const garment = attribute('garment', 4), pattern = attribute('pattern');
    for (let i = 0; i < p.count; i++) {
      point.setXYZ(i, p.getX(i), 1.578 + p.getY(i), p.getZ(i));
      normal.setXYZ(i, n.getX(i), n.getY(i), n.getZ(i));
      color.setXYZ(i, .29, .214, .171);
      // Negative finish selects articulated skin. Pack the local shadow
      // in the same six bits as the parent face. X stores dome height.
      garment.setXYZW(i, 0, -1 - Math.round(tag.getZ(i) * 63) * 262144, -8, 48);
      pattern.setXYZ(i, tag.getX(i), 0, tag.getY(i));
    }
    part.setIndex(new THREE.BufferAttribute(new Uint16Array(index.array), 1));
    return part;
  } catch (error) {
    if (!signal.aborted) console.warn('Keeping the original eye surface', error);
  } finally {
    source?.dispose();
  }
}
