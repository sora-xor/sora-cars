import { type CityMeshBuilder, type Vec3, PAPER_LIGHT, WALL_PATTERN } from './geometry';
import { UMAGAESHI } from './iroha-sites';
import { siteBoard } from './signs';

const timber = '#573928', dark = '#392a23', ivory = '#f9ebc9', red = '#bc3724', indigo = '#173754';

// The enamel disk and the timetable face the approaching bus. Both sides of
// the board carry the same print, with their own left-to-right coordinates.
function stopPost(b: CityMeshBuilder): void {
  const x = -3.86, z = .53, centre = 2.52, radius = .49;
  b.tint('#898479').cylinder('stone', x, 0, z, .255, .16, 12);
  b.tint('#625f55').cylinder('metal', x, .16, z, .095, .14, 8);
  b.tint(ivory).cylinder('metal', x, .30, z, .047, centre - .30, 8, false);
  for (const y of [.34, 1.88]) b.tint(red).cylinder('metal', x, y, z, .051, .11, 8, false);
  const at = (u: number, y: number, d: number): Vec3 => [x - .6 * u - .8 * d, y, z + .8 * u - .6 * d];
  const edge = (a: number, d: number, r = radius) => at(r * Math.cos(a), centre + r * Math.sin(a), d);
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12, c = a + Math.PI / 12, m = (a + c) / 2;
    b.tint(red).face('metal', [edge(a, -.057), edge(c, -.057), edge(c, .057), edge(a, .057)],
      [-.6 * Math.cos(m), Math.sin(m), .8 * Math.cos(m)]);
    for (const s of [-1, 1]) {
      const d = .057 * s, n: Vec3 = [-.8 * s, 0, -.6 * s];
      b.tint(red).face('metal', [edge(a, d), edge(c, d), edge(c, d, .423), edge(a, d, .423)], n);
      b.tint(ivory).face('metal', [at(0, centre, d), edge(a, d, .423), edge(c, d, .423)], n);
    }
  }
  for (const s of [-1, 1]) {
    const u = .326 * s;
    b.tint(indigo).face('metal', [at(u, .78, -.053), at(u, 1.81, -.053), at(u, 1.81, .053), at(u, .78, .053)],
      [-.6 * s, 0, .8 * s]);
    const panel = (colour: string, u0: number, u1: number, y0: number, y1: number, offset: number, print = false) => {
      const d = offset * s, a = u0 * s, c = u1 * s;
      b.tint(colour).face(print ? 'sign' : 'metal', [at(a, y0, d), at(c, y0, d), at(c, y1, d), at(a, y1, d)], [-.8 * s, 0, -.6 * s]);
    };
    // A little blue bus silhouette, with a split windscreen and two wheels.
    panel(indigo, -.157, .157, 2.57, 2.82, .065);
    for (const u of [-.082, .082]) {
      panel(ivory, u - .058, u + .058, 2.664, 2.774, .072);
      panel(ivory, u - .026, u + .026, 2.594, 2.633, .072);
      panel(indigo, u - .03, u + .03, 2.535, 2.57, .065);
    }
    b.print = siteBoard('aizuBus'); // バスのりば
    panel('#fffdf8', -.344, .344, 2.315, 2.5, .065, true);
    panel(red, -.199, .199, 2.248, 2.28, .065);

    panel(indigo, -.326, .326, .78, 1.81, .053);
    panel(ivory, -.301, .301, .81, 1.784, .06);
    b.print = siteBoard('nikkoBus'); // 中禅寺温泉
    panel('#fffdf8', -.29, .29, 1.608, 1.765, .067, true);
    // Two ruled departure columns and a vermilion Sunday heading.
    for (const u of [-.28, .013]) {
      panel(u > 0 ? red : indigo, u, u + .267, 1.51, 1.59, .067);
      panel('#756d5b', u + .05, u + .061, .84, 1.51, .067);
      for (let i = 0; i < 11; i++) {
        const y = .84 + .06 * i;
        panel('#817769', u, u + .267, y, y + .008, .067);
        panel('#4c5050', u + .081, u + .137 + ((i * 5 + s + 3) % 4) * .031, y + .025, y + .042, .067);
      }
    }
  }
  b.tint(indigo).face('metal', [at(-.326, 1.81, -.053), at(.326, 1.81, -.053), at(.326, 1.81, .053), at(-.326, 1.81, .053)], [0, 1, 0]);
}

