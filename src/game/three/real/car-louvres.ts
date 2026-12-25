import type { BufferGeometry } from 'three';
import { decodeModel } from '../period-city/baked-model';
import { carPartBytes } from './car-part-bytes';

let louvres: BufferGeometry | undefined, loading: Promise<void> | undefined;

/** One cambered grille shared by the racing and garage Kakerus. The body
 * still has its painted pressings if this optional detail is unavailable. */
export function loadLouvres(base: string) {
  return loading ??= carPartBytes(base, 'akatsuki/louvres.glb').then(decodeModel).then(geometry => {
    // Restore the engine lid's longitudinal offset from the Blender bake.
    louvres = geometry.translate(0, 0, -1.2);
  }).catch(error => {
    loading = undefined;
    console.warn('Keeping the original engine lid.', error);
  });
}

export function engineGrille() { return louvres; }
