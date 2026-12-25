import * as THREE from 'three';
import { ACTORS } from '../driver-actors';
import type { LockTip } from './car-driver';

// The eight speaker crops in story-portraits.ts. Knots are in millimetres
// in the fitted seat, with X measured from the bridge of the nose. Move
// the part, crown, ear and ends together in both levels of the mesh.
type Knot = [number, number, number];
type Sweep = (width: number, ...points: Knot[]) => void;
const { sin, cos, PI } = Math;
const { smoothstep } = THREE.MathUtils;
const sides = [-1,1];
const inks = ['#201d22','#211e23','#2a211f','#191714','#281d1c','#231d1d','#241f20','#191b20'];

function fringe(sweep: Sweep, actor: number) {
  if (actor === ACTORS.yui) {
    // At the ledger, Yui's fringe sweeps from a high side part across
    // one brow. Stagger the ends in a shallow arc, with a narrow break
    // before the shorter bank curving out towards the opposite temple.
    for (let j=0;j<6;j++) {
      const root = 22-11*j, tip = 3-16*j;
      const y = 1107+4*sin(4*j)-.6*j*j;
      // Turn the last two banks out over the temple before tucking
      // them behind the ear. The outer edge covers the tie-back seam.
      const outer = Math.max(0,j-3);
      const z = -95-1.45*j*j+4*outer;
      sweep(j===0 ? 6 : j===1 ? 10:14+1.5*outer,
        [root*.55,1185,-221],
        [root-2,1199-.7*j*j,-154-4*j],
        [root+4-3*outer,1162,z-7+2*j],
        [root-2-1.5*j-3*outer,1122+j,z+4],
        [tip,y,z-8]);
    }
    sweep(8,[20,1186,-214],[28,1190,-151],[36,1155,-99],[39,1120,-96],[27,1105,-113]);
    sweep(13,[18,1182,-211],[33,1193,-163],[49,1156,-108],[54,1127,-109],[46,1095,-116]);
    sweep(17,[20,1180,-188],[48,1184,-149],[68,1146,-117],[70,1121,-114],[60,1090,-139]);
    return;
  }
  // Aki's separated bangs fall almost straight. Mei's part is further
  // across and her ends sweep over.
  const mei = actor === ACTORS.mei;
  const part = mei ? -29 : 5;
  const drop = mei ? [1090,1096,1099,1094,1103,1109,1112,1108,1095]
    : [1089,1095,1103,1108,1095,1100,1109,1098,1085];
  drop.forEach((end,i) => {
    const x = 15*(i-4), side = Math.sign(x-part);
    const bow = 5*sin(i*5.3);
    const z = -100-.007*x*x;
    const dx = side*(mei ? 21:7)+bow;
    // Keep the wispy pieces at the split thinner and a little further
    // forward. The longer bangs fork around the tops of the brows.
    const split = Math.abs(x-part)<15;
    sweep(split ? (mei ? 8 : 9) : mei ? 16:12,
      [part*.64+x*.36,1183-.004*x*x,-213+bow],
      [part*.36+x*.64-dx,1197-.005*x*x,-159],
      [x-dx,1166-.004*x*x,z-6],
      [x-.66*dx,1125+bow,z+(split?10:4)],
      [x+bow,end,z-5]);
  });
}

