import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { decodeModel } from '../period-city/baked-model';
import { CoupeNose } from './car-nose';
import { carPartBytes } from './car-part-bytes';

// The mounts and the original decal projection share the same centres.
// The front face spans an air gap between two slats in the grille.
export const hatchPin = new THREE.Vector3(-.421, .851, -1.953);
export const hatchNormal = new THREE.Vector3(-.03, .42, -.91);
export const grillePin = new THREE.Vector3(-.258, .473, 2.071);

// Both pieces are baked near the origin for submillimetre precision.
// Split the two disjoint sets of vertices before transforming them so
// each damage panel keeps its own bounding box.
function mount(source: THREE.BufferGeometry, grille: boolean) {
  const position = source.getAttribute('position');
  const used: number[] = [], local = new Int32Array(position.count).fill(-1);
  for (let i = 0; i < position.count; ++i) {
    if ((position.getX(i) > 0) === grille) local[i] = used.push(i) - 1;
  }
  const part = new THREE.BufferGeometry(), indices: number[] = [];
  for (const i of source.index!.array) if (local[i] >= 0) indices.push(local[i]);
  if (!indices.length || indices.length % 3) throw Error('Invalid SORA pin mounting');
  part.setIndex(indices);
  for (const [name, attribute] of Object.entries(source.attributes)) {
    if (!(attribute instanceof THREE.BufferAttribute)) throw Error('Expected separate pin attributes');
    const copy = new THREE.BufferAttribute(attribute.array.slice(0, used.length * attribute.itemSize),
      attribute.itemSize, attribute.normalized);
    used.forEach((v, i) => copy.copyAt(i, attribute, v));
    part.setAttribute(name, copy);
  }
  part.translate(grille ? -.052 : .052, 0, 0);
  if (!grille) part.applyMatrix4(new THREE.Matrix4().lookAt(hatchNormal, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
  const at = grille ? grillePin : hatchPin;
  return part.translate(at.x, at.y, at.z);
}

export class ClubPins {
  private readonly rear: THREE.BufferGeometry;
  private readonly front: THREE.BufferGeometry;
  private readonly spoilers = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
  private readonly grilles = new WeakMap<CoupeNose, CoupeNose>();

  constructor(source: THREE.BufferGeometry) {
    this.rear = mount(source, false);
    this.front = mount(source, true);
  }

  onHatch(hatch: THREE.BufferGeometry) {
    let combined = this.spoilers.get(hatch);
    if (!combined) {
      combined = mergeGeometries([hatch, this.rear]) ?? hatch;
      this.spoilers.set(hatch, combined);
    }
    return combined;
  }

  onNose(nose: CoupeNose) {
    let combined = this.grilles.get(nose);
    if (!combined) {
      const trim = mergeGeometries([nose.attached(0, false)!, this.front]);
      combined = trim ? new CoupeNose(trim) : nose;
      this.grilles.set(nose, combined);
    }
    return combined;
  }
}

let shared: Promise<ClubPins | undefined> | undefined;

export function loadClubPins(base: string) {
  return shared ??= carPartBytes(base, 'shichipo/badge.glb').then(decodeModel).then(geometry => {
    try { return new ClubPins(geometry); } finally { geometry.dispose(); }
  }).catch(error => {
    shared = undefined;
    console.warn('Keeping the original SORA roundels.', error);
    return undefined;
  });
}
