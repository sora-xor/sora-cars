import * as THREE from 'three';
import { originalIndexCount, prependDetailLevel } from '../detail-levels';

const surfaces = new WeakMap<THREE.BufferGeometry,THREE.BufferGeometry>();

/** The skin has two distinct, folded lip margins. Split actual triangle
 * edges in the resting scan, before the actor and expression fields are
 * sampled. Never search by proximity across the opening of the mouth.
 * All seats share this one additional level of the production body. */
export function refineDriverSkin(source: THREE.BufferGeometry) {
  const cached = surfaces.get(source);
  if (cached) return cached;
  const {position,normal,uv,skinIndex,skinWeight} = source.attributes;
  if (!source.index || !position || !normal || !uv || !skinIndex || !skinWeight) return source;
  const count = position.count;
  // Leave the larger fallback formats and unfamiliar rigs untouched.
  const capacity = Math.min(65536,count*16);
  if (count>=capacity || source.groups.length || Object.keys(source.morphAttributes).length
    || Object.keys(source.attributes).length!==5
    || Object.values(source.attributes).some(a=>!(a instanceof THREE.BufferAttribute) || a.normalized)) return source;
  function extend(attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
    const a = new THREE.BufferAttribute(new (attribute.array.constructor as THREE.TypedArrayConstructor)(
      capacity*attribute.itemSize),attribute.itemSize);
    a.array.set(attribute.array);
    return a;
  }
  const points = extend(position), normals = extend(normal), texels = extend(uv);
  const joints = extend(skinIndex), weights = extend(skinWeight);
  let next = count;
  const ids = new Map<number,number>();
  const influences = new Map<number,number>();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), normalA = new THREE.Vector3(), normalB = new THREE.Vector3();
  const correction = new THREE.Vector3();
  function middle(i: number,j: number,pass: number) {
    const y = 1085.8-500*(points.getY(i)+points.getY(j));
    if (y< -17 || y>126 || (pass && Math.abs(y-73)>=5.2)) return -1;
    const z = 500*(points.getZ(i)+points.getZ(j));
    if (z < -191 || z > -70) return -1;
    const x = Math.abs(500*(points.getX(i)+points.getX(j))+352.8);
    if (x>73) return -1;
    // Keep the four fitted lid ribbons and the cornea untouched.
    // Only the brow fold and pad between the lower lid and cheek need
    // extra triangles as the eyes narrow and the cheeks lift.
    const orbit = Math.abs(x - 31.52) < 15 && (y < -5 || y > 4 && y < 14) && z > -146;
    if (!orbit && y < 10) return -1;
    const lip = x<28 && Math.abs(y-73)<13 && z > -124;
    const nose = x<21 && y<54 && z > -132;
    // The second pass follows just the crease where the lips separate.
    if (pass && !(lip && x<24)) return -1;
    a.fromBufferAttribute(points,i);
    b.fromBufferAttribute(points,j);
    const limit = lip ? .00083 : orbit ? .00105 : nose ? .00125 : y>64 ? .0026 : .0032;
    if (a.distanceToSquared(b)<limit*limit) return -1;
    const key = Math.min(i,j)*65536+Math.max(i,j);
    const existing = ids.get(key);
    if (existing!==undefined) return existing;
    if (next>=capacity) return -1;
    const k = next++;
    ids.set(key,k);
    normalA.fromBufferAttribute(normals,i);
    normalB.fromBufferAttribute(normals,j);
    // Interpolate the two tangent planes at the midpoint of a cubic
    // Hermite edge. Limit bowing at the nostril and inner vermilion.
    b.sub(a);
    const curve = .125*THREE.MathUtils.smoothstep(normalA.dot(normalB),.62,.94);
    correction.copy(normalB).multiplyScalar(b.dot(normalB)).addScaledVector(normalA,-b.dot(normalA));
    correction.multiplyScalar(curve).clampLength(0,lip || orbit ? .000075 : .00027);
    a.addScaledVector(b,.5).add(correction);
    points.setXYZ(k,a.x,a.y,a.z);
    normalA.add(normalB).normalize();
    normals.setXYZ(k,normalA.x,normalA.y,normalA.z);
    texels.setXY(k,.5*(texels.getX(i)+texels.getX(j)),.5*(texels.getY(i)+texels.getY(j)));

    // Skinning slots are ordered by weight at each endpoint. Accumulate
    // by bone ID before keeping the strongest four, including at UV seams.
    influences.clear();
    for (const vertex of [i,j]) for (let slot=0;slot<4;slot++) {
      const bone = joints.getComponent(vertex,slot);
      const weight = weights.getComponent(vertex,slot);
      if (weight) influences.set(bone,(influences.get(bone) ?? 0)+weight);
    }
    const palette = [...influences].sort(([i,a],[j,b])=>b-a || i-j).slice(0,4);
    const sum = palette.reduce((total,[,w])=>total+w,0);
    palette.forEach(([bone,w],slot) => {
      joints.setComponent(k,slot,bone);
      weights.setComponent(k,slot,w/sum);
    });
    return k;
  }

  let triangles: ArrayLike<number> = source.index.array;
  let length = originalIndexCount(source.index);
  for (let pass=0;pass<2;pass++) {
    const out: number[] = [];
    // Both neighbours see the same decision for an edge. Rotate partial
    // triangles so the split edge is always AB, and split BC if present.
    function partial(i: number,j: number,k: number,ij: number,jk: number) {
      if (jk<0) out.push(i,ij,k, ij,j,k);
      else out.push(ij,j,jk, i,ij,k, ij,jk,k);
    }
    for (let n=0;n<length;n+=3) {
      const i=triangles[n]!, j=triangles[n+1]!, k=triangles[n+2]!;
      const ij=middle(i,j,pass), jk=middle(j,k,pass), ki=middle(k,i,pass);
      if (ij<0 && jk<0 && ki<0) out.push(i,j,k);
      else if (ij>=0 && jk>=0 && ki>=0) out.push(i,ij,ki, ij,j,jk, ki,jk,k, ij,jk,ki);
      else if (ij>=0 && ki<0) partial(i,j,k,ij,jk);
      else if (jk>=0 && ij<0) partial(j,k,i,jk,ki);
      else partial(k,i,j,ki,ij);
    }
    triangles = out;
    length = out.length;
  }
  if (next===count || next===capacity) return source;
  const geometry = new THREE.BufferGeometry();
  for (const [key,attr] of Object.entries({position:points,normal:normals,uv:texels,skinIndex:joints,skinWeight:weights})) {
    geometry.setAttribute(key,new THREE.BufferAttribute(attr.array.slice(0,next*attr.itemSize),attr.itemSize));
  }
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(triangles),1));
  // Include the extra bend introduced by the moving lip and cheek keys.
  prependDetailLevel(source,geometry,.00054);
  surfaces.set(source,geometry);
  return geometry;
}
