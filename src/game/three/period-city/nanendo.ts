import type { CityMaterialKey, CityMeshBuilder, Vec3 } from './geometry';

// The octagon is measured from its centre to the middle of a side. The end
// of each beam and tile course coincides with the next face's first point.
const Z = 12.4, HALF = Math.tan(Math.PI / 8);
const red = '#aa4026', cedar = '#632d25', shade = '#351e26';
const bronze = '#4c4437', gilt = '#d69a4b';
type Point = (u: number, y: number, r: number) => Vec3;

function turning(b: CityMeshBuilder, x: number, z: number, sides: number) {
  const step = 2 * Math.PI / sides;
  const rim = (i: number, r: number, y: number): Vec3 =>
    [x + r * Math.cos(i * step), y, z + r * Math.sin(i * step)];
  return (r0: number, y0: number, r1: number, y1: number, tint: string) => {
    const pitch = Math.atan2((r0 - r1) * Math.cos(step / 2), y1 - y0);
    b.tint(tint);
    for (let i = 0; i < sides; i++) {
      const a = (i + .5) * step;
      b.face('metal', [rim(i, r0, y0), rim(i + 1, r0, y0), rim(i + 1, r1, y1), rim(i, r1, y1)],
        [Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch)]);
    }
  };
}

function pendant(b: CityMeshBuilder, [x, y, z]: Vec3, hook: number): void {
  const turn = turning(b, x, z, 6);
  b.tint(bronze).cylinder('metal', x, y + .72, z, .036, hook - y - .72, 4, false);
  turn(.08, y - .81, .21, y - .57, gilt);
  turn(.21, y - .57, .48, y - .45, bronze);
  turn(.48, y - .45, .48, y - .35, gilt);
  b.colour.setRGB(6.7, 2.34, .47);
  b.cylinder('lamp', x, y - .35, z, .412, .7, 6, false);
  b.beacon(x, y, z, 2.6, 1.1, .23, .55);
  b.tint(bronze);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3, dx = Math.cos(a), dz = Math.sin(a);
    const rib = (u: number, h: number): Vec3 => [x + .416 * dx - u * dz, y + h, z + .416 * dz + u * dx];
    b.face('metal', [rib(-.046, -.36), rib(.046, -.36), rib(.046, .36), rib(-.046, .36)], [dx, 0, dz]);
  }
  turn(.38, y + .35, .69, y + .37, bronze);
  turn(.69, y + .37, .69, y + .46, gilt);
  turn(.69, y + .46, .1, y + .73, '#536153');
  turn(.1, y + .73, .04, y + .86, gilt);
}

// A small bronze fūtaku on each raised corner. The thin leaf hanging below
// the clapper has two faces so the approaching car sees the far bells too.
function windBell(b: CityMeshBuilder, [x, , z]: Vec3, dx: number, dz: number): void {
  b.tint(bronze).cylinder('metal', x, 9.76, z, .038, .68, 4, false);
  const turn = turning(b, x, z, 6);
  turn(.046, 9.12, .271, 9.2, bronze);
  turn(.271, 9.2, .271, 9.28, '#bd8a53');
  turn(.271, 9.28, .088, 9.79, '#476455');
  b.tint('#a7834b');
  for (const s of [-1, 1]) {
    b.face('metal', [[x, 9.18, z], [x + .15 * dz, 8.83, z - .15 * dx], [x, 8.48, z],
      [x - .15 * dz, 8.83, z + .15 * dx]], [s * dx, 0, s * dz]);
  }
}

// The steep upper pitches flatten out, then curl upwards along each hip.
const courses = [[11.82, 10.05, 1.14], [10, 10.45, .71], [7.7, 11.54, .42],
  [5, 13.55, .14], [2.8, 15.85, .05], [1.04, 18.08, 0]] as const;

