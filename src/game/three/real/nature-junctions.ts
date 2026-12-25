import * as THREE from 'three';
import { roundTips, fairShoulders } from './nature-komi';
import form from './edamoto.json';
import { joinLaterals } from './nature-edawake';
import { lightStems, type Stem } from './nature-miki';

type Point = THREE.Vector3;

/** Continue a stem into the leading limb as a single swept surface. Fit
 * the bend from art/edamoto/Edamoto.blend into the local fork plane.
 * The original branch skeleton still locates every child and leaf. */
export function continueLeader(root: Point[], girth: number[], arm: Point[], widths: number[]) {
  const turn = root.pop()!, a = root.at(-1)!;
  const r = girth.pop()!, start = girth.at(-1)!;
  const rise = turn.clone().sub(a), reach = arm[1]!.clone().sub(turn);
  for (const [z,x] of form.elbow) {
    const t = Math.min(1,2*z! - x!);
    root.push(a.clone().addScaledVector(rise,t).addScaledVector(reach,x!));
    girth.push(THREE.MathUtils.lerp(start,widths[1]!,z!) + .09*r*(t-x!));
  }
  root.push(...arm.slice(1));
  girth.push(...widths.slice(1));
}

const vertex = (stem: Stem, ring: number, u = 0) => stem.first + ring*(stem.sides+1) + u;
function copyVertex(attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, dst: number, src: number) {
  for (let c=0; c<attr.itemSize; c++) attr.setComponent(dst,c,attr.getComponent(src,c));
}

/** Open a small window in the shaft wall and seat the lateral in that
 * opening. The boundary is duplicated only to give the side limb its
 * own grain coordinates. Its positions and lighting frame coincide
 * exactly on both sides. Reuse the first rings of the emerging branch
 * as the collar so that the close model has no extra collar draw. */
