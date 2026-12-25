import * as THREE from 'three';
import profile from './komi.json';
import { endProfile } from './nature-kiguchi';
import type { Stem } from './nature-miki';

/** art/komi/Komi.blend. Roll the sides of the cut into a dome. The
 * two new rows sit between the last wood ring and the planted point.
 * At the widest turn every old side splits in two. The second ring
 * returns to the original side count to finish in a small closed fan. */
export function roundTips(g: THREE.BufferGeometry, stems: Stem[], index: number[], allowance: number) {
  const tips = stems.filter(s => s.pole !== undefined);
  if (!tips.length) {
    // All near bark batches share this shader, including pine trunks.
    g.setAttribute('natureCork',new THREE.Int8BufferAttribute(g.getAttribute('position').count*4,4,true));
    return;
  }
  const base = (s: Stem) => s.first + (s.rings-1)*(s.sides+1);
  const old = g.getAttribute('natureBarkRadius');
  const score = (s: Stem) => old.getX(base(s));
  const rings = new Set<Stem>(), fine = new Set<Stem>();
  let vertices = 0;
  // Spend the wood left after the leaf cards, holes and tip fans, in
  // descending girth. Dense whorls retain a simple fan on thin ends.
  const fans = tips.reduce((n,s) => n+s.sides,0);
  let left = Math.min(1920, Math.floor(.34*index.length/3), allowance - index.length/3 - fans);
  const byGirth=tips.slice().sort((a,b) => score(b)-score(a));
  for (const s of byGirth) {
    if (left<2*s.sides) continue;
    left-=2*s.sides;
    vertices+=s.sides+1;
    rings.add(s);
  }
  // A single ring rounds the outline on less exposed cuts. Add the
  // doubled band as well where the template has enough face budget.
  for (const s of byGirth) {
    if (!rings.has(s)||left<4*s.sides) continue;
    left-=4*s.sides;
    vertices+=2*s.sides+1;
    fine.add(s);
  }
  let next = old.count;
  if (vertices) for (const key of Object.keys(g.attributes)) {
    const a = g.getAttribute(key) as THREE.BufferAttribute;
    const array = a.array instanceof Int8Array ? new Int8Array((next+vertices)*a.itemSize)
      : new Float32Array((next+vertices)*a.itemSize);
    array.set(a.array);
    g.setAttribute(key,new THREE.BufferAttribute(array,a.itemSize,a.normalized));
  }
  const p=g.getAttribute('position'), radial=g.getAttribute('normal'), surface=g.getAttribute('natureBarkNormal');
  const tangent=g.getAttribute('tangent'), r=g.getAttribute('natureBarkRadius');
  const uv=g.getAttribute('uv'), color=g.getAttribute('color');
  const chart = new THREE.Int8BufferAttribute(p.count*4,4,true);
  g.setAttribute('natureCork',chart);
  const parents = new Set(stems.map(s=>s.parent));
  const pole=new THREE.Vector3(), axis=pole.clone(), side=pole.clone(), norm=pole.clone(), pos=pole.clone(), across=pole.clone();
  for(const s of tips) {
    const start=base(s), n=s.sides, tip=s.pole!;
    const {model,start:offset,phase}=endProfile(n,tip,p.getY(tip));
    const cap=(i:number,k:number,count:number,radius:number,height:number)=>{
      const a=2*Math.PI*(k%count)/count;
      chart.setXYZW(i, Math.cos(a)*radius, Math.sin(a)*radius,height,phase);
    };
    // A compact fan may go directly from this row to the pole.
    for (let k=0;k<=n;k++) cap(start+k,k,n,1,0);
    for (let k=0;k<n/2;k++) chart.setXYZW(tip+k,0,0,1,phase);
    let fan=start;
    const rows=n===6 ? profile.shoot : profile.bough;
    pole.fromBufferAttribute(p,tip);
    axis.fromBufferAttribute(radial,tip);
    const width=r.getX(start), rise=pos.fromBufferAttribute(p,start).sub(pole).dot(axis);
    if (!rings.has(s) && !parents.has(s)) {
      // A lateral can share the last ring with a daughter socket.
      // Its matching rim has already been welded by joinLaterals.
      // On a crowded leader there may be no room for another band.
      // Move the existing ring onto the shoulder instead. Leave its
      // chart height at zero to keep the disc off the long cylinder.
      const [t,scale,outer,axial]=rows[1]!;
      const radius=width*scale!;
      for (let k=0;k<=n;k++) {
        const i=start+k;
        side.fromBufferAttribute(radial,i);
        pos.copy(pole).addScaledVector(axis,rise*(1-t!)).addScaledVector(side,radius);
        norm.copy(side).multiplyScalar(outer!).addScaledVector(axis,axial!);
        p.setXYZ(i,pos.x,pos.y,pos.z);
        r.setX(i,radius);
        surface.setXYZ(i,norm.x,norm.y,norm.z);
        cap(i,k,n,scale!,0);
      }
    } else if (rings.has(s)) {
      const detail=fine.has(s), roll=next;
      fan=detail ? roll+2*n+1 : roll;
      // Upright buds fill out slightly more than hanging tips. Avoid
      // identical radii at successive ends of clipped street trees.
      const fullness=1+.008*axis.y;
      const v=uv.getY(start), dv=uv.getY(tip)-v;
      const rollScale=model.roll.reduce((sum,s)=>sum+s[0]!,0)/model.roll.length;
      const rollHeight=model.roll.reduce((sum,s)=>sum+s[1]!,0)/model.roll.length;
      for (let j=0;j<(detail ? 3 : 2);j++) {
        const split=detail && j===1, count=split ? n*2 : n, inscribed=Math.cos(Math.PI/count);
        const [,,outer,axial]=rows[j]!;
        // The bend is a circular section. Preserve a single centre
        // and radius for screen-space thickening. Keep the off-axis
        // detail on the lip where the cut meets the final pole.
        for (let k=0;k<=count;k++) {
          const i=j ? next++ : start+k;
          const a=start+Math.floor(k*n/count);
          side.fromBufferAttribute(radial,a);
          if (split && k%2) side.add(norm.fromBufferAttribute(radial,a+1)).normalize();
          if (j) {
            // Stagger the irregular shoulders by a whole number of
            // edges. Both sides of each cylindrical seam see the same
            // measured point and texture coordinate.
            const [scale,t]=j===1 ? [rollScale,rollHeight] : model.edge[(offset+k)%n]!;
            const radius=width*scale!*fullness;
            cap(i,k,count,scale!,t!);
            pos.copy(pole).addScaledVector(axis,rise*(1-t!)).addScaledVector(side,radius);
            p.setXYZ(i,pos.x,pos.y,pos.z);
            radial.setXYZ(i,side.x,side.y,side.z);
            r.setXY(i,radius,inscribed);
            const u = split && k%2 ? .5*(uv.getX(a)+uv.getX(a+1)) : uv.getX(a);
            uv.setXY(i,u,v+t!*dv);
            color.setXYZ(i,color.getX(a),color.getY(a),color.getZ(a));
          }
          norm.copy(side).multiplyScalar(outer!).addScaledVector(axis,axial!);
          across.crossVectors(axis,side).normalize();
          surface.setXYZ(i,norm.x,norm.y,norm.z);
          tangent.setXYZW(i,across.x,across.y,across.z,1);
        }
      }
      for (let k=0;k<n;k++) {
        const a=start+k,b=roll+2*k,c=fan+k;
        if (!detail) {
          index.push(a,a+1,c, a+1,c+1,c);
          continue;
        }
        // Pair each outer triangle with its wedge across the turn.
        // The first and third vertices of each pair share a grain line.
        index.push(a,b+1,b, a,a+1,b+1, b+2,b+1,a+1, b,b+1,c, c+1,b+1,b+2, b+1,c+1,c);
      }
    }
    for (let k=0;k<n;k+=2) {
      const i=tip+k/2;
      index.push(fan+k,fan+k+1,i,fan+k+1,fan+k+2,i);
    }
  }
}

