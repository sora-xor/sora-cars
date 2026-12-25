import type { CityMeshBuilder, Vec3 } from './geometry';
import { MOAT } from './layout';

const GRANITE = '#c6beb0', EDGE = '#e7dcca', IRON = '#2b3336', BRONZE = '#927148';
const HALF = 3.6, RAIL = HALF - .19;
const STONES = ['#bcb3a7', '#cfc4b3', '#b4afa4', '#d8cdbc', '#beb4a6'];

/** Iron standard, glazed hexagonal lantern, copper hood and finial. */
function lamp(b: CityMeshBuilder, x: number, y: number, z: number) {
  b.tint(GRANITE).box('granite', x-.46, x+.46, y-.1, y+1.14, z-.5, z+.5);
  b.tint(EDGE).box('granite', x-.51, x+.51, y+1.14, y+1.29, z-.54, z+.54);
  b.tint(IRON).cylinder('metal', x,y+1.29,z,.32,.2,8);
  b.cylinder('metal', x,y+1.49,z,.2,.63,8);
  b.cylinder('metal', x,y+2.12,z,.105,1.49,8,false);
  for (const h of [1.94,2.15,3.41]) b.tint(BRONZE).cylinder('metal', x,y+h,z,.22,.1,8);
  b.tint(IRON).cylinder('metal', x,y+3.57,z,.32,.14,6);
  const point = (i: number, h: number, r: number): Vec3 =>
    [x + r*Math.cos(i*Math.PI/3), y+h, z + r*Math.sin(i*Math.PI/3)];
  for (let i=0; i<6; i++) {
    const a = (i+.5)*Math.PI/3, c = Math.cos(a), s = Math.sin(a);
    const low = (k: number) => point(k,3.71,.29), high = (k: number) => point(k,4.48,.43);
    b.colour.setRGB(2.74,1.79,.83);
    b.face('lamp',[low(i),low(i+.9),high(i+.9),high(i)],[.988*c,-.155,.988*s]);
    b.tint(IRON).face('metal',[low(i+.9),low(i+1),high(i+1),high(i+.9)],[.988*c,-.155,.988*s]);
    b.face('metal',[point(i,4.54,.52),point(i+1,4.54,.52),point(i+1,4.82,.12),point(i,4.82,.12)],
      [.63*c,.78,.63*s]);
  }
  b.tint(BRONZE).cylinder('metal', x,y+4.48,z,.52,.06,6,false);
  b.cylinder('metal', x,y+4.8,z,.115,.28,6);
  b.beacon(x,y+4.1,z,2.52,1.56,.69,.74);
}

/** The stone bridge at the palace, in a frame at the road edge. The old
 * springing lay below the raised water of Real Tokyo. Give the roadway a
 * gentle crown, with both vaults returning below the new waterline. */
export function palaceBridge(b: CityMeshBuilder, wall: number): void {
  const span = wall - MOAT.bank;
  const at = (t: number) => MOAT.bank + span*t;
  const deck = (t: number) => .32 + 7.2*t*(1-t);
  const bays = 32, spring = -1.31;
  // A full width strip and two edge strips follow the same grade. The narrow
  // upper strip is the handrail. The gaps under it show through to the moat.
  for (let i=0; i<bays; i++) {
    const t = i/bays, u = (i+1)/bays;
    const z0 = at(t), z1 = at(u), h0 = deck(t), h1 = deck(u);
    const length = Math.hypot(z1-z0,h1-h0);
    const normal: Vec3 = [0,(z1-z0)/length,(h0-h1)/length];
    const strip = (x0: number, x1: number, height: number) =>
      b.face('granite',[[x0,h0+height,z0],[x1,h0+height,z0],[x1,h1+height,z1],[x0,h1+height,z1]],normal);
    b.tint(GRANITE);
    strip(-RAIL+.3,RAIL-.3,0);
    for (const side of [-1,1] as const) {
      const edge = (x: number, low: number, high: number, facing: number) =>
        b.face('granite',[[x,h0+low,z0],[x,h1+low,z1],[x,h1+high,z1],[x,h0+high,z0]],[facing,0,0]);
      const x = side*RAIL;
      b.tint(EDGE);
      edge(side*(HALF+.11),-.23,0,side);
      strip(x-.3,x+.3,0);
      b.tint('#958a7e');
      for (const direction of [-1,1]) edge(x+direction*.19,0,.16,direction);
      b.tint(GRANITE);
      strip(x-.19,x+.19,.16);
      for (const direction of [-1,1]) edge(x+direction*.24,.83,1.02,direction);
      b.tint(EDGE);
      strip(x-.24,x+.24,1.02);
      if (i===1 || i===30 || Math.abs(i-15.5)*(z1-z0)<.6) continue;
      const z = (z0+z1)/2, h = (h0+h1)/2, r = Math.min(.21,(z1-z0)*.43);
      b.tint(i%2 ? GRANITE : '#afa698').box('granite',x-.14,x+.14,h+.12,h+.88,z-r*.7,z+r*.7,'bt');
      b.tint(GRANITE).box('granite',x-.2,x+.2,h+.71,h+.85,z-r,z+r);
    }
  }
  // Pier and abutments. Masonry continues down below the water on all three.
  for (const [a,c] of [[0,3],[15,17],[29,32]] as const) {
    for (let i=a; i<c; i++) for (const side of [-1,1] as const) {
      const x = side*HALF, t = i/bays, u = (i+1)/bays;
      b.tint(STONES[i%5]!).face('granite',[[x,spring,at(t)],[x,spring,at(u)],
        [x,deck(u)-.23,at(u)],[x,deck(t)-.23,at(t)]],[side,0,0]);
    }
    const t = Math.max(.54/span, Math.min(1-.54/span, (a+c)/(2*bays)));
    for (const side of [-1,1]) lamp(b, side*RAIL, deck(t), at(t));
  }
  b.tint(GRANITE).front('granite',-HALF,HALF,spring,deck(0),at(0));
  // Wedge stones surround each opening. The outer arc meets the deck's
  // stations while the inner arc is inset, extending the ring down the jambs.
  for (const centre of [9,23]) {
    const arc = (i: number, inner: boolean) => {
      const d = (i-centre)/6, t = i/bays;
      const top = .94 + deck(t)-deck(centre/bays);
      return { z: at(t) - (inner ? d*.48 : 0),
        y: spring + (top-spring+(inner ? 0 : .47))*Math.sqrt(Math.max(0,1-d*d)) };
    };
    for (let i=centre-6; i<centre+6; i++) {
      const a = arc(i,true), c = arc(i+1,true), outer = arc(i,false), next = arc(i+1,false);
      const dz = c.z-a.z, dy = c.y-a.y, length = Math.hypot(dy,dz);
      b.tint('#68666a').face('granite',[[-HALF,a.y,a.z],[HALF,a.y,a.z],[HALF,c.y,c.z],[-HALF,c.y,c.z]],
        [0,-dz/length,dy/length]);
      for (const side of [-1,1]) {
        const x = side*HALF;
        b.tint('#887f76').face('granite',[[x,outer.y,outer.z],[x,next.y,next.z],
          [x,deck((i+1)/bays)-.23,next.z],[x,deck(i/bays)-.23,outer.z]],[side,0,0]);
        b.tint(STONES[(i*3)%5]!).face('granite',[[x,a.y,a.z],[x,c.y,c.z],[x,next.y,next.z],[x,outer.y,outer.z]],[side,0,0]);
      }
    }
  }
}