function tiles(b: CityMeshBuilder, p: Point, dx: number, dz: number): void {
  const point = (i: number, t: number, offset = 0, lip = 0) => {
    const [r, h, curl] = courses[i]!;
    return p(t * (r + lip) * HALF, h + curl * t ** 4 + offset, r + lip);
  };
  const out: Vec3 = [dx, 0, dz];
  const underside = (t: number) => p(t * 9.42 * HALF, 8.92, 9.42);
  for (let n = -4; n < 4; n++) {
    const a = n / 4, c = (n + 1) / 4;
    for (let i = 0; i + 1 < courses.length; i++) {
      const [r, h] = courses[i]!, [r1, h1] = courses[i + 1]!;
      const pitch = Math.atan2(h1 - h, r - r1);
      b.tint(i ? '#45434a' : '#54545b').face('roof',
        [point(i, a), point(i, c), point(i + 1, c), point(i + 1, a)],
        [dx * Math.sin(pitch), Math.cos(pitch), dz * Math.sin(pitch)]);
    }
    const eave = (t: number, h: number) => point(0, t, h);
    b.tint('#231924').face('roof', [eave(a, 0), eave(c, 0), eave(c, -.68), eave(a, -.68)], out);
    b.tint(red).face('wall', [point(0, a, -.24, .03), point(0, c, -.24, .03),
      point(0, c, -.35, .03), point(0, a, -.35, .03)], out);
    b.tint(cedar).face('wall', [eave(a, -.68), eave(c, -.68), underside(c), underside(a)],
      [dx * .28, -.96, dz * .28]);
  }
  // Projecting tile caps on the eight raised seams, and pale rafter ends.
  const hx = (dx - dz * HALF) * Math.cos(Math.PI / 8), hz = (dz + dx * HALF) * Math.cos(Math.PI / 8);
  windBell(b, p(11.49 * HALF, 0, 11.49), hx, hz);
  const upper = (i: number) => point(i, 1, .29);
  const edge = (i: number, side: number): Vec3 => {
    const [x, y, z] = point(i, 1);
    return [x - .2 * side * hz, y - .19, z + .2 * side * hx];
  };
  b.tint('#847568').face('roof', [edge(0, -1), upper(0), edge(0, 1)], [hx, 0, hz]);
  for (let i = 0; i + 1 < courses.length; i++) {
    for (const s of [-1, 1]) {
      b.tint('#676366').face('roof', [edge(i, s), upper(i), upper(i + 1), edge(i + 1, s)],
        [-s * hz * .92, Math.sqrt(1 - .92 ** 2), s * hx * .92]);
    }
  }
  b.tint('#dca26d');
  for (let i = -12; i <= 12; i++) {
    const a = (i - .26) / 12.5, c = (i + .26) / 12.5;
    b.face('wall', [point(0, a, -.63, .04), point(0, c, -.63, .04),
      point(0, c, -.43, .04), point(0, a, -.43, .04)], out);
  }
}

