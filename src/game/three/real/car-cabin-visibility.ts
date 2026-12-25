import * as THREE from 'three';
import { CAR_DETAIL, detailIndex, detailLevels, levelForView } from '../detail-levels';

// In a longitudinal slice of the measured coupe the lowest exterior
// window projects to .728, .589 and .378 m at these slopes. Keep 40 mm
// clear of each cut. A segment joining two points below the same plane
// cannot cross the glass. Restrict this to the enclosed footwells and
// front seat bases, well away from the door holes and hatch fittings.
const cuts = [[.09,.685],[.18,.548],[.31,.338]] as const;
const cameraLocal = new THREE.Vector3(), inverse = new THREE.Matrix4();

function region(geometry: THREE.BufferGeometry) {
  const p = geometry.getAttribute('position');
  const hidden = new Uint8Array(p.count);
  for (let i = 0; i < p.count; ++i) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.abs(x) >= .57 || z <= -.63 || z >= .70 || y <= .22) continue;
    for (let k = 0; k < cuts.length; k++) {
      const [slope,limit] = cuts[k]!;
      if (y + slope*z < limit) hidden[i] |= 1 << k;
    }
  }
  return hidden;
}

class CabinSections {
  readonly variants = new Map<number, THREE.BufferGeometry>();
  constructor(readonly source: THREE.BufferGeometry) {
    // Prepare all angles and LODs together while loading the fleet. Each
    // car can select its own draw range in the same GPU index buffer.
    const bits = region(source), entries = detailIndex(source)!.array;
    const keep = new (entries.constructor as THREE.TypedArrayConstructor)(entries.length * cuts.length);
    let n = 0;
    for (const {start,count} of detailLevels(source)!) {
      for (let k = 0; k < cuts.length; k++) {
        const first = n, mask = 1 << k;
        for (let i = start; i < start + count; i += 3) {
          const a = entries[i]!, b = entries[i+1]!, c = entries[i+2]!;
          if (bits[a]! & bits[b]! & bits[c]! & mask) continue;
          keep[n++] = a; keep[n++] = b; keep[n++] = c;
        }
        if (n-first >= count * .96) { n = first; continue; }
        const g = new THREE.BufferGeometry();
        for (const [name,attr] of Object.entries(source.attributes)) g.setAttribute(name,attr);
        g.boundingBox = source.boundingBox;
        g.boundingSphere = source.boundingSphere;
        g.setDrawRange(first,n-first);
        this.variants.set(start * cuts.length + k,g);
      }
    }
    const index = new THREE.BufferAttribute(keep.slice(0,n),1);
    for (const g of this.variants.values()) g.setIndex(index);
  }

  visible(start: number, count: number, cut: number) {
    // Keep the first source draw that installs an outstanding packed index.
    if (start + count > this.source.index!.count) return;
    return this.variants.get(start * cuts.length + cut);
  }

  dispose() {
    for (const variant of this.variants.values()) {
      // The shared vertex buffers belong to the coupe template.
      variant.attributes = {};
      variant.dispose();
    }
  }
}

interface CabinPart {
  mesh: THREE.Mesh;
  car: THREE.Object3D;
  opacity: {value:number};
  sections: CabinSections;
}

/** A fixed set of shared index buffers for the ordinary selected LOD.
 * Cockpit views, open cars, fade-throughs and high angles use the full
 * selected range. No changes to the source mesh's draw ranges or UVs. */
export class CabinVisibility {
  private readonly sections = new Map<THREE.BufferGeometry,CabinSections>();
  private readonly parts: CabinPart[] = [];
  private readonly active: CabinPart[] = [];

  add(mesh: THREE.Mesh, car: THREE.Object3D, opacity: {value:number}) {
    const g = mesh.geometry;
    if (!g.index || g.groups.length || !detailLevels(g)) return;
    let sections = this.sections.get(g);
    if (!sections) this.sections.set(g, sections = new CabinSections(g));
    this.parts.push({mesh,car,opacity,sections});
  }

  select(camera: THREE.PerspectiveCamera, height: number) {
    if (CAR_DETAIL.value <= 0) return;
    for (const part of this.parts) {
      const {mesh,car,opacity,sections} = part;
      if (!car.visible || !mesh.visible || car.userData.detached || opacity.value !== 1 ||
        mesh.geometry !== sections.source || Array.isArray(mesh.material)) continue;
      const p = cameraLocal.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
      if (p.z > -3 || p.y < .75 || Math.abs(p.x) > -.55*p.z) continue;
      for (let k = 0; k < cuts.length; k++) {
        const [slope,limit] = cuts[k]!;
        if (p.y + slope*p.z >= limit) continue;
        const level = levelForView(detailLevels(mesh.geometry)!,mesh,camera,height);
        const selected = sections.visible(level.start,level.count,k);
        if (selected) {
          mesh.geometry = selected;
          this.active.push(part);
        }
        break;
      }
    }
  }

  restore() {
    for (const {mesh,sections} of this.active) mesh.geometry = sections.source;
    this.active.length = 0;
  }

  dispose() {
    this.restore();
    for (const sections of this.sections.values()) sections.dispose();
    this.sections.clear();
    this.parts.length = 0;
  }
}
