import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WALL_PATTERN } from './geometry';
import { paintedFront, paintedSide } from './painted-shops';
import { shopTileIndex, shopTilePrint } from './shop-tiles';
import { siteBoard } from './signs';
import { paperLamp } from './town-eaves';
import { face } from './valley-bank';

const POST = '#4d2a20', CEDAR = '#8d4e2b', TILE = '#394554', GOLD = '#efb869';
const sides = [-1, 1] as const;

/** Cut the three upright characters from the existing Nikkō carving shop fascia.
 * Stand the marker at the downhill corner so the inscription faces the climb. */
function carvingSign(b: CityMeshBuilder): void {
  b.tint('#776b5b').box('stone', -8.62, -7.6, .04, .49, .31, 2.1);
  for (const z of [.61, 1.79]) {
    b.tint(POST).box('wall', -8.19, -7.95, .49, 5.67, z - .12, z + .12);
    b.tint('#312926').box('metal', -8.22, -7.92, .49, .88, z - .15, z + .15);
  }
  b.tint(CEDAR).box('wall', -8.33, -7.83, 1.17, 5.54, .42, 1.98, '');
  b.tint('#3b241a').side('wall', -8.35, .51, 1.89, 1.27, 5.44, -1);
  const [u, v, right, top] = siteBoard('nikkoWood'), step = (right - u) * 45 / 255;
  for (let i = 0; i < 3; i++) {
    const centre = (right + u) / 2 + (i - 1) * step, y = 4.62 - i * 1.26;
    b.print = [centre - step / 2, v, centre + step / 2, top];
    b.tint('#ffefcf').side('sign', -8.37, .66, 1.74, y - .63, y + .63, -1);
  }
  b.tint('#322f2b').box('metal', -8.71, -7.44, 5.53, 5.7, .26, 2.14, '');
  b.colour.setRGB(1.37, .77, .29);
  b.flat('lamp', -8.64, -8.38, .51, 1.89, 5.51, -1);
}

/** Shallow lacquer bowls with a gold lip and a hollow interior. */
function bowl(b: CityMeshBuilder, x: number, y: number, z: number, r: number, finish: string): void {
  const point = (i: number, radius: number, height: number): Vec3 => {
    const theta = i * Math.PI / 4;
    return [x + r * radius * Math.cos(theta), y + r * height, z + r * radius * Math.sin(theta)];
  };
  for (let i = 0; i < 8; i++) {
    const a = point(i, 1, .81), c = point(i + 1, 1, .81);
    face(b.tint(finish), 'metal', [point(i, .4, 0), point(i + 1, .4, 0), c, a], [a[0] - x, 0, a[2] - z]);
    face(b.tint(GOLD), 'metal', [a, c, point(i + 1, .86, .81), point(i, .86, .81)]);
    face(b.tint('#52221c'), 'metal', [point(i, .86, .81), point(i + 1, .86, .81), [x, y + r * .23, z]]);
  }
}

/** The open end bay shows wood at different stages of work. Stacked planks
 * and rough blanks sit just outside the bench, below the raised shutters. */
