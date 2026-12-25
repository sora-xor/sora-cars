import type { CityMeshBuilder, Vec3 } from './geometry';
import { MOAT, seeded } from './layout';
import { NIJO } from './kyoto-sites';
import { nijoGate, nijoTurret } from './nijo';
import { at, type Section } from './open-ground';

const sides = [-1, 1] as const;
const bronze = '#58433b', stone = '#978f81', cap = '#dfc295';

function pier(b: CityMeshBuilder, x: number, y: number, z: number, lamp: boolean) {
  const block = (r: number, low: number, high: number, tint: string) =>
    b.tint(tint).box('granite',x-r,x+r,y+low,y+high,z-r,z+r,'b');
  block(.374,-.17,.24,stone);
  block(.276,.24,1.18,'#b3ab9e');
  block(.334,1.18,1.33,cap);
  if (!lamp) return;
  b.tint(bronze).cylinder('metal',x,y+1.33,z,.28,.51,8);
  block(.44,1.78,1.92,bronze);
  b.colour.setRGB(2.57,1.24,.51);
  b.box('lamp',x-.33,x+.33,y+1.92,y+2.65,z-.33,z+.33,'bt');
  for (const u of sides) for (const v of sides) {
    b.tint(bronze).box('metal',x+u*.33-.04,x+u*.33+.04,y+1.92,y+2.66,z+v*.33-.04,z+v*.33+.04,'bt');
  }
  b.tint('#413c43').box('metal',x-.54,x+.54,y+2.63,y+2.77,z-.54,z+.54);
  b.gableRoof('roof',x-.54,x+.54,z-.54,z+.54,y+2.76,.34,.016);
  b.gableEnds('metal',x-.54,x+.54,z-.54,z+.54,y+2.76,.34);
  b.tint(cap).cylinder('metal',x,y+3.07,z,.087,.19,7);
  b.beacon(x,y+2.28,z,1.62,.74,.24,.74);
}

// Stagger the joints in each course. Clip the top row to the underside
// of the coping, with a small bevel catching the light from the piers.
function masonry(b: CityMeshBuilder, side: number, start: number, end: number, slope: number) {
  const random = seeded(1626 + side);
  const at = (z: number, y: number, d = 0): Vec3 =>
    [side*(4+d), Math.min(y, .15+slope*(z-start)), z];
  for (let row = 0; row < 10; row++) {
    const y = -.84 + row*.72, h = y+.69;
    let a = Math.max(start, start+(y-.15)/slope);
    while (a < end-.1) {
      const c = Math.min(end, a+1.12+random()*.81), v = c-.036;
      const u = .06+random()*.06, top = at(a,h,u), tip = at(v,h,u);
      const distance = (a+v)/2 - start, lamp = (end-start)/2;
      const falloff = 1/(1 + .39*(distance-lamp*Math.round(distance/lamp))**2 + .22*(top[1]-.16-slope*distance)**2);
      const value = .29+random()*.42;
      b.colour.setRGB(value + 1.14*falloff, .94*value + .41*falloff, 1.07*value + .081*falloff);
      const low = at(a,y,u), far = at(v,y,u);
      b.face('granite',[low,far,tip,top],[side,0,0]);
      b.face('granite',[top,tip,at(v,h),at(a,h)],[0,1,0]);
      b.colour.multiplyScalar(.61);
      b.face('granite',[low,top,at(a,h),at(a,y)],[0,0,-1]);
      a = c;
    }
  }
}

/** Stone-faced causeway. Its gravel ramp and rail caps end exactly on
 * the platform under the gate. Keep the two flanks solid down to the water. */
function causeway(b: CityMeshBuilder) {
  const start = MOAT.curb, end = NIJO.crest, slope = (MOAT.top-.16)/(end-start);
  const top = (z: number) => .16 + slope*(z-start);
  const up: Vec3 = [0,1/Math.hypot(1,slope),-slope/Math.hypot(1,slope)];
  b.tint(stone).box('stone',-4,4,-.14,.16,2.42,start,'b');
  for (let i=0; i<20; i++) {
    const z = start+(end-start)*i/20, v = start+(end-start)*(i+1)/20;
    const y = top(z), h = top(v);
    b.tint(i%2 ? '#b1a18c' : '#ab9b89').face('ground',[[-4,y,z],[4,y,z],[4,h,v],[-4,h,v]],up);
    for (const s of sides) {
      const x = 4*s;
      b.tint('#8e8375').face('granite',[[x,-2,z],[x,-2,v],[x,h,v],[x,y,z]],[s,0,0]);
      b.tint('#d5c0a1').face('floodlit',[[x,y,z],[x,h,v],[x,h+.22,v],[x,y+.22,z]],[s,0,0]);
      b.tint(cap).face('stone',[[x,y+.22,z],[x,h+.22,v],[x-s*.53,h+.22,v],[x-s*.53,y+.22,z]],up);
    }
  }
  for (const s of sides) {
    masonry(b,s,start,end,slope);
    const x = s*3.73;
    for (let i=0; i<=8; i++) {
      const z = start+i*(end-start)/8;
      pier(b,x,top(z),z,i%4===0);
    }
    for (const height of [.59,1.01]) {
      const a = top(start)+height, c = top(end)+height;
      for (const side of sides) {
        const u = x+.092*side;
        b.tint(bronze).face('wall',[[u,a,start],[u,c,end],[u,c+.16,end],[u,a+.16,start]],[side,0,0]);
      }
      b.tint('#d5a76b').face('floodlit',[[x-.092,a+.16,start],[x+.092,a+.16,start],[x+.092,c+.16,end],[x-.092,c+.16,end]],up);
    }
  }
}

export function nijoBank(b: CityMeshBuilder, s: Section, crest: Vec3) {
  if (s.p !== NIJO.gate && s.p !== NIJO.turret) return;
  const yaw = Math.atan2(s.cx,s.cz);
  b.frame(...crest,yaw);
  if (s.p === NIJO.turret) nijoTurret(b);
  else {
    nijoGate(b);
    b.frame(...at(s,0,0),yaw);
    causeway(b);
  }
  b.frame(0,0,0,0);
}
