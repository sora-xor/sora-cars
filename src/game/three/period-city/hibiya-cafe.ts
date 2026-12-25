import type { CityMeshBuilder } from './geometry';
import { FLORA_KIND } from './flora';
import { signIndex, signPrint } from './signs';

const TIMBER = '#503329', OAK = '#985f40', IVORY = '#e4cfac', ENAMEL = '#245054';

/** The corner of the park faces the approach for a few seconds before the
 * turn. A coffee counter under a canvas awning occupies the end of the path. */
export function coffeeCounter(b: CityMeshBuilder) {
  const print = b.print;
  b.tint('#8e8278').box('granite',-5.68,5.68,-.62,.14,-2.94,5.8);
  b.tint('#c9b69b').box('stone',-5.5,5.5,.14,.26,-2.67,5.55);
  b.tint('#783d31').box('wall',-4.45,4.45,.26,3.87,1.64,5);
  b.tint(TIMBER).box('wall',-4.46,4.46,.26,1.29,0,1.71);
  b.tint(OAK).box('metal',-4.62,4.62,1.29,1.4,-.25,1.7);
  // Raised panels and a brass foot rail on the street face.
  for (let j=-3; j<=3; j++) {
    b.tint('#824732').front('wall',1.22*j-.55,1.22*j+.55,.38,1.18,-.016);
    b.tint('#743c29').front('wall',1.22*j-.49,1.22*j+.49,.45,1.11,-.027);
  }
  b.tint('#b09468').box('metal',-4.5,4.5,.53,.58,-.24,-.18);
  for (const side of [-1,1]) {
    const x = side*4.29;
    b.tint(TIMBER).box('wall',x-.16,x+.16,1.4,3.93,0,1.86);
    b.tint(IVORY).box('wall',x-.12,x+.12,.26,3.83,-1.96,-1.72);
    b.tint(ENAMEL).box('metal',x-.18,x+.18,.26,.99,-2.02,-1.66);
    const planter = side*5.04;
    b.tint('#9b6144').cylinder('granite',planter,.26,-1.69,.4,.73,9);
    b.plant(FLORA_KIND.bush,planter,.87,-1.69,2,1.49,.094,.26,.087,side+2);
  }
  // Backlit menu slats and bottles behind the counter. The depth between
  // the shelves and the posts gives the frontage parallax through the turn.
  b.tint('#79503d').front('lamp',-4.13,4.13,1.4,3.57,1.61);
  for (let j=0; j<11; j++) {
    const x = -3.67 + .73*j;
    b.tint(j%4 ? '#ffd197' : '#ea9e54').front('lamp',x-.274,x+.274,2.48,3.42,1.56);
    for (let k=0;k<3;k++)
      b.tint('#51261d').front('wall',x-.183,x+.125+.022*k,3.23-.23*k,3.31-.23*k,1.54);
  }
  for (let row=0;row<2;row++) {
    const y = 1.44 + row*.43;
    b.tint(OAK).box('wall',-4.12,4.12,y,y+.07,1.13,1.63);
    for (let i=0;i<21;i++) {
      const x = (i-10)*.38;
      b.tint(['#91895f','#343e39','#ffa450','#991e14'][i%4]!).box('metal',x-.105,x+.105,y+.07,y+.33,1.16,1.38);
    }
  }
  for (const x of [-3.1,0,3.1]) {
    b.tint(TIMBER).cylinder('metal',x,2.95,.36,.026,.8,6);
    b.tint('#ad824b').cylinder('metal',x,2.92,.36,.32,.12,8);
    b.colour.setRGB(2.6,1.48,.58);
    b.cylinder('lamp',x,2.64,.36,.21,.28,8);
    b.beacon(x,2.78,.36,1.5,.75,.26,.57);
  }

  b.tint(ENAMEL).box('metal',-4.8,4.8,3.72,4.18,-.68,5.46);
  b.tint('#a7987a').box('metal',-4.85,4.85,4.18,4.26,-.73,5.51);
  b.tint('#245451').gableRoof('roof',-4.6,4.6,-.4,5.3,4.27,1.37);
  b.tint('#693d2c').gableEnds('wall',-4.6,4.6,-.4,5.3,4.27,1.37);
  for (let i=0; i<21; i++) {
    const x = (i-10.5)*.446;
    b.tint(i%2 ? IVORY : '#8c2821');
    b.face('floodlit',[[x,3.04,-2.19],[x+.446,3.04,-2.19],[x+.446,3.83,-.11],[x,3.83,-.11]],[0,.935,-.355]);
    b.front('floodlit',x,x+.446,2.79,3.04,-2.19);
  }
  b.tint('#463d30').box('metal',-3.1,3.1,3.8,5.47,-.8,-.34);
  b.print = signPrint('fascia',signIndex('fascia','喫茶 白鳥'));
  b.tint('#fff4d4').front('sign',-2.97,2.97,3.9,5.37,-.82);
  b.print = [0,0,1,1];
  b.colour.setRGB(.86,0,2.58);
  b.flat('pool',-4.18,4.18,0,-2.58,.268);
  b.print = print;
}
