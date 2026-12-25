import { Matrix4, Object3D, type Scene } from 'three';

const identity = new Matrix4();
const standard = Object3D.prototype;

/**
 * Forced world update for a placed branch. Most car panels, instruments and
 * street meshes are already modelled in their parent's coordinates. Copying
 * the parent there avoids a quaternion composition and a 4x4 multiplication.
 * Check the live transform each frame so a wheel, a moving driver or a newly
 * fitted part can start or stop moving without rebuilding a traversal plan.
 */
function place(object: Object3D, parent: Object3D, parentAtOrigin: boolean): void {
  // Keep Three's own walk for cameras, skinned meshes, streamed city blocks,
  // manual world transforms and temporary children in auxiliary passes.
  if (object.parent !== parent || object.updateMatrixWorld !== standard.updateMatrixWorld ||
      object.updateMatrix !== standard.updateMatrix || !object.matrixWorldAutoUpdate) {
    object.updateMatrixWorld(true);
    return;
  }
  const { position: p, quaternion: q, scale: s, matrix, matrixWorld, children } = object;
  const aligned = object.matrixAutoUpdate && p.x === 0 && p.y === 0 && p.z === 0 &&
    q.x === 0 && q.y === 0 && q.z === 0 && q.w === 1 && s.x === 1 && s.y === 1 && s.z === 1;
  if (aligned) {
    matrix.identity();
    matrixWorld.copy(parent.matrixWorld);
  } else {
    if (object.matrixAutoUpdate) object.updateMatrix();
    if (parentAtOrigin) matrixWorld.copy(matrix);
    else matrixWorld.multiplyMatrices(parent.matrixWorld, matrix);
  }
  object.matrixWorldNeedsUpdate = false;
  for (let i = 0; i < children.length; i++) place(children[i]!, object, aligned && parentAtOrigin);
}

export function updateRaceMatrices(scene: Scene, rigid: WeakMap<Object3D, Matrix4>,
  batches: WeakSet<Object3D>, rigidBatches: boolean): void {
  scene.matrixWorldNeedsUpdate = true;
  scene.updateWorldMatrix(false, false);
  const atOrigin = identity.equals(scene.matrixWorld);
  for (const root of scene.children) {
    const previous = rigid.get(root);
    if (!previous) {
      place(root, scene, atOrigin);
      continue;
    }
    if (!rigidBatches && batches.has(root)) {
      root.updateMatrixWorld(true);
      continue;
    }
    // Only fixed scenery is pooled this way. Keep the last applied frame
    // until the root returns, then refresh all its LODs before culling.
    if (!root.visible && !batches.has(root)) continue;
    root.matrixWorldNeedsUpdate = true;
    root.updateWorldMatrix(false, false);
    if (previous.equals(root.matrixWorld)) continue;
    for (const child of root.children) child.updateMatrixWorld(true);
    previous.copy(root.matrixWorld);
  }
}
