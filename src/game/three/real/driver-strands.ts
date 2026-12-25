import * as THREE from 'three';
import { ACTORS } from '../driver-actors';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { driverHair, fitLock, hairStyle, sweptHair, type LockTip } from './car-driver';
import { arches, browHeight } from './driver-brows';
import { storyHair } from './story-hair';
import fibres from './manazashi.generated.json';
import blink from './ubuge.generated.json';

/** The cast shares one Blender lash fit. The brows follow each actor’s
 * arch, and the loose hair above the hairline follows the cut.
 * Strands store a category, width in microns, dye and sampled positions
 * in hundredths of a millimetre, relative to the eye line. */
const details = new Map<number, THREE.BufferGeometry>();

// Length, upward cant (radians), outer sweep and relative thickness.
// The radio portraits have different upper silhouettes. Yui's hair
// sweeps out at the temple, while Rei's has to clear the lenses.
const lashes = {
  [ACTORS.aki]:    [1.12, .064, .052, 1.02],
  [ACTORS.ren]:    [ .99, .013, .021,  .91],
  [ACTORS.mei]:    [1.08, .039, .025,  .96],
  [ACTORS.daichi]: [ .91,-.016,-.014,  .95],
  [ACTORS.yui]:    [1.06, .028, .124, 1.06],
  [ACTORS.jun]:    [ .95, .009, .007,  .89],
  [ACTORS.rei]:    [1.02, .083, .057,  .94],
  [ACTORS.toru]:   [ .88,-.031,-.023,  .98],
} as const;

const secondary = new Map<number, THREE.BufferGeometry>();

// Sideburn drop, fore/aft comb and the position of each visible part.
// The fringe covers the part on the three long cuts and the hachimaki
// keeps the hair off Daichi's forehead. Distances are millimetres.
const hairline = {
  [ACTORS.aki]:    [ 9,  6,  0,    0],
  [ACTORS.ren]:    [ 0, -2, 12, 1135],
  [ACTORS.mei]:    [12,  3,  0,    0],
  [ACTORS.daichi]: [-4, -5,  0,    0],
  [ACTORS.yui]:    [ 6,  1,  0,    0],
  [ACTORS.jun]:    [ 3,  0, -3, 1132],
  [ACTORS.rei]:    [ 2, -2, 18, 1139],
  [ACTORS.toru]:   [-1, -4, 25, 1133],
} as const;

/** A second row of short, fine lashes for close shots. The base groom
 * keeps its 16-bit buffer. No extra material or map is bound. */
export function fineLashes(actor: number) {
  let geo = secondary.get(actor);
  if (!geo) {
    geo = weave(4+actor,[],true);
    secondary.set(actor,geo);
  }
  return geo;
}

