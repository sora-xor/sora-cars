import * as THREE from 'three';
import miki from './miki.json';

/** Measurements of the editable forms in art/miki/Miki.blend. */
export const leafPanel = miki.panel;
export const cedarWaist = miki.waist;

/** A cut through the six buttresses. Interpolate between measured rings
 * along the grain and wrap the two samples meeting at the bark UV seam. */
export function stemWidth(angle: number, height: number): number {
  const { heights, rings } = miki;
  let j = 1;
  while (j < heights.length - 1 && height > heights[j]!) j++;
  const fraction = Math.min(1, Math.max(0, (height - heights[j-1]!) / (heights[j]! - heights[j-1]!)));
  const turn = angle / (2 * Math.PI), n = rings[0]!.length;
  const slot = (turn - Math.floor(turn)) * n, a = Math.floor(slot), b = (a + 1) % n;
  const lo = rings[j-1]!, hi = rings[j]!, lerp = THREE.MathUtils.lerp;
  return lerp(lerp(lo[a]!, lo[b]!, slot-a), lerp(hi[a]!, hi[b]!, slot-a), fraction) * .001;
}

export type Stem = { first: number; sides: number; rings: number; parent?: Stem; young?: boolean; pole?: number };

/**
 * A stem has two different normal directions. Thin twigs widen along
 * their true radius. Sun and lamp light should follow the surface of
 * the fluted bark instead. Build a smooth tangent frame for that second
 * job, including both sides of the UV seam. Deriving it from individual
 * triangles in the fragment shader put a visible crease on each edge.
 */
export function lightStems(geometry: THREE.BufferGeometry, stems: Stem[]) {
  const p = geometry.getAttribute('position'), radial = geometry.getAttribute('normal');
  const surface = new THREE.Int8BufferAttribute(new Int8Array(3*p.count), 3, true);
  const tangent = new THREE.Int8BufferAttribute(new Int8Array(4*p.count), 4, true);
  const u = new THREE.Vector3(), v = new THREE.Vector3(), scratch = new THREE.Vector3();
  const axis = new THREE.Vector3(), n = new THREE.Vector3();
  for (const { first, sides, rings, pole } of stems) {
    const stride = sides + 1;
    for (let j = 0; j < rings; j++) {
      const row = first + j*stride;
      for (let k = 0; k < sides; k++) {
        const i = row+k;
        axis.fromBufferAttribute(radial,i);
        u.fromBufferAttribute(p,row+(k+1)%sides).sub(scratch.fromBufferAttribute(p,row+(k+sides-1)%sides)).normalize();
        v.fromBufferAttribute(p,j+1 < rings ? i+stride : i).sub(scratch.fromBufferAttribute(p,j ? i-stride : i));
        n.crossVectors(u,v).normalize();
        // A tight inside bend can fold over on a short swollen fork.
        if (n.dot(axis) < .45) n.copy(axis);
        u.addScaledVector(n,-n.dot(u)).normalize();
        surface.setXYZ(i,n.x,n.y,n.z);
        tangent.setXYZW(i,u.x,u.y,u.z,1);
      }
      surface.copyAt(row+sides,surface,row);
      tangent.copyAt(row+sides,tangent,row);
    }
    if (pole !== undefined) {
      // A single growing tip has several copies for the grain seam.
      // Its normal follows the limb axis, even at a sharp final bend.
      n.fromBufferAttribute(radial,pole);
      u.fromBufferAttribute(radial,first+(rings-1)*stride);
      u.addScaledVector(n,-n.dot(u)).normalize();
      for (let i=pole;i<pole+sides/2;i++) {
        surface.setXYZ(i,n.x,n.y,n.z);
        tangent.setXYZW(i,u.x,u.y,u.z,1);
      }
    }
  }
  geometry.setAttribute('natureBarkNormal',surface);
  geometry.setAttribute('tangent',tangent);
}
