import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { hipGable } from './hip-gable';
import { gardenLantern, shrineHall, torii } from './nara-roadside';
import { placed } from './placed';
import { siteBoard } from './signs';
import { paperLamp } from './town-eaves';

/**
 * Two Kyoto sites of 1986: the Central Post Office beside the station, opened on 2 October 1961 and enlarged in 1983, and
 * the Kumano shrine at the Higashiōji corner of Marutamachi-dōri. Outlines are OpenStreetMap's; six storeys and 40 m are
 * published. The facades are read off photographs of 2007-2022, so what was altered between is not known
 * (world/research/routes/kyoto-1986.md).
 */
type Random = () => number;
const CONCRETE = '#8d867b', LEDGE = '#a39c90', DARK = '#33373a', GLASS = '#46535a', RUST = '#8f6d5c', RIBBED = '#bfb9ab', TILE = '#dfddd6';
const OLD = { x0: -4.5, x1: 60, z0: 41, z1: 92.2, storey: 5.2, reach: 2 } as const;

/**
 * One face of the 1961 building, drawn facing -z with its middle at x = 0: columns, glass between them, and the deep
 * concrete ledges, their undersides sloping back to the wall. The front has whole bays of glass; the rest small windows.
 */
function ledged(b: CityMeshBuilder, random: Random, width: number, bays: number, front: boolean): void {
  const h = width / 2, w = width / bays, s = OLD.storey, r = OLD.reach, top = 6 * s;
  b.tint('#6e675e').front('wall', -h, h, -1.2, top, 0);
  for (let i = 0; i <= bays; i++) { const x = Math.min(h - .5, Math.max(-h + .5, -h + i * w)); b.tint(CONCRETE).box('wall', x - .5, x + .5, -1, top, -.45, 0, 'btk'); }
  for (let floor = 0; floor < 6; floor++) {
    const y = floor * s;
    if (floor > 1) { // The ledge under this floor.
      b.tint(LEDGE).face('wall', [[-h - r, y - .42, -r], [h + r, y - .42, -r], [h + r, y, -r], [-h - r, y, -r]], [0, 0, -1]);
      b.face('wall', [[-h - r, y, -r], [h + r, y, -r], [h, y, 0], [-h, y, 0]], [0, 1, 0]);
      b.tint('#7f786e').face('wall', [[-h - r, y - .42, -r], [h + r, y - .42, -r], [h, y - 1.15, 0], [-h, y - 1.15, 0]], [0, -.94, -.34]);
    }
    for (let i = 0; i < bays; i++) {
      const x = -h + (i + .5) * w, end = i === 0 || i === bays - 1;
      if (front) {
        // The four middle bays of the second to fourth floors are one sheet of glass, carried past the columns.
        const sheet = !end && floor > 0 && floor < 4, a = x - w / 2 + (sheet ? 0 : .75), c = x + w / 2 - (sheet ? 0 : .75), z = sheet ? -.55 : -.06;
        const low = y + (floor === 0 ? .3 : sheet ? .25 : .95), high = y + (floor === 0 ? 3.7 : 3.95);
        b.window = [random(), floor ? WINDOW_KIND.office : WINDOW_KIND.lobby]; b.tint(GLASS).front('glass', a, c, low, high, z);
        b.tint(DARK); for (let k = sheet ? 0 : 1; k < 4; k++) b.front('metal', a + (c - a) * k / 4 - .05, a + (c - a) * k / 4 + .05, low, high, z - .04);
        b.front('metal', a, c, low + (high - low) * .36 - .05, low + (high - low) * .36 + .05, z - .05);
      } else for (const u of [-.25, .25]) {
        if (floor === 0 && (i + (u > 0 ? 1 : 0)) % 3) { b.tint('#565a5b').front('metal', x + u * w - 1.6, x + u * w + 1.6, .1, 3.5, -.05); continue; }
        b.window = [random(), WINDOW_KIND.office]; b.tint(GLASS).front('glass', x + u * w - 1.25, x + u * w + 1.25, y + 1.35, y + 3.25, -.05);
        b.tint(DARK).front('metal', x + u * w - .04, x + u * w + .04, y + 1.35, y + 3.25, -.08);
      }
    }
  }
  b.tint(LEDGE).face('wall', [[-h - r, top - .42, -r], [h + r, top - .42, -r], [h + r, top + .35, -r], [-h - r, top + .35, -r]], [0, 0, -1]);
  b.tint('#7f786e').face('wall', [[-h - r, top - .42, -r], [h + r, top - .42, -r], [h, top - 1.15, 0], [-h, top - 1.15, 0]], [0, -.94, -.34]);
}

