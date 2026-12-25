import type { CityMeshBuilder, Vec3 } from './geometry';
import type { PeriodLot } from './layout';

const red = '#eb3423', black = '#261620', white = '#f5d9aa', gilt = '#e9ac41';

/** Painted wooden shop sign in the shape of an akabeko. The head hangs
 * from the collar with a small gap, as on the local bobblehead toy. */
function akabeko(b: CityMeshBuilder, x: number, y: number, z: number) {
  // Outline in the plane visible down the street. Bevels catch progressively
  // less light away from the shallow brass shade above the figure.
  type Point = readonly [number, number];
  const body = (outline: Point[], u: number, v: number, depth: number) => {
    for (let i=0;i<outline.length;i++) {
      const [a,h]=outline[i]!, [c,k]=outline[(i+1)%outline.length]!;
      const length=Math.hypot(c-a,k-h), ny=(c-a)/length, nz=(h-k)/length;
      const edge = (d: number, s: number, t: number, inset: number): Vec3 =>
        [x+d,y+s+(v-s)*inset,z+t+(u-t)*inset];
      b.tint(red).colour.multiplyScalar(.38+.29*ny);
      b.face('lamp',[edge(-depth*.71,h,a,0),edge(depth*.71,h,a,0),
        edge(depth*.71,k,c,0),edge(-depth*.71,k,c,0)],[0,ny,nz]);
      for (const side of [-1,1]) {
        const left=edge(side*depth,h,a,.17), right=edge(side*depth,k,c,.17);
        b.tint(red).colour.multiplyScalar(.8+.44*ny);
        b.face('lamp',[edge(side*depth*.71,h,a,0),left,right,edge(side*depth*.71,k,c,0)],[.6*side,.8*ny,.8*nz]);
        b.tint(red).face('lamp',[left,right,edge(side*depth,v,u,0)],[side,0,0]);
      }
    }
  };
  for (const u of [-.19,.51]) for (const side of [-1,1]) {
    const a=x+side*.103;
    b.tint('#a41d18').box('lamp',a-.063,a+.063,y-.42,y-.12,z+u-.083,z+u+.083,'bt');
    b.tint(black).box('metal',a-.07,a+.07,y-.46,y-.39,z+u-.09,z+u+.09);
  }
  body([[-.38,.23],[-.14,.32],[.41,.32],[.62,.26],[.71,.09],[.69,-.19],[.48,-.24],[-.25,-.22],[-.38,-.11]],.17,.04,.213);
  body([[-.89,.04],[-.76,.32],[-.62,.38],[-.44,.32],[-.407,.085],[-.52,-.09],[-.78,-.14],[-.89,-.08]],-.65,.1,.185);
  b.tint(gilt).cylinder('lamp',x,y-.28,z-.362,.08,.115,7);
  for (const side of [-1,1]) {
    const disc = (u: number,v: number,r: number,off: number,tint: string) => {
      const at = (a: number): Vec3 => [x+side*off,y+v+r*Math.sin(a),z+u+r*Math.cos(a)];
      b.tint(tint);
      for (let j=0;j<9;j++) b.face('lamp',[[x+side*off,y+v,z+u],at(j*.69813),at((j+1)*.69813)],[side,0,0]);
    };
    for (const [u,v,r] of [[.436,.05,.139],[.04,-.046,.084],[-.111,.15,.053]]) {
      disc(u,v,r,.216,white);
      disc(u,v,r*.7,.222,black);
    }
    disc(-.679,.179,.084,.19,white);
    disc(-.692,.176,.053,.194,black);
    disc(-.811,-.013,.034,.195,black);
    const sx=x+side*.214;
    b.tint(black).face('lamp',[[sx,y+.268,z-.4],[sx,y+.28,z-.278],[sx,y-.214,z-.268],[sx,y-.162,z-.39]],[side,0,0]);
    b.tint(gilt).face('lamp',[[sx+side*.03,y+.285,z-.347],[sx+side*.03,y+.28,z-.324],
      [sx+side*.03,y-.194,z-.315],[sx+side*.03,y-.195,z-.34]],[side,0,0]);
    b.tint('#8f1512').face('lamp',[[sx,y+.29,z-.61],[sx,y+.49,z-.47],[sx,y+.466,z-.392],[sx,y+.222,z-.48]],[side,0,0]);
    b.tint(white).face('lamp',[[sx,y+.312,z-.716],[sx,y+.516,z-.699],[sx,y+.35,z-.623]],[side,0,0]);
  }
}

/** Alternate the side of the block carrying the red ox. A lot has to contain
 * the marker, so two neighbouring shops never get the same sign. */
