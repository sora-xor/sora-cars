import type { CityMeshBuilder, Vec3 } from './geometry';
import { FLORA_KIND } from './flora';
import { hashInts, periodCityPlantingClear, seeded, type PeriodCityLayout, type PeriodOpenRun } from './layout';
import { at, strip, UP, type Section } from './open-ground';
import { roadPlantingClear } from './planting';
import { coffeeCounter } from './hibiya-cafe';
import { HIBIYA, nearestWalk, fountainBasin, bandstand } from './hibiya';

const STONE = '#938d88', COPING = '#c9bda6', BRONZE = '#324248', BRASS = '#ad8551';
const towards = (s: Section): Vec3 => [-s.cx, 0, -s.cz];
type Builder = CityMeshBuilder;

/** Road-normal frame, with local Z positive into the garden. */
function frame(b: Builder, s: Section, offset: number, rise = 0) {
  const v = at(s, offset, rise);
  b.frame(v[0], v[1], v[2], Math.atan2(s.cx, s.cz));
}

/** Stone gateposts with a recessed brick body, chamfered base and bronze crown. */
function pier(b: Builder) {
  b.tint(STONE).box('granite', -.76,.76,-.24,.39,-.76,.76);
  b.tint(COPING).box('stone', -.69,.69,.39,.57,-.69,.69);
  b.tint('#905342').box('wall', -.58,.58,.57,2.82,-.58,.58);
  for (const y of [.6,1.41,2.24,2.71]) b.tint('#b8a088').box('stone', -.61,.61,y,y+.1,-.61,.61);
  for (const side of [-1,1]) {
    const x = .514 * side;
    b.tint('#ba7557').box('wall', x-.065,x+.065,.57,2.82,-.606,-.57);
  }
  b.tint('#6a584d').box('granite', -.67,.67,2.82,2.96,-.67,.67);
  b.tint(COPING).box('stone', -.72,.72,2.96,3.13,-.72,.72,'');
  b.tint(BRONZE).box('metal', -.58,.58,3.13,3.27,-.58,.58);
  b.cylinder('metal',0,3.27,0,.32,.23,8);
  globe(b,0,3.5,.38);
}

function globe(b: Builder, x: number, y: number, r: number) {
  // Narrow latitudes at the cap and foot give the opal glass a round silhouette.
  b.colour.setRGB(1.84,1.22,.58);
  for (const i of [-1,0,1]) b.cylinder('lamp', x, y+(i+1)*r*.56, 0, r*(i ? .74 : 1), r*.56, 8);
  b.tint(BRONZE).cylinder('metal',x,y+1.68*r,0,.6*r,.09,8);
  b.beacon(x,y+.84*r,0,1.96,1.06,.42,r*1.76);
}

function parkLamp(b: Builder, twin: boolean) {
  b.tint('#635e58').cylinder('granite',0,-.15,0,.29,.47,8);
  b.tint(BRONZE).cylinder('metal',0,.3,0,.164,.91,8);
  b.cylinder('metal',0,1.18,0,.083,2.6,8);
  for (const y of [.45,1.21,3.52]) b.tint(BRASS).cylinder('metal',0,y,0,.183,.088,8);
  if (twin) {
    b.tint(BRONZE).box('metal',-.91,.91,3.58,3.7,-.082,.082,'');
    for (const side of [-1,1]) {
      b.face('metal', [[0,3,0],[side*.76,3.58,0],[side*.62,3.58,0],[0,3.12,0]], [0,0,-1]);
      globe(b,side*.76,3.71,.26);
    }
  }
  globe(b,0,3.78,.32);
}

/** A few flecks of flower colour on the lit face of the clipped shrubs.
 * Clusters share a colour, with occasional lighter petals at their edges. */
