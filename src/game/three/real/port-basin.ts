import type { PortBatch } from './port-cranes';
import { seeded } from '../period-city/layout';

type V = readonly [number,number,number];
const white: V = [.28,.21,.22], lamp: V = [3.2,1.36,.31], dots: V = [6,3.52,1.05];
const shade: V = [.008,.007,.024], navy: V = [.017,.018,.064], steel: V = [.11,.086,.093];
const amber: V = [.95,.40,.165], ruby: V = [.59,.019,.009];

/** World-space dock geometry. In the skyline draw the local port uses
 * actual depth near the water, retaining parallax against the hills. */
function at(batch: PortBatch, worldX: number, worldZ: number, yaw: number, scale: number) {
  const c = Math.cos(yaw)*scale, s = Math.sin(yaw)*scale;
  function panel(colour: V, points: readonly V[], light = 1, surface = -1) {
    const i = batch.vertices.length / 3;
    for (const [x,y,z] of points) {
      batch.vertices.push(worldX + x*c + z*s, (y+2.2)*scale - 2.2, worldZ - x*s + z*c);
      batch.colors.push(colour[0]*light,colour[1]*light,colour[2]*light);
      batch.face.push(x,y,surface);
    }
    batch.indices.push(i,i+1,i+2, i,i+2,i+3);
  }
  function face(colour: V, x: number, y: number, z: number, w: number, h: number, light = 1) {
    panel(colour,[[x,y,z],[x+w,y,z],[x+w,y+h,z],[x,y+h,z]],light);
  }
  function box(colour: V, x: number, y: number, z: number, w: number, h: number, d: number) {
    const u=x+w,v=y+h,t=z+d;
    face(colour,x,y,z,w,h,.73); face(colour,x,y,t,w,h);
    for (const a of [x,u]) panel(colour,[[a,y,z],[a,v,z],[a,v,t],[a,y,t]],.54);
    panel(colour,[[x,v,z],[u,v,z],[u,v,t],[x,v,t]],1.35);
  }
  function beam(colour: V, [x,y,z]: V, [u,v,w]: V, width: number, light=1, surface=-1) {
    const r = width*.5/Math.max(.001,Math.hypot(x-u,y-v));
    const dx=(y-v)*r, dy=(u-x)*r;
    panel(colour,[[x+dx,y+dy,z],[x-dx,y-dy,z],[u-dx,v-dy,w],[u+dx,v+dy,w]],light,surface);
  }
  function ring(colour: V,x: number,y: number,r: number,rise: number, n=12) {
    for(let k=0;k<n;k++) {
      const a=2*Math.PI*k/n, b=2*Math.PI*(k+1)/n;
      const l=x+r*Math.cos(a), m=r*Math.sin(a),u=x+r*Math.cos(b),v=r*Math.sin(b);
      panel(colour,[[l,y,m],[u,y,v],[u,y+rise,v],[l,y+rise,m]],.54+.36*Math.cos(a));
    }
  }
  return {panel,face,box,beam,ring};
}
type Dock = ReturnType<typeof at>;

/** Decagonal steel truss, tapered over the first nine levels, with a lantern
 * deck above the two observation galleries. Keep the sky between the struts. */
function tower({ring,box,beam}: Dock) {
  const joint = (k:number, floor:number): V => {
    const a = k*Math.PI/5+.22;
    const r = 4.3 + 8*(1-floor/10)**2;
    return [r*Math.cos(a),8.2*floor,r*Math.sin(a)];
  };
  box(navy,-14,-2.6,-14,28,8.2,28);
  box(steel,-14.2,5.61,-14.2,28.4,.55,28.4);
  box(steel,-1.1,5,-1.1,2.2,80,2.2);
  for (let i=0;i<10;i++) for (let k=0;k<10;k++) {
    const lit = k<5 ? 1 : .28;
    const a=joint(k,i), b=joint(k+1,i), c=joint(k+1,i+1), d=joint(k,i+1);
    beam(amber,a,d,.64,lit);
    beam(white,a,b,.46,lit);
    beam(amber,a,c,.29,lit*.74);
    if (k<5) beam(amber,b,d,.28,.72);
  }
  ring(white,0,82,5.3,2.2); ring(amber,0,84.2,7.15,1.35);
  ring(navy,0,85.55,6.8,8); ring(lamp,0,88.4,6.85,.88);
  ring(white,0,93.6,7.52,1.55);
  for(let i=0;i<18;i++) {
    const a = Math.PI*2*i/18, x=6.79*Math.cos(a),z=6.79*Math.sin(a);
    beam(lamp,[x,85.9,z],[x,93,z],.78);
  }
  ring(ruby,0,95.15,4.36,2.7); ring(lamp,0,97.85,2.84,2.46);
  beam(white,[0,100,0],[0,109,0],.64);
  box([6,.15,.02],-.6,107.9,-.6,1.2,1.7,1.2);
}

