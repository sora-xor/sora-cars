import { FLORA_KIND } from './flora';
import { type CityMeshBuilder, WALL_PATTERN, WINDOW_KIND } from './geometry';

const ashlar = '#bdbcb6', granite = '#a5a29a', ledge = '#d7d5ca', shadow = '#68635e';
const bronze = '#393a37', patina = '#38776e';
const sides = [-1, 1] as const;

/** The long front is broken up by the entrances to the two houses. Openings
 * sit behind stone piers, so the return stays visible on the oblique approach. */
function bays(b: CityMeshBuilder, random: () => number, centre: number, z: number, top: number,
  pitch: number, columns: number, rows: number, gap = 0) {
  const width = columns * pitch + gap, from = centre - width / 2, to = centre + width / 2;
  const xAt = (i: number) => from + i * pitch + (i < columns / 2 ? 0 : gap);
  b.tint(granite).box('wall', from, to, -.4, top, z, z + 28, 'bt');
  b.tint(shadow).front('wall', from, to, 1.5, top - 1.2, z - .05);
  const storey = (top - 3.1) / rows, w = pitch * .28;
  for (let r = 0; r < rows; r++) {
    const floor = random(), y = 1.5 + r * storey;
    b.tint(granite).front('wall', from, to, y, y + .73, z - .3);
    b.tint(ledge).box('wall', from, to, y + .64, y + .79, z - .72, z, 'bk');
    for (let c = 0; c < columns; c++) {
      const x = xAt(c + .5);
      b.window = [.75 * floor + .25 * random(), WINDOW_KIND.office];
      b.tint('#273641').front('glass', x - w, x + w, y + .79, y + storey - .34, z - .12);
      b.tint(bronze).front('metal', x - .065, x + .065, y + .79, y + storey - .34, z - .24);
      b.front('metal', x - w, x + w, y + storey - .93, y + storey - .78, z - .24);
    }
  }
  for (let i = 0; i <= columns; i++) {
    const x = xAt(i), half = pitch * .20;
    b.tint(ashlar).box('wall', x - half, x + half, 1.5, top - 1.4, z - .92, z, 'btk');
    b.tint(ledge).front('wall', x - half, x - half + .17, 1.5, top - 1.4, z - .96);
  }
  b.tint(granite).box('wall', from - .94, to + .94, -.15, 1.55, z - 1.1, z, 'bk');
  b.tint(ashlar).box('wall', from - .96, to + .96, top - 1.6, top - .33, z - .98, z, 'btk');
  b.tint(shadow).box('wall', from - .98, to + .98, top - .56, top - .3, z - 1.23, z, 'tk');
  b.tint(ledge).box('wall', from - 1.18, to + 1.18, top - .3, top, z - 1.49, z + 28, '');
}

function wing(b: CityMeshBuilder, random: () => number, side: -1 | 1) {
  bays(b, random, 60 * side, 56, 17.8, 4, 14, 4);
  bays(b, random, 95 * side, 50, 20.91, 14 / 3, 3, 5);
  // The end block is seen broadside on entering the straight.
  for (let i = 0; i < 6; i++) {
    const z = 52 + i * 4.46;
    b.tint(ashlar).box('wall', side * 102.26 - .27, side * 102.26 + .27, .2, 20.6, z - .78, z + .78);
    for (let j = 0; j < 4; j++) {
      const y = 2.15 + j * 4.37;
      b.window = [((i + 1) * (j + 5) % 29) / 29, WINDOW_KIND.office];
      b.tint('#313945').side('glass', side * 102.08, z + 1.1, z + 3.23, y, y + 2.9, side);
    }
  }
  b.tint(granite).box('wall', side * 86 - 2, side * 86 + 2, -.5, 20.3, 50, 70);
  // The chambers behind each wing have a broad, shallow copper roof.
  const x = side * 61;
  b.tint(granite).box('wall', x - 21, x + 21, 0, 20.4, 78, 130);
  b.tint(shadow).box('wall', x - 21.5, x + 21.5, 20.4, 21, 77.5, 130.5);
  b.tint(patina).face('metal', [[x - 22, 21, 77], [x + 22, 21, 77], [x + 12, 25, 88], [x - 12, 25, 88]], [0, .94, -.34]);
  b.face('metal', [[x - 22, 21, 131], [x + 22, 21, 131], [x + 12, 25, 120], [x - 12, 25, 120]], [0, .94, .34]);
  for (const s of sides) b.face('metal', [[x + 22 * s, 21, 77], [x + 22 * s, 21, 131], [x + 12 * s, 25, 120], [x + 12 * s, 25, 88]], [s * .37, .93, 0]);
  b.flat('metal', x - 12, x + 12, 88, 120, 25);
}

