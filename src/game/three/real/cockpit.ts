import * as THREE from 'three';
import type { CarModel } from '../car';
import { createSprayContact } from './spray-contact';

type Mount = NonNullable<CarModel['cockpit']>;
interface Motion {
  speed: number;
  steer: number;
  slip: number;
  braking: boolean;
  boosting: boolean;
}

/**
 * All six drivers sit to the right (+X points left, +Z is forwards). Measure
 * from the fitted hub, so wheel, dash and eyeline drop together on a lowered
 * car. Keep the eye clear of the head mesh even when leaning into a corner.
 */
export class CockpitCamera {
  private readonly rotation = new THREE.Euler(0, 0, 0, 'YXZ');
  private lastTime = NaN;
  private look = 0;
  private load = 0;
  private surge = 0;
  private pace = 0;
  private readonly basis = new THREE.Matrix4();
  private readonly scale = new THREE.Vector3();
  /** Eye in body coordinates and rays with unit view depth, before the world transform. */
  readonly eye = new THREE.Vector3();
  readonly rays = new THREE.Matrix3();
  readonly spray = createSprayContact();
  body: Mount['body'] = 'hachiroku';
  seconds = 0;
  travel = 0;
  still = false;

  place(camera: THREE.PerspectiveCamera, group: THREE.Group, mount: Mount, car: Motion,
    seconds: number, cut: boolean, reduced: boolean): void {
    const dt = seconds - this.lastTime;
    this.lastTime = seconds;
    this.body = mount.body;
    this.seconds = reduced ? 0 : seconds;
    this.travel = reduced ? 0 : THREE.MathUtils.smoothstep(car.speed, 3, 38);
    this.still = reduced;
    // No fake shake. Ease the driver's gaze into the turn and towards the
    // direction of travel during a slide. A cut never inherits the last seat.
    const ease = reduced || cut || !(dt >= 0 && dt < .25) ? 1 : 1 - Math.exp(-10 * dt);
    const speed = reduced ? 0 : THREE.MathUtils.smoothstep(car.speed, 0, 60);
    const moving = reduced ? 0 : THREE.MathUtils.smoothstep(car.speed, 0, 12);
    const load = moving * Math.tanh(3 * car.steer);
    const look = moving * .136 * Math.tanh(1.5 * car.steer + 3.2 * car.slip);
    const surge = moving * (car.braking ? 1 : car.boosting ? -.62 : 0);
    this.look += (look - this.look) * ease;
    this.load += (load - this.load) * ease;
    this.surge += (surge - this.surge) * ease;
    this.pace += (speed - this.pace) * ease;

    // Show more of the rim in portrait. Keep the horizon near the upper
    // two fifths and preserve almost the entire vertical view of the road.
    const narrow = 1 - THREE.MathUtils.smoothstep(camera.aspect, .55, 1.45);
    const lift = mount.body === 'hibari' || mount.body === 'raimei' ? .065 : .026;
    camera.fov = 62 + 3 * this.pace + 12 * narrow;
    this.eye.set(-.004 - .012 * this.load, .248 + lift - .006 * this.surge, -.396 - lift + .018 * this.surge).add(mount.hub);
    camera.position.copy(this.eye);
    camera.position.y += mount.drop;
    camera.position.applyQuaternion(group.quaternion).add(group.position);
    this.rotation.set(-.122 - .012 * this.surge, Math.PI + this.look, -.012 * this.load);
    camera.quaternion.setFromEuler(this.rotation);
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov * .5));
    this.rays.setFromMatrix4(this.basis.makeRotationFromQuaternion(camera.quaternion).scale(
      this.scale.set(tan * camera.aspect, tan, -1)));
    camera.quaternion.premultiply(group.quaternion);
  }
}
