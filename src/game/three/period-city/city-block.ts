import * as THREE from 'three';

/** Stations with moving trains and the ropeway use the normal scene walk.
 * In a fixed street block all the motion is in the instance attributes,
 * materials and shaders. The meshes themselves stay in the block frame. */
export class CityBlock extends THREE.Group {
  private frame?: THREE.Matrix4;
  private dirty = true;

  holdPlacements() {
    this.frame = this.matrixWorld.clone();
    const changed = () => { this.dirty = true; };
    this.addEventListener('childadded', changed);
    this.addEventListener('childremoved', changed);
  }

  override updateMatrixWorld(force?: boolean) {
    if (!this.frame) return super.updateMatrixWorld(force);
    // RaceWorld updates the city's parent with force on every frame.
    // Recompute the origin first, including a possible parent transform.
    if (force) this.matrixWorldNeedsUpdate = true;
    this.updateWorldMatrix(false, false);
    if (!this.dirty && this.frame.equals(this.matrixWorld)) return;
    this.dirty = false;
    this.frame.copy(this.matrixWorld);
    for (const child of this.children) child.updateMatrixWorld(true);
  }
}
