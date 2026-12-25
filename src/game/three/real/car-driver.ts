import * as THREE from 'three';
import guides from './kasuri.generated.json';
import { storyHair } from './story-hair';

type XYZ = [number,number,number];
type Sweep = [number, number, number, number, XYZ, XYZ, XYZ, XYZ];
const { smoothstep } = THREE.MathUtils;

/** Fit both the comb and the individual flyaways in Blender millimetres,
 * then convert to the seated frame. The higher side part rolls back
 * while the lower fringe curves in towards the brow. */
export function fitLock(p: THREE.Vector3, t: number, reverse: boolean, raised: boolean, close = false) {
  const {x,y,z} = p;
  const side = Math.abs(x);
  const crown = smoothstep(y,1141,1194);
  const front = smoothstep(z,-183,-112);
  const fall = t*t * front;
  const temple = smoothstep(side,34,74);
  const part = Math.exp(-(((x+34)/23)**2));
  const lift = raised ? (13 + 8*part) * (1-temple) * fall : 0;
  const wave = reverse ? Math.sin(.081*x+.041*z) : Math.cos(.089*x+.044*z);
  const roll = raised ? 1 : .47;
  let dx = lift*.63 + (raised ? 6 : -2)*crown + 3.1*wave*fall;
  let dy = lift + crown*roll*(2.1+2.9*wave) + 3.4*wave*fall;
  let dz = -lift*.31 - fall*(5.6+6.8*temple) + 2.1*roll*wave*front;
  if (close) {
    // The part curves in from the crown. Roll the two banks away
    // from the seam, then comb them back in towards the forehead.
    const bank = x + (raised ? 27 : 34) - 6*Math.sin(.028*(z+145));
    const root = smoothstep(y,1101,1166)*smoothstep(z,-237,-127);
    const fringe = (1-temple)*fall;
    const curl = Math.sin(.11*x+.05*z+(raised ? 1.7 : 0));
    dx += root*3.7*Math.tanh(bank/14) + fringe*(4.1+2.5*curl);
    dy += root*(2.3-7.4*Math.exp(-((bank/14)**2))) + fringe*2.4*curl;
    // On the high part the shaft turns back up from the brow, but
    // the weight of its loose end still carries it downwards.
    if (raised) dy -= (5.5+4.5*part)*t*t*fringe;
    dz -= fringe*(5.2+2.1*curl) + 2.9*root;
    // Pull the free edge back against the temple. Fit the broad locks
    // and their loose fibres in the same frame, before mirroring the part.
    const depth = -z-dz;
    const guard = smoothstep(depth,120,151)*(1-smoothstep(depth,185,222));
    const tuck = guard*smoothstep(side,57,76)*(1-smoothstep(y+dy,1034,1114));
    const turn = Math.max(0,Math.abs(x+dx)-71);
    dx -= Math.sign(x)*.69*tuck*turn;
    dz -= 2.3*tuck*fall;
  }
  return p.set(-.3528 + (reverse ? -1 : 1)*(x+dx)*.001, (y+dy)*.001, (z+dz)*.001);
}

// Sweeps fitted under the parting, in front of the ear and around the
// cropped nape. The first two rows sit behind the long fringe. The tips
// on the last rows curl in towards the neck and clear the ear itself.
const sideLocks: [number,XYZ,XYZ,XYZ,XYZ][] = [
  [15,[23,1176,-222],[48,1180,-123],[39,1142,-98],[52,1114,-117]],
  [15,[37,1171,-221],[66,1175,-132],[57,1128,-100],[61,1094,-118]],
  [14,[52,1160,-211],[84,1160,-146],[72,1118,-112],[75,1073,-138]],
  [11,[58,1150,-208],[92,1150,-164],[78,1097,-143],[76,1040,-166]],
  [11,[60,1142,-224],[91,1139,-192],[83,1085,-164],[77,1037,-181]],
  [16,[44,1165,-264],[95,1140,-206],[96,1117,-186],[85,1071,-207]],
  [17,[34,1163,-281],[92,1146,-253],[91,1094,-228],[78,1044,-250]],
  [16,[45,1145,-285],[86,1112,-250],[81,1057,-245],[61,993,-255]],
  [13,[40,1134,-296],[79,1102,-282],[70,1045,-267],[53,976,-260]],
];