/** Six columns on a broad stair, with the three ceremonial doors deep in shade. */
function portico(b: CityMeshBuilder) {
  b.tint(shadow).box('wall', -15, 15, 0, 21, 47, 52);
  for (let i = 0; i < 14; i++) {
    const z = 33 + i * .53, y = .17 * (i + 1);
    b.tint(granite).front('wall', -14, 14, y - .17, y, z);
    b.tint(ledge).flat('wall', -14, 14, z, z + .53, y);
  }
  b.tint(ashlar).box('wall', -15, 15, .04, 2.38, 40.42, 47, 'bk');
  for (const s of sides) {
    b.tint(granite).box('wall', s * 14.65 - .69, s * 14.65 + .69, 0, 2.71, 33, 47);
    b.tint(ledge).box('wall', s * 14.65 - .82, s * 14.65 + .82, 2.71, 2.99, 32.9, 47);
  }
  for (const x of [-9.6, 0, 9.6]) {
    b.tint('#292622').box('metal', x - 2.44, x + 2.44, 2.38, 9.6, 46.61, 47, 'bk');
    for (const s of sides) {
      const leaf = x + s * 1.09;
      b.tint('#69553e').front('metal', leaf - .97, leaf + .97, 2.46, 8.1, 46.52);
      for (const y of [2.71, 4.51, 6.3]) {
        b.tint('#332f2c').front('metal', leaf - .71, leaf + .71, y, y + 1.53, 46.49);
        b.tint('#9d784c').front('metal', leaf - .72, leaf + .72, y, y + .11, 46.46);
      }
      b.tint('#b99860').front('metal', x + s * .27 - .07, x + s * .27 + .07, 3.72, 5.74, 46.45);
    }
    b.tint(ledge).box('wall', x - 2.8, x + 2.8, 9.6, 10.1, 46.01, 47, 'k');
    b.window = [.72, WINDOW_KIND.dark];
    b.tint('#262f37').front('glass', x - 2.15, x + 2.15, 10.67, 16.7, 46.84);
    for (const dx of [-1.09, 0, 1.09])
      b.tint('#846e51').front('metal', x + dx - .08, x + dx + .08, 10.67, 16.7, 46.72);
  }
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 4.8;
    b.tint(granite).box('wall', x - 1.41, x + 1.41, 2.38, 3.1, 40.82, 43.64);
    b.tint(ledge).cylinder('wall', x, 3.1, 42.23, 1.26, .4, 12);
    b.tint(ashlar).cylinder('wall', x, 3.5, 42.23, 1.06, 13.32, 16, false);
    b.tint(granite).cylinder('wall', x, 16.82, 42.23, 1.25, .44, 12, false);
    b.tint(ledge).box('wall', x - 1.4, x + 1.4, 17.26, 17.82, 40.83, 43.63, 't');
  }
  b.tint(ashlar).box('wall', -15, 15, 17.82, 20.6, 40, 47, 'tk');
  b.tint(shadow).box('wall', -15.16, 15.16, 20.2, 20.6, 39.6, 47, 'k');
  b.tint(ledge).box('wall', -15.43, 15.43, 20.6, 21.13, 39.34, 47, 'k');
  for (let i = -14; i <= 14; i++)
    b.tint(granite).front('wall', i - .18, i + .18, 18.42, 19.67, 39.91);
}

/** Set the openings back on all three visible faces. The end returns carry
 * the silhouette long after the central entrance has passed off screen. */
