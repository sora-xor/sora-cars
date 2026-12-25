import * as THREE from 'three';
import { REAL_BRIDGE_GUIDE } from '../real/city';
import { bakedEnamel, decodeModel } from './baked-model';
import type { CityMeshBuilder } from './geometry';
import { poseAt, type PeriodCityLayout } from './layout';
import { printSlice, signPrint } from './signs';

// The centre assembly fits between the landings. Leave narrower crossings
// and the delivery route without destination plates on their original kit.
const HALF_SPAN = 6.95;
export function hasBridgeGuides(layout: PeriodCityLayout) {
  return layout.street.guides.length > 0 && layout.street.footbridges.some(p =>
    poseAt(layout.course, p).width + 3.2 >= HALF_SPAN);
}

async function loadBridge(signal: AbortSignal) {
  const response = await fetch(`${import.meta.env.BASE_URL}assets/models/akatsuki/akatsuki.glb`, { signal });
  if (!response.ok) throw Error(`akatsuki.glb: ${response.status}`);
  return decodeModel(await response.arrayBuffer());
}

// All coordinates are in the bridge's local frame. The green lenses stay
// live in daylight. The opal diffusers follow the city lighting instead.
function bridgePaint(night: { value: number }) {
  const material = bakedEnamel(night);
  const base = material.onBeforeCompile, key = material.customProgramCacheKey();
  material.name = 'Akatsuki / enamel, pressed steel and glass';
  material.customProgramCacheKey = () => key + '/akatsuki';
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_begin>', `
      #include <lights_fragment_begin>
      vec3 bridge = vec3(abs(vHull.x), vHull.yz);
      vec3 signalOffset = vec3(abs(vHull.x - .487) - 5.57, vHull.y - 5.88, vHull.z + 2.017);
      vec3 shadeOffset = bridge - vec3(6.49, 8.72, -.455);
      vec3 battenOffset = bridge - vec3(clamp(bridge.x, .2, 4.16), 6.564, -1.94);
      float hoodWash = .73/(1. + 93.*dot(signalOffset,signalOffset));
      float railWash = 1.25/(1. + 2.*dot(shadeOffset,shadeOffset));
      float guideWash = .85/(1. + 4.*dot(battenOffset,battenOffset));
      float signalGlass = 1. - smoothstep(.16,.20,length(signalOffset));
      if (vFinish.z > .8) {
        totalEmissiveRadiance = diffuseColor.rgb * vFinish.z * mix(.06 + .94*dusk, 1., signalGlass);
      } else {
        totalEmissiveRadiance += diffuseColor.rgb * (vec3(.12,1.,.77)*hoodWash +
          dusk * (vec3(1.,.64,.33)*railWash + vec3(.74,.9,1.)*guideWash));
      }
    `);
  };
  return material;
}

/** The street builder still owns the structure and follows the actual road
 * curvature for each staircase. The decoded frame replaces only the plates. */
export class Akatsuki {
  readonly ready: Promise<void>;
  private readonly controller = new AbortController();
  private readonly paint: THREE.MeshStandardMaterial;
  private shape?: THREE.BufferGeometry;

  constructor(night: { value: number }, load = loadBridge) {
    this.paint = bridgePaint(night);
    const { signal } = this.controller;
    this.ready = load(signal).then(shape => {
      if (signal.aborted) shape.dispose();
      else this.shape = shape;
    }, error => {
      if (!signal.aborted) console.warn('Keeping the original footbridge signs.', error);
    });
  }

  attach(b: CityMeshBuilder, group: THREE.Group) {
    const shape = this.shape;
    if (!shape) return;
    b.bridgeModel = (span, p, place) => {
      if (span < HALF_SPAN || this.controller.signal.aborted) return false;
      const origin = b.world(new THREE.Vector3());
      const axis = b.world(new THREE.Vector3(0, 0, 1)).sub(origin);
      origin.x -= b.originX;
      origin.z -= b.originZ;
      const mesh = new THREE.InstancedMesh(shape, this.paint, 1);
      mesh.name = '横断歩道橋 / Akatsuki';
      mesh.castShadow = mesh.receiveShadow = mesh.userData.sharedGeometry = true;
      mesh.setMatrixAt(0, new THREE.Matrix4().makeRotationY(Math.atan2(axis.x, axis.z)).setPosition(origin));
      group.add(mesh);
      b.triangles += (shape.index?.count ?? shape.attributes.position.count) / 3;

      // Two independent atlas rows, Japanese above English. Leave a gap
      // around each row for the metal surround and the seal on the backing.
      const atlas = signPrint('guide', place), inset = (atlas[2] - atlas[0]) * .035;
      const print = b.print, colour = b.colour.clone();
      b.colour.setRGB(...REAL_BRIDGE_GUIDE);
      for (const s of [1, -1]) {
        const x = s * 2.19;
        const row = s > 0 ? printSlice(atlas, .503, .936) : printSlice(atlas, .066, .497);
        b.print = [row[0] + inset, row[1], row[2] - inset, row[3]];
        b.front('sign', x - 2.088, x + 2.088, 5.219, 6.395, -1.646);
        b.wallLamp(s * 6.49, 8.72, -.455, 2.1, p);
        b.beacon(s * 6.49, 8.72, -.455, 3.8, 2.2, .91, .51);
        b.beacon(s * 5.57 + .487, 5.88, -2.037, .14, 2.92, 1.94, .27);
      }
      b.print = print;
      b.colour.copy(colour);
      return true;
    };
  }

  dispose(): void {
    this.controller.abort();
    this.shape?.dispose();
    this.shape = undefined;
    this.paint.dispose();
  }
}
