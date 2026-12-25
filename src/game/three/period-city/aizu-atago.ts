import { type CityMeshBuilder, type Vec3 } from './geometry';
import { FLORA_KIND } from './flora';

const RED = '#f05a33', SHADE = '#7f2f24', BRONZE = '#37363a', GOLD = '#c99958';
const sides = [-1,1] as const;

/** A bowed kasagi and its dark metal cap. Sweep the underside and the end
 * grain too, since the approach gives a long view under the upturned tips. */
function lintel(b: CityMeshBuilder, y: number, h: number, half: number, depth: number, colour: string) {
  const point = (t: number, v: number, d: number): Vec3 =>
    [half*t, y+.78*t**4+v, 8.8+d*depth];
  for (let i=-10;i<10;i++) {
    const a = i/10, c = (i+1)/10;
    b.tint(colour);
    for (const d of sides) b.face('floodlit',[point(a,0,d),point(c,0,d),point(c,h,d),point(a,h,d)],[0,0,d]);
    for (const d of sides) {
      const v = d>0 ? h : 0;
      b.face('wall',[point(a,v,-1),point(c,v,-1),point(c,v,1),point(a,v,1)],[0,d,0]);
    }
  }
  for (const d of sides) b.face('wall',[point(d,0,-1),point(d,h,-1),point(d,h,1),point(d,0,1)],[d,0,0]);
}

function shimenawa(b: CityMeshBuilder) {
  const height = (t: number) => 5.64+.8*t*t;
  // Three facets of a straw rope, thick at the centre and tied at the posts.
  for (let i=-20; i<20; i++) {
    const p = (j: number, angle: number): Vec3 => {
      const t = j/20, r = .155-.067*t*t;
      return [4.24*t,height(t)+r*Math.sin(angle),8.28-r*Math.cos(angle)];
    };
    for (let j=-1; j<=1; j++) {
      const u = j*1.05;
      b.tint(i%2 ? '#cdac75' : '#b8995f').face('floodlit',
        [p(i,u-.53),p(i+1,u-.53),p(i+1,u+.53),p(i,u+.53)],[0,Math.sin(u),-Math.cos(u)]);
    }
  }
  for (let i=-4; i<=4; i++) {
    const x = i*.93, y = height(x/4.24);
    if (i%2===0) {
      b.tint('#c8a463').cylinder('wall',x,y-.48,8.23,.077,.4,6);
      b.tint('#deb676').cylinder('floodlit',x,y-.81,8.23,.128,.34,7);
    } else {
      // Folded paper streamers with alternating lit and shaded planes.
      for (let j=0; j<4; j++) {
        const a = y-.26*j, dx = (j%2 ? -.09 : .09);
        b.tint(j%2 ? '#d6c8b1' : '#ffefcf').face('floodlit',
          [[x-.12+dx,a,8.18],[x+.12+dx,a,8.18],[x+.12-dx,a-.28,8.14],[x-.12-dx,a-.28,8.14]],[0,0,-1]);
      }
    }
  }
}

function shrineLamp(b: CityMeshBuilder, x: number, y: number, z: number) {
  b.tint('#8a8072').box('granite',x-.52,x+.52,y-.32,y+.27,z-.52,z+.52,'b');
  b.tint(RED).box('floodlit',x-.15,x+.15,y+.27,y+2.21,z-.15,z+.15,'b');
  for (const h of [.32,1.82,2.04]) b.tint(BRONZE).box('metal',x-.2,x+.2,y+h,y+h+.124,z-.2,z+.2);
  b.tint(SHADE).box('wall',x-.45,x+.45,y+2.17,y+2.34,z-.45,z+.45);
  b.colour.setRGB(2.46,1.13,.33);
  b.box('lamp',x-.365,x+.365,y+2.34,y+3.14,z-.365,z+.365,'bt');
  b.beacon(x,y+2.72,z,1.93,.67,.16,.83);
  for (const u of [-.36,0,.36]) for (const v of sides) {
    b.tint(SHADE).box('metal',x+u-.035,x+u+.035,y+2.34,y+3.14,z+v*.37-.034,z+v*.37+.034,'bt');
  }
  b.tint(BRONZE).box('metal',x-.59,x+.59,y+3.14,y+3.26,z-.59,z+.59);
  b.gableRoof('roof',x-.56,x+.56,z-.56,z+.56,y+3.25,.43,.07);
  b.gableEnds('metal',x-.56,x+.56,z-.56,z+.56,y+3.25,.43);
  b.tint(GOLD).cylinder('metal',x,y+3.62,z,.092,.28,6);
}

