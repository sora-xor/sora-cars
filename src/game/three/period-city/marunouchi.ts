import { type CityMeshBuilder, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { lobbyFrame, wallLantern } from './office-fronts';
import { LOBBY_LEVEL, LOBBY_WARMTH, shopArt, shopTileIndex, shopTilePrint } from './shop-tiles';

const bronze = '#504438', coping = '#d4c9b9', limestone = '#bdb3a3';

/** A stepped plinth, fluted shaft with a slight taper, neck rings and a projecting capital.
 * The alternating facets catch the sky even when the sun is behind the building. */
function flutedColumn(b: CityMeshBuilder, x: number): void {
  b.tint(limestone).box('wall', x - 1.14, x + 1.14, 6.2, 6.65, -.12, 2.04);
  const z = .96;
  for (const [y, r, height] of [[6.65, 1.04, .18], [6.83, .94, .16], [23, .88, .2], [23.2, .97, .25]]) {
    // The neck rings widen into the capital, which hides their upper faces.
    b.tint(coping).cylinder('wall', x, y, z, r, height, 16, y < 23);
  }
  const count = 40;
  const point = (i: number, top: boolean) => {
    const radius = (top ? .77 : .89) - (i % 2) * .045, a = i * Math.PI * 2 / count;
    return [x + Math.cos(a) * radius, top ? 23 : 6.99, z + Math.sin(a) * radius] as const;
  };
  for (let i = 0; i < count; i++) {
    const p = point(i, false), q = point(i + 1, false);
    const dx = q[0] - p[0], dz = q[2] - p[2], length = Math.hypot(dx, dz);
    b.tint(i % 2 ? '#d5cabc' : '#c6baab').face('wall', [p, q, point(i + 1, true), point(i, true)], [dz / length, .0075, -dx / length]);
  }
  b.tint(limestone).box('wall', x - 1.01, x + 1.01, 23.45, 24.2, -.06, 1.98, 't');
  for (let i = -2; i <= 2; i++) b.tint(coping).box('wall', x + i * .39 - .105, x + i * .39 + .105, 23.57, 24.2, -.19, -.05, 'tk');
  b.box('wall', x - 1.23, x + 1.23, 24.2, 24.6, -.28, 2.2, 't');
}

/** Insurance offices on the moat. Narrow oblique views from the road need the bronze
 * window walls just behind the columns, with continuous dark spandrels between floors.
 * The glazed rows consume the original grid's floor and window draws in the same order. */
export function insuranceOffice(b: CityMeshBuilder, random: () => number, kind: 'daiichi' | 'meiji-seimei',
  lobby: (b: CityMeshBuilder, seed: number, colour: string, x0: number, x1: number, y0: number, y1: number, z: number) => void): void {
  const pattern = b.pattern, round = kind === 'meiji-seimei';
  const half = round ? 35 : 37, width = round ? 6 : 7, columns = round ? 11 : 10, rows = round ? 5 : 6;
  const offset = columns * width / 2, base = round ? 6.2 : 4.5, head = round ? 24.6 : 28;
  const back = round ? 2.04 : 1.42, glass = back - .045, pitch = (head - base - 1) / rows;
  b.pattern = WALL_PATTERN.panels;
  b.tint(limestone).box('wall', -half, half, -.5, 31, back, 40);
  b.tint('#544b42').front('metal', -offset, offset, base, head, back - .02);
  b.tint('#b5a796').box('wall', -half, half, -.5, base, 0, back, 'k');
  b.tint('#776d64').box('wall', -half, -4, -.5, .56, -.24, 0, 'bk');
  b.box('wall', 4, half, -.5, .56, -.24, 0, 'bk');
  for (const s of [-1, 1]) {
    // End returns close the colonnade against the solid sides of the building.
    const x = s * (half - 1);
    b.tint(limestone).box('wall', x - 1, x + 1, base, 31, .22, back, 'bk');
  }
  if (round) for (let i = -2; i <= 2; i++) {
    const x = i * 14;
    lobby(b, random() * .4, '#3a3a40', x - 2.2, x + 2.2, .6, 5.2, -.03);
    lobbyFrame(b, x - 2.2, x + 2.2, .6, 5.2, -.036, bronze, i === 0 ? 0 : undefined);
  }
  // One bronze window wall per bay, with deep vertical glazing bars and horizontal sill caps.
  const span = width - 2.12;
  for (let row = 0; row < rows; row++) {
    const seed = random(), y = base + .5 + pitch * row;
    for (let i = 0; i < columns; i++) {
      const x = (i + .5) * width - offset;
      b.window = [seed * .75 + random() * .25, WINDOW_KIND.office];
      b.tint('#353d45').front('glass', x - span / 2, x + span / 2, y + .42, y + pitch - .35, glass);
      b.tint('#91806a').front('metal', x - span / 2, x + span / 2, y + .3, y + .42, glass - .04);
    }
  }
  for (let i = 0; i < columns; i++) {
    const x = (i + .5) * width - offset;
    for (const n of [-3, -1, 1, 3]) {
      const bar = x + span * n / 6;
      b.tint(bronze).box('metal', bar - .057, bar + .057, base, head, glass - .16, glass, 'btk');
      b.tint('#928273').front('metal', bar - .055, bar - .016, base, head, glass - .164);
    }
  }
  for (let i = 0; i <= columns; i++) {
    const x = i * width - offset;
    if (round) flutedColumn(b, x);
    else {
      b.tint('#978b7c').box('wall', x - .94, x + .94, base, head, .07, back, 'btk');
      b.tint(coping).front('wall', x - .94, x + .94, base, head, .06);
      for (const s of [-1, 1]) {
        const edge = x + s * .79;
        b.tint('#e2d6c4').box('wall', edge - .09, edge + .09, base, head, -.07, .08, 'btk');
      }
      b.tint(limestone).box('wall', x - 1.08, x + 1.08, base, base + .62, -.15, back, 'bk');
      b.box('wall', x - 1.1, x + 1.1, head - .55, head, -.17, back, 'tk');
    }
  }
  b.tint(coping).box('wall', -half, half, head, round ? 27 : 31, -.08, back, 'k');
  for (const y of [base, head, round ? 27 : 31]) {
    b.tint('#766b5e').box('metal', -half, half, y - .36, y - .23, -.32, .05, 'k');
    b.tint(coping).box('wall', -half - .15, half + .15, y - .23, y, -.51, back, 'k');
  }

  if (!round) {
    lobby(b, random() * .3, '#3a3a40', -4, 4, .2, 3.8, -.03);
    lobbyFrame(b, -4, 4, .2, 3.8, -.04, bronze, 0);
  }
  // Punched windows and cast bronze grilles at street level, clear of the lobby openings.
  for (let i = 0; i < columns; i++) {
    const x = (i + .5) * width - offset;
    if (round ? Math.abs(x - Math.round(x / 14) * 14) < 4 : Math.abs(x) < 6) continue;
    const top = base - .92;
    b.window = [((i * 37 + 17) % 101) / 101, WINDOW_KIND.office];
    b.tint('#343a3f').front('glass', x - 1.49, x + 1.49, .96, top, -.06);
    b.tint(limestone).box('wall', x - 1.71, x + 1.71, .76, .96, -.36, .02, 'k');
    b.tint(bronze).box('metal', x - 1.63, x + 1.63, top, top + .18, -.22, 0, 'k');
    for (let n = -2; n <= 2; n++) b.box('metal', x + n * .73 - .06, x + n * .73 + .06, .96, top, -.19, -.04, 'btk');
    b.front('metal', x - 1.48, x + 1.48, top - .72, top - .63, -.205);
  }
  for (const side of [-1, 1]) {
    const locations = round ? [2.87, 10.3, 16.87, 21, 31.2] : [4.52, 14, 21, 28];
    for (const x of locations) wallLantern(b, side * x, 2.55, 0);
  }
  const steps = round ? 4 : 2;
  for (let i = 0; i < steps; i++) {
    const run = (steps - i) * .34, h = (round ? .6 : .2) / steps;
    b.tint('#94897a').box('wall', -4 - run, 4 + run, i * h, (i + 1) * h, -.6 - run, 0, 'bk');
  }
  b.pattern = pattern;
}

/** The row of show windows beside Kokusai's entrance. The ceiling tube and drip edge
 * continue around the end, where the higher entrance canopy begins. */
export function kokusaiShops(b: CityMeshBuilder): void {
  const trades = ['books', 'stationery', 'mannequins', 'clocks', 'travel', 'lounge', 'kissaten', 'cameras', 'electronics', 'securities', 'bank'];
  const pitch = 58 / trades.length;
  b.tint('#514740').box('metal', -42, 18, 3.05, 3.37, -1.87, -.08, 'k');
  b.tint('#b6a694').box('metal', -42, 18, 3.3, 3.43, -1.99, -.1, 'k');
  b.tint('#ffdfb8').soffit(-41.7, 17.7, -1.78, -.25, 3.04);
  for (let i = 0; i < trades.length; i++) {
    const left = -41 + i * pitch, x0 = left + .28, x1 = left + pitch - .28;
    if (shopArt.value >= 2) {
      b.print = shopTilePrint(shopTileIndex(trades[i]!));
      b.colour.setRGB(.05 + .026 * (i % 4), LOBBY_LEVEL * (.87 + .13 * (i % 3)), LOBBY_WARMTH);
      b.front('shop', x0, x1, .15, 3.01, -.14);
    } else {
      b.window = [i / trades.length, WINDOW_KIND.shop];
      b.tint('#353944').front('glass', x0, x1, .15, 3.01, -.14);
    }
    b.tint('#977a65').box('metal', left - .28, left + .28, 0, 3.05, -.47, -.1, 'btk');
    lobbyFrame(b, x0, x1, .15, 3.01, -.15, bronze, i % 3 === 1 ? (x0 + x1) / 2 : undefined);
  }
  b.tint('#977a65').box('metal', 16.72, 17.28, 0, 3.05, -.47, -.1, 'btk');
  // Shallow ribs across the canopy, tied to the first spandrel.
  for (let i = 0; i <= trades.length; i += 2) {
    const x = -41 + i * pitch;
    b.tint('#453e39').box('metal', x - .045, x + .045, 3.43, 3.55, -1.81, 0, 'bk');
  }
  for (let x = 20; x < 40; x += 4) lobbyFrame(b, x, x + 4, .3, 3.1, -.15, bronze, x + 2);
}

/** A stepped plaza under the Mitsui tower. The panes at the centre descend to the landing
 * so the double doors meet the pavement, with the flanking display sills left higher. */
export function mitsuiEntrance(b: CityMeshBuilder): void {
  const trim = '#4a433e', edge = '#b8a791';
  b.tint(trim).box('metal', -34, 34, 6.4, 7.08, -.58, 0, 'k');
  b.tint(edge).box('metal', -34, 34, 6.94, 7.08, -.68, -.57, 'k');
  b.tint(trim).box('metal', -7, 7, 4.3, 4.82, -3.78, 0, 'k');
  b.tint(edge).box('metal', -7.05, 7.05, 4.68, 4.84, -3.9, 0, 'k');
  b.tint('#ffe2be').soffit(-6.85, 6.85, -3.68, -.44, 4.28);
  for (let i = 0; i <= 12; i++) {
    const x = -32 + 64 * i / 12;
    b.tint('#837872').box('wall', x - .5, x + .5, 0, 6.42, -.42, 0, 'btk');
    b.tint(trim).box('metal', x - .55, x + .55, 0, .8, -.49, -.01, 'bk');
    if (i % 2 === 1) wallLantern(b, x, 2.67, -.42);
    if (i === 12) break;
    const c = x + 32 / 12, entry = Math.abs(c) < 4;
    if (entry) b.tint('#4a4140').front('metal', c - 1.8, c + 1.8, .45, 1.3, -.045);
    lobbyFrame(b, c - 1.8, c + 1.8, entry ? .45 : 1.3, 5.9, -.05, trim, entry ? c : undefined);
  }
  for (let i = 0; i < 3; i++) {
    const w = 6.75 - .35 * i;
    b.tint('#988c80').box('wall', -w, w, i * .15, (i + 1) * .15, -2.6 + i * .37, 0, 'bk');
  }
}
