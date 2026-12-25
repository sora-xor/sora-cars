import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';

// With +Z forward, a transfer on the bonnet reads from the nose and the
// roof reads from the chase camera. Bake both directions into the UVs so
// the garage, reflections and detached panels all sample the same artwork.
export const BONNET_FACING = new THREE.Euler(-Math.PI / 2, 0, 0);
export const ROOF_FACING = new THREE.Euler(-Math.PI / 2, Math.PI, 0, 'YXZ');

/** Project onto a surface already baked into car space. Retain source triangle order for Three's clipper. */
export function projectCarDecal(surface: THREE.BufferGeometry, at: THREE.Vector3, rotation: THREE.Euler, size: THREE.Vector3): THREE.BufferGeometry {
  const projector = new THREE.Matrix4().makeRotationFromEuler(rotation).setPosition(at);
  // The enclosing box is a conservative rejection test. A nanometre of slack keeps triangles
  // on a rotated projector plane in the clipper despite roundoff in the inverse transform.
  const bounds = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(), size).applyMatrix4(projector).expandByScalar(1e-9);
  const position = surface.getAttribute('position'), normal = surface.getAttribute('normal');
  const candidates = new THREE.BufferGeometry();
  candidates.setAttribute('position', position);
  if (normal) candidates.setAttribute('normal', normal);
  const triangles: number[] = [];
  if (!surface.boundingBox || bounds.intersectsBox(surface.boundingBox)) {
    const outside = new Uint8Array(position.count);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
      outside[i] = (x < bounds.min.x ? 1 : x > bounds.max.x ? 2 : 0)
        | (y < bounds.min.y ? 4 : y > bounds.max.y ? 8 : 0)
        | (z < bounds.min.z ? 16 : z > bounds.max.z ? 32 : 0);
    }
    const indices = surface.index, count = indices?.count ?? position.count;
    for (let i = 0; i < count; i += 3) {
      const a = indices ? indices.getX(i) : i, b = indices ? indices.getX(i + 1) : i + 1, c = indices ? indices.getX(i + 2) : i + 2;
      // All three vertices beyond the same plane puts the entire triangle outside.
      if ((outside[a]! & outside[b]! & outside[c]!) === 0) triangles.push(a, b, c);
    }
  }
  candidates.setIndex(triangles);
  return new DecalGeometry(new THREE.Mesh(candidates, []), at, rotation, size);
}
