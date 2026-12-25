import type { CityMeshBuilder, Vec3 } from './geometry';
import { FLORA_KIND } from './flora';
import { hashInts, seeded } from './layout';
import { siteBoard } from './signs';

const STONE = '#a59b8c', LIME = '#d9c6aa', IRON = '#31353a', BRASS = '#c4934e';
const sides = [-1,1] as const;

/** The Kamo from the two crossings. The frame is centred under the deck,
 * +Z forward. The fluted bronze lanterns at Shijō give way to opal globes
 * and a lighter balustrade at Marutamachi. */
function standard(b: CityMeshBuilder, x: number, z: number, shijo: boolean, tall: boolean) {
  const y = tall ? 4.32 : 1.69;
  const collar = (h: number, radius: number, height: number, tint: string) =>
    b.tint(tint).cylinder('metal',x,h,z,radius,height,8);
  if (tall) {
    collar(1.24,.228,.64,IRON);
    collar(1.86,.15,y-1.86,IRON);
    for (const h of [1.85,2.01,y-.35,y-.24]) collar(h,.196,.071,BRASS);
  } else collar(1.26,.16,.45,IRON);
  const r = tall ? .476 : .305;
  collar(y-.18,r*.77,.18,IRON);
  collar(y-.045,r*1.12,.086,BRASS);
  const top = y + 2.02*r;
  if (shijo) {
    b.colour.setRGB(2.48,1.29,.48);
    b.cylinder('lamp',x,y,z,r,2.02*r,8,false);
    for (let i=0; i<8; i++) {
      const a = i*Math.PI/4, u = x+r*Math.cos(a), v = z+r*Math.sin(a);
      b.tint(IRON).box('metal',u-.032,u+.032,y,top,v-.032,v+.032,'bt');
    }
    collar(top-r*.32,r*1.03,.041,IRON);
    collar(top,r*1.31,.098,IRON);
    const rim = (i: number): Vec3 => [x+1.34*r*Math.cos(i*Math.PI/4),top+.09,z+1.34*r*Math.sin(i*Math.PI/4)];
    for (let i=0; i<8; i++) {
      const a = (i+.5)*Math.PI/4;
      b.tint('#475852').face('metal',[rim(i),rim(i+1),[x,top+.97*r,z]],[.57*Math.cos(a),.82,.57*Math.sin(a)]);
    }
    collar(top+.76*r,.091,.31,BRASS);
  } else {
    b.colour.setRGB(1.64,1.39,.93);
    for (let i=0; i<5; i++) b.cylinder('lamp',x,y+i*r*.4,z,r*Math.sqrt(1-((i-2)/2.5)**2),r*.405,10);
    collar(top-.052,r*.57,.09,IRON);
  }
  b.beacon(x,y+r,z,1.62,shijo ? .79 : 1.11,shijo ? .22 : .74,2.25*r);
}

function balustrade(b: CityMeshBuilder, side: -1|1, x: number, half: number, shijo: boolean) {
  const bays = shijo ? 8 : 10, pitch = half*2/bays;
  b.tint('#746d65').box('stone',x-.35,x+.35,-1.08,.23,-half,half,'b');
  b.tint(STONE).box('granite',x-.19,x+.19,.23,.42,-half,half,'b');
  b.tint(IRON).box('metal',x-.094,x+.094,.96,1.09,-half,half,'b');
  b.tint(shijo ? BRASS : LIME).box('floodlit',x-.108,x+.108,1.09,1.145,-half,half,'b');
  for (let i=0;i<=bays;i++) {
    const z = -half+i*pitch, end = i===0 || i===bays;
    const r = end ? .51 : .26;
    b.tint(STONE).box('granite',x-r,x+r,-.24,1.18,z-r,z+r,'b');
    b.tint(LIME).box('stone',x-r-.063,x+r+.063,1.18,1.3,z-r-.065,z+r+.065);
    if (end || i%2===1) standard(b,x,z,shijo,end || i%4===1);
    if (end) {
      const print = b.print;
      const u = x-side*(r+.024);
      b.print = [...siteBoard(shijo ? 'shijoBridge' : 'marutamachiBridge')];
      b.tint('#ffd285').side('sign',u,z-.47,z+.47,.52,1.013,-side as -1|1);
      b.print = print;
    }
    if (i===bays) continue;
    const bars = shijo ? 14 : 11;
    for (let j=1;j<bars;j++) {
      const t = z+j*pitch/bars;
      b.tint(IRON).box('metal',x-.043,x+.043,.42,.96,t-.033,t+.033,'bt');
      if (shijo && j%2===0) b.tint(BRASS).box('metal',x-.069,x+.069,.65,.79,t-.092,t+.092,'bt');
    }
  }
}

function bank(b: CityMeshBuilder, side: number, end: number, edge: number, reach: number, half: number, summer: boolean) {
  const lo = Math.min(side*edge,side*reach), hi = Math.max(side*edge,side*reach);
  const water = half-7.5;
  b.tint('#ad9c83').flat('ground',lo,hi,Math.min(end*water,end*half),Math.max(end*water,end*half),-3.18);
  b.tint(STONE).front('granite',lo,hi,-3.79,-3.18,end*water,-end as -1|1);
  b.tint('#7b776e').front('stone',lo,hi,-3.2,.05,end*half,-end as -1|1);
  b.tint('#9e978a').box('granite',lo,hi,.02,.95,end*half-.22,end*half+.22,'b');
  b.tint(LIME).box('stone',lo,hi,.94,1.04,end*half-.27,end*half+.27,'b');
  const random = seeded(hashInts(side,end,1926));
  for (let d=edge+6; d<reach-3; d+=8+random()*5) {
    const x = d*side;
    // The low walks stay clear through the middle. Willows at the toe
    // of the revetment and clumps of reeds follow the shallow edge.
    if (random()<.71) {
      const willow = random()<.75;
      b.plant(willow ? FLORA_KIND.willow : FLORA_KIND.maple,x,-3.24,end*(half-1.6),random()*6.28,
        1.02+.45*random(),willow || summer ? .21 : 1.12,willow || summer ? .41 : .21,.073,Math.floor(random()*999));
    }
    for (let j=0;j<4;j++) b.plant(FLORA_KIND.susuki,x+j*.68,-3.26,end*(water+.32+random()*.65),
      random()*6.28,.55+random()*.35,.41,summer ? .52 : .35,.12,Math.floor(random()*999));
    b.tint(IRON).cylinder('metal',x,.93,half*end,.071,1.25,6);
    b.colour.setRGB(1.8,.95,.28);
    b.cylinder('lamp',x,2.15,half*end,.24,.52,8);
    b.tint(IRON).cylinder('metal',x,2.66,half*end,.34,.115,8);
    b.beacon(x,2.4,half*end,1.27,.64,.16,.51);
  }
}

export function kamoBridges(b: CityMeshBuilder, edge: number, left: number, right: number,
  half: number, shijo: boolean, summer: boolean) {
  for (const side of sides) {
    const reach = side>0 ? left : right;
    if (reach-edge<4) continue;
    const x = side*(edge+.57);
    const low = Math.min(side*edge,side*reach), high = Math.max(side*edge,side*reach);
    b.tint('#ffffff').flat('water',low,high,7.5-half,half-7.5,-3.6);
    for (const end of sides) bank(b,side,end,edge,reach,half,summer);
    // Close the strip over the channel between the pavement and the railing.
    b.tint('#908478').box('stone',Math.min(side*(edge-.25),x),Math.max(side*(edge-.25),x),-.87,.054,-half,half,'b');
    balustrade(b,side,x,half,shijo);
  }
}