function gallery(b: CityMeshBuilder, p: Point, out: Vec3, front: boolean): void {
  const panel = (key: CityMaterialKey, u: number, w: number, y: number, h: number, r: number) =>
    b.face(key, [p(u - w, y, r), p(u + w, y, r), p(u + w, h, r), p(u - w, h, r)], out);
  const course = (r: number, y: number, h: number, tint: string, key: CityMaterialKey = 'wall') => {
    b.tint(tint);
    panel(key, 0, r * HALF, y, h, r);
  };
  const shelf = (r: number, inner: number, y: number, up: number) =>
    b.face('wall', [p(-r * HALF, y, r), p(r * HALF, y, r),
      p(inner * HALF, y, inner), p(-inner * HALF, y, inner)], [0, up, 0]);
  course(9.04, -.24, .98, '#766964', 'stone');
  course(9.22, .98, 1.16, '#ac9b88', 'stone');
  shelf(9.22, 9.04, .98, -1);
  shelf(9.22, 9.16, 1.16, 1);
  course(9.16, 1.16, 1.44, cedar);
  b.tint('#89523d');
  shelf(9.16, 6.6, 1.44, 1);
  course(6.6, 1.44, 8.93, shade);
  course(6.67, 5.04, 5.43, red);
  course(6.65, 6.39, 7.8, '#d8bd9e');
  // Three recessed bays of sliding screens beyond the colonnade.
  for (const i of [-1, 0, 1]) {
    const u = i * 1.79;
    b.colour.setRGB(.98, .285, .051).multiplyScalar(i ? .65 : 1.45);
    panel('lamp', u, .77, 2.47, 4.8, 6.64);
    b.colour.setRGB(2.65, 1.19, .32);
    panel('lamp', u, .76, 5.51, 6.23, 6.64);
    b.tint(cedar);
    panel('wall', u, .76, 1.61, 2.28, 6.64);
    b.tint(shade);
    for (const j of [-1, 0, 1]) panel('wall', u + .38 * j, .041, 2.47, 6.24, 6.72);
    for (const y of [3.2, 4.05]) panel('wall', u, .77, y, y + .08, 6.71);
  }
  // Each corner pillar is shared. Leave a wider central opening at the stairs.
  const bay = front ? 2.53 : 1.13;
  for (const t of [-8.18 * HALF, -bay, bay]) {
    const [x, , z] = p(t, 0, 8.18);
    b.tint('#a99683').cylinder('stone', x, 1.44, z, .36, .26, 6);
    b.tint(red).cylinder('wall', x, 1.68, z, .252, 5.99, 8, false);
    b.tint(bronze).cylinder('metal', x, 1.7, z, .296, .24, 6, false);
    b.tint('#d2773e').cylinder('wall', x, 7.19, z, .3, .22, 6, false);
    for (let j = 0; j < 3; j++) {
      const u = t * (1 + .047 * j), y = 7.54 + .39 * j, r = 8.79 + .39 * j;
      b.tint(red);
      panel('wall', u, .5 + .12 * j, y, y + .26, r);
      b.tint('#e7bd85');
      panel('wall', u, .17, y + .04, y + .23, r + .04);
    }
  }
  course(8.61, 7.46, 7.91, '#803020');
  shelf(8.61, 6.6, 7.46, -1);
  course(9, 7.91, 8.3, shade);
  shelf(9, 8.61, 7.91, -1);
  course(9.42, 8.3, 8.92, '#51222a');
  shelf(9.42, 9, 8.3, -1);

  if (!front) {
    for (let j = -3; j < 3; j++) {
      const [x, , z] = p(9 * HALF * j / 3, 0, 9);
      b.tint(red).box('wall', x - .088, x + .088, 1.44, 2.49, z - .088, z + .088, 'bt');
    }
    course(9.03, 1.68, 1.83, cedar);
    course(9.09, 2.33, 2.53, red);
    b.tint('#d38053');
    shelf(9.09, 8.9, 2.53, 1);
    course(8.9, 2.33, 2.53, cedar);
    shelf(9.09, 8.9, 2.33, -1);
    pendant(b, p(0, 6.19, 10.27), 9.25);
  }
}