/** A roadside interpretation of the ascent to Keizan. Local Z runs up
 * the stairs from the street, through the torii to a cedar-shaded landing. */
export function atago(b: CityMeshBuilder) {
  b.tint('#a89b89').box('granite',-5.42,5.42,-.34,.13,4.12,11.2,'b');
  for (const side of sides) {
    const x = side*4.2;
    b.tint('#b1a99d').cylinder('granite',x,.13,8.8,.94,.51,10);
    b.tint(BRONZE).cylinder('metal',x,.64,8.8,.72,1.06,12);
    b.tint(RED).cylinder('floodlit',x,1.69,8.8,.565,6.88,14);
    for (const h of [1.59,8.24]) {
      b.tint(BRONZE).cylinder('metal',x,h,8.8,.68,.22,12);
      b.tint(GOLD).cylinder('metal',x,h+.08,8.8,.69,.054,12);
    }
    b.tint(SHADE).cylinder('wall',x,8.45,8.8,.83,.29,12);
    shrineLamp(b,side*5.95,0,5.67);
  }
  b.tint(RED).box('floodlit',-6.44,6.44,6.62,7.22,8.48,9.12);
  b.tint(SHADE).box('wall',-.45,.45,7.2,8.7,8.41,9.19);
  b.tint(GOLD).box('metal',-.77,.77,6.59,8.53,8.23,8.48);
  b.tint('#333441').box('wall',-.71,.71,6.65,8.47,8.21,8.23);
  for (const y of [7.04,7.56,8.08]) b.tint(GOLD).cylinder('floodlit',0,y-.12,8.2,.15,.24,8);
  lintel(b,8.6,.52,6.99,.59,RED);
  lintel(b,9.07,.34,7.28,.8,BRONZE);
  shimenawa(b);
  for (let i=0; i<34; i++) {
    const y = i*.176, z = 11+i*.4;
    // Light from the flanking lanterns catches the risers and worn edges.
    const wash = .55 + .45*Math.cos((i-3)*Math.PI/5);
    b.colour.setRGB(.44+.86*wash,.37+.4*wash,.3+.11*wash);
    b.box('granite',-3.22,3.22,y-.06,y+.176,z,z+.4,'bk');
    b.colour.setRGB(.61+.74*wash,.5+.27*wash,.37+.04*wash);
    b.front('floodlit',-3.22,3.22,y+.122,y+.176,z-.012);
    for (const side of sides) {
      const x = side*4.83;
      b.colour.setRGB(.28+1.04*wash,.22+.41*wash,.17+.122*wash);
      b.box('granite',x-1.63,x+1.63,-.25,y+.55,z,z+.4,'bk');
      b.tint('#ccaf86').box('floodlit',side*3.56-.35,side*3.56+.35,y+.55,y+.64,z,z+.4,'b');
      if (i%10===3) shrineLamp(b,side*3.83,y+.64,z+.03);
    }
  }
  b.tint('#797264').box('granite',-6.46,6.46,-.25,5.99,24.6,31,'b');
  for (const side of sides) for (let i=0;i<4;i++) {
    b.plant(FLORA_KIND.cedar,side*(6.92+i%2),-.08,11+i*5,side*i,1.12+i*.09,.095,.256,.076,44+i*side);
    b.plant(FLORA_KIND.bush,side*5.4,1.04+i*1.4,12.5+i*3.2,i,1.76,.19,.32,.08,63+i*side);
  }
}
