import type * as THREE from 'three';
import { decodeModel } from './baked-model';

/** art/kaname/tailor.py. The 4,438-vertex jacket replaces 466 vertices
 * under the same three joints. Reserve only the difference plus a little
 * room for stitching. The complete cast still fits a 16-bit batch. */
export const SUPPORTER_RESERVE = { vertices: 4000, indices: 22656 } as const;

// Eight levels along each lapel in millimetres. Start both at the slider
// and follow the fitted zip tapes to the shoulder. The two sides fold
// out at slightly different heights, away from the shirt at the throat.
// Each level gives height, inner edge X/Z, outside X/Z, roll and drop.
const lapel = [
  [1303,  5, 121,  19, 123,  8,  2],
  [1314, 11, 119,  31, 117, 10,  4],
  [1334, 23, 110,  51, 106, 14,  9],
  [1368, 41,  94,  91,  85, 17, 16],
  [1393, 52,  87, 112,  68, 19, 19],
  [1415, 62,  74, 118,  45, 16, 17],
  [1429, 70,  55, 114,  19, 12, 16],
  [1434, 74,  32, 103,  -3,  9, 18],
] as const;

// Across the folded strip, around the return and back underneath.
// Store the distance from the turned edge and the seam on the flat
// pattern so the thread stays in place when the collar lifts.
const section = [[0,.12,.82], [.09,.67,1.12], [.39,1,.97], [.79,.76,.91],
  [1,.14,.69], [.88,-.6,.63], [.32,-1.24,.62], [.08,-.63,.55]] as const;

export function clubLapel(side: number, paint: THREE.Color, positions: number[], colours: number[],
  garments: number[], patterns: number[]) {
  const start = lapel[0][0], length = lapel[lapel.length - 1]![0] - start;
  for (const [y, x, z, edgeX, edgeZ, roll, drop] of lapel) {
    const spread = (y - 1303) / 126;
    for (let j = 0; j < section.length; j++) {
      // Reverse winding on the other half. Keep its facing outwards.
      const [u, depth, tone] = section[side > 0 ? j : (section.length - j) % section.length]!;
      const reach = spread * spread * side;
      const height = y + (4 * reach - drop) * u - 3 * side * spread + 3 * Math.sin(Math.PI * u) * spread;
      const px = x + u * (edgeX - x - 6 * reach);
      const pz = z + u * (edgeZ - z) + roll * depth;
      positions.push(side * px / 1000, height / 1000, pz / 1000);
      const light = tone * (.69 + .29 * spread);
      colours.push(light * paint.r, light * paint.g, light * paint.b);
      garments.push(0,.73,2,8);
      // The return at the shoulder extends above the fitted 126 mm roll.
      patterns.push(u, 1 - (y - start) / length, depth * .8);
    }
  }
}

export async function loadJacket(signal: AbortSignal) {
  const response = await fetch(import.meta.env.BASE_URL + 'assets/models/kaname/supporter.glb', { signal });
  if (!response.ok) throw new Error('supporter.glb: ' + response.status);
  return decodeModel(await response.arrayBuffer());
}

/** GLB stores the original tailoring pattern on each vertex. Keep the
 * same sleeve pivots, team colours and seam placement through the wave. */
export function sewJacket(model: THREE.BufferGeometry, positions: number[], indices: number[],
  colours: number[], garments: number[], patterns: number[]) {
  const start = positions.length / 3;
  const { position, color, _finish: thread, _surface: cut } = model.attributes;
  const triangles = model.index;
  if (!position || !color || !thread || !cut || !triangles ||
    [color, thread, cut].some(a => a.count !== position.count || a.itemSize < 3)) throw new Error('Incomplete supporter pattern');
  for (let i = 0; i < position.count; i++) {
    positions.push(position.getX(i), position.getY(i), position.getZ(i));
    colours.push(color.getX(i), color.getY(i), color.getZ(i));
    garments.push(thread.getX(i), thread.getZ(i), 2, thread.getY(i));
    patterns.push(cut.getX(i), cut.getY(i), cut.getZ(i));
  }
  for (let i = 0; i < triangles.count; i++) indices.push(start + triangles.getX(i));
}