function bob(sweep: Sweep, long: boolean) {
  const hem = long ? 901 : 975;
  for (const s of sides) {
    // The radio portrait opens Aki's bob at the ear. Mei sweeps
    // the same side back to show the silver drop at the ledger.
    const tucked = s===1;
    for (let j=0;j<8;j++) {
      const a = j*PI/15, w = cos(a), d = sin(a);
      const side = s*w, turn = sin(j*3.9+s);
      const front = j < 2, inset = j===0 ? 1:0;
      const tuck = tucked && j<3;
      const y = hem + turn*9 + (front ? (long ? 20:11) : 0);
      const z = -147-d*169-(tuck ? 34-13*j:0);
      // The lower sections make a second, wider turn over the shoulder.
      const ear = tuck ? -259-13*j : z;
      const cheek = tuck ? 87+4*j : long ? 97:101;
      const wave = long ? 9*turn : 0;
      // Bring the undersides forward on the return. The exposed
      // ear and the shoulder need different depths on Mei's long cut.
      const chin = long ? z+15 : tuck ? z-24 : z;
      const length = long ? 113:102;
      sweep(front ? 22:27,
        [side*16-(long?15:4),1180,-215-38*d],
        [side*(58-8*inset),1193+turn*4,-157-143*d],
        [side*(83-7*inset),1145,-135-185*d],
        [side*(91-5*inset+turn*3),tuck ? 1109:1094,tuck ? -215-13*j : z-12*d],
        [side*cheek,tuck ? 1068 : long ? 1042:1062,ear-9*d],
        [side*(long ? 114+wave:tuck ? 105:110),long ? 994:1029,ear-7*d+wave],
        [side*(length+4*turn),long ? y+36:1004,chin+2-6*d],
        [side*(long ? 84+wave:86),y+9,chin+10-6*d],
        [side*(long ? 60:62),y+turn*4,chin+17+5*d]);
    }
    if (tucked) {
      sweep(17,[40,1174,-187],[58,1140,-139],[75,1118,-138],[88,1096,-187],[76,1068,-238]);
      sweep(9,[36,1156,-146],[64,1121,-128],[71,1086,-139],[66,1060,-151],[62,long ? 1038:1022,-136]);
    } else {
      sweep(18,[s*28,1185,-185],[s*69,1165,-137],[s*85,1097,-132],
        [s*(long ? 90:97),1020,-128],[s*72,long ? 922:979,-142]);
      sweep(14,[s*36,1172,-177],[s*71,1133,-122],[s*75,1085,-128],
        [s*74,1045,-126],[s*(long?56:68),long ? 985 : 972,-130]);
    }
    // Fill the gap behind the ear as the curve turns back to the cheek.
    sweep(25,[s*13,1187,-210],[s*72,1184,-224],[s*91,1134,-209],
      [s*83,1084,tucked ? -270:-182],[s*95,1027,tucked ? -278:-168],
      [s*(long?116:101),hem+53,long ? -158:tucked ? -206:-155],[s*69,hem-1,long ? -123:-168]);
  }
}

