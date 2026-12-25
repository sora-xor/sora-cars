import type { CityMeshBuilder, Vec3 } from './geometry';
import { FLORA_KIND } from './flora';
import { hashInts, periodCityPlantingClear, seeded, type PeriodCityLayout } from './layout';
import { at, SIDEWALK, strip, UP, type Section } from './open-ground';
import { belfry, jokoji } from './jokoji';
import { atago } from './aizu-atago';

export const CASTLE_GATE = 3608, JOKOJI = 5192, TENNEIJI = 6160, ATAGO = 6352;
type Lantern = (b: CityMeshBuilder, scale: number) => void;
const front = (s: Section): Vec3 => [-s.cx, 0, -s.cz];

/** Open the near tree rows in advance so the roofs come into view around
 * the trunks. Wider gaps at the back are only needed over the buildings. */
export function aizuOpening(p: number, side: number, far = false) {
  // On the left bank of shops leave a view under Mitsutaya’s canopy.
  if (side > 0) return !far && Math.abs(p - 1219) < 15;
  if (far) return Math.abs(p - JOKOJI) < 23 || Math.abs(p - CASTLE_GATE) < 20
    || Math.abs(p - ATAGO) < 13 || Math.abs(p - TENNEIJI) < 10;
  return p > JOKOJI-58 && p < JOKOJI+21 || p > CASTLE_GATE-62 && p < CASTLE_GATE+11
    || p > ATAGO-51 && p < ATAGO+15 || p > TENNEIJI-44 && p < TENNEIJI+12;
}

/** Turn the roofs towards approaching cars, keeping the foot of the steps fixed. */
function entryFrame(b: CityMeshBuilder, s: Section, pivot: number, angle: number) {
  const [x,y,z] = at(s,pivot,.012), facing = Math.atan2(s.cx,s.cz) + angle;
  b.frame(x-pivot*Math.sin(facing),y,z-pivot*Math.cos(facing),facing);
}

function light(b: CityMeshBuilder, lantern: Lantern, scale: number) {
  lantern(b,scale);
  b.beacon(0,1.54*scale,0,1.35,.64,.19,.54*scale);
}

function templeCourt(b: CityMeshBuilder, s: Section, lantern: Lantern) {
  entryFrame(b,s,8.6,.21);
  jokoji(b);
  b.tint('#9b9187').box('granite',-6.85,6.85,-.39,.12,5.34,6.44);
  b.tint('#c2b6a5').box('stone',-6.64,6.64,.12,.24,5.86,6.39);
  b.tint('#b2a490').flat('stone',-2.83,2.83,10.72,19.46,.13);
  for (let i = 0; i < 7; i++) {
    const x = i*1.48-5.18;
    b.tint(i%2 ? '#cdbba7' : '#bead9e').box('stone',x,x+1.46,-.25,.056,3.18,5.36,'b');
  }
  for (const side of [-1,1]) {
    const x = side*7.85;
    b.tint('#b1a99a').box('granite',x-.57,x+.57,-.4,.36,5.5,6.6);
    b.tint('#888780').box('granite',x-.43,x+.43,.36,3.07,5.63,6.47);
    b.tint('#a8a698').box('stone',x-.52,x+.52,3.07,3.25,5.56,6.54);
    b.tint('#564846').box('metal',x-.28,x+.28,.87,2.73,5.6,5.64);
    for (const z of [12,16]) {
      b.plant(FLORA_KIND.bush,side*5.4,0,z,1.4*z,1.64,.24,.37,.11,z+side);
      b.plant(FLORA_KIND.bush,side*6.6,0,z-.8,z,1.29,.28,.34,.09,z*2+side);
    }
  }
  for (const x of [-6.3,6.3]) {
    const [u,y,v] = at(s,3.26,0);
    b.frame(u+s.cz*x,y,v-s.cx*x,Math.atan2(s.cx,s.cz));
    light(b,lantern,1.28);
  }
}

/** A few courses of split stone, interlocking joints and a projecting cap.
 * Interpolate the two ends in 3D to keep the bed joints on grade. */
