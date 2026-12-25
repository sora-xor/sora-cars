import * as THREE from 'three';
import { bakedEnamel, decodeModel } from './baked-model';
import type { CityMeshBuilder } from './geometry';
import type { PeriodLot } from './layout';

/** The one canal corner with the full fourteen-bay ministry and a deep
 * forecourt. Both alignments of Harbor Run give this lot its own world frame. */
export function shippingHall(lot: PeriodLot): boolean {
  return lot.character === 'kannai' && lot.typology === 'ministry' && lot.row === 1 && lot.side === -1
    && lot.p > 300 && lot.p < 340 && Math.abs(lot.width - 41.66345) < .01
    && lot.storeys === 7 && lot.clearance > 10 && !lot.blockedForecourt;
}

async function loadHall(signal: AbortSignal) {
  const response = await fetch(`${import.meta.env.BASE_URL}assets/models/mikage/mikage.glb`, { signal });
  if (!response.ok) throw Error(`mikage.glb: ${response.status}`);
  return decodeModel(await response.arrayBuffer());
}

// Light from the opal columns, the glazed doors and the lamps facing
// the canal, in model metres. Keep shadow between each pair of sconces.
function hallMaterial(night: { value: number }) {
  const paint = bakedEnamel(night);
  const base = paint.onBeforeCompile, key = paint.customProgramCacheKey();
  paint.name = '海運会館 / carved granite and bronze';
  paint.customProgramCacheKey = () => key + '/mikage';
  paint.onBeforeCompile = (shader, renderer) => {
    base.call(paint, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', `
      #include <lights_fragment_begin>
      vec3 arcade = vec3(clamp(floor(vHull.x/1.9 + .5),-2.,2.) * 1.9, clamp(vHull.y,4.2,6.77), -2.77);
      vec3 canal = vec3(-21.62,clamp(vHull.y,3.5,8.39),clamp(floor((vHull.z-.8)/6.534 + .5),0.,3.)*6.534+.8);
      vec3 door = vec3(clamp(vHull.x,-3.66,3.66),2.25,-1.14);
      vec3 glow = vHull - arcade;
      vec3 pier = vHull - canal;
      vec3 entry = vHull - door;
      float wash = 1.1/(1.+2.6*dot(glow,glow)) + .97/(1.+1.75*dot(pier,pier)) + .89/(1.+.59*dot(entry,entry));
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1.,.55,.24) * wash * clamp(roadNight,0.,1.) * (1.-min(1.,vFinish.z));
    `);
  };
  return paint;
}

export class Mikage {
  readonly ready: Promise<void>;
  private readonly controller = new AbortController();
  private readonly paint: THREE.MeshStandardMaterial;
  private shape?: THREE.BufferGeometry;

  constructor(night: { value: number }, load = loadHall) {
    const { signal } = this.controller;
    this.paint = hallMaterial(night);
    this.ready = load(signal).then(geometry => {
      if (signal.aborted) geometry.dispose();
      else this.shape = geometry;
    }, error => {
      if (!signal.aborted) console.warn('Could not load shipping hall', error);
    });
  }

  attach(b: CityMeshBuilder, group: THREE.Group, lots: readonly PeriodLot[]): void {
    if (!this.shape) return;
    const lot = lots.find(shippingHall);
    if (!lot) return;
    const y = lot.base + lot.rise + .1;
    const mesh = new THREE.InstancedMesh(this.shape, this.paint, 1);
    mesh.name = '海運会館 / Mikage';
    mesh.castShadow = mesh.receiveShadow = mesh.userData.sharedGeometry = true;
    mesh.setMatrixAt(0, new THREE.Matrix4().makeRotationY(lot.yaw).setPosition(lot.x - b.originX, y, lot.z - b.originZ));
    group.add(mesh);
    b.triangles += (this.shape.index?.count ?? this.shape.attributes.position?.count ?? 0) / 3;
    b.frame(lot.x, y, lot.z, lot.yaw);
    b.wallLamp(0, 3.72, -.55, 2.25, lot.p);
    for (const x of [-4.91,4.91]) b.wallLamp(x, 3.26, -3.15, 1.65, lot.p);
    for (let j = 0; j < 4; j++) b.wallLamp(-21.31, 5.63, .8 + 6.534*j, 1.98, lot.p);
  }

  dispose(): void {
    this.controller.abort();
    this.shape?.dispose();
    this.shape = undefined;
    this.paint.dispose();
  }
}
