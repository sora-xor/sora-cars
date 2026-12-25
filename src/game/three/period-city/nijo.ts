import type { CityMeshBuilder, Vec3 } from './geometry';

const WHITE = '#fff7e6', REVEAL = '#d9cbb6', EARTH = '#aa9275';
const OAK = '#674234', IRON = '#24222a', BRASS = '#c8a266';
const TILE = '#373649', LIP = '#858298', SHADOW = '#251f2a';
const sides = [-1, 1] as const;

/** The lower pitches of an irimoya roof. Each shrinks by the same distance
 * towards the ridge, so the eave lift carries around the four corners. */
function hips(b: CityMeshBuilder, z: number, w: number, d: number, eave: number, run: number, rise: number) {
  for (const end of [false,true]) for (const s of sides) {
    const span = end ? d : w;
    const outward: Vec3 = end ? [s,0,0] : [0,0,s];
    const p = (u: number, t: number, h = 0): Vec3 => [
      (end ? s : u)*(w-run*t),
      eave + h + rise*t*(.41+.59*t) + .76*u**6*(1-t)**2,
      z + (end ? u : s)*(d-run*t),
    ];
    const n = Math.ceil(span / (!end && s>0 ? 1.6 : .67));
    for (let i=-n;i<n;i++) {
      const a=i/n, c=(i+1)/n;
      for (const t of [0,.5]) {
        const v = rise*(.41+1.18*(t+.25)), len = Math.hypot(v,run);
        const normal: Vec3 = [outward[0]*v/len,run/len,outward[2]*v/len];
        b.tint(i%3 ? TILE : '#464659').face('roof',[p(a,t),p(c,t),p(c,t+.5),p(a,t+.5)],normal);
      }
      // Lifted lip, white fascia, dark cedar soffit. A glint at the end of each roll.
      b.tint(LIP).face('roof',[p(a,0),p(c,0),p(c,0,-.15),p(a,0,-.15)],outward);
      b.tint(REVEAL).face('floodlit',[p(a,0,-.15),p(c,0,-.15),p(c,0,-.29),p(a,0,-.29)],outward);
      b.tint(SHADOW).face('wall',[p(a,0,-.29),p(c,0,-.29),p(c,1,-.35),p(a,1,-.35)],[0,-1,0]);
      if (end || s<0) {
        const tip = (a+c)/2;
        b.tint('#aca7b3').face('roof',[p(a,0),p(tip,0,.093),p(c,0)],outward);
      }
    }
    // The hip rolls meet at a single raised seam, with a turned-up cap
    // out over the corner. Only one of the two faces carries the cap.
    for (const corner of sides) {
      for (const t of [0,.5]) {
        const inset = (u: number) => corner * (1 - .27/(span-run*u));
        b.tint('#69677d').face('roof',[p(corner,t,.22),p(inset(t),t),p(inset(t+.5),t+.5),p(corner,t+.5,.22)],outward);
      }
      if (!end) {
        const [x,y,edge] = p(corner,0);
        const cx=x-.16*corner, cz=edge-.16*s;
        b.tint(TILE).box('roof',cx-.16,cx+.16,y-.06,y+.42,cz-.16,cz+.16,'');
        b.tint(LIP).box('roof',cx-.12,cx+.12,y+.42,y+.56,cz-.12,cz+.12,'b');
      }
    }
  }
}

/** The crested gable sits above the hips. Its ridge runs along the gate
 * and across the short axis of the turret, revealing a gable to the road. */
