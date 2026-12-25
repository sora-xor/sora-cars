import * as THREE from 'three';
import type { CarBuild } from '../game/car-builds';
import { BODY_SPECS } from '../game/three/period-cars/bodies';
import { HACHIROKU_FRAME } from '../game/three/period-cars/hachiroku';
import { handwheelColumn } from '../game/three/period-cars/handwheel';
import { bodyFrame } from '../game/three/period-cars/shell';

export const GARAGE_VIEWS = [
  { id: 'car', ja: '全体', en: 'CAR' },
  { id: 'wheel', ja: '足元', en: 'WHEEL' },
  { id: 'hub', ja: 'ハブ', en: 'HUB' },
  { id: 'side', ja: '側面', en: 'SIDE' },
  { id: 'hood', ja: 'フード', en: 'HOOD' },
  { id: 'front', ja: '正面', en: 'FRONT' },
  { id: 'lamp', ja: '前照灯', en: 'LAMP', real: true },
  { id: 'rear', ja: '後部', en: 'REAR' },
  { id: 'tail', ja: '尾灯', en: 'TAIL', real: true },
  { id: 'dash', ja: '運転席', en: 'DASH', real: true },
  { id: 'seat', ja: '車内', en: 'SEAT', real: true },
] as const;
export type GarageView = typeof GARAGE_VIEWS[number]['id'];

// The aim stays on the part under inspection while the user turns the view.
// Sizes are the vertical field in metres at the subject, independent of screen size.
export const GARAGE_FOV = 24;
function shot(x: number, y: number, z: number, height: number, azimuth: number, pitch: number, arc = INSPECTION_ARC, fov = GARAGE_FOV) {
  return { target: new THREE.Vector3(x, y, z), height, azimuth, pitch, arc, fov };
}

// Measure once, in deck space. The coupe batches its indicators with
// the rear glass. The raised lamps and the optional rally kit are separate.
export function lampBounds(car: THREE.Group) {
  const front = new THREE.Box3(), rear = new THREE.Box3(), plate = new THREE.Box3();
  const p = new THREE.Vector3(), local = new THREE.Matrix4();
  car.updateWorldMatrix(true, true);
  const inverse = car.matrixWorld.clone().invert();
  car.traverse(object => {
    if (!(object instanceof THREE.Mesh) || object.name.startsWith('Kit ')) return;
    const name = object.material.name;
    if (name !== 'LampCovers' && name !== 'LicensePlate') return;
    local.multiplyMatrices(inverse, object.matrixWorld);
    const points = object.geometry.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      p.fromBufferAttribute(points, i).applyMatrix4(local);
      if (name === 'LicensePlate') {
        if (p.z < 0) plate.expandByPoint(p);
      } else {
        p.x = Math.abs(p.x);
        if (p.z < 0) rear.expandByPoint(p);
        else if (object.userData.headlampLens || object.name.endsWith(' head')) front.expandByPoint(p);
      }
    }
  });
  return { front, rear, plate };
}

export function inspectionShots(build: CarBuild, car: THREE.Group, lights = lampBounds(car)) {
  const frame = build.body === 'hachiroku' ? HACHIROKU_FRAME : bodyFrame(BODY_SPECS[build.body]);
  const drop = car.getObjectByName('Body')!.position.y;
  const [start, end] = frame.doors[0]!, z = (start + end) / 2;
  // Use the fitted axle, including any flares. The coupe's original axle
  // pivot is already on the alloy face. The other pivots bisect the tyre.
  const axle = car.getObjectByName('WheelFrontR')!.position;
  const x = -Math.abs(axle.x) - (build.body === 'hachiroku' && build.wheels === 'stock' ? 0 : frame.wheels.width / 2 - .02);
  const side = -Math.PI / 2;
  const hoodZ = build.body === 'hachiroku' ? 1.3 : THREE.MathUtils.lerp(frame.hood[0], frame.hood[1], .55);
  const hub = build.body === 'hachiroku' ? new THREE.Vector3(-.36449, .75162, .32339) : handwheelColumn(frame).hub;
  const { front, rear } = lights;
  const head = front.getCenter(new THREE.Vector3()), stop = rear.getCenter(new THREE.Vector3());
  const nose = front.getSize(new THREE.Vector3()), back = rear.getSize(new THREE.Vector3());
  const block = build.body === 'hibari';
  // Leave room below the bumper for the near fog lamp at full lock.
  const fog = build.lamps === 'fog';
  return {
    wheel: shot(x, axle.y * 1.02, axle.z, axle.y * 2.4, side + .19, .09),
    hub: shot(x, axle.y, axle.z, .157, side + .11, .063),
    side: shot(-frame.half(z), drop + (frame.sill + frame.belt(z)) / 2, z, .84, side + .12, .065),
    front: shot(0, drop + (fog ? .595 : .645), frame.front - .1, fog ? 1.36 : 1.28, -.22, .185),
    lamp: shot(-head.x, head.y, front.max.z, Math.max(.213, nose.x * .88, nose.y * 1.65), -.32, .123, .71),
    hood: shot(0, drop + frame.top(hoodZ, 0), hoodZ, .609, -.27, .704, .62),
    rear: shot(0, drop + .68, frame.rear + .1, 1.28, Math.PI - .22, .155),
    tail: shot(stop.x - (build.body === 'hachiroku' || block ? 0 : .074), stop.y - (block ? .037 : 0),
      rear.min.z, Math.max(block ? .33 : .365, back.x * .92), Math.PI - .35, .112, .68),
    // Stay forward of the headrest and above the column, looking through
    // the rim at the instruments. In this view a drag operates the rack.
    dash: shot(hub.x, drop + hub.y + .012, hub.z, .424, Math.PI - .06, .39, 0, 50),
    // Look across the centre console to the empty passenger seat. Limit
    // the arc before the camera can intersect either occupant or window.
    seat: build.body === 'hachiroku'
      ? shot(.353, drop + .905, -.347, .244, -.46, .098, .36)
      : shot(-frame.seat[0], drop + frame.seat[1] + .605, frame.seat[2] - .155, .342, -.51, .092, .33),
  };
}

export const INSPECTION_ARC = .82;
export function inspectionSteering(turn: number) {
  // A positive front-wheel angle steers left in car coordinates.
  return -.23 * THREE.MathUtils.clamp(turn / INSPECTION_ARC, -1, 1);
}
export function inspectPart(camera: THREE.PerspectiveCamera, part: ReturnType<typeof shot>, turn: number) {
  camera.fov = part.fov;
  camera.updateProjectionMatrix();
  const range = .5 * part.height / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const yaw = part.azimuth - part.arc * THREE.MathUtils.clamp(turn / INSPECTION_ARC, -1, 1);
  camera.position.setFromSphericalCoords(range, Math.PI / 2 - part.pitch, yaw).add(part.target);
  camera.lookAt(part.target);
}