/** A curved sheer and matching reflections let the bow read even against
 * the night sky. The promenade galleries have their own depth and railings. */
function liner({panel,face,box,beam,ring}: Dock, seed:number) {
  const rnd=seeded(seed);
  const breadth = (x:number) => 8.1 * (1 - Math.pow(Math.abs(x)/52, 5));
  const sheer = (x:number) => 6.4 + 2.4*Math.pow(Math.abs(x)/52, 4);
  for (const side of [-1,1]) {
    const point = (x:number,y:number,offset=0):V => [x,y,side*(breadth(x)+offset)];
    for (let i=0;i<18;i++) {
      const x=-52+104*i/18, q=x+104/18;
      const height=sheer(x), h=sheer(q);
      panel(navy,[point(x*.91,-3,-.83),point(q*.91,-3,-.83),point(q,h),point(x,height)],.91+.12*Math.sin(i*2.2),-3);
      panel(white,[point(x,height),point(q,h),point(q,h+.92),point(x,height+.92)]);
      panel(steel,[point(x,height+.92),point(q,h+.92),[q,h+.92,0],[x,height+.92,0]]);
      beam(white,point(x,height+1.76),point(q,h+1.76),.11);
      beam(white,point(x,height),point(x,height+1.76),.12);
      if(i>0 && i<17) {
        for(const f of [.21,.64]) {
          const t=x+f*(q-x);
          face(rnd()>.19 ? lamp : steel,t,5.05,side*(breadth(t)+.22),.69,.59,.67+rnd());
        }
      }
    }
  }
  for (const k of [0,1,2]) {
    const w=[72,57,39][k]!, d=6.81-.59*k, y=7.4+3.37*k;
    const x=-w*.5 + k*1.1;
    box(white,x,y,-d,w,3.37,2*d);
    box(steel,x-.24,y+2.81,-d-.64,w+.48,.45,2*d+1.28);
    for (const side of [-1,1]) {
      const g = side*(d+.08);
      face(shade,x+.3,y+.82,g,w-.6,1.75);
      for(let q=x+1;q<x+w-1;q+=2.14) {
        face(rnd()>.21 ? lamp : steel,q,y+1,g+side*.05,1.42,1.36,.25+rnd());
        if(k===0) beam(steel,[q,y,g+.49*side],[q,y+2.88,g+.49*side],.13);
      }
      beam(white,[x,y+.85,g+.52*side],[x+w,y+.85,g+.52*side],.135);
    }
  }
  // Painted stripes on the fluted funnel, a shadow at the open mouth.
  ring(shade,0,17.46,3.15,8.8);
  ring(white,0,20.2,3.2,3.48);
  for (const y of [20.5,22.48]) ring(ruby,0,y,3.24,.78);
  ring(steel,0,26.24,3.46,.42);
  for (const x of [-32,29]) {
    beam(steel,[x,9,0],[x,29.6,0],.47);
    beam(amber,[x+.18,11,0],[x+.18,29.7,0],.19);
    beam(steel,[x-2.7,26,0],[x+2.7,26,0],.37);
    face(dots,x-.38,29.5,0,.76,.79);
    for(const d of [-1,1]) beam(steel,[x,27,0],[x+10*d,11,0],.14);
  }
  for (const [x,y,u,v,n] of [[-52,9,-32,29,13],[-32,29,29,29,30],[29,29,52,9,13]] as const) {
    const point=(t:number): V => [x+t*(u-x),y+t*(v-y)-Math.sin(t*Math.PI)*(v===y ? 6 : 1.5),0];
    for (let j=0;j<n;j++) {
      const a=point(j/n);
      beam(steel,a,point((j+1)/n),.083);
      face(dots,a[0]-.2,a[1]-.21,0,.47,.41);
    }
  }
}

