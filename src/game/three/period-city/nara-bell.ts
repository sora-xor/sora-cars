import type { CityMaterialKey, CityMeshBuilder, Vec3 } from './geometry';

const Z = 6, X = -.63;
const sides = [-1, 1] as const;
const shade = '#382126', cedar = '#8e432d', red = '#ad4c2c', grain = '#dfaa6f';
const iron = '#413637', copper = '#664b2f', brass = '#d3984c', tile = '#434550';

// A round member between two bearings, including the splayed pillars, the
// suspension loop and the diagonal ropes holding the horizontal striker.
function rod(b: CityMeshBuilder, key: CityMaterialKey, a: Vec3, c: Vec3, r: number, n: number, cap?: string): void {
  const dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2];
  const len = Math.hypot(dx, dy, dz), flat = Math.hypot(dx, dz);
  const x = dx / len, y = dy / len, z = dz / len;
  const u = flat ? dz / flat : 1, v = flat ? -dx / flat : 0;
  const normal = (i: number): Vec3 => {
    const angle = i * 2 * Math.PI / n, s = Math.sin(angle), t = Math.cos(angle);
    return [u * t + y * v * s, (z * u - x * v) * s, v * t - y * u * s];
  };
  const rim = (p: Vec3, i: number): Vec3 => {
    const d = normal(i);
    return [p[0] + r * d[0], p[1] + r * d[1], p[2] + r * d[2]];
  };
  for (let i = 0; i < n; i++) {
    b.face(key, [rim(a, i), rim(c, i), rim(c, i + 1), rim(a, i + 1)], normal(i + .5));
  }
  if (cap) {
    b.tint(cap);
    for (let i = 0; i < n; i++) {
      b.face(key, [a, rim(a, i), rim(a, i + 1)], [-x, -y, -z]);
      b.face(key, [c, rim(c, i), rim(c, i + 1)], [x, y, z]);
    }
  }
}

