import { PAPER_LIGHT, type CityMeshBuilder, type Vec3 } from './geometry';
import { paperLamp } from './town-eaves';

const DARK = '#45292a', CYPRESS = '#a85b37', OAK = '#74412d', BRASS = '#d2a25c';
const TILE = '#484961', CAP = '#787787', STONE = '#a39b90';
const sides = [-1, 1] as const;

/** A skirt of tiles with four rising corners. Width and depth are measured
 * from the centre of the hip. The ends are as visible as the long eaves. */
function skirt(b: CityMeshBuilder, z: number, w: number, d: number, eave: number, hip: number, rise: number) {
  for (const s of sides) for (const end of [false, true]) {
    const out: Vec3 = end ? [s,0,0] : [0,0,s];
    const point = (u: number, t: number, lift = 0): Vec3 => {
      const h = eave + rise*t*(.46+.54*t) + .69*u**6*(1-t) + lift;
      return [(end ? s : u)*(w-hip*t),h,z+(end ? u : s)*(d-hip*t)];
    };
    // The long fascia facing the street gets extra divisions for its sweep.
    const n = !end && s < 0 ? 7 : 4;
    for (let i=-n; i<n; i++) {
      const a = i/n, c = (i+1)/n;
      for (const t of [0,.5]) {
        const k = t+.5, slope = rise*(.46+.54*(t+k))/hip, length = Math.hypot(1,slope);
        b.tint(i%2 ? TILE : '#505168').face('roof',[point(a,t),point(c,t),point(c,k),point(a,k)],
          [out[0]*slope/length,1/length,out[2]*slope/length]);
      }
      // Shadow under the eave, fascia board and thin lip of reflected light.
      b.tint(DARK).face('wall',[point(a,0,-.47),point(c,0,-.47),point(c,1,-.46),point(a,1,-.46)],[0,-1,0]);
      b.tint(CAP).face('roof',[point(a,0),point(c,0),point(c,0,-.19),point(a,0,-.19)],out);
      b.tint(OAK).face('floodlit',[point(a,0,-.19),point(c,0,-.19),point(c,0,-.4),point(a,0,-.4)],out);
      b.colour.setRGB(.143,.053,.018);
      b.face('lamp',[point(a,0,-.4),point(c,0,-.4),point(c,0,-.47),point(a,0,-.47)],out);
    }
    for (const corner of sides) {
      const inset = corner*(1-.17/(end ? d : w));
      b.tint(CAP).face('roof',[point(corner,0,.16),point(inset,0),point(inset,1),point(corner,1,.16)],out);
      if (!end) {
        const [x,y,p] = point(corner,0);
        b.tint(TILE).box('roof',x-.12,x+.12,y-.18,y+.44,p-.14,p+.14);
        b.tint(BRASS).box('metal',x-.12,x+.12,y+.44,y+.51,p-.14,p+.14);
      }
    }
  }
}

/** Gabled upper roof. A dark bargeboard and pale plaster frame the king
 * post in the gable facing the approaching driver. */
function gable(b: CityMeshBuilder, z: number, w: number, d: number, y: number, top: number) {
  b.tint(TILE).gableRoof('roof',-w,w,z-d,z+d,y,top-y,0);
  b.tint('#dfccb2').gableEnds('floodlit',-w,w,z-d,z+d,y,top-y);
  b.tint(TILE).box('roof',-w-.24,w+.24,top-.12,top+.32,z-.23,z+.23);
  for (const s of sides) {
    const x = s*w;
    b.tint(OAK).box('floodlit',x-.12,x+.12,y-.04,top,z-.12,z+.12);
    b.tint(TILE).box('roof',x-.22,x+.22,top-.13,top+.53,z-.3,z+.3);
    b.tint(BRASS).box('metal',x-.16,x+.16,top+.53,top+.62,z-.21,z+.21);
    for (const dir of sides) {
      const edge = z+dir*d, u = x+s*.14;
      b.tint(OAK).face('floodlit',[[u,y,edge],[u,top,z],[u,top-.38,z],[u,y,edge-dir*.43]],[s,0,0]);
      b.colour.setRGB(.26,.108,.031);
      b.face('lamp',[[u,y+.08,edge],[u,top+.08,z],[u,top,z],[u,y,edge]],[s,0,0]);
    }
  }
}