/** A pair of smaller derricks on the far end of the pier. Their raised
 * jibs and the cables supporting them sit clear of the steamer’s masts. */
function derricks({box,beam,face}: Dock) {
  box(navy,-48,-3,-9,92,5,18);
  box(steel,-48,2,-9,92,.48,18);
  for(const x of [-25,20]) {
    const dir=x>0 ? 1 : -1;
    for(const z of [-3,3]) {
      for(const sign of [-1,1]) {
        beam(steel,[x+sign*8,2,z],[x+sign*2,17,z],1.41);
        beam(steel,[x+sign*6,6,z],[x-sign*2,14,z],.68);
        beam(steel,[x+sign*3,17,z],[x,29,z],.93);
      }
      const tip: V=[x+dir*18,38,z];
      beam(steel,[x,17,z],tip,.76);
      beam(steel,[x,21.4,z],tip,.68);
      beam(steel,[x,29,z],tip,.31);
      beam(steel,[x-dir*5,20,z],[x,29,z],.4);
      beam(steel,tip,[tip[0],13,z],.18);
      face(dots,tip[0]-.4,37.9,z,.85,.76);
    }
    box(steel,x-7,16,-4,14,5,8);
    box(navy,x-6.9,16.8,-4.1,13.8,1.9,8.2);
    for(let i=-3;i<=3;i++) face(lamp,x+i*1.52,17.4,4.18,.89,.76);
    box(ruby,x-.62,29,-.8,1.25,1.4,1.6);
    for(let i=-4;i<=4;i++) box(amber,x+i*4,2.4,7,.48,.96,.48);
  }
}

/** In model space. Reflected rays cross the rows at different depths. */
export const PIER_LIGHTS = {
  fender: { pitch: 6, z: -12.3, centre: -.225 },
  truss: { pitch: 59 / 28, start: -19, depth: 5, spans: 28, y: 25.72 },
  platform: { x: 6.85, y: 14.63, depth: 5.31 },
} as const;

/** Inside the first bend the port is in view from three directions. The
 * rails, braced legs and both faces of the boom stand apart, so one truss
 * can be seen through the other as the player rounds the end of the dock. */
