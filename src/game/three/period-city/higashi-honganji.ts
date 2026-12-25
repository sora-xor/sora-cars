import type { CityMeshBuilder, Vec3 } from './geometry';
import { paperLamp } from './town-eaves';

// Kyoto, Shinshū Honbyō. The temple gives the Goei-dō-mon as 21 × 13 × 27 m.
// Bay spacing, eave sweep, brackets and metalwork are estimates from the street.
// The origin is the front edge of the 24 m plot, 12 m ahead of the ridge.
const TILE = '#656676', WOOD = '#ae6a40', DARK = '#482d26', BRASS = '#c59956';

/** Each course of the two skirts flares as it descends. The four corners
 * rise out of the plane of the tiles and carry on past the supporting beams. */
function skirt(b: CityMeshBuilder, centre: number, width: number, depth: number, eave: number, rise: number, hip: number): void {
  for (const side of [-1, 1]) for (const end of [false, true]) {
    const aim: Vec3 = end ? [side, 0, 0] : [0, 0, side];
    const point = (u: number, t: number, dy = 0): Vec3 => {
      const x = width - t * hip, z = depth - t * hip;
      const y = eave + dy + rise * t * (.46 + .54 * t) + 1.33 * u ** 4 * (1 - t);
      return [end ? x * side : x * u, y, centre + (end ? z * u : z * side)];
    };
    for (let i = -5; i < 5; i++) {
      const a = i / 5, c = (i + 1) / 5;
      for (const t of [0, .5]) {
        const p = point(a, t), q = point(c, t), r = point(c, t + .5), s = point(a, t + .5);
        const slope = (r[1] - q[1]) / (hip * .5), n = Math.hypot(1, slope);
        b.tint(TILE).face('roof', [p, q, r, s], [aim[0] * slope / n, 1 / n, aim[2] * slope / n]);
        b.tint(DARK).face('wall', [point(a, t, -.61), point(c, t, -.61), point(c, t + .5, -.61), point(a, t + .5, -.61)], [0, -1, 0]);
      }
      b.tint('#323337').face('roof', [point(a, 0), point(c, 0), point(c, 0, -.27), point(a, 0, -.27)], aim);
      b.tint(WOOD).face('floodlit', [point(a, 0, -.27), point(c, 0, -.27), point(c, 0, -.61), point(a, 0, -.61)], aim);
    }
    if (!end) for (const s of [-1, 1]) {
      const [x, y, z] = point(s, 0);
      b.tint('#454350').box('roof', x - .24, x + .24, y - .27, y + .48, z - .25, z + .25);
      b.tint(BRASS).front('metal', x - .12, x + .12, y - .04, y + .2, z - .26);
    }
  }
}

/** The 1895 halls stand directly behind the gates. Close the underside of
 * each swept eave, including the transitions into the upper gable. */
export function higashiHallRoofs(b: CityMeshBuilder, width: number, depth: number, height: number): void {
  const s = height / 38, w = width / 2, d = depth / 2, z = d + 2;
  const frame = (inset: number, y: number, top: number, colour: string) =>
    b.tint(colour).box('wall', -w + inset * s, w - inset * s, y * s, top * s, z - d + inset * s, z + d - inset * s, '');
  frame(1, 11, 12.75, WOOD);
  frame(5.7, 12.68, 17, DARK);
  skirt(b, z, w + 1.4 * s, d + 1.4 * s, 12.6 * s, 4.4 * s, 7 * s);
  frame(5.5, 16.85, 20.6, '#7e4f36');
  frame(4, 19.5, 21, WOOD);
  const hip = d * .48, half = w - hip, run = d - hip;
  frame(hip / s, 20.9, 27.5, DARK);
  skirt(b, z, w, d, 20.6 * s, 6.9 * s, hip);
  b.tint(TILE).gableRoof('roof', -half, half, z - run, z + run, 27.5 * s, 9.7 * s, 0);
  b.tint(WOOD).gableEnds('wall', -half, half, z - run, z + run, 27.5 * s, 9.7 * s);
  b.tint('#373741').box('roof', -half - .8, half + .8, 37 * s, 38 * s, z - .43, z + .43);
  for (let i = 0; i <= 10; i++) {
    const x = (w - 6 * s) * (i / 5 - 1);
    b.tint('#50332d').box('wall', x - .42, x + .42, 16.82 * s, 19.7 * s, z - d + 5 * s, z - d + 5.6 * s);
  }
}

/** The gold lettering on the gate is vertical. Use strokes in the timber
 * frame so the four characters keep their positions at any atlas size. */