function weave(style: number, tips: LockTip[], fine = false) {
  const positions: number[] = [], directions: number[] = [], colours: number[] = [];
  const indices: number[] = [], uv: number[] = [], stroke: number[] = [];
  const ink = new THREE.Color('#221f20');
  const radial = new THREE.Vector3(), axis = new THREE.Vector3(), across = new THREE.Vector3();
  const vertex = new THREE.Vector3();
  const points = Array.from({length:10},() => new THREE.Vector3());
  const travel = new Float32Array(points.length);
  // Ease into the brow plane over the last few millimetres of a fringe.
  // A hard cutoff puts a straight horizontal kink in the longest hairs.
  function clearBrow(p: THREE.Vector3, seed: number) {
    // The long cuts also pass the cheek. Their ends must stay free
    // to reach the collar as the tips curl back into the jaw.
    if (style>=4 && p.y<1.06) return;
    const fringe = (1-THREE.MathUtils.smoothstep(Math.abs(p.x+.3528),.052,.073))
      * THREE.MathUtils.smoothstep(p.z,-.15,-.132);
    if (!fringe) return;
    const floor = 1.095+.004*seed;
    // Slow the tip as it approaches the brow without flattening
    // the last segment. Retain a small amount of downward motion.
    const d = p.y-floor;
    if (d<.009) p.y += fringe * (.009*Math.exp((d-.009)/.009)-d);
  }
  const roots: number[] = [], lockTravel: number[] = [];
  // The last millimetre of a fine hair can point mostly into the head.
  // Limit the turn in projection at the fringe so a very short final
  // chord cannot fold back and draw a dark hook across the forehead.
  function combTip(count: number) {
    const tip = points[count-1]!;
    if (tip.z < -.155 || Math.abs(tip.x+.3528)>.066) return;
    for (let i=count-2;i<count;i++) {
      const a = points[i-2]!, b = points[i-1]!, c = points[i]!;
      const dx=b.x-a.x, dy=b.y-a.y, length=Math.hypot(dx,dy);
      if (length<.00015) continue;
      const x=c.x-b.x, y=c.y-b.y;
      const forward=(dx*x+dy*y)/length;
      const limit=Math.hypot(x,y)*.83;
      if (forward < limit) {
        const scale = Math.max(.00012,limit)/length;
        c.x=b.x+dx*scale+.22*x;
        c.y=b.y+dy*scale+.22*y;
      }
    }
  }
  function strand(kind: number, count: number, width: number, dye: number, dy=0, dz=0, bulge=0) {
    const start = positions.length / 3, crown = kind <= 4;
    if (style>=4 && crown) combTip(count);
    const root = points[0]!;
    for (let i=0; i<count; i++) {
      const p = points[i]!, t = i/(count-1);
      axis.subVectors(points[Math.min(count-1,i+1)]!,points[Math.max(0,i-1)]!).normalize();
      if (crown) radial.set((p.x+.3528)*1.66, p.y-1.088, p.z+.22).normalize();
      else radial.set((p.x+.3528)*7,kind >= 6 ? .76 : 0,1).normalize();
      across.crossVectors(radial,axis).normalize();
      const half = width * (1-(crown ? .74 : .94)*t*t);

      for (const side of [-1,1]) {
        vertex.copy(p).addScaledVector(across,half*side);
        positions.push(vertex.x,vertex.y,vertex.z);
        directions.push(axis.x,axis.y,axis.z,kind);
        colours.push(ink.r*dye,ink.g*dye,ink.b*dye);
        uv.push(t,dy*.000001);
        // A short wisp begins partway along its moving lock. Retain
        // that coordinate independently of its own tapered length.
        lockTravel.push(crown ? Math.round(travel[i]!*255) : 0);
        // Rotate around the moving follicle, never the middle of the eye.
        // Store signed micrometres, including the mid-blink corneal arc.
        if (kind >= 6) roots.push(Math.round((p.y-root.y)*1e6),Math.round((p.z-root.z)*1e6),dz,bulge);
        else roots.push(0,0,0,0);
        stroke.push(half*side);
      }
      const j = start+i*2;
      if (i) indices.push(j-2,j-1,j,j,j-1,j+1);
    }
  }
  function addLashes(rows: number[][]) {
    const fit = lashes[(style-4) as keyof typeof lashes];
    for (const row of rows) {
      const count = (row.length-6)/3;
      const lower = row[0]===7;
      const x = row[6]!, y = row[7]!, z = row[8]!;
      const outward = Math.sign(x), u = (Math.abs(x)-32550)/11000;
      const end = THREE.MathUtils.smoothstep(Math.abs(u),.15,.87);
      // Fit the lever about the measured insertion, never move the root.
      // The cheek rises in front of shorter lashes near the outer corner.
      const angle = fit && !lower ? fit[1] : 0;
      const size = fit ? (lower ? .6+.4*fit[0] : fit[0]) : 1;
      const sweep = fit ? outward*fit[2]*(.36+.64*u) : 0;
      const c = Math.cos(angle)*size, s = Math.sin(angle)*size;
      for (let i=0; i<count; i++) {
        const k=6+3*i, t=i/(count-1);
        const h=row[k+1]!-y, d=row[k+2]!-z;
        const rise = c*h + s*d;
        let depth = c*d - s*h;
        if (lower && fit) {
          // Clear the lid in the first quarter of the curve. Bow the
          // middle away from the cheek and return to the splayed tip.
          depth += d*(.12+.39*end) + (285+140*end)*4*t*(1-t);
        }
        points[i]!.set(-.3528+(row[k]!+sweep*d)*1e-6,1.0858+(y+rise)*1e-6,(z+depth)*1e-6);
      }
      const radius = row[1]!*.0000005*(fit?.[3] ?? 1);
      strand(row[0]!+(fine ? .125 : 0),count,radius,row[2]!*.01,row[3]!,row[4]!,row[5]!);
    }
  }
  if (fine) {
    addLashes(blink.fine);
    return pack(0);
  }
  // The full-length hairs describe the crown silhouette. Most loose
  // hairs only emerge near the bend, where a long straight final span
  // would read as an ink line against the forehead. Sample those from
  // inside the lock out, concentrating the last few knots at the tip.
  const guideCurve = new THREE.CatmullRomCurve3(Array.from({length:10},()=>new THREE.Vector3()));
  const brow = new THREE.CubicBezierCurve3();
  let flyaway = 0;
  for (const row of fibres) {
    const kind = row[0]!, width = row[1]! * .0000005, dye = row[2]! * .01;
    if (kind>=6) continue; // Suiren supplies the current lid fit.
    if (kind===4 && style>=4) continue; // Cast flyaways follow their own fitted guides.
    const count = row.length / 3 - 1;
    const crown = kind === 4;
    for (let i=0; i<count; i++) {
      const k = 3 + i*3, t = i/(count-1);
      const x = row[k]! * .01, y = row[k+1]! * .01, z = row[k+2]! * .01;
      if (crown) fitLock(guideCurve.points[i]!.set(x,1085.8+y,z),t,!!(style & 1),!!(style & 2),true);
      else if (style >= 4) {
        const actor = style - 4;
        const thickness = arches[actor as keyof typeof arches][3];
        const ridge = 16.85-.0087*(Math.abs(x)-31.7)**2;
        const rise = browHeight(actor,x)+(y-ridge)*thickness;
        // The skin slopes away above the orbital rim. Follow its depth
        // up the forehead instead of lifting hair clear of the face.
        const slope = .1 + .14*THREE.MathUtils.smoothstep(Math.abs(x),29,51);
        points[i]!.set(-.3528+x*.001,1.0858+rise*.001,(z-(rise-y)*slope)*.001);
      } else points[i]!.set(-.3528 + x*.001,1.0858+y*.001,z*.001);
    }
    if (!crown) {
      // Use the two intermediate face casts as handles. They pick up
      // small changes in the underlying triangles that would otherwise
      // put corners in the shaft. Preserve the follicle and tip exactly.
      brow.v0.copy(points[0]!); brow.v1.copy(points[1]!);
      brow.v2.copy(points[2]!); brow.v3.copy(points[3]!);
      // Spend the extra samples on the curled hairs. A nearly straight
      // guide needs only a midpoint to carry the taper.
      let knots = 3;
      for (;;knots++) {
        let smooth = true;
        for (let i=1;i<knots;i++) {
          const point = brow.getPoint(i/(knots-1),points[i]!);
          across.subVectors(point,points[i-1]!).normalize();
          if (i>1 && axis.dot(across)<.95) smooth = false; // about 18°
          axis.copy(across);
        }
        if (smooth || knots===points.length) break;
      }
      const bridge = THREE.MathUtils.smoothstep(Math.abs(points[0]!.x+.3528),.013,.025);
      strand(kind,knots,width*(.39+.09*bridge),dye);
      continue;
    }
    looseHair(width,dye);
  }
  function looseHair(width: number, dye: number) {
    const seed = (++flyaway*.618033989)%1, phase = 2*Math.PI*seed;
    const full = flyaway%4===0, knots = full ? 10 : 7;
    // Start a short wisp under the outer layer. Most of the samples
    // belong on the exposed few centimetres, where even a small bend
    // is visible against the forehead.
    const from = full ? 0 : .556 + .082*Math.cos(phase*2.4);
    const to = .931+.056*Math.sin(phase*3.7);
    for (let i=0; i<knots; ++i) {
      const t = i/(knots-1);
      travel[i] = from + (to-from)*t*(1.57-.57*t);
      const p = guideCurve.getPoint(travel[i]!,points[i]!);
      radial.set((p.x+.3528)*1.66,p.y-1.088,p.z+.22).normalize();
      const arc = .0014*Math.sin(phase+4.1*t)*t - (full ? 0 : .006)*(1-t)**2;
      p.addScaledVector(radial,arc);
      p.x += .0016*t*t*Math.sin(phase*2.+3.*t);
      p.y += .0012*t*t*Math.cos(phase+5.5*t);
      clearBrow(p,seed);
    }
    // Fair the curves where the fringe turns out.
    for (let i=knots-2;i>0;i--) {
      vertex.lerpVectors(points[i-1]!,points[i+1]!,.62);
      points[i]!.lerp(vertex,.56);
    }
    strand(4,knots,.000040+.27*(width-.000064),dye);
  }
  for (const {lock} of tips) if (lock) {
    // Break up the silhouette with long strands and loose ends from
    // the real curl. Scatter their exits across the outer comb layer.
    guideCurve.points = lock;
    for (let i=0; i<6; i++) {
      // Move two short wisps per lock to the exposed hairline. Keep
      // every long strand and the seed of each surviving short one.
      if (style>=4 && i>=2 && !(flyaway&1)) { flyaway++; continue; }
      looseHair(.000064,.8+.41*Math.sin(flyaway*2.37));
    }
  }
  // A second, finer layer crosses the seams of the swept sections.
  // Lift from inside the root, follow the convex bank and lay back
  // into the next lock. These strands move with their parents.
  if (style>=4 && tips.length) {
    const count = Math.min(92,tips.length);
    for (let i=0;i<count;i++) {
      const lock = tips[Math.floor((i+.5)*tips.length/count)]!.lock;
      if (!lock) continue;
      guideCurve.points = lock;
      const seed = ((i+1)*.754877666+style*.37)%1, spin=seed*2*Math.PI;
      const start = .018+.24*seed, end=.69+.23*Math.sin(2.7*spin)**2;
      for (let k=0;k<8;k++) {
        const t=k/7, u=start+(end-start)*t;
        travel[k]=u;
        const p=guideCurve.getPoint(u,points[k]!);
        guideCurve.getTangent(u,axis);
        radial.set((p.x+.3528)*1.66,p.y-1.088,p.z+.22).normalize();
        across.crossVectors(radial,axis).normalize();
        const arch = Math.sin(Math.PI*t);
        const lift = (.0039+.0025*seed)*arch - .0024;
        const wave = .0026*Math.sin(spin+3.8*t)+.0011*Math.sin(7.*t-spin);
        p.addScaledVector(radial,lift).addScaledVector(across,wave);
        clearBrow(p,seed);
      }
      strand(4,8,.000035+.000014*seed,1.25+.71*seed);
    }
  }
  addLashes(blink.lashes);
  // Short unpaired ends at the temples, nape and fringe. They start
  // inside the lock before curling outward. The fractional key sits
  // above the comb atlas range, below the original Blender fibres.
  const ends = new THREE.CubicBezierCurve3();
  let serial = 0;
  for (const {guide,origin} of tips) for (const side of [-1,1]) {
    const seed = (++serial*.754877666) % 1;
    const phase = 6.283185*seed;
    // The last stations form a continuous curve. Release the two ends
    // at different distances, instead of extrapolating straight out of
    // the section and drawing parallel lines down the brow and cheek.
    ends.v0.copy(guide[0]!); ends.v1.copy(guide[1]!);
    ends.v2.copy(guide[2]!); ends.v3.copy(guide[3]!);
    // Stagger the two exits where the short layers turn around the
    // brow. A widely spread pair here reads as two crossed wires.
    const x = Math.abs(ends.v3.x+.3528);
    const temple = THREE.MathUtils.smoothstep(x,.049,.064)
      * (1-THREE.MathUtils.smoothstep(x,.074,.081))
      * THREE.MathUtils.smoothstep(ends.v3.z,-.17,-.144);
    const reach = .89+.108*Math.sin(phase*2.3) - temple*(.094+.077*side);
    for (let i=0; i<4; ++i) {
      // Bury the root in the still-dense part of the supporting lock.
      const t = i/3, k = .18 + (reach-.18)*t*(1.87-.87*t);
      travel[i] = origin+(1-origin)*k;
      const p = ends.getPoint(k,points[i]!);
      ends.getTangent(k,axis);
      radial.set((p.x+.3528)*1.66,p.y-1.088,p.z+.22).normalize();
      across.crossVectors(radial,axis).normalize();
      const fan = t*side*(.00065+.00245*seed) + t*.00155*Math.sin(phase+3.1*t);
      const arc = (.00074+.00145*seed)*Math.sin(2.6*t)-.00165*(1-t);
      p.addScaledVector(across,fan*(1-.46*temple)).addScaledVector(radial,arc);
      clearBrow(p,seed);
    }
    // The shortest ends sometimes leave a guide at an oblique angle.
    // Smooth with the original chord lengths so their taper is intact.
    for (let i=1;i<3;i++) {
      const left=points[i-1]!, right=points[i+1]!, p=points[i]!;
      const a = p.distanceTo(left), b = p.distanceTo(right);
      vertex.lerpVectors(left,right,a/(a+b));
      p.lerp(vertex,.55);
    }
    const radius = style>=4 ? .000045+.000016*seed : .000080+.000022*seed;
    strand(3.75,4,radius,.78+.66*seed);
  }
  // Fit a continuous bank from the forehead to just in front of the
  // ear. The front columns follow the cheekbone, then roll away from
  // the skin to meet the downward locks. The outer ones sit under
  // the swept hair. Use the same surface for the loose shafts below.
  const actor = style-4;
  const fit = hairline[actor as keyof typeof hairline];
  const band = actor===ACTORS.daichi;
  const bank = new THREE.CubicBezierCurve3();
  function temple(side:number, u:number) {
    const [drop,comb] = fit;
    const loose = side<0 && (actor===ACTORS.aki || actor===ACTORS.mei);
    const high = band ? 9 : 0;
    const turn = (comb+(loose?5:0))*(1-u);
    const end = 1074-23*Math.sin(Math.PI*u)-drop-7*u;
    bank.v0.set(49+16*u,1147-high,-157-47*u);
    bank.v1.set(61+28*u,1117-high*.65,-123-39*u);
    bank.v2.set(66+20*u,1082-high*.38,-131-41*u+turn);
    if (band) {
      // Tuck the roots under the curved cloth. Leave the sideburn
      // tips loose below the knot and behind the outer brow.
      bank.v1.x-=4;
      bank.v1.z-=14;
      bank.v2.z-=9;
    }
    bank.v3.set(61+12*u,end,-143-48*u+turn);
    return bank;
  }
  if (fit) for (const side of [-1,1]) {
    // Taper families of four together while varying their individual
    // lengths. The front hairs are the shortest, finest regrowth.
    const [, ,part,level] = fit;
    const templeCount = level ? 60 : 84;
    for (let i=0; i<84; i++) {
      const family = Math.floor(i/4);
      const phase = 2.4*family+side*.84+style*1.35;
      const seed = ((i+1)*.754877666+style*.41+side*.185)%1;
      const root = .09+.24*seed;
      const fringe = i>=templeCount;
      const u = (band ? .13 : .025)+(band ? .75 : .82)*(i+.3)/templeCount;
      const edge = fringe ? 0 : 1-THREE.MathUtils.smoothstep(u,.04,.41);
      if (fringe) {
        // The two banks of a centre part turn up and away from the
        // little peak at the forehead. Bury each root in the scan.
        const x = part+side*(i-templeCount)*.63;
        const y = level+7+2.1*Math.sin(phase)+4.7*(seed-.5)-.073*Math.abs(x);
        const z = -127-.006*x*x;
        bank.v0.set(side*x,y,z-4);
        bank.v1.set(side*x-1,y-5,z+7);
        bank.v2.set(side*x+4,y+6,z+14);
        bank.v3.set(side*x+16,y+16,z+10);
      } else {
        temple(side,u);
      }
      const from = fringe ? 0 : root;
      const length = fringe ? .74+.21*seed : .86+.107*Math.sin(phase)+.12*seed-(band ? .17*edge : 0);
      for (let k=0;k<7;k++) {
        const t=k/6, along=from+(length-from)*t;
        const p = bank.getPoint(along,points[k]!);
        const sweep = Math.sin(Math.PI*t);
        p.x += sweep*(1.7*Math.sin(phase+t*3.7)+seed*2.1) + (.4-seed)*3*t;
        p.z += sweep*(2.1+1.9*Math.cos(phase-3*t)) + (seed-.5)*2.6*t;
        // Tease fine strands onto the skin at the seam. The cloth
        // holds Daichi's shorter front hairs back along the temple.
        p.x -= edge*sweep*(1.2+4*seed);
        p.z += edge*sweep*(band ? -4.5 : 1.4+5.4*seed);
        p.set(-.3528+side*p.x*.001,p.y*.001,p.z*.001);
        travel[k]=fringe ? .18*t : along*.63;
      }
      const radius = ((fringe ? .000024 : .000036)+.000021*seed)*(1-(band ? .35 : .16)*edge);
      strand(3.875,7,radius,.76+.77*seed);
    }
  }
  // The backing shares the opaque draw with the locks and mouth.
  // The seven columns sample the dense middle of the comb atlas.
  const opaqueStart=indices.length;
  if (fit) for (const side of [-1,1]) {
    const first=positions.length/3, stride=7;
    for (let k=0;k<=10;k++) for (let j=0;j<stride;j++) {
      const u=j/(stride-1), t=k/10;
      const roll = 1-THREE.MathUtils.smoothstep(u,0,.55);
      temple(side,u);
      if (!band) {
        // Hide the corner of the backing below the scalp before
        // the individual hairs fan out over the forehead.
        bank.v1.x-=9*roll;
        bank.v1.z-=14*roll;
      }
      bank.getPoint(t,vertex);
      bank.getTangent(t,axis);
      // Roll the leading edge beneath the skin over the last
      // centimetre. Only the staggered fine shafts cross the cheek.
      const tuck = roll*THREE.MathUtils.smoothstep(t,.28,.63);
      vertex.x -= 4*tuck;
      if (!band) vertex.z -= 7*tuck;
      positions.push(-.3528+side*vertex.x*.001,vertex.y*.001,vertex.z*.001);
      directions.push(side*axis.x,axis.y,axis.z,1.34+.006*(style-4)+.004*side);
      colours.push(ink.r*.78,ink.g*.78,ink.b*.78);
      uv.push(.12+.76*u,t);
      roots.push(0,0,0,0);
      stroke.push(0);
      lockTravel.push(0);
      const n=first+k*stride+j;
      if (k && j) {
        if (side>0) indices.push(n-stride-1,n-1,n-stride,n-stride,n-1,n);
        else indices.push(n-stride-1,n-stride,n-1,n-stride,n,n-1);
      }
    }
  }
  // A curved, recessed return behind the gap between the lips. Keep
  // it in the existing close batch so it turns and fades with the head.
  const start = positions.length / 3;
  // Behind the cast's separate incisors the cavity needs only a
  // gentle curve. Reserve its extra columns for the enamel itself.
  const halfSpan = style >= 4 ? 6 : 8;
  for (let col = 0; col <= 2*halfSpan; col++) {
    const u = (col-halfSpan)/halfSpan*(style >= 4 ? 1.375 : 1);
    const height = .007 + (style >= 4 ? .004*THREE.MathUtils.smoothstep(Math.abs(u),.46,1) : 0);
    for (const y of [-1,1]) {
      positions.push(-.3528+.025*u, 1.013+height*y, (style>=4 ? -.1035 : -.099)-.012*u*u);
      directions.push(1,0,0,-1);
      colours.push(.016,.003,.002);
      uv.push(0,0);
      stroke.push(0);
      lockTravel.push(0);
      roots.push(0,0,0,0);
    }
    const j = start + 2*col;
    if (col) indices.push(j-2,j,j-1, j-1,j,j+1);
  }
  if (style>=4) {
    // Four curved crowns share the opaque mouth draw. Sample closely
    // across the central contact and cutting edge. The deeper lateral
    // incisors recede behind their neighbours in a three-quarter view.
    const seed = 1.73*(style-4)+.46;
    for (const side of [-1,1]) {
      const centre = 8.26+.42*Math.sin(seed+side*.97);
      for (const lateral of [0,1]) {
        const width = lateral ? 6.18+.31*Math.cos(seed*1.61+side) : centre;
        const bias = Math.sin(seed*1.29+side*1.87+2.63*lateral);
        const first = positions.length/3;
        for (const u of [-1,-.82,-.37,.26,.77,1]) {
          const x = (1+u)*.5*width + lateral*(centre-.21);
          const inset = Math.abs(u)**6;
          const bevel = (.51+.18*u+.17*lateral)*inset;
          const tip = 72.17+.15*bias-.13*side*Math.sin(seed)-.46*lateral
            -.0026*x*x+.12*bias*u-.12*u*u-bevel;
          for (const distance of [0,.58,6.25]) {
            const y = tip-distance;
            const mid = side*x-.32*Math.sin(seed)+.067*(y-71)*Math.cos(seed);
            const depth = 99+.0192*x*x+.44*u*u+.26*inset+.47*lateral
              +.032*(distance-2.65)**2+(distance===0 ? .18 : 0);
            positions.push(-.3528+.001*mid,1.0858-.001*y,-.001*depth);
            const slope = side*(.0384*x+.25*u+.34*u**5);
            axis.set(slope,distance===0 ? -.52 : .064*(distance-2.65),1).normalize();
            directions.push(axis.x,axis.y,axis.z,-2-lateral);
            colours.push(.25,.22,.19);
            uv.push(u,distance);
            stroke.push(0);
            lockTravel.push(0);
            roots.push(0,0,0,0);
            const j = positions.length/3-1;
            if (j>=first+3 && distance>0) {
              if (side>0) indices.push(j-4,j-1,j, j-4,j,j-3);
              else indices.push(j-4,j,j-1, j-4,j-3,j);
            }
          }
        }
      }
    }
  }
  return pack(opaqueStart);

  function pack(opaqueStart: number) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
    geometry.setAttribute('soraLay',new THREE.Float32BufferAttribute(directions,4));
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    geometry.setAttribute('soraRadius',new THREE.Float32BufferAttribute(stroke,1));
    geometry.setAttribute('soraTravel',new THREE.Uint8BufferAttribute(lockTravel,1,true));
    geometry.setAttribute('soraLash',new THREE.Int16BufferAttribute(roots,4));
    // Keep the mouth with the opaque hair. The remaining triangles
    // are individual, subpixel shafts that need the skin behind them.
    if (opaqueStart>0 && style>=4) indices.unshift(...indices.splice(opaqueStart));
    geometry.setIndex(indices);
    if (opaqueStart>0) geometry.userData.opaqueCount = indices.length-opaqueStart;
    geometry.computeVertexNormals();
    return geometry;
  }
}