function eastPier({box,panel,face,beam}: Dock) {
  const rust: V = [.119,.022,.017], gold: V = [1.52,.31,.018], red: V = [8,.006,.002];
  const flood: V = [11,5.1,1.19], iron: V = [.028,.016,.029];
  const cargo: V[] = [[.14,.014,.035],[.02,.041,.18],[.049,.046,.096],[.024,.085,.109],[.16,.042,.014]];
  const top = 2.86;
  box(navy,-16,-3,-12,65,5.32,21);
  box(steel,-16,2.32,-12,65,top-2.32,21);
  panel(navy,[[-16,-3,-12.1],[49,-3,-12.1],[49,2.32,-12.1],[-16,2.32,-12.1]],1,-6);
  const { fender, truss, platform } = PIER_LIGHTS;
  for (let x=-12; x<49; x+=fender.pitch) {
    face(shade,x-1,-1.7,-12.22,1.48,4.46);
    face(x%(3*fender.pitch) ? lamp : dots,x+fender.centre-.425,2,fender.z,.85,.65);
  }
  // Eight-foot boxes on the apron. Face coordinates are in the same
  // corrugation and letter panel grid as the deep-water berths.
  const load = (x:number,y:number,z:number,ink:V) => {
    const u=x+12.18, v=y+2.64, d=z+2.48;
    panel(ink,[[x,y,z],[u,y,z],[u,v,z],[x,v,z]],1,-2);
    panel(ink,[[x,y,d],[u,y,d],[u,v,d],[x,v,d]],.67,-2);
    for (const t of [x,u]) panel(ink,[[t,y,z],[t,v,z],[t,v,d],[t,y,d]],.51);
    panel(ink,[[x,v,z],[u,v,z],[u,v,d],[x,v,d]],1.7);
  };
  for (const [x,stack] of [[-6.2,[1,4,0]],[6.2,[3,2]],[18.6,[1,3,0,1]],[31,[0,1,2]]] as const) {
    stack.forEach((ink,j) => load(x,top+2.72*j,-10.9,cargo[ink]!));
  }
  for (const sign of [-1,1]) {
    const x=sign*9;
    box(shade,x-1.5,top,-6,3,1.87,12);
    box(rust,x-1.24,4.73,-6.4,2.48,.62,12.8);
    box(rust,sign*7.8-.38,15.3,-5.5,.76,.6,11);
    // Shadow side of the main columns, visible when the truss is end-on.
    for (const z of [-5,5]) panel(rust,[[x,5,z-1],[x,5,z+1],[sign*6,29,z+1],[sign*6,29,z-1]],.34,-5);
    for (const z of [-1,1]) beam(rust,[x,5,5*z],[sign*7.8,15,-5*z],.47);
  }
  for (const z of [-truss.depth,truss.depth]) {
    // The work lamps rake across the inner edges of the two webs. Keep the
    // far one in silhouette through the lattice instead of doubling the light.
    const lit = z<0 ? 1 : .29;
    const edge = z + Math.sign(z)*.06;
    const flange = (colour: V, x:number, y:number, u:number, v:number, width:number) =>
      beam(colour,[x,y,edge],[u,v,edge],width,lit,-5);
    for(const sign of [-1,1]) {
      const foot=sign*9, shoulder=sign*6;
      beam(rust,[foot,5,z],[shoulder,29,z],1.46,lit,-5);
      flange(gold,foot-sign*.57,5,shoulder-sign*.57,29,.28);
      flange(steel,foot+sign*.61,5,shoulder+sign*.61,29,.23);
      for (let i=1;i<8;i++) {
        const x=foot-sign*i*.375, y=5+i*3;
        flange(amber,x-.79,y,x+.79,y,.21);
      }
      beam(iron,[shoulder,29,z],[0,42,z],.91,lit);
      beam(rust,[shoulder-sign*.35,29,edge],[0,42,edge],.3,lit);
      beam(iron,[sign*7.5,15,z],[sign*2,26,z],.68,lit);
      flange(amber,sign*7.26,15,sign*1.76,26,.22);
      for (const end of (sign<0 ? [-19,-13] : [17,39])) {
        beam(shade,[0,42,z],[end,29,z],.34);
        beam(amber,[0,41.8,edge],[end,28.8,edge],.15,lit*.82);
      }
      const x=sign*platform.x, depth=Math.sign(z)*platform.depth;
      face(iron,x-.66,platform.y-.34,edge,1.32,.79);
      face(flood,x-.44,platform.y-.23,depth,.88,.46,lit);
    }
    // Machinery platform and the access stairs along the inside column.
    beam(rust,[-8,15.5,z],[8,15.5,z],.85,lit,-5);
    flange(gold,-8,15.14,8,15.14,.18);
    flange(amber,-8,16.68,8,16.68,.13);
    for (let i=-6;i<=6;i+=2) beam(rust,[i,15.5,z],[i,16.68,z],.14,lit);
    for(let i=0;i<5;i++) {
      const x=8.73-i*.26, y=5+i*2.05;
      flange(amber,x-(i%2 ? 3.5 : 0),y,x-(i%2 ? .22 : 3.72),y+2.05,.26);
    }
    // The trolley runs below the web of the beam, clear of the stays.
    for(const y of [26.4,29]) {
      beam(iron,[-19,y,z],[40,y,z],.83,lit,-5);
      flange(y<29 ? gold : amber,-19,y-.31,40,y-.31,.22);
    }
    // Unlit safety rail above the boom and the power festoon underneath.
    beam(iron,[-19,30.4,z],[40,30.4,z],.17);
    const { pitch } = truss;
    for(let i=0;i<truss.spans;i++) {
      const x=truss.start+i*pitch;
      beam(i%2 ? amber : rust,[x,i%2 ? 29 : 26.4,z],[x+pitch,i%2 ? 26.4 : 29,z],.34,lit,-5);
      if(i%2===1) {
        beam(iron,[x,29,z],[x,30.4,z],.16);
        if (x>-10 && x<26) {
          beam(shade,[x-pitch,26,z],[x,24.84,z],.16);
          beam(shade,[x,24.84,z],[x+pitch,26,z],.16);
        }
      }
      if(i%4===1) {
        face(iron,x-.59,truss.y-.32,z*.982,1.18,.75);
        face(flood,x-.36,truss.y-.22,z,.72,.44,lit);
      }
    }
  }
  box(steel,-8,15.09,-5,16,.32,10);
  box(rust,-.76,41.5,-5.65,1.52,1,11.3);
  // Tie the two webs together at the trolley stops. The end plates carry
  // a warning light on each side, both visible when the pier turns away.
  for (const x of [truss.start,40]) {
    box(iron,x-.35,26.08,-5.14,.7,3.32,10.28);
    box(rust,x-.46,26.12,-5.23,.92,.22,10.46);
  }
  for (let i=0;i<truss.spans;i+=2) {
    const x=truss.start+i*truss.pitch;
    const z=i%4 ? 5 : -5, end=x+2*truss.pitch;
    panel(iron,[[x,26.26,z],[x+.41,26.26,z],[end+.41,26.26,-z],[end,26.26,-z]]);
  }
  for(const x of [-19,0,40]) {
    const y=x ? 29 : 42.5;
    box(shade,x-.41,y,-5.25,.82,.65,.96);
    box(red,x-.38,y+.65,-5.35,.76,.94,.83);
    box(shade,x-.41,y,4.29,.82,.65,.96);
    box(red,x-.38,y+.65,4.52,.76,.94,.83);
  }
  // Counterweight, machinery house and a window strip under its cap.
  box(shade,-18,24.44,-4.96,6,3.4,9.92);
  box(iron,-17,29,-4.65,9.4,3.85,9.3);
  box(steel,-17.36,32.85,-5.1,10.12,.43,10.2);
  box(shade,-16.6,33.28,-3.9,3.26,1.08,4.1);
  box(iron,-10.71,33.28,-3.03,1.29,1.68,1.25);
  for (const z of [-4.71,4.71]) for(let k=0;k<4;k++) {
    const x = -16.4 + k*2.2;
    face(lamp,x,30.5,z,1.49,1.04,[.56,.18,.73,.34][k]);
    face(iron,x+.65,30.5,z*1.01,.18,1.04);
    face(gold,x,31.41,z*1.01,1.49,.16,.83);
  }
  // Loaded spreader with four cables and a glazed operator cab.
  const trolley=29;
  box(steel,trolley-2.9,24.86,-5.67,5.8,1.38,11.34);
  box(rust,trolley-2.7,22.52,-5.12,2.7,2.46,2.6);
  box(lamp,trolley-2.75,23.18,-5.16,2.8,1.37,2.7);
  for (const x of [-2.68,-1.72,-.79,-.06]) face(iron,trolley+x,23.16,-5.25,.15,1.4);
  for (const x of [-2.37,2.37]) face(flood,trolley+x-.22,24.81,-5.72,.44,.43);
  for(const side of [-1,1]) for(const z of [-1.1,1.1]) {
    beam(z<0 ? white : steel,[trolley+side*2.42,25,z],[trolley+side*4.62,19.21,z],.25);
  }
  box(gold,trolley-5.5,18.63,-1.36,11,.58,2.72);
  load(trolley-6.09,15.99,-1.24,cargo[0]!);
}

/** Shared with the water shader. World x, z, heading and model scale. */
export const BASIN = {
  tower: [-163,-318,.09,.93],
  westLiner: [-91,-123,.39,.54],
  eastLiner: [50,61,-.43,.38],
  eastPier: [27.3,89,0,.32],
} as const;

export function openingBasin(batch: PortBatch) {
  derricks(at(batch,-212,-172,.91,.94));
  tower(at(batch,...BASIN.tower));
  liner(at(batch,...BASIN.westLiner), 41);
  liner(at(batch,...BASIN.eastLiner), 32);
  eastPier(at(batch,...BASIN.eastPier));
}