function boundary(b: CityMeshBuilder, a: Section, c: Section, plaster: boolean) {
  const random = seeded(hashInts(a.p,43));
  const e = 4.16, h = plaster ? .57 : 1.07;
  const l = at(a,e,0), r = at(c,e,0);
  const point = (t: number, y: number, out: number): Vec3 =>
    [l[0]+t*(r[0]-l[0])-a.cx*out,l[1]+t*(r[1]-l[1])+y,l[2]+t*(r[2]-l[2])-a.cz*out];
  b.tint('#484645');
  strip(b,'stone',a,c,()=>e,-.18,()=>e,h,front);
  const rows = plaster ? 2 : 3;
  for (let i = 0; i < rows; i++) {
    const y = h*i/rows, top = y+h/rows-.021;
    for (let t = 0; t < 1;) {
      const u = Math.min(1,t+(t===0 && i%2 ? .11 : .18)+random()*.11);
      const d = .02+random()*.035, v = u-.004;
      b.tint(random()>.53 ? '#89857c' : '#aa9d8f').colour.multiplyScalar(.73+random()*.27);
      b.face('granite',[point(t,y,d),point(v,y,d),point(v-.008,top,d),point(t+.007,top,d)],front(a));
      t = u;
    }
  }
  b.tint('#b6ab99');
  strip(b,'stone',a,c,()=>e-.11,h,()=>e-.11,h+.11,front);
  strip(b,'stone',a,c,()=>e-.11,h+.11,()=>e+.5,h+.11,()=>UP);
  if (plaster) {
    b.tint('#e8d6af');
    strip(b,'tsuiji',a,c,()=>e+.04,h+.1,()=>e+.04,2.36,front);
    for (const y of [1.94,2.12]) {
      b.tint('#fff1d8');
      strip(b,'tsuiji',a,c,()=>e+.02,y,()=>e+.02,y+.076,front);
    }
    b.tint('#553e36');
    strip(b,'wall',a,c,()=>e+.04,2.36,()=>e-.4,2.36,()=>[0,-1,0]);
    b.tint('#413c44');
    strip(b,'roof',a,c,()=>e-.4,2.27,()=>e-.4,2.4,front);
    strip(b,'roof',a,c,()=>e-.4,2.4,()=>e+.34,2.86,s=>[-s.cx,1.6,-s.cz]);
    strip(b,'roof',a,c,()=>e+.34,2.86,()=>e+1.04,2.4,s=>[s.cx,1.6,s.cz]);
    b.frame(...at(a,e,.64), Math.atan2(a.cx,a.cz));
    b.tint('#644638').box('wall',-.074,.074,0,1.72,-.061,.16,'bt');
  } else if (a.p < 5960 || a.p >= 6580 && a.p < 6820) {
    b.tint('#835641');
    for (const y of [1.35,1.87]) {
      strip(b,'wall',a,c,()=>e+.16,y,()=>e+.16,y+.105,front);
      strip(b,'wall',a,c,()=>e+.16,y+.105,()=>e+.32,y+.105,()=>UP);
    }
    b.frame(...at(a,e+.16,1.14), Math.atan2(a.cx,a.cz));
    for (const x of [0,2]) {
      b.tint('#58392e').box('wall',x-.09,x+.09,0,.99,-.12,.12,'b');
      b.tint('#90836a').box('metal',x-.11,x+.11,.99,1.06,-.14,.14,'b');
    }
  }
  b.frame(0,0,0,0);
}

function planting(b: CityMeshBuilder, layout: PeriodCityLayout, s: Section) {
  const rand = seeded(hashInts(s.p,3181)), summer = layout.course.storySummer;
  const temple = s.p-JOKOJI, shrine = s.p-ATAGO, bell = s.p-TENNEIJI;
  // Leave the space beneath both roofs empty, including the skew of the rear hall.
  for (let row=0; row<4; row++) {
    if (row !== 0 && rand() < .34) continue;
    const d = [6.3,14,25,43][row]! + rand()*(row ? 9 : 4);
    if (d > s.reach-3 || (d<41 && temple>=-17 && temple<=22)
      || (d<20 && Math.abs(bell)<=10) || (d<37 && shrine>=-12 && shrine<=14)) continue;
    if (row===0 && (temple>=-32 && temple<0 || bell>=-28 && bell<0 || shrine>=-43 && shrine<0)) continue;
    const [x,y,z] = at(s,d,-.09);
    if (!periodCityPlantingClear(layout,x,z,2.8)) continue;
    const crown = rand(), maple = crown<.53, cedar = crown>.71;
    const species = maple ? FLORA_KIND.maple : cedar ? FLORA_KIND.cedar : FLORA_KIND.pine;
    const scale = (cedar ? .7 : 1.07) + rand()*.47 + row*.08;
    const gold = .5+.5*Math.sin(.046*s.p+row);
    const red = maple && !summer;
    b.plant(species,x,y,z,rand()*6.28,scale,red ? 1.02 : maple ? .18 : .12,
      red ? .105+.42*gold+rand()*.084 : maple ? .45 : .29+rand()*.11,red ? .036 : .087,Math.floor(rand()*1000));
  }
  if (Math.abs(temple)<12 || Math.abs(shrine)<12 || Math.abs(bell)<8) return;
  for (let i=0;i<3;i++) {
    const d = i===2 ? 2.52 : 5.7+rand()*2;
    const [x,y,z] = at(s,d,-.04);
    b.plant(FLORA_KIND.bush,x+s.cz*i,y,z-s.cx*i,rand()*6.28,i===2 ? .73+rand()*.53 : 1.6+rand()*.97,
      .19+rand()*.13,.32+rand()*.11,.082,Math.floor(rand()*1000));
  }
}

/** From the museum garden to the foot of Iimoriyama, short stretches of
 * plaster enclosure alternate with open views into the cedar stands. */
export function aizuGarden(b: CityMeshBuilder, layout: PeriodCityLayout, list: Section[], lantern: Lantern) {
  for (let i=0; i<list.length-1; i++) {
    const s = list[i]!, c = list[i+1]!, p = (s.p+c.p)*.5;
    const court = Math.abs(p-JOKOJI)<12 || Math.abs(p-ATAGO)<12 || Math.abs(p-TENNEIJI)<8;
    b.tint(court ? '#a39483' : '#727348');
    strip(b,'ground',s,c,()=>SIDEWALK,-.05,a=>a.reach-.25,-.05,()=>UP);
    if (!court) {
      const plaster = p < 5300 || p >= 5960 && p < 6212 || p >= 6460 && p < 6580;
      boundary(b,s,c,plaster);
      if (s.p%24===0 || Math.abs(s.p-JOKOJI)===12 || Math.abs(s.p-ATAGO)===12 || Math.abs(s.p-TENNEIJI)===8) {
        b.frame(...at(s,2.84,-.07),Math.atan2(s.cx,s.cz));
        light(b,lantern,plaster ? 1.07 : .93);
        b.frame(0,0,0,0);
      }
    }
    planting(b,layout,s);
    if (s.p === JOKOJI) templeCourt(b,s,lantern);
    if (s.p === TENNEIJI) {
      entryFrame(b,s,9.4,.29);
      belfry(b);
    }
    if (s.p === ATAGO) {
      entryFrame(b,s,8.8,.26);
      atago(b);
    }
    b.frame(0,0,0,0);
  }
}