function gate(b: CityMeshBuilder) {
  b.tint(STONE).box('granite',-6.4,6.4,-.64,.36,6.35,10.85);
  for (const z of [7.22,9.98]) {
    for (const x of [-5.74,-2.62,2.62,5.74]) {
      b.tint('#c1b49e').cylinder('granite',x,.36,z,.46,.24,8);
      b.tint(CYPRESS).cylinder('floodlit',x,.6,z,.294,4.45,12,false);
      b.tint(DARK).cylinder('metal',x,.6,z,.32,.48,10,false);
      b.tint(BRASS).cylinder('metal',x,1.06,z,.34,.084,10,false);
      // Paired bearing blocks and the longer tie over the column head.
      for (const i of [0,1,2]) {
        const r = .42+i*.22, h = 4.84+i*.27;
        b.tint(i===1 ? DARK : CYPRESS).box('floodlit',x-r,x+r,h,h+.27,z-r,z+r,'t');
      }
    }
    b.tint(OAK).box('floodlit',-6.54,6.54,4.53,4.91,z-.18,z+.18,'');
    b.tint(CYPRESS).box('floodlit',-6.74,6.74,5.53,5.88,z-.65,z+.65,'');
  }
  for (const side of sides) {
    const x = side*4.18;
    // Dark timber lattice wings warmed from within. Leave the centre open.
    b.colour.setRGB(.53,.16,.034);
    b.paperLight(PAPER_LIGHT.shoji,()=>b.front('lamp',x-1.53,x+1.53,.51,4.66,8.6));
    for (let i=-5; i<=5; i++) {
      const u = x+.27*i;
      b.tint(OAK).box('floodlit',u-.067,u+.067,.36,4.65,8.42,8.61,'bt');
    }
    for (const y of [.48,1.46,3.93]) b.tint(CYPRESS).box('floodlit',x-1.56,x+1.56,y,y+.19,8.32,8.62);
    const u = 5.74*side;
    b.tint(CYPRESS).box('floodlit',u-.22,u+.22,4.49,4.93,6.08,11.12,'');
    b.tint(OAK).box('floodlit',u-.5,u+.5,5.44,5.98,5.72,11.48,'');
    b.tint(OAK).box('floodlit',u-.84,u+.84,4.78,5.08,8.47,8.73,'');
    for (const [px,pz] of [[x,5.93],[6.33*side,8.6]]) {
      paperLamp(b,px,4.82,pz,false,1.58,true);
      b.beacon(px,3.96,pz,1.36,.59,.17,.55);
    }
  }
  b.tint(DARK).box('wall',-6.36,6.36,5.86,7.51,6.06,11.14,'');
  b.tint(OAK).box('floodlit',-6.67,6.67,4.75,5.22,5.67,6.19,'');
  // Three small gilt flowers set into the dark lintel over the open bay.
  b.tint('#36252c').box('wall',-1.52,1.52,4.48,5.44,5.57,5.92,'kt');
  b.colour.setRGB(.41,.172,.046);
  for (const y of [4.52,5.32]) b.front('lamp',-1.49,1.49,y,y+.061,5.55);
  for (const centre of [-.86,0,.86]) for (let i=0; i<8; i++) {
    const petal = (r: number, offset: number): Vec3 => {
      const angle = i*Math.PI/4 + offset;
      return [centre+Math.cos(angle)*r,4.95+Math.sin(angle)*r,5.54];
    };
    b.face('lamp',[petal(.04,0),petal(.21,-.31),petal(.31,0),petal(.21,.31)],[0,0,-1]);
  }
  // Cream end grain under the eaves.
  for (let i=-13;i<=13;i++) {
    const x=i*.495, y=5.66+.69*(x/7.44)**6;
    b.tint(CYPRESS).box('floodlit',x-.077,x+.077,y,y+.25,5.19,6.12,'kt');
    b.colour.setRGB(.34,.16,.063);
    b.front('lamp',x-.063,x+.063,y+.038,y+.21,5.18);
  }
  skirt(b,8.6,7.44,3.63,6.28,1.16,1.22);
  gable(b,8.6,6.28,2.47,7.5,9.83);
}