/** The 1961 building, its front to the station plaza on the east. */
function postOffice1961(b: CityMeshBuilder, random: Random): void {
  const { x0, x1, z0, z1, storey, reach } = OLD, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, top = 6 * storey;
  placed(b, x1, 0, cz, -Math.PI / 2, () => {
    ledged(b, random, z1 - z0, 6, true);
    // The name in metal letters, in Japanese across the top floor and in English under it, and on the panels by the doors.
    const print = b.print, w = (z1 - z0) / 6;
    b.tint('#ffffff'); b.print = siteBoard('kyotoPost'); b.front('sign', -4.4, 4.4, 5 * storey + 1.5, 5 * storey + 3.7, -.2);
    b.print = siteBoard('kyotoPostEnglish'); b.front('sign', -5, 5, 4 * storey + .02, 4 * storey + .92, -.2);
    b.tint(DARK); for (const s of [-1, 1]) b.box('metal', s * 2.5 * w - 3.2, s * 2.5 * w + 3.2, 3.85, 5.5, -.75, 0, 'k');
    b.tint('#ffffff'); b.print = siteBoard('kyotoPost'); for (const s of [-1, 1]) b.front('sign', s * 2.5 * w - 2.8, s * 2.5 * w + 2.8, 4, 5.35, -.78);
    b.print = print;
  });
  placed(b, x0, 0, cz, Math.PI / 2, () => ledged(b, random, z1 - z0, 6, false));
  placed(b, cx, 0, z0, 0, () => ledged(b, random, x1 - x0, 7, false));
  placed(b, cx, 0, z1, Math.PI, () => ledged(b, random, x1 - x0, 7, false));
  b.tint('#b1aca0').flat('roof', x0 - reach, x1 + reach, z0 - reach, z1 + reach, top + .35);
  b.tint(CONCRETE).box('wall', 14, 40, top + .3, top + 8.4, 56, 78, 'b'); b.box('wall', 40, 50, top + .3, top + 3.6, 60, 74, 'b');
  b.tint('#a7aaab'); for (const z of [62, 66, 70]) b.cylinder('metal', x1 - 1, top + .3, z, .07, 6.5, 6, false);
}