// 馬返 painted on the end the driver sees coming uphill. Two ten-unit
// squares, with strokes running in the plane of the wooden nameboard.
function nameboard(b: CityMeshBuilder): void {
  b.tint(dark).box('wall', -2.78, -2.61, 2.86, 3.61, 1.465, 3.195, '');
  b.tint(indigo).side('metal', -2.79, 1.505, 3.155, 2.90, 3.57, -1);
  const stroke = (u: number, v: number, a: number, c: number) => {
    const du = a - u, dv = c - v, k = .415 / Math.hypot(du, dv);
    const point = (x: number, y: number): Vec3 => [-2.8, 3.535 - .06 * y, 1.64 + .06 * x];
    b.face('metal', [point(u - dv * k, v + du * k), point(a - dv * k, c + du * k),
      point(a + dv * k, c - du * k), point(u + dv * k, v - du * k)], [-1, 0, 0]);
  };
  b.tint(ivory);
  stroke(1.5, .48, 1.5, 6.55); stroke(5, .8, 5, 6.2);
  for (const y of [.88, 2.6, 4.34, 6.1]) stroke(1.5, y, y === 6.1 ? 9.46 : 8.93, y);
  stroke(9.06, 6.1, 8.57, 9.36); stroke(8.8, 9.18, 7.36, 9.05);
  stroke(1.5, 7.13, .52, 9.3); stroke(3.1, 7.13, 3.5, 9.01);
  stroke(4.89, 7.03, 5.55, 8.7); stroke(6.76, 6.96, 7.5, 8.15);
  stroke(21.72, .64, 16.46, 1.42); stroke(16.85, 1.29, 16.62, 5.34); stroke(16.62, 5.25, 15.6, 7.61);
  stroke(16.77, 3.25, 21.77, 3.25); stroke(21.41, 3.3, 19.89, 5.96); stroke(19.89, 5.91, 17.45, 7.7);
  stroke(17.83, 3.48, 19.5, 5.87); stroke(19.41, 5.8, 22.24, 7.56);
  stroke(13.11, .83, 14.79, 2.47); stroke(12.74, 4.18, 14.82, 4.18); stroke(14.4, 4.2, 14.4, 7.92);
  stroke(12.59, 9.19, 14.52, 7.66); stroke(14.39, 7.64, 17.13, 9); stroke(17, 9, 22.22, 9);
}

function roof(b: CityMeshBuilder): void {
  // Lime plaster in the truss, deep bargeboards and rust-red folded sheet.
  const eave = 2.84, rise = 1.49;
  b.tint('#e2c79c').gableEnds('wall', -2.61, 3.81, .24, 4.42, eave, rise);
  for (const x of [-2.61, 3.81]) {
    b.tint(timber).box('wall', x - .067, x + .067, 2.64, 2.91, .24, 4.42, '');
    b.box('wall', x - .065, x + .065, 2.91, 4.27, 2.26, 2.40);
  }
  nameboard(b);
  b.tint('#924235').gableRoof('roof', -3.23, 4.43, .24, 4.42, eave, rise, 0);
  for (const side of [-1, 1]) {
    const z = 2.33 + side * 2.09, ridge = eave + rise;
    const slope = (a: number, c: number, lift: number, facing: number) => b.face('roof',
      [[a, eave + lift, z], [c, eave + lift, z], [c, ridge + lift, 2.33], [a, ridge + lift, 2.33]],
      [0, .814 * facing, .58 * side * facing]);
    const rib = (x: number, a: number, c: number, direction: number) => b.face('metal',
      [[x, eave + a, z], [x, ridge + a, 2.33], [x, ridge + c, 2.33], [x, eave + c, z]], [direction, 0, 0]);
    b.tint(dark);
    slope(-3.23, 4.43, -.12, -1);
    rib(-3.23, -.12, 0, -1); rib(4.43, -.12, 0, 1);
    b.box('wall', -3.23, 4.43, eave - .145, eave, z - .04, z + .04, '');
    const wallZ = 2.33 + side * 1.53;
    b.tint('#825638').front('wall', -2.61, 3.81, 2.78, 3.15, wallZ, side < 0 ? -1 : 1);
    for (let i = 0; i < 17; i++) {
      const x = -3.16 + i * .47;
      b.tint(i % 5 === 1 ? '#98523c' : '#762f25');
      rib(x, 0, .035, -1); rib(x + .032, 0, .035, 1);
      slope(x, x + .032, .035, 1);
      b.tint(timber);
      rib(x, -.245, -.12, -1); rib(x + .1, -.245, -.12, 1);
      slope(x, x + .1, -.245, -1);
      b.front('wall', x, x + .1, eave - .245, eave - .145, z, side < 0 ? -1 : 1);
    }
  }
  b.tint('#68352e').box('metal', -3.25, 4.45, 4.27, 4.395, 2.23, 2.43, '');
  b.tint('#4e5149').box('metal', -3.26, 4.46, 2.65, 2.765, .09, .228, '');
  b.cylinder('metal', 3.97, .05, .163, .06, 2.6, 8, false);
  for (const y of [.4, 2.14]) b.box('metal', 3.87, 4.03, y, y + .055, .111, .87);
}