function entrance(b: CityMeshBuilder): void {
  for (let i = 0; i < 9; i++) {
    const z = i * .36;
    b.tint(i % 2 ? '#a09585' : '#93867c').box('stone', -3, 3, -.16, (i + 1) * .16, z, z + .36, 'bk');
  }
  for (const s of [-1, 1]) {
    const x = s * 2.77;
    // The handrails start on the lowest tread and join the veranda.
    for (const z of [.16, 3.4]) {
      const h = z < 1 ? .16 : 1.44;
      b.tint(red).box('wall', x - .14, x + .14, h, h + 1.26, z - .14, z + .14, 'bt');
      b.tint(bronze).cylinder('metal', x, h + 1.26, z, .19, .18, 6);
    }
    for (const side of [-1, 1]) {
      const u = x + .09 * side;
      b.tint(red).face('wall', [[u, .99, .16], [u, 1.19, .16], [u, 2.53, 3.4], [u, 2.33, 3.4]], [side, 0, 0]);
    }
    b.tint('#d38053').face('wall', [[x - .09, 1.19, .16], [x + .09, 1.19, .16],
      [x + .09, 2.53, 3.4], [x - .09, 2.53, 3.4]], [0, 3.24 / Math.hypot(3.24, 1.34), -1.34 / Math.hypot(3.24, 1.34)]);
    b.tint(red).box('wall', x - .5 + .5 * s, x + .5 + .5 * s, 2.33, 2.53, 3.31, 3.49);
    b.tint('#8e3425').cylinder('wall', x, .65, 1.54, .21, 6.74, 8, false);
    b.tint('#b4a088').cylinder('stone', x, .58, 1.54, .33, .49, 8);
    b.tint(cedar).box('wall', x - .24, x + .24, 7.12, 7.53, -.6, 4.46, '');
    b.tint(gilt).front('metal', x - .15, x + .15, 7.19, 7.47, -.62);
    pendant(b, [s * 2.1, 5.69, .73], 7.44);
    // Gable rising out of the middle of the front hip.
    const line = (x: number, y: number, x1: number, y1: number) => {
      const a = Math.atan2(y - y1, x1 - x);
      b.tint('#414049').face('roof', [[s * x, y, -.78], [s * x1, y1, -.78], [s * x1, y1, 4.6], [s * x, y, 4.6]],
        [s * Math.sin(a), Math.cos(a), 0]);
      b.tint('#a5613c').face('wall', [[s * x, y, -.78], [s * x1, y1, -.78],
        [s * x1, y1 - .41, -.78], [s * x, y - .41, -.78]], [0, 0, -1]);
      b.tint(shade).face('wall', [[s * x, y - .41, -.78], [s * x1, y1 - .41, -.78],
        [s * x1, y1 - .41, 4.6], [s * x, y - .41, 4.6]], [0, -1, 0]);
    };
    line(0, 10.33, 1.82, 8.63);
    line(1.82, 8.63, 3.99, 8.08);
    b.tint('#dcc29c').face('wall', [[0, 7.62, -.42], [s * 3.99, 7.62, -.42],
      [s * 1.82, 8.43, -.42], [0, 10.16, -.42]], [0, 0, -1]);
  }
  b.tint(red).box('wall', -3.58, 3.58, 7.18, 7.78, -.49, 1.78, '');
  b.box('wall', -.19, .19, 7.78, 9.82, -.58, -.29);
  b.tint(gilt).box('metal', -.68, .68, 6.46, 8.38, -.72, -.42, '');
  b.tint('#263132').front('wall', -.56, .56, 6.59, 8.26, -.74);
  const petal = (a: number, r: number): Vec3 => [r * Math.cos(a), 7.42 + r * Math.sin(a), -.76];
  b.tint(gilt);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    b.face('metal', [petal(a, .04), petal(a - .37, .25), petal(a, .49), petal(a + .37, .25)], [0, 0, -1]);
  }
}

/** Nan'endō at the head of the stair leading up from Sarusawa-ike. */
export function nanendo(b: CityMeshBuilder): void {
  const previous = b.animation;
  b.animation = [0, 3];
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, dx = Math.sin(a), dz = -Math.cos(a);
    const p: Point = (u, y, r) => [dx * r - dz * u, y, Z + dz * r + dx * u];
    gallery(b, p, [dx, 0, dz], i === 0);
    tiles(b, p, dx, dz);
  }
  entrance(b);
  b.animation = previous;

  // Lotus pedestal, patinated bell and gilded jewel.
  const turn = turning(b, 0, Z, 10);
  turn(1.24, 17.96, 1.24, 18.43, bronze);
  turn(1.24, 18.43, .72, 18.73, '#837147');
  turn(.72, 18.73, .93, 19.03, gilt);
  turn(.93, 19.03, .46, 19.16, bronze);
  turn(.46, 19.16, .76, 19.75, '#54715e');
  turn(.76, 19.75, .64, 20.37, '#607462');
  turn(.64, 20.37, .26, 20.83, '#998455');
  turn(.26, 20.83, .51, 21.03, gilt);
  turn(.51, 21.03, .18, 21.21, bronze);
  turn(.18, 21.21, .38, 21.63, '#ce8c38');
  turn(.38, 21.63, .26, 22.02, gilt);
  turn(.26, 22.02, .018, 23.22, '#f3c56b');
}