/** The block added in 1983 along Shiokōji-dōri: seven bays between weathered piers, a ribbon of glass on every floor. */
function postOffice1983(b: CityMeshBuilder, random: Random): void {
  const x0 = -52.6, x1 = 15.2, z0 = 2.6, z1 = 46.8, bays = 7, w = (x1 - x0) / bays, first = 5.6, storey = 4.9, eave = first + 4 * storey + 2.3;
  b.tint('#a7a196').box('wall', x0, x1, first, eave, z0 + .5, z1, 'fbt');
  b.tint('#5f5a53').box('wall', x0, x1, -1.2, first, 10, z1, 'bt'); b.tint('#6b665f').flat('wall', x0, x1, z0, 10, first - .55, -1);
  b.tint('#ffeccb').soffit(x1 - w + 1, x1 - 1, z0 + 1, 9.5, first - .6);
  for (let floor = 0; floor < 4; floor++) {
    const y = first + floor * storey;
    b.pattern = WALL_PATTERN.seams; b.tint(RIBBED).box('wall', x0, x1, y - (floor ? 0 : .55), y + 2.3, z0 + .15, z0 + .5, 'tk'); b.pattern = WALL_PATTERN.plain;
    for (let i = 0; i < bays; i++) {
      const a = x0 + i * w + .6, c = a + w - 1.2;
      b.window = [random(), WINDOW_KIND.office]; b.tint('#3a4449').front('glass', a, c, y + 2.3, y + storey, z0 + .45);
      b.tint(DARK); for (let k = 1; k < 5; k++) b.front('metal', a + (c - a) * k / 5 - .05, a + (c - a) * k / 5 + .05, y + 2.3, y + storey, z0 + .4);
    }
  }
  // A narrow clerestory, set back under the flat eave.
  const high = first + 4 * storey;
  b.pattern = WALL_PATTERN.seams; b.tint(RIBBED).box('wall', x0, x1, high, high + .8, z0 + .15, z0 + .5, 'tk'); b.pattern = WALL_PATTERN.plain;
  b.window = [.2, WINDOW_KIND.dark]; b.tint('#30383c').front('glass', x0, x1, high + .8, eave, z0 + .47);
  b.tint(RUST); for (let i = 0; i <= bays; i++) { const x = x0 + i * w; b.box('wall', x - .6, x + .6, -1, eave, z0 - .45, z0 + .5, 'btk'); }
  b.tint(RIBBED).box('wall', x0 - .9, x1 + .9, eave, eave + .75, z0 - 1.5, z1 + .3, ''); b.tint('#aaa59a').flat('roof', x0 - .9, x1 + .9, z0 - 1.5, z1 + .3, eave + .77);
  b.tint('#a39d91').box('wall', -34, -14, eave + .7, eave + 4.6, 16, 34, 'b');
  // Blind end walls in the same red-brown panels, slotted under the eave.
  b.pattern = WALL_PATTERN.panels; b.tint(RUST);
  for (const [x, s] of [[x0 - .06, -1], [x1 + .06, 1]] as const) b.side('wall', x, z0 - .4, z1, -1, eave, s);
  b.pattern = WALL_PATTERN.plain; b.tint('#262a2c');
  for (const [x, s] of [[x0 - .1, -1], [x1 + .1, 1]] as const) for (let z = z0 + 3; z < z1 - 3; z += 4.4) b.side('metal', x, z, z + 1.6, eave - 2.2, eave - .5, s);
  // The open garage behind its planting, with the way out at the east end.
  b.tint('#8d877b').box('stone', x0, x1 - w, -.4, .75, .9, 2.1, 'b');
  for (let x = x0 + .8; x < x1 - w - .4; x += 1.25) b.plant(FLORA_KIND.bush, x, .65, 1.5, random() * 6.28, .85 + random() * .3, .1, .22, .06, Math.floor(random() * 1000));
  b.tint('#e6e2d6').box('floodlit', x1 - w + .8, x1 - .8, first - 1.6, first - .6, z0 + .2, z0 + .45, 'k');
}

/**
 * The office block on the north-east corner (日本生命京都ヤサカビル, eight storeys), listed as finished in January 1987: its
 * white tile was up by the autumn of 1986, no tenant was in, and the site fence is assumed still to stand round its foot.
 */
