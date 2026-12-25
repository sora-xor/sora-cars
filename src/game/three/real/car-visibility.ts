import * as THREE from 'three';
import { CAR_DETAIL } from '../detail-levels';
import { distantCoupeTyre } from '../period-cars/radial';
import { runningGear } from './car-running-gear';

// Project in the car camera, independently of the resolution of the street.
// These dimensions are those of the visible detail, not the much larger
// bounding spheres of the seatbelt mesh, skinned body, brake carrier etc.
type Wheel = { steering: THREE.Object3D; metal: THREE.Mesh[]; brakes: THREE.Mesh[] };

function conceal(object: THREE.Object3D, hidden: THREE.Object3D[]) {
  if (object.visible) { object.visible = false; hidden.push(object); }
}

const local = new THREE.Vector3(), inverse = new THREE.Matrix4();
const hub = new THREE.Vector3(), axis = new THREE.Vector3(), view = new THREE.Vector3();

// One-sided lenses on the pressed shells. Cache actual triangle planes,
// including the wraparound faces of the indicators. In a grazing view,
// keep the whole cover if even one triangle could face the camera.
const lensPlanes = new WeakMap<THREE.BufferGeometry,Float64Array>();
function lensFaces(g: THREE.BufferGeometry) {
  const cached = lensPlanes.get(g);
  if (cached) return cached;
  const p = g.getAttribute('position'), index = g.index;
  const planes = new Float64Array((index?.count ?? p.count) * 4 / 3);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let k = 0, i = 0; k < planes.length; k+=4, i+=3) {
    a.fromBufferAttribute(p,index?.getX(i) ?? i);
    b.fromBufferAttribute(p,index?.getX(i+1) ?? i+1);
    c.fromBufferAttribute(p,index?.getX(i+2) ?? i+2);
    b.sub(a).cross(c.sub(a)).normalize();
    b.toArray(planes,k);
    // A repeated vertex at the centre of the lens fan has zero area.
    planes[k+3] = b.lengthSq() === 0 ? Infinity : a.dot(b)-.02;
  }
  lensPlanes.set(g,planes);
  return planes;
}

function entirelyBackfacing(planes: Float64Array, eye: THREE.Vector3) {
  for (let k = 0; k < planes.length; k+=4) {
    if (planes[k]!*eye.x + planes[k+1]!*eye.y + planes[k+2]!*eye.z >= planes[k+3]!) return false;
  }
  return true;
}

/** Built with the car layer's scene plan. Swap only per-instance mesh
 * references, restoring them before shadows, mirrors or inspection views. */
export class CarVisibility {
  private readonly wheels: Wheel[] = [];
  private readonly tyres: { mesh: THREE.Mesh; original: THREE.BufferGeometry }[] = [];
  private readonly belts: THREE.Mesh[] = [];
  private readonly nose: THREE.Mesh[] = [];
  private readonly tail: THREE.Mesh[] = [];
  private readonly covers: {mesh: THREE.Mesh; geometry: THREE.BufferGeometry; planes: Float64Array}[] = [];
  private readonly controls: THREE.Mesh[] = [];
  private readonly shoes: THREE.Mesh[] = [];
  private readonly eyes: THREE.Mesh[] = [];
  private readonly driver?: THREE.Object3D;
  private readonly gear: ReturnType<typeof runningGear>;
  private readonly interior: THREE.Mesh[] = [];

