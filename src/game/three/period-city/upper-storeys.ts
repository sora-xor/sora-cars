import { WINDOW_KIND, type CityMeshBuilder } from './geometry';
import { hashInts, type PeriodLot } from './layout';

type End = -1 | 1;
const clearance = (lot: PeriodLot, s: End) => lot.realFlankGap?.[s < 0 ? 0 : 1] ?? 0;
const iron = ['#575457', '#784b36', '#687670', '#5c4842', '#425960'] as const;

/** The near end of a concrete block. Keep the middle for service windows,
 * the painted advertisement and the outside stair. The last 85 cm behind
 * the grid are free even on the shallowest tenant blocks. */
export function concreteEnd(b: CityMeshBuilder, lot: PeriodLot, height: number, coping: number): void {
  const { width, depth: d, side: s, row, character } = lot;
  const gap = clearance(lot, s);
  if (gap < .5 || row > 2 || height < 7.1 || d < 8) return;
  // The projecting piers at Shinkō already wrap the entire corner.
  if (character === 'kannai' && lot.p >= 300 && lot.p < 340) return;
  const bank = character === 'kannai' || character === 'marunouchi' || character === 'civic';
  const seed = hashInts(lot.seed, 1986, 1711);
  const finish = bank ? seed & 1 ? '#ab9476' : '#a59d8e' : iron[seed % iron.length]!;
  const tall = !bank && row === 1 && d > 10.5 && (seed & 2) !== 0;
  const low = height <= 10.5 ? 5.62 : 4.05;
  const z0 = d - (tall ? 1.19 : .85), z1 = d - .043;
  const roof = height + coping, top = roof + (tall ? .76 : .045);
  const depth = (gap >= 1.45 && row === 1 ? .54 : .32) * (bank ? .9 : 1);
  const x = s * width / 2;
  const block = (a: number, c: number, y0: number, y1: number, out: number, tone: string) => {
    b.tint(tone).box('metal', Math.min(x, x + s * out), Math.max(x, x + s * out), y0, y1, a, c, s > 0 ? 'l' : 'r');
  };
  // Continuous return of the parapet, with a darker folded lip. A narrow
  // service riser ends in a vent head on some of the steel-framed blocks.
  block(.016, z0, roof - .187, roof + .018, .18, finish);
  block(z0, z1, low, top, depth, finish);
  if (tall) {
    // Close the inner wall of the head where it emerges above the parapet.
    b.tint(iron[(seed >>> 4) % iron.length]!).side('metal', x, z0, z1, roof, top, s === 1 ? -1 : 1);
    b.tint('#383939').side('metal', x + s * (depth + .015), z0 + .12, z1 - .12, roof + .08, top - .13, s);
    b.tint('#927963');
    for (let y = roof + .13; y < top - .16; y += .116)
      b.side('metal', x + s * (depth + .039), z0 + .094, z1 - .094, y, y + .043, s);
    block(z0 - .045, z1 + .026, top, top + .089, depth + .061, '#575454');
  }
  if (row !== 1) return;
  // A contrasting corner from the lobby head upwards. The fascia returns
  // only to the first jamb. Nothing lands over the projecting signs.
  const reach = bank ? .36 : .19;
  const post = bank ? '#8c8071' : finish;
  block(.028, .725, 4.19, roof - .19, reach, post);
  b.tint('#474144').side('metal', x + s * (reach + .015), .104, .189, 4.2, roof - .19, s);
  if (bank || (seed & 8)) {
    // Line up with the 3.2 m pitch of the stair windows on this flank.
    for (let y = 6.4; y < height - .42; y += 3.2) {
      block(.015, .796, y - .322, y - .127, reach + .065, bank ? '#b39f87' : '#8a8677');
      if (!bank) b.tint('#383c3b').side('metal', x + s * (depth + .021), z0, z1, y - .132, y - .06, s);
    }
  } else {
    // Folded seam and the shadow of the recessed stack between pipes.
    const centre = (z0 + z1) * .5, out = x + s * (depth + .019);
    b.tint('#312f30').side('metal', out, centre - .22, centre + .22, low + .11, height - .14, s);
    for (const offset of [-.121, .121])
      b.tint('#898983').side('metal', out + s * .046, centre + offset - .045, centre + offset + .045, low + .13, height - .14, s);
    for (let y = low + .95; y < height - .31; y += 3.2)
      b.tint('#615f57').side('metal', out + s * .061, centre - .25, centre + .25, y, y + .073, s);
  }
}

/** Lift machinery over the existing elevator room. All new work above
 * the deck cap stays within the plant's footprint, clear of the street
 * parapet. The 31 m office alignment keeps its original roofline. */
