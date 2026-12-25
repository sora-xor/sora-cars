import * as THREE from 'three';

const shifted = new THREE.Box3(), offset = new THREE.Vector3();

/** Three r186 sets the program, uniforms and vertex bindings before its
 * instanced renderer tests for a zero count. Reject empty near/far draws
 * at the frustum test shared by the world, reflections and shadow maps.
 * Keep the original bounds, visibility and shader preparation untouched. */
export class FrontageInstances extends THREE.InstancedMesh {
  /** Rigid fittings only. The boxes follow the currently occupied slots,
   * unlike boundingSphere which must keep the entire streamed street. */
  slotBounds?: THREE.Box3[];

  intersectsFrustum(view: THREE.Frustum): boolean {
    if (!this.count || !view.intersectsObject(this)) return false;
    const boxes = this.slotBounds;
    if (!boxes || boxes.length < this.count) return true;
    const a = this.matrixWorld.elements;
    const translated = a[0] === 1 && a[5] === 1 && a[10] === 1 &&
      !a[1] && !a[2] && !a[4] && !a[6] && !a[8] && !a[9];
    if (translated) offset.setFromMatrixPosition(this.matrixWorld);
    for (let i=0; i<this.count; ++i) {
      shifted.copy(boxes[i]!);
      if (translated) shifted.translate(offset);
      else shifted.applyMatrix4(this.matrixWorld);
      if (view.intersectsBox(shifted)) return true;
    }
    return false;
  }
}

/** Distant printed fronts and signs exchange their indices with the
 * near models. A fully modelled row has no remaining cards. */
export class FrontageCards extends THREE.Mesh {
  intersectsFrustum(view: THREE.Frustum): boolean {
    return this.geometry.drawRange.count > 0 && view.intersectsObject(this);
  }
}