// Build the part at the hairline. The shafts turn outwards across the
// forehead and only then dive behind the ear. The four paintings have
// different parts, front curls and amounts of lift over the crown.
function wings(sweep: Sweep, actor: number) {
  const ren = actor===ACTORS.ren, jun = actor===ACTORS.jun, rei = actor===ACTORS.rei;
  const part = ren ? 12 : jun ? -3 : rei ? 18 : 25;
  const height = ren ? 11 : jun ? -4 : rei ? -2 : 9;
  for (const s of sides) {
    const broad = part*s<0;
    const rise = height + (broad ? 6:-3);
    const spread = ren ? 105 : jun ? 97 : rei ? 86 : broad ? 106:95;
    // A rounded section underneath the facing banks closes the
    // temple as the head turns towards the window.
    sweep(25,[part-2*s,1153,-155],[s*26,1168,-129],[s*55,1148,-110],
      [s*81,1107,-137],[s*76,1081,-182]);
    // The low bank covers the roots at the temple. Its loose upper
    // neighbours rise from successive stations along the part.
    for (let j=0;j<4;j++) {
      const t=j/3;
      // Spread the ridge over the full temple even on the shorter
      // side of an offset part, where a tight turn would point upwards.
      const lead = part*(.74-.35*t)+s*(12+14*t);
      const ridge=1159+32*t+rise*(.5+t*.5)-(actor===ACTORS.toru && !broad ? 10*t : 0);
      const wave=ren ? (8-3*t)*sin(5*j+s) : jun ? 4*sin(j*1.5+s) : rei ? -4 : 6*sin(j*2+s);
      const temple=(rei ? 1117 : ren ? 1109 : jun ? 1103 : 1110)+j*12;
      const bend=ren ? 6 : jun ? -4 : rei ? 0 : 4;
      // Feed the lowest bank under the falling forelock. If it passes
      // in front, its outside edge cuts diagonally across the curls.
      // Jun parts almost at the centre. Both branches emerge behind
      // the falling pieces, even on the short side of his part.
      const tuck = j===0 ? (jun ? 21 : broad ? 17 : 5) : 0;
      const z=-101-8*j-tuck;
      const fold = rei ? 10+3*j : 0;
      // Lay the returning edge along the head, under the next bank.
      // This is particularly visible above Rei's ear and behind Toru's curl.
      const returnX = rei ? 69 : 82-.5*wave;
      sweep(14+3*j,
        [part-2*s,1152+5*j,-155-23*j],
        [lead-s*9,ridge-5*(1-t),-112-21*j-.72*tuck],
        [lead+s*11,ridge+wave-4*(1-t),-92-17*j-tuck],
        [s*(48+bend)+part*.3,temple+22+wave+.3*tuck,z],
        [s*(spread-23),temple+wave+3,-124-9*j-.5*tuck],
        [s*(spread+wave*.6),temple-9+wave*.7-.3*fold,-137-14*j],
        [s*(spread+wave-(rei?4:2)),temple+4+j-fold,-185-15*j],
        [s*returnX,temple+wave-3-2*fold,-223-19*j]);
    }
    // A small bank curled around the temple links the lowest broken
    // lock to the short hair in front of the ear.
    sweep(11,[part+6*s,1152,-141],[s*37,1152,-101],[s*53,1118,-99],
      [s*69,1091,-119],[s*80,1081,-151],[s*73,1066,-170]);
    if (rei) continue;
    // Follow the wave over the parietal ridge into the nape. Jun
    // tucks his temples in, Ren's ends kick out over the sideburns.
    for (let j=0;j<4;j++) {
      const h=rise-3*j, inset = j===0 ? 1:0;
      // Overlap the highest frontal curl and roll the back row into
      // the nape. Keep the volume low enough to meet the next row.
      const back = j===3 ? 1:0;
      sweep(inset?33:28,[part*.5,1161,-175-21*j],[part*.53+s*12,1190+h,-159-28*j+8*inset],
        [s*(54-5*inset),1191+h,-170-33*j+12*inset],[s*(89-7*inset-5*back),1166+h,-163-36*j],
        [s*(spread+3*sin(j+s)-6*inset-9*back),1120+h,-173-30*j],
        [s*(84-6*j),1094+h-j*16,-211-21*j],[s*(72-11*j),1071-j*21,-233-19*j]);
    }
    sweep(26,[s*15,1184,-229],[s*47,1188,-258],[s*57,1142,-278],
      [s*41,1063,-277],[s*37,992,-265]);
    sweep(15,[s*43,1150,-190],[s*81,1118,-142],[s*76,1080,-154],[s*64,1046,-168]);
    sweep(21,[s*39,1162,-267],[s*83,1092,-266],[s*63,1033,-269],[s*46,974,-277]);
  }
  // The part curves down from the crown. Hide the blunt beginning
  // of the two branches behind it, below the crest of the wave.
  const low = rei ? 1148 : ren ? 1144 : 1141;
  const crest = rei ? 1188 : jun ? 1180 : 1192;
  sweep(25,[part-3,low-6,-153],[part+2,low+2,-108],[part-9,low+19,-119],
    [part-11,crest-4,-164],[part*.44,crest,-208],[2,1170,-252],[3,1160,-278]);
  forelock(sweep,actor);
}

