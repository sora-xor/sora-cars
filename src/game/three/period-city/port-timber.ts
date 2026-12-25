import { Vector3 } from 'three';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { poseAt, type PeriodCityLayout } from './layout';
import { QUAY, quad } from './open-ground';

const iron = '#282b39', ivory = '#f3dfba', oxide = '#ab4532';

/** The boats sit beyond the street lights. Bake the spill from their own
 * deck lamps into the paint, on the same dimmer as the lights themselves. */
function spill(b: CityMeshBuilder, colour: string, level: number) {
  b.tint(colour).colour.multiplyScalar(level);
  return b;
}

/** Local X along the keel, bow toward the approaching car. The deck rises
 * at the bow and the rubber rubbing strip follows the sheer all the way round. */
function hull(b: CityMeshBuilder, paint: string) {
  const sections = [[-12,1.9,2.23],[-11.2,3.13,2.15],[-9,3.8,2.07],[4,3.8,2.25],
    [7.6,3.43,2.6],[10.3,2.39,3.05],[12.1,.95,3.39],[12.4,0,3.45]] as const;
  for (let i=1;i<sections.length;i++) {
    const [x0,r0,y0] = sections[i-1], [x1,r1,y1] = sections[i];
    for (const s of [-1,1]) {
      const strip = (colour: string, h0: number, h1: number, h2: number, h3: number, out = 0, light = 0) => {
        const a = s*(r0+out), c = s*(r1+out);
        spill(b,colour,light || 1);
        quad(b,light ? 'lamp' : 'metal',[x0,h0,a],[x1,h1,c],[x1,h2,c],[x0,h3,a],[0,0,s]);
      };
      strip(oxide,-.48,-.48,.38,.38);
      strip(paint,.38,.38,y1,y0,0,.18);
      strip(iron,y0-.54,y1-.54,y1-.19,y0-.19,.085);
      strip(ivory,y0-.15,y1-.15,y1,y0,.02,.22);
    }
    quad(b.tint('#69554b'),'metal',[x0,y0,-r0],[x0,y0,r0],[x1,y1,r1],[x1,y1,-r1],[0,1,0]);
  }
  b.tint(paint).side('metal',-12,-1.9,1.9,-.48,2.23,-1);
  // A ribbed rubber fender wraps around the stem. The curved face and
  // cross lashings are visible just below the bridge on the Honmoku run.
  for (let rib = 0; rib < 9; rib++) {
    const z = (rib - 4) * .255, x = 12.63 - z * z * .26;
    spill(b,'#555365',.18 + .027 * rib).cylinder('lamp',x,2.18,z,.153,1.27 - .1 * z * z,7);
    for (const y of [2.39,3.12])
      spill(b,'#827165',.21).cylinder('lamp',x,y,z,.163,.065,7);
  }
  for (const s of [-1,1]) {
    // Two low fairleads and the pale gunwale just aft of the fender.
    spill(b,ivory,.19).box('lamp',9.56,10.13,3.02,3.31,s*1.68-.15,s*1.68+.15);
    b.tint(iron).side('metal',10.14,s*1.68-.098,s*1.68+.098,3.09,3.24,1);
    spill(b,ivory,.26);
    for (const [x,z,y] of [[6.6,3.23,2.49],[8.5,2.92,2.73],[10.4,2.15,3.06]] as const)
      b.cylinder('lamp',x,y,s*z,.05,.7,6);
    for (const y of [.33,.67]) {
      for (const [x0,z0,y0,x1,z1,y1] of [[6.6,3.23,2.49,8.5,2.92,2.73],[8.5,2.92,2.73,10.4,2.15,3.06]] as const) {
        quad(b,'lamp',[x0,y0+y,s*z0],[x1,y1+y,s*z1],[x1,y1+y+.06,s*z1],[x0,y0+y+.06,s*z0],[0,0,s]);
      }
    }
  }
}

/** Hanging tyres at the waterline and a striped life ring on the deckhouse. */
function ring(b: CityMeshBuilder, x: number, y: number, z: number, radius: number, life = false) {
  const point = (i: number, r: number): Vec3 =>
    [x+r*Math.cos(i*Math.PI/8),y+r*Math.sin(i*Math.PI/8),z];
  for (let i=0;i<16;i++) {
    if (life) spill(b,i%4===0 ? ivory : '#ff591a',.51);
    else b.tint('#181720');
    b.face(life ? 'lamp' : 'metal',[point(i,radius),point(i+1,radius),point(i+1,radius*.56),point(i,radius*.56)],[0,0,-1]);
  }
}