function hall(b: CityMeshBuilder) {
  b.tint('#746c6a').box('granite',-12.28,12.28,-.78,1.21,21.4,35.2);
  for (let i=0; i<7; i++) {
    const z = 18.8+i*.385;
    b.tint(i%2 ? STONE : '#bbaea0').box('granite',-3.24,3.24,-.22,.18*(i+1),z,z+.385,'bk');
  }
  b.tint(OAK).box('floodlit',-12.4,12.4,1.21,1.48,21.28,35.32);
  b.tint(DARK).box('wall',-10.9,10.9,1.48,8.94,22.84,33.76);
  for (let i=-3; i<=3; i++) {
    const x=i*3.12;
    b.colour.setRGB(.89,.375,.116).multiplyScalar(1-.14*Math.abs(i));
    b.paperLight(PAPER_LIGHT.shoji,()=>b.front('lamp',x-1.39,x+1.39,1.79,5.23,22.78));
    b.tint(CYPRESS).front('floodlit',x-.05,x+.05,1.79,5.23,22.73);
    if (Math.abs(i)===1) paperLamp(b,x,5.98,21.62,false,1.22);
  }
  for (const side of sides) {
    const x=11.36*side;
    // Return the gallery railing around both corners. The main stairs
    // land in the space between the two inner posts.
    for (const h of [1.73,2.39]) {
      b.tint(CYPRESS).box('floodlit',side*7.65-4.33,side*7.65+4.33,h,h+.12,21.31,21.45,'');
      b.box('floodlit',side*11.89-.07,side*11.89+.07,h,h+.12,21.45,34.6,'');
    }
    for (const i of [0,1,2,3,4]) {
      const u=side*(3.41+i*2.12), z=24.08+i*2.59;
      b.tint(OAK).box('floodlit',u-.093,u+.093,1.48,2.66,21.29,21.47);
      b.box('floodlit',side*11.89-.09,side*11.89+.09,1.48,2.66,z-.09,z+.09);
    }
    for (let i=-1; i<=1; i++) {
      const z = 28.3+i*3.52;
      b.colour.setRGB(.49,.18,.047).multiplyScalar(i===1 ? .43 : 1);
      b.paperLight(PAPER_LIGHT.shoji,()=>b.side('lamp',side*10.94,z-1.57,z+1.57,1.94,5.28,side));
      b.tint(OAK).box('floodlit',x-.2,x+.2,1.48,6.65,z-.2,z+.2,'bt');
    }
    b.tint(CYPRESS).box('floodlit',x-.52,x+.52,5.97,6.97,20.43,36.17,'');
    for (let i=0; i<4; i++) {
      const u = side*(1.56+i*3.12);
      b.tint(CYPRESS).box('floodlit',u-.22,u+.22,1.48,6.29,21.48,21.92,'bt');
      b.tint('#bc8154').box('floodlit',u-.54,u+.54,5.74,6.18,21.12,22.38,'');
    }
  }
  b.tint(CYPRESS).box('floodlit',-12.49,12.49,6.07,6.93,20.76,21.84,'');
  // The upper gallery is set back under a second roof, visible above the gate.
  skirt(b,28.3,14.46,9.36,7.25,3.66,1.65);
  b.tint('#ead6b6').box('floodlit',-10.82,10.82,8.9,11.3,22.59,34.01);
  for (let i=-4; i<=4; i++) {
    const x = 2.58*i;
    b.tint(OAK).front('floodlit',x-.12,x+.12,8.9,10.5,22.54);
    if (i<4) b.tint(DARK).front('wall',x+.64,x+1.94,9.09,10.02,22.57);
  }
  b.tint(OAK).box('floodlit',-11.53,11.53,10.19,10.58,21.91,34.69,'');
  skirt(b,28.3,12.51,7.25,10.91,3.12,1.94);
  b.tint(DARK).box('wall',-9.39,9.39,11.24,12.87,24.17,32.43);
  gable(b,28.3,9.39,4.13,12.85,15.78);
}

/** An interpretation of Jōkō-ji in Aizu's eastern temple quarter. Local
 * +Z runs from the edge of the street along the path into the grounds. */
export function jokoji(b: CityMeshBuilder): void {
  gate(b);
  hall(b);
}

/** A bronze temple bell with a flared lip, rows of bosses and raised
 * casting bands. Warm highlights on the side facing the paper lights. */
