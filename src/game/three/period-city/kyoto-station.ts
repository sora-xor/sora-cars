import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, type Vec3, WINDOW_KIND } from './geometry';
import { stationBus } from './station-bus';
import { siteBoard } from './signs';

/** Karasuma entrance, facing north. +X is east. Distances below refer to
 * the 1979–83 aerial and the operator's photograph in kyoto-1986.md. */
const APRON = .33;

/** The aerial and the station's archive photograph show a stepped roof
 * behind the sign, small service rooms and a cluster of vents in the west. */
function hallRoof(b: CityMeshBuilder): void {
  for (const [x, z, width, depth, top] of [
    [-79, 99, 30, 21, 16.5], [-42, 109, 14, 12, 14.8], [-10, 103, 21, 17, 15.4],
    [15, 98, 25, 15, 13.7], [65, 101, 14, 18, 15.5], [89, 114, 15, 8, 14.4],
  ]) {
    const a = x - width / 2, c = x + width / 2;
    b.tint('#afa794').box('wall', a, c, 12.12, top, z, z + depth);
    b.tint('#6f6961').box('metal', a - .23, c + .23, top - .15, top + .19, z - .22, z + depth + .2, '');
    if (top > 14) for (let i = 0; i < 4; i++) {
      b.tint('#454448').front('metal', a + 1, a + 3.1, top - 1.47 + i * .25, top - 1.31 + i * .25, z - .035);
    }
  }
  for (const [x, z] of [[-61, 104], [-56, 107], [-51, 108], [-35, 97], [32, 98], [35, 100], [75, 114]]) {
    b.tint('#787579').box('metal', x - 1.37, x + 1.37, 12.17, 14.31, z - 1.35, z + 1.35);
    b.tint('#494546').cylinder('metal', x, 14.31, z, 1.19, .74, 8);
    b.tint('#b5afa0').cylinder('metal', x, 14.94, z, 1.26, .15, 8);
  }
  for (const [a, c] of [[-93, -64], [-61, 4], [51, 79]]) {
    for (const y of [12.72, 13.29]) b.tint('#57575c').box('metal', a, c, y, y + .085, 93.2, 93.3, '');
    for (let x = a; x <= c; x += 3) b.box('metal', x, x + .088, 12.17, 13.34, 93.21, 93.29);
  }
}