  constructor(readonly car: THREE.Object3D) {
    this.driver = car.getObjectByName('DetailedSeatedDriver');
    this.gear = runningGear(car);
    for (const steering of car.children) {
      if (!/^Wheel(Front|Rear)[LR]$/.test(steering.name)) continue;
      const wheel: Wheel = { steering, metal: [], brakes: [] };
      steering.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        if (/^(Brake_Disc|BrakeCaliper)$/.test(object.material.name)) wheel.brakes.push(object);
        else if (object.material.name !== 'TireMaterial') wheel.metal.push(object);
        else if (object.geometry.hasAttribute('_finish') && object.geometry.hasAttribute('color')) {
          this.tyres.push({ mesh: object, original: object.geometry });
        }
      });
      this.wheels.push(wheel);
    }
    car.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      const name = (Array.isArray(object.material) ? object.material[0] : object.material)?.name ?? '';
      if (object.userData.part !== undefined && / (head|amber|tail|reverse)$/.test(object.name) &&
        /^(Indicator|LampCovers|Reverse)$/.test(name) && object.material.side === THREE.FrontSide) {
        this.covers.push({mesh:object,geometry:object.geometry,planes:lensFaces(object.geometry)});
      }
      // Three's LOD updates the visibility of its children during traversal.
      // Never interfere with its level selection.
      if (name === 'Seatbelt') this.belts.push(object);
      else if (/^Interior(Plastic2?)?$/.test(name)) this.interior.push(object);
      else if (name === 'SteeringWheel' || object.name === 'SORA instrument panel') this.controls.push(object);
      else if (name.startsWith('GenericDriver.shoes')) this.shoes.push(object);
      else if (/^GenericDriver\.(eyebrow|eyelashes|high-poly)/.test(name)) this.eyes.push(object);
      else if (name === 'Trueno' || object.name === 'Headlamp retainers and grille'
          || object.userData.headlampLens || object.userData.shadowKey?.startsWith('-1:false:true:Reflector')) this.nose.push(object);
      else if (/^(Rear plate frame|Rear lamp surrounds|Exhaust sleeve)$/.test(object.name)
          || name === 'TailightFrame') this.tail.push(object);
    });
  }

  hide(camera: THREE.PerspectiveCamera, focalPixels: number, cells: number, hidden: THREE.Object3D[]) {
    const car = this.car;
    if (!car.visible || !this.wheels.length || car.userData.detached || car.userData.chaseOpacity < 1) return;
    local.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse.copy(car.matrixWorld).invert());
    const depth = -view.setFromMatrixPosition(car.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z;
    // Use the near side of the cabin so a tight, off-centre framing retains
    // detail. Keep everything in the cockpit and on a close tracking shot.
    const pixel = Math.max(0, depth - 1.25) / focalPixels;
    const limit = pixel * cells;
    const behind = local.z < -2.5 && -local.z > 1.7 * Math.abs(local.x);
    const ahead = local.z > 2.5 && local.z > 1.7 * Math.abs(local.x);
    const low = local.y < .76;
    if (local.lengthSq() < 2.5 * 2.5) return;
    for (const {mesh,geometry,planes} of this.covers) {
      if (!mesh.visible || mesh.geometry !== geometry || Array.isArray(mesh.material) || mesh.material.side !== THREE.FrontSide) continue;
      view.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(inverse.copy(mesh.matrixWorld).invert());
      if (entirelyBackfacing(planes,view)) conceal(mesh,hidden);
    }
    if (this.gear) {
      // At this distance the head spans fewer than 10 cells, and fewer
      // than six on a side or front view where the face is visible.
      if (this.driver?.visible && this.gear.mesh.visible && limit > (behind ? .026 : .041)) {
        this.gear.mesh.geometry = this.gear.far;
        conceal(this.driver, hidden);
        for (const mesh of this.interior) conceal(mesh, hidden);
      } else if (limit > .042 || local.y > 1.1 + .28 * local.length()) conceal(this.gear.mesh, hidden);
    }
    if (limit > .012 && CAR_DETAIL.value > 0) {
      for (const tyre of this.tyres) tyre.mesh.geometry = distantCoupeTyre();
    }
    if (limit > .026) for (const belt of this.belts) conceal(belt, hidden);
    if (this.driver?.visible) {
      if (limit > .011 || behind) for (const mesh of this.eyes) conceal(mesh, hidden);
      if (!low) for (const mesh of this.shoes) conceal(mesh, hidden);
    }
    if (limit > .026 || (behind && !low)) for (const mesh of this.controls) conceal(mesh, hidden);
    // A view past the bumpers can still see the tops of the pop-up doors.
    // Leave the paint and housings alone and cull only the inset hardware.
    if (!low && local.y < .53 * Math.abs(local.z)) {
      if (behind) for (const mesh of this.nose) conceal(mesh, hidden);
      if (ahead) for (const mesh of this.tail) conceal(mesh, hidden);
    }
    for (const { steering, metal, brakes } of this.wheels) {
      // A rear view of a steered front wheel can see the outboard rim.
      // Test the actual axle plane including toe and camber; the tread
      // always stays visible. Low cameras can see the inboard faces.
      hub.setFromMatrixPosition(steering.matrixWorld);
      axis.setFromMatrixColumn(steering.matrixWorld, 0).multiplyScalar(Math.sign(steering.position.x));
      view.setFromMatrixPosition(camera.matrixWorld).sub(hub);
      const facing = axis.dot(view);
      const occluded = !low && facing < -.16;
      if (occluded) for (const mesh of metal) conceal(mesh, hidden);
      if (occluded || limit > .05 || (!low && facing < .14 * view.length())) {
        for (const mesh of brakes) conceal(mesh, hidden);
      }
    }
  }

  restore() {
    if (this.gear) this.gear.mesh.geometry = this.gear.near;
    for (const tyre of this.tyres) tyre.mesh.geometry = tyre.original;
  }
}
