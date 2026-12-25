import * as THREE from 'three';
import fork from './edawake.json';
import twig from './kozue.json';
import type { Stem } from './nature-miki';

/** The original bough may run a metre between knots. Fit short
 * spans around the base of each child. The original knots remain
 * in place, including the last one under the growing tip. */
export function frameLaterals(wood:THREE.Vector3[], widths:number[], children: {wood:THREE.Vector3[]; widths:number[]}[], from=0, extra=Infinity) {
  const line = new THREE.Line3(), on = new THREE.Vector3();
  for (const child of children) {
    const centre=child.wood[0]!, aim=child.wood[1]!.clone().sub(centre).normalize();
    const width=child.widths[0]!;
    for (let i=from;i<wood.length-1;i++) {
      line.set(wood[i]!,wood[i+1]!);
      const t=line.closestPointToPointParameter(centre,true);
      if (line.at(t,on).distanceTo(centre)>1e-4) continue;
      const segment=line.delta(on), length=segment.length();
      const offset=segment.normalize().dot(aim)*width;
      const a=widths[i]!,b=widths[i+1]!;
      for (const d of [1.8,-1.5]) {
        if (extra<=0) return;
        const u=t+(offset+d*width)/length;
        if (Math.min(u,1-u)*length<width*.59) continue;
        extra--;
        wood.splice(i+1,0,line.at(u,new THREE.Vector3()));
        widths.splice(i+1,0,THREE.MathUtils.lerp(a,b,u));
      }
      break;
    }
  }
}

const vertex=(s:Stem,row:number,k=0)=>s.first+row*(s.sides+1)+k;

/**
 * Fit the six-sided branch in art/edawake/Edawake.blend to its own bough.
 * Work down the hierarchy after forming the thick collars, so both the
 * opening and the new arm follow the final, bent surface of the parent.
 * Keep the untouched terminal stations where the canopy was planted.
 */