function stationHall(b: CityMeshBuilder, random: () => number): void {
  const cement = '#a49b85', metal = '#625d54', sash = '#39353a';
  b.tint(cement).box('floodlit', -98, 98, -.6, 11.95, 92, 124);
  b.tint('#d9d0b8').box('stone', -98, 98, 11.74, 12.2, 91.5, 124, '');
  hallRoof(b);
  // Two levels of square bays. Tall dark transoms above the covered walk.
  for (let x = -94.5; x < 98; x += 7) {
    b.window = [random(), WINDOW_KIND.lobby];
    b.tint('#433d38').front('glass', x - 3.08, x + 3.08, 5.66, 10.32, 91.96);
    b.tint(sash).front('wall', x - 3.15, x + 3.15, 9.11, 9.38, 91.89);
    for (const u of [x - 1.55, x, x + 1.55]) b.front('wall', u - .064, u + .064, 5.66, 10.32, 91.83);
    b.window = [random() * .38, WINDOW_KIND.hall];
    b.tint('#725643').front('glass', x - 3.08, x + 3.08, .45, 4.67, 91.96);
    b.tint(cement).box('floodlit', x - 3.49, x - 3.06, .33, 11.8, 91.46, 92, 'bkt');
  }
  b.tint(metal).box('metal', -98, 98, 4.32, 4.81, 86, 92);
  b.tint('#fbe9b9').soffit(-97, 97, 86.12, 92, 4.3);
  for (let x = -95; x <= 94; x += 14) b.tint(cement).box('stone', x - .18, x + .18, .3, 4.36, 86.3, 86.7, 'bt');

  // The narrow tower stands a little EAST of the entrance, with single
  // paired windows to the square and banks of three down the long sides.
  b.tint('#897d6b').box('floodlit', 39, 46, 4.7, 31.1, 87.6, 107);
  b.tint('#59534d').box('metal', 38.8, 46.2, 30.88, 31.32, 87.4, 107.2, '');
  for (let i = 0; i < 7; i++) {
    const y = 5.93 + i * 3.59;
    b.window = [random(), WINDOW_KIND.office];
    b.tint('#393630').front('glass', 41.25, 43.75, y, y + 1.69, 87.53);
    b.tint(metal).front('wall', 42.4, 42.6, y, y + 1.69, 87.47);
    for (const side of [-1, 1] as const) for (let j = 0; j < 3; j++) {
      const z = 88.42 + 2.36 * j;
      b.tint('#343333').side('glass', 42.5 + side * 3.53, z, z + 2.05, y, y + 1.69, side);
    }
  }
  // Square uprights leave the pedestrian passage under the tower open.
  for (const x of [39.48, 45.52]) b.tint(cement).box('stone', x - .44, x + .44, .25, 4.8, 87.65, 88.56);
  // Signboards over the concourse. The oval between them advertised the
  // quarter-hour service. Keep it separate from the actual station name.
  b.tint('#464138').box('metal', 6, 38.92, 9.46, 12.62, 90.84, 92, '');
  b.print = siteBoard('kyotoStation');
  b.tint('#bab8b2').front('sign', 28.5, 38.8, 9.58, 12.48, 90.8);
  b.tint(sash).box('metal', 28.42, 38.88, 4.79, 5.72, 91.23, 92, 'k');
  b.print = siteBoard('kyotoEnglish');
  b.tint('#fff9eb').front('sign', 28.5, 38.8, 4.84, 5.67, 91.19);
  b.print = siteBoard('kyotoRapid');
  b.tint('#bab8b2').front('sign', 6.14, 16.44, 9.58, 12.48, 90.8);
  const oval = (i: number, r: number): Vec3 =>
    [22.44 + Math.cos(i * Math.PI / 8) * 5.46 * r, 11.04 + Math.sin(i * Math.PI / 8) * 1.43 * r, 90.76];
  for (let i = 0; i < 16; i++) {
    b.tint('#f3ebd3').face('floodlit', [oval(i, 0), oval(i, 1), oval(i + 1, 1)], [0, 0, -1]);
    if (i % 4 === 0) {
      const [x, y] = oval(i, .76);
      b.tint('#956332').front('wall', x - .35, x + .35, y - .19, y + .19, 90.67);
    }
  }
}

/** Three parallel loading islands to the west of the station entrance. */
function island(b: CityMeshBuilder, z: number, x1: number): void {
  const x0 = -88, roof = '#c7bca9', steel = '#726459';
  b.tint('#c5beb1').box('stone', x0 - 1, x1 + 1, APRON, .54, z - 2.7, z + 2.7);
  b.tint('#d39e40').flat('stone', x0, x1, z + 2.15, z + 2.45, .56);
  for (let x = x0 + 1.3; x <= x1; x += 6) {
    b.tint(steel).box('metal', x - .105, x + .105, .52, 3.74, z - .105, z + .105, 'bt');
    b.box('metal', x - .105, x + .105, 3.49, 3.76, z - 2.07, z + 2.07, 't');
  }
  b.tint(roof).box('metal', x0, x1, 3.73, 4.07, z - 2.36, z + 2.36);
  b.tint('#754431').front('metal', x0, x1, 3.73, 3.9, z - 2.38);
  b.tint('#ffe6ae').soffit(x0, x1, z - 2.35, z + 2.35, 3.72);
  for (let x = x0 + 7.3; x < x1 - 1; x += 18) {
    b.tint(steel).box('metal', x - 1.2, x + 1.2, 2.88, 3.73, z - 1.34, z - 1.01, '');
    b.print = siteBoard('kyotoBus');
    b.tint('#b7b4a7').front('sign', x - 1.13, x + 1.13, 2.98, 3.63, z - 1.36);
    b.tint('#833f32').box('wall', x - 2, x + 2, .9, 1.04, z + .37, z + .86, '');
    for (const dx of [-1.69, 1.69]) b.tint(steel).box('metal', x + dx - .08, x + dx + .08, .54, .93, z + .4, z + .82);
  }
  // Warm light falls to either side of the central row of columns. The
  // existing pavement shader fades it beyond the kerb and at each end.
  const old = b.print;
  b.print = [0, 0, 1, 1];
  for (const s of [-1, 1]) {
    b.colour.setRGB(.48, 0, 2.7);
    b.flat('pool', x0, x1, z, z + 2.7 * s, .55);
    b.colour.setRGB(.48, 2.7, 4.1);
    b.flat('pool', x0, x1, z + 2.7 * s, z + 6.8 * s, APRON + .016);
  }
  b.print = old;
}

