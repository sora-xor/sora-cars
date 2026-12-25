import { WALL_PATTERN, type CityMeshBuilder, type Vec3 } from './geometry';
import { paintedQuad, type InnArt } from './painted-shops';
import { signIndex, signPrint } from './signs';

const brass = '#dcb577', iron = '#393337', enamel = '#376561', cream = '#ffe3ae';
const tile = '#935344', milk = '#edd4ac', claret = '#712c36';

/** A fictional kissaten at the west end of Marutamachi Bridge. Two glazed
 * dining floors wrap the corner. The clock can be read from both streets. */
function clock(b: CityMeshBuilder, river: boolean) {
  const p = (x: number, y: number, d: number): Vec3 =>
    river ? [12.96 + d, 12.68 + y, 2.19 - x] : [10.59 + x, 12.68 + y, -.18 - d];
  const out: Vec3 = river ? [1, 0, 0] : [0, 0, -1];
  const rim = (i: number, r: number, d: number) =>
    p(r * Math.sin(i * Math.PI / 12), r * Math.cos(i * Math.PI / 12), d);
  for (let i = 0; i < 24; i++) {
    b.tint(brass).face('floodlit', [rim(i, 1.79, 0), rim(i+1, 1.79, 0),
      rim(i+1, 1.57, .24), rim(i, 1.57, .24)], out);
    b.colour.setRGB(2.16, 1.42, .67);
    b.face('lamp', [rim(i, 1.57, .24), rim(i+1, 1.57, .24), p(0, 0, .24)], out);
  }
  const hand = (i: number, start: number, end: number, width: number, d: number) => {
    const s = Math.sin(i * Math.PI / 6), c = Math.cos(i * Math.PI / 6);
    const v = (r: number, w: number) => p(s*r + c*w, c*r - s*w, d);
    b.tint(iron).face('wall', [v(start, -width), v(start, width), v(end, width), v(end, -width)], out);
  };
  for (let i = 0; i < 12; i++) hand(i, i % 3 === 0 ? 1.04 : 1.22, 1.49, .075, .275);
  hand(5.16, -.22, .93, .113, .29);
  hand(2, -.31, 1.17, .074, .31);
}

/** Each wing meets the square tower on the corner. Alternate the room
 * prints under the transoms and carry the sunshades over the pavement. */
function wing(b: CityMeshBuilder, river: boolean) {
  const n = river ? 4 : 5, width = river ? 3.47 : 4.04;
  const p = (u: number, y: number, d: number): Vec3 =>
    river ? [12.55 + d, y, 18.47 - u] : [-12.32 + u, y, .44 - d];
  const out: Vec3 = river ? [1, 0, 0] : [0, 0, -1];
  const panel = (a: number, c: number, y: number, h: number, d: number) =>
    [p(a, y, d), p(c, y, d), p(c, h, d), p(a, h, d)] as const;
  const art: InnArt[] = ['counter', 'tea', 'lounge', 'corner', 'dining'];
  for (let i = 0; i < n; i++) {
    const l = width*i, r = l+width;
    for (const floor of [0, 1]) {
      const y = floor ? 5.59 : .63, h = floor ? 8.5 : 3.49;
      const panes = panel(l+.22, r-.22, y, h, .04);
      paintedQuad(b, art[(i+2*floor+(river ? 1 : 0)) % art.length]!, panes, out, floor ? .98 : 1.19);
      b.tint(iron);
      for (let k = 0; k <= 4; k++) {
        const x = l+.21+(width-.42)*k/4;
        b.face('metal', panel(x-.044, x+.044, y, h, .096), out);
      }
      b.face('metal', panel(l+.18, r-.18, h-.52, h-.43, .11), out);
      b.tint(brass).face('floodlit', panel(l+.14, r-.14, y-.15, y+.01, .23), out);
      b.tint(cream).face('floodlit', panel(l+.14, r-.14, h, h+.09, .21), out);
    }
    const [x,,z] = p(l, 0, .11);
    b.tint(milk).box('floodlit', x-.18, x+.18, .27, 9.3, z-.18, z+.18, 'bt');
    b.tint(enamel).box('metal', x-.24, x+.24, .11, 1.02, z-.24, z+.24, 'b');
    // Stripe direction follows the slope. A line of bulbs is tucked
    // behind the oxblood valance, bright from below on the bridge.
    for (let k = 0; k < 9; k++) {
      const a = l+.1+(width-.2)*k/9, c = l+.1+(width-.2)*(k+1)/9;
      b.tint(k % 3 === 1 ? cream : claret);
      b.face('wall', [p(a, 3.84, .08), p(c, 3.84, .08), p(c, 3.14, 1.63), p(a, 3.14, 1.63)],
        [out[0]*.412, .911, out[2]*.412]);
      b.face('floodlit', panel(a, c, 2.83, 3.15, 1.63), out);
    }
    b.colour.setRGB(1.24, .48, .14);
    b.face('lamp', panel(l+.15, r-.15, 2.79, 2.84, 1.58), out);
    for (let k = 0; k < 3; k++) {
      const [u,,v] = p(l+width*(k+.5)/3, 0, .72);
      b.tint(iron).cylinder('metal', u, 2.46, v, .036, .69, 5, false);
      b.colour.setRGB(2.52, 1.2, .36);
      b.cylinder('lamp', u, 2.18, v, .18, .37, 8);
    }
  }
  const mid = n*width/2;
  b.tint(brass).face('floodlit', panel(mid-3.29, mid+3.29, 3.71, 5.24, .71), out);
  b.print = signPrint('fascia', signIndex('fascia', '喫茶 白鳥'));
  b.tint('#fff2cb').face('sign', panel(mid-3.14, mid+3.14, 3.79, 5.16, .75), out);
}