function workshop(b: CityMeshBuilder): void {
  b.print = shopTilePrint(shopTileIndex('brushes'));
  b.colour.setRGB(.28, .94, .58);
  b.side('shop', -6.48, 2.64, 7.48, .39, 3.03, -1);
  for (const z of [3.24, 6.43]) {
    b.tint(POST).box('wall', -7.58, -6.66, .23, .97, z - .13, z + .13);
    b.tint('#ce9052').box('wall', -7.94, -7.65, .92, 1.15, z - .26, z + .26);
  }
  b.tint('#c9935e').box('wall', -7.78, -6.55, .97, 1.13, 2.84, 6.95, '');
  b.tint('#724732').box('wall', -7.55, -6.96, 1.13, 1.23, 3.72, 5.69);
  for (let i = 0; i < 3; i++) {
    const r = .26 - i * .017;
    b.tint(i % 2 ? '#e5ae73' : '#d39a54').cylinder('wall', -7.19, 1.13 + i * .125, 6.39, r, .125, 10);
  }
  // Pale end grain and narrow stickers separating the boards as they dry.
  for (let j = 0; j < 9; j++) {
    const z = 8.08 + j % 3 * .14, y = .257 + j * .123;
    for (const v of [8.62, 11.24]) b.tint(POST).box('wall', -7.71, -6.69, y - .027, y, v, v + .063, 'bt');
    b.tint(j % 2 ? CEDAR : '#ac693f').box('wall', -7.77 + j % 2 * .11, -6.62, y, y + .096, z, z + 3.64);
    b.tint('#e8b679').front('wall', -7.66, -6.63, y, y + .096, z - .009);
  }
  for (let i = 0; i < 6; i++) {
    const z = 7.82 + i * .78;
    b.tint(POST).box('wall', -6.6, -6.43, 1.51, 3.12, z - .051, z + .051);
    paintedSide(b, 'slats', -6.48, z, z + .76, 1.52, 3.08, -1);
  }
  b.tint('#343333').box('metal', -7.56, -7.41, 2.77, 2.91, 3, 7.21, '');
  b.colour.setRGB(1.42, .96, .54);
  b.flat('lamp', -7.525, -7.445, 3.13, 7.08, 2.749, -1);
}

function shopfront(b: CityMeshBuilder): void {
  for (const s of sides) {
    const x = 3.94 * s;
    b.print = shopTilePrint(shopTileIndex(s < 0 ? 'lacquer' : 'souvenirs'));
    b.colour.setRGB(.24, 1, .52);
    b.front('shop', x - 2.42, x + 2.42, .45, 3.11, 2.535);
    for (const side of sides) {
      const u = x + side * 1.87;
      b.tint(POST).box('wall', u - .08, u + .08, .23, 1.65, 1.63, 2.32);
    }
    for (const y of [.91, 1.53]) {
      b.tint('#b76e3d').box('wall', x - 2.07, x + 2.07, y - .08, y, 1.58, 2.34, '');
      for (let i = -2; i <= 2; i++) {
        const u = x + i * .696;
        if (s < 0) bowl(b, u, y, 1.95, y < 1 ? .264 : .198, i % 2 ? '#c34222' : '#713824');
        else {
          b.tint(i % 2 ? '#894229' : '#bb6b30').box('wall', u - .251, u + .251, y, y + .26, 1.71, 2.28);
          b.tint('#e2934b').box('wall', u - .26, u + .26, y + .26, y + .33, 1.68, 2.31);
          b.tint(GOLD).front('metal', u - .072, u + .072, y + .17, y + .3, 1.661);
        }
      }
    }
    b.tint(POST).box('wall', x - 2.43, x + 2.43, 2.71, 2.85, 2.23, 2.6);
    for (const u of [x - 2.43, x, x + 2.43]) b.box('wall', u - .069, u + .069, .24, 3.06, 2.3, 2.59);
    b.box('wall', s * 1.56 - .036, s * 1.56 + .036, 2.81, 3.04, 1.29, 1.38, 'bt');
    paperLamp(b, s * 2.2, 3.01, 1.01, false, 1.04, true);
    b.beacon(s * 2.2, 2.45, .83, 1.45, .62, .19, .45);
  }
  paintedFront(b, 'counter', -1.41, 1.41, .24, 2.91, 2.52, 1.52);
  b.tint(POST).box('wall', -1.7, 1.7, 2.79, 2.86, 1.29, 1.37);
  // Indigo split curtain. The small gold diamonds follow the hem.
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * .61, y = 1.81 + .034 * Math.sin(i * 2), z = 1.25 + .02 * (i % 2);
    b.tint(i % 2 ? '#223854' : '#2c4465').box('wall', x - .292, x + .292, y, 2.81, z, z + .045);
    b.tint('#e1cfac').front('wall', x - .292, x + .292, y + .061, y + .094, z - .009);
    b.tint(GOLD).face('metal', [[x, y + .31, z - .01], [x - .16, y + .46, z - .01],
      [x, y + .61, z - .01], [x + .16, y + .46, z - .01]], [0, 0, -1]);
  }
  b.tint(POST).box('wall', -2.38, 2.38, 2.83, 4.02, .17, .39, '');
  b.print = siteBoard('nikkoWood');
  b.tint('#ffefd4').front('sign', -2.3, 2.3, 2.91, 3.94, .146);
}

