import type { CityMeshBuilder } from './geometry';
import { MOAT } from './layout';

const RAIL = '#993c2b', PIER = '#452f2b', BRASS = '#b99454';
/** A compressed approach over the west moat. The high sill of the gate
 * and the bank are fixed. Vary the treads to fit the water between them. */
export function gateStair(b: CityMeshBuilder, crest: number) {
  const start = 6.42, steps = 36, tread = (crest - .64 - start)/steps;
  const rise = (MOAT.top - .19)/steps;
  b.tint('#79655d').box('granite',-2.79,2.79,-2,.13,3.48,start+.16);
  b.tint('#d0b898').box('stone',-2.85,2.85,.13,.19,3.47,start+.11);
  for (let i=0;i<steps;i++) {
    const z = start + i*tread, y = .19+(i+1)*rise;
    b.tint(i%3 ? '#94614a' : '#875641').box('wall',-2.22,2.22,y-rise-.05,y,z,z+tread+.014,'b');
    b.tint('#b38660').front('metal',-2.225,2.225,y-.041,y,z-.012);
  }
  b.tint('#916950').box('wall',-2.24,2.24,MOAT.top-.26,MOAT.top+.015,crest-.65,crest+.14);
  for (const side of [-1,1] as const) {
    // Return the bank rail to both corners of the narrower landing.
    const [lo,hi] = side < 0 ? [-4,-2.79] : [2.79,4];
    b.tint('#897b6d').box('granite',lo,hi,.08,.6,3.5,3.96,'b');
    for (const u of side < 0 ? [lo,hi] : [lo]) {
      b.tint('#834d32').box('metal',u-.08,u+.08,.59,1.08,3.67,3.83,'b');
      b.tint('#edb865').box('granite',u-.11,u+.11,1.06,1.14,3.64,3.86,'b');
    }
    for (const h of [.8,1.04]) b.tint('#91634d').box('metal',lo,hi,h-.055,h,3.69,3.81);
    const x = side * 2.1;
    // Side stringers, vermilion handrails and brass caps follow the pitch.
    for (const [h,dy,width,col] of [[-.43,.42,.18,PIER],[.27,.12,.08,RAIL],[.9,.14,.11,RAIL],[1.04,.042,.12,BRASS]] as const) {
      const a = .19+h, c = MOAT.top+h;
      const z = crest-.64;
      for (const face of [-1,1] as const) {
        const u = x+face*width;
        b.tint(col).face(col === RAIL ? 'floodlit' : 'metal',[[u,a,start],[u,c,z],[u,c+dy,z],[u,a+dy,start]],[face,0,0]);
      }
      b.face('metal',[[x-width,a+dy,start],[x+width,a+dy,start],[x+width,c+dy,z],[x-width,c+dy,z]],[0,.92,-.39]);
    }
    for (let i=0; i<=steps; i+=3) {
      const z = start + i*tread, y = .19+i*rise, r = i%9 ? .057 : .135;
      b.tint(RAIL).box('floodlit',x-r,x+r,y-.15,y+1.14,z-r,z+r);
      if (i%9) continue;
      b.tint(PIER).box('wall',x-.16,x+.16,-2.1,y-.14,z-.17,z+.17);
      if (side===1) b.box('wall',-2.48,2.48,y-.59,y-.29,z-.19,z+.19);
      b.tint(BRASS).cylinder('metal',x,y+1.14,z,.17,.1,7);
      if (i===9 || i===27) continue;
      b.tint('#382d2e').box('metal',x-.19,x+.19,y+1.24,y+1.44,z-.19,z+.19);
      b.colour.setRGB(2.23,.92,.28);
      b.box('lamp',x-.24,x+.24,y+1.44,y+2.02,z-.24,z+.24,'bt');
      for (const dx of [-.24,.24]) for (const dz of [-.24,.24])
        b.tint(PIER).box('metal',x+dx-.023,x+dx+.023,y+1.42,y+2.04,z+dz-.023,z+dz+.023,'bt');
      b.tint('#433946').box('metal',x-.33,x+.33,y+2.02,y+2.105,z-.33,z+.33);
      b.tint(BRASS).cylinder('metal',x,y+2.1,z,.095,.19,6);
      b.beacon(x,y+1.71,z,1.78,.64,.17,.64);
    }
  }
}