function gable(b: CityMeshBuilder, z: number, w: number, d: number, base: number, rise: number, across: boolean) {
  // The gable is set back from the edge of the lower roof. Seat it on a
  // continuous plate, including the strip below the projecting bargeboard.
  const halfX = across ? w : d, halfZ = across ? d : w;
  b.tint(SHADOW).box('roof',-halfX,halfX,base-.33,base+.031,z-halfZ,z+halfZ,'');
  // u follows the ridge. v runs from the eave to the spine.
  const p = (u: number, v: number, s: number, h = 0): Vec3 => {
    const x = u*w, depth = (1-v)*d*s;
    const y = base + rise*v*(.79+.21*v) + .27*v*u**6 + h;
    return across ? [x,y,z+depth] : [depth,y,z+x];
  };
  for (const s of sides) {
    const out: Vec3 = across ? [s,0,0] : [0,0,s];
    const inset = s*(1-.35/w);
    for (let i=-6; i<6; i++) for (const v of [0,.5]) {
      const a=i/6, c=(i+1)/6;
      const slope = (rise*(.79+.42*(v+.25))+.27*((a+c)*.5)**6)/d, scale = 1/Math.hypot(1,slope);
      b.tint(TILE).face('roof',[p(a,v,s),p(c,v,s),p(c,v+.5,s),p(a,v+.5,s)],
        across ? [0,scale,s*slope*scale] : [s*slope*scale,scale,0]);
    }
    for (const side of sides) {
      // White tympanum recessed behind a thick dark bargeboard.
      const low: Vec3 = across ? [inset*w,base,z] : [0,base,z+inset*w];
      b.tint(WHITE).face('floodlit',[p(inset,0,side),p(inset,.5,side),low],out);
      b.face('floodlit',[p(inset,.5,side),p(inset,1,side),low],out);
      for (const v of [0,.5]) {
        const band = (h: number, k: number) => [p(s,v,side,h),p(s,v+.5,side,h),p(s,v+.5,side,k),p(s,v,side,k)];
        b.tint(LIP).face('roof',band(.08,.2),out);
        b.tint(TILE).face('roof',band(-.2,.08),out);
        b.tint(REVEAL).face('floodlit',band(-.36,-.2),out);
        b.tint(OAK).face('wall',[p(s,v,side,-.36),p(s,v+.5,side,-.36),p(inset,v+.5,side,-.36),p(inset,v,side,-.36)],[0,-1,0]);
      }
    }
    const post = inset*w;
    b.tint(IRON);
    if (across) b.box('wall',post-.08,post+.08,base,base+rise,z-.13,z+.13,'bt');
    else b.box('wall',-.13,.13,base,base+rise,z+post-.08,z+post+.08,'bt');
    const [x,y,edge] = p(s,1,1);
    b.tint(TILE).box('roof',x-.28,x+.28,y-.2,y+.64,edge-.28,edge+.28);
    b.tint(BRASS).box('metal',x-.17,x+.17,y+.64,y+.77,edge-.17,edge+.17);
  }
  const point = (u: number, s: number, h: number): Vec3 => {
    const [x,y,c] = p(u,1,s,h);
    return across ? [x,y,c+s*.22] : [x+s*.22,y,c];
  };
  for (let i=-6; i<6; i++) {
    const a = i/6, c = (i+1)/6;
    for (const s of sides) {
      const normal: Vec3 = across ? [0,0,s] : [s,0,0];
      b.tint(TILE).face('roof',[point(a,s,-.12),point(c,s,-.12),point(c,s,.32),point(a,s,.32)],normal);
      b.tint(LIP).face('roof',[point(a,s,.32),point(c,s,.32),point(c,s,.48),point(a,s,.48)],normal);
    }
    b.face('roof',[point(a,-1,.48),point(a,1,.48),point(c,1,.48),point(c,-1,.48)],[0,1,0]);
  }
}

/** Shallow plaster surrounds over dark lattice. A few shutters have light
 * behind the bars. On the end elevations u is measured along Z. */
function grille(b: CityMeshBuilder, u: number, y: number, edge: number, end: -1|0|1, lit: boolean) {
  const box = (a: number, c: number, h: number, k: number, depth: number) => {
    if (end) b.box('floodlit',edge+(end<0 ? -depth : 0),edge+(end>0 ? depth : 0),h,k,u+a,u+c,end<0 ? 'r' : 'l');
    else b.box('floodlit',u+a,u+c,h,k,edge-depth,edge,'k');
  };
  const key = lit ? 'lamp' : 'wall';
  if (lit) b.colour.setRGB(1.28,.54,.19);
  else b.tint(IRON);
  if (end) b.side(key,edge+.017*end,u-.86,u+.86,y,y+1.36,end);
  else b.front(key,u-.86,u+.86,y,y+1.36,edge-.017);
  b.tint(REVEAL);
  for (let i=-2; i<=2; i++) box(i*.318-.057,i*.318+.057,y,y+1.36,.143);
  b.tint(WHITE);
  box(-1,1,y+1.36,y+1.51,.28);
  b.tint(EARTH);
  box(-.94,.94,y-.13,y,.21);
}

/** Battered cheek walls. Stagger the bed joints and return the split
 * granite around both corners of the opening. */