function upperStorey(b: CityMeshBuilder): void {
  b.tint('#eed9b5').box('wall', -6.44, 6.44, 3.48, 7.11, 2.6, 12.54);
  b.gableEnds('wall', -6.44, 6.44, 2.6, 12.54, 7.11, 2.79);
  for (let i = 0; i < 6; i++) {
    const x = 2.1 * i - 6.3;
    paintedFront(b, i % 3 ? 'shoji' : 'slats', x, x + 2.1, 4.33, 6.25, 2.58, 1.25);
    for (let k = 0; k < 4; k++) {
      const u = x + .525 * k;
      b.tint(POST).box('wall', u - .03, u + .03, 4.33, 6.27, 2.43, 2.63, 'bk');
    }
  }
  for (let i = 0; i < 5; i++) {
    const z = 2.78 + i * 1.91;
    paintedSide(b, i % 2 ? 'shoji' : 'slats', -6.47, z, z + 1.91, 4.35, 6.24, -1, 1.29);
    for (let k = 0; k < 4; k++) {
      const v = z + .4775 * k;
      b.tint(POST).box('wall', -6.63, -6.43, 4.33, 6.27, v - .031, v + .031, 'br');
    }
  }
  for (const h of [4.19, 5.82, 6.24, 6.9]) {
    b.tint(POST).box('wall', -6.68, 6.68, h, h + .143, 2.37, 2.61);
    b.box('wall', -6.68, -6.39, h, h + .143, 2.37, 12.69);
  }
  for (let j = -3; j <= 3; j++) {
    const z = 7.57 + j * 1.43;
    b.tint(POST).box('wall', -6.62, -6.42, 6.94, 9.9 - .805 * Math.abs(j), z - .078, z + .078);
  }
  b.tint('#392822').box('wall', -6.66, -6.45, 7.33, 8.62, 6.19, 8.95);
  for (let i = 0; i < 6; i++) b.tint(CEDAR).side('wall', -6.69, 6.34, 8.8, 7.46 + i * .18, 7.54 + i * .18, -1);
  // A flower carved in relief on the vent, each petal split along its centre.
  const rosette = (i: number, r: number, x: number): Vec3 =>
    [x, 7.99 + Math.cos(i * Math.PI / 8) * r, 7.57 + Math.sin(i * Math.PI / 8) * r];
  const tip = (j: number) => j % 2 ? rosette(j, .31, -6.74) : rosette(j, .56, -6.85);
  for (let i = 0; i < 16; i++) {
    const a = rosette(i, .7, -6.72), c = rosette(i + 1, .7, -6.72);
    face(b.tint('#452518'), 'wall', [rosette(0, 0, -6.72), a, c], [-1, 0, 0]);
    face(b.tint('#d7944e'), 'wall', [a, c, rosette(i + 1, .64, -6.75), rosette(i, .64, -6.75)], [-1, 0, 0]);
    face(b.tint(i % 2 ? GOLD : '#a85825'), 'wall', [rosette(0, 0, -6.79), tip(i), tip(i + 1)], [-1, 0, 0]);
  }
}

