import * as THREE from 'three';
import { createGroundHeightSampler } from '../ground-sampler';

/** Two edges at eight stations. One metre spacing on nearby cars, up to
 * four metres at the far limit of the headlight reflections. */
export const STREAK_ROWS = 8;
const STRIDE = 2 * STREAK_ROWS;
const LIFT = .014;

/** Fit the lamp's straight line of sight onto the rendered asphalt.
 * Never follow the centreline around a corner. The ray leaves the road
 * at the inside kerb, even if it would hit another leg of the hairpin. */
export class StreakRoad {
  private height?: ReturnType<typeof createGroundHeightSampler>;
  private readonly offsets: THREE.InstancedInterleavedBuffer;

  constructor(geometry: THREE.BufferGeometry, capacity: number) {
    this.offsets = new THREE.InstancedInterleavedBuffer(new Float32Array(capacity * STRIDE), STRIDE);
    this.offsets.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < STRIDE / 4; i++) {
      geometry.setAttribute('streakRoad' + i, new THREE.InterleavedBufferAttribute(this.offsets, 4, i * 4));
    }
  }

  setSurface(road: THREE.Mesh): void {
    this.height = createGroundHeightSampler(road);
  }

  /** Return the fractional row at the verge. One shared buffer, no allocations
   * or scene queries inside the per-frame loop. */
  fit(index: number, matrix: THREE.Matrix4, width: number, length: number): number {
    if (!this.height) return STREAK_ROWS;
    const a = this.offsets.array, m = matrix.elements;
    const base = index * STRIDE;
    const dx = .5 * width * m[0], dy = .5 * width * m[1], dz = .5 * width * m[2];
    const step = length / (STREAK_ROWS - 1);
    const limit = .16 + .24 * step;
    let last = 0;
    for (let row = 0; row < STREAK_ROWS; ++row) {
      const z = -row * step, at = base + row * 2;
      const x0 = m[12] + z * m[8], y0 = m[13] + z * m[9], z0 = m[14] + z * m[10];
      const y = y0 + last;
      const left = this.height(x0 - dx, z0 - dz, y - dy);
      const right = this.height(x0 + dx, z0 + dz, y + dy);
      // Reject a discontinuous jump to a flyover. Allow a change of
      // grade between samples and some clearance for the road crown.
      const l = left !== null && Math.abs(left - y + dy) < limit ? left + LIFT - y0 + dy : null;
      const r = right !== null && Math.abs(right - y - dy) < limit ? right + LIFT - y0 - dy : null;
      if (l === null && r === null) {
        a.fill(last, at, base + STRIDE);
        if (row === 0) return 0;
        // Resolve the last covered section so its highlight fades as the
        // ray sweeps over a kerb, instead of dropping a whole row at once.
        let lo = 0, hi = 1;
        for (let i = 0; i < 4; i++) {
          const mid = (lo + hi) * .5, back = (1 - mid) * step;
          const x = x0 + back * m[8], z = z0 + back * m[10], hint = y + back * m[9];
          const aY = this.height(x - dx, z - dz, hint - dy);
          const bY = this.height(x + dx, z + dz, hint + dy);
          if ((aY !== null && Math.abs(aY - hint + dy) < limit) ||
              (bY !== null && Math.abs(bY - hint - dy) < limit)) lo = mid;
          else hi = mid;
        }
        return row - 1 + (lo + hi) * .5;
      }
      // Carry the crossfall out to a partly covered edge. The actual
      // gloss beneath each fragment still masks stone, kerb and tyre.
      a[at] = l ?? r!;
      a[at + 1] = r ?? l!;
      last = .5 * (a[at]! + a[at + 1]!);
    }
    return STREAK_ROWS;
  }

  upload(): void { this.offsets.needsUpdate = true; }
}

export const STREAK_ROAD_VERTEX = /* glsl */ `
attribute vec4 streakRoad0, streakRoad1, streakRoad2, streakRoad3;
float streakLift(float row, float edge) {
  vec4 pair = row < 4. ? (row < 2. ? streakRoad0 : streakRoad1) : (row < 6. ? streakRoad2 : streakRoad3);
  vec2 heights = mod(row, 2.) < .5 ? pair.xy : pair.zw;
  return mix(heights.x, heights.y, edge);
}
`;