/** Switch between the two cuts in one mesh. The offset keeps the
 * distance test centred on the eyes while preserving the seated origin
 * used by the head turn and the cabin lighting. */
export function driverStrands(slot: number, actor = -1) {
  const style = hairStyle(slot,actor);
  const distant = driverHair(slot,actor);
  if (!details.has(style)) {
    const tips: LockTip[] = [];
    const smooth = style < 4 ? sweptHair(!!(style & 1), !!(style & 2), true, tips) : storyHair(actor,tips);
    smooth.setAttribute('soraRadius',new THREE.BufferAttribute(new Float32Array(smooth.getAttribute('position').count),1));
    // Travel is only needed on free hairs. The strips use the same
    // byte for their one-based index into the window visibility bake.
    const light = new Uint8Array(smooth.getAttribute('position').count);
    const rails = smooth.getAttribute('soraLash');
    if (rails) {
      let lock = 0;
      for (let i=0;i<rails.count && rails.getW(i)>0;i+=3) {
        if (rails.getZ(i)===0) lock++;
        light.fill(lock,i,i+3);
      }
    }
    smooth.setAttribute('soraTravel',new THREE.Uint8BufferAttribute(light,1,true));
    if (!smooth.hasAttribute('soraLash')) {
      smooth.setAttribute('soraLash',new THREE.Int16BufferAttribute(4*smooth.getAttribute('position').count,4));
    }
    const loose = weave(style,tips);
    const close = mergeGeometries([smooth,loose]);
    if (close && style>=4) {
      close.userData.actor = actor;
      const base = smooth.index!.count + loose.userData.opaqueCount;
      close.addGroup(0,base,0);
      close.addGroup(base,close.index!.count-base,1);
    }
    smooth.dispose();
    loose.dispose();
    if (!close) throw new Error('Driver strand attributes do not match the base cut');
    details.set(style,close);
  }
  const mesh = new THREE.Mesh(details.get(style)!,distant.material);
  mesh.name = 'Manazashi • hair, eyebrows and eyelashes';
  const lod = new THREE.LOD();
  lod.name = 'Manazashi';
  lod.position.set(-.3528,1.0858,-.122);
  mesh.position.copy(lod.position).negate();
  distant.position.copy(mesh.position);
  lod.addLevel(mesh,0);
  lod.addLevel(distant,4.2,.08);
  return lod;
}
