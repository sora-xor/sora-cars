import * as THREE from 'three';

// Sugi boards are protected by the rail or eave above them. Project the
// actual fitting into the path of slanting rain from the street (-Z).
// One small scratch depth map serves all the fittings at load time.
const side = 128, depth = new Float32Array(side * side);
const slant = .32;

/** Two bytes, shared by every instance and every detail level. The first
 * identifies a solid piece of stock across its UV and normal seams. The
 * second records its exposure. Leave the Blender AO and dyes intact. */
export function fitJoineryWeather(g: THREE.BufferGeometry) {
  const { position, normal, _finish: finish } = g.attributes;
  const n = position!.count;
  const field = new Uint8Array(2 * n);
  g.setAttribute('joineryWeather', new THREE.BufferAttribute(field, 2, true));
  if (!finish || !normal || !n) return;

  // Reconnect only the analysis mesh. A hard edge can have a different
  // vertex for each side even on the same narrow rail.
  const parent = new Int32Array(n).fill(-1), corners = new Map<number, number>();
  const root = (i: number) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  for (let i = 0; i < n; ++i) {
    const metal = Math.abs(finish.getX(i)), rough = Math.abs(finish.getY(i)), emit = finish.getZ(i);
    const timber = metal < .103 && rough > .41 && rough < .65 && emit < .12;
    const clay = metal > .24 && metal < .36 && rough < .421 && emit < .09;
    if (!timber && !clay) continue;
    // 17 bits per coordinate at 1/4 mm, in the original fitting frame.
    const x = Math.round(position!.getX(i) * 4000), y = Math.round(position!.getY(i) * 4000);
    const z = Math.round(position!.getZ(i) * 4000);
    const key = ((x * 131072 + y) * 131072 + z) * 2 + Number(clay);
    const prior = corners.get(key);
    parent[i] = prior ?? i;
    if (prior === undefined) corners.set(key, i);
  }
  if (!corners.size) return;
  const join = (a: number, b: number) => {
    if (parent[a]! < 0 || parent[b]! < 0) return;
    a = root(a); b = root(b);
    if (a !== b) parent[Math.max(a,b)] = Math.min(a,b);
  };

  if (!g.boundingBox) g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const base = min.z + slant * min.y;
  const scale = (side - 4) / Math.max(1.6, max.x - min.x, max.z + slant * max.y - base);
  const u = (i: number) => 2 + (position!.getX(i) - min.x) * scale;
  const v = (i: number) => 2 + (position!.getZ(i) + slant * position!.getY(i) - base) * scale;
  depth.fill(-Infinity);
  const indices = g.index?.array;
  for (let t = 0, end = indices?.length ?? n; t < end; t += 3) {
    const a = indices?.[t] ?? t, b = indices?.[t+1] ?? t+1, c = indices?.[t+2] ?? t+2;
    join(a,b); join(b,c);
    // Rasterize every material. A bronze cap protects the timber too.
    const x = u(a), y = v(a), bx = u(b), by = v(b), cx = u(c), cy = v(c);
    const x0 = Math.ceil(Math.min(x,bx,cx)), x1 = Math.floor(Math.max(x,bx,cx));
    const y0 = Math.ceil(Math.min(y,by,cy)), y1 = Math.floor(Math.max(y,by,cy));
    if (x1 < x0 || y1 < y0) continue;
    const dx = bx-x, dy = by-y, ex = cx-x, ey = cy-y, det = dx*ey - dy*ex;
    if (Math.abs(det) < 1e-6) continue;
    const h = position!.getY(a), dh = position!.getY(b)-h, eh = position!.getY(c)-h;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const s = ((i-x)*ey - (j-y)*ex) / det, r = ((j-y)*dx - (i-x)*dy) / det;
      if (s < 0 || r < 0 || s+r > 1) continue;
      const pixel = j*side+i;
      depth[pixel] = Math.max(depth[pixel]!, h+s*dh+r*eh);
    }
  }
  for (let i = 0; i < n; ++i) {
    if (parent[i]! < 0) continue;
    const piece = root(i);
    if (piece === i) {
      // Stable even if the renderer submits a different subset of faces.
      const hash = Math.imul(Math.round(position!.getX(i)*1000), 73856093)
        ^ Math.imul(Math.round(position!.getY(i)*1000), 19349663)
        ^ Math.imul(Math.round(position!.getZ(i)*1000), 83492791);
      field[2*i] = (hash ^ (hash >>> 15)) & 255;
    } else field[2*i] = field[2*piece]!;
    // Sample just outside the surface. Allow the slope of its own face,
    // and soften the protection at an overhang across four depth samples.
    const x = Math.floor(u(i) + .88 * normal.getX(i));
    const y = Math.floor(v(i) + .88 * normal.getZ(i));
    const h = position!.getY(i) + .028, k = x + y*side;
    const open = Number(depth[k]! < h) + Number(depth[k+1]! < h)
      + Number(depth[k+side]! < h) + Number(depth[k+side+1]! < h);
    const facing = THREE.MathUtils.clamp(.42 + .62 * normal.getY(i) - .24 * normal.getZ(i), 0, 1);
    field[2*i+1] = Math.round(255 * facing * (.12 + .22 * open));
  }
}
