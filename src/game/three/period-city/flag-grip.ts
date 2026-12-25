import { Vector3, type Color } from 'three';

// All dimensions in mm relative to the centre of the staff, Y up from
// ground level. Each section has a depth and a half-width across the nail.
type Section = [x: number, y: number, z: number, depth: number, width: number];
const thumb: Section[] = [
  [-8, 1470, -27, 8, 9], [-15, 1482, -19, 16, 17], [-24, 1497, -6, 16, 18],
  [-28, 1510, 12, 14, 14.6], [-24, 1517, 25, 11.5, 12.2], [-15, 1523, 32, 12.4, 12.3],
  [-5, 1528, 34, 9.1, 10.4], [5, 1532, 34, 9.5, 9.8], [11, 1535, 33, 4.3, 5],
];

function finger(height: number, size: number, slant: number, reach: number) {
  // The large knuckle is set into the palm. The first phalanx lies
  // along the side of the wood, the pad of the second touches the front.
  // The last curls back in. The little finger stops short of the others.
  // The middle pair project past the index and little knuckles. Narrow
  // the shafts between joints, with a flattened pad against the wood
  // and a fuller upper ridge on the outer side of each middle joint.
  const arch = height === 1500 || height === 1518 ? 1.4 : 0;
  const sections: Section[] = [
    [15, -2, -25, 8, 8], [25, 0, -13, 11.6, 11.8], [26 + arch, 1, 1, 9.2, 9.4],
    [21 + arch, 1, 14, 11.7, 10.7], [13, 0, 17, 8.8, 9.5], [0, 0, 7 + size * 10, 10, 10.1],
    [-10, -1, 15, 9.5, 8.8], [-17, -2, 10, 9.1, 9.1], [-19, -3, 0, 7.5, 8.1],
    [-18, -3, -9, 7.1, 7.6], [-16, -3, -14, 4.5, 5.1],
  ];
  for (const s of sections) {
    s[1] += height + slant * s[0] / 28;
    s[0] *= size;
    s[2] += reach * Math.max(0, -s[0] / 19);
    s[3] *= size;
    s[4] *= size;
  }
  return sections;
}

const digits = [finger(1484, .85, 3, 3), finger(1500, .94, 2, 1),
  finger(1518, 1, -1, -1), finger(1537, .98, -3, 0), thumb];

/** Build the closed hand once for the whole crowd. Bake the soft contact
 * between digits into the skin dye. Every ring goes through the same
 * shoulder, elbow and wrist rotations as the pole in both render passes. */
export function flagGrip(palm: number, skin: Color, stitch: (start: number, sides: number) => void,
  vertices: number[], colors: number[], surface: number[], pattern: number[]) {
  const tangent = new Vector3(), out = new Vector3(), across = new Vector3(), sample = new Vector3();
  const stations = [0, .108, .214, .33, .42, .533, .628, .692, .779, .918, 1];
  for (const path of digits) {
    const start = vertices.length / 3, oppose = path === thumb, sides = oppose ? 10 : 8;
    for (const [k, [x, y, z, depth, width]] of path.entries()) {
      // Use the true tangent through the bend. A stack of horizontal
      // rings shears the thumb flat as it passes over the index finger.
      const a = path[Math.max(0, k - 1)]!, b = path[Math.min(k + 1, path.length - 1)]!;
      tangent.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (oppose) across.set(1, -.78, -.2);
      else across.set(0, 1, 0);
      out.crossVectors(across, tangent).normalize();
      across.crossVectors(tangent, out);
      for (let i = 0; i < sides; i++) {
        const angle = i * Math.PI * 2 / sides, u = Math.sin(angle), v = Math.cos(angle);
        // Keep the soft contact patch at the staff. Away from it the
        // nail lies on a flatter, tapered surface with a rolled edge.
        const nail = oppose ? k === 7 : k === 8 || k === 9;
        const crown = nail && v > 0 ? .96 - .41 * u * u : v;
        const pinch = !oppose && (k === 4 || k === 6) ? .64 * Math.max(v, 0) : 0;
        sample.set(x, y, z).addScaledVector(across, width * u).addScaledVector(out, depth * crown - pinch);
        vertices.push(.318 + sample.x * .001, sample.y * .001, .25 + sample.z * .001);
        const light = (.79 + .21 * v) * (1 - (oppose ? .17 : .39) * u * u)
          * (nail && v > .5 ? 1.09 : 1);
        const joint = !oppose && (k === 3 || k === 7) ? Math.max(0, v) : 0;
        colors.push(skin.r * light * (1 + .065 * joint), skin.g * light * (1 - .04 * joint), skin.b * light * (1 - .085 * joint));
        surface.push(4, .67, 2, 19);
        // Longitudinal and transverse axes, then signed depth. Separate
        // the fingers and thumb from the palm's [-1,1] in the skin shader.
        const station = oppose ? k / 8 : stations[k]!;
        pattern.push(station, .5 + .5 * u, (oppose ? 6 : 3) + v);
      }
    }
    stitch(start, sides);
  }

  for (let i = palm * 3; i < vertices.length; i += 3) {
    const x = vertices[i]! * 1000 - 318, y = vertices[i + 1]! * 1000, z = vertices[i + 2]! * 1000 - 250;
    const group = pattern[i + 2]!;
    let gap = Math.hypot(x, z) - 7 + Math.max(0, 1468 - y);
    // The creases between the fingers are carried by their cross-sections.
    // Include the thumb's shadow on the fingers and both on the palm.
    for (const path of digits) {
      if (group > 1 && (group > 4.5) === (path === thumb)) continue;
      for (const [cx, cy, cz, r] of path) {
        gap = Math.min(gap, Math.hypot(x - cx, y - cy, z - cz) - r);
      }
    }
    const occlusion = Math.max(0, Math.min(1, 1 - gap / 20)) ** 2;
    colors[i] *= 1 - .56 * occlusion;
    colors[i + 1] *= 1 - .67 * occlusion;
    colors[i + 2] *= 1 - .7 * occlusion;
  }
}
