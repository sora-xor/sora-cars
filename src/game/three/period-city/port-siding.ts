import type { CityMeshBuilder, Vec3 } from './geometry';
import { SIDING } from './harbour';
import { poseAt, type PeriodCityLayout } from './layout';
import { signIndex, signPrint } from './signs';

const IRON = '#40434f', STEEL = '#848389', BLACK = '#22222a', IVORY = '#e4dcc5', OCHRE = '#ef9f2e';
const FRONT: Vec3 = [0, 0, -1];

/** Square section steel. Its ends disappear into the posts or the rail shoes. */
function brace(b: CityMeshBuilder, a: Vec3, c: Vec3, half: number) {
  const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2];
  const run = Math.hypot(dx, dz), length = Math.hypot(run, dy);
  const u: Vec3 = [dz / run, 0, -dx / run];
  const v: Vec3 = [-dx * dy / (run * length), run / length, -dz * dy / (run * length)];
  const corner = (p: Vec3, i: number, j: number): Vec3 => [
    p[0] + half * (i * u[0] + j * v[0]), p[1] + half * j * v[1], p[2] + half * (i * u[2] + j * v[2]),
  ];
  for (const s of [-1, 1]) {
    b.face('metal', [corner(a,s,-1), corner(a,s,1), corner(c,s,1), corner(c,s,-1)], [s*u[0],0,s*u[2]]);
    b.face('metal', [corner(a,-1,s), corner(a,1,s), corner(c,1,s), corner(c,-1,s)], [s*v[0],s*v[1],s*v[2]]);
  }
}

/** On the ballast the light follows the same dusk and wet-weather response as
 * the pavement. The radial falloff goes over the sleepers, below the rail heads. */
function spill(b: CityMeshBuilder, x: number, z: number, rx: number, rz: number, level: number, cool = false) {
  const print = b.print, metres = b.poolMetres;
  b.print = [.5, 0, .5, 1];
  b.poolMetres = [0, 11, 11, 0];
  // Pool hue 1 picks out the mercury lamp against the warm locomotive beams.
  b.colour.setRGB(level + (cool ? 2 : 0), 0, -1);
  const rim = (a: number): Vec3 => [x + rx * Math.cos(a), .11, z + rz * Math.sin(a)];
  for (let i = 0; i < 16; i++) b.face('pool', [[x, .11, z], rim(i * Math.PI / 8), rim((i + 1) * Math.PI / 8)], [0, 1, 0]);
  b.print = print;
  b.poolMetres = metres;
}

/** A pair of braced end stops, staggered along the curve. White crossed boards
 * sit on the centre posts above the painted timber baulks. */
function buffer(b: CityMeshBuilder) {
  for (const x of [-.5335, .5335]) {
    b.tint('#554541').box('metal', x - .09, x + .09, .18, .27, -1.53, .52);
    b.tint(IRON);
    brace(b, [x,.23,-1.39], [x,1.07,0], .071);
    brace(b, [x,.23,.396], [x,1.07,0], .071);
    b.box('metal', x - .125, x + .125, .77, 1.17, -.09, .12, '');
    for (const z of [-1.42,.354]) b.tint(STEEL).box('metal', x - .113, x + .113, .125, .295, z - .085, z + .085);
  }
  b.tint('#a2362a').box('wall', -1.08, 1.08, .82, 1.135, .09, .298, '');
  for (const x of [-.84,0,.84]) b.tint(IVORY).box('metal', x - .167, x + .167, .816, 1.141, .086, .302, '');
  b.tint(BLACK).box('metal', -.052, .052, .97, 1.76, -.085, .098);
  b.box('metal', -.267, .267, 1.28, 1.814, -.084, -.013);
  b.tint(IVORY);
  for (const s of [-1,1]) brace(b, [-.208,1.55 - .208*s,-.091], [.208,1.55 + .208*s,-.091], .038);
}