// Cross the temple in front of the ear. The two borders tuck under
// the face and short scalp hair. The middle sweeps extend further to
// support the sideburn. Millimetres in the same frame as sideLocks.
const templeGuides: [XYZ,XYZ,XYZ,XYZ][] = [
  [[34,1160,-162],[44,1134,-127],[48,1111,-134],[57,1075,-146]],
  [[44,1163,-169],[56,1132,-121],[61,1101,-140],[62,1066,-151]],
  [[56,1164,-178],[72,1135,-128],[75,1084,-144],[68,1058,-163]],
  [[60,1162,-194],[87,1133,-140],[84,1073,-147],[71,1046,-169]],
  [[63,1154,-210],[92,1121,-154],[88,1071,-165],[72,1045,-178]],
  [[59,1148,-221],[92,1118,-180],[89,1083,-181],[73,1055,-189]],
  [[48,1143,-231],[77,1125,-204],[78,1099,-199],[68,1070,-201]],
];

export type LockTip = { guide: THREE.Vector3[], origin: number, lock?: THREE.Vector3[] };

/** Each broad guide carries a mass of hair. At close range layer narrow
 * curved locks over the same guides. Their ends peel away from each other
 * before the individual Manazashi strands break up the silhouette. */
export function sweptHair(reverse: boolean, raised: boolean, close = false, tips?: LockTip[]) {
  const positions: number[] = [], colours: number[] = [], indices: number[] = [];
  const comb: number[] = [], strands: number[] = [];
  const colour = new THREE.Color('#211e1d');
  const crown = new THREE.Vector3(0, 1088, -220);
  const curvature = new THREE.Vector3(1.66, 1, 1);
  const tangent = new THREE.Vector3(), point = new THREE.Vector3(), across = new THREE.Vector3();
  const radial = new THREE.Vector3(), vertex = new THREE.Vector3();
  const startPoint = new THREE.Vector3(), endPoint = new THREE.Vector3();
  let serial = 0;
  function combTangents(start: number, rings: number, stride: number, cell: number) {
    // Tangents follow the final bend at every column of the cut. A
    // single centre-line tangent makes the whole ribbon flash at once.
    for (let i = 0; i <= rings; i++) for (let j = 0; j < stride; j++) {
      const k = start + stride*i + j;
      startPoint.fromArray(positions,3*(i ? k-stride : k));
      endPoint.fromArray(positions,3*(i<rings ? k+stride : k));
      tangent.subVectors(endPoint,startPoint).normalize();
      strands.push(tangent.x,tangent.y,tangent.z,cell);
    }
  }
  function backing(direction: number) {
    const start = positions.length/3, stride = templeGuides.length, rings = 9;
    const bank = templeGuides.map(row => new THREE.CubicBezierCurve3(...row.map(p => new THREE.Vector3(...p))));
    const sign = reverse ? -direction : direction;
    const seed = .17 + .14*(1+direction) + (raised ? .47 : 0);
    const high = raised ? 1 : 0;
    for (let i=0; i<=rings; i++) for (let j=0; j<stride; j++) {
      const u=j/(stride-1), t=i/rings;
      bank[j]!.getPoint(t,point);
      const bow = Math.sin(Math.PI*t);
      const ruffle = Math.sin(2.7*j+9.6*seed);
      positions.push(-.3528+sign*(point.x+.74*bow*ruffle)*.001,
        (point.y+direction*1.5+(2*high+2.1*ruffle)*t*t)*.001,
        (point.z-(4*high+direction*1.2)*bow)*.001);
      const dye = (.63+.12*ruffle)*(.81+.19*bow);
      colours.push(colour.r*dye,colour.g*dye,colour.b*dye);
      // The atlas edges are frayed for a free-floating lock. Both
      // seams of this backing are buried, so sample its dense centre.
      comb.push(.12+.76*u,t);
      if (i && j) {
        const k=start+stride*i+j;
        if (direction===1) indices.push(k-stride-1,k-1,k-stride,k-stride,k-1,k);
        else indices.push(k-stride-1,k-stride,k-1,k-stride,k,k-1);
      }
    }
    combTangents(start,rings,stride,1.34+.03*seed);
  }
  function section(path: THREE.CubicBezierCurve3, width: number, rings: number, facets: number,
    variant: number, offset = 0, fraction = 1, under = false) {
    const start = positions.length / 3, stride = facets + 1;
    const fine = fraction < 1;
    const seed = (++serial * .618033989) % 1;
    const phase = 2*Math.PI*seed;
    const tone = [0.85, 1.05, 1.19, 1.12][variant]! * (fine ? .79+.39*seed : 1);
    // Integer keys are the four distant atlas cells. At close range the
    // fractional part identifies the undercoat or the looser outer locks
    // and gives each a stable texture offset as the head turns.
    const cell = variant + (close ? (fine ? .22 : .11) + .085*seed : 0);
    const forelock = path.v3.z > -155;
    const sideburn = close && !forelock && path.v3.z > -189;
    const cheek = under && forelock ? smoothstep(Math.abs(path.v3.x),54,75) : 0;
    const fringe = forelock && !under;
    // The undercoat stops short of the outside locks, particularly on
    // the fringe. Never let all three layers end at one blunt line.
    const reach = !close ? 1 : fine
      ? (fringe ? .986 : .977) + .042*Math.sin(phase*2.7) - cheek*(.038+.047*seed)
      : (fringe ? .934 : .962) + .021*Math.cos(phase*2.1);
    const exposed = close && (forelock || sideburn);
    // A wide forelock has more fibres to shed. Start releasing those
    // sooner so its split ends match the adjoining narrow wisps.
    const wide = forelock ? smoothstep(width,18,30) : 0;
    const release = fine ? .54+.14*seed-.09*wide : .47+.08*seed;
    const gauge = fine && exposed ? .77+.39*Math.cos(phase*2.1)**2 : 1;
    for (let i = 0; i <= rings; i++) {
      const t = i/rings;
      const along = t+(reach-1)*t**3;
      path.getPoint(along, point);
      // Extended tips keep the exit tangent. Three clamps the forward
      // sample at 1, which would reverse the cross-section beyond it.
      path.getTangent(Math.min(along,1), tangent);
      radial.copy(point).sub(crown).multiply(curvature).normalize();
      across.crossVectors(radial,tangent).normalize();
      const arch = Math.sin(Math.PI*t);
      const radius = width * (.69+.31*arch) * (1-.43*t**3);
      // Keep the bulk at the crown. Near the free edge, let the outer
      // locks draw together into fine points and bury the wider backing.
      const feather = exposed ? smoothstep(t,release,1) : t**4;
      const half = fine ? radius*fraction*gauge*(1-(forelock ? .982 : sideburn ? .971 : .76)*feather)
        : close ? radius*(1-(exposed ? .954 : .35)*feather) : radius;
      if (fine) {
        const wave = .23*arch*Math.sin(phase+5.*t) + .28*t*t*Math.cos(phase*3.);
        const lane = offset + wave;
        const bow = (1-lane*lane)*radius*.225;
        const loft = (under ? 1.3 : 2.9) + 2.4*seed;
        point.addScaledVector(across,lane*radius)
          .addScaledVector(radial,bow + loft*arch - 2.6*(1-t)**3 + 1.5*t*t);
        if (exposed) {
          // Adjacent locks share a bend and then cross, loosening at
          // different depths instead of converging on one sharp point.
          const loose = t*t*smoothstep(t,.38,.96);
          const curl = Math.sin(phase*2.3+3.6*t);
          const fan = sideburn ? 1 : .8;
          point.addScaledVector(across,loose*fan*(2.9*curl + 1.6*offset))
            .addScaledVector(radial,loose*fan*1.4*Math.cos(phase+4.7*t));
          point.y += loose*(3.2*Math.sin(phase*4.3) + (sideburn ? 0 : 1.8*offset));
        }
        // Let the short layers above each sideburn fan over the edge of
        // the undercoat, with the inner wisp curling towards the brow.
        if (cheek) {
          const sign = Math.sign(path.v3.x);
          const sweep = cheek*t*t*(1-sign*offset);
          point.x -= sign*5.8*sweep;
          point.z += 5.2*sweep;
          point.y += 2*sweep;
        }
        // Lay only one edge of each raised section against its neighbour.
        across.applyAxisAngle(tangent,.43*Math.sin(phase+3.9*t)*arch);
      }
      for (let j = 0; j <= facets; j++) {
        const u = j/facets, s = 2*u-1;
        const split = close ? (.64*Math.sin(phase*4.1+9*u)+.36*Math.cos(phase+17*u))*t**4 : 0;
        vertex.copy(point).addScaledVector(across,s*half)
          .addScaledVector(radial,(1-s*s)*half*(fine ? .34 : .225))
          .addScaledVector(tangent,split*(fine ? 1.1 : 4.1)*(exposed ? .47-.32*feather : 1));
        fitLock(vertex,along,reverse,raised,close);
        positions.push(vertex.x,vertex.y,vertex.z);
        const dye = tone * (1-.21*s*s) * (.74+.26*arch);
        colours.push(colour.r*dye,colour.g*dye,colour.b*dye);
        comb.push(u,t);
        if (i && j) {
          const k = start + stride*i + j;
          indices.push(k-stride-1,k-1,k-stride, k-stride,k-1,k);
        }
      }
    }
    combTangents(start,rings,stride,cell);
    // Each outer lock supplies a four-point guide for two finer strands.
    // Anchor them on the bent mesh so they follow its part and silhouette.
    if (fine && tips) {
      const guide = [];
      for (let i=rings-3; i<=rings; ++i)
        guide.push(new THREE.Vector3().fromArray(positions,3*(start+i*stride+1)));
      tips.push({guide,origin:1-3/rings});
    }
  }
  function layer(path: THREE.CubicBezierCurve3, width: number, count: number, under: boolean) {
    for (let k=0; k<count; k++) {
      const offset = (k+.5)*2/count-1;
      // Infill at temples and nape is denser than the crown's outer tips.
      const cell = under ? k%2 : 2+(k%2);
      // More cross-sections on top. The long forelock is visible in
      // profile against the windscreen, including the bend at the part.
      section(path,width,under ? 9 : count===4 ? 12 : 11,2,cell,offset,(under ? 1.37 : 1.04)/count,under);
    }
  }
  for (const [width, length, cross, variant, a,b,c,d] of guides as Sweep[]) {
    const path = new THREE.CubicBezierCurve3(...[a,b,c,d].map(p => new THREE.Vector3(...p)));
    // The close undercoat stops short of the free tips. Leave its last
    // few stations to the finer layer that covers the silhouette.
    section(path,width,close ? (length-1)*3 : length,close ? cross+1 : cross,variant);
    if (close) layer(path,width,d[2] > -155 ? 4 : 2,false);
  }
  if (close) for (const direction of [-1,1]) for (const [width,a,b,c,d] of sideLocks) {
    const path = new THREE.CubicBezierCurve3(...[a,b,c,d].map(([x,y,z]) =>
      new THREE.Vector3(direction*x,y+direction*1.6,z)));
    layer(path,width,3,true);
  }
  if (close) { backing(-1); backing(1); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours,3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(comb,2));
  geometry.setAttribute('soraLay', new THREE.Float32BufferAttribute(strands,4));
  if (reverse) for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i];
    indices[i] = indices[i+1]; indices[i+1] = a;
  }
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function hairStyle(slot: number, actor = -1) {
  // Geometry keys 0–3 belong to anonymous entrants. Story actors keep
  // the same cut in every car, irrespective of the starting order.
  if (Number.isInteger(actor) && actor >= 0 && actor < 8) return 4 + actor;
  return [0,3,1,2,3,2,1,0][slot & 7]!;
}

const cuts = new Map<number,THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>();
export function driverHair(slot = 0, actor = -1) {
  const style = hairStyle(slot, actor);
  let hair = cuts.get(style);
  if (!hair) {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
    material.name = 'Swept hair';
    const geometry = style < 4 ? sweptHair(!!(style & 1), !!(style & 2)) : storyHair(actor);
    hair = new THREE.Mesh(geometry, material);
    hair.name = 'Driver fringe';
    cuts.set(style,hair);
  }
  return hair.clone();
}