function templeBell(b: CityMeshBuilder) {
  const profile = [[2.02,1.16],[2.21,1.17],[2.38,1.06],[4.34,.98],[4.66,.86],[4.85,.53],[4.9,.12]] as const;
  const sectors = 16;
  for (let i=0; i<sectors; i++) {
    const step = Math.PI*2/sectors, angle = (i+.5)*step;
    const point = (j: number, [h,r]: readonly [number,number]): Vec3 =>
      [r*Math.sin(j*step),h,9.4-r*Math.cos(j*step)];
    const glint = Math.max(0,Math.sin(2*angle)**6)*.63;
    for (let ring=0;ring<profile.length-1;ring++) {
      const a = profile[ring]!, c = profile[ring+1]!;
      const slope = (a[1]-c[1])/(c[0]-a[0]), span = 1/Math.hypot(1,slope);
      b.colour.setRGB(.086+glint,.26+.41*glint,.214+.11*glint);
      b.face('floodlit',[point(i,a),point(i+1,a),point(i+1,c),point(i,c)],
        [span*Math.sin(angle),span*slope,-span*Math.cos(angle)]);
    }
    if (i%4!==3) for (const h of [3.74,3.99,4.24]) {
      const [x,,z] = point(i,[h,1.01]);
      b.tint('#bb9a62').cylinder('floodlit',x,h,z,.081,.13,6);
    }
  }
  for (const [h,r] of [[2.07,1.19],[2.47,1.09],[3.44,1.05],[3.56,1.05],[4.41,.99]])
    b.tint('#b29a61').cylinder('floodlit',0,h,9.4,r,.052,16,false);
  b.tint(DARK).cylinder('metal',0,4.8,9.4,.16,1.06,8,false);
  // Suspended striker at the side, clear of the lip.
  for (const x of [1.72,3.09]) b.tint('#bc8a57').cylinder('wall',x,2.95,9.4,.045,2.81,6);
  b.tint(CYPRESS).box('floodlit',1.23,3.47,2.78,3.09,9.24,9.56);
  for (const x of [1.72,3.09]) b.tint(DARK).box('metal',x-.076,x+.076,2.76,3.12,9.21,9.59);
}

/** Open-sided bell pavilion on the ascent towards Tennei-ji. */
export function belfry(b: CityMeshBuilder) {
  b.tint(STONE).box('granite',-4.64,4.64,-.51,.76,5.73,13.07,'b');
  b.tint('#d1bca7').box('stone',-4.72,4.72,.76,.88,5.65,13.15,'b');
  for (let i=0;i<4;i++) b.tint(STONE).box('granite',-2.18,2.18,-.23,.16+i*.18,4.13+i*.38,5.74,'bk');
  for (const side of sides) {
    const x = 3.74*side;
    for (const z of [6.38,12.42]) {
      b.tint('#ac9986').cylinder('granite',x,.88,z,.56,.35,8);
      b.tint(CYPRESS).cylinder('floodlit',x,1.23,z,.342,4.28,12,false);
      b.tint(DARK).cylinder('metal',x,1.23,z,.377,.54,10,false);
      b.tint(BRASS).cylinder('floodlit',x,1.77,z,.386,.089,10,false);
      for (let i=0;i<3;i++) {
        const d = .45+i*.26, y = 4.86+i*.31;
        b.tint(i===1 ? DARK : CYPRESS).box('floodlit',x-d,x+d,y,y+.31,z-d,z+d,'t');
      }
    }
    b.tint(OAK).box('floodlit',x-.23,x+.23,4.68,5.13,4.95,13.86);
    b.tint(CYPRESS).box('floodlit',x-.53,x+.53,5.69,6.12,4.92,13.88);
    paperLamp(b,side*2.57,5.14,5.74,false,1.48,true);
    b.beacon(side*2.57,4.34,5.74,1.55,.76,.22,.73);
  }
  for (const z of [6.38,9.4,12.42]) b.tint(OAK).box('floodlit',-5.13,5.13,5.54,6.04,z-.49,z+.49);
  b.tint(CYPRESS).box('floodlit',-4.68,4.68,5.1,5.58,5.5,6.73);
  b.tint(DARK).box('wall',-4.56,4.56,5.99,7.44,5.74,13.06);
  skirt(b,9.4,5.77,4.89,6.26,2.88,1.54);
  gable(b,9.4,3.02,2.04,7.76,9.3);
  templeBell(b);
}