function abutment(b: CityMeshBuilder, s: -1|1) {
  const edge = (y: number) => .62 + .139*y;
  const outer = (y: number) => 12.08-.114*y;
  const x0 = 3.875;
  for (let i=0; i<6; i++) {
    const y = -.31+i*.89, top=y+.89;
    const row = (u: number, h: number, dz=0): Vec3 => [s*(x0+(outer(h)-x0)*u),h,edge(h)+dz];
    b.tint('#454047').face('stone',[row(0,y),row(1,y),row(1,top),row(0,top)],[0,.138,-.99]);
    b.tint('#93857b').face('granite',[row(1,y),row(1,top),row(1,top,8.5),row(1,y,8.5)],[s*.994,.114,0]);
    b.face('granite',[row(0,y),row(0,top),row(0,top,8.5),row(0,y,8.5)],[-s,0,0]);
    b.face('stone',[row(0,y,8.5),row(1,y,8.5),row(1,top,8.5),row(0,top,8.5)],[0,-.138,.99]);
    const n = i%2 ? 6 : 5;
    for (let k=0;k<n;k++) {
      const a = (k+.018)/n, c=(k+.98)/n;
      const value = .58 + ((i*19+k*31)%13)*.037;
      b.colour.setRGB(value,.819*value,.7*value);
      b.face('granite',[row(a,y,-.044),row(c,y,-.044),row(c-.008,top-.031,-.044),row(a+.009,top-.031,-.044)],[0,.138,-.99]);
    }
  }
  // A low tiled parapet at either side returns to the moat wall.
  const x=13.58*s;
  b.tint('#94877c').box('granite',x-2.42,x+2.42,-.27,.52,1.16,1.78);
  b.colour.setRGB(2.42,2.16,1.82);
  b.box('floodlit',x-2.42,x+2.42,.52,2.05,1.2,1.74,'bt');
  b.tint(TILE).box('roof',x-2.42,x+2.42,1.88,2.05,.75,2.15,'');
  b.gableRoof('roof',x-2.42,x+2.42,.75,2.15,2.05,.4,0);
  b.box('roof',x-2.42,x+2.42,2.4,2.67,1.34,1.56,'');
}

function entry(b: CityMeshBuilder, s: -1|1) {
  const jamb = 3.36*s;
  for (const z of [1.69,8.91]) {
    b.tint(OAK).box('wall',jamb-.53,jamb+.53,-.1,4.72,z-.55,z+.55,'bt');
    for (const y of [.04,.79,2.85,4.14]) {
      b.tint(IRON).box('metal',jamb-.56,jamb+.56,y,y+.29,z-.58,z+.58);
      for (const dx of [-.3,.3]) b.tint(BRASS).front('floodlit',jamb+dx-.078,jamb+dx+.078,y+.07,y+.22,z-.59);
    }
  }
  // Open leaves and iron straps folded against the inside faces.
  const inner=s<0 ? 1 : -1;
  b.tint(IRON).side('metal',s*2.77,2.2,8.37,.06,4.51,inner);
  for (let j=0;j<13;j++) {
    b.tint(j%2 ? OAK : '#553634').side('wall',s*2.75,2.24+.47*j,2.68+.47*j,.09,4.48,inner);
  }
  for (const y of [.13,1.21,3.42,4.19]) b.tint(IRON).side('metal',s*2.73,2.2,8.37,y,y+.22,inner);
  // Bracketed bronze lamps under the lintel, warm enough to read across the water.
  const x=s*4.66;
  b.tint(IRON).box('metal',x-.05,x+.05,4.05,4.48,.64,.76,'bt');
  b.box('metal',x-.086,x+.086,4.47,4.67,.61,1.22,'');
  for (const y of [3.1,3.99]) b.box('metal',x-.45,x+.45,y,y+.15,.32,1.09,'');
  b.colour.setRGB(2.3,1.12,.38);
  b.box('lamp',x-.34,x+.34,3.25,3.99,.38,1.02,'bt');
  for (const u of sides) for (const v of sides) {
    const a=x+.34*u, c=.7+.32*v;
    b.tint(IRON).box('metal',a-.035,a+.035,3.25,3.99,c-.035,c+.035,'bt');
  }
  b.beacon(x,3.63,.63,1.66,.71,.21,.85);
}