export function joinStems(g: THREE.BufferGeometry, stems: Stem[], index: number[], woodBudget: number) {
  const trunk = stems[0]!;
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  const radius = g.getAttribute('natureBarkRadius'), uv = g.getAttribute('uv'), colour = g.getAttribute('color');
  const patch = new THREE.Float32BufferAttribute(new Float32Array(p.count*3),3);
  const point = (i: number) => new THREE.Vector3().fromBufferAttribute(p,i);
  const normal = (i: number) => new THREE.Vector3().fromBufferAttribute(n,i);
  const centre = (s: Stem, row: number) => {
    const i = vertex(s,row);
    return point(i).addScaledVector(normal(i),-radius.getX(i));
  };
  const spine = Array.from({length:trunk.rings}, (_,i) => centre(trunk,i));
  const segments = spine.slice(1).map((b,i) => new THREE.Line3(spine[i]!,b));
  const nearest = (pt: Point) => {
    const tmp = new THREE.Vector3(), on = new THREE.Vector3();
    let best = Infinity, row = 0;
    for (let i=0;i<segments.length;i++) {
      segments[i]!.closestPointToPoint(pt,true,tmp);
      const d = tmp.distanceToSquared(pt);
      if (d<best) { best=d; row=i; on.copy(tmp); }
    }
    const r = radius.getX(vertex(trunk,row));
    return { row, on, radius:r, distance:Math.sqrt(best) };
  };
  const removed = new Set<number>(), joints: [number,number][] = [];
  const count = trunk.sides;
  const around = uv.getX(count) - uv.getX(0);
  const wrap = (x:number) => (x+count)%count;
  for (const arm of stems.slice(1)) {
    if (arm.parent || (arm.sides!==8 && arm.sides!==6) || arm.rings<4) continue;
    const origin = centre(arm,0), root = nearest(origin);
    if (root.distance > 1.06*root.radius || origin.y < 1) continue;
    const exit = Math.min(arm.rings-1,4);
    let last = 2;
    while (last<exit && nearest(centre(arm,last)).distance < 1.53*root.radius) last++;
    const end = centre(arm,last), outside = nearest(end);
    if (outside.distance < outside.radius*1.24) continue;
    const seat = origin.clone().lerp(end, Math.min(.8,root.radius/outside.distance));
    const { row, on } = nearest(seat);
    const r = radius.getX(vertex(arm,last)), span = segments[row]!.distance();
    if (span>Math.max(.87,r*7) || span<r*.75) continue;
    // One rising quad by two or three around the stem. Wind the boundary
    // just as the removed trunk faces wound, including across the UV seam.
    const w = arm.sides/2 - 1, v = vertex(trunk,row);
    const d = end.clone().sub(on);
    const angle = Math.atan2(d.dot(normal(v+count/4)),d.dot(normal(v)));
    const start = Math.round(angle*count/(2*Math.PI) - w*.5);
    const holes = Array.from({length:w},(_,i) => row*count+wrap(start+i));
    if (holes.some(key => removed.has(key))) continue;
    const edge: number[] = [], barkU: number[] = [];
    for (let j=0;j<arm.sides;j++) {
      const top = j>w, col = start + (top ? arm.sides-j-1 : j);
      edge.push(vertex(trunk,row+Number(top),wrap(col)));
      barkU.push(uv.getX(0)+around*col/count);
    }
    // Rotate the outlet until each fibre leads to the closest part of
    // the old limb, so no strip folds over at a change of azimuth.
    let turn = 0, least = Infinity;
    for (let k=0;k<arm.sides;k++) {
      let cost = 0;
      for (let j=0;j<arm.sides;j++)
        cost+=point(edge[j]!).distanceToSquared(point(vertex(arm,last,(j+k)%arm.sides)));
      if (cost<least) { least=cost; turn=k; }
    }
    for (const key of holes) removed.add(key);
    // Unroll the wood over the shoulder in the stem's UV chart. Extend
    // each ray outwards from the centre of the removed window by the
    // length of the new surface. Simply projecting by height would give
    // a horizontal branch just one row of bark texels along its length.
    const midU = (barkU[0]! + barkU[w]!)*.5;
    const midV = (uv.getY(edge[0]!) + uv.getY(edge[w+1]!))*.5;
    const perU = 2*Math.PI*radius.getX(v)/around;
    const perV = span/(2*(midV-uv.getY(edge[0]!)));
    // The wall opening can sit above or below the old branch axis.
    // Ease the first free ring towards the chord out to the next knot,
    // with length-weighted tangents. Translate the whole ring so this
    // rounds the bend without pinching its cross section.
    const ease = new THREE.Vector3();
    const rim = edge.reduce((c,i) => c.add(point(i)),new THREE.Vector3()).multiplyScalar(1/arm.sides);
    const out = edge.reduce((n,i) => n.add(normal(i)),new THREE.Vector3()).normalize();
    if (last+1 < arm.rings) {
      const next = centre(arm,last+1);
      const a = rim.distanceTo(end), b = end.distanceTo(next);
      ease.lerpVectors(rim,next,a/(a+b)).sub(end).multiplyScalar(.62).clampLength(0,Math.min(r,.35*b));
    }
    // At the two ends of a UV seam the positions are identical. Give
    // each duplicate the same incoming bark sample and light direction.
    for (let k=0;k<=arm.sides;k++) {
      const j = (k-turn+arm.sides)%arm.sides;
      const src = edge[j]!, dst = vertex(arm,0,k), tip = vertex(arm,last,k);
      const base = point(src), finish = point(tip), radial = normal(tip);
      const du = barkU[j]!-midU, dv = uv.getY(src)-midV;
      const scale = Math.hypot(du*perU,dv*perV);
      const [f,swell] = form.shoulder[Math.round(j*7/(arm.sides-1))]!;
      const shoulder = base.clone().lerp(finish,f!).addScaledVector(radial,r*swell!);
      shoulder.addScaledVector(ease,.25);
      finish.add(ease);
      p.setXYZ(tip,finish.x,finish.y,finish.z);
      for (const attr of [p,n,colour,radius]) copyVertex(attr,dst,src);
      joints.push([dst,src]);
      for (let l=0;l<=last;l++) {
        const i = vertex(arm,l,k), t = l/last;
        // Quadratic with the measured shoulder as its midpoint.
        const q = base.clone().lerp(finish,t).addScaledVector(
          shoulder.clone().sub(base.clone().lerp(finish,.5)),4*t*(1-t));
        // Turn the rim out of the trunk before following the curve.
        // A long lateral otherwise folds across the inside of its socket.
        if (l===1) q.copy(base).lerp(rim,.43*f!).addScaledVector(out,r*(.41+.46*swell!));
        if (l>0 && l<last) {
          p.setXYZ(i,q.x,q.y,q.z);
          for (let ch=0;ch<3;ch++) colour.setComponent(i,ch,THREE.MathUtils.lerp(colour.getComponent(src,ch),colour.getComponent(tip,ch),t));
        }
        const dist = q.distanceTo(base);
        const rise = dist/scale;
        patch.setXYZ(i,barkU[j]! + du*rise,uv.getY(src) + dv*rise,
          1-THREE.MathUtils.smoothstep(Math.max(t,dist/(r*2.8)),0,1));
      }
    }
    // Rebuild the radial field from the finished loop. Widening subpixel
    // twigs still has to converge on the centre of the modelled socket.
    for (let row=1;row<last;row++) {
      const c = new THREE.Vector3(), first = vertex(arm,row);
      for (let i=0;i<arm.sides;i++) c.add(point(first+i));
      c.multiplyScalar(1/arm.sides);
      for (let i=first;i<=first+arm.sides;i++) {
        const axis = point(i).sub(c);
        radius.setX(i,axis.length());
        axis.normalize();
        n.setXYZ(i,axis.x,axis.y,axis.z);
      }
    }
  }
  joinLaterals(g,stems,patch,removed,joints);
  if (removed.size) {
    let offset = 0;
    for (let i=0;i<index.length;i+=6) if (!removed.has(i/6)) {
      for (let j=0;j<6;j++) index[offset++] = index[i+j]!;
    }
    index.length=offset;
  }
  fairShoulders(g,stems,patch,index);
  lightStems(g,stems);
  g.setAttribute('natureSocket',patch);
  roundTips(g,stems,index,woodBudget);
  const surface=g.getAttribute('natureBarkNormal'), tangent=g.getAttribute('tangent');
  for (const [dst,src] of joints) {
    copyVertex(surface,dst,src);
    copyVertex(tangent,dst,src);
  }
}