// The meeting of the two banks is visible between the falling locks.
// Carry the roots down onto the hairline, then turn the front section
// across the brow. Keep the tips on a different arc from the roots.
function forelock(sweep: Sweep, actor: number) {
  if (actor === ACTORS.ren) {
    // The radio reverse shows a low asymmetric opening. A small lock
    // breaks away inside the left wave. The outer tips turn up again.
    sweep(11,[12,1150,-147],[3,1165,-106],[-16,1153,-89],
      [-21,1132,-92],[-30,1117,-102],[-52,1102,-118]);
    sweep(9,[12,1145,-141],[28,1157,-101],[41,1137,-93],
      [31,1118,-99],[19,1093,-113]);
    sweep(5,[8,1144,-128],[-7,1153,-94],[-17,1127,-94],[-8,1110,-100],[-17,1094,-115]);
    for (const s of sides) sweep(12,[10,1158,-142],[s*33,1166,-99],
      [s*54,1123,-93],[s*101,1107,-114],[s*113,1148,-190]);
  } else if (actor === ACTORS.jun) {
    // Jun's part is nearly straight. Feather one edge towards the nose,
    // while the flatter outer section combs away over the temple.
    for (const s of sides) {
      sweep(5,[-3,1159,-152],[s*12,1151,-110],[s*(22-6*s),1137,-99],
        [s*(18-9*s),1116,-102],[s*(16-5*s),1094+3*s,-115]);
      sweep(12,[-2,1155,-161],[s*25,1163,-103],[s*(29-5*s),1135,-99],
        [s*(39-s),1119-6*s,-104],[s*69,1093,-137]);
    }
  } else if (actor === ACTORS.rei) {
    // Soft curve above the glasses, drawn back to the chignon.
    sweep(11,[17,1159,-145],[1,1170,-108],[-29,1145,-91],[-41,1113,-106],[-69,1109,-137]);
    sweep(7,[13,1159,-147],[-9,1151,-98],[-17,1124,-88],[-27,1107,-104],[-58,1108,-117]);
    sweep(12,[14,1141,-140],[36,1154,-95],[53,1128,-104],[54,1106,-115],[74,1095,-161]);
  } else {
    // Toru's long bank rolls out from a deep part over his right
    // brow. Step these curls outwards and back into the side layers.
    sweep(8,[29,1149,-147],[16,1151,-98],[-2,1138,-88],
      [8,1115,-84],[1,1101,-94],[-16,1091,-111]);
    sweep(13,[26,1155,-136],[4,1165,-98],[-17,1146,-91],
      [-10,1121,-95],[-22,1103,-101],[-35,1094,-113]);
    sweep(14,[22,1169,-142],[-7,1173,-96],[-41,1148,-94],
      [-47,1120,-103],[-84,1117,-131],[-109,1133,-186]);
    sweep(9,[23,1143,-145],[47,1168,-99],[68,1146,-92],
      [53,1116,-105],[66,1090,-142]);
  }
}

function spikes(sweep: Sweep) {
  // Lift the hairline clear of Daichi's headband. The three staggered
  // ranks kick back out of the cloth, with a short layer at the ears.
  for (let row=0; row<3; row++) for (let i=-3;i<=3;i++) {
    const x = 21*i;
    const h = 1217-.007*x*x-9*row;
    const wave = 7*sin(i*3.9+row*5);
    const z = -123-33*row-.007*x*x;
    // Tuck the root just behind the band, in front of the receding
    // forehead. The two rows behind it start lower in the crown.
    const front = row===0;
    sweep(front ? 22:19,[x*.84,front ? 1132 : 1137-i*i,z-(front ? 3:13)],
      [x,1155-i*i,z+4],[x+wave,h-21,z-15],[x+6+wave,h+wave-4,z-51],
      [x+12+wave,h+wave-1-7*row,z-91],[x+10+wave,h+1.3*wave-3-14*row,z-116+wave]);
  }
  for (const s of sides) {
    for (let j=0;j<3;j++) sweep(18,[s*54,1118,-189-j*30],
      [s*77,1138,-192-j*30],[s*81,1165,-245-j*24],[s*64,1154-14*j,-294-j*19]);
    sweep(18,[s*22,1134,-142],[s*43,1147,-119],[s*59,1172+s*4,-133],
      [s*68,1179+s*5,-178],[s*72,1192+s*5,-216]);
    sweep(19,[s*49,1142,-274],[s*83,1092,-266],[s*63,1033,-269],[s*46,974,-277]);
  }
}