function azaleas(b: Builder, s: Section, size: number, flowers: boolean) {
  const roll = seeded(hashInts(s.p, 19, 294));
  const pink = Math.floor(s.p / 19) % 3;
  for (let j = 0; j < 3; j++) {
    const x = (j - 1) * 1.32, h = size * (.82 + .32 * roll());
    b.plant(FLORA_KIND.bush,x,-.02,0,roll()*6.28,h,.085,.22,.055,Math.floor(roll()*1e4));
    if (!flowers || roll() < .28) continue;
    for (let k = 0; k < 5; k++) {
      const side = (roll() - .5) * h * .91, v = (.36 + .34 * roll()) * h;
      const z = -h * .44 * Math.sqrt(Math.max(.08,1 - (v/h)**2 - (side/h)**2));
      const xx = x + side, r = .075 + roll() * .068;
      b.colour.setRGB(.54+.39*roll(),.08+.26*pink+.14*roll(),1);
      b.face('flower', [[xx-r,v-r*.8,z-r*.6],[xx+r,v-r*.8,z-r*.6],
        [xx+r,v+r*.8,z+r*.6],[xx-r,v+r*.8,z+r*.6]], [0,.6,-.8]);
    }
  }
}

// Keep a long sightline toward each structure. The near trees frame the view
// from the moving car, so the clear space on the approach is longer.
function opening(p: number, depth: number, anchor: number, radius: number) {
  return depth < 34 && p > anchor - radius - (depth < 20 ? 34 : 4) && p < anchor + radius;
}

function planting(b: Builder, layout: PeriodCityLayout, run: PeriodOpenRun, s: Section) {
  const kitanomaru = run.start < 800, shrine = run.district === 'shrine';
  const hibiya = run.side === -1 && !shrine;
  const p = s.p;
  const random = seeded(hashInts(p,run.side,1932));
  const spring = !layout.course.storySummer;
  for (const row of [0,1,2]) {
    if (row === 0 && (p % 12 || random() < .18)) continue;
    if (row > 0 && p % 8) continue;
    const d = [8.8,19,36][row]! + random() * [3.7,10,18][row]!;
    if (d + 4 > s.reach || p < run.start + 5 || p > run.end - 5) continue;
    if (shrine && (Math.abs(p - layout.street.torii!) < 17 || opening(p,d,layout.street.torii!,16))) continue;
    if (!shrine && kitanomaru && opening(p,d,409,9)) continue;
    if (hibiya && (opening(p,d,HIBIYA.fountain,12) || opening(p,d,HIBIYA.stage,12))) continue;
    if (!kitanomaru && !hibiya && (Math.abs(p-2530)<10 || opening(p,d,2592,9) || Math.abs(p-2724)<13)) continue;
    const [x,y,z] = at(s,d,-.12);
    if (!periodCityPlantingClear(layout, x, z, 3.1)) continue;
    // Keep a dark canopy behind the falling water and leave the finial clear of spires.
    const backdrop = hibiya && (Math.abs(p-HIBIYA.fountain-19)<24 || Math.abs(p-HIBIYA.stage-19)<25);
    const flower = spring && !backdrop && (row < 2) && (kitanomaru ? random()<.68 : hibiya && random()<.21);
    const kind = flower ? FLORA_KIND.sakura : row === 2 && !backdrop && random() < .22 ? FLORA_KIND.cedar
      : !row && !hibiya && random() < .6 ? FLORA_KIND.pine : FLORA_KIND.maple;
    const scale = (1.06 + random()*.44 + row*.36) * (kind === FLORA_KIND.cedar ? .58 : 1);
    b.plant(kind,x,y,z,random()*6.28,scale,flower ? 1.09 : .18,flower ? .69+random()*.15 : .37,flower ? .87 : .092,Math.floor(random()*10000));
    b.plant(FLORA_KIND.bush,x,y,z,random()*6.28,2+random()+row*.76,.11,.28,.09,Math.round(random()*1300));
  }
}

/** On the outside of the sharp bend the road normals spread out, leaving
 * a wide wedge between the last trees and the buildings along the cross street. */