export function kamoCafe(b: CityMeshBuilder) {
  const { print, pattern } = b;
  b.pattern = WALL_PATTERN.brick;
  b.tint(tile).box('wall', -12.55, 12.55, -.37, 9.62, .44, 18.75, 'b');
  b.pattern = WALL_PATTERN.plain;
  b.tint('#85796e').box('granite', -12.89, 13.09, -.37, .27, -.69, 19.05, 'b');
  for (const h of [3.89, 4.94, 9.14]) {
    b.tint(enamel).box('metal', -12.87, 12.87, h, h+.28, .08, 19);
    b.tint(brass).box('floodlit', -12.92, 12.92, h+.26, h+.34, .04, 19.03);
  }
  b.tint('#304d53').gableRoof('roof', -12.7, 12.7, .31, 18.89, 9.59, 2.54, .68);
  b.tint(milk).gableEnds('floodlit', -12.7, 12.7, .31, 18.89, 9.59, 2.54);
  for (const river of [true, false]) wing(b, river);
  // Limestone corner tower, stepped parapet, copper cap and finial.
  const x = 10.59, z = 2.19;
  b.tint(milk).box('floodlit', 8.24, 12.94, .26, 14.98, -.16, 4.54, 'b');
  for (const y of [4.1, 9.29, 10.35, 14.9]) {
    b.tint(enamel).box('metal', x-2.6, x+2.6, y, y+.21, z-2.6, z+2.6);
    b.tint(brass).box('floodlit', x-2.64, x+2.64, y+.21, y+.3, z-2.64, z+2.64);
  }
  for (let i = -1; i <= 1; i++) {
    const u = x + i*1.18, v = z + i*1.18;
    for (const y of [.42, 5.23]) {
      b.tint(iron).front('metal', u-.51, u+.51, y, y+3.19, -.195);
      b.side('metal', 12.99, v-.51, v+.51, y, y+3.19, 1);
      b.colour.setRGB(1.29, .59, .19);
      for (const h of [.15, 1.44, 2.71]) {
        const top = y + Math.min(h+1.16, 3.08);
        b.front('lamp', u-.38, u+.38, y+h, top, -.22);
        b.side('lamp', 13.02, v-.38, v+.38, y+h, top, 1);
      }
    }
  }
  clock(b, true);
  clock(b, false);
  for (let i = 0; i < 4; i++) {
    const a = i*Math.PI/2;
    const tip = (dx: number): Vec3 => [x+dx*Math.cos(a)-2.53*Math.sin(a), 15.19, z+dx*Math.sin(a)+2.53*Math.cos(a)];
    b.tint('#426964').face('metal', [tip(-2.53), tip(2.53), [x, 17.73, z]], [-.707*Math.sin(a), .707, .707*Math.cos(a)]);
  }
  b.tint(brass).cylinder('metal', x, 17.56, z, .096, 1.32, 8);
  b.tint(cream).cylinder('floodlit', x, 17.69, z, .24, .36, 8);
  b.pattern = pattern;
  b.print = print;
}
