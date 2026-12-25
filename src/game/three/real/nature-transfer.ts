import * as THREE from 'three';
import fields from './crown-light.json';

type Study = keyof typeof fields;
const cache = new Map<Study, Uint8Array>();

/**
 * Directional visibility measured inside the Blender trees. Each probe
 * stores a vector towards openings and the mean visibility over a sphere.
 * Trilinear interpolation happens once when the template is built. Copies
 * share its four-byte vertex stream, including across the three LODs.
 */
export function crownTransfer(geometry: THREE.BufferGeometry, kind: Study,
    across = 1, vertical = 1, lift = 0): THREE.BufferGeometry {
  const field = fields[kind];
  let grid = cache.get(kind);
  if (!grid) {
    grid = Uint8Array.from(atob(field.samples), c => c.charCodeAt(0));
    cache.set(kind, grid);
  }
  const n = field.across, layers = field.layers, step = n * n * 4;
  const p = geometry.getAttribute('position'), transfer = new Uint8Array(p.count * 4);
  const sx = (n-1) * .5 * across / field.radius;
  const sy = (layers-1) / (field.high - field.low);
  const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
  for (let i = 0; i < p.count; i++) {
    const x = clamp((n-1)*.5 + p.getX(i)*sx, 0, n-1);
    const z = clamp((n-1)*.5 + p.getZ(i)*sx, 0, n-1);
    const y = clamp((p.getY(i)*vertical + lift - field.low)*sy, 0, layers-1);
    // Clamp the cell, not the interpolation distance at the outer edge.
    const a = Math.min(n-2, Math.floor(x)), b = Math.min(n-2, Math.floor(z));
    const c = Math.min(layers-2, Math.floor(y));
    const u = x-a, v = z-b, h = y-c;
    const start = (a + b*n)*4 + step*c;
    for (let j = 0; j < 4; j++) {
      const lo = start+j, hi = lo + step;
      const back = lo + n*4, highBack = hi + n*4;
      const bottom = lerp(lerp(grid[lo]!,grid[lo+4]!,u), lerp(grid[back]!,grid[back+4]!,u),v);
      const top = lerp(lerp(grid[hi]!,grid[hi+4]!,u), lerp(grid[highBack]!,grid[highBack+4]!,u),v);
      transfer[i*4+j] = Math.round(lerp(bottom, top, h));
    }
  }
  geometry.setAttribute('natureTransfer', new THREE.BufferAttribute(transfer, 4, true));
  return geometry;
}