function grove(b: Builder, layout: PeriodCityLayout, s: Section) {
  const roll = seeded(98205);
  const corner = 1.29;
  const world = (u: number, v: number) => [s.x + s.cz*u + s.cx*v, s.z - s.cx*u + s.cz*v] as const;
  const [frontX,frontZ] = world(37,15);
  b.frame(frontX,s.y-.06,frontZ,Math.atan2(s.cx,s.cz)+corner);
  coffeeCounter(b);
  b.frame(0,0,0,0);
  for (let row=0; row<4; row++) {
    const radius = 22 + 12*row;
    const n = 6 + 2*row;
    for (let i=0; i<n; i++) {
      const a = .16 + 1.74 * (i+roll()*.77)/n;
      const d = radius + 5*roll(), u = d*Math.sin(a), v = d*Math.cos(a);
      // Leave the sightline to the awning open. Continue the canopy behind it.
      if (u < 46 && v < 22) continue;
      const [x,z] = world(u,v);
      if (!roadPlantingClear(layout.course,x,z,5) || !periodCityPlantingClear(layout,x,z,4)) continue;
      const cedar = row >= 2 && roll() < .13;
      b.plant(cedar ? FLORA_KIND.cedar : FLORA_KIND.maple,x,s.y-.15,z,roll()*6.28,
        (1.16+roll()*.68+row*.19)*(cedar ? .42 : 1),.11,.23,.065,i+38*row);
      b.plant(FLORA_KIND.bush,x,s.y-.1,z,roll()*6.28,2.5+roll()*2,.079,.184,.04,i+31*row);
    }
  }
}

/** Timber slats and two iron end frames along the gravel walks. */
function bench(b: Builder) {
  b.tint(BRONZE);
  for (const x of [-1,1]) {
    for (const z of [-.21,.21]) b.box('metal',x-.042,x+.042,-.14,.49,z-.05,z+.05);
    b.box('metal',x-.05,x+.05,.45,1.1,.24,.32);
    b.box('metal',x-.05,x+.05,.39,.47,-.34,.34);
  }
  for (let i=0;i<4;i++) {
    b.tint(i%2 ? '#9e5836' : '#af6c46');
    b.box('wall',-1.19,1.19,.47,.54,-.32+i*.16,-.185+i*.16);
    if (i) b.box('wall',-1.19,1.19,.52+i*.15,.646+i*.15,.17,.24);
  }
}

/** The Yasukuni approach. Leave an opening in the tama-gaki and carry the
 * path between two rows of lanterns under the weathering-steel crossbeam. */
export function shrineWalk(b: Builder, layout: PeriodCityLayout, run: PeriodOpenRun, list: readonly Section[],
  lantern: (b: Builder, scale: number) => void) {
  const gate = layout.street.torii!;
  for (let i=0; i+1<list.length; i++) {
    const s=list[i]!, next=list[i+1]!, delta = s.p+2-gate;
    const path = Math.abs(delta)<=9;
    b.tint(path ? '#b9aa96' : '#4c6338');
    strip(b,path ? 'stone' : 'ground',s,next,()=>2, .012,()=>48,.012,()=>UP);
    planting(b,layout,run,s);
    if (path) continue;
    b.tint('#6b6262');
    strip(b,'granite',s,next,()=>3.69,-.13,()=>3.69,.46,towards);
    b.tint(COPING);
    strip(b,'stone',s,next,()=>3.64,.46,()=>3.64,.58,towards);
    strip(b,'stone',s,next,()=>3.64,.58,()=>4.18,.58,()=>UP);
    b.tint('#bcb3a3');
    strip(b,'granite',s,next,()=>3.8,1.29,()=>3.8,1.46,towards);
    strip(b,'granite',s,next,()=>3.8,1.46,()=>4.05,1.46,()=>UP);
    for (const t of [0,.25,.5,.75]) {
      const a = at(s,3.94,0), c = at(next,3.94,0);
      b.frame(a[0]+(c[0]-a[0])*t,a[1]+(c[1]-a[1])*t,a[2]+(c[2]-a[2])*t,Math.atan2(s.cx,s.cz));
      const r = t ? .132 : .195;
      b.tint(t ? '#afa697' : COPING).box('granite',-r,r,.55,t ? 1.53 : 1.75,-r,r);
      if (!t) b.tint(STONE).box('granite',-.23,.23,1.71,1.82,-.23,.23);
    }
    frame(b,s,5.25);
    azaleas(b,s,1.46,!layout.course.storySummer);
    if (s.p % 20 === 0 && Math.abs(delta)>22) {
      frame(b,s,7.1);
      lantern(b,1.32);
      b.beacon(0,2.03,0,1.1,.46,.129,.47);
    }
    b.frame(0,0,0,0);
  }
}