function honbyoPlaque(b: CityMeshBuilder): void {
  b.colour.setRGB(.175, .076, .016);
  b.box('lamp', -.86, .86, 15.16, 18.64, 5.62, 6.2);
  b.tint('#282531').front('wall', -.72, .72, 15.32, 18.49, 5.6);
  const lettering = [
    // 真
    [[1,1,11,1],[6,0,6,3],[2,9,2,3,10,3,10,9],[2,5,10,5],[2,7,10,7],[0,9,12,9],[4,10,1,12],[8,10,11,12]],
    // 宗
    [[6,0,6,2],[1,4,1,2,11,2,11,4],[3,5,9,5],[1,7,11,7],[6,7,6,12,4,12],[3,9,1,11],[9,9,11,11]],
    // 本
    [[0,3,12,3],[6,0,6,12],[6,3,4,6,0,10],[6,3,8,6,12,10],[3,9,9,9]],
    // 廟
    [[6,0,6,1],[12,1,1,1,1,9,0,12],[2,3,7,3],[5,2,5,4],[3,4,7,4,7,8,3,8,3,4],[3,6,7,6],
      [2,10,7,10],[5,8,5,12],[8,12,9,9,9,3,12,3,12,12,11,12],[9,6,12,6],[9,9,12,9]],
  ];
  b.colour.setRGB(.245, .126, .04);
  lettering.forEach((paths, row) => {
    for (const path of paths) for (let i = 2; i < path.length; i += 2) {
      const x = path[i]! - path[i - 2]!, y = path[i + 1]! - path[i - 1]!, w = .028 / Math.hypot(x, y);
      const edge = (k: number, side: number): Vec3 => [(6 - path[k]!) * .058 - y * w * side,
        18.38 - row * .79 - path[k + 1]! * .05 + x * w * side, 5.57];
      b.face('lamp', [edge(i - 2, 1), edge(i, 1), edge(i, -1), edge(i - 2, -1)], [0, 0, -1]);
    }
  });
}

/** Three passages, a railed gallery above, then the gabled top of the irimoya. */
export function higashiGoeidoGate(b: CityMeshBuilder): void {
  b.tint('#867870').box('stone', -10.9, 10.9, -.1, 1.32, 4, 20);
  for (let i = 0; i < 6; i++) {
    const y = .3 + .17 * i;
    b.tint(i % 2 ? '#b8aea4' : '#a99f93').box('granite', -10.9, 10.9, y, y + .17, 1.3 + .45 * i, 4);
  }
  for (const x of [-9.85, -3.61, 3.61, 9.85]) {
    for (const z of [6, 12, 18]) {
      b.tint('#b7b0a0').cylinder('stone', x, 1.32, z, .96, .28, 10);
      b.tint('#514437').cylinder('metal', x, 1.6, z, .74, .54);
      b.tint(WOOD).cylinder('floodlit', x, 2.14, z, .65, 6.85, 10, false);
      b.tint(BRASS).cylinder('metal', x, 2.15, z, .69, .09, 10, false);
    }
    // Through-ties and stepped bracket arms reach out under the deep lower eaves.
    b.tint(DARK).box('wall', x - .43, x + .43, 8.25, 9.23, 3.65, 20.35, '');
    for (const level of [0, 1, 2]) {
      const y = 8.9 + level * .6, w = .86 + level * .55, z = 3.42 - level * .81;
      b.tint(level === 1 ? DARK : WOOD).box('floodlit', x - w, x + w, y, y + .55, z, 6.75, '');
      b.tint('#b78049').box('floodlit', x - .38, x + .38, y + .48, y + .8, z - .37, 5.4);
    }
  }
  for (const z of [5.92, 12, 18]) {
    b.tint(WOOD).box('floodlit', -11.65, 11.65, 7.6, 8.4, z - .43, z + .43, '');
    b.tint(DARK).box('wall', -11.65, 11.65, 8.42, 9.14, z - .57, z + .57, '');
  }
  for (const x of [-6.73, 0, 6.73]) paperLamp(b, x, 7.62, 6.25, false, 1.7);
  b.tint(DARK).box('wall', -10.5, 10.5, 9.14, 13.15, 5.5, 18.5, '');
  skirt(b, 12, 15.6, 11.55, 10.55, 2.42, 5.1);
  b.tint(WOOD).box('floodlit', -11.6, 11.6, 13, 13.49, 4.85, 19.15);
  b.tint('#cab397').box('tsuiji', -9, 9, 13.49, 18.84, 6.3, 17.7);
  for (const x of [-6, 0, 6]) {
    b.tint(DARK).front('wall', x - 2.55, x + 2.55, 13.49, 18.44, 6.24);
    for (let i = -3; i <= 3; i++) {
      const u = x + i * .68;
      b.tint('#a47c54').front('floodlit', u - .12, u + .12, 14, 18.28, 6.19);
    }
  }
  for (const x of [-9, -3, 3, 9]) {
    b.tint(WOOD).box('floodlit', x - .37, x + .37, 13.49, 18.81, 5.94, 18.06);
    for (const i of [0, 1, 2]) {
      const y = 17.6 + .56 * i, w = .76 + .46 * i;
      b.tint(WOOD).box('floodlit', x - w, x + w, y, y + .54, 4.32 - .78 * i, 6, '');
    }
  }
  for (const y of [13.93, 14.6]) {
    b.tint('#aa6b3b').box('floodlit', -11.94, 11.94, y, y + .17, 4.93, 5.14);
    for (const x of [-11.4, 11.4]) b.box('floodlit', x - .1, x + .1, y, y + .17, 5.14, 19.1);
  }
  for (let i = -12; i <= 12; i++) {
    const x = i * .95;
    b.tint(WOOD).box('floodlit', x - .09, x + .09, 13.49, 14.94, 4.9, 5.15);
    if (i % 3 === 0) b.tint(BRASS).box('metal', x - .13, x + .13, 14.94, 15.15, 4.9, 5.15);
  }
  honbyoPlaque(b);
  b.tint(DARK).box('wall', -10, 10, 18.74, 22.25, 6.74, 17.26, '');
  skirt(b, 12, 14.7, 10.6, 19.25, 3, 5.4);
  b.tint(TILE).gableRoof('roof', -9.3, 9.3, 6.8, 17.2, 22.25, 4.12, 0);
  b.tint('#dfceb1').gableEnds('tsuiji', -9.3, 9.3, 6.8, 17.2, 22.25, 4.12);
  b.tint('#343641').box('roof', -9.92, 9.92, 26.18, 26.73, 11.63, 12.37);
  for (const x of [-9.7, 9.7]) b.tint(TILE).box('roof', x - .33, x + .33, 26.1, 27, 11.47, 12.53);
  // Roofed side galleries tie the gate into the lower boundary wall.
  for (const s of [-1, 1]) {
    const a = s < 0 ? -19 : 10, c = s < 0 ? -10 : 19;
    b.tint('#cec2a8').box('tsuiji', a, c, .1, 4.1, 5, 8.2);
    b.tint(TILE).gableRoof('roof', a, c, 5, 8.2, 4.1, 1.27, .75);
    for (let i = 0; i < 4; i++) {
      const x = s * (10.63 + 2.7 * i);
      b.tint(WOOD).box('wall', x - .17, x + .17, .12, 4.1, 4.74, 5.21);
    }
    b.tint(DARK).box('wall', a, c, 3.31, 3.8, 4.37, 5.2);
  }
}