function bonsho(b: CityMeshBuilder): void {
  const count = 16, step = 2 * Math.PI / count;
  const p = (i: number, r: number, y: number): Vec3 => [X + r * Math.sin(i * step), y, Z - r * Math.cos(i * step)];
  // Follow the casting from inside the hollow mouth, around the sound bow
  // and up to the crown. The raised bands have polished bronze edges.
  const profile: [number, number, string][] = [
    [1.13, 4.47, shade], [1.31, 1.63, '#241e22'], [1.49, 1.63, copper],
    [1.49, 1.77, '#a77c46'], [1.37, 1.89, '#635334'], [1.32, 2.08, '#496053'],
    [1.32, 2.23, '#9d7543'], [1.23, 3.46, '#547568'], [1.25, 3.54, '#b48445'],
    [1.17, 3.63, '#4a5141'], [1.13, 4.55, '#426357'], [1.16, 4.65, '#a27846'],
    [1.03, 4.83, '#517564'], [.47, 5.1, '#486053'],
  ];
  for (let j = 1; j < profile.length; j++) {
    const [r, y] = profile[j - 1]!, [r1, y1, tint] = profile[j]!;
    const slope = Math.atan2((r - r1) * Math.cos(step / 2), y1 - y);
    b.tint(tint);
    for (let i = 0; i < count; i++) {
      const a = (i + .5) * step;
      b.face('metal', [p(i, r, y), p(i + 1, r, y), p(i + 1, r1, y1), p(i, r1, y1)],
        [Math.sin(a) * Math.cos(slope), Math.sin(slope), -Math.cos(a) * Math.cos(slope)]);
    }
  }
  // Rows of raised bosses, a pair of dark ribs on each quarter and a
  // flower-shaped striking panel aligned with the suspended log.
  for (let i = 0; i < count; i++) {
    b.tint('#221c20').face('metal', [p(i, 1.13, 4.47), p(i + 1, 1.13, 4.47), [X, 4.47, Z]], [0, -1, 0]);
    const a = (i + .5) * step, out: Vec3 = [Math.sin(a), 0, -Math.cos(a)];
    for (const y of [3.81, 4.08, 4.35]) {
      const radius = 1.15 - .042 * (y - 3.63);
      const studs = [p(i + .32, radius, y), p(i + .5, radius, y + .087),
        p(i + .68, radius, y), p(i + .5, radius, y - .087)];
      for (let j = 0; j < 4; j++) {
        b.tint(j < 2 ? '#b99759' : copper).face('metal',
          [studs[j]!, studs[(j + 1) % 4]!, p(i + .5, radius + .102, y)], out);
      }
    }
  }
  for (let i = 0; i < count; i += 4) {
    const out: Vec3 = [Math.sin(i * step), 0, -Math.cos(i * step)];
    for (const s of sides) {
      const u = i + .97 * s;
      b.tint('#806540').face('metal', [p(u - .058, 1.335, 2.19), p(u + .058, 1.335, 2.19),
        p(u + .058, 1.234, 3.48), p(u - .058, 1.234, 3.48)], out);
    }
    b.tint(copper);
    rod(b, 'metal', p(i, 1.18, 2.76), p(i, 1.34, 2.76), .336, 10, '#bc9558');
    b.tint('#6f562e');
    rod(b, 'metal', p(i, 1.34, 2.76), p(i, 1.385, 2.76), .209, 8, '#947341');
    const petal = (a: number, r: number): Vec3 => [X + 1.391 * out[0] - out[2] * r * Math.cos(a),
      2.76 + r * Math.sin(a), Z + 1.391 * out[2] + out[0] * r * Math.cos(a)];
    b.tint('#edbc68');
    for (let k = 0; k < 8; k++) {
      const angle = k * Math.PI / 4;
      b.face('metal', [petal(angle, .019), petal(angle - .35, .098),
        petal(angle, .191), petal(angle + .35, .098)], out);
    }
  }
  b.tint(copper).cylinder('metal', X, 5.08, Z, .49, .14, 12);
  const loop = (i: number): Vec3 => [X + .41 * Math.cos(i * Math.PI / 6), 5.16 + .62 * Math.sin(i * Math.PI / 6), Z];
  for (let i = 0; i < 6; i++) rod(b, 'metal', loop(i), loop(i + 1), .12, 6);
  b.tint(iron).box('metal', X - .13, X + .13, 5.52, 5.99, Z - .39, Z + .39, '');

  b.tint('#673726');
  rod(b, 'wall', [.93, 2.76, Z], [4.29, 2.76, Z], .215, 10, '#c08755');
  for (const x of [1.48, 3.67]) {
    b.tint('#b48a58');
    rod(b, 'wall', [x - .116, 2.76, Z], [x + .116, 2.76, Z], .252, 10);
    for (const s of sides) {
      rod(b, 'wall', [x, 2.76, Z + s * .215], [x - .14, 5.99, Z + s * .41], .041, 5);
    }
  }
  // A loop of hemp for drawing the striker back from the sound bow.
  for (const side of sides) {
    const middle: Vec3 = [4.09 + .14 * side, 1.76, Z - .31];
    rod(b, 'wall', [4.09 + .06 * side, 2.62, Z - .097], middle, .036, 5);
    rod(b, 'wall', middle, [4.09, 1.57, Z - .33], .036, 5);
  }
}

function foundation(b: CityMeshBuilder): void {
  b.tint('#74635d').box('stone', -4.71, 4.71, -.65, -.21, .98, 11.02);
  b.tint('#afa18f').box('stone', -4.84, 4.84, -.21, -.07, .86, 11.14, '');
  b.tint('#84503a').box('wall', -4.74, 4.74, -.07, .03, .96, 11.04);
  // Leave a break in the rails facing the footpath.
  for (const s of sides) {
    const x = s * 4.43;
    for (const height of [.29, .97]) {
      const h = height + .146;
      b.tint(height > .3 ? red : cedar).box('wall', x - .085, x + .085, height, h, 1.24, 10.76, '');
      b.box('wall', Math.min(x, s * 1.64), Math.max(x, s * 1.64), height, h, 1.155, 1.325, '');
      if (s > 0) b.box('wall', -4.43, 4.43, height, h, 10.675, 10.845, '');
    }
    for (const z of [1.24, 2.83, 4.42, 6, 7.58, 9.17, 10.76]) {
      b.tint(cedar).box('wall', x - .096, x + .096, 0, 1.02, z - .096, z + .096, 'bt');
    }
    for (const u of [1.64, 3.05]) {
      for (const z of [1.24, 10.76]) b.tint(cedar).box('wall', s * u - .12, s * u + .12, 0, 1.22, z - .12, z + .12);
      b.tint(copper).cylinder('metal', s * u, 1.21, 1.24, .16, .113, 6);
    }
  }
  b.tint(cedar).box('wall', -.095, .095, 0, 1.02, 10.67, 10.85, 'bt');
}

