import * as THREE from 'three';
import { natureUniforms } from './nature-trees';

const projection = new THREE.Matrix4(), view = new THREE.Frustum(), bounds = new THREE.Sphere();

function columnLength(a: THREE.TypedArray, i: number): number {
  const x = a[i]!, y = a[i + 1]!, z = a[i + 2]!;
  return Math.sqrt(x*x + y*y + z*z);
}

/** Shoot instances are clustered on the same passing branches, which can
 * be wholly above or behind the driver. A colour draw only needs the run
 * through the last potentially visible tip. Keep every shadow caster. */
export function shootWindow(mesh: THREE.InstancedMesh) {
  const { position, haMotion, wakabaRoot } = mesh.geometry.attributes;
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < position.count; ++i) {
    x = Math.max(x, Math.abs(position.getX(i)));
    y = Math.max(y, Math.abs(position.getY(i)));
    z = Math.max(z, Math.abs(position.getZ(i)));
  }
  let full = 0;
  mesh.onBeforeRender = (_renderer, _scene, camera) => {
    mesh.count = full;
    if (!full || (camera as THREE.ArrayCamera).isArrayCamera) return;
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    view.setFromProjectionMatrix(projection, camera.coordinateSystem, camera.reversedDepth);
    const wind = Math.abs(natureUniforms.natureWind.value);
    const a = mesh.instanceMatrix.array;
    while (mesh.count > 0) {
      const i = mesh.count - 1, at = i * 16;
      const bend = Math.abs(haMotion.getW(i));
      // haBreeze in ha-material.ts. A spray's stretched root replaces
      // negative y, which never flutters. Bound all other tips at once.
      const height = wakabaRoot ? Math.max(y, Math.abs(wakabaRoot.getX(i))) : y;
      const flutter = wind * y * y * (.039 + .04 * bend);
      const j = haMotion.getY(i), k = haMotion.getZ(i);
      // Parent motion projects onto each of the three instance axes.
      // Each projection is at most the length of the original delta.
      const sway = 3 * .075 * (.62 + .28) * wind * bend * Math.sqrt(j*j + k*k);
      bounds.center.fromArray(a, at + 12);
      bounds.radius = x * columnLength(a, at) + height * columnLength(a, at + 4)
        + (z + flutter) * columnLength(a, at + 8) + sway + .025;
      if (view.intersectsSphere(bounds)) break;
      --mesh.count;
    }
  };
  mesh.onAfterRender = mesh.onBeforeShadow = () => { mesh.count = full; };
  return () => { full = mesh.count; };
}
