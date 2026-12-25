import * as THREE from 'three';
import { bakedEnamel, decodeModel } from './baked-model';
import type { CityMeshBuilder } from './geometry';

async function loadStation(signal: AbortSignal) {
  const response = await fetch(`${import.meta.env.BASE_URL}assets/models/ibuki/ibuki.glb`, { signal });
  if (!response.ok) throw Error(`ibuki.glb: ${response.status}`);
  return decodeModel(await response.arrayBuffer());
}

/** Light the reveals from the opal shades and from the concourse below
 * the canopy. Distances are in the same local metres as art/ibuki/hall.py. */
function stationPaint(night: { value: number }) {
  const material = bakedEnamel(night);
  const base = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.name = 'Sakuragichō / bronze, glass and stone';
  material.customProgramCacheKey = () => key + '/ibuki';
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer);
    shader.vertexShader = 'varying vec3 stationNormal;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nstationNormal = normal;');
    shader.fragmentShader = 'varying vec3 stationNormal;\n' + shader.fragmentShader.replace('#include <lights_fragment_begin>', `
      #include <lights_fragment_begin>
      vec3 nHall = normalize(stationNormal);
      vec3 shade = vec3(sign(vHull.x)*8.64,clamp(vHull.y,5.72,8.52),.94) - vHull;
      float sideLight = (.13 + max(0.,dot(nHall,normalize(shade)))) / (1.+1.4*dot(shade,shade));
      vec3 ticket = vec3(clamp(vHull.x,-7.5,7.5),3.3,-1.3) - vHull;
      float counter = (.29 + max(0.,dot(nHall,normalize(ticket)))) / (1.+.72*dot(ticket,ticket));
      float clock = max(0.,1.-.29*length(vec3(vHull.x,vHull.y-12.4,vHull.z-1.6)));
      float bounceLight = 3.9*sideLight + 1.43*counter + .75*clock*clock;
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1.,.54,.23) * bounceLight
        * clamp(roadNight,0.,1.) * (1. - min(1.,vFinish.z));
    `);
  };
  return material;
}

/** One station in the chunk containing the quay's first turn. The base
 * building, luminous signs, station clock and counters work independently. */
export class Ibuki {
  readonly ready: Promise<void>;
  private readonly controller = new AbortController();
  private readonly paint: THREE.MeshStandardMaterial;
  private shape?: THREE.BufferGeometry;

  constructor(night: { value: number }, load = loadStation) {
    const { signal } = this.controller;
    this.paint = stationPaint(night);
    this.ready = load(signal).then(geometry => {
      if (signal.aborted) geometry.dispose();
      else this.shape = geometry;
    }, error => {
      if (!signal.aborted) console.warn('Could not load Sakuragichō station trim', error);
    });
  }

  attach(builder: CityMeshBuilder, group: THREE.Group): void {
    if (!this.shape) return;
    // Borrow the landmark's actual frame, including grade and bank offsets,
    // so there is no second copy of the placement formula to maintain.
    builder.stationModel = () => {
      if (!this.shape) return;
      const base = builder.world(new THREE.Vector3());
      const axis = builder.world(new THREE.Vector3(0, 0, 1)).sub(base);
      base.x -= builder.originX;
      base.z -= builder.originZ;
      const mesh = new THREE.InstancedMesh(this.shape, this.paint, 1);
      mesh.name = '桜木町駅 / Ibuki';
      mesh.castShadow = mesh.receiveShadow = mesh.userData.sharedGeometry = true;
      mesh.setMatrixAt(0, new THREE.Matrix4().makeRotationY(Math.atan2(axis.x, axis.z)).setPosition(base));
      group.add(mesh);
    };
  }

  dispose(): void {
    this.controller.abort();
    this.shape?.dispose();
    this.shape = undefined;
    this.paint.dispose();
  }
}