/** Cast lamp cases with a deep half-round visor over each lens. */
function aspect(b: CityMeshBuilder, y: number, red: boolean) {
  const ring = (i: number, r: number, z: number): Vec3 => [r * Math.cos(i * Math.PI / 8), y + r * Math.sin(i * Math.PI / 8), z];
  const animation = b.animation;
  b.animation = [0,3];
  for (let i = 0; i < 16; i++) {
    const j = i + 1, a = (i + .5) * Math.PI / 8;
    const normal: Vec3 = [Math.cos(a), Math.sin(a), 0];
    b.tint(IRON).face('metal', [ring(i,.212,-.218),ring(j,.212,-.218),ring(j,.212,-.31),ring(i,.212,-.31)], normal);
    b.tint('#11141b').face('metal', [ring(i,.212,-.31),ring(j,.212,-.31),ring(j,.144,-.31),ring(i,.144,-.31)], FRONT);
    if (i < 8) {
      const edge = (k: number) => ring(k,.208,-.412 - .198 * Math.sin(k * Math.PI / 8));
      const hood = [ring(i,.208,-.31),ring(j,.208,-.31),edge(j),edge(i)];
      b.tint(BLACK).face('metal', hood, normal);
      b.face('metal', hood, [-normal[0],-normal[1],0]);
    }
    if (red) b.colour.setRGB(4.2, .026, .008);
    else b.colour.setRGB(.008, .039, .028);
    b.face(red ? 'lamp' : 'metal', [[0,y,-.333],ring(i,.144,-.31),ring(j,.144,-.31)], FRONT);
  }
  if (red) b.beacon(0, y, -.341, 3.2, .032, .011, .39);
  b.animation = animation;
}

function signal(b: CityMeshBuilder) {
  b.tint('#878076').box('stone', -.33, .33, -.23, .31, -.29, .58);
  b.tint('#b1aea2').cylinder('metal',0,.31,0,.107,4.82,10);
  for (const y of [.34,.88,1.42]) b.tint(BLACK).cylinder('metal',0,y,0,.115,.27,10,false);
  b.tint(IRON);
  for (const x of [-.168,.168]) b.box('metal', x-.021, x+.021, .31, 4.41, .378, .422);
  for (let h=.57; h<3.81; h+=.31) b.box('metal', -.17, .17, h, h+.034, .38, .42, 'lr');
  for (const h of [1.31,3.61,4.33]) b.box('metal', -.214, .214, h, h+.047, -.07, .428);
  b.box('metal', -.43, .43, 3.52, 3.61, -.249, .46, '');
  b.tint(BLACK).box('metal', -.254, .254, 3.86, 5.04, -.205, .138, '');
  // Octagonal outline of the pressed backplate.
  b.box('metal', -.367, .367, 3.966, 4.934, -.221, -.139, '');
  for (const s of [-1,1]) {
    const edge = 4.45 + s*.484, tip = 4.45 + s*.715;
    b.face('metal', [[-.367,edge,-.221],[.367,edge,-.221],[.136,tip,-.221],[-.136,tip,-.221]], FRONT);
  }
  aspect(b,4.194,true);
  aspect(b,4.706,false);
  // Black enamel route number and ventilated relay cabinet.
  b.tint(IVORY).box('metal', -.233,.233,2.41,3.01,-.169,-.086);
  b.tint(BLACK).front('metal', -.212,.212,2.431,2.989,-.173);
  b.tint(IVORY).front('metal', -.068,.009,2.519,2.901,-.177);
  b.front('metal', -.125,.133,2.519,2.573,-.178);
  b.face('metal', [[.009,2.901,-.177],[.101,2.82,-.177],[.101,2.764,-.177],[.009,2.823,-.177]], FRONT);
  b.tint('#766e65').box('stone', -.52,.52,-.19,.25,1.23,1.98);
  b.tint('#888c84').box('metal', -.424,.424,.25,1.48,1.32,1.87);
  b.tint('#565963').box('metal', -.48,.48,1.48,1.55,1.256,1.927);
  b.tint('#b1afa0').box('metal', -.45,-.421,.303,1.443,1.37,1.82);
  for (let y=1.11; y<1.38; y+=.055) b.tint(IRON).side('metal',-.456,1.44,1.75,y,y+.024,-1);
  b.box('metal',-.505,-.445,.76,.94,1.688,1.723,'');
}

