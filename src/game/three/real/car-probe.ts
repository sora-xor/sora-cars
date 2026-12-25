import * as THREE from 'three';
import { SKY_VIEW_TEXEL, SKY_VIEW_TEXELS, skyViewUniforms } from './light-skyview';

// Fit the two long sides of the street at the position that actually
// supplied the cube, not the (possibly several metres newer) car position.
// The sky-view map is already on the CPU. One lookup for the whole fleet
// replaces a second pair of texture reads on every paint and glass sample.
export class StreetPlanes {
  /** Cross-street unit axis (xz) and the distances to the + and - sides. */
  readonly walls = new THREE.Vector4(0, 0, 0, 0);
  /** Roof heights relative to the capture, then the two side coverages. */
  readonly roofs = new THREE.Vector4(0, 0, 0, 0);
  /** Road plane through the pavement below the capture in probe space. */
  readonly road = new THREE.Vector4(0, 1, 0, 1.1);

  update(origin?: THREE.Vector3) {
    this.walls.setScalar(0);
    this.roofs.setScalar(0);
    this.road.set(0, 1, 0, 1.1);
    const frame = skyViewUniforms.soraSkyFrame.value;
    if (!origin || frame.w <= 0) return;
    const map = skyViewUniforms.soraSkyMap.value.image.data;
    if (!map) return;
    const x = (origin.x - frame.x) / SKY_VIEW_TEXEL - .5;
    const z = (origin.z - frame.y) / SKY_VIEW_TEXEL - .5;
    const n = SKY_VIEW_TEXELS;
    if (x < 0 || z < 0 || x >= n - 1 || z >= n - 1) return;
    const read = THREE.DataUtils.fromHalfFloat;
    let ax = 0, az = 0, left = 0, right = 0, topL = 0, topR = 0, wL = 0, wR = 0, height = 0;
    for (let j = Math.floor(z); j <= z + 1; j++) for (let i = Math.floor(x); i <= x + 1; i++) {
      const cell = 4 * (j * n * 2 + i), axis = cell + n * 4;
      const dx = x - i, dz = z - j;
      const weight = (1 - Math.abs(dx)) * (1 - Math.abs(dz));
      const sx = read(map[axis]!), sz = read(map[axis + 1]!);
      // The axis length also tags the two sides for facade lighting.
      const distance = Math.sqrt(sx*sx + sz*sz) || 1;
      const nx = sx / distance, nz = sz / distance;
      ax += nx * weight; az += nz * weight;
      height += read(map[axis + 3]!) * weight;
      // Transfer both distances from this texel's centre to the probe
      // before filtering. An open side contributes no wall, even partway
      // through a street corner (the map's open sentinel is 1000 m).
      const along = (nx * dx + nz * dz) * SKY_VIEW_TEXEL;
      const r = read(map[cell]!) - along, l = read(map[cell + 1]!) + along;
      if (r > .25 && r < 48) {
        right += weight * r; topR += weight * read(map[cell + 2]!); wR += weight;
      }
      if (l > .25 && l < 48) {
        left += weight * l; topL += weight * read(map[cell + 3]!); wL += weight;
      }
    }
    const length = Math.hypot(ax, az);
    if (length < .5) return;
    this.walls.set(ax / length, az / length, wR ? right / wR : 0, wL ? left / wL : 0);
    this.roofs.set(wR ? topR / wR - origin.y : 0, wL ? topL / wL - origin.y : 0, wR, wL);
    // Take a long enough baseline to average the half-float elevations
    // on the mountainside. Reject another leg of a nearby hairpin.
    if (Math.min(x, z, n - x, n - z) < 4) return;
    const index = 4 * (Math.round(z) * n * 2 + Math.round(x) + n);
    const step = 4 * (Math.round(3 * this.walls.x) * 2 * n - Math.round(3 * this.walls.y));
    const run = read(map[index + step + 2]!) - read(map[index - step + 2]!);
    const rise = read(map[index + step + 3]!) - read(map[index - step + 3]!);
    const clearance = origin.y - height;
    if (run > 8 && run < 16 && Math.abs(rise) < .32 * run && clearance > .45 && clearance < 2) {
      this.road.set(this.walls.y * rise / run, 1, -this.walls.x * rise / run, clearance);
    }
  }
}

export const CAR_PROJECTION_GLSL = /* glsl */ `
  uniform vec4 soraStreetProbe, soraStreetWalls, soraStreetRoofs, soraStreetRoad;
  vec3 streetDirection(vec3 world, vec3 ray) {
    vec3 delta = world - soraStreetProbe.xyz;
    float reach = 1. - smoothstep(.36, .91, length(delta) / soraStreetProbe.w);
    float across = dot(ray.xz, soraStreetWalls.xy);
    float offset = dot(delta.xz, soraStreetWalls.xy);
    vec2 side = across > 0. ? soraStreetRoofs.xz : soraStreetRoofs.yw;
    float away = across > 0. ? soraStreetWalls.z - offset : soraStreetWalls.w + offset;
    // Project the ray onto the facade, then look up the hit from the
    // capture. Interpolate reciprocal depth as the ray clears a roof.
    float wall = abs(across) / max(away, .5);
    float covered = smoothstep(-.065,.065,(side.x-delta.y)*wall - ray.y)
      * side.y * smoothstep(.25,1.5,away);
    // Use the nearer of the road surface and the facade. A ray into
    // open sky never translates, even on an incline.
    float road = max(0., -dot(ray,soraStreetRoad.xyz)) / max(.24, dot(delta,soraStreetRoad.xyz) + soraStreetRoad.w);
    float parallax = max(road, wall * covered) * reach;
    vec3 dir = ray + delta * parallax;
    return dir * inversesqrt(max(.0001, dot(dir,dir)));
  }
`;