function waitingRoom(b: CityMeshBuilder): void {
  b.tint('#9d9482').box('stone', -2.85, 4.05, 0, .145, .57, 4.09);
  b.tint('#73685b').box('stone', -2.69, 3.89, .145, .31, 3.73, 3.97);
  b.pattern = WALL_PATTERN.siding;
  b.tint('#865334').box('wall', -2.61, 3.81, .31, 1.24, 3.79, 3.93);
  b.tint('#72422c').box('wall', -2.61, 3.81, 2.29, 2.73, 3.79, 3.93);
  for (const x of [-2.61, 3.81]) {
    b.tint('#766b59').box('stone', x - .115, x + .115, .145, .31, 1.82, 3.85);
    b.tint('#805036').box('wall', x - .06, x + .06, .31, 1.24, 1.91, 3.85);
    b.box('wall', x - .06, x + .06, 2.29, 2.71, 1.91, 3.85);
  }
  b.pattern = WALL_PATTERN.plain;
  b.tint('#fec784');
  b.paperLight(PAPER_LIGHT.fanlight, () => {
    for (const s of [-1, 1] as const) {
      b.front('lamp', -2.61, 3.81, 1.24, 2.29, 3.86, s);
      for (const x of [-2.61, 3.81]) b.side('lamp', x, 1.91, 3.86, 1.24, 2.29, s);
    }
  });
  for (const y of [1.23, 2.02, 2.30]) {
    b.tint(timber).box('wall', -2.61, 3.81, y - .037, y + .037, 3.765, 3.955, '');
    for (const x of [-2.61, 3.81]) b.box('wall', x - .085, x + .085, y - .037, y + .037, 1.91, 3.86, '');
  }
  for (let i = 1; i < 9; i++) {
    const x = -2.61 + i * 6.42 / 9;
    b.tint(timber).box('wall', x - .037, x + .037, 1.24, 2.29, 3.79, 3.93);
  }
  for (const x of [-2.61, 3.81]) {
    b.tint(timber).box('wall', x - .051, x + .051, 1.24, 2.29, 2.85, 2.93);
    for (const z of [.8, 1.91, 3.86]) {
      b.tint('#776e5e').box('stone', x - .13, x + .13, .145, .34, z - .13, z + .13);
      b.tint(timber).box('wall', x - .099, x + .099, .34, 2.69, z - .099, z + .099);
      b.tint(dark).box('metal', x - .105, x + .105, .34, .52, z - .105, z + .105);
    }
  }
  for (const z of [.8, 3.86]) b.tint(dark).box('wall', -2.91, 4.11, 2.54, 2.82, z - .111, z + .111, '');
  b.tint('#8e6445').flat('wall', -2.61, 3.81, .8, 3.86, 2.72, -1);
  b.tint(dark).box('wall', -.57, 1.77, 2.27, 2.74, .58, .706, '');
  b.print = siteBoard('aizuBus');
  b.tint(ivory).front('sign', -.52, 1.72, 2.31, 2.702, .565);
  // Twin pendant housings behind the lintel.
  for (const x of [-1.05, 2.25]) {
    b.tint('#433e35').cylinder('metal', x, 2.41, 2.15, .028, .31, 6, false);
    b.cylinder('metal', x, 2.37, 2.15, .235, .074, 12);
    b.colour.setRGB(2.1, 1.56, .87);
    b.cylinder('lamp', x, 2.218, 2.15, .136, .152, 10, false);
    b.flat('lamp', x - .096, x + .096, 2.054, 2.246, 2.218, -1);
    b.beacon(x, 2.28, 2.15, 1.5, .95, .46, .32);
    b.wallLamp(x, 2.28, 2.15, .8, UMAGAESHI);
  }

  // Slatted seat, backrest and four iron trestles.
  for (const x of [-1.76, -.2, 1.4, 2.96]) {
    b.tint('#3e4139').box('metal', x - .045, x + .045, .145, .51, 2.87, 2.96);
    b.box('metal', x - .045, x + .045, .145, 1.058, 3.32, 3.406);
    b.box('metal', x - .052, x + .052, .46, .54, 2.81, 3.34);
  }
  for (let i = 0; i < 3; i++) {
    const z = 2.79 + .18 * i, y = .72 + .127 * i;
    b.tint(i === 1 ? '#af7042' : '#b98150').box('wall', -2.06, 3.26, .54, .603, z, z + .163, '');
    b.box('wall', -2.06, 3.26, y, y + .11, 3.265, 3.32, '');
  }
}

/** Umagaeshi at 32 m on the Second Irohazaka. The location survives,
 * the waiting room and enamel livery are estimates for 1986. */
export function umagaeshiStop(b: CityMeshBuilder): void {
  const { pattern, animation, print } = b;
  b.animation = [0, 0];
  waitingRoom(b);
  roof(b);
  stopPost(b);
  b.pattern = pattern; b.animation = animation; b.print = print;
}