function yasakaBuilding(b: CityMeshBuilder): void {
  const x0 = 20, x1 = 60.4, z0 = 3.6, z1 = 36, r = 5, storey = 3.75, cuts = 6;
  const line: [number, number][] = [[x0, z1], [x0, z0]];
  for (let i = 0; i <= cuts; i++) { const a = i / cuts * Math.PI / 2; line.push([x1 - r + r * Math.sin(a), z0 + r - r * Math.cos(a)]); }
  line.push([x1, z1], [x0, z1]);
  const strip = (key: 'wall' | 'glass', y0: number, y1: number, inset: number) => {
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i]!, [cx, cz] = line[i + 1]!, l = Math.hypot(cx - ax, cz - az), n: Vec3 = [(cz - az) / l, 0, -(cx - ax) / l], dx = n[0] * inset, dz = n[2] * inset;
      b.face(key, [[cx - dx, y0, cz - dz], [ax - dx, y0, az - dz], [ax - dx, y1, az - dz], [cx - dx, y1, cz - dz]], n);
    }
  };
  const top = 8 * storey + .6;
  b.tint('#6f7478'); strip('wall', -1, top, .2);
  for (let floor = 0; floor < 8; floor++) {
    const y = floor * storey + .6;
    b.window = [.3, WINDOW_KIND.dark]; b.tint('#38424a'); strip('glass', y + 1.3, y + 3.1, .12);
    b.pattern = WALL_PATTERN.tile; b.tint(TILE); strip('wall', floor ? y - .65 : -1, y + 1.3, 0); b.pattern = WALL_PATTERN.plain;
  }
  b.pattern = WALL_PATTERN.tile; b.tint(TILE); strip('wall', top - .65, top + 1.1, 0); b.pattern = WALL_PATTERN.plain;
  b.tint('#b9b7b0').flat('roof', x0, x1 - r, z0, z1, top + .3); b.flat('roof', x1 - r, x1, z0 + r, z1, top + .3);
  b.tint(TILE).box('wall', 30, 42, top + .3, top + 4.6, 16, 28, 'b');
  b.pattern = WALL_PATTERN.sheet; b.tint('#e6e4dd');
  b.box('wall', x0 - .6, x1 + 1.1, -.4, 2.6, .9, .98, 'b'); b.box('wall', x1 + 1.02, x1 + 1.1, -.4, 2.6, .9, z1 + .6, 'b'); b.box('wall', x0 - .6, x0 - .52, -.4, 2.6, .9, z1 + .6, 'b');
  b.pattern = WALL_PATTERN.plain;
}

/** The post office's lot between Shiokōji-dōri and the station plaza. */
export function centralPostOffice(b: CityMeshBuilder, random: Random): void {
  b.tint('#6c6a66').flat('wall', -62, 62, .1, 98, .03); b.tint('#99958c').flat('wall', -62, 15.8, .1, 2.4, .05);
  postOffice1983(b, random); postOffice1961(b, random); yasakaBuilding(b);
}

const COPPER = '#72877b', WOOD = '#5a4334';

/** The curved gable (karahafu) of a porch, facing -z: its roof runs back from z0 to z1, highest over the middle. */
function curvedGable(b: CityMeshBuilder, half: number, eave: number, rise: number, z0: number, z1: number): void {
  const cuts = 12, y = (u: number) => eave + rise * (.5 + .5 * Math.cos(Math.PI * Math.min(1, Math.abs(u) * 1.12))) + rise * .16 * Math.max(0, Math.abs(u) - .7) / .3;
  for (let i = 0; i < cuts; i++) {
    const u = -1 + 2 * i / cuts, v = u + 2 / cuts, a = u * half, c = v * half, p = y(u), q = y(v), l = Math.hypot(c - a, q - p), up: Vec3 = [(p - q) / l, (c - a) / l, 0];
    b.tint(COPPER).face('roof', [[a, p, z0], [c, q, z0], [c, q, z1], [a, p, z1]], up);
    b.face('roof', [[a, p - .12, z0], [c, q - .12, z0], [c, q, z0], [a, p, z0]], [0, 0, -1]);
    b.tint('#4a372b').face('wall', [[a, p - .4, z0 + .04], [c, q - .4, z0 + .04], [c, q - .12, z0 + .04], [a, p - .12, z0 + .04]], [0, 0, -1]);
    b.face('wall', [[a, p - .3, z0], [c, q - .3, z0], [c, q - .3, z1], [a, p - .3, z1]], [-up[0], -up[1], 0]);
  }
}