/** Higashi Ōtemon. Local zero is the crest where the crossing lands.
 * Leave the framed opening entirely clear under the upper storey. */
export function nijoGate(b: CityMeshBuilder) {
  for (const s of sides) {
    abutment(b,s);
    entry(b,s);
  }
  b.tint(OAK).box('wall',-6.21,6.21,4.54,5.24,.98,9.57,'');
  b.tint(IRON).box('metal',-5.95,5.95,4.67,5.09,.92,1.03,'');
  for (let i=-7; i<=7; i++) {
    const x=i*.78;
    b.tint(BRASS).front('floodlit',x-.071,x+.071,4.8,4.96,.89);
  }
  b.tint(SHADOW).box('wall',-11.82,11.82,4.94,5.54,1.12,10.2,'');
  for (let i=-9;i<=9;i++) {
    const x=i*1.25;
    b.tint(OAK).box('wall',x-.174,x+.174,5.05,5.52,.76,1.34,'');
    b.tint(EARTH).front('floodlit',x-.164,x+.164,5.15,5.42,.743);
  }
  b.colour.setRGB(2.42,2.16,1.82);
  b.box('floodlit',-11.78,11.78,5.52,9.62,1.26,10.14,'bt');
  b.tint(SHADOW).box('wall',-11.88,11.88,9.18,9.84,1.12,10.28,'');
  b.tint(REVEAL).box('floodlit',-11.85,11.85,5.47,5.69,1.08,10.27,'');
  b.colour.setRGB(2.42,2.16,1.82);
  b.box('floodlit',-3.85,3.85,5.23,8.57,.76,1.28,'');
  b.tint(TILE).box('roof',-4.13,4.13,8.53,8.71,.46,1.34,'');
  for (const x of [-8.74,-5.72,-2.42,0,2.42,5.72,8.74]) {
    const centre = Math.abs(x)<4;
    grille(b,x,6.54,centre ? .76 : 1.26,0,Math.abs(x)===2.42);
  }
  for (const s of sides) for (const z of [3.45,7.95]) grille(b,z,6.54,11.78*s,s,z>7);
  hips(b,5.7,13.32,5.7,9.43,2.7,1.52);
  gable(b,5.7,10.62,3,10.95,2.67,true);
}

/** The southeast turret, with a skirt of limewashed, splayed plaster.
 * Its two road-facing sides share the same shutter and eave rhythms. */
export function nijoTurret(b: CityMeshBuilder) {
  b.tint('#928783').box('granite',-6.61,6.61,-.33,.47,1.39,14.61);
  for (const s of sides) {
    const a = s*6.87, c = s*6.52;
    b.tint(REVEAL).face('floodlit',[[-6.87,.44,8+a],[6.87,.44,8+a],[6.52,1.84,8+c],[-6.52,1.84,8+c]],[0,.243,s*.97]);
    b.face('floodlit',[[a,.44,1.13],[a,.44,14.87],[c,1.84,14.52],[c,1.84,1.48]],[s*.97,.243,0]);
  }
  b.tint(IRON).box('metal',-6.91,6.91,.29,.45,1.09,14.91,'');
  b.colour.setRGB(2.42,2.16,1.82);
  b.box('floodlit',-6.52,6.52,1.84,5.84,1.48,14.52,'bt');
  b.tint(SHADOW).box('wall',-6.56,6.56,5.31,6.08,1.44,14.56,'');
  b.tint(REVEAL).box('floodlit',-6.63,6.63,1.83,2.02,1.37,14.63,'');
  b.colour.setRGB(2.42,2.16,1.82);
  b.box('floodlit',-4.94,4.94,6.21,10.6,3.06,12.94,'');
  b.tint(SHADOW).box('wall',-5,5,10.07,10.89,3,13,'');
  for (const [extent, y, count] of [[6.52,2.86,4],[4.94,7.87,3]]) {
    for (let i=0;i<count;i++) {
      const u = (i+.5)*2*extent/count-extent;
      grille(b,u,y,8-extent,0,y>6 && i===1);
      for (const s of sides) grille(b,8+u,y,s*extent,s,y<6 && i===1);
    }
  }
  hips(b,8,7.98,7.98,5.56,3.46,1.52);
  hips(b,8,6.39,6.39,10.32,3.13,1.77);
  gable(b,8,3.26,3.26,12.09,2.38,false);
}
