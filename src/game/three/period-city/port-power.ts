import type { CityMeshBuilder, Vec3 } from './geometry';
import { poseAt, type PeriodCityLayout } from './layout';
import { printSlice, signPrint, verticalIndex, verticalWordSlice } from './signs';

/** Shore power for the ship berths. Wires follow the same local coordinate
 * system as the main street so the spans survive a chunk transition. */
export function dockPower(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number, start: number, end: number) {
  const position = (p: number) => {
    const a = poseAt(layout.course,p), d = a.width + 2.27;
    return { ...a, x: a.x+Math.cos(a.heading)*d, z: a.z-Math.sin(a.heading)*d };
  };
  const dark = '#342f3a', iron = '#8a7466', ceramic = '#a5927c';
  for (let p=Math.ceil((Math.max(start,from)-20)/40)*40+20;p<Math.min(end,to);p+=40) {
    const a = position(p), c = position(p+40);
    b.frame(a.x,a.y,a.z,a.heading);
    b.tint(dark).cylinder('metal',0,-.1,0,.156,10.86,8);
    b.tint(iron).cylinder('metal',0,-.06,0,.228,.79,8);
    for (const y of [.32,.9,1.38]) b.tint('#e39126').cylinder('metal',0,y,0,.166,.17,8,false);
    for (const y of [9.26,10.23]) {
      b.tint(iron).box('metal',-1.14,1.14,y,y+.116,-.23,-.096,'');
      b.box('metal',-.19,.19,y-.2,y+.24,-.31,.19);
      for (const x of [-.91,.91]) {
        b.tint(ceramic).cylinder('metal',x,y+.1,-.17,.083,.27,6);
        b.tint(dark).cylinder('metal',x,y+.17,-.17,.129,.072,6);
        if (p+40>=end) continue;
        const point = (t:number): Vec3 => {
          const reach = (q: typeof a) => q.x+x*Math.cos(q.heading)-.17*Math.sin(q.heading)-b.originX;
          const along = (q: typeof a) => q.z-x*Math.sin(q.heading)-.17*Math.cos(q.heading)-b.originZ;
          return [reach(a)*(1-t)+reach(c)*t,a.y*(1-t)+c.y*t+y+.37-t*(1-t)*(y>10?2.35:3.12),along(a)*(1-t)+along(c)*t];
        };
        for (let j=0;j<8;j++) b.wires.push(...point(j/8),...point((j+1)/8));
      }
    }
    b.tint(iron).box('metal',-.59,.1,7.53,7.67,-.2,.2);
    b.tint(dark).cylinder('metal',-.46,7.61,0,.313,.94,10);
    for(const y of [7.71,8.4]) b.tint(iron).cylinder('metal',-.46,y,0,.333,.072,10,false);
    b.box('metal',-1.45,.1,6.67,6.75,-.09,.08);
    b.tint(dark).box('metal',-1.91,-1.01,6.43,6.67,-.28,.28,'');
    b.colour.setRGB(3.9,1.81,.39);
    b.box('lamp',-1.82,-1.1,6.31,6.43,-.23,.23,'');
    b.beacon(-1.46,6.32,0,3.4,1.53,.32,.65);
  }

  // Low diamond weave along the transfer points. Open lengths between them
  // leave the ship crews their landing places and the driver a view of the sea.
  for (let p=Math.ceil(Math.max(start,from)/8)*8; p<Math.min(end-8,to); p+=8) {
    if (p%56>16 || p%72===0) continue;
    const a = position(p+4);
    b.frame(a.x,a.y,a.z,a.heading);
    for (const z of [-4,-2,0,2,4]) {
      b.tint(dark).box('metal',.58,.68,-.07,1.65,z-.051,z+.051);
      b.tint(iron).box('metal',.57,.69,1.6,1.68,z-.06,z+.06);
    }
    for (const y of [.24,1.54]) b.tint(iron).box('metal',.595,.665,y,y+.053,-4,4);
    for (const dir of [-1,1]) {
      b.tint(dark);
      for (let j=-25;j<=25;j++) {
        const at = j*.212;
        const lo = Math.max(-.63,-4-at), hi = Math.min(.63,4-at);
        if (hi<=lo) continue;
        const point = (t:number, d:number): Vec3 => [.604,.904+dir*t+d,at+t];
        b.face('metal',[point(lo,0),point(hi,0),point(hi,.014),point(lo,.014)],[-1,0,0]);
      }
    }
    const word = verticalIndex(p%56 ? '海運' : '倉庫'), [lo,hi] = verticalWordSlice(word,6);
    b.tint('#523b36').box('metal',.539,.625,.82,1.46,-1.53,-.34,'');
    b.colour.setRGB(0,.5,1);
    for(let j=0;j<2;j++) {
      const z=-1.49+j*.55;
      b.print=printSlice(signPrint('vertical',word),hi-(hi-lo)*(j+1)*.5,hi-(hi-lo)*j*.5);
      b.side('sign',.532,z,z+.55,.866,1.414,-1);
    }
  }
}