/** The worship hall: boarded walls under a copper roof, hipped below and gabled above, and a curved porch before it. */
function worshipHall(b: CityMeshBuilder): void {
  const hx = 3.7, hz = 2.6, floor = .7, eave = 3.5;
  b.tint('#8f897c').box('stone', -hx - .7, hx + .7, -.6, .24, -hz - .9, hz + .6, 'b');
  b.tint('#d6cdb8').box('wall', -hx, hx, .24, eave + .1, -hz, hz, 'bt'); b.tint('#3a2a22').front('wall', -hx + .1, hx - .1, floor, eave - .5, -hz - .02);
  b.tint(WOOD);
  for (let i = 0; i <= 4; i++) { const x = -hx + i * hx / 2; for (const z of [-hz, hz]) b.box('wall', x - .1, x + .1, .24, eave, z - .1, z + .1, 'bt'); }
  for (const i of [0, 3]) for (let k = 0; k < 9; k++) { const x = -hx + i * hx / 2 + .2 + k * .18; b.box('wall', x, x + .05, floor + .5, eave - .55, -hz - .07, -hz - .03, 'btlr'); }
  b.box('wall', -hx - .15, hx + .15, eave - .5, eave - .28, -hz - .13, hz + .13, 'bt'); b.box('wall', -hx - .5, hx + .5, floor - .12, floor, -hz - .7, hz + .3, '');
  hipGable(b, { hx, hz, over: 1.25, eave, foot: 4.55, ridge: 6.3, gx: 2.9, gz: 1.75, roof: COPPER, edge: '#5f7167', under: '#3d2e26', gable: '#d6cdb8' });
  // The porch over the steps, on two posts, with the great white lanterns either side.
  curvedGable(b, 2.35, 2.95, .95, -hz - 3, -hz + .4);
  b.tint(WOOD); for (const x of [-1.75, 1.75]) b.box('wall', x - .11, x + .11, 0, 3, -hz - 2.5, -hz - 2.28, 'bt'); b.box('wall', -2.05, 2.05, 2.6, 2.86, -hz - 2.5, -hz - 2.28, '');
  for (let i = 0; i < 3; i++) b.tint('#9a9487').box('stone', -1.4, 1.4, -.1, floor - .2 - i * .18, -hz - 1 - i * .34, -hz - .6, 'kb');
  for (const x of [-2.75, 2.75]) paperLamp(b, x, 2.75, -hz - 1.1, false, 1.75);
}

/** A stone lion-dog on its pedestal, looking across the path. */
function lionDog(b: CityMeshBuilder, x: number, z: number, s: -1 | 1): void {
  b.tint('#918b7f').box('stone', x - .42, x + .42, -.2, .35, z - .5, z + .5, 'b'); b.tint('#9c968a').box('stone', x - .32, x + .32, .35, 1.15, z - .4, z + .4, 'b');
  b.tint('#87827a').box('stone', x - .17, x + .17, 1.15, 1.42, z - .1, z + .34, 'b'); b.box('stone', x - .16, x + .16, 1.15, 1.75, z - .22, z + .06, 'b');
  b.box('stone', x - .2 + s * .05, x + .2 + s * .05, 1.68, 2.05, z - .38, z + .02, ''); b.box('stone', x - .07, x + .07, 1.4, 1.85, z + .26, z + .42, '');
}

/**
 * The Kumano shrine (熊野神社): its main hall came from Shimogamo in 1835. A stone fence, torii and name pillar on the street,
 * the worship hall and the main hall behind it in line, under old evergreens. Photographs give the torii, the porch, the
 * lanterns and the lion-dogs; the distances between them are estimates.
 */