export function liftHead(b: CityMeshBuilder, lot: PeriodLot, px: number, y: number, z: number, width: number, depth: number): void {
  const seed = hashInts(lot.seed, 1986, 1723);
  const s = lot.side, street = lot.row === 1;
  if (lot.character === 'marunouchi' || lot.character === 'civic' || lot.row > 2 || seed % 5 === 0) return;
  const stepped = lot.storeys >= 5 && (seed & 1) === 0;
  const top = y + (stepped ? 1.48 : .62), base = y + .019;
  const r = width * (stepped ? .34 : .446), run = depth * (stepped ? .36 : .452);
  const centre = px + (stepped ? s * width * .104 : 0);
  const a = centre - r, c = centre + r, front = z - run, rear = z + run;
  const paint = stepped ? '#8c8780' : iron[(seed >>> 6) % iron.length]!;
  b.tint(paint).box('metal', a, c, y, top, front, rear, 'bt');
  b.tint('#605b58').box('metal', a - .065, c + .065, top, top + .124, front - .073, rear + .073, '');
  // The long grille and its blade returns can still be seen on the
  // second row from a bridge or across water.
  const x = centre + s * (r + .023);
  b.tint('#353639').side('metal', x, front + .16, rear - .16, base + .09, top - .106, s);
  b.front('metal', a + .184, c - .184, base + .09, top - .106, front - .016);
  const rows = stepped ? street ? 7 : 4 : 2;
  b.tint(stepped ? '#777a70' : '#928573');
  for (let k = 0; k < rows; k++) {
    const low = base + .095 + (top - base - .208) * k / rows;
    b.side('metal', x + s * .026, front + .164, rear - .164, low, low + .067, s);
    b.front('metal', a + .184, c - .184, low, low + .067, front - .047);
  }
}

/** A folded cap on the back of the upper floor. The open side faces the
 * alley, with shutters or a projecting bay between the party walls. */
export function upperRooms(b: CityMeshBuilder, lot: PeriodLot, bottom: number, top: number, timber: boolean): void {
  if (lot.row > 2 || top - bottom < 1.79 || lot.depth < 5.2 || lot.width < 4.2) return;
  const { width, depth, side: s } = lot, gap = clearance(lot, s);
  const seed = hashInts(lot.seed, 1727), upper = top - .49, lower = Math.max(bottom + .55, upper - 1.59);
  const exposed = gap >= .5, distance = lot.row === 2;
  const frame = timber ? seed & 4 ? '#5f3825' : '#482828' : iron[seed % iron.length]!;
  const saved = { flush: b.flush, window: b.window, shoji: b.shoji };
  const sash = (side: boolean, centre: number, r: number, out: number) => {
    const a = centre - r, c = centre + r, wall = side ? width / 2 : depth;
    const box = (start: number, end: number, low: number, high: number, reach: number) => {
      if (side) b.box('metal', Math.min(s * wall, s * (wall + reach)), Math.max(s * wall, s * (wall + reach)),
        low, high, start, end, s > 0 ? 'l' : 'r');
      else b.box('metal', start, end, low, high, wall, wall + reach, 'f');
    };
    b.tint(frame);
    box(a - .093, c + .093, lower - .095, upper + .077, out);
    b.flush = true;
    b.shoji = timber;
    b.window = [hashInts(seed, side ? 1 : 2, Math.round(lower * 10)) / 4294967296, WINDOW_KIND.home];
    b.tint(timber ? '#786043' : '#454548');
    if (side) b.side('glass', s * (wall + out + .019), a, c, lower, upper, s);
    else b.front('glass', a, c, lower, upper, wall + out + .019, 1);
    b.tint(frame);
    if (side && !distance) {
      box(a - .126, c + .126, lower - .151, lower - .051, out + .082);
      for (const z of [a, centre, c]) box(z - .039, z + .039, lower, upper, out + .054);
    } else if (side) b.side('metal', s * (wall + out + .055), centre - .036, centre + .036, lower, upper, s);
    else b.front('metal', centre - .036, centre + .036, lower, upper, wall + out + .046, 1);
    if (side) {
      b.tint(timber ? '#3d4243' : '#5e6461');
      box(a - .18, c + .18, upper + .064, upper + .164, out + .116);
    }
  };
  if (exposed) {
    const r = Math.min(1.54, depth * .171);
    const centre = depth * (seed & 1 ? .338 : .592);
    const out = !distance && gap >= 1.45 ? .459 : .12;
    sash(true, centre, r, out);
    // A shallow shutter pocket shares the head rail on the wide side.
    if (!distance && centre + r + 1.02 < depth) {
      const x = s * width * .5, edge = x + s * (out + .04), left = centre + r + .111;
      b.tint(frame).box('metal', Math.min(x, edge), Math.max(x, edge), lower - .058, upper + .042,
        left, left + .69, s > 0 ? 'l' : 'r');
      for (let y = lower + .079; y < upper; y += .162)
        b.tint('#362d29').side('metal', edge + s * .014, left + .032, left + .654, y, y + .03, s);
    }
  }
  // At bends the second row is often seen over the backs of the nearer
  // roofs. Keep the rear trim flush within the overhang of those roofs.
  if (distance && seed % 4 !== 0) {
    const r = Math.min(width * .241, 1.56);
    sash(false, (seed & 2 ? -.128 : .128) * width, r, .043);
  }
  b.flush = saved.flush;
  b.window = saved.window;
  b.shoji = saved.shoji;
}
