import type { IUniform } from 'three';
import { PAPER_LIGHT, type CityMeshBuilder } from './geometry';
import { paintedSide } from './painted-shops';
import { paperLamp } from './town-eaves';
import { bakedEnamel } from './baked-model';
import type { PeriodLot } from './layout';
import { supperHouse } from './yumoto-supper';

/** The exposed end of the restaurant, on the station square. The stools
 * fit inside the measured gap between its wall and the bicycle rack. */
export function sobaCorner(lot: PeriodLot): boolean {
  return lot.typology === 'machiya' && supperHouse(lot) && !lot.roadFront &&
    lot.depth >= 5.32 && (lot.realFlankGap?.[1] ?? 0) >= 1.44;
}

/** The studio bake stores irradiance before albedo. Wood, ceramic and the
 * folds in the shop curtain still receive moving specular and street light. */
export function sobaFinish(night: IUniform<number>) {
  const mat = bakedEnamel(night);
  const compile = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.name = 'Yumoto / Hotaru';
  mat.customProgramCacheKey = () => key + ':soba';
  mat.onBeforeCompile = function(shader, renderer) {
    compile.call(this, shader, renderer);
    shader.vertexShader = 'attribute vec3 _surface; varying vec3 vKitchen;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vKitchen = _surface;
      `);
    shader.fragmentShader = 'varying vec3 vKitchen;\n' +
      shader.fragmentShader.replace('#include <lights_physical_fragment>', `
        totalEmissiveRadiance += diffuseColor.rgb * vKitchen * mix(.27,1.,dusk);
        #include <lights_physical_fragment>
      `);
  };
  return mat;
}

/** Exposed gable of the Blender ochaya. The posts, top of the storey beam
 * and panel openings follow art/roads/machiya.py in the lot's scaled frame. */
export function teaWindows(b: CityMeshBuilder, lot: PeriodLot, sx: number, sz: number): void {
  const s = lot.side;
  const gap = lot.realFlankGap?.[s < 0 ? 0 : 1] ?? 0;
  if (gap < .95 || b.mute || lot.roadFront !== 'machiya') return;
  const wall = 3.946 * sx;
  const timber = (start: number, end: number, a: number, c: number, lo: number, hi: number, colour: string) => {
    const x = s * (wall + (start + end) / 2), h = (end - start) * .5;
    b.tint(colour).box('metal', x - h, x + h, lo, hi, a, c, 'bt');
  };
  // Two courses of windows. The pole, roof and rainwater channel still
  // belong to the original mesh. Keep the last bay solid as a fire wall.
  const ends = [.21, 2.63, 4.73, 6.88];
  const pick = (lot.seed >>> 12) % 3;
  for (let i = 0; i < 3; i++) {
    const a = (ends[i]! + .086) * sz, c = (ends[i+1]! - .086) * sz;
    const centre = (a + c) * .5;
    const room = i === 0 && b.windowSeat?.(pick === 1 ? 'tsubaki' : 'tsukimi',
      s * wall, 3.47, centre, c - a, s);
    if (room) {
      timber(-.035,.857,a-.07,c+.07,3.295,3.477,'#543126');
      timber(-.035,.857,a-.07,c+.07,5.386,5.491,'#463037');
    }
    for (const high of [false,true]) {
      if (room && high) continue;
      const floor = high ? 3.55 : .636;
      const top = high ? 5.38 : 2.461;
      const key = high ? (i === 2 ? 'curtain' : 'tea') : (['lounge','counter','shoji'] as const)[(i+pick)%3]!;
      paintedSide(b,key,s*(wall+.018),a,c,floor,top,s,high ? .71 : .97);
      timber(.01,.236,a-.076,c+.076,floor-.082,floor,'#603021');
      timber(.01,.148,a-.073,c+.073,top,top+.087,'#48241d');
      for (const z of [a,centre,c]) timber(.024,.123,z-.035,z+.035,floor,top,'#361e1c');
      // Return warm light to the sill and separate the bars from the paper.
      b.colour.setRGB(.67,.216,.038);
      b.side('lamp',s*(wall+.24),a,c,floor-.019,floor,s);
      if (!high) {
        timber(.162,.218,a,c,1.064,1.126,'#492523');
        for (let j=0;j<=8;j++) {
          const z=a+(c-a)*j/8;
          timber(.18,.212,z-.017,z+.017,floor,1.066,'#2a1c1d');
        }
      }
    }
    b.colour.setRGB(.58,.197,.054);
    b.paperLight(PAPER_LIGHT.fanlight,()=>b.side('lamp',s*(wall+.024),a,c,5.488,5.857,s));
  }
  const x = s*(wall+.53), z = 2.63*sz;
  timber(.02,.692,z-.044,z+.044,2.805,2.895,'#552c22');
  paperLamp(b,x,2.811,z,true,.965);
  b.wallLamp(x,2.28,z,.87,lot.p);
}
