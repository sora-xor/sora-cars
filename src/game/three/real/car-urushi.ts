import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { CarBuild } from '../../car-builds';
import { decodeModel } from '../period-city/baked-model';
import { loadCoupeTrim, type CoupeTrim } from './car-hatch';
import { engineGrille, loadLouvres } from './car-louvres';
import { carPartBytes } from './car-part-bytes';

// Each pressing in art/urushi is exported near its own origin to preserve
// the narrow reveal and prism cuts through compression. Restore the offset
// once per download. An old asset pack can still supply the original pieces.
function pressing(name: string, aft: number) {
  let pending: Promise<BufferGeometry | undefined> | undefined;
  return (base: string) => pending ??= carPartBytes(base, 'urushi/' + name + '.glb')
    .then(decodeModel).then(mesh => mesh.translate(0, 0, -aft)).catch(error => {
      pending = undefined;
      console.warn('Keeping the original trim in place of ' + name, error);
      return undefined;
    });
}

const reveal = pressing('reveal', 1.4);
const returns = pressing('returns', 1.4);
const carriers = pressing('carriers', 1.95);

// Fixed to different breakaway panels. Combine each with the hardware
// already drawn on that panel so the whole fleet shares the same buffers.
const assembled = new WeakMap<BufferGeometry, BufferGeometry>();
function fit(original: BufferGeometry | undefined, extra: BufferGeometry | undefined) {
  if (!original || !extra) return original;
  let fitted = assembled.get(original);
  if (!fitted) {
    fitted = mergeGeometries([original, extra]) ?? original;
    assembled.set(original, fitted);
  }
  return fitted;
}

export async function loadCoupeCoachwork(base: string, build?: CarBuild): Promise<CoupeTrim> {
  const [trim, seal] = await Promise.all([
    loadCoupeTrim(base, build), !build || build.spoiler === 'stock' ? reveal(base) : undefined,
  ]);
  return { hatch: fit(trim.hatch, seal), valance: trim.valance };
}

let cover: BufferGeometry | undefined, lights: BufferGeometry | undefined;
let smoked: BufferGeometry | undefined;

export async function loadKakeruTrim(base: string) {
  const [lid, frame] = await Promise.all([returns(base), carriers(base), loadLouvres(base)]);
  cover = fit(engineGrille(), lid);
  lights = frame;
}

export function engineCover() { return cover ?? engineGrille(); }

export function lampCarriers(tinted: boolean) {
  if (!lights || !tinted) return lights;
  if (!smoked) {
    smoked = lights.clone();
    const colour = smoked.getAttribute('color'), finish = smoked.getAttribute('_finish');
    for (let i = 0; i < colour.count; i++) {
      // Leave the clear plate illuminators below the lamp clusters alone.
      const glow = finish.getZ(i);
      if (glow > 0 && glow < 1) colour.setXYZ(i, .42 * colour.getX(i), .42 * colour.getY(i), .42 * colour.getZ(i));
    }
  }
  return smoked;
}