function tower(b: CityMeshBuilder, random: () => number) {
  const centre = 76;
  b.tint(granite).box('wall', -18, 18, 21, 25, centre - 22, centre + 18);
  b.tint(ledge).box('wall', -18.48, 18.48, 24.6, 25.25, centre - 22.42, centre + 18.48);
  b.tint(shadow).box('wall', -12, 12, 25.25, 43, centre - 12, centre + 12);
  for (const x of [-7.5, -2.5, 2.5, 7.5]) {
    b.window = [random(), WINDOW_KIND.dark];
    b.tint('#283241').front('glass', x - 1.58, x + 1.58, 26.1, 41, centre - 12.15);
    for (const s of sides)
      b.side('glass', s * 12.15, centre + x - 1.58, centre + x + 1.58, 26.1, 41, s);
    // The bronze transoms catch the morning sun on the return of the tower.
    b.tint('#8e795f');
    for (const y of [29.62, 33.4, 37.18]) {
      b.front('metal', x - 1.58, x + 1.58, y, y + .26, centre - 12.35);
      for (const s of sides)
        b.side('metal', s * 12.35, centre + x - 1.58, centre + x + 1.58, y, y + .26, s);
    }
    b.tint('#514739').front('metal', x - .096, x + .096, 26.1, 41, centre - 12.26);
    for (const s of sides)
      b.side('metal', s * 12.26, centre + x - .096, centre + x + .096, 26.1, 41, s);
  }
  b.tint(ledge).box('wall', -13.55, 13.55, 41, 42, centre - 13.55, centre + 13.55, 't');
  for (const x of [-10, -5, 0, 5, 10]) {
    const w = Math.abs(x) === 10 ? 2.6 : .91;
    b.tint(ashlar).box('wall', x - w, x + w, 25.25, 42, centre - 13.45, centre - 11.89, 'btk');
    for (const s of sides)
      b.box('wall', s * 12.65 - .8, s * 12.65 + .8, 25.25, 42, centre + x - w, centre + x + w, 'bt');
  }
  // Narrow overhangs under the successive steps leave a dark lip when backlit.
  for (let i = 0; i < 10; i++) {
    const r = 13.58 - i * 1.23, y = 42 + i * 2.11;
    b.tint(i ? granite : ashlar).box('wall', -r, r, y, y + 2.11, centre - r, centre + r, 'bt');
    b.tint(shadow).box('wall', -r - .12, r + .12, y + 1.49, y + 1.73, centre - r - .12, centre + r + .12, 't');
    b.tint(ledge).box('wall', -r - .23, r + .23, y + 1.73, y + 2.11, centre - r - .23, centre + r + .23, '');
  }
  b.tint(ashlar).box('wall', -2.25, 2.25, 63.1, 65.45, centre - 2.25, centre + 2.25);
  b.colour.setRGB(3.5, .3, .2);
  b.box('lamp', -.4, .4, 65.45, 66.2, centre - .4, centre + .4);
}

/** The gate stands behind the continuous roadside rail. Use narrow bars
 * above the kick plates to keep the main staircase visible between them. */
function gate(b: CityMeshBuilder, s: -1 | 1) {
  const post = 8.92 * s, x = 4 * s;
  b.tint(granite).box('wall', post - .94, post + .94, -.28, 4.48, .24, 2.28);
  b.tint(shadow).box('wall', post - 1.03, post + 1.03, -.28, .73, .14, 2.38);
  b.tint(ledge).box('wall', post - 1.14, post + 1.14, 4.48, 4.86, .04, 2.49, '');
  b.tint(bronze).box('metal', post - .55, post + .55, 4.86, 5.15, .73, 1.82);
  b.tint(patina).cylinder('metal', post, 5.15, 1.28, .39, .46, 8);
  b.tint('#675039').box('metal', post - .35, post + .35, 1.43, 3.47, .14, .25, 'bk');
  b.tint('#29251e').front('metal', post - .29, post + .29, 1.5, 3.4, .13);
  b.tint(bronze).box('metal', x - 3.98, x + 3.98, .15, .95, 1.04, 1.19, '');
  b.box('metal', s * .11 - .09, s * .11 + .09, .95, 3.19, .97, 1.19, 'b');
  for (let i = 0; i < 24; i++) {
    const bar = s * (i + .5) / 3;
    b.front('metal', bar - .041, bar + .041, .93, 3.15, 1.08);
  }
  for (const y of [.98, 2.54, 2.96]) {
    b.tint(bronze).front('metal', x - 3.98, x + 3.98, y - .09, y + .07, 1.02);
    b.tint('#99794b').front('metal', x - 3.98, x + 3.98, y + .04, y + .09, 1.01);
  }
  for (let i = 0; i < 4; i++) {
    const plate = s * (1 + 2 * i);
    b.tint('#69543a').front('metal', plate - .88, plate + .88, .23, .88, 1.02);
    b.tint('#23322e').front('metal', plate - .81, plate + .81, .31, .81, 1.01);
  }
}

