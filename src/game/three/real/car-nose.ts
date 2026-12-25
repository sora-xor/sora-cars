import { carPartBytes } from './car-part-bytes';
import * as THREE from 'three';
import { decodeModel } from '../period-city/baked-model';

// Replay bits 1, 2, 3 are the bumper and the two pop-ups. The rally bar
// bolts into the upper grille, replacing the strip around the indicators.
const bumper = 1 << 1, left = 1 << 2, right = 1 << 3;
const front = bumper | left | right;
const rallyBar = 1 << 4;

/** One draw per car. Only a rally conversion or panel damage needs a new
 * index. Each combination shares its index and the same baked vertex data. */
export class CoupeNose {
  private readonly views = new Map<number, THREE.BufferGeometry>();

  constructor(private readonly source: THREE.BufferGeometry) {
    if (!source.index) throw Error('Missing front fitting indices');
    this.views.set(front, source);
  }

  private view(mask: number, rally: boolean) {
    const key = mask | (rally && (mask & bumper) ? rallyBar : 0);
    if (!key) return undefined;
    const existing = this.views.get(key);
    if (existing) return existing;

    const p = this.source.getAttribute('position'), indices = this.source.index!.array;
    const subset: number[] = [];
    for (let i = 0; i < indices.length; i += 3) {
      const v = indices[i]!, y = p.getY(v);
      const part = y < .55 ? bumper : p.getX(v) > 0 ? left : right;
      if (!(key & part) || (rally && y > .38 && part === bumper)) continue;
      subset.push(v, indices[i + 1]!, indices[i + 2]!);
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, data] of Object.entries(this.source.attributes)) geometry.setAttribute(name, data);
    geometry.setIndex(subset);
    this.views.set(key, geometry);
    return geometry;
  }

  attached(detached: number, rally: boolean) { return this.view(front & ~detached, rally); }
  piece(bit: number, rally: boolean) { return this.view(front & (1 << bit), rally); }
}

async function request(base: string) {
  return new CoupeNose(await decodeModel(await carPartBytes(base, 'akari/nose.glb')));
}

let shared: Promise<CoupeNose | undefined> | undefined;
export function loadCoupeNose(base: string) {
  return shared ??= request(base).catch(error => {
    shared = undefined;
    console.warn('Keeping the stock headlamp and grille trim.', error);
    return undefined;
  });
}
