import * as THREE from 'three';
import type { DetailLevel } from '../detail-levels';

interface Range { start: number; count: number }
export interface FacedLevel extends DetailLevel {
  start: number;
  faces?: (Range | undefined)[];
}

// Six axial directions cover the long runs of shopfronts. Eight diagonals
// also cover the sun and oblique views. Keep every original range available.
const axes = [new THREE.Vector3(1,0,0), new THREE.Vector3(-1,0,0),
  new THREE.Vector3(0,1,0), new THREE.Vector3(0,-1,0),
  new THREE.Vector3(0,0,1), new THREE.Vector3(0,0,-1)];
for (let i=0; i<8; ++i)
  axes.push(new THREE.Vector3(i&1 ? -1 : 1, i&2 ? -1 : 1, i&4 ? -1 : 1).normalize());

// A row of small fittings alternates between the two sides of the road.
// A different X cut at each change of side splits an instanced draw into
// individual commands. Share a cut on the street-facing (-Z) side of the
// model while the range is short. Keep the more selective X cuts for long
// ranges, where removing extra triangles is worth the separate commands.
const shortRange = 192 * 3;
const verticalSlope = .45, lateralSlope = 1.4;

/** Only static, single-sided timber uses these additional index ranges.
 * Classify by actual triangle winding, never by the painted vertex normal.
 * Retain source order, vertex attributes, provoking vertices and all edges
 * that could turn toward the eye anywhere inside the viewing cone. */
export function joineryFaces(position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  indices: THREE.BufferAttribute, levels: FacedLevel[]) {
  const src = indices.array;
  const chunks: Uint32Array[] = [];
  let size = src.length;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (const level of levels) {
    if (level.count < 96) continue;
    const normals = new Float32Array(level.count);
    for (let i=0; i<level.count; i+=3) {
      const index = i+level.start;
      a.fromBufferAttribute(position,src[index]!);
      b.fromBufferAttribute(position,src[index+1]!);
      c.fromBufferAttribute(position,src[index+2]!);
      b.sub(a).cross(c.sub(a)).normalize().toArray(normals,i);
    }
    const candidates = new Uint32Array(level.count);
    const compact = level.count <= shortRange;
    // The approach faces local -Z. Views from behind the building can
    // use the existing ranges, with no second copy of these new indices.
    const faces = new Array<Range | undefined>(axes.length + (compact ? 1 : 2));
    for (let j=0; j<faces.length; ++j) {
      const axis = axes[j], sx = j === axes.length ? 1 : -1;
      let n = 0;
      for (let i=0; i<level.count; i+=3) {
        const x = normals[i]!, y = normals[i+1]!, z = normals[i+2]!;
        if (axis) {
          if (x*axis.x + y*axis.y + z*axis.z < -.55) continue;
        } else if (compact) {
          // Independent of X and Y, so opposite sides share the same list.
          if (x === 0 && y === 0 && z > 0) continue;
        } else {
          // Every ray to the eye in this cone has the chosen X/Z signs.
          // Divide by |ray.x| and take the maximum over the two slopes.
          if (y === 0 && sx*x <= 0 && z >= 0 && (x !== 0 || z !== 0)) continue;
          if (sx*x + verticalSlope*Math.abs(y) + lateralSlope*Math.max(0,-z) < -.01) continue;
        }
        const index = i+level.start;
        candidates[n++] = src[index]!;
        candidates[n++] = src[index+1]!;
        candidates[n++] = src[index+2]!;
      }
      if (n > (axis ? .85 : .9)*level.count) continue;
      faces[j] = { start: size, count: n };
      size += n;
      chunks.push(candidates.slice(0,n));
    }
    level.faces = faces;
  }
  return {size,chunks};
}

/** All cuts use the local eye vector relative to the model sphere centre.
 * The side flip accounts for the reversed culling of the shadow pass. */
export function visibleFaces(level: FacedLevel, matrix: THREE.Matrix4, eye: THREE.Vector3,
  parallel: boolean, radius: number, side: THREE.Side, instanced = false): Range {
  if (!level.faces || side === THREE.DoubleSide) return level;
  const m = matrix.elements, w = parallel ? 0 : 1, flip = side === THREE.BackSide ? -1 : 1;
  const x = flip*(m[0]*eye.x + m[4]*eye.y + m[8]*eye.z + m[12]*w);
  const y = flip*(m[1]*eye.x + m[5]*eye.y + m[9]*eye.z + m[13]*w);
  const z = flip*(m[2]*eye.x + m[6]*eye.y + m[10]*eye.z + m[14]*w);
  const d2 = x*x + y*y + z*z;
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  let street: Range | undefined;
  if (!parallel) {
    // Each component can differ by at most the local sphere radius at
    // any vertex. Leave an additional angular margin at grazing angles.
    const pad = radius + .003*Math.sqrt(d2);
    if (level.count <= shortRange) {
      if (instanced) return z < -pad ? level.faces[axes.length] ?? level : level;
    } else if (z < -pad && ay + pad <= verticalSlope*(ax-pad) && az + pad <= lateralSlope*(ax-pad)) {
      street = level.faces[axes.length + (x<0 ? 1 : 0)];
    }
    if (d2 < 100*radius*radius) return street ?? level;
  }
  // Within .425 of a stored axis at ten radii, the unit eye direction
  // differs by at most another .10 at any vertex. The cut is at -.55.
  const threshold = .91*.91*d2;
  let i = -1;
  if (x*x > threshold) i = x < 0 ? 1 : 0;
  else if (y*y > threshold) i = y < 0 ? 3 : 2;
  else if (z*z > threshold) i = z < 0 ? 5 : 4;
  else if ((ax+ay+az)**2 > 3*threshold) i = 6+(x<0?1:0)+(y<0?2:0)+(z<0?4:0);
  const result = i < 0 ? level : level.faces[i] ?? level;
  return street && street.count < result.count ? street : result;
}