/** The front pair are visible either side of the opening. Beyond them,
 * the lamps recede at walking scale into the darker trees. */
export function shrineCourt(b: Builder, s: Section, lantern: (b: Builder, scale: number) => void) {
  for (const side of [-1,1]) {
    const x = side*11.2;
    b.tint('#69605c').box('granite',x-2,x+2,-.6,.41,-2,2);
    b.tint('#988879').box('granite',x-1.89,x+1.89,.4,.63,-1.89,1.89);
    for (const height of [1.35,2.15,17.98,20,23.5])
      b.tint('#513a2d').cylinder('metal',x,height,0,height<3 ? 1.57 : 1.3,.19,16);
    for (let i=0; i<16; i++) {
      const t = i * Math.PI/8;
      b.tint('#463630').cylinder('metal',x+1.67*Math.sin(t),.63,1.67*Math.cos(t),.071,.17,5);
    }
    b.tint('#43322c').box('metal',x-.47,x+.47,23.83,24.07,-1.34,1.34,'');
    b.tint('#b89e79').box('granite',side*9.8-.6,side*9.8+.6,-.55,3.86,-10.4,-9.2);
    b.tint('#827e79').box('granite',side*9.8-.7,side*9.8+.7,3.8,4.06,-10.5,-9.1);
  }
  const yaw = Math.atan2(s.cx,s.cz);
  for (const side of [-1,1]) {
    for (const offset of [6,17,26,35,44]) {
      const [x,y,z] = at(s,offset,side*.26);
      b.frame(x + side*7.71*Math.cos(yaw),y,z - side*7.71*Math.sin(yaw),yaw);
      lantern(b,1.56);
      b.beacon(0,2.4,0,1.42,.53,.13,.66);
    }
  }
  b.frame(0,0,0,0);
}

export function gardenWalk(b: Builder, layout: PeriodCityLayout, run: PeriodOpenRun, list: readonly Section[]) {
  const hibiya = run.side === -1;
  for (let i = 0; i + 1 < list.length; i++) {
    const s = list[i]!, next = list[i+1]!, p = s.p, centre = p+2;
    const entrance = hibiya ? nearestWalk(p) : run.start < 800 ? 409 : 2724;
    const span = hibiya ? 12 : 8;
    const distance = Math.abs(centre-entrance);
    b.tint(distance < span ? '#a79980' : '#556942');
    strip(b,distance < span ? 'stone' : 'ground',s,next,()=>1.67,-.05,a=>Math.min(64,a.reach-2),-.05,()=>UP);
    planting(b,layout,run,s);
    if (hibiya && p === HIBIYA.fountain) {
      frame(b,s,HIBIYA.depth);
      fountainBasin(b);
      b.frame(0,0,0,0);
    }
    if (hibiya && p === HIBIYA.stage) {
      frame(b,s,17.6);
      bandstand(b);
      b.frame(0,0,0,0);
    }
    if (hibiya && p === 4320) grove(b,layout,s);
    if (hibiya && distance === span-2) {
      frame(b,p < entrance ? next : s,9.4);
      bench(b);
      b.frame(0,0,0,0);
    }
    if (distance < span) continue;
    b.tint(STONE);
    strip(b,'granite',s,next,()=>3.64,-.13,()=>3.64,.46,towards);
    b.tint(COPING);
    strip(b,'stone',s,next,()=>3.58,.46,()=>3.58,.58,towards);
    strip(b,'stone',s,next,()=>3.58,.58,()=>4.27,.58,()=>UP);
    frame(b,s,5.22,.01);
    azaleas(b,s,1.44 + .22*Math.sin(.09*p),!layout.course.storySummer && (hibiya || p%16!==0));
    if (hibiya && distance < span + 4) {
      frame(b,p < entrance ? next : s,4.68);
      pier(b);
    } else if (p%24 === 0 && Math.abs(p-409)>12 && Math.abs(p-2530)>7) {
      frame(b,s,4.16,.53);
      parkLamp(b,hibiya);
    }
    b.frame(0,0,0,0);
  }
}
