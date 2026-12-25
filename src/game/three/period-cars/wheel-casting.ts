import * as THREE from 'three';
import type { WheelStyle } from '../../car-builds';
import { type Buckets, type V2, lerp, sweep } from './shapes';
import { pieceKey, type PieceMaterial } from './shell';
import { silverTrim } from './wheel-roundel';

type Style = Exclude<WheelStyle, 'stock'>;
const tau = Math.PI * 2;
const painted = pieceKey('rim');

function lathe(face: number, rows: readonly V2[], steps = 48) {
  const profile = rows.map(([r,x]) => new THREE.Vector2(r,face+x));
  return new THREE.LatheGeometry(profile,steps).rotateZ(-Math.PI/2);
}

/** A dark valve with a bright retaining nut. Place it in a gap between
 * the spokes on the machined land, and lean the stem towards the axle. */
function valve(spin: Buckets, rim: number, face: number, style: Style) {
  const a = Math.PI * ({ hachi: .625, mesh: 2/3, star: .6, dish: .75, steel: 2/3, disc: .71 } as const)[style];
  const stem = (part: THREE.BufferGeometry, dark: boolean) => {
    silverTrim(spin,part.rotateY(.34).translate(face,0,rim-.012).rotateX(a),dark);
  };
  stem(lathe(0,[[.0065,-.002],[.0065,.004],[.0055,.005],[.0046,.005]],10),true);
  stem(lathe(0,[[.005,.004],[.005,.007],[.004,.008],[.003,.008]],6),false);
  stem(lathe(0,[[.0035,.007],[.0035,.012],[.004,.0125],[.004,.0185],[.003,.0195]],10),true);
  // A centre fan closes the cap without a pinhole or sub-weld triangles.
  stem(new THREE.CircleGeometry(.003,10).rotateY(Math.PI/2).translate(.0195,0,0),true);
}

/** Turn the outer flange, the narrow recessed line under the lip and the
 * inner shoulder separately. The shoulder receives the forged spoke ends. */
export function rolledRim(spin: Buckets, style: Style, rim: number, face: number, replacement: boolean) {
  const steel = style === 'steel';
  const profile = lathe(face, [
    [rim-.003, -.011], [rim+.001, -.004], [rim+.0028, .003], [rim+.0013, .007],
    [rim-.001, .0084], [rim-.004, .0084], [rim-.006, .0067], [rim-.0075, .0025],
  ],56);
  if (steel) spin.geometry(painted,profile);
  else silverTrim(spin,profile);
  silverTrim(spin,lathe(face,[[rim-.0074,.0025],[rim-.0094,.0025]],56),true);
  const land = lathe(face, [
    [rim-.0093,.0025], [rim-.0105,.0039], [rim-.013,.004], [rim-.015,.0025],
    [rim-.0165,-.001], [rim-.0175,-.021],
  ],56);
  if (steel || style === 'hachi' || style === 'star') spin.geometry(painted,land);
  else silverTrim(spin,land);
  // The outer barrel hides the backs of the castings in a steered view.
  spin.geometry(painted,lathe(0, [
    [rim-.004,-face], [rim-.003,face-.011],
  ],36));
  if (replacement) {
    // A replacement on the coupe keeps its original brakes. The backing
    // plate leaves with its stock wheel, so include one behind the rotor.
    const liner = lathe(0, [
      [rim-.001,face-.005], [rim-.001,-.08], [rim-.007,-.121], [.118,-.121],
    ],40);
    silverTrim(spin,liner,true);
  }
  valve(spin,rim,face,style);
}

// (depth from the crown, fraction of half-width) in a plane across a spoke.
// The five-point star has a shallow fluted centre, the turbine a folded edge.
const cast: V2[] = [[-1,-.6],[-.66,-1],[-.21,-.94],[-.04,-.55],[0,0],[-.04,.55],[-.21,.94],[-.66,1],[-1,.6]];
const fluted: V2[] = [[-1,-.71],[-.65,-1],[-.16,-.99],[0,-.76],[-.13,-.42],[-.16,0],[-.13,.42],[0,.76],[-.16,.99],[-.65,1],[-1,.71]];
const wire: V2[] = [[-1,-.64],[-.38,-1],[-.03,-.54],[-.03,.54],[-.38,1],[-1,.64]];
const vane: V2[] = [[-1,-.9],[-.2,-1],[0,-.68],[-.27,.68],[-1,1]];

/** Loft each section into flared fillets at the hub and rim. Opposite
 * sets cross at different depths on the basket weave. The embedded
 * ends are left open under the hub flange and the rim shoulder. */
