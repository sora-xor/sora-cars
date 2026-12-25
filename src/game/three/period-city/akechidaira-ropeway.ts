import { BufferGeometry, Float32BufferAttribute, Group, MathUtils, Mesh, Vector3, type Material } from 'three';
import { AKECHIDAIRA_RIDGE } from './akechidaira-ridge';
import { CityMeshBuilder, type CityMaterialKey, type Vec3 } from './geometry';
import { FLORA_KIND, floraMeshes, floraTreeMeshes } from './flora';
import { seeded, type PeriodCityLayout } from './layout';
import { clearRoadFlora } from './planting';

/** The old reversible ropeway, before the later redevelopment. Distances
 * and heights in metres. See world/research/routes/irohazaka-1986.md. */
const RISE = 86, SAG = 7.5, GAUGE = 4.6, HANGER = 4.15, BOARDING = 1.45;
// In the landscape illustration the observation spur is a low foreground
// ridge below Nantai. Foreshorten only the rise of the scenery, retaining
// full-size cabins, buildings and boarding heights at their mapped sites.
export const PANORAMA_RISE_SCALE = .235;
const cableHeight = (t: number, scale: number) => BOARDING + HANGER + scale * (RISE * t - 4 * SAG * t * (1 - t));

/** Three minutes between stations, slowing to a stop at each platform. The
 * second car is on the other end of the same haul rope. A phase offset puts
 * the pair in view even with the reduced-motion clock stopped at zero. */
export function shuttlePosition(seconds: number): number {
  const travel = 180, half = travel + 30, ramp = 12;
  const clock = ((seconds + 62) % (2 * half) + 2 * half) % (2 * half);
  const t = Math.min(clock % half, travel);
  const ease = (s: number) => s * s / (2 * ramp);
  const p = (t < ramp ? ease(t) : t > travel - ramp ? travel - ramp - ease(travel - t) : t - ramp / 2) / (travel - ramp);
  return clock < half ? p : 1 - p;
}

/** The game's shared switchback terrain extends only 130 m from the road.
 * Supply the missing spur under the observation deck, blending the foot of
 * the hill below that mesh well before reaching any road or parking bay. */