/** The smaller Amida-dō gate, with an undulating karahafu in cypress bark. */
export function higashiAmidaGate(b: CityMeshBuilder): void {
  b.tint('#b5aaa0').box('stone', -5, 5, 0, .58, -3, 3);
  for (const x of [-3, 3]) {
    for (const z of [-1.8, 1.8]) {
      b.tint('#7b7067').cylinder('stone', x, .58, z, .61, .36);
      b.tint(WOOD).cylinder('floodlit', x, .94, z, .43, 5.7, 8);
    }
    b.tint(DARK).box('wall', x - .47, x + .47, 5.85, 6.4, -3.55, 3.55, '');
    b.tint(WOOD).box('floodlit', x - 1.24, x + 1.24, 6.4, 6.95, -3, 3, '');
  }
  b.tint(WOOD).box('floodlit', -4.7, 4.7, 5.29, 5.97, -2, 2, '');
  b.tint(DARK).box('wall', -4.45, 4.45, 5.92, 7.4, -1.88, 1.88, '');
  b.tint('#4f3930').gableRoof('roof', -4.94, 4.94, -3.23, 3.23, 7.32, 3.48, .55);
  b.tint('#8a6543').gableEnds('wall', -4.94, 4.94, -3.23, 3.23, 7.32, 3.48);
  b.tint('#352a26').box('wall', -5.53, 5.53, 10.61, 11, -.29, .29);
  const crown = (t: number) => 7.39 + 2.55 * Math.cos(t * Math.PI / 2) ** 4 + t ** 6 * .55;
  for (let i = -10; i < 10; i++) {
    const a = .52 * i, c = .52 * (i + 1), y = crown(i / 10), h = crown((i + 1) / 10);
    const n = Math.hypot(.52, h - y);
    b.tint('#5b4333').face('wall', [[a, y, -4.1], [c, h, -4.1], [c, h, 0], [a, y, 0]], [(y - h) / n, .52 / n, 0]);
    b.tint('#b48550').face('floodlit', [[a, y, -4.1], [c, h, -4.1], [c, h - .45, -4.1], [a, y - .45, -4.1]], [0, 0, -1]);
    b.tint(DARK).face('wall', [[a, y - .45, -4], [c, h - .45, -4], [c, 6.62, -4], [a, 6.62, -4]], [0, 0, -1]);
  }
  b.tint(DARK).flat('wall', -5, 5, -4, 3.23, 6.62, -1);
  paperLamp(b, 0, 5.32, -1.79, false, 1.2);
}