function roof(b: CityMeshBuilder): void {
  b.tint(TILE).gableRoof('roof', -6.48, 6.48, 2.6, 12.54, 7.11, 2.79, .83);
  b.tint('#595c5e').box('roof', -7.21, 7.21, 9.73, 10.12, 7.32, 7.82, '');
  for (const s of sides) {
    const z = 7.57 + s * 5.8, eave = 6.71;
    b.tint(POST).box('wall', -7.01, 7.01, eave - .11, eave + .055, z - .081, z + .081);
    for (const end of sides) b.face('wall', [[end * 6.978, eave, z], [end * 6.978, 9.9, 7.57],
      [end * 6.978, 9.62, 7.57], [end * 6.978, eave - .28, z]], [end, 0, 0]);
    // The grade puts the driver's eye below the far verge, looking up at its underside.
    face(b.tint('#392822'), 'wall', [[-6.978, eave - .28, z], [6.978, eave - .28, z],
      [6.978, 9.62, 7.57], [-6.978, 9.62, 7.57]], [0, -1, 0]);
    for (let j = -15; j <= 15; j++) {
      const x = j * .449;
      face(b.tint('#63707b'), 'roof', [[x - .027, eave + .014, z], [x + .027, eave + .014, z],
        [x + .027, 9.932, 7.57], [x - .027, 9.932, 7.57]]);
    }
  }
  // Two shed roofs wrap around the exposed corner, meeting on a hip.
  const a: Vec3 = [-7.75, 3.07, .41], c: Vec3 = [-6.43, 3.96, 2.6];
  face(b.tint(TILE), 'roof', [a, [7.34, 3.07, .41], [7.34, 3.96, 2.6], c]);
  face(b, 'roof', [a, c, [-6.43, 3.96, 12.71], [-7.75, 3.07, 12.71]]);
  b.tint(POST).box('wall', -7.76, 7.35, 2.91, 3.08, .38, .61, '');
  b.box('wall', -7.76, -7.52, 2.91, 3.08, .38, 12.71, '');
  b.face('wall', [[7.34, 3.07, .41], [7.34, 3.96, 2.6], [7.34, 3.01, 2.6]], [1, 0, 0]);
  b.colour.setRGB(.86, .53, .27);
  b.soffit(-6.5, 7.34, .61, 2.6, 3.01);
  b.soffit(-7.52, -6.5, .61, 12.71, 3.01);
}

/** An independent woodcarver's house facing Route 120, with its workshop
 * on the downhill gable and finished wares under the street canopy. */
export function nikkoCarver(b: CityMeshBuilder): void {
  const { print, pattern } = b;
  b.pattern = WALL_PATTERN.plain;
  b.tint('#746854').box('stone', -8.79, 8.48, -2.2, .04, .04, 13.08);
  // Four courses of cut stone rise from the sloping walk to the level forecourt.
  for (let i = 0; i < 4; i++) {
    const z = -1.38 + i * .355;
    b.tint('#b5a795').box('stone', -1.84, 1.84, -.94, .04 - (3 - i) * .13, z, z + .355, 'bk');
  }
  b.tint('#947f67').box('stone', -7.95, 7.55, .04, .23, 1.07, 12.91);
  b.tint('#716255').box('stone', -1.84, 1.84, .04, .137, .42, 1.15);
  b.tint(CEDAR).box('wall', -6.44, 6.44, .23, 3.48, 2.6, 12.54);
  for (const s of sides) {
    const x = s * 6.43;
    b.tint(POST).box('wall', x - .095, x + .095, .23, 7.03, 2.36, 2.62);
    b.box('wall', x - .08, x + .08, .23, 3.04, 1.12, 1.29);
    b.tint('#925236').cylinder('wall', x, .04, .64, .426, .51, 8);
    b.tint('#48312a').cylinder('metal', x, .46, .64, .44, .071, 8);
    b.plant(FLORA_KIND.bush, x, .51, .64, x, .82, .19, .38, .079, s + 7);
  }
  upperStorey(b);
  roof(b);
  workshop(b);
  shopfront(b);
  carvingSign(b);
  b.print = print;
  b.pattern = pattern;
}
