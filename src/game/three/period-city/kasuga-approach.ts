import { FLORA_KIND } from './flora';
import type { CityMeshBuilder, Vec3 } from './geometry';
import { kasugaLantern } from './kasuga-lantern';

const sides = [-1, 1] as const;
const lacquer = '#df4225', shadow = '#9f2a1c', bronze = '#383236', brass = '#cd984f';

/** A sagging shimenawa. The folded paper follows the rope between its two bindings. */
function shimenawa(b: CityMeshBuilder): void {
  const height = (x: number) => 5.91 + .036 * x * x;
  const point = (x: number, j: number): Vec3 =>
    [x, height(x) + .087 * Math.cos(j * Math.PI / 3), -.29 + .087 * Math.sin(j * Math.PI / 3)];
  for (let i = -12; i < 12; i++) {
    const x = i * .36, end = x + .36;
    for (let j = 0; j < 6; j++) {
      const a = (j + .5) * Math.PI / 3;
      const dy = Math.cos(a), dx = -dy * (height(end) - height(x)) / .36, n = Math.hypot(1, dx);
      b.tint((i + j) % 2 ? '#b99358' : '#d1ad70').face('wall',
        [point(x, j), point(end, j), point(end, j + 1), point(x, j + 1)], [dx / n, dy / n, Math.sin(a) / n]);
    }
  }
  for (let i = -2; i <= 2; i++) {
    const x = 1.48 * i, y = height(x);
    const edge = (j: number, w: number): Vec3 =>
      [x + w + (j % 2 ? .11 : -.07), y - j * .185, -.29 + (j % 2 ? .055 : 0)];
    for (let j = 0; j < 4; j++) {
      const paper = [edge(j, -.087), edge(j, .087), edge(j + 1, .087), edge(j + 1, -.087)];
      for (const s of sides) b.tint(j % 2 ? '#fff7dc' : '#dedcd8').face('floodlit', paper,
        [0, s * (j % 2 ? -.285 : .285), s * .959]);
    }
  }
}

/** Kasuga's straight kasagi, with a narrow ridge, bronze sleeves and a projecting nuki. */
function torii(b: CityMeshBuilder): void {
  for (const s of sides) {
    const x = 4.43 * s;
    b.tint('#625956').box('stone', x - .78, x + .78, -.31, .25, -.78, .78);
    b.tint('#a69c8b').cylinder('stone', x, .25, 0, .68, .23, 12);
    b.tint(bronze).cylinder('metal', x, .48, 0, .54, .91, 20, false);
    b.tint('#5b4740').cylinder('metal', x, .48, 0, .58, .12, 20);
    b.tint(brass).cylinder('metal', x, 1.39, 0, .55, .055, 20);
    b.tint(lacquer).cylinder('floodlit', x, 1.445, 0, .48, 7.025, 20, false);
    b.tint(shadow).cylinder('floodlit', x, 8.28, 0, .55, .19, 20, false);
    b.tint('#6a241e').box('floodlit', x - .62, x + .62, 8.47, 8.62, -.56, .56, 't');
    // Metal caps over the exposed end grain, each fixed by a pair of bronze studs.
    const tip = s * 5.78;
    b.tint(bronze).box('metal', tip - .22, tip + .22, 6.71, 7.49, -.34, .34, '');
    for (const y of [6.92, 7.28]) b.tint(brass).front('metal', tip - .063, tip + .063, y - .063, y + .063, -.35);
  }
  b.tint(lacquer).box('floodlit', -5.81, 5.81, 6.74, 7.46, -.31, .31, '');
  b.box('floodlit', -.46, .46, 7.46, 8.62, -.28, .28, 'bt');
  b.tint(shadow).box('floodlit', -6.79, 6.79, 8.62, 8.83, -.57, .57, 't');
  b.tint(lacquer).box('floodlit', -6.98, 6.98, 8.83, 9.48, -.64, .64, 't');
  b.tint('#632920').box('metal', -7.09, 7.09, 9.48, 9.58, -.69, .69, 't');
  b.tint(bronze).box('metal', -7.24, 7.24, 9.58, 9.87, -.75, .75, 't');
  b.tint('#45414a').gableRoof('roof', -7.24, 7.24, -.75, .75, 9.87, .27, 0);
  b.gableEnds('roof', -7.24, 7.24, -.75, .75, 9.87, .27);
  // A small, gilt rosette on the centre strut.
  b.tint(bronze).box('metal', -.39, .39, 7.56, 8.52, -.33, -.28, 'k');
  for (let j = 0; j < 8; j++) {
    const a = j * Math.PI / 4;
    const petal = (r: number, tilt: number): Vec3 =>
      [r * Math.cos(a + tilt), 8.04 + r * Math.sin(a + tilt), -.345];
    b.tint(brass).face('metal', [petal(.04, 0), petal(.2, .31), petal(.313, 0), petal(.2, -.31)], [0, 0, -1]);
  }
  shimenawa(b);
}

// The gravel climbs between the gates. The landing at each end stays level.
const grade = (z: number) => .045 + .046 * Math.max(0, Math.min(z - 6, 25));

