import * as THREE from 'three';
import { fallingSpray } from './falling-spray';
import { poseAt, seeded, type PeriodCityCourse } from './layout';
import { CREST, POOL, TOKIWA } from './tokiwa-plan';
import { rivulet } from './tokiwa';

/** Threads of runoff over wet basalt, released into free flight at the
 * little ledges. The endpoints follow the rock face. A separate short
 * flight above the pool gives the impact a low spray of its own. */
export function kawazuSpray(course: PeriodCityCourse, origin: { x: number; z: number },
  clock: { value: number }, night: { value: number }) {
  const starts: number[] = [], motion: number[] = [], timing: number[] = [];
  const rand = seeded(26501934);
  for (const [top, end, initial, count] of [
    [CREST, 3.36, 1.2, 310], [3.36, 1.5, 2.4, 460], [1.5, POOL, 3.5, 610], [POOL, POOL, -1, 220],
  ] as const) {
    const spray = initial < 0;
    for (let i = 0; i < count; i++) {
      const lane = (rand() < .5 ? -1 : 1) * rand() ** 1.7 * (spray ? .72 : 1);
      const [x, y, z] = rivulet(top, lane), [u, , v] = rivulet(end, lane);
      const speed = initial * (.85 + .31 * rand()) * (spray ? .5 + rand() * 2.5 : 1);
      // Solve drop = v*t + g*t²/2 for the time to the next ledge.
      const flight = (Math.sqrt(speed * speed + 19.62 * (top - end)) - speed) / 9.81;
      starts.push(x - .04 - rand() * .09, y, z);
      motion.push(spray ? -.16 - rand() * .41 : u - x, -speed, spray ? (rand() - .5) * 1.1 : v - z, flight);
      timing.push((i + rand()) / count, .2 + .78 * rand() ** 2, spray ? 1 : .66);
    }
  }
  const spray = fallingSpray('Kawazu Falls', new THREE.Sphere(new THREE.Vector3(8, 1.4, 0), 4.25),
    starts, motion, timing, clock, night);
  const at = poseAt(course, TOKIWA);
  spray.position.set(at.x - origin.x, at.y, at.z - origin.z);
  spray.rotation.y = at.heading;
  return spray;
}