export function kumanoShrine(b: CityMeshBuilder, random: Random): void {
  const path = -1.5;
  b.tint('#a89c84').flat('wall', -16.4, 16.4, .5, 36, .03); b.tint('#bdb7a9').flat('wall', path - 1.7, path + 1.7, .1, 12.6, .05);
  // The stone fence: square posts on a kerb.
  for (const [a, c] of [[-16.3, path - 2.6], [path + 2.6, 16.3]] as const) {
    b.tint('#8d887c').box('stone', a, c, -.5, .42, .5, .95, 'b'); b.box('stone', a, c, 1.32, 1.46, .6, .84, '');
    for (let x = a + .2; x < c; x += .42) b.box('stone', x - .09, x + .09, .42, 1.55, .63, .81, 'b');
  }
  placed(b, path, 0, 3.4, 0, () => torii(b, 1.95, 4.7, '#a39e92', '#979286'));
  // The name cut down a tall stone pillar beside the way in.
  const px = path + 3.4, print = b.print, [u0, v0, u1, v1] = siteBoard('kumano'), mid = (u0 + u1) / 2, step = (u1 - u0) * 45 / 256;
  b.tint('#8f887c').box('stone', px - .55, px + .55, -.4, .5, .15, 1.15, 'b'); b.tint('#a09a8e').box('stone', px - .24, px + .24, .5, 3.9, .4, .88, 'b');
  b.tint('#ffffff');
  for (let i = 0; i < 4; i++) { b.print = [mid + (i - 2) * step, v0, mid + (i - 1) * step, v1]; b.front('sign', px - .2, px + .2, 3.05 - i * .66, 3.65 - i * .66, .385); }
  b.print = print;
  // The notice board inside the fence.
  b.tint(WOOD); for (const x of [-7.6, -5.4]) b.box('wall', x - .07, x + .07, 0, 2.2, 1.6, 1.74, 'b');
  b.box('wall', -7.9, -5.1, 2.15, 2.3, 1.35, 1.99, ''); b.tint('#e6dfcd').box('wall', -7.45, -5.55, .9, 2, 1.62, 1.72, '');
  gardenLantern(b, path - 3.4, .03, 6.2, 1.65); gardenLantern(b, path + 3.4, .03, 6.2, 1.65);
  lionDog(b, path - 2.4, 9.4, 1); lionDog(b, path + 2.4, 9.4, -1);
  placed(b, path, 0, 17.4, 0, () => worshipHall(b));
  placed(b, path, .4, 27, 0, () => shrineHall(b, 2.7, 1.9, 1.35, 3.9, 1.9, 3, '#6a4c38', '#d5cbb4', '#5b4636'));
  // The shrine office on the west side.
  b.tint('#d8cfb9').box('wall', 7.6, 15.4, 0, 3.2, 15, 23, 'bt'); b.tint('#d8cfb9').gableEnds('wall', 7.6, 15.4, 15, 23, 3.2, 2); b.tint('#474a4e').gableRoof('roof', 7.6, 15.4, 15, 23, 3.2, 2, .7);
  for (const x of [8.4, 11, 13.2]) { b.window = [random(), WINDOW_KIND.home]; b.tint('#6b5a40').front('glass', x, x + 1.7, .7, 2.4, 14.96); }
  for (const [x, z, s] of [[-7.4, 7.6, 1.15], [6.6, 7.4, 1.2], [-9.2, 14.6, 1.25]] as const) b.plant(FLORA_KIND.pine, x, -.1, z, random() * 6.28, s, .12, .25, .08, Math.floor(random() * 1000));
  for (const [x, z, s, dark] of [[-13, 4.6, 1.35, 1], [-13.4, 14, 1.4, 0], [-9.5, 21, 1.2, 1], [-13.5, 28, 1.4, 1], [13.2, 7.6, 1.35, 0], [5.8, 27, 1.1, 1], [12.6, 29, 1.4, 1], [-3, 33.4, 1.2, 1]] as const)
    b.plant(FLORA_KIND.beech, x, -.1, z, random() * 6.28, s, dark ? .08 : .3, dark ? .17 : .22, .05, Math.floor(random() * 1000));
}
