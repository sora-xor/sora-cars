import { type CityMaterialKey, type CityMeshBuilder, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { shopArt, shopTileIndex, shopTilePrint } from './shop-tiles';

/** Kikusui on the east bank of the Kamo. An interpretation of the 1926
 * restaurant's triangular bay, masks and summer beer garden from the route
 * notes. The driver sees the river wall before the entrance on the corner. */
const ivory = '#e6d3ad', sand = '#c4ac86', brass = '#c49959', iron = '#453336';
const oxblood = '#823333', bronze = '#447064';
type Plan = readonly [number, number];
const river: Plan = [9.25, 4.65], shijo: Plan = [4.6, 0], apex: Plan = [8.42, .83];

/** Each frontage runs left to right as seen from outside. */
function frontage(b: CityMeshBuilder, a: Plan, c: Plan) {
  const width = Math.hypot(c[0]-a[0],c[1]-a[1]), dx = (c[0]-a[0])/width, dz = (c[1]-a[1])/width;
  const normal: Vec3 = [-dz,0,dx];
  const point = (u: number, h: number, d: number): Vec3 => [a[0]+dx*u-dz*d,h,a[1]+dz*u+dx*d];
  const face = (key: CityMaterialKey, l: number, r: number, y: number, top: number, d: number) =>
    b.face(key,[point(l,y,d),point(r,y,d),point(r,top,d),point(l,top,d)],normal);
  function trim(key: CityMaterialKey, l: number, r: number, y: number, top: number, d: number) {
    face(key,l,r,y,top,d);
    for (const s of [-1,1]) {
      const u = s < 0 ? l : r, h = s < 0 ? y : top;
      b.face(key,[point(u,y,0),point(u,y,d),point(u,top,d),point(u,top,0)],[dx*s,0,dz*s]);
      b.face(key,[point(l,h,0),point(l,h,d),point(r,h,d),point(r,h,0)],[0,s,0]);
    }
  }
  return { width, point, normal, face, trim };
}
type Front = ReturnType<typeof frontage>;

/** Gold lettering on a glazed red panel above the double doors. A small
 * mesh print keeps the name independent of the other street signs. */
function board(b: CityMeshBuilder, f: Front) {
  const x = f.width/2;
  b.tint(brass); f.trim('metal',x-2.15,x+2.15,3.01,4.53,.35);
  b.tint(oxblood); f.face('lamp',x-2.09,x+2.09,3.07,4.47,.37);
  const glyphs = [
    [[0,1.5,12,1.5],[4,0,4,3],[8,0,8,3],[3,2.8,.6,5.7],[2.3,4.1,11,4.1,10.6,11.6,9,11.3],
      [2.8,5.2,4.2,6.7],[8.8,5.1,7.4,6.7],[1.3,7.5,9.6,7.5],[5.6,4.8,5.6,11.6],[5.4,7.7,1,11],[5.7,7.7,9.2,10.4]],
    [[.5,4.1,4.4,4.1,3.3,7,0,10.1],[5.9,0,5.9,11.5,3.8,11.1],[11.1,2.5,7.5,5.4],[6,2.1,8.1,6.7,12,10.3]],
  ];
  b.colour.setRGB(1.83,.95,.32);
  glyphs.forEach((glyph,col) => {
    for (const stroke of glyph) for (let i=2;i<stroke.length;i+=2) {
      const du = stroke[i]-stroke[i-2], dv = stroke[i+1]-stroke[i-1], w = .036/Math.hypot(du,dv);
      const p = (j: number, s: number) => f.point(x-1.28+col*1.5+stroke[j]*.09+s*dv*w,
        4.29-stroke[j+1]*.09+s*du*w,.389);
      b.face('lamp',[p(i-2,-1),p(i,-1),p(i,1),p(i-2,1)],f.normal);
    }
  });
}

function entrance(b: CityMeshBuilder, f: Front) {
  const x = f.width/2;
  b.tint('#745041'); f.face('wall',0,f.width,-1,4.58,0);
  b.tint('#afa08c'); f.trim('stone',x-2.65,x+2.65,-.47,.17,1.18);
  b.tint(ivory); f.trim('stone',x-2.51,x+2.51,.17,.3,.75);
  b.tint(iron); f.trim('metal',x-2.1,x+2.1,.3,3.03,.08);
  for (const s of [-1,1]) {
    const u = x+s*.78, p = x+s*2.49;
    b.window = [.17,WINDOW_KIND.shop];
    b.tint('#875b37'); f.face('glass',u-.71,u+.71,.36,2.92,.113);
    b.tint(brass); f.trim('metal',x+s*.2-.04,x+s*.2+.04,.98,1.79,.24);
    b.tint(ivory); f.trim('floodlit',p-.31,p+.31,.09,4.58,.31);
    b.tint(bronze); f.trim('metal',p-.36,p+.36,.17,.86,.36);
    const [px,,pz] = f.point(p,0,.66);
    b.tint(iron); f.trim('metal',p-.14,p+.14,1.99,2.11,.69);
    b.tint(brass).cylinder('metal',px,2.1,pz,.195,.14,8);
    b.colour.setRGB(1.95,1.17,.48);
    b.cylinder('lamp',px,2.23,pz,.22,.65,8);
    b.beacon(px,2.55,pz,1.41,.77,.31,.45);
    b.tint(iron).cylinder('metal',px,2.88,pz,.26,.12,8);
  }
  board(b,f);
}

/** Modelled brow, cheeks and nose on the small stone masks over the piers. */
function mask(b: CityMeshBuilder, f: Front, x: number, h: number) {
  const p = (u: number, v: number, d: number) => f.point(x+u,h+v,d);
  const chin = p(0,-.39,.32), nose = p(0,-.09,.46);
  for (const side of [-1,1]) {
    const ear = p(.29*side,.08,.22), cheek = p(.165*side,-.24,.27);
    b.tint(sand).face('floodlit',[ear,cheek,chin,nose],f.normal);
    b.tint('#865537').face('wall',[nose,ear,p(.04*side,.12,.34)],f.normal);
    b.tint(ivory).face('floodlit',[p(0,.19,.36),p(.32*side,.28,.25),ear,p(0,.06,.38)],f.normal);
    b.tint(brass).face('floodlit',[p(.04*side,.12,.34),nose,p(0,.055,.39)],f.normal);
  }
}

/** A deeper lintel over the upper storey and a glazed transom over each table. */
function diningRoom(b: CityMeshBuilder, f: Front, x: number, half: number, floor: number, seed: number) {
  const y = 5.1+floor*3.77, top = y+2.53;
  b.tint(iron); f.face('metal',x-half,x+half,y,top,.044);
  b.tint('#855f47');
  b.window = [seed,WINDOW_KIND.shop];
  f.face('glass',x-half+.087,x+half-.087,y+.064,top-.09,.065);
  b.tint(iron); f.face('metal',x-half,x+half,y+1.84,y+1.94,.101);
  for (const u of [x-half*.51,x+half*.51]) f.face('metal',u-.043,u+.043,y,top,.118);
  b.tint(ivory); f.trim('floodlit',x-half-.1,x+half+.1,y-.17,y,.21);
  if (floor===2) {
    b.tint(sand); f.trim('stone',x-half-.08,x+half+.08,top,top+.15,.186);
    return;
  }
  b.tint(bronze); f.face('metal',x-half,x+half,top+.18,top+.82,.057);
  b.tint(brass);
  for (const side of [-1,1]) f.face('metal',x-half+.13,x+half-.13,top+.47+side*.19,top+.54+side*.19,.077);
  for (let i=0;i<8;i++) {
    const petal = (u: number, r: number) =>
      f.point(x+r*Math.sin(u*Math.PI/4),top+.5+r*Math.cos(u*Math.PI/4),.109);
    b.face('floodlit',[petal(i,0),petal(i-.44,.147),petal(i,.248),petal(i+.44,.147)],f.normal);
  }
}

function canopy(b: CityMeshBuilder, f: Front, x: number, half: number) {
  const p = f.point, { normal } = f;
  const slope: Vec3 = [normal[0]*.6,.8,normal[2]*.6];
  for (let i=0;i<9;i++) {
    const a = x+half*(i/4.5-1), c = a+half/4.5;
    b.tint(i%2 ? '#e7bd93' : '#8b2730');
    b.face('wall',[p(a,3.72,.18),p(c,3.72,.18),p(c,2.99,1.16),p(a,2.99,1.16)],slope);
    f.face('floodlit',a,c,2.77,2.99,1.16);
  }
  b.colour.setRGB(.7,.31,.095);
  b.face('lamp',[p(x-half,3.68,.18),p(x+half,3.68,.18),p(x+half,2.96,1.15),p(x-half,2.96,1.15)],
    [-slope[0],-slope[1],-slope[2]]);
}

function wing(b: CityMeshBuilder, f: Front) {
  b.tint('#503c32'); f.face('wall',0,f.width,-1,4.58,0);
  b.tint('#d3ba8e'); f.face('floodlit',0,f.width,4.58,16.12,0);
  const span = f.width/4;
  for (let i=0;i<4;i++) {
    const x = (i+.5)*span, half = span*.396;
    if (shopArt.value>=2) {
      b.print = shopTilePrint(shopTileIndex(i%2 ? 'kissaten' : 'lounge'),.68,i<2 ? .09 : .88,i>=2);
      b.colour.setRGB(.02,.74,.81);
      f.face('shop',x-half,x+half,.34,2.96,.06);
    } else {
      b.tint('#674432'); b.window = [.29,WINDOW_KIND.shop];
      f.face('glass',x-half,x+half,.34,2.96,.06);
    }
    canopy(b,f,x,half+.12);
    for (let j=0;j<3;j++) diningRoom(b,f,x,half,j,.12+.079*i+.136*j);
  }
  for (let i=0;i<=4;i++) {
    const x = i===0 ? .176 : i===4 ? f.width-.176 : i*span;
    b.tint(sand); f.trim('floodlit',x-.173,x+.173,.06,15.59,.205);
    for (const h of [4.16,15.54]) {
      b.tint(ivory); f.trim('floodlit',x-.26,x+.26,h,h+.29,.278);
    }
    mask(b,f,x,8.29);
  }
}

/** A low parapet with iron rails along both streets. The awnings and
 * festoon lights on the fifth floor are put away by November. */
function terrace(b: CityMeshBuilder, summer: boolean) {
  b.tint('#635349').flat('roof',-9.85,9.25,4.65,20.86,16.13);
  b.flat('roof',-9.85,4.6,0,4.65,16.13);
  b.face('roof',[[4.6,16.13,0],[8.42,16.13,.83],[9.25,16.13,4.65],[4.6,16.13,4.65]],[0,1,0]);
  b.tint(sand).box('wall',-8.7,-1,16.12,19.62,12,19.4);
  b.tint(iron).box('roof',-8.83,-.87,19.6,19.86,11.87,19.53);
  b.tint('#86663c'); b.window = [.18,summer ? WINDOW_KIND.shop : WINDOW_KIND.dark];
  b.front('glass',-7.9,-1.8,16.35,18.79,11.96);
  for (const x of [-7.9,-5.86,-3.82,-1.8]) b.tint(iron).box('metal',x-.05,x+.05,16.3,18.8,11.88,12);
  const rails = [frontage(b,[8.9,20.5],[8.9,4.7]),frontage(b,[8.9,4.7],[4.6,.4]),frontage(b,[4.6,.4],[-9.63,.4])];
  for (const f of rails) {
    b.tint(bronze); f.face('metal',0,f.width,16.8,16.91,0);
    b.tint(iron); f.face('metal',0,f.width,17.21,17.33,0);
    const count = Math.ceil(f.width/1.4);
    for (let i=0;i<=count;i++) {
      const u = f.width*i/count;
      f.face('metal',u-.04,u+.04,16.13,17.3,.01);
    }
    if (!summer) continue;
    // Adjacent lengths of festoon share their corner post.
    for (let i=0;i<(f===rails[2] ? 3 : 2);i++) {
      const [x,,z] = f.point(i*f.width*.5,0,0);
      b.tint(iron).cylinder('metal',x,16.13,z,.072,3.55,6);
    }
    const lamp = (u: number) => {
      const t = 2*u%1-.5;
      return f.point(u*f.width,19.67+.48*(4*t*t-1),0);
    };
    const n = 2*Math.ceil(f.width*.41);
    for (let i=0;i<n;i++) {
      const [x,y,z] = lamp(i/n), [u,h,v] = lamp((i+1)/n);
      b.tint(iron).face('metal',[[x,y,z],[u,h,v],[u,h+.05,v],[x,y+.05,z]],f.normal);
      b.colour.setRGB(2.2,1.09,.38);
      b.cylinder('lamp',x,y-.217,z,.106,.22,6);
    }
  }
  if (!summer) return;
  for (const [x,z] of [[-5,4],[2.1,4.9],[5,11.2],[4.2,17.1]]) {
    b.tint(brass).cylinder('metal',x,16.13,z,.064,3.3,6);
    for (let i=0;i<12;i++) {
      const point = (j: number): Vec3 => [x+2.52*Math.cos(j*Math.PI/6),18.49,z+2.52*Math.sin(j*Math.PI/6)];
      const a = (i+.5)*Math.PI/6;
      const panel: Vec3[] = [point(i),point(i+1),[x,19.46,z]];
      const normal: Vec3 = [.37*Math.cos(a),.929,.37*Math.sin(a)];
      b.tint(i%2 ? ivory : oxblood).face('floodlit',panel,normal);
      // From the Kamo the parasols are mostly seen from underneath.
      b.tint(i%2 ? '#cc8e57' : '#671f22').face('wall',panel,[-normal[0],-normal[1],-normal[2]]);
    }
  }
}

export function kikusui(b: CityMeshBuilder, summer = false): void {
  const pattern = b.pattern, print = b.print, window = b.window;
  b.pattern = WALL_PATTERN.tile;
  b.tint('#ad9270').side('wall',-9.85,0,20.86,-1,16.12,-1);
  b.front('wall',-9.85,9.25,-1,16.12,20.86,1);
  const west = frontage(b,[9.25,20.86],river), south = frontage(b,shijo,[-9.85,0]);
  const cut = frontage(b,river,shijo), bays = [frontage(b,river,apex),frontage(b,apex,shijo)];
  b.pattern = WALL_PATTERN.plain;
  wing(b,west);
  wing(b,south);
  entrance(b,cut);
  b.tint('#bea076').face('stone',[[river[0],4.58,river[1]],[apex[0],4.58,apex[1]],[shijo[0],4.58,shijo[1]]],[0,-1,0]);
  for (const f of bays) {
    b.tint(ivory); f.face('floodlit',0,f.width,4.58,16.12,0);
    for (let floor=0;floor<3;floor++) diningRoom(b,f,f.width*.5,1.52,floor,.09+.146*floor);
  }
  for (const f of [west,...bays,south]) {
    b.tint(ivory); f.trim('floodlit',0,f.width,4.51,4.81,.29);
    b.tint(brass); f.trim('metal',0,f.width,15.78,15.93,.33);
    b.tint(bronze); f.trim('roof',0,f.width,15.93,16.31,.45);
    b.tint(sand); f.trim('floodlit',0,f.width,16.31,16.64,.17);
  }
  b.tint(sand).cylinder('floodlit',apex[0],4.55,apex[1],.234,11.31,10);
  for (const h of [4.8,8.43,12.2,15.6]) b.tint(ivory).cylinder('stone',apex[0],h,apex[1],.3,.23,10);
  terrace(b,summer);
  b.pattern = pattern; b.print = print; b.window = window;
}