function tug(b: CityMeshBuilder, blue: boolean) {
  const paint = blue ? '#265a7e' : '#145751';
  hull(b,paint);
  for (const x of [-8,-5,-2,1,4]) {
    b.tint('#a0866e').front('metal',x-.05,x+.05,1.72,2.24,-3.92);
    ring(b,x,1.31,-3.95,.61);
  }
  // Raised engine casing, deckhouse and bridge brows.
  b.tint(paint).box('metal',-7,-3.6,2.04,3.2,-1.96,1.96);
  spill(b,'#ffc57f',.091).box('lamp',-4,6.38,2.06,4.76,-2.48,2.48);
  for (const z of [-1.61,0,1.61]) {
    b.tint(iron).side('metal',6.42,z-.48,z+.48,3.11,4.02,1);
    b.colour.setRGB(.49,.148,.046);
    b.side('lamp',6.44,z-.37,z+.37,3.21,3.92,1);
  }
  for (const x of [-3,-1.45,.1,1.65,3.2,4.75]) {
    b.tint(iron).front('metal',x-.15,x+.73,3.1,4.01,-2.5);
    b.colour.setRGB(x<0 ? .078 : .74,.19,.046);
    b.front('lamp',x-.06,x+.64,3.18,3.93,-2.53);
  }
  b.tint(iron).front('metal',-1.97,-.11,2.25,4.33,-2.55);
  spill(b,ivory,.068).front('lamp',-1.84,-.24,2.3,4.2,-2.56);
  ring(b,-1.04,3.31,-2.63,.53,true);
  spill(b,paint,.52).box('lamp',-4.32,6.69,4.61,4.89,-2.95,2.95,'');
  spill(b,ivory,.14).box('lamp',-.55,5.81,4.86,7.43,-2.27,2.27);
  b.tint(iron).box('metal',-.62,5.88,5.68,7.27,-2.34,2.34);
  for (let i=0;i<5;i++) {
    const light = [.32,.53,.4,.93,.51][i];
    b.colour.setRGB(light,light*.48,light*.18);
    const x = -.49+i*1.27;
    b.front('lamp',x,x+1.12,5.83,7.16,-2.37);
    const z = -2.24+i*.92;
    b.side('lamp',5.91,z,z+.79,5.83,7.16,1);
    // Top-hung windscreen wipers on the forward panes.
    b.tint(iron).face('metal',[[5.93,7.19,z+.4],[5.93,7.19,z+.45],[5.93,6.1,z+.16],[5.93,6.1,z+.11]],[1,0,0]);
    b.side('metal',5.93,z,z+.79,6.93,6.975,1);
  }
  spill(b,ivory,.23).box('lamp',-.97,6.31,7.34,7.61,-2.82,2.82,'');
  spill(b,paint,.63).box('lamp',-.99,6.33,7.56,7.75,-2.84,2.84);
  for (const s of [-1,1]) {
    b.tint(iron).box('metal',4.43,5.05,7.75,8.12,s*2.58-.19,s*2.58+.19);
    b.colour.setRGB(s<0 ? 1.85 : .04,s<0 ? .055 : 1.23,.074);
    b.cylinder('lamp',4.89,7.77,s*2.58,.23,.27,8);
  }
  spill(b,ivory,.24);
  for (const x of [-3.97,-2.48,-1,.49,1.97,3.45,4.93,6.41]) {
    b.box('lamp',x-.036,x+.036,4.88,5.69,-2.9,-2.8);
  }
  for (const y of [5.24,5.62]) {
    b.box('lamp',-4.02,6.46,y,y+.07,-2.91,-2.8);
    b.box('lamp',6.38,6.46,y,y+.07,-2.8,2.8);
  }
  for (const z of [-1.4,0,1.4,2.8]) b.box('lamp',6.38,6.46,4.88,5.69,z-.04,z+.04);
  // Banded exhaust and a crossed signal mast with a radar scanner.
  for (const [y,h,c] of [[4.88,1.96,iron],[6.84,1.05,blue ? '#e9a02f' : oxide],[7.89,.39,ivory],[8.28,.65,iron]] as const)
    spill(b,c,.57).cylinder('lamp',-2.58,y,0,1.06,h,12,false);
  b.tint(iron).cylinder('metal',-2.58,8.93,0,.71,.35,10);
  spill(b,ivory,.19).cylinder('lamp',1.31,7.72,0,.135,5.75,6);
  for (const y of [10,11.71]) b.box('lamp',1.2,1.42,y,y+.12,-1.85,1.85,'');
  b.box('lamp',2.95,3.65,7.74,8.41,-.37,.37);
  b.box('lamp',3.12,3.48,8.41,8.66,-1.45,1.45,'');
  b.colour.setRGB(3.6,2.05,.93);
  b.cylinder('lamp',1.31,13.46,0,.15,.27,8);
  b.beacon(1.31,13.64,0,3.6,2.05,.93,.49);
  for (const x of [-3.74,6.12]) {
    b.box('lamp',x-.23,x+.23,4.39,4.61,-2.85,-2.53,'');
    b.beacon(x,4.51,-2.74,3.6,2.05,.93,.56);
  }
}