/** Fair the bend where a wide opening contracts around a new branch.
 * Only the interior rings of a collar can move. The rim, new shoots
 * and adjoining straight sections are fixed. */
export function fairShoulders(g: THREE.BufferGeometry, stems: Stem[], patch: THREE.BufferAttribute, index: number[]) {
  const p=g.getAttribute('position'), n=g.getAttribute('normal'), r=g.getAttribute('natureBarkRadius');
  const v=()=>new THREE.Vector3();
  const centre=v(), current=v(), a=v(), b=v(), c=v(), d=v(), sum=v();
  const points: THREE.Vector3[]=[];
  for (const s of stems) {
    if (patch.getZ(s.first)!==1) continue;
    const length=s.sides+1;
    // Preserve the ring touching the parent. Its measured lip and
    // incident triangles define the angle at the welded opening.
    for(let row=2;row<s.rings-1;row++) {
      const first=s.first+length*row;
      let movable=true;
      for(let k=0;k<s.sides;k++) if (!patch.getZ(first+k)) movable=false;
      if (!movable) break;
      centre.fromBufferAttribute(p,first).addScaledVector(a.fromBufferAttribute(n,first),-r.getX(first));
      sum.set(0,0,0);
      const scale=.5/Math.cos(2*Math.PI/s.sides);
      for(let k=0;k<s.sides;k++) {
        const i=first+k;
        current.fromBufferAttribute(p,i);
        a.fromBufferAttribute(p,i-length);
        b.fromBufferAttribute(p,i+length);
        const u=a.distanceTo(current), w=b.distanceTo(current);
        const target=points[k] ??= v();
        // Weight the chord by travelled distance. Keep the short
        // shoulder nearly in place when the next span is very long.
        target.lerpVectors(a,b,u/Math.max(1e-6,u+w)).sub(current).multiplyScalar(.32);
        // Opposing neighbours of an ideal circular section have
        // midpoint cos(2π/N) times its radius. Relax only the error.
        c.fromBufferAttribute(p,first+(k+s.sides-1)%s.sides).sub(centre);
        d.fromBufferAttribute(p,first+(k+1)%s.sides).sub(centre);
        c.add(d).multiplyScalar(scale).add(centre).sub(current);
        target.addScaledVector(c,.18).clampLength(0,.34*r.getX(i)).add(current);
        sum.add(target);
      }
      sum.multiplyScalar(1/s.sides);
      for(let k=0;k<=s.sides;k++) {
        const i=first+k, q=points[k%s.sides]!;
        // Recenter without moving the spine used to seat nearby shoots.
        p.setXYZ(i,q.x+centre.x-sum.x,q.y+centre.y-sum.y,q.z+centre.z-sum.z);
        current.subVectors(q,sum);
        r.setX(i,current.length());
        current.normalize();
        n.setXYZ(i,current.x,current.y,current.z);
      }
    }
  }

  // A concave corner can cross itself along the old tube's diagonal.
  // Test both choices against the new radial field before shading.
  const score=(i:number,j:number,k:number)=>{
    a.fromBufferAttribute(p,i);
    b.fromBufferAttribute(p,j).sub(a);
    c.fromBufferAttribute(p,k).sub(a);
    sum.fromBufferAttribute(n,i).add(a.fromBufferAttribute(n,j)).add(d.fromBufferAttribute(n,k));
    return b.cross(c).normalize().dot(sum.normalize());
  };
  for(let i=0;i<index.length;i+=6) {
    const u=index[i]!,v=index[i+1]!,x=index[i+2]!,y=index[i+4]!;
    const w=Math.max(patch.getZ(u),patch.getZ(v),patch.getZ(x),patch.getZ(y));
    if (!w || w===1) continue;
    const diagonal=Math.min(score(u,v,x),score(v,y,x));
    if (diagonal>.35) continue;
    if (Math.min(score(u,y,x),score(u,v,y))>diagonal+.002) {
      index[i+1]=y;index[i+3]=u;index[i+4]=v;index[i+5]=y;
    }
  }
}
