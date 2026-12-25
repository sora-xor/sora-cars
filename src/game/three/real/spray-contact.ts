import * as THREE from 'three';
import { PLUME, SPRAY } from '../driving-effects';
import type { RealFrame } from './frame';
import { WINDSCREENS } from './wipers';

type Motion = { speed: number; slip: number; braking: boolean; retired?: boolean };
const { smoothstep, clamp } = THREE.MathUtils;
const stockTracks = [[-.7,0,-1.13],[.7,0,-1.13]];

/**
 * Estimate the part of the tyre wake reaching the followed car's glass.
 * Each band is a Gaussian on the windscreen sheet. XY is its centre in
 * metres across and up the pane, Z the horizontal sigma in metres, W the
 * incident water (0..1). The vertical sigma is .24 m. These are snapshots,
 * not accumulators, so a seek needs no particle history or previous camera.
 */
export function createSprayContact() {
  const bands = [new THREE.Vector4(0,0,.24,0), new THREE.Vector4(0,0,.24,0)];
  const inverse = new THREE.Quaternion(), relative = new THREE.Quaternion();
  const base = new THREE.Vector3(), path = new THREE.Vector3(), tyre = new THREE.Vector3();
  const drift = new THREE.Vector3();

  function add(band: THREE.Vector4, x: number, height: number, width: number, weight: number) {
    band.x += x * weight;
    band.y += height * weight;
    band.z += width * weight;
    band.w += weight;
  }

  function update(frame: RealFrame, cars: readonly Motion[], drop = 0, enabled = true) {
    for (let i = 0; i < 2; ++i) bands[i]!.set(0,0,.24,0);
    const view = frame.cockpit, self = frame.cars[frame.playerSlot], driver = cars[frame.playerSlot];
    if (!enabled || frame.view !== 'cockpit' || !view || view.still || !self?.visible || !driver || driver.retired) return;
    const wetness = Math.max(frame.rain,frame.wetness);
    if (!(wetness > SPRAY.wet[0])) return;
    const speed = driver.speed * Math.cos(driver.slip);
    if (!(speed > 0)) return;
    const water = smoothstep(wetness,SPRAY.wet[0],SPRAY.wet[1]) * (.12 + .88 * smoothstep(frame.rain,0,.85));
    const { sheet, edges } = WINDSCREENS[view.body];
    const glassZ = sheet.y + .24 * sheet.w;
    inverse.copy(self.quaternion).invert();
    for (let i = 0; i < 2; ++i) bands[i]!.z = 0;
    for (let i = 0; i < frame.cars.length; ++i) {
      const leader = frame.cars[i], motion = cars[i];
      if (i === frame.playerSlot || !leader?.visible || !motion || motion.retired || !(motion.speed > 12)) continue;
      base.subVectors(leader.position,self.position).applyQuaternion(inverse);
      if (base.z < 1 || base.z > 60) continue;
      relative.multiplyQuaternions(inverse,leader.quaternion);
      // The body's yaw differs from the direction of travel when sliding.
      path.set(-Math.sin(motion.slip),0,Math.cos(motion.slip)).applyQuaternion(relative).multiplyScalar(motion.speed);
      if (!(path.z > 0)) continue;
      const pace = smoothstep(motion.speed,13,46);
      const sliding = Math.abs(motion.slip) > .09 || motion.braking && motion.speed > 24;
      const discharge = Math.max(smoothstep(motion.speed,SPRAY.speed[0],SPRAY.speed[1]),sliding ? .5 : 0);
      if (discharge <= .02) continue;
      const contacts: number[][] = leader.userData.rearTyreContacts ?? stockTracks;
      for (let k = 0; k < contacts.length; ++k) {
        const patch = contacts[k]!;
        tyre.fromArray(patch).applyQuaternion(relative).add(base);
        const gap = tyre.z - glassZ;
        if (!(gap > 0)) continue;
        const fan = .8 * Math.sign(patch[0]!) * clamp(motion.speed * .049,.6,1.95);
        drift.set(fan,0,.55 * motion.speed).applyQuaternion(relative);
        // Backtrack the contact along the current velocity, then advance
        // the plume with the same drag as driving-effects.ts. Solve for
        // the age at which gap - path.z*t + drift.z*t/(1+.74*t) = 0.
        const b = path.z - drift.z - .74 * gap;
        const age = 2 * gap / (Math.sqrt(b*b + 4*.74*path.z*gap) + b);
        if (!(age < PLUME.life)) continue;
        const drag = 1 / (1 + .74 * age);
        const closing = speed - drift.z * drag * drag;
        if (!(closing > 0)) continue;
        const pickup = smoothstep(closing,0,19);
        const x = tyre.x + age * (drift.x * drag - path.x);
        // Air over the bonnet carries the high edge of the mist up the
        // glass. Its centre is usually still below the bottom seal.
        // Mean of the moving wake's vertical oscillation, plus bonnet lift.
        const lift = .083 + age * (.92 + .96 * pace) / (1 + 1.05 * age) + .34 * pickup;
        const height = tyre.y + age * (drift.y * drag - path.y) + lift - drop - sheet.x;
        const spread = .31 + age * (2.34 + 1.24 * pace);
        const reach = height + spread;
        const vertical = smoothstep(reach,0,.72) * (1 - smoothstep(height - spread,.12,.65));
        if (vertical <= 0) continue;
        const sigma = .5 * (.46 + age * (2.2 + 2.06 * pace));
        const centre = clamp(x,-.72*edges.y,.72*edges.y);
        const offset = (x - centre) / sigma;
        if (Math.abs(offset) >= 3) continue;
        const lateral = Math.exp(-.5*offset*offset) * (1 - smoothstep(Math.abs(offset),2,3));
        const thinning = 1 - smoothstep(age,.26,PLUME.life);
        const weight = water * discharge * pickup * vertical * lateral * thinning;
        const width = Math.min(.48,sigma) / (1 + .24*Math.abs(offset));
        const uphill = clamp(.14 + .12*reach,.14,.32);
        // Keep left and right tyre tracks distinct. Splitting through
        // centre avoids swapping sources abruptly during an overtake.
        const left = smoothstep(centre,-.25,.25);
        add(bands[0]!,centre,uphill,width,weight * (1 - left));
        add(bands[1]!,centre,uphill,width,weight * left);
      }
    }
    for (let i = 0; i < 2; ++i) {
      const band = bands[i]!, amount = band.w;
      if (amount > 0) {
        band.multiplyScalar(1 / amount);
        band.w = Math.min(1,amount);
      } else band.set(0,0,.24,0);
    }
  }
  return { bands, update };
}