/** Iron shutters, divided panes and lit shelves. The original brick wall
 * stays behind the sashes. Shop lighting falls off before the upper windows. */
export function portSash(b: CityMeshBuilder, x: number, y: number, h: number, value: number, rand: () => number) {
  const top = y+h, iron = '#473945';
  b.tint(iron).box('metal',x-.76,x+.76,y-.076,top+.1,-.19,-.01);
  b.tint('#c7a692').box('stone',x-.85,x+.85,y-.14,y+.018,-.33,.015);
  b.box('stone',x-.84,x+.84,top-.02,top+.16,-.27,.015);
  const step=(h-.2)/4;
  for (let i=0;i<4;i++) {
    for (const dx of [-.646,.036]) {
      const l = value*(.72+.35*rand())*(.6+i*.17);
      b.colour.setRGB(l,.48*l,.15*l+.013);
      const bottom=y+.13+step*i;
      b.front('lamp',x+dx,x+dx+.61,bottom,bottom+step-.061,-.207);
      if (i<2 && rand()<.61) {
        const pile=.08+rand()*.48;
        b.colour.setRGB(l*.23,l*.16,.018);
        b.front('lamp',x+dx+.03,x+dx+.38+rand()*.19,bottom,bottom+step*pile,-.214);
      }
    }
  }
  if (rand()<.54) {
    b.tint(iron).box('metal',x+.77,x+1.29,y,top,-.13,.01);
    for (let yy=y+.14;yy<top;yy+=.22) b.tint('#764d46').front('metal',x+.806,x+1.265,yy,yy+.12,-.145);
  }
}

/** The striped ventilation stack stands behind the warehouse gable.
 * Two narrow service galleries surround the signal lamp above the shaft. */
export function signalStack(b: CityMeshBuilder, d: number) {
  for (let i=0;i<6;i++) {
    const red = i%2===1;
    b.colour.setRGB(red ? .22 : .28,red ? .015 : .18,red ? .018 : .17);
    b.cylinder('lamp',0,i*7.6,d,2.2,7.6,16,false);
    b.tint('#42384a').cylinder('metal',0,i*7.6,d,2.306,.225,16);
  }
  b.tint('#352e3c').cylinder('metal',0,45.6,d,3.36,3.58,16);
  for (const y of [45.8,47.76,48.7]) {
    b.colour.setRGB(3.46,1.03,.128);
    b.cylinder('lamp',0,y,d,3.54,.34,16,false);
    b.tint('#ac715c').cylinder('metal',0,y-.19,d,3.63,.17,16);
    b.beacon(0,y,d,4.4,1.73,.26,1.64);
  }
  b.tint('#692934').cylinder('metal',0,49.15,d,1.7,1.65,10);
  b.colour.setRGB(.053,3.87,2.16);
  b.cylinder('lamp',0,50.83,d,.76,1.39,9);
  b.beacon(0,51.5,d,.13,4.78,2.04,1.19);
}