export function formedSpokes(spin: Buckets, style: Style, count: number, outer: number, at: number,
  width0: number, width1: number, depth: number, twist: number, material: PieceMaterial) {
  const mesh = style === 'mesh', fan = style === 'disc';
  const profile = mesh ? wire : fan ? vane : style === 'star' ? fluted : cast;
  // Put a station under the edge of the boss, then ease the two
  // strands over one another at the crossing, two thirds of the way out.
  const stations = mesh ? [0,.097,.286,.48,.665,.849,1] : fan ? [0,.16,.49,.84,1] : [0,.13,.27,.53,.78,.91,1];
  // The turbine's fins penetrate the curved plate so the return cannot
  // lift off the underlying metal when viewed at a grazing angle.
  const thickness = mesh ? depth*.80 : fan ? depth*2 : depth;
  const start = style === 'star' ? .047 : .055;
  const end = outer + (style === 'dish' ? .006 : 0);
  const sweepAngle = mesh ? Math.sign(twist) * Math.PI/8 : twist;
  for (let i = 0; i < count; i++) {
    const path = stations.map(t => {
      const r = lerp(start,end,t), bow = 4*t*(1-t);
      const a = i*tau/count + sweepAngle*t;
      const c = Math.cos(a), s = Math.sin(a);
      const fillet = (1-t)**6 + t**7;
      const scale = fan ? 1 : mesh ? .83 + .53*fillet : .84 + .35*fillet;
      const half = .5 * lerp(width0,width1,t) * scale;
      // The rear wires drop another 7 mm under the front set at each
      // crossing. The front set climbs into the machined edge at the hub.
      const lift = mesh ? (twist > 0 ? .005 : -.002) * bow : fan ? .004 * bow : .008 * bow;
      const x = at + lift - (fan ? .004 : .006) * t**4;
      return {
        at: [x,-r*s,r*c], side: [thickness,0,0], up: [0,half*c,half*s],
      } as const;
    });
    sweep(spin,pieceKey(material),profile,path,false,false);
  }
}

export function deepDish(spin: Buckets, rim: number, face: number) {
  silverTrim(spin,lathe(face,[
    [rim-.017,-.012], [rim*.89,-.019], [rim*.86,-.027], [rim*.80,-.043],
    [rim*.767,-.048], [rim*.744,-.049], [rim*.724,-.051], [rim*.71,-.056], [rim*.71,-.078],
  ],56));
}

export function turbinePlate(spin: Buckets, rim: number, face: number) {
  spin.geometry(painted,lathe(face,[
    [rim*.94,-.009], [rim*.89,-.003], [rim*.835,-.002], [rim*.80,-.004],
    [rim*.68,-.003], [rim*.53,.001], [rim*.47,.002], [.060,.002],
  ]));
}

/** Punch the six cooling windows through a pressed web, then roll their
 * edges into the shadowed return. The actual rotor shows through each. */
export function pressedSteel(spin: Buckets, rim: number, face: number) {
  const x = face-.021, centre = rim*.64, hole = rim*.12;
  // Use the same 20 stations as the rolled lip. Leave out the duplicate
  // endpoint so the index weld cannot collapse a closing triangle.
  const circle = (r: number, u = 0, v = 0) => Array.from({ length: 20 }, (_, k) =>
    new THREE.Vector2(u + r*Math.cos(k*tau/20), v + r*Math.sin(k*tau/20)));
  const shape = new THREE.Shape(circle(rim*.825));
  shape.holes.push(new THREE.Path(circle(rim*.418)));
  for (let i = 0; i < 6; i++) {
    const a = i*tau/6, u = centre*Math.cos(a), v = centre*Math.sin(a);
    shape.holes.push(new THREE.Path(circle(hole,u,v)));
    const lip = lathe(x,[[hole+.0005,0],[hole-.002,-.001],[hole-.0035,-.004]],20);
    spin.geometry(painted,lip.translate(0,v,-u));
    const throat = lathe(x,[[hole-.0035,-.004],[hole-.004,-.011]],20);
    spin.geometry(pieceKey('trim'),throat.translate(0,v,-u));
  }
  const web = new THREE.ShapeGeometry(shape,10).rotateY(Math.PI/2).translate(x,0,0);
  spin.geometry(painted,web);
  spin.geometry(painted,lathe(face,[
    [rim*.94,-.014], [rim*.90,-.021], [rim*.864,-.026], [rim*.84,-.024], [rim*.804,-.021],
  ]));
  spin.geometry(painted,lathe(face,[
    [rim*.423,-.021], [rim*.396,-.018], [.064,-.009], [.057,-.009],
  ]));
}