function frame(b: CityMeshBuilder): void {
  // Paired head rails and the central carrying beam. The iron hanger
  // and both bridles pass over the beam, clear of the carved end blocks.
  b.tint(shade).box('wall', -4.27, 4.27, 5.84, 6.49, Z - .48, Z + .48, '');
  for (const s of sides) {
    const x = 3.13 * s, z = Z + s * 2.68;
    b.tint('#713824').box('wall', -4.17, 4.17, 5.71, 6.04, z - .23, z + .23, '');
    b.box('wall', x - .24, x + .24, 5.94, 6.31, 2.33, 9.67, '');
    b.tint(red).box('wall', -4.43, 4.43, 6.59, 6.86, z - .65, z + .65, '');
    for (const t of sides) {
      const u = 3.58 * t, v = Z + s * 3.11;
      b.tint('#9c8973').box('stone', u - .51, u + .51, 0, .26, v - .51, v + .51);
      b.tint('#52332d').cylinder('metal', u, .26, v, .44, .39, 10);
      b.tint('#9c492e');
      rod(b, 'floodlit', [u, .51, v], [3.12 * t, 6.37, z], .351, 10);
      const center = 3.12 * t;
      b.tint('#5d2e23').box('wall', center - .49, center + .49, 5.39, 5.73, z - .49, z + .49, 't');
      b.tint(red).box('wall', center - .83, center + .83, 6.18, 6.57, z - .51, z + .51, 't');
      b.tint(cedar).box('wall', center - .28, center + .28, 6.37, 6.91, z - 1.61, z + 1.61, '');
      b.tint(grain).front('wall', center - .23, center + .23, 6.44, 6.84, z + 1.62 * s, s);
      b.side('wall', 4.18 * t, z - .17, z + .17, 5.75, 6, t);
      b.tint(brass).front('metal', center - .123, center + .123, 5.44, 5.68, z + s * .51, s);
    }
  }
  b.tint('#592d27').box('wall', -4.41, 4.41, 6.83, 7.14, 2, 10, '');
}

function lantern(b: CityMeshBuilder, x: number): void {
  const z = 1.97;
  b.tint(iron).cylinder('metal', x, 5.38, z, .034, 1.64, 4, false);
  b.tint(cedar).box('wall', x - .39, x + .39, 4.1, 4.25, z - .39, z + .39, '');
  b.box('wall', x - .46, x + .46, 5.23, 5.41, z - .46, z + .46, '');
  b.tint(brass).cylinder('metal', x, 3.97, z, .14, .13, 6, false);
  const previous = b.animation;
  b.animation = [0, 3];
  b.colour.setRGB(5.3, 1.91, .39);
  b.box('lamp', x - .29, x + .29, 4.25, 5.23, z - .29, z + .29, 'bt');
  b.animation = previous;
  b.beacon(x, 4.74, z, 2.52, .87, .2, .58);
  b.tint(shade);
  for (const i of sides) for (const j of sides) {
    const u = x + .29 * i, v = z + .29 * j;
    b.box('wall', u - .034, u + .034, 4.25, 5.23, v - .034, v + .034, 'bt');
  }
  for (const y of [4.39, 5.04]) b.box('wall', x - .303, x + .303, y, y + .054, z - .303, z + .303, 'bt');
}