export function joinLaterals(g: THREE.BufferGeometry, stems: Stem[], patch: THREE.BufferAttribute,
  omitted: Set<number>, joints: [number,number][]) {
  const p=g.getAttribute('position'), n=g.getAttribute('normal'), colour=g.getAttribute('color');
  const r=g.getAttribute('natureBarkRadius'), uv=g.getAttribute('uv');
  const point=(i:number)=>new THREE.Vector3().fromBufferAttribute(p,i);
  const norm=(i:number)=>new THREE.Vector3().fromBufferAttribute(n,i);
  const centre=(i:number)=>point(i).addScaledVector(norm(i),-r.getX(i));
  const offsets = new Map<Stem,number>();
  let quad=0;
  for (const arm of stems) {
    // Counts refer to the uncut tubes, before removing the collar faces.
    offsets.set(arm,quad);
    quad += (arm.rings-1)*arm.sides;
    const s=arm.parent;
    if (!s) continue;
    const sides=s.sides, at=offsets.get(s)!;
    const wrap=(k:number)=>(k+sides)%sides;
    const start=centre(arm.first), width=r.getX(arm.first);
    const spine=Array.from({length:s.rings},(_,i)=>centre(vertex(s,i)));
    // A crowded or inward-facing exit may have no free bark panel. Its
    // original centreline can now be outside the reshaped parent. Bury
    // the base loop inside that parent's final profile in this case.
    const seatInside=()=>{
      const segment=new THREE.Line3(), on=new THREE.Vector3(), seat=new THREE.Vector3();
      let best=Infinity, row=0;
      for (let i=1;i<spine.length;i++) {
        segment.set(spine[i-1]!,spine[i]!);
        segment.closestPointToPoint(start,true,on);
        const d=on.distanceToSquared(start);
        if (d<best) { best=d; row=i-1; seat.copy(on); }
      }
      let limit=width;
      for (let i=row;i<=row+1;i++) for (let k=0;k<s.sides;k++)
        limit=Math.min(limit,.58*r.getX(vertex(s,i,k)));
      if (best<1e-10 && limit===width) return;
      for (let k=0;k<=arm.sides;k++) {
        const i=arm.first+k, q=norm(i).multiplyScalar(limit).add(seat);
        p.setXYZ(i,q.x,q.y,q.z);
        r.setX(i,limit);
      }
    };
    // A compact twig uses its last free knot for the bend. The cap
    // always stays on the original socket that supplies the leaves.
    const last=arm.young ? Math.min(3,arm.rings-1) : Math.min(4,arm.rings-2);
    if (last<2) { seatInside(); continue; }
    const reach=centre(vertex(arm,last));
    const aim=reach.clone().sub(start).normalize();
    // Score only patches of the real parent. A neighbouring crossing can
    // be closer to the tip than its own base, especially in a narrow crown.
    let best=Infinity, row=-1, k0=0;
    const axis=new THREE.Line3(), a=new THREE.Vector3(), b=new THREE.Vector3();
    for (let i=1;i<s.rings-(s.pole===undefined ? 2 : 1);i++) {
      const first=vertex(s,i);
      // The two branches cannot occupy the same collar. Leave one intact
      // loop where the parent itself meets the main shaft.
      if (patch.getZ(first)>0 || patch.getZ(vertex(s,i+1))>0) continue;
      axis.set(spine[i]!,spine[i+1]!);
      const radius=r.getX(first), span=axis.distance();
      if (span<.59*width || span>Math.max(arm.young ? .23 : .39,6*width)) continue;
      axis.closestPointToPoint(start,true,a);
      const distance=start.distanceTo(a);
      if (distance>radius*2.6) continue;
      axis.closestPointToPoint(reach,true,b);
      const out=reach.clone().sub(b);
      if (out.length()<1.18*radius) continue;
      const grain=axis.delta(a).normalize();
      out.addScaledVector(grain,-out.dot(grain));
      if (out.length()<1.06*radius) continue;
      out.normalize();
      // A six-sided bough has no vertex at a quarter turn. Solve in
      // its local basis, then try the two neighbouring exits if the
      // best one is already occupied by the other half of this fork.
      const x=norm(first), y=norm(first+1);
      y.addScaledVector(x,-x.dot(y)).normalize();
      const angle=Math.atan2(out.dot(y),out.dot(x));
      const target=b.copy(start).addScaledVector(aim,radius*1.25);
      for (const step of [0,-1,1]) {
        const k=Math.round(angle*sides/(2*Math.PI))-1+step;
        const side=wrap(k+1);
        if (omitted.has(at+i*sides+wrap(k)) || omitted.has(at+i*sides+side)) continue;
        const direction=norm(first+side);
        if (direction.dot(out)<.55) continue;
        const rim=point(first+side).lerp(point(vertex(s,i+1,side)),.5);
        if (reach.clone().sub(rim).dot(direction)<.22*width) continue;
        const cost=distance+rim.distanceTo(target)+Math.abs(step)*width;
        if (cost<best) { best=cost; row=i; k0=k; }
      }
    }
    if (row<0) { seatInside(); continue; }
    const perimeter=[0,1,2,2,1,0];
    const wall=perimeter.map((k,j)=>vertex(s,row+Number(j>=3),wrap(k0+k)));
    // Align the lower lip of the Blender form with the lower edge of the
    // opening. Reject an arm that would grow back through its own bough.
    const base=wall.reduce((v,i)=>v.add(point(i)),new THREE.Vector3()).multiplyScalar(1/6);
    const outside=reach.clone().sub(base);
    const out=norm(wall[1]!).lerp(norm(wall[4]!),.5).normalize();
    if (outside.dot(norm(wall[1]!))<.32*width) { seatInside(); continue; }
    let turn=0;best=Infinity;
    for (let j=0;j<6;j++) {
      let cost=0;
      for (let k=0;k<6;k++) cost+=point(wall[k]!).distanceToSquared(point(vertex(arm,last,(j+k)%6)));
      if (cost<best) {best=cost;turn=j;}
    }
    const u0=uv.getX(s.first), period=uv.getX(s.first+sides)-u0;
    const v0=uv.getY(wall[0]!), v1=uv.getY(wall[3]!);
    const midU=u0+(k0+1)*period/sides, midV=(v0+v1)*.5;
    const endColour=vertex(arm,last);
    for (let k=0;k<=6;k++) {
      const j=(k-turn+6)%6;
      const from=wall[j]!, to=vertex(arm,0,k);
      const tip=vertex(arm,last,k);
      const A=point(from), B=point(tip);
      const startU=u0+(k0+perimeter[j]!)*period/sides;
      const startV=uv.getY(from);
      for (const attr of [p,n,colour,r]) {
        for (let channel=0;channel<attr.itemSize;channel++)
          attr.setComponent(to,channel,attr.getComponent(from,channel));
      }
      patch.setXYZ(to,startU,startV,1);
      joints.push([to,from]);
      // Extend each ray of grain through the shoulder until the young
      // bark takes over. Unwrap U over the parent's cylindrical seam.
      for (let l=1;l<=last;l++) {
        const i=vertex(arm,l,k);
        const [f,swell]=l===last ? [1,0] : fork.stations[l-1]![j]!;
        const q=A.clone().lerp(B,f!).addScaledVector(norm(tip),r.getX(tip)*swell!);
        // Round the lip on the scale of the twig radius. Start along
        // the wall, then turn out of it before bending towards the tip.
        if (l===1) q.copy(A).lerp(base,f!*1.12).addScaledVector(out,width*(.17+.43*swell!));
        if (arm.young && l<last) {
          const [scale,lift]=(l===1 ? twig.lip0 : twig.lip1)[j]!;
          // Copy the concave upper fold and the fuller underside from
          // art/kozue/Kozue.blend. Limit the flare on a long panel.
          const spread=width/Math.max(width,A.distanceTo(base));
          const keep=l===1 ? Math.min(scale!,1.79*spread) : Math.min(scale!,1.23*spread);
          q.copy(base).lerp(A,keep).addScaledVector(out,width*lift!);
          if (l===2) q.lerp(B,.29);
        }
        if (l<last) {
          p.setXYZ(i,q.x,q.y,q.z);
          for (let channel=0;channel<3;channel++) {
            const value=THREE.MathUtils.lerp(colour.getComponent(from,channel),colour.getComponent(endColour,channel),f!);
            colour.setComponent(i,channel,value);
          }
        }
        const extension=q.distanceTo(A)/Math.max(.001,A.distanceTo(base));
        patch.setXYZ(i,startU+(startU-midU)*extension,startV+(startV-midV)*extension,
          1-THREE.MathUtils.smoothstep(f!,0,.78));
      }
    }
    for (let l=1;l<last;l++) {
      const centre=new THREE.Vector3(), first=vertex(arm,l);
      for(let k=0;k<6;k++) centre.add(point(first+k));
      centre.multiplyScalar(1/6);
      for(let i=first;i<=first+6;i++) {
        const v=point(i).sub(centre);
        r.setX(i,v.length());v.normalize();
        n.setXYZ(i,v.x,v.y,v.z);
      }
    }
    omitted.add(at+row*sides+wrap(k0));
    omitted.add(at+row*sides+wrap(k0+1));
  }
}
