import { MathUtils, type InstancedMesh } from 'three';
import { SPRITE_LAYOUT } from './street-sprites';

/** Make a little room on a shared pavement. The card, contact shadow and close
 * model all read the same position. Use the unaltered paths for every pair so
 * the result is independent of the last frame and the station cache. */
export class PavementPassing {
  private readonly paths;
  constructor(capacity: number) {
    this.paths = Array.from({ length: capacity }, () => ({
      nx: 0, nz: 0, edge: 0, min: 0, max: 0, direction: 0, phase: 0, obstacle: false, shift: 0,
    }));
  }

  record(i: number, nx: number, nz: number, edge: number, inner: number, outer: number,
    layout: number, walking: boolean, yaw: number, phase: number) {
    const p = this.paths[i]!;
    p.nx = nx; p.nz = nz; p.edge = edge; p.phase = phase;
    p.obstacle = layout !== SPRITE_LAYOUT.cat && layout !== SPRITE_LAYOUT.deer;
    p.min = Math.min(0, inner - edge);
    p.max = Math.max(0, outer - edge);
    p.direction = walking && layout === SPRITE_LAYOUT.walker && edge <= outer
      ? Math.sign(nx * Math.cos(yaw) - nz * Math.sin(yaw)) : 0;
  }

  update(cards: InstancedMesh, shadows: InstancedMesh) {
    const base = cards.instanceMatrix.array, shade = shadows.instanceMatrix.array;
    for (let i = 0; i < cards.count; i++) {
      const p = this.paths[i]!;
      if (!p.direction) continue;
      const k = 16 * i + 12, x = base[k]!, z = base[k + 2]!;
      let inward = 0, outward = 0;
      for (let j = 0; j < cards.count; j++) {
        if (j === i) continue;
        const l = 16 * j + 12, dx = base[l]! - x, dz = base[l + 2]! - z;
        if (Math.abs(dx) > 2.4 || Math.abs(dz) > 2.4) continue;
        const q = this.paths[j]!;
        if (!q.obstacle || p.nx * q.nx + p.nz * q.nz < .9) continue;
        const across = dx * p.nx + dz * p.nz;
        if (Math.abs(across) >= .65) continue;
        const along = Math.abs(dz * p.nx - dx * p.nz);
        const approach = 1 - MathUtils.smoothstep(along, .48, q.direction === -p.direction ? 2.25 : 1.65);
        // Companions keep their order. On coincident paths pick a consistent
        // side by travel direction, then by the original stride phase.
        const side = !q.direction ? (q.edge > 1.25 ? -1 : 1)
          : Math.abs(p.edge - q.edge) > .075 ? Math.sign(p.edge - q.edge)
          : p.direction !== q.direction ? p.direction : Math.sign(p.phase - q.phase);
        const need = .65 + side * across;
        const room = side > 0 ? -q.min : q.max;
        const share = q.direction ? Math.max(.5 * need, need - room) : need;
        const delta = approach * side * share;
        inward = Math.min(inward, delta);
        outward = Math.max(outward, delta);
      }
      p.shift = MathUtils.clamp(inward + outward, p.min, p.max);
    }
    for (let i = 0; i < cards.count; i++) {
      const p = this.paths[i]!;
      if (!p.direction || !p.shift) continue;
      const k = 16 * i + 12;
      shade[k] = base[k] = base[k]! + p.nx * p.shift;
      shade[k + 2] = base[k + 2] = base[k + 2]! + p.nz * p.shift;
    }
  }
}