// A high ponytail and a pinned chignon each need a gathering point on
// the crown. Feed the temple locks back into it rather than attaching
// a second silhouette behind a short haircut.
function gathered(sweep: Sweep, pony: boolean) {
  for (const s of sides) {
    for (let j=0;j<(pony?5:4);j++) {
      const y = 1152-21*j, inset = j===0 ? (pony?11:7):0;
      // At Yui's exposed temple the second band begins underneath the
      // fringe and fans across the scalp before turning up to the tie.
      const bridge = pony && s<0 && j===1;
      sweep(bridge ? 25 : 21,[s*(bridge ? 42:48+6*j),y+(bridge?10:0),bridge?-126:-138-10*j],
        [s*(77+2*j-inset),y+(bridge?17:10),bridge?-165:-177-11*j],
        [s*(78+2*j-inset),y+32-inset*.6,-239-9*j],[s*50,(pony?1186:1150)-15*j,-284],
        [pony ? 32:4,pony ? 1190:1045,-285]);
    }
    const facing = pony && s<0;
    sweep(facing?13:9,[s*39,1165,facing?-132:-151],[s*69,1131,facing?-124:-133],[s*75,1072,-155],
      [s*66,1032,-153],[s*71,1008,-141]);
  }
  if (pony) {
    for (const s of sides) {
      sweep(18,[10+13*s,1161,-252],[31+14*s,1210,-281],[62+19*s,1188,-313],
        [89+16*s,1084,-306],[101+9*s,998,-317]);
    }
    for(let i=0;i<7;i++) {
      const x = cos(2*PI*i/7), z = sin(2*PI*i/7);
      sweep(23,[22+16*x,1183+13*z,-269],[52+23*x,1206+22*z,-308],
        [82+35*x,1165,-324+26*z],[97+37*x,1100,-317+32*z],
        [88+35*x,1052,-300+33*z],[115+27*x,981+28*z,-286+24*z]);
    }
  } else {
    // A curved underlayer follows the part back to the gather. It
    // closes the crown above the glasses when viewed from the side.
    sweep(28,[22,1147,-131],[12,1158,-107],[-9,1186,-157],
      [-23,1198,-209],[0,1174,-253],[11,1141,-283]);
    // The chignon sits low at the nape. Cross a fan over the centre
    // of the twist so a rear glance cannot see through the loop.
    for(let i=0;i<5;i++) {
      const x = -32+i*16;
      sweep(21,[x,1093,-285],[x-24,1084,-322],[x-23,1043,-356],
        [x+11,1002,-350],[x+27,994,-301],[x+22,1022,-278]);
    }
  }
}

/** Bake once per actor and distance. Each column carries the tangent of
 * its own path for the comb shader. The fine layer splits into three
 * tapered locks, then into separate hair ribbons in driver-strands. */
