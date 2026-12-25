import type { CityMeshBuilder, Vec3 } from './geometry';

const INK = '#302932', IRON = '#292831', OAK = '#574138', COPPER = '#9b7f55';
const PLASTER = '#efe9d9', TILE = '#333541', LIP = '#686272';
const ends = [-1, 1] as const;

/** The real street sees the end of the range before its face. Return the
 * plaster, gable boards and ceramic ridge over each exposed end. */
function tiledRoof(b: CityMeshBuilder, x0: number, x1: number, eave: number, rise: number, half: number) {
  const peak = eave + rise;
  // A continuous plate closes the narrow space between the straight wall
  // head and the lifted corners of the eaves.
  b.tint(INK).box('wall',x0+.3,x1-.3,eave-.045,eave+.34,5.27-half,3.73+half,'');
  const roof = (x: number, t: number, side: number, drop = 0): Vec3 => {
    const end = Math.max(0, 1 - Math.min(x-x0, x1-x)/2.35);
    const lift = .45 * end * end;
    return [x, eave + rise*(.57*t+.43*t*t) + lift*(1-.72*t) - drop, 4.5 + side*half*(1-t)];
  };
  for (const side of ends) {
    // Only the roof facing the street needs individual rolls of tile.
    const count = Math.ceil((x1-x0)/(side===-1 ? .46 : 1.5));
    for (let k=0; k<count; k++) {
      const a = x0 + k*(x1-x0)/count, c = x0 + (k+1)*(x1-x0)/count;
      for (let j=0; j<4; j++) {
        const t = j/4, u = t+.25, v = rise*(.57+.86*(t+.125)), len = Math.hypot(v,half);
        const up: Vec3 = [0,half/len,side*v/len];
        b.tint(side===-1 && k%3===0 ? '#444252' : TILE).face('roof',
          [roof(a,t,side),roof(c,t,side),roof(c,u,side),roof(a,u,side)],up);
        if (side===-1) b.tint(LIP).face('roof',[roof(a,t,side,-.05),roof(a+.07,t,side,-.05),
          roof(a+.07,u,side,-.05),roof(a,u,side,-.05)],up);
      }
      const edge = (low: number,high: number) =>
        b.face('roof',[roof(a,0,side,low),roof(c,0,side,low),roof(c,0,side,high),roof(a,0,side,high)],[0,0,side]);
      b.tint(LIP); edge(0,.12);
      b.tint(INK); edge(.12,.33);
      b.tint('#866751').face('wall',[roof(a,0,side,.33),roof(c,0,side,.33),roof(c,.32,side,.33),roof(a,.32,side,.33)],[0,-1,0]);
    }
    const end = side===1 ? x1 : x0, inset = end - .36*side;
    for (const s of ends) for (let i=0; i<4; i++) {
      const t = i/4, u = t+.25;
      const floor = (f: number): Vec3 => [inset,eave,4.5 + s*half*(1-f)];
      b.tint(PLASTER).face('floodlit',[floor(t),floor(u),roof(inset,u,s),roof(inset,t,s)],[side,0,0]);
      b.tint('#a49a86').face('floodlit',[roof(end,t,s),roof(end,u,s),roof(end,u,s,.29),roof(end,t,s,.29)],[side,0,0]);
      b.tint(IRON).face('metal',[roof(end,t,s,.29),roof(end,u,s,.29),roof(end,u,s,.43),roof(end,t,s,.43)],[side,0,0]);
    }
    const x = inset + .07*side;
    b.tint(OAK).flat('wall',Math.min(end,end-side),Math.max(end,end-side),4.5-half,4.5+half,eave-.06,-1);
    b.tint(INK).box('wall',x-.08,x+.08,eave-.04,eave+.21,4.8-half,4.2+half,'');
    b.box('wall',x-.08,x+.08,eave,peak-.2,4.4,4.6);
    b.tint(LIP).box('roof',end<0 ? end : end-.6,end<0 ? end+.6 : end,peak+.12,peak+.54,4.25,4.75);
  }
  b.tint(TILE).box('roof',x0,x1,peak-.12,peak+.31,4.3,4.7);
  b.tint(LIP).box('roof',x0,x1,peak+.31,peak+.4,4.26,4.74);
}

/** Deep slatted openings, with pale projecting cheeks visible on approach. */
function grille(b: CityMeshBuilder, x: number, y: number, z: number) {
  b.tint(INK).box('wall',x-.81,x+.81,y,y+1.21,z-.08,z+.03,'');
  b.tint('#b3a99f');
  for (const side of ends) b.box('floodlit',x+.83*side-.07,x+.83*side+.07,y,y+1.21,z-.21,z);
  b.tint('#dfd4c2').box('floodlit',x-.96,x+.96,y+1.21,y+1.36,z-.29,z,'');
  for (let k=-2; k<=2; k++) {
    const px = x + k*.28;
    b.tint('#ae9d8d').box('floodlit',px-.045,px+.045,y,y+1.21,z-.17,z-.08,'bkt');
  }
}

