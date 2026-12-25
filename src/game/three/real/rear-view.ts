import * as THREE from 'three';
import { realQualityRung } from './scale';
import { REAL_LATE_LAYER } from './late';
import type { RealFrame } from './frame';

// One wide negative-Z view covers both kerbs. Slopes at unit depth are
// convenient for the mirrors, which sit at different angles on each car.
const HEIGHT = 224, WIDTH = 512, Y = .36, X = Y * WIDTH / HEIGHT;
export const rearUniforms = {
  soraRearImage: { value: null as THREE.Texture | null },
  soraRearMount: { value: new THREE.Vector4() },
};

export const REAR_GLSL = /* glsl */ `
  uniform sampler2D soraRearImage;
  uniform vec4 soraRearMount;
  vec2 rearUV(vec2 slope) {
    return .5 + .5 * slope / vec2(${X}, ${Y});
  }
`;

interface Insert { mesh: THREE.Mesh; box: THREE.Box3 }

/** The coupe's two mirrors can share one geometry. A bounding sphere around
 * both would always cross the view, including on narrow portrait screens. */
function inserts(group: THREE.Object3D) {
  const result: Insert[] = [];
  group.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    // Also test the small silvered panel of the coupe's interior. Its
    // wing mirrors can be out of frame in a turn or lost in a collision.
    if (object.name === 'Detailed coupe Interior') {
      result.push({ mesh: object, box: new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(.0005, 1.126, .1755), new THREE.Vector3(.192, .064, .048)) });
    }
    // A breakable body switches to grouped draws after its first dent.
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (!materials.some(material => material.name === 'Mirror')) return;
    const positions = object.geometry.getAttribute('position');
    const left = new THREE.Box3(), right = new THREE.Box3(), p = new THREE.Vector3();
    for (let i = 0; i < positions.count; ++i) {
      p.fromBufferAttribute(positions, i);
      (p.x > 0 ? left : right).expandByPoint(p);
    }
    for (const box of [left, right]) if (!box.isEmpty()) result.push({ mesh: object, box });
  });
  return result;
}

export class RearView {
  private readonly camera = new THREE.PerspectiveCamera(2 * THREE.MathUtils.radToDeg(Math.atan(Y)), WIDTH / HEIGHT, .24, 80);
  private readonly panels = new WeakMap<THREE.Object3D, Insert[]>();
  private readonly frustum = new THREE.Frustum();
  private readonly clip = new THREE.Matrix4();
  private readonly local = new THREE.Matrix4();
  private target?: THREE.WebGLRenderTarget;
  private last = -Infinity;
  private owner = -1;

  constructor() {
    // Lamp coronas, wet tracks and the tyres' mist are already placed
    // around the driver. Depth-test them here too, in the same scene draw.
    this.camera.layers.enable(REAL_LATE_LAYER);
  }

  private visible(group: THREE.Object3D, camera: THREE.Camera): boolean {
    let panels = this.panels.get(group);
    if (!panels) this.panels.set(group, panels = inserts(group));
    this.clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    for (const { mesh, box } of panels) {
      if (Array.isArray(mesh.material) && mesh.geometry.groups.length === 0) continue;
      let parent: THREE.Object3D | null = mesh;
      while (parent && parent !== group && parent.visible) parent = parent.parent;
      if (parent !== group) continue;
      this.frustum.setFromProjectionMatrix(this.local.multiplyMatrices(this.clip, mesh.matrixWorld));
      if (this.frustum.intersectsBox(box)) return true;
    }
    return false;
  }

  prepare(frame: RealFrame, seconds: number, draw: (camera: THREE.PerspectiveCamera,
    target: THREE.WebGLRenderTarget, car: THREE.Object3D) => void): THREE.Texture | null {
    const car = frame.cars[frame.playerSlot];
    if (!car?.visible || !frame.camera || frame.view !== 'cockpit' || !this.visible(car, frame.camera)) {
      this.owner = -1;
      return null;
    }
    // Run on the race clock so a pause costs nothing. Cut and rewind refresh
    // immediately. Only count completed captures, never a partially drawn one.
    const delta = seconds - this.last;
    const economy = realQualityRung.current.scale <= .7;
    const interval = economy ? 1 / 20 : 1 / 30;
    if (this.target && !frame.reset && this.owner === car.id && delta >= 0 && delta < interval - 1e-6) {
      return this.target.texture;
    }
    if (!this.target) {
      this.target = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, {
        type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true,
      });
      this.target.texture.name = 'SORA rear glass';
      this.target.texture.colorSpace = THREE.LinearSRGBColorSpace;
    }
    const scale = economy ? .625 : 1;
    this.target.setSize(WIDTH * scale, HEIGHT * scale);
    // The wet tracks converge on the driver's eye. A second origin
    // offsets the glints from the bulbs as other cars pull alongside.
    const camera = this.camera;
    camera.position.copy(frame.camera.position);
    camera.quaternion.setFromRotationMatrix(car.matrixWorld);
    camera.updateMatrixWorld(true);
    this.owner = -1;
    draw(camera, this.target, car);
    this.last = seconds;
    this.owner = car.id;
    return this.target.texture;
  }

  invalidate() { this.owner = -1; }
  dispose() { this.target?.dispose(); this.target = undefined; this.invalidate(); }
}