export function storyHair(actor: number, tips?: LockTip[]) {
  const close = !!tips;
  const swept = actor===ACTORS.ren || actor===ACTORS.jun || actor===ACTORS.rei || actor===ACTORS.toru;
  const dye = new THREE.Color(inks[actor]);
  const positions: number[] = [], rgb: number[] = [], uv: number[] = [];
  const lay: number[] = [], indices: number[] = [];
  const comb: number[] = [];
  const vertex = new THREE.Vector3(), tangent = new THREE.Vector3(), next = new THREE.Vector3();
  const radial = new THREE.Vector3(), across = new THREE.Vector3(), previous = new THREE.Vector3();
  let serial = 0;
  function add(p: THREE.Vector3, colour: THREE.Color, light: number, u: number, v: number, i: number, j: number, stride: number) {
    const k = positions.length/3;
    positions.push(-.3528+.001*p.x, .001*p.y, .001*p.z);
    rgb.push(colour.r*light,colour.g*light,colour.b*light);
    uv.push(u,v);
    if (i && j) indices.push(k-stride-1,k-1,k-stride, k-stride,k-1,k);
  }
  function tangents(start: number, steps: number, stride: number, cell: number) {
    for (let i=0;i<=steps;i++) for (let j=0;j<stride;j++) {
      const k = start+i*stride+j;
      tangent.fromArray(positions,3*(i ? k-stride:k));
      next.fromArray(positions,3*(i<steps ? k+stride:k));
      tangent.subVectors(next,tangent).normalize();
      lay.push(tangent.x,tangent.y,tangent.z,cell);
    }
  }
  // The inner edge of a wide ribbon can fold back at a tight turn,
  // especially where the cloth band presses Daichi's hair flat.
  // Fair those edges before taking tangents and lifting individual
  // strands off the centreline. Keep both ends on the authored curve.
  const incoming = new THREE.Vector3(), outgoing = new THREE.Vector3();
  const middle = new THREE.Vector3();
  // Store the width and the signed second difference of the centreline,
  // both in hundredths of a millimetre. The locks share the groom's
  // short4 attribute with the lashes, which are disjoint vertices.
  function combCurve(start: number, count: number, fullWidth: number) {
    for (let i=0;i<=count;i++) {
      const at = 3*(start+i*3+1);
      across.fromArray(positions,at+3).sub(next.fromArray(positions,at-3));
      const width = Math.max(.0001,across.length());
      let bend = 0;
      if (i && i<count) {
        middle.fromArray(positions,at);
        incoming.fromArray(positions,at-9).sub(middle);
        outgoing.fromArray(positions,at+9).sub(middle);
        tangent.subVectors(outgoing,incoming).normalize();
        across.addScaledVector(tangent,-across.dot(tangent)).normalize();
        bend = THREE.MathUtils.clamp(incoming.add(outgoing).dot(across),-.42*width,.42*width);
      }
      for (let j=0;j<3;j++) comb.push(Math.round(width*1e5),Math.round(bend*1e5),i,Math.round(fullWidth*100));
    }
  }
  function easeBends(start: number, count: number) {
    for (let pass=0;pass<5;pass++) {
      let moved = false;
      for (let j=0; j<3; j++) for (let i=1; i<count; i++) {
        const at = 3*(start + (pass%2 ? count-i : i)*3 + j);
        middle.fromArray(positions,at);
        incoming.fromArray(positions,at-9).sub(middle);
        outgoing.fromArray(positions,at+9).sub(middle);
        const bend = incoming.dot(outgoing) / Math.max(1e-14,incoming.length()*outgoing.length());
        if (bend < -.89) continue;
        const relax = .42*smoothstep(bend,-.89,-.36);
        middle.addScaledVector(incoming.add(outgoing),relax).toArray(positions,at);
        moved = true;
      }
      if (!moved) break;
    }
  }
  const sweep: Sweep = (width,...knots) => {
    // C² cubic splines keep the bright highlight continuous across a
    // curl. Extrapolated end knots preserve the precise fitted length.
    const path = knots.map(k=>new THREE.Vector3(...k));
    const last = path.length-1;
    path.push(path[last]!.clone().multiplyScalar(2).sub(path[last-1]!));
    path.unshift(path[0]!.clone().multiplyScalar(2).sub(path[1]!));
    const count = close ? 16 : knots.length>5 ? 5 : 4;
    const station = Array.from({length:count+1},(_,i) => {
      const x = i*last/count, k = Math.min(last-1,Math.floor(x)), t = x-k;
      const p = path[k]!.clone().multiplyScalar((1-t)**3 / 6)
        .addScaledVector(path[k+1]!, (4-6*t*t+3*t**3)/6)
        .addScaledVector(path[k+2]!, (1+3*t+3*t*t-3*t**3)/6)
        .addScaledVector(path[k+3]!, t**3/6);
      tangent.copy(path[k]!).multiplyScalar(-.5*(1-t)**2)
        .addScaledVector(path[k+1]!, -2*t+1.5*t*t)
        .addScaledVector(path[k+2]!, .5+t-1.5*t*t)
        .addScaledVector(path[k+3]!, .5*t*t).normalize();
      radial.set(1.66*p.x,p.y-1088,p.z+220).normalize();
      across.crossVectors(radial,tangent).normalize();
      // Propagate the comb across the bend instead of letting the
      // ribbon turn edge-on when the tip curls back into the cheek.
      if (i) {
        previous.addScaledVector(tangent,-previous.dot(tangent)).normalize();
        if (across.dot(previous)<0) across.negate();
        across.lerp(previous,close ? .84:.62).normalize();
      }
      previous.copy(across);
      return { p, across:across.clone(), normal:radial.clone(), axis:tangent.clone() };
    });
    for(let lane=0;lane<(close ? 4:1);lane++) {
      const fine = lane>0;
      const start = positions.length/3;
      const seed = (++serial*.618033989)%1;
      const angle = 2*PI*seed;
      const cell = (fine ? 2+serial%2 : Math.floor(serial/4)%2) + (close ? (fine ? .22:.11)+.083*seed : 0);
      for (let i=0;i<=count;i++) {
        const { p,across,normal,axis } = station[i]!;
        const t = i/count, arch = sin(t*PI);
        const taperAt = actor===ACTORS.daichi ? .38 : swept ? .58 : .68;
        const taper = smoothstep(t,taperAt,1);
        // Begin every lock below its neighbour. A full-width root
        // would print a squared cut behind the part on a high camera.
        const swell = width*(.72+.28*arch)*(.28+.72*smoothstep(t,0,.19));
        // Split the tips before the comb fades out. Vary the taper
        // on each raised strand so they do not end on a single line.
        const feather = fine && (swept || actor===ACTORS.daichi);
        const split = feather ? smoothstep(t,taperAt-.13+.12*seed,.94):taper;
        const centre = fine ? .61*(lane-2)+.21*sin(t*5+angle)+.19*t*t*cos(2*angle):0;
        const r = swell * (fine ? .42*(1-.989*split):1-(close ? .9:.72)*taper);
        // Keep the outer layers close at the temples. Even a small
        // separation here opens a bright slit against a side window.
        const loft = 1-.46*smoothstep(Math.abs(p.x),66,90);
        const lift = fine ? (4+seed*4)*loft*(arch+.19)-2.5*(1-t)**2 : 0;
        const reach = fine ? (8*sin(angle*2.7)+3)*t**3 : close ? -4*t**3:0;
        for (let j=0;j<3;j++) {
          const s = j-1;
          // Roll the outer edges down and draw the corners back
          // along the comb, especially on an exposed side curl.
          const edge = feather ? s*s*r : 0;
          vertex.copy(p).addScaledVector(across,s*r+centre*swell)
            .addScaledVector(normal,lift+(1-s*s)*.24*r-.16*edge)
            .addScaledVector(axis,reach+(.24-.7*t)*edge);
          // The wrap presses the roots flat against the temple. Conform
          // the whole cross-section, including the fine guide for wisps.
          if (actor === ACTORS.daichi && vertex.y < 1166) {
            const tie = smoothstep(vertex.y,1090,1110)*(1-smoothstep(vertex.y,1148,1166));
            const r = Math.hypot(vertex.x/80,(vertex.z+218)/102);
            const fit = 1-tie*(1-1/Math.max(1,r));
            vertex.x *= fit;
            vertex.z = -218+(vertex.z+218)*fit;
          }
          // Leave the eye aperture uncovered even at the inner edge
          // of long cheek locks and at the trough of a parted fringe.
          if (vertex.z > -147 && vertex.y > 1017 && vertex.y < 1105) {
            const guard = smoothstep(vertex.y,1017,1060)*(1-smoothstep(vertex.y,1089,1105));
            if (Math.abs(p.x)>54) vertex.x += Math.sign(p.x)*Math.max(0,58-Math.abs(vertex.x))*guard;
            else vertex.y += Math.max(0,1098-vertex.y)*guard;
          }
          add(vertex,dye,(.77+.42*seed)*(1-.18*s*s)*(.72+.28*arch),j/2,t,i,j,3);
        }
      }
      if (close) {
        easeBends(start,count);
        combCurve(start,count,width*(fine ? .84 : 2));
      }
      tangents(start,count,3,cell);
      if (fine) {
        const lock = Array.from({length:count+1},(_,i) =>
          new THREE.Vector3().fromArray(positions,3*(start+i*3+1)));
        tips!.push({guide:lock.slice(-4),origin:1-3/count,lock});
      }
    }
  };
  if (actor===ACTORS.daichi) spikes(sweep);
  else if (actor===ACTORS.aki || actor===ACTORS.mei || actor===ACTORS.yui) {
    fringe(sweep,actor);
    if (actor===ACTORS.yui) gathered(sweep,true);
    else bob(sweep,actor===ACTORS.mei);
  } else {
    wings(sweep,actor);
    if (actor===ACTORS.rei) gathered(sweep,false);
  }
  if (actor===ACTORS.yui) {
    // A vermilion cloth elastic around the gathered hair. Keep its UVs
    // within the dense, unfrayed part of the same comb texture.
    const tie = new THREE.Color('#e62226');
    const start = positions.length/3, rings = close ? 32:12, facets = close ? 8:3;
    for(let i=0;i<=rings;i++) for(let j=0;j<=facets;j++) {
      const a=2*PI*i/rings, b=2*PI*j/facets;
      const r=34+6*cos(b)+sin(5*a);
      vertex.set(34+r*cos(a),1190+.81*r*sin(a),-285+7*sin(b)+.4*r*cos(a));
      add(vertex,tie,.79+.22*cos(b),.26+.48*j/facets,.24+.22*i/rings,i,j,facets+1);
    }
    tangents(start,rings,facets+1,1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('soraLay',new THREE.Float32BufferAttribute(lay,4));
  if (close) {
    // The elastic has no comb direction.
    const packed = new Int16Array(positions.length/3*4);
    packed.set(comb);
    geometry.setAttribute('soraLash',new THREE.BufferAttribute(packed,4));
  }
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