/** A maintenance gallery above a lattice mast on the far side of both tracks. */
function tower(b: CityMeshBuilder, p: number, sodium: boolean) {
  const w = .435, top = 10.4;
  b.tint('#80766f').box('stone',-.74,.74,-.24,.338,-.74,.74);
  for (const x of [-w,w]) for (const z of [-w,w]) {
    b.tint(IRON).box('metal',x-.121,x+.121,.338,.51,z-.121,z+.121);
    b.tint('#716761').box('metal',x-.06,x+.06,.51,top,z-.06,z+.06);
  }
  b.tint(IRON);
  for (let i=0; i<8; i++) {
    const h = .44 + i*1.24, a = i%2 ? w : -w;
    for (const s of [-w,w]) {
      brace(b,[s,h,a],[s,h+1.24,-a],.033);
      brace(b,[a,h,s],[-a,h+1.24,s],.033);
    }
  }
  for (const x of [-.2,.2]) b.box('metal',x-.021,x+.021,1.06,top+.84,.512,.556);
  for (let y=1.13; y<top; y+=.338) b.box('metal',-.203,.203,y,y+.04,.514,.554,'lr');
  b.box('metal',-1.48,1.48,top-.17,top,-.68,.684,'');
  for (const s of [-1,1]) {
    brace(b,[s*w,9.12,0],[s*1.346,10.29,0],.056);
    const x = 1.4*s;
    for (const z of [-.584,.584]) b.box('metal',x-.035,x+.035,top,top+1.03,z-.035,z+.035);
    b.tint(OCHRE).box('metal',x-.037,x+.037,top+.96,top+1.03,-.61,.61);
    b.tint(IRON);
  }
  for (const z of [-.584,.584]) for (const y of [top+.462,top+.96])
    b.box('metal',-1.4,1.4,y,y+.072,z-.039,z+.039,'lr');
  const light: Vec3 = sodium ? [4.13,2.26,.711] : [2.56,3.46,3.88];
  // A tilted glass front, with the lens recessed behind a pressed steel rim.
  for (const x of [-.908,0,.908]) {
    b.tint(STEEL).box('metal',x-.359,x+.359,11.06,11.63,-.749,-.506,'');
    b.tint(IRON).box('metal',x-.391,x+.391,11.605,11.685,-1.227,-.549,'');
    for (const u of [x-.359,x+.359]) b.face('metal',[[u,11.06,-.749],[u,11.61,-.749],[u,11.61,-1.126]],[Math.sign(u-x),0,0]);
    b.colour.setRGB(...light);
    b.face('lamp',[[x-.359,11.06,-.749],[x+.359,11.06,-.749],[x+.359,11.61,-1.126],[x-.359,11.61,-1.126]],[0,-.565,-.825]);
    b.beacon(x,11.29,-.95,...light,.628);
  }
  b.wallLamp(0,11.15,-1.22,sodium ? 2.3 : -2.3,p);
  spill(b,0,-4.2,9,3.51,.111,!sodium);

  // Sanei's blue yard sign high enough to clear the rolling stock.
  if (sodium) {
    const print = b.print;
    b.tint(IRON).box('metal',-2.11,2.11,6.761,8.446,-.599,-.46,'');
    b.print = signPrint('board',signIndex('board','三栄海運'));
    b.colour.setRGB(0,.5,1);
    b.front('sign',-2.05,2.05,6.821,8.386,-.61);
    b.print = print;
  }
}

/** Shinkō's narrow gauge sidings, in the same track bed as freightSidings.
 * The side view uses the locomotive frame (+X towards the approaching car). */
export function siding(b: CityMeshBuilder, layout: PeriodCityLayout) {
  const yard = layout.street.galleries?.find(g => g.kind === 'freight-sidings' && g.side === 1 && g.from <= SIDING.p && g.to > SIDING.p);
  if (!yard) return;
  const centre = yard.clearance ?? 10, near = centre - 1.9;
  const place = (p: number, depth: number, yaw = 0, level = 0) => {
    const a = poseAt(layout.course,p), d = a.width + depth;
    b.frame(a.x + d*Math.cos(a.heading), a.y + level, a.z - d*Math.sin(a.heading), a.heading + yaw);
  };
  // The shared track draws the sleepers' upper faces. Give the nearer row
  // exposed end grain and rusty bearing plates where the camera passes it.
  for (let i=Math.ceil(yard.from/.65); i*.65<1134; i++) {
    place(i*.65,near);
    b.tint('#392f2b').box('wall',-1.05,1.05,.021,.083,-.11,.11,'btr');
    b.tint(i%5 ? '#755346' : '#846458').box('metal',-.68,-.395,.083,.106,-.087,.087,'br');
  }
  place(1053,near);
  buffer(b);
  place(1056,centre+1.9);
  buffer(b);
  place(1065,near-2.65,.175);
  signal(b);
  for (const p of [1089,1127]) {
    place(p,centre+5.14,Math.PI/2-.33);
    tower(b,p,p===1089);
  }
  place(SIDING.p,SIDING.depth,Math.PI/2);
  spill(b,11.98,0,6.72,1.78,.191);
  // Lens centres on the D58 mesh, measured above the rail head.
  place(SIDING.p,SIDING.depth,Math.PI/2,SIDING.rail);
  for (const s of [-1,1]) {
    b.beacon(4.398,2.571,s*.223,3.6,2.46,1.17,.299);
    b.beacon(5.303,1.336,s*.789,2.95,.721,.034,.218);
    b.beacon(-5.303,1.336,s*.789,2.91,.041,.015,.211);
  }
  b.beacon(.122,3.926,0,3.24,.748,.038,.33);
  b.wallLamp(4.76,2.571,0,1.83,SIDING.p-4.76);
  b.frame(0,0,0,0);
}