export function kyotoStation1952(b: CityMeshBuilder, random: () => number): void {
  const print = b.print, window = b.window;
  // A low plinth reaches through the slight rise of Shiokōji-dōri. The west
  // side of the terminal stays open for vehicles to turn round the islands.
  b.tint('#898883').box('stone', -98, 98, -.68, APRON, 0, 92);
  b.tint('#b5ad9e').box('stone', -98, 98, APRON, .46, 83, 92);
  stationHall(b, random);
  island(b, 7, -17);
  island(b, 39, -22);
  island(b, 56, -22);
  for (const [x, z] of [[-67, 11.4], [-38, 11.4], [-49, 43.4], [-75, 60.4], [-31, 60.4]]) stationBus(b, x, z, 'kyoto');
  // Sheltered entrances to the underground shopping street, with the
  // north-south covered walk beside the loading islands.
  for (const z of [9, 76]) {
    b.tint('#bdb29f').box('stone', -15, 5, .31, .55, z - 4, z + 4);
    b.tint('#676157').box('wall', -13, 3, .54, 3.55, z - 2.5, z + 2.5);
    b.tint('#332e2d').front('wall', -12, -6.3, .55, 3.32, z - 2.54);
    b.window = [random(), WINDOW_KIND.lobby];
    b.tint('#5c4939').front('glass', -5.7, 2.5, 1.25, 3.18, z - 2.54);
    b.tint('#9e5040').box('metal', -14, 4, 3.36, 4.54, z - 3.1, z + 3.1, '');
    b.print = siteBoard('kyotoPorta');
    b.tint('#fff4d1').front('sign', -11.7, -6.6, 3.43, 4.46, z - 3.12);
  }
  b.tint('#ccbda4').box('metal', -7, -3, 3.62, 3.97, 12, 73);
  b.tint('#fff2d0').soffit(-7, -3, 12, 73, 3.59);
  for (let z = 13; z < 74; z += 6) b.tint('#615750').box('metal', -5.15, -4.85, .3, 3.66, z - .15, z + .15);
  // A second long roof and the north-south rows of waiting traffic
  // appear east of the loading islands in the 1979–83 aerial.
  b.tint('#cabda3').box('stone', 14, 29, APRON, .56, 23, 62);
  b.tint('#675850').box('metal', 16.5, 26.5, 3.65, 4.18, 25, 60);
  b.tint('#ffebbb').soffit(16.5, 26.5, 25, 60, 3.64);
  for (let z = 26; z < 61; z += 6.5) for (const x of [17, 26]) {
    b.tint('#aaa18f').box('stone', x - .15, x + .15, .54, 3.68, z - .15, z + .15, 'bt');
  }
  for (const x of [34, 54, 78]) {
    b.tint('#c8bba6').box('stone', x - .42, x + .42, APRON, .54, 17, 56);
    for (let i = 1; i <= 4; i++) {
      const u = x + 3.15 * i;
      b.tint('#e7decb').flat('metal', u - .065, u + .065, 21, 53, APRON + .023);
    }
  }
  for (const [x, z] of [[-55, 26], [21, 13], [16, 69], [71, 65]]) {
    b.tint('#bfaf93').box('stone', x - 10, x + 10, .32, .88, z - 1.64, z + 1.64);
    b.tint('#615341').flat('stone', x - 9.8, x + 9.8, z - 1.44, z + 1.44, .91);
    for (let i = -4; i <= 4; i++) {
      b.plant(FLORA_KIND.bush, x + i * 2.08, .84, z, random() * 6.28, 1.18, .16, .33, .09, i + 4);
      if (i === -3 || i === 3) b.plant(FLORA_KIND.pine, x + i * 2.08, .82, z, random() * 6.28, .64, .2, .42, .16, i + 3);
    }
  }
  for (const x of [5, 39, 72]) for (const z of [4, 53]) {
    b.tint('#706d68').cylinder('metal', x, .28, z, .12, 9.74, 6);
    b.box('metal', x - 1.57, x + 1.57, 9.89, 10.07, z - .17, z + .17, '');
    for (const dx of [-1.34, 1.34]) {
      b.tint('#fff4cc').box('lamp', x + dx - .36, x + dx + .36, 9.55, 9.92, z - .29, z + .29, '');
    }
  }
  b.window = window;
  b.print = print;
}