export function merchantOx(b: CityMeshBuilder, lot: PeriodLot): boolean {
  if ((lot.character !== 'nanokamachi' && lot.character !== 'aizuTown')
    || (lot.typology !== 'shophouse' && lot.typology !== 'machiya') || lot.clearance < 2.82
    || lot.width < 4.55 || lot.storeys < 2) return false;
  const step = lot.character === 'nanokamachi' ? 148 : 264;
  const anchor = 853 + (lot.side === 1 ? step*.5 : 0);
  const offset = lot.p-anchor;
  if (Math.abs(offset-Math.round(offset/step)*step) >= lot.width/2) return false;
  const x = lot.side * (lot.width*.21), y = 4.15, z = -1.56;
  b.tint('#4e362e').box('metal',x-.07,x+.07,y+.77,y+.9,z-.92,.08);
  for (const u of [-.17,.49]) b.box('metal',x-.024,x+.024,y+.29,y+.78,z+u-.024,z+u+.024,'bt');
  b.tint('#84422b').box('metal',x-.26,x+.26,y+.691,y+.77,z-.96,z+.73);
  b.tint('#ffc876').box('lamp',x-.18,x+.18,y+.647,y+.694,z-.88,z+.62,'t');
  akabeko(b,x,y,z);
  return true;
}

/** Upright lacquer trays and tiered jubako with gold bands, in the side
 * windows of the lacquer shop. Keep the middle bay open for the entrance. */
export function lacquerCase(b: CityMeshBuilder, x: number) {
  b.tint('#42211d').box('wall',x-1.22,x+1.22,.39,.72,.34,.94);
  for (const side of [-1,1]) {
    const centre=x+side*.61;
    for (const [r,z,ink] of [[.473,.688,'#591a0e'],[.46,.662,'#f5b952'],[.435,.652,'#ce2c16'],[.374,.637,'#35101c']] as const) {
      const point = (i: number): Vec3 => [centre+r*Math.sin(i*Math.PI/8),2.15+r*Math.cos(i*Math.PI/8),z];
      b.tint(ink);
      for(let i=0;i<16;i++) b.face('lamp',[[centre,2.15,z],point(i),point(i+1)],[0,0,-1]);
    }
    // A small gilded five-petal plum crest at the centre.
    for (let i=0;i<5;i++) {
      const pt=(a: number,r: number): Vec3 => [centre+r*Math.sin(a),2.15+r*Math.cos(a),.62];
      const a=2*Math.PI*i/5;
      b.tint('#ebb468').face('lamp',[pt(a,.036),pt(a-.52,.141),pt(a,.189),pt(a+.52,.141)],[0,0,-1]);
    }
    for(let j=0;j<3;j++) {
      const y=.72+j*.201;
      b.tint((j+(side<0?0:1))%2 ? '#af220f' : '#351019').box('lamp',centre-.355,centre+.355,y,y+.183,.403,.85,'bk');
      b.tint('#d99c4e').box('lamp',centre-.357,centre+.357,y+.183,y+.203,.399,.85,'bk');
    }
  }
  for(const y of [1.41,2.8]) {
    b.tint('#573329').box('metal',x-1.22,x+1.22,y,y+.083,.31,.94,'k');
    b.tint('#ffca7a').front('lamp',x-1.2,x+1.2,y+.021,y+.046,.303);
  }
}

/** Split cedar tubs. Three dark hoops catch slivers of lamplight.
 * Stand just inside the timber piers, each on its own stone foot. */
export function misoTub(b: CityMeshBuilder, x: number) {
  b.tint('#898076').cylinder('granite',x,0,.55,.544,.145,12);
  for(let i=0;i<14;i++) {
    const angle=(i+.5)*Math.PI/7;
    const pt=(j: number,y: number): Vec3 => [x+.488*Math.cos(j*Math.PI/7),y,.55+.488*Math.sin(j*Math.PI/7)];
    b.tint(['#ac5d2c','#d08742','#8c4922','#bd7037'][i%4]!);
    b.face('lamp',[pt(i,.145),pt(i+.954,.145),pt(i+.954,1.17),pt(i,1.17)],
      [Math.cos(angle),0,Math.sin(angle)]);
  }
  for(const y of [.235,.408,1.01]) {
    b.tint('#251624').cylinder('metal',x,y,.55,.506,.058,14,false);
    b.tint('#ba804a').cylinder('lamp',x,y+.057,.55,.51,.013,14,false);
  }
  b.tint('#ad6b34').cylinder('metal',x,1.17,.55,.512,.055,14);
  for (const side of [-1,1]) b.tint('#a8794d').box('wall',x+side*.227-.043,x+side*.227+.043,1.225,1.281,.16,.94);
}