/** A lighter with two loads of timber in the Shin-Yamashita log basin.
 * The cut ends face up the road. Vary the lengths individually, modelling
 * only the exposed bark on the perimeter of the stack. */
function lighter(b: CityMeshBuilder) {
  b.tint(oxide).box('metal',-14,14,-.45,.45,-4,4);
  b.tint(iron).box('metal',-14,14,.45,1.72,-4,4);
  b.tint('#b8946b').box('metal',-14,14,1.72,1.89,-4.12,4.12);
  for (const x of [-12, .43]) {
    for (let j=0;j<5;j++) for (let k=0;k<9-j;k++) {
      const y = 2.24+j*.61, z = (k-4+j*.5)*.7, end = x+11.1+((j*7+k*3)%5)*.11;
      const point = (px: number,i: number): Vec3 =>
        [px,y+.35*Math.cos(i*Math.PI/3),z+.35*Math.sin(i*Math.PI/3)];
      spill(b,['#dca771','#c48756','#ebbf8a'][(k+j*2)%3],.076+j*.05);
      for (let i=1;i<5;i++) b.face('lamp',[point(end,0),point(end,i),point(end,i+1)],[1,0,0]);
      if (!k || j===4 || k===8-j) {
        for (let i=0;i<6;i++) {
          const angle = (i+.5)*Math.PI/3;
          spill(b,j%2 ? '#83502f' : '#68412b',.19+.14*Math.cos(angle));
          quad(b,'lamp',point(x,i),point(end,i),point(end,i+1),point(x,i+1),[0,Math.cos(angle),Math.sin(angle)]);
        }
      }
    }
    for (const dx of [1,5.7,10.3]) for (const side of [-1,1])
      spill(b,oxide,.16).box('lamp',x+dx,x+dx+.24,1.88,5.11,side*3.41-.13,side*3.41+.13);
  }
  for (const x of [-13.4,13.4]) {
    spill(b,ivory,.22).cylinder('lamp',x,1.89,-3.64,.084,4.13,6);
    b.colour.setRGB(2.7,1.21,.47);
    b.cylinder('lamp',x,6,-3.64,.17,.34,8);
    b.beacon(x,6.18,-3.64,2.7,1.21,.47,.46);
  }
}

/** Group each hull and both mooring lines in the same streaming chunk.
 * Stations are measured from the end of Yamashita Park on both alignments. */
export function workboats(b: CityMeshBuilder, layout: PeriodCityLayout, from: number, to: number) {
  const park = layout.street.seaPark;
  if (!park) return;
  for (const [offset,depth,kind] of [[350,11,'tug'],[568,11,'lighter'],[954,13,'lighter'],[2828,11,'blue']] as const) {
    const p = park.to+offset;
    if (p<from || p>=to || layout.districtAt(p,1)!=='quay') continue;
    const a = poseAt(layout.course,p), d = a.width+depth;
    b.frame(a.x+d*Math.cos(a.heading),a.y+QUAY.level,a.z-d*Math.sin(a.heading),a.heading+Math.PI/2);
    const cargo = kind==='lighter';
    if (cargo) lighter(b);
    else tug(b,kind==='blue');
    for (const s of [-1,1]) {
      const x = s*(cargo ? 13 : 8), y = cargo ? 1.89 : s>0 ? 2.68 : 2.13;
      const z = cargo ? -3.07 : -2.65;
      b.tint(iron).cylinder('metal',x,y-.09,z,.16,.48,6);
      const post = poseAt(layout.course,Math.round(p/8)*8-s*16), off = post.width+3.7;
      const cleat = b.world(new Vector3(x,y+.25,z));
      const dx = post.x+off*Math.cos(post.heading)-cleat.x, dz = post.z-off*Math.sin(post.heading)-cleat.z;
      const line = (t: number): Vec3 => [cleat.x-b.originX+dx*t,cleat.y+(post.y+.48-cleat.y)*t-1.5*t*(1-t),cleat.z-b.originZ+dz*t];
      for (let i=0;i<6;i++) b.wires.push(...line(i/6),...line((i+1)/6));
    }
  }
}
