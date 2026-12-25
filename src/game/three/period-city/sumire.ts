import * as THREE from 'three';
import type { CityFixture } from './buildings';
import type { CityMeshBuilder } from './geometry';
import type { PeriodLot } from './layout';
import { loadFront, loadPrint, printedEnamel, PrintedFront } from './printed-front';

/** The exposed end of the third-row office looks onto the opening between
 * the cinema and the bank. Its centre moves with the two road revisions. */
export function sumireLot(lot: PeriodLot): boolean {
  return lot.id === '3:1:6880' && lot.row === 3 && lot.side === 1 && lot.typology === 'office'
    && lot.storeys === 8 && Math.abs(lot.depth - 19.364) < .02 && Math.abs(lot.width - 36.505) < .02;
}

// The stairwell has a fluorescent fitting above each exit. Resolve the
// closest one in model space, including the underside of the return flight.
function alleyFinish(night: THREE.IUniform<number>, bill: THREE.Texture) {
  return printedEnamel(night, bill, 'すみれビル / copper, canvas and opal glass', `
    // The fabricator's sheet and the cement share one mesh. Negative
    // print weights mark the panels around the forty office windows.
    vec2 sizeM = max(fwidth(vHull.xy),vec2(.001));
    if (vBill.z < -.5) {
      vec2 pitch = vec2(.8875,.53333);
      vec2 panelAt = (vHull.xy + vec2(.444,.202)) / pitch;
      vec2 edge = abs(fract(panelAt+.5)-.5)*pitch;
      vec2 joints = min(vec2(1.),.017/sizeM) * (1.-smoothstep(vec2(.003), .014 + sizeM*.64, edge));
      float panelTone = salt(floor(panelAt));
      float seam = max(joints.x,joints.y);
      float wash = .71 + .28*panelTone + .29*stripe - .34*seam;
      wash *= 1. - .46*smoothstep(.52,.95,stripe)*detailWeight;
      diffuseColor.rgb *= wash;
      totalEmissiveRadiance *= wash;
    }
    if (vBill.z < .5) {
      float level = clamp(floor((vHull.y - .78)/3.2), 0., 8.);
      vec3 tube = vHull - vec3(1.77, 2.377 + level*3.2, -1.02);
      vec3 counter = vHull - vec3(clamp(vHull.x,-7.4,.18), 2.16, -1.74);
      vec3 neon = vHull - vec3(-5.326, clamp(vHull.y,3.68,12.4), -1.44);
      vec3 service = vHull - vec3(7.18,2.34,-1.07);
      float cold = 3.6/(1.+1.24*dot(tube,tube)) + 1.9/(1.+1.41*dot(service,service));
      vec3 pool = cold*vec3(.54,.93,1.) + vec3(2.34,1.14,.37)/(1.+1.8*dot(counter,counter))
        + vec3(2.52,.086,.038)/(1.+2.2*dot(neon,neon));
      totalEmissiveRadiance += diffuseColor.rgb * pool * dusk * (1.-min(1.,vFinish.z));
    } else if (vHull.y > 3.5 && vHull.x < -4.4) {
      float rim = smoothstep(.49,.78,abs(vHull.x+5.326));
      totalEmissiveRadiance *= (.94 + .075*cos(vHull.y*7.1)) * (1.-.27*rim);
    }
  `);
}

export class Sumire extends PrintedFront {
  constructor(night: THREE.IUniform<number>, load = loadFront('sumire/alley.glb'), print = loadPrint('sumire/print.webp')) {
    super('すみれビル / Sumire', load, print, bill => alleyFinish(night, bill));
  }

  attach(b: CityMeshBuilder, group: THREE.Group, lots: readonly PeriodLot[], fixtures: CityFixture[]): void {
    const lot = lots.find(sumireLot);
    if (!lot) return;
    const centre = new THREE.Vector3(lot.width / 2, lot.base + lot.rise + .1, lot.depth / 2)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), lot.yaw);
    if (!this.place(b, group, lot.x + centre.x, centre.y, lot.z + centre.z, lot.yaw - Math.PI / 2)) return;
    // Its address in the lot grid is farther along the street than the
    // actual service court. Rank the lamps by the bend the driver sees.
    const bend = 570;
    b.wallLamp(-3.61, 2.7, -2.85, 2.15, bend);
    b.wallLamp(1.77, 2.38, -1.04, -1.35, bend);
    b.wallLamp(7.18, 2.34, -1.07, -.87, bend);
    for (const x of [-5.8, -1.7, 1.77]) fixtures.push({
      position: b.world(new THREE.Vector3(x,2.36,-2.24)),
      target: b.world(new THREE.Vector3(x,0,-4.6)), hue: x < 0 ? 2 : 1,
    });
  }
}