function avenue(b: CityMeshBuilder, summer: boolean): void {
  for (const [a, c] of [[-3, 6], [6, 31], [31, 36]]) {
    const low = grade(a), high = grade(c);
    const slope = Math.atan2(high - low, c - a);
    const strip = (l: number, r: number) => b.face('ground', [[l, low, a], [r, low, a], [r, high, c], [l, high, c]],
      [0, Math.cos(slope), -Math.sin(slope)]);
    // Match the bright gravel and moss of the park on the scanned earth material.
    b.colour.setRGB(2.3, 2.57, 2.45);
    strip(-2.42, 2.42);
    for (const s of sides) {
      b.colour.setRGB(1.76, 1.82, 1.36);
      strip(s * 2.42, s * 2.78);
      b.colour.setRGB(summer ? .46 : 1.17, summer ? 1.46 : 1.09, .39);
      strip(s * 2.78, s * 6.67);
      const x = s * 6.67;
      b.tint('#716760').face('stone', [[x, low, a], [x, high, c], [x, -.35, c], [x, -.35, a]], [s, 0, 0]);
    }
  }
  b.tint('#615752').front('stone', -6.67, 6.67, -.35, grade(-3), -3);
  b.front('stone', -6.67, 6.67, -.35, grade(36), 36, 1);
  for (let i = -2; i <= 2; i++) {
    b.tint(i % 2 ? '#ada393' : '#a39989').box('stone', i - .494, i + .494, .02, .095, -.62, .62);
  }
  for (const s of sides) {
    // The kerbstones step up the slight slope, each bedded into the gravel.
    for (let j = 0; j < 20; j++) {
      const x = 2.66 * s, z = -3 + j * 1.95;
      b.tint(j % 3 ? '#90867d' : '#736b67').box('stone',
        x - .115, x + .115, grade(z) - .03, grade(z + 1.92) + .062, z, z + 1.92);
    }
    for (let j = 0; j < 17; j++) {
      const seed = j * 11 + (s > 0 ? 1 : 3);
      const x = s * (5.37 + .45 * Math.cos(seed)), z = 2 + j * 1.98 + .46 * Math.sin(seed);
      b.plant(FLORA_KIND.bush, x, grade(z) - .085, z, seed, 1.42 + .42 * Math.sin(3 * seed),
        summer ? .12 : j % 4 ? .24 : .66, .25 + .09 * Math.cos(seed), .061, seed);
    }
  }
}

/** Beyond the first two pairs only the hexagonal silhouette and the firebox need to read. */
function smallLantern(b: CityMeshBuilder, x: number, z: number, scale: number): void {
  const y = grade(z);
  const rim = (r: number, h: number, a: number): Vec3 =>
    [x + scale * r * Math.cos(a), y + scale * h, z + scale * r * Math.sin(a)];
  const course = (r: number, h: number, top: number, end: number, colour: string) => {
    const angle = Math.atan2(r - top, end - h);
    b.tint(colour);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3, c = (i + 1) * Math.PI / 3, m = (a + c) / 2;
      b.face('wall', [rim(r, h, a), rim(r, h, c), rim(top, end, c), rim(top, end, a)],
        [Math.cos(m) * Math.cos(angle), Math.sin(angle), Math.sin(m) * Math.cos(angle)]);
    }
  };
  course(.48, -.08, .46, .16, '#4e454c');
  course(.46, .16, .17, .29, '#817969');
  course(.17, .29, .14, 1.11, '#8c8077');
  course(.14, 1.11, .43, 1.24, '#50444b');
  course(.43, 1.24, .25, 1.34, '#76676a');
  const animation = b.animation;
  b.animation = [0, 3];
  // Cut the six corners of the firebox into stone uprights, sharing their edges with the paper.
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    for (const paper of [false, true]) {
      const start = a + (paper ? .127 : -.127), end = a + (paper ? Math.PI / 3 - .127 : .127);
      const m = (start + end) / 2;
      if (paper) b.colour.setRGB(8.8, 3.92, .96);
      else b.tint('#493c48');
      b.face(paper ? 'lamp' : 'wall', [rim(.25, 1.34, start), rim(.25, 1.34, end),
        rim(.25, 1.8, end), rim(.25, 1.8, start)], [Math.cos(m), 0, Math.sin(m)]);
    }
  }
  b.animation = animation;
  b.beacon(x, y + 1.58 * scale, z, 2.6, 1.04, .18, .25 * scale);
  course(.25, 1.8, .64, 1.84, '#3c323b');
  course(.64, 1.84, .14, 2.06, '#65634f');
  course(.14, 2.06, .01, 2.39, '#746867');
}

/** Real Nara. The front gate sits at the origin, looking back down Sanjō-dōri. */
export function kasugaApproach(b: CityMeshBuilder, summer: boolean): void {
  avenue(b, summer);
  torii(b);
  const y = grade(32);
  for (const s of sides) {
    kasugaLantern(b, 1.37, 5.81 * s, -1.39);
    kasugaLantern(b, 1.17, 3.63 * s, 3.34);
    for (let j = 0; j < 10; j++) {
      const z = 6.12 + j * 2.55;
      smallLantern(b, (3.55 - .021 * j) * s, z, 1.02 + .1 * Math.cos(2.6 * j));
    }
    smallLantern(b, 3.34 * s, 34.62, 1.08);
    // A second, smaller gate in the trees at the head of the walk.
    b.tint('#b02f21').cylinder('floodlit', 2.91 * s, y, 32, .3, 5.67, 10, false);
    b.tint(bronze).cylinder('metal', 2.91 * s, y, 32, .35, .83, 10);
  }
  b.tint('#bd3825').box('floodlit', -3.88, 3.88, y + 4.51, y + 4.99, 31.78, 32.22, '');
  b.box('floodlit', -.26, .26, y + 4.99, y + 5.67, 31.81, 32.19, 'bt');
  b.box('floodlit', -4.61, 4.61, y + 5.67, y + 6.19, 31.6, 32.4, 't');
  b.tint(bronze).box('roof', -4.8, 4.8, y + 6.19, y + 6.61, 31.5, 32.5, '');
}
