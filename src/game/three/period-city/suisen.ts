import * as THREE from 'three';
import { loadFront, loadPrint, printedEnamel, PrintedFront } from './printed-front';
import type { CityFixture } from './buildings';
import type { CityMeshBuilder } from './geometry';
import type { PeriodLot } from './layout';

/** The five-bay office on the bend before Honchō. Its world position differs
 * between the two Harbor Run alignments, but the lot retains its street id. */
export function cinemaLot(lot: PeriodLot): boolean {
  return lot.id === '1:1:5524' && lot.side === 1 && lot.row === 1 && lot.character === 'kannai'
    && lot.typology === 'office' && !lot.style && Math.abs(lot.width - 30.8) <= .15
    && lot.clearance >= 4 && !lot.blockedForecourt;
}

export function cinemaFinish(night: THREE.IUniform<number>, bill: THREE.Texture) {
  return printedEnamel(night, bill, '水仙座 / illuminated bill and marquee', `
        if (vBill.z > .5) {
          // The opal sheet is illuminated from behind. The outer lamps
          // stop short of the frame and adjacent tubes age differently.
          float u = vHull.y > 5.3 ? vHull.y : vHull.x;
          float tubes = .93 + .055 * cos(5.1*u) + .031 * sin(1.9*u);
          float rim = vHull.y > 5.3 ? abs(vHull.z + 1.964) / .943
            : vHull.y > 3.4 ? abs(vHull.y - 4.095) / .5775 : 0.;
          float drop = smoothstep(.69,1.,rim);
          totalEmissiveRadiance *= tubes * mix(vec3(1.), vec3(.72,.67,.60), drop);
        } else {
          // The opal face washes the folded lip in white. Amber soffit
          // lamps reach back under the awning to the ticket windows.
          vec3 face = vHull - vec3(clamp(vHull.x,-9.35,9.35), clamp(vHull.y,3.35,5.1), -3.);
          vec3 blade = vHull - vec3(8.8, clamp(vHull.y,5.3,12.7), -2.1);
          vec3 lamps = vHull - vec3(clamp(vHull.x,-9.,9.), 3.16, -2.35);
          float warm = 2.35 / (1. + 1.34 * dot(lamps,lamps));
          float white = .97 / (1. + 4.2 * dot(face,face)) + .82 / (1. + 2.7 * dot(blade,blade));
          totalEmissiveRadiance += diffuseColor.rgb * (vec3(1.,.49,.16) * warm + vec3(.94,.92,.86) * white)
            * dusk * (1. - min(1.,vFinish.z));
        }
  `);
}

export class Suisen extends PrintedFront {
  constructor(night: THREE.IUniform<number>, load = loadFront('suisen/cinema.glb'), print = loadPrint('suisen/bill.webp')) {
    super('水仙座 / Suisen', load, print, bill => cinemaFinish(night, bill));
  }

  /** Return the occupied lot so the office builder can reserve its centre
   * bays in the same chunk generation in which the marquee is installed. */
  attach(b: CityMeshBuilder, group: THREE.Group, lots: readonly PeriodLot[], fixtures: CityFixture[]): PeriodLot | undefined {
    const lot = lots.find(cinemaLot);
    if (!lot || !this.place(b, group, lot.x, lot.base + lot.rise + .1, lot.z, lot.yaw)) return;
    for (const x of [-6, 0, 6]) {
      b.wallLamp(x, 3.1, -2.7, 1.8, lot.p);
      fixtures.push({ position: b.world(new THREE.Vector3(x, 3.1, -2.7)), target: b.world(new THREE.Vector3(x, 0, -4)), hue: 2 });
    }
    return lot;
  }
}