function ridge(b: CityMeshBuilder, layout: PeriodCityLayout, span: number, surface: Material, scale: number): Mesh {
  const random = seeded(1950), autumn = layout.street.autumn;
  const heights = AKECHIDAIRA_RIDGE, subdivisions = 3;
  const rows = (heights.length - 1) * subdivisions, cols = (heights[0]!.length - 1) * subdivisions;
  const positions: number[] = [], colors: number[] = [], uvs: number[] = [], blends: number[] = [], canopy: number[] = [], indices: number[] = [];
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  // Interpolate between the elevation samples. The denser grid softens
  // changes in the grade and lets the new ground meet the roadside slope.
  const nearby = layout.course.poses.filter(p => p.p >= layout.course.length - 1100);
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
    const u = i / subdivisions, v = j / subdivisions, x = u * 20 - 160, z = v * 20 + 80;
    const a = Math.min(Math.floor(u), heights.length - 2), c = Math.min(Math.floor(v), heights[0]!.length - 2);
    const along = (row: readonly number[]) => lerp(row[c]!, row[c + 1]!, v - c);
    const height = lerp(along(heights[a]!), along(heights[a + 1]!), u - a);
    const point = b.world(new Vector3(x, 0, z));
    let margin = 70, toe = -6;
    for (const road of nearby) {
      if (Math.abs(road.x - point.x) > 85 || Math.abs(road.z - point.z) > 85) continue;
      const distance = Math.hypot(road.x - point.x, road.z - point.z) - road.width;
      margin = Math.min(margin, distance);
      // The road falls away to the south. A fixed skirt 6 m below the
      // station used to come up through both lanes at the last hairpin.
      toe = Math.min(toe, road.y - point.y - 2 + Math.max(0, distance - 12));
    }
    const edge = Math.min(i, j, rows - i, cols - j);
    const blend = Math.max(0, Math.min(1, (margin - 17) / 53, edge / 10));
    const across = x + 12 * (1 - Math.min(z / span, 1));
    const trim = Math.abs(across) <= 12 && z <= span + 10 ? cableHeight(z / span, scale) - HANGER - 4 : Infinity;
    const shoulder = MathUtils.smoothstep(Math.max(z - span, x), 15, 83);
    const rock = Math.min(trim, height * (height < 0 ? 1 : scale * (1 - (1 - scale) * shoulder)) + (random() - .5) * 2.4);
    const y = lerp(toe, rock, blend);
    positions.push(point.x - b.originX, point.y + y, point.z - b.originZ);
    uvs.push((x * .93 + z * .36) / 15, (z * .93 - x * .36) / 15);
    const shade = .73 + random() * .24;
    colors.push(shade, shade, shade * .95);
    blends.push(.25 + random() * .35, .12 + random() * .76);
    canopy.push(Math.abs(x) <= 9 && z < span + 19 ? 0 : .95);
    if (i && j) {
      const k = i * (cols + 1) + j, prev = k - cols - 1;
      indices.push(prev - 1, prev, k - 1, k - 1, prev, k);
    }
    // Draw the crowns with the medium distance models. Keep the clear cut
    // as narrow as the tracks at the top. No roots hang off the steep faces.
    if (y < .5 || Math.abs(across) < 10 && z < span + 19 || random() < .35) continue;
    const r = random(), conifer = r < .11;
    const kind = conifer ? FLORA_KIND.cedar : autumn && r < .59 ? FLORA_KIND.beech : FLORA_KIND.maple;
    const colour: Vec3 = conifer ? [.05, .1, .06] : autumn ? [.82, .1 + .37 * random(), .06] : [.2, .42, .09];
    b.plant(kind, x, y - 1, z, random() * 6.28, ((conifer ? .48 : 1.05) + random() * .48) * Math.sqrt(scale), ...colour, Math.floor(random() * 10000));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('terrainBlend', new Float32BufferAttribute(blends, 2));
  geometry.setAttribute('terrainCanopy', new Float32BufferAttribute(canopy, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const hill = new Mesh(geometry, surface);
  hill.name = 'Akechidaira observation ridge';
  hill.receiveShadow = true;
  return hill;
}

function observationStation(b: CityMeshBuilder, span: number, scale: number): void {
  const floor = RISE * scale + BOARDING;
  b.tint('#706962').box('stone', -10, 10, floor - 29, floor, span - 5, span + 9);
  b.tint('#d3c6ab').box('wall', -9.6, 9.6, floor, floor + 7.3, span + 2, span + 9);
  for (const side of [-1, 1]) {
    b.tint('#bfb6a6').box('wall', side * 6.95 - 2.65, side * 6.95 + 2.65, floor, floor + 7.3, span - 5, span + 2);
    b.tint('#4a4140').front('wall', side * 2.25 - 2.15, side * 2.25 + 2.15, floor, floor + 4.6, span + 1.96);
  }
  b.tint('#d3c6ab').box('wall', -4.32, 4.32, floor + 4.64, floor + 7.3, span - 5, span + 2);
  for (let n = -5; n <= 5; n++) b.tint('#514947').front('glass', n * 1.6 - .71, n * 1.6 + .71, floor + 5.22, floor + 6.92, span - 5.04);
  if (scale < 1) {
    // The observation gallery, seen broadside from the final switchback.
    b.tint('#6e3232').box('metal', 9.6, 10.3, floor + 4.48, floor + 4.72, span - 5.28, span + 9.28);
    for (let n = 0; n < 9; n++) {
      const z = span - 4.68 + n * 1.51;
      b.colour.setRGB(1.8, .75 + .22 * (n % 3), .16);
      b.side('lamp', 9.63, z, z + 1.27, floor + 5.04, floor + 6.89, 1);
      b.tint('#432c33').side('metal', 9.68, z, z + 1.27, floor + 6.21, floor + 6.31, 1);
    }
    b.tint('#413943').box('metal', 9.71, 10.27, floor + 7.1, floor + 7.41, span - 5.39, span + 9.39);
  }
  b.tint('#984b37').box('metal', -10, 10, floor + 7.3, floor + 7.7, span - 5.45, span + 9.4);
  b.tint('#56514e');
  for (let x = -9; x <= 9; x += 2) b.box('metal', x - .07, x + .07, floor + 7.7, floor + 8.86, span - 5.24, span - 5.1);
  b.box('metal', -9.1, 9.1, floor + 8.74, floor + 8.86, span - 5.24, span - 5.1);
}

/** Small steel cabins with framed windows and a cream band. The paint is
 * an estimate. The preserved car predates the modern advertising wraps. */
function cabin(materials: Record<CityMaterialKey, Material>): Group {
  const b = new CityMeshBuilder(0, 0), group = new Group();
  b.tint('#413938').box('metal', -.16, .16, -.18, .13, -.69, .69);
  b.box('metal', -.085, .085, -1.74, 0, -.1, .1);
  b.tint('#b83d28').box('metal', -1.07, 1.07, -HANGER, -3.28, -1.32, 1.32, '');
  b.tint('#eadbb9').box('metal', -1.08, 1.08, -3.28, -3.08, -1.33, 1.33);
  b.box('metal', -1.13, 1.13, -1.99, -1.73, -1.38, 1.38);
  b.tint('#27393d').box('glass', -1.04, 1.04, -3.08, -1.99, -1.29, 1.29);
  for (const side of [-1, 1]) for (const z of [-1.26, -.42, .42, 1.26]) {
    b.tint('#efdec1').box('metal', 1.04 * side - .05, 1.04 * side + .05, -3.08, -1.99, z - .05, z + .05);
  }
  for (const [key, geometry] of b.finish()) group.add(new Mesh(geometry, materials[key]));
  group.name = 'Akechidaira ropeway cabin';
  return group;
}

/** Built once in the finish chunk. Cables and cabins share the same sampled
 * path, with no intermediate pylons. Distances along the run are horizontal. */
export function buildRopeway(b: CityMeshBuilder, layout: PeriodCityLayout, group: Group,
  materials: Record<CityMaterialKey, Material>, surface: Material, panorama = false): ((time: number) => void) | undefined {
  const { akechidaira: base, akechidairaSummit: top } = layout.street;
  if (!base || !top) return;
  const end = layout.course.poses.at(-1)!;
  const yaw = Math.atan2(top.x - base.x, top.z - base.z), span = Math.hypot(top.x - base.x, top.z - base.z);
  b.frame(base.x, end.y, base.z, yaw);
  const trees = new CityMeshBuilder(b.originX, b.originZ);
  trees.frame(base.x, end.y, base.z, yaw);
  const scale = panorama ? PANORAMA_RISE_SCALE : 1;
  const hill = ridge(trees, layout, span, surface, scale);
  hill.geometry.addEventListener('dispose', () => surface.dispose());
  group.add(hill);
  b.triangles += hill.geometry.index!.count / 3;
  clearRoadFlora(layout.course, trees);
  for (const mesh of [...floraMeshes(trees.flora), ...floraTreeMeshes(trees.flora, 1, false, trees)]) group.add(mesh);
  observationStation(b, span, scale);
  // The boarding bay is on the north side of the old rest house.
  const start = 19, offset = -12;
  b.tint('#e1d5b7').box('wall', offset - 4.3, offset + 4.3, -.5, BOARDING, start - 3, start + 3.4);
  b.tint('#6c5043').box('metal', offset - 4.45, offset + 4.45, 6.74, 7.12, start - 4, start + 3.4);
  for (const x of [offset - 4, offset, offset + 4]) b.box('metal', x - .15, x + .15, BOARDING, 6.74, start + 2.78, start + 3.1);
  const point = (side: number, t: number) => {
    const x = offset * (1 - t) + side * GAUGE / 2, z = start + (span - start) * t;
    return b.world(new Vector3(x, cableHeight(t, scale), z)).sub(new Vector3(b.originX, 0, b.originZ));
  };
  const steps = 32;
  const cars = [-1, 1].map(side => {
    const path = Array.from({ length: steps + 1 }, (_, i) => point(side, i / steps));
    for (let i = 0; i < steps; i++) b.wires.push(...path[i]!.toArray(), ...path[i + 1]!.toArray());
    const car = cabin(materials);
    car.rotation.y = yaw + Math.atan2(-offset, span - start);
    group.add(car);
    return (t: number) => {
      const u = steps * t, i = Math.min(steps - 1, Math.floor(u));
      car.position.lerpVectors(path[i]!, path[i + 1]!, u - i);
    };
  });
  b.frame(0, 0, 0, 0);
  return seconds => {
    const t = shuttlePosition(seconds);
    cars[0]!(t);
    cars[1]!(1 - t);
  };
}