/** A terrace behind the boundary wall. The road falls toward the far corner,
 * so its plinth continues below the grade of the gate. */
function forecourt(b: CityMeshBuilder) {
  b.tint('#afa79b').flat('ground', -108, 108, .18, 49, .04);
  for (const s of sides) {
    const x = s * 59;
    b.tint('#607346').flat('ground', x - 45, x + 45, 1.4, 44, .11);
    b.tint('#938d83').box('stone', x - 50, x + 50, -3.45, .88, .3, 1.28);
    b.tint('#cbc2b0').box('wall', x - 50, x + 50, .88, 1.1, .17, 1.42, '');
    const pickets = '#344341';
    for (const y of [1.27, 2.01])
      b.tint(pickets).box('metal', x - 50, x + 50, y, y + .08, .51, .67, '');
    for (let i = 0; i < 16; i++) {
      const at = s * (9 + i * 6.62);
      b.tint(granite).box('wall', at - .23, at + .23, 1.1, 2.19, .25, 1.13);
      b.tint(ledge).box('wall', at - .3, at + .3, 2.19, 2.33, .18, 1.2);
      if (i === 15) continue;
      for (let j = 1; j <= 9; j++) {
        const bar = at + s * .662 * j;
        b.tint(pickets).front('metal', bar - .036, bar + .036, 1.1, 2.2, .58);
      }
    }
    gate(b, s);
    // Keep the entrance vista clear, with a second rank of pines set deeper in the garden.
    for (const [i, distance] of [21, 34, 53, 69, 86, 101].entries()) {
      b.plant(FLORA_KIND.pine, s * distance, .11, 6 + i % 3 * 1.8, distance * 1.49, .84 + i % 3 * .085, .15, .31, .14, distance);
      b.plant(FLORA_KIND.pine, s * (distance - 3), .11, 27 + i % 2 * 6, distance * .72, 1.08, .19, .32, .14, distance + 12);
    }
    for (let i = 0; i < 56; i++) {
      const offset = 15 + 1.64 * i;
      b.plant(FLORA_KIND.bush, s * offset, .12, 2.93 + .16 * Math.sin(i * 5.8), i * 2, 1.44 + .22 * Math.cos(i * 1.7), .22, .36, .14, i);
    }
  }
}

/** The House of Representatives' visitor guide (elevation on p. 3) gives the
 * frontage as 206.36 m and the central tower as 65.45 m. The court is compressed
 * to the existing street lot. In 1986 only individual windows and the beacon
 * were illuminated. Keep the same window seeds as the smaller street model.
 * https://www.shugiin.go.jp/internet/itdb_annai.nsf/html/statics/tetuzuki/kokkaiannai_s.pdf/%24File/kokkaiannai_s.pdf#page=3 */
export function dietBuilding(b: CityMeshBuilder, random: () => number): void {
  const pattern = b.pattern;
  b.pattern = WALL_PATTERN.panels;
  forecourt(b);
  bays(b, random, 0, 52, 21, 3, 12, 4, 30);
  for (const s of sides) wing(b, random, s);
  portico(b);
  tower(b, random);
  b.pattern = pattern;
}
