import { carPartBytes } from './car-part-bytes';
import * as THREE from 'three';
import { decodeModel } from '../period-city/baked-model';
import { addStreetReflections, enamelLight } from './car-enamel';
import { SORA_INLAY_GLSL } from './car-badge';
import { CAR_WATER_GLSL } from './car-water';

// The front plate uses two cross-head bolts. Retain the rolled frame,
// replace the rear registration seal with a second copy of the exposed
// fastener, then turn the whole assembly to face the road.
function frontMount(source: THREE.BufferGeometry) {
  const points = source.getAttribute('position'), index = source.getIndex()!;
  const remap: number[] = [], triangles: number[] = [], first = new Map<number, number>();
  function use(i: number, copy = false) {
    const key = copy ? i + points.count : i;
    if (!first.has(key)) { first.set(key,remap.length); remap.push(key); }
    triangles.push(first.get(key)!);
  }
  for (let i = 0; i < index.count; i += 3) {
    const face = [index.getX(i), index.getX(i+1), index.getX(i+2)];
    const bolt = (x: number) => face.every(j => Math.hypot(points.getX(j)-x,points.getY(j)-.048) < .017);
    if (bolt(.105)) continue;
    for (const j of face) use(j);
    if (bolt(-.105)) for (const j of face) use(j,true);
  }
  const result = new THREE.BufferGeometry();
  for (const [key, attr] of Object.entries(source.attributes)) {
    // Preserve the rear mount's packed colours and normals. The front
    // and rear frames then share one hardware draw on a pressed body.
    const ArrayType = attr.array.constructor as THREE.TypedArrayConstructor;
    const dst = new THREE.BufferAttribute(new ArrayType(remap.length * attr.itemSize),attr.itemSize,attr.normalized);
    remap.forEach((code,i) => {
      for (let j = 0; j < attr.itemSize; j++) dst.setComponent(i,j,attr.getComponent(code % points.count,j));
      if (key === 'position' && code >= points.count) dst.setX(i,dst.getX(i)+.21);
    });
    result.setAttribute(key,dst);
  }
  result.setIndex(triangles);
  return result.rotateY(Math.PI);
}

/** Blender exports from art/motor. The plate is in a local frame, so all five
 * pressed shells and the measured coupe can share one set of fasteners. */
class CarFittings {
  private readonly mounts = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
  private front?: THREE.BufferGeometry;
  readonly coupePlate: THREE.BufferGeometry;

  constructor(readonly plate: THREE.BufferGeometry, readonly tail: THREE.BufferGeometry) {
    // The detailed shell's plate leans forward on the recessed rear panel.
    this.coupePlate = plate.clone().rotateX(.158).translate(0, .648, -1.986);
  }

  onPlate(face: THREE.BufferGeometry) {
    let part = this.mounts.get(face);
    if (!part) {
      if (!face.boundingBox) face.computeBoundingBox();
      const centre = face.boundingBox!.getCenter(new THREE.Vector3());
      const hardware = centre.z > 0 ? (this.front ??= frontMount(this.plate)) : this.plate;
      part = hardware.clone().translate(centre.x, centre.y, centre.z);
      this.mounts.set(face, part);
    }
    return part;
  }
}

let fittings: CarFittings | undefined, loading: Promise<void> | undefined;
export const carFittings = () => fittings;

/** Fetch alongside the factory cars. The original trim is a complete fallback
 * on a stale offline install, and a later load can retry a transient failure. */
export function loadCarFittings(base: string) {
  return loading ??= Promise.all(['plate', 'tail'].map(async name => {
    return decodeModel(await carPartBytes(base, `motor/${name}.glb`));
  })).then(([plate, tail]) => { fittings = new CarFittings(plate!, tail!); }).catch(error => {
    loading = undefined;
    console.warn('Keeping the original rear fittings.', error);
  });
}

/** Enlarge the source's 288 mm rear plaque to the same 330 × 165 mm pressing
 * as the other cars. Keep the rake of the face and the front plate intact. */
export function sizeCoupePlate(geometry: THREE.BufferGeometry) {
  const p = geometry.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    if (p.getZ(i) >= 0) continue;
    p.setXYZ(i, p.getX(i) * .33 / .288, .648 + (p.getY(i) - .648) * 1.147, -1.983 + (p.getZ(i) + 1.983) * 1.147);
  }
}

// An exact half-float tag in the opaque pass, near but distinct from enamel.
// Prevents the broad plate and tail masks from recolouring the actual metal.
export const FITTING_ALPHA = .78125;
export const fittingsMaterial = () => new THREE.MeshStandardMaterial({ name: 'Rear fittings', vertexColors: true });
export const fittingsFinish = {
  key: 'rear-fittings-v3',
  compile(shader: THREE.WebGLProgramParametersWithUniforms) {
    shader.uniforms.fittingLight = enamelLight;
    shader.vertexShader = `attribute vec3 _finish;
      varying vec3 vFitting;
      varying vec2 pinPoint;
    ` + shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vFitting = _finish; pinPoint = position.xy;');
    addStreetReflections(shader);
    shader.fragmentShader = SORA_INLAY_GLSL + CAR_WATER_GLSL + `varying vec3 vFitting;
      varying vec2 pinPoint;
      uniform vec2 fittingLight;
    ` + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFitting.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFitting.x;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        #ifdef USE_MAP
          if (vMapUv.x > .1) soraInlay(.5 + (vMapUv - .5)*vec2(1.,-1.)/.75, -vViewPosition, normal, diffuseColor.rgb, roughnessFactor);
        #endif`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        if (fittingLight.x > 0.) {
          vec3 reflected = max(vec3(0.), outgoingLight * fittingLight.x);
          float peak = max(reflected.r, max(reflected.g, reflected.b));
          // Nickel catches the sky even in open shade. The small lamp glasses
          // carry their own warm light only when the field turns its lights on.
          vec3 fill = diffuseColor.rgb * (.18 + .23 * vFitting.x + vFitting.z * fittingLight.y);
          vec3 finish = reflected / (1. + 1.13 * peak) + fill;
          // The silencer, tow eye and turned lip of the outlet sit under
          // the bumper. The rolled steel catches a glint but sees very
          // little of the open sky that lights the plate and hatch.
          float shelter = 1. - smoothstep(.175,.389,pinPoint.y);
          finish *= 1. - shelter * mix(.73,.53,smoothstep(.12,1.1,peak));
          #ifdef USE_MAP
            // Only the fixed nose and tail pins use the wheel atlas. Their
            // nickel edge picks up the same passing fixtures as the panel.
            vec3 world = cameraPosition - vViewPosition * mat3(viewMatrix);
            vec3 n = normalize(normal * mat3(viewMatrix));
            vec3 ray = reflect(-normalize(vViewPosition * mat3(viewMatrix)),n);
            vec3 wrap;
            vec3 spot = streetLamps(world,ray,roughnessFactor,length(fwidth(ray)),n,wrap);
            float metal = vFitting.x;
            vec3 glint = spot * (.11 + .66*metal + .04*soraWet);
            finish += glint / (1. + 1.7*glint) + .41*wrap*diffuseColor.rgb;
            if (soraWet > .0) {
              float pixel = max(length(dFdx(vViewPosition)),length(dFdy(vViewPosition)));
              // Carry the panel's vertical drop field across the bezel.
              vec3 bead = coatBeads(pinPoint,pixel,soraWet*.76);
              finish = beadLight(finish,min(vec3(.56),wrap + glint + .12),bead,.56);
            }
          #endif
          gl_FragColor = vec4(finish / fittingLight.x, ${FITTING_ALPHA});
        }`);
  },
};
