import * as THREE from 'three';
import { ManagedTextureLoader } from '../asset-texture-loader';
import { isRealPicture } from '../graphics';
import { bakedEnamel, decodeModel } from './baked-model';
import type { CityMeshBuilder } from './geometry';

export const loadFront = (path: string) => async (signal: AbortSignal) => {
  const response = await fetch(import.meta.env.BASE_URL + 'assets/models/' + path, { signal });
  if (!response.ok) throw Error(path + ' returned ' + response.status);
  return decodeModel(await response.arrayBuffer());
};

export const loadPrint = (path: string) => (): Promise<THREE.Texture> =>
  new ManagedTextureLoader().loadAsync(import.meta.env.BASE_URL + 'assets/models/' + path);

/** The print UVs run up from the bottom of the image. Compute gradients
 * before the mask branch so the artwork can be filtered at grazing angles. */
export function printedEnamel(night: THREE.IUniform<number>, bill: THREE.Texture, name: string, lighting: string) {
  const paint = bakedEnamel(night);
  const base = paint.onBeforeCompile, key = paint.customProgramCacheKey();
  paint.name = name;
  bill.colorSpace = THREE.SRGBColorSpace;
  bill.flipY = true;
  bill.anisotropy = 4;
  paint.userData.warmTextures = [bill];
  paint.addEventListener('dispose', () => bill.dispose());
  paint.customProgramCacheKey = () => key + '/' + name;
  paint.onBeforeCompile = (shader, renderer) => {
    base.call(paint, shader, renderer);
    shader.uniforms.cityBill = { value: bill };
    shader.vertexShader = 'attribute vec3 _surface;\nvarying vec3 vBill;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vBill = _surface;');
    shader.fragmentShader = 'uniform sampler2D cityBill;\nvarying vec3 vBill;\n' + shader.fragmentShader
      .replace('#include <lights_physical_fragment>', `
        vec2 dxBill = dFdx(vBill.xy), dyBill = dFdy(vBill.xy);
        if (vBill.z > .5) {
          vec3 ink = textureGrad(cityBill, vBill.xy, dxBill, dyBill).rgb;
          diffuseColor.rgb *= ink;
          totalEmissiveRadiance *= ink;
        }
        ${lighting}
        #include <lights_physical_fragment>`);
  };
  return paint;
}

/** The route owns both geometry and ink. Load them together.
 * Each rebuilt chunk gets a fresh instance and shares those two assets. */
export class PrintedFront {
  readonly ready: Promise<void>;
  private readonly controller = new AbortController();
  // Undefined while loading, null when the original building must stand in.
  private model?: { shape: THREE.BufferGeometry; paint: THREE.MeshStandardMaterial } | null;
  private warmup?: THREE.InstancedMesh;

  constructor(private readonly name: string, load: ReturnType<typeof loadFront>, print: ReturnType<typeof loadPrint>,
    finish: (bill: THREE.Texture) => THREE.MeshStandardMaterial) {
    const { signal } = this.controller;
    this.ready = Promise.allSettled([load(signal), print()]).then(([mesh, bill]) => {
      this.model = null;
      if (!signal.aborted && mesh.status === 'fulfilled' && mesh.value.hasAttribute('_surface') && bill.status === 'fulfilled') {
        this.model = { shape: mesh.value, paint: finish(bill.value) };
        return;
      }
      if (mesh.status === 'fulfilled') mesh.value.dispose();
      if (bill.status === 'fulfilled') bill.value.dispose();
      if (!signal.aborted) console.warn('Keeping the original facade in place of ' + name,
        mesh.status === 'rejected' ? mesh.reason : bill.status === 'rejected' ? bill.reason : 'Missing print coordinates');
    });
  }

  /** Include the actual instanced program and its print in course preparation
   * even when this frontage lies outside the starting window. Hidden models
   * marked soraWarm are compiled and uploaded by the existing scene warm-up. */
  prepare(group: THREE.Group): boolean {
    if (this.model === undefined) return false;
    if (this.model && !this.warmup) {
      const mesh = this.warmup = new THREE.InstancedMesh(this.model.shape, this.model.paint, 1);
      mesh.name = this.name + ' (warm-up)';
      mesh.visible = false;
      mesh.castShadow = mesh.receiveShadow = mesh.userData.soraWarm = true;
      mesh.userData.warmSurface = true;
      group.add(mesh);
    }
    return true;
  }

  protected place(b: CityMeshBuilder, group: THREE.Group, x: number, y: number, z: number, yaw: number): boolean {
    if (!this.model || !isRealPicture()) return false;
    const { shape, paint } = this.model;
    const mesh = new THREE.InstancedMesh(shape, paint, 1);
    mesh.name = this.name;
    mesh.castShadow = mesh.receiveShadow = mesh.userData.sharedGeometry = true;
    mesh.setMatrixAt(0, new THREE.Matrix4().makeRotationY(yaw).setPosition(x - b.originX, y, z - b.originZ));
    group.add(mesh);
    b.triangles += (shape.index?.count ?? shape.attributes.position.count) / 3;
    b.frame(x, y, z, yaw);
    return true;
  }

  dispose(): void {
    this.controller.abort();
    this.warmup?.removeFromParent();
    this.warmup?.dispose();
    this.warmup = undefined;
    this.model?.shape.dispose();
    this.model?.paint.dispose();
    this.model = null;
  }
}