function roof(b: CityMeshBuilder): void {
  // Lower half of the hip-and-gable. The four skirts meet along their
  // upward curling edges, including the dark soffit below the rafter ends.
  for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
    const w = dx ? 5.75 : 6.39, d = dx ? 6.39 : 5.75;
    const p = (t: number, r: number, y: number): Vec3 => [dx * r - dz * t, y, Z + dz * r + dx * t];
    const h = (u: number, t: number) => 7.29 + 1.42 * t * (.49 + .51 * t) + .73 * u ** 4 * (1 - t) ** 2;
    const course = (u: number, t: number) => p(u * (w - 2.77 * t), d - 2.77 * t, h(u, t));
    const inner = (u: number) => p(u * (w - 1.99), d - 1.99, 6.98);
    const edge = (u: number, y: number, lip = 0) => p(u * w, d + lip, h(u, 0) + y);
    const out: Vec3 = [dx, 0, dz];
    for (let i = -5; i < 5; i++) {
      const a = i / 5, c = (i + 1) / 5;
      for (let j = 0; j < 3; j++) {
        const pitch = .32 + .16 * j;
        b.tint(j ? tile : '#555462').face('roof', [course(a, j / 3), course(c, j / 3),
          course(c, (j + 1) / 3), course(a, (j + 1) / 3)], [dx * Math.sin(pitch), Math.cos(pitch), dz * Math.sin(pitch)]);
      }
      b.tint('#241c27').face('roof', [edge(a, 0), edge(c, 0), edge(c, -.49), edge(a, -.49)], out);
      b.tint(red).face('wall', [edge(a, -.14, .019), edge(c, -.14, .019),
        edge(c, -.219, .019), edge(a, -.219, .019)], out);
      b.tint('#552925').face('wall', [edge(a, -.49), edge(c, -.49), inner(c), inner(a)], [0, -1, 0]);
    }
    b.tint(grain);
    for (let i = -14; i <= 14; i++) {
      const a = (i - .247) / 14.5, c = (i + .247) / 14.5;
      b.face('wall', [edge(a, -.45, .025), edge(c, -.45, .025), edge(c, -.3, .025), edge(a, -.3, .025)], out);
    }
    // Raised tile caps on the diagonal seams. Each face owns its right hip.
    const hip = (t: number, s: number): Vec3 => {
      const [x, y, z] = course(1, t);
      return [x + .084 * (dx + dz) * s, y + (s ? -.126 : .2), z + .084 * (dz - dx) * s];
    };
    b.tint('#70717b');
    for (let i = 0; i < 3; i++) for (const s of sides) {
      const a = i / 3, c = (i + 1) / 3;
      b.face('roof', [hip(a, s), hip(a, 0), hip(c, 0), hip(c, s)], [.6 * (dx + dz) * s, Math.sqrt(.28), .6 * (dz - dx) * s]);
    }
    b.tint('#817166').face('roof', [hip(0, -1), hip(0, 0), hip(0, 1)], [(dx - dz) * Math.SQRT1_2, 0, (dz + dx) * Math.SQRT1_2]);
  }
  // Recessed plaster and exposed truss at each end of the upper roof.
  b.tint(tile).gableRoof('roof', -3.62, 3.62, 3.02, 8.98, 8.71, 1.93, 0);
  b.tint('#e3c9a4').gableEnds('wall', -3.53, 3.53, 3.02, 8.98, 8.71, 1.93);
  for (const s of sides) {
    const x = 3.57 * s;
    // Half-round cover tiles running from the ridge to the break in slope.
    for (let i = -9; i <= 9; i++) {
      const u = i * .371;
      const z = Z + s * 2.98;
      for (const t of sides) {
        b.tint('#52535d').face('roof', [[u, 8.776, z], [u + t * .078, 8.705, z],
          [u + t * .078, 10.635, Z], [u, 10.706, Z]], [.6 * t, .67, .437 * s]);
      }
      b.tint('#64626a').face('roof', [[u - .078, 8.705, z], [u, 8.776, z], [u + .078, 8.705, z]], [0, 0, s]);
    }
    b.tint(red).box('wall', x - .036, x + .036, 8.71, 10.57, 5.88, 6.12);
    b.tint(shade).box('wall', x - .053, x + .053, 8.71, 8.91, 3.25, 8.75, '');
    for (const t of sides) {
      const z = Z + t * 2.98, u = s * 3.62;
      b.tint(cedar).face('wall', [[u, 8.71, z], [u, 10.64, Z], [u, 10.35, Z], [u, 8.42, z]], [s, 0, 0]);
    }
    b.tint('#494651').box('roof', s * 3.85 - .16, s * 3.85 + .16, 10.58, 11.18, 5.75, 6.25, '');
    b.tint(brass).side('metal', 4.02 * s, 5.86, 6.14, 10.79, 11.05, s);
  }
  b.tint('#302e37').box('roof', -3.94, 3.94, 10.39, 10.87, 5.74, 6.26, '');
}

/** Open shōrō overlooking the deer park. The front of the gallery faces -Z. */
export function naraBell(b: CityMeshBuilder): void {
  foundation(b);
  frame(b);
  bonsho(b);
  for (const s of sides) lantern(b, s * 4.11);
  roof(b);
}
