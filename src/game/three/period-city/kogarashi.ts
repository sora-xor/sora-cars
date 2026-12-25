import * as THREE from 'three';
import type { CityFixture } from './buildings';
import type { CityMeshBuilder } from './geometry';
import { pachinkoEntrance } from './hall-front';
import type { PeriodLot } from './layout';
import { loadFront, loadPrint, printedEnamel, PrintedFront } from './printed-front';

function hallFinish(night: THREE.IUniform<number>, clock: THREE.IUniform<number>, bill: THREE.Texture) {
  const paint = printedEnamel(night, bill, '銀河・明星 / display glass and chased bulbs', `
    // The bulbs are separated by 176 mm. In the distance resolve the
    // circuit to its mean output instead of strobing between subpixels.
    vec2 pixel = fwidth(vHull.xy);
    if (vBill.z < -.5) {
      float bank = step(2.5, vHull.y);
      float row = mix(sign(vHull.x),sign(vHull.y-3.),bank);
      float phase = row*vHull.x*8.925 + (1.-bank)*vHull.y*9. - hallClock*6.;
      float chase = .74 + .26*cos(phase)*(1.-smoothstep(.055,.34,pixel.x));
      totalEmissiveRadiance *= chase;
    } else if (vBill.z < .5) {
      // Cool tubes above the entrance, warm light reflected off the trays.
      float dy = vHull.y - 2.444;
      float dz = vHull.z + .66;
      float tube = 1. / (1. + 2.3*(dy*dy + dz*dz));
      float trays = max(0., 1.-abs(vHull.y-1.1))*smoothstep(1.65,1.94,abs(vHull.x));
      vec3 fill = vec3(1.52,1.84,1.75)*tube + vec3(.57,.23,.07)*trays;
      totalEmissiveRadiance += diffuseColor.rgb * fill * (.4+.6*dusk) * (1.-min(1.,vFinish.z));
    } else {
      // Reduce the tube output near the ends of the acrylic box.
      if (vBill.z < 1.5) {
        float edge = smoothstep(3.48,3.93,abs(vHull.x));
        totalEmissiveRadiance *= (.88+.074*cos(vHull.x*5.1))*(1.-.35*edge);
      }
      // The hall is behind two sheets of glass. Let the reflected sky
      // and street lamps in the physical pass take over at grazing angles.
      if ((vBill.z>1.5 && vBill.z<2.5) || vBill.z>3.5) {
        float grazing = pow(1.-abs(dot(normal,normalize(vViewPosition))),5.);
        totalEmissiveRadiance *= 1.-.78*grazing;
        roughnessFactor = .16 + .05*stripe;
      }
    }
  `);
  const decorate = paint.onBeforeCompile;
  paint.onBeforeCompile = (shader, renderer) => {
    decorate.call(paint, shader, renderer);
    shader.uniforms.hallClock = clock;
    shader.fragmentShader = 'uniform float hallClock;\n' + shader.fragmentShader;
    // Opposite-facing streets use a different house name. Orientation
    // survives chunk re-centering and keeps every instance on one atlas.
    shader.vertexShader = shader.vertexShader.replace('vBill = _surface;', `
      vBill = _surface;
      #ifdef USE_INSTANCING
        if (instanceMatrix[0].x < 0. && _surface.z > .5 && _surface.z < 1.5)
          vBill.y -= 200. / 2048.;
      #endif`);
  };
  return paint;
}

export class Kogarashi extends PrintedFront {
  constructor(night: THREE.IUniform<number>, clock: THREE.IUniform<number>,
    load = loadFront('kogarashi/hall.glb'), print = loadPrint('kogarashi/glass.webp')) {
    super('銀河・明星 / Pachinko', load, print, bill => hallFinish(night, clock, bill));
  }

  attach(b: CityMeshBuilder, group: THREE.Group, lots: readonly PeriodLot[], fixtures: CityFixture[]): void {
    for (const lot of lots) {
      if (!pachinkoEntrance(lot) || !this.place(b, group, lot.x, lot.base + lot.rise + .1, lot.z, lot.yaw)) continue;
      for (const x of [-2.84, 2.84]) {
        b.wallLamp(x, 2.3, -.84, x < 0 ? 1.2 : -.85, lot.p);
        fixtures.push({ position: b.world(new THREE.Vector3(x, 2.46, -.84)),
          target: b.world(new THREE.Vector3(x, 0, -2.85)), hue: x < 0 ? 2 : 1 });
      }
    }
  }
}