function lantern(b: CityMeshBuilder, x: number, y: number, z: number) {
  b.tint(IRON).box('metal',x-.05,x+.05,y+.34,y+.52,z-.05,z+.58,'');
  b.tint(OAK).box('metal',x-.33,x+.33,y-.45,y-.35,z-.32,z+.32,'');
  b.tint(IRON).box('metal',x-.4,x+.4,y+.35,y+.49,z-.4,z+.4,'');
  b.colour.setRGB(2.15,1.04,.29);
  b.box('lamp',x-.265,x+.265,y-.35,y+.35,z-.26,z+.26,'bt');
  b.tint(INK);
  for (const k of ends) b.box('metal',x+k*.26-.034,x+k*.26+.034,y-.35,y+.35,z-.31,z-.22,'bt');
  b.box('metal',x-.27,x+.27,y-.027,y+.027,z-.29,z-.26);
  b.beacon(x,y,z,1.7,.8,.19,.82);
}

/** A compressed view of the Tetsumon and Hashiri-nagaya motif on the
 * rampart. The wing has dark pre-restoration tiles. The keep remains inland.
 * Origin is the crest at the water's edge, positive Z into the grounds. */
export function castleGate(b: CityMeshBuilder) {
  b.tint('#827b74').flat('stone',-2.71,2.71,.04,9,.028);
  for (const s of ends) {
    const x = s*11.45;
    b.tint('#897d78').box('granite',x-4.55,x+4.55,-.33,.82,1.3,7.7);
    b.tint(INK).box('wall',x-4.55,x+4.55,.82,1.95,1.43,7.57);
    b.tint(PLASTER).box('floodlit',x-4.55,x+4.55,1.95,4.87,1.48,7.52,'bt');
    b.tint('#b2a599').box('floodlit',x-4.55,x+4.55,1.84,2.02,1.31,7.69,'');
    for (let i=-4; i<=4; i++) {
      const post = x+i;
      b.tint(OAK).box('wall',post-.046,post+.046,.82,1.86,1.36,1.44,'bkt');
    }
    for (const offset of [-2.77,0,2.77]) grille(b,x+offset,2.51,1.48);
    tiledRoof(b,s<0 ? -16 : 6.99,s<0 ? -6.99 : 16,4.72,1.93,3.94);
    lantern(b,14.8*s,2.03,.76);

    // The iron straps follow the folded leaves back into the passage.
    const abutment = s*5.26, jamb = s*3.09;
    b.tint('#837975').box('granite',abutment-1.87,abutment+1.87,-.38,4.14,1.07,7.93,'bt');
    b.tint(OAK).box('wall',jamb-.39,jamb+.39,-.17,4.19,.76,8.16,'bt');
    for (let k=0; k<6; k++)
      b.tint(k%2 ? IRON : INK).side('metal',s*2.675,1.12+k*.44,1.54+k*.44,.04,3.99,s===1 ? -1 : 1);
    for (const h of [.1,1.05,2.97,3.86]) {
      b.tint(IRON).box('metal',jamb-.43,jamb+.43,h,h+.21,.71,8.2);
      b.tint(COPPER).front('metal',jamb-.064,jamb+.064,h+.04,h+.17,.686);
    }
    lantern(b,s*4.04,3.28,.51);
    for (const u of [3.09,4.89,6.6]) {
      const cx = u*s;
      b.tint(INK).box('wall',cx-.2,cx+.2,3.86,4.36,.57,1.31,'');
      b.tint('#765541').box('wall',cx-.35,cx+.35,4.13,4.36,.4,1.11,'');
    }
  }
  b.tint(INK).box('wall',-7.15,7.15,4.01,4.69,.68,8.32,'');
  b.tint(PLASTER).box('floodlit',-7.13,7.13,4.69,7.62,1,8,'bt');
  b.tint('#b8aa9a').box('floodlit',-7.25,7.25,4.65,4.83,.77,8.23,'');
  for (let i=-2; i<=2; i++) grille(b,i*2.74,5.4,1);
  for (const side of ends) for (const z of [2.84,6.16]) {
    b.tint(INK).side('wall',7.145*side,z-.69,z+.69,5.43,6.7,side);
    for (let i=-2; i<=2; i++)
      b.tint('#b5a79b').side('floodlit',7.2*side,z+.26*i-.048,z+.26*i+.048,5.43,6.7,side);
    b.tint(PLASTER).box('floodlit',side*7.21-.13,side*7.21+.13,6.68,6.82,z-.84,z+.84,'');
  }
  for (let i=-6; i<=6; i++) {
    const x = i*1.09;
    b.tint(OAK).box('wall',x-.1,x+.1,6.97,7.41,.18,1.1,'');
    b.tint('#bcb09f').front('floodlit',x-.1,x+.1,7.05,7.36,.17);
  }
  tiledRoof(b,-8.15,8.15,7.34,3.1,4.5);
}
