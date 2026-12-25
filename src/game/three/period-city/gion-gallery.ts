import { FLORA_KIND } from './flora';
import { PAPER_LIGHT, type CityMeshBuilder } from './geometry';
import { hashInts, type PeriodLot } from './layout';
import { paintedFront, paintedSide } from './painted-shops';
import { printSlice, signPrint, verticalIndex, verticalWordSlice } from './signs';
import { eave, lanternBays, latticeScreen, paperLamp } from './town-eaves';

const rooms = ['tea', 'banquet', 'dining', 'curtain', 'shoji'] as const;
const trades = ['京菓子', '茶舗', '甘味', '茶屋', '扇子', '湯葉'] as const;

/** A ryokan's saffron sign hangs outside the tiled roof, with both faces
 * clear of the projecting gallery. Keep its two supports above head height. */
export function gionInn(b: CityMeshBuilder, lot: PeriodLot, door: number): void {
  // Pick a rafter between two lanterns, including on even-bay fronts.
  const bays = lanternBays(lot.width);
  const x = lot.side * lot.width / bays * (bays % 2 ? .5 : 0);
  const z = -Math.min(3.04, lot.clearance - .35), end = -1.7;
  const foot = 2.33, top = 5.11;
  b.tint('#412124').box('metal', x - .12, x + .12, foot, top, z, end);
  for (const y of [foot + .27, top - .12]) {
    b.box('metal', x - .088, x + .088, y, y + .1, end, 0);
  }
  for (const y of [foot, top]) {
    b.tint('#251b26').box('metal', x - .17, x + .17, y - .064, y + .064, z - .08, end + .08);
    b.tint('#bc8045').box('metal', x - .18, x + .18, y - .042, y + .042, z - .093, z + .035);
  }
  const prev = b.print, index = verticalIndex('旅館');
  b.print = printSlice(signPrint('vertical', index), ...verticalWordSlice(index, 42));
  b.colour.setRGB(.90, .68, .48);
  for (const s of [-1, 1] as const)
    b.side('sign', x + .13 * s, z + .05, end - .05, foot + .09, top - .09, s);
  b.print = prev;
  b.colour.setRGB(.86,.37,.092);
  b.front('lamp', x - .065, x + .065, foot + .17, top - .17, z - .013);
  b.wallLamp(x, 3.62, z, .76, lot.p);

  // Low boxwood in cedar troughs beyond the stone gate lights.
  for (const s of [-1, 1]) {
    const centre = door + s * 4.85;
    if (Math.abs(centre) + 1.12 > lot.width / 2) continue;
    b.tint('#59362a').box('wall', centre - 1, centre + 1, .06, .38, -1.33, -.62);
    for (const y of [.11,.31]) b.tint('#2a1d25').box('metal', centre - 1.03, centre + 1.03, y, y + .045, -1.36, -.6);
    for (let j = -1; j <= 1; j++)
      b.plant(FLORA_KIND.bush, centre + j * .59, .33, -.975, j * 2, j ? .83 : 1.04, .18, .32, .095, lot.seed + j);
  }
}

/** A small wooden box sign hung perpendicular to the street. Both directions
 * of travel see the writing the right way round. The hangers run to the
 * ends of the canopy rafters and keep the footpath clear below. */
function hangingSign(b: CityMeshBuilder, lot: PeriodLot, pick: number): void {
  const x = lot.side * (lot.width / 2 - .41);
  const z = -Math.min(lot.clearance - .85, 2.36);
  const lo = 2.31, hi = 4.46;
  b.tint('#382029').box('metal', x - .092, x + .092, lo, hi, z, z + .94);
  for (const y of [3.55, 4.35]) b.box('metal', x - .052, x + .052, y, y + .074, z + .91, 0);
  const prev = b.print, index = verticalIndex(trades[pick % trades.length]!);
  b.print = printSlice(signPrint('vertical', index), ...verticalWordSlice(index, 28));
  b.colour.set('#ffd89d');
  for (const s of [-1, 1] as const)
    b.side('sign', x + s * .108, z + .058, z + .882, lo + .084, hi - .084, s);
  b.print = prev;
  b.colour.setRGB(.7, .262, .056);
  b.front('lamp', x - .053, x + .053, lo + .12, hi - .12, z - .011);
  b.wallLamp(x, lo + .93, z, .52, lot.p);
}

/** The projecting dining rooms of Shijō. The glass turns around both
 * corners so it still catches light when seen edge on down the street.
 * The return, sliding frames and lower gallery rail sit on separate planes. */
export function gionGallery(b: CityMeshBuilder, lot: PeriodLot, height: number): void {
  const pick = hashInts(lot.seed, 19, 44) >>> 0, half = lot.width / 2;
  const count = Math.max(2, Math.round(lot.width / 2.5)), edge = half - .235;
  const pitch = edge * 2 / count, sill = 3.47, lintel = height - .62, top = lintel - .44;
  const wood = pick & 1 ? '#582922' : '#472531';
  b.tint(wood).front('wall', -half, half, 3.25, height, 0);
  b.box('wall', -edge, edge, 3.25, sill, -.98, .04, 'k');
  b.box('metal', -edge, edge, lintel, height, -.69, .01, 'k');
  for (const side of [-1, 1] as const) {
    const x = edge * side;
    paintedSide(b, 'corner', x, -.62, -.015, sill, top, side, 1.33);
    b.colour.setRGB(1.04, .52, .148);
    b.paperLight(PAPER_LIGHT.fanlight, () => b.side('lamp', x, -.62, -.015, top, lintel, side));
    b.tint(wood).box('metal', x - .068, x + .068, sill, lintel, -.081, .02, 'bt');
    b.box('metal', x - .043, x + .043, top - .053, top + .045, -.69, 0, 'bt');
    b.box('metal', x - .033, x + .033, 4.1, 4.18, -1, -.61, 'bt');
  }
  for (let i = 0; i < count; i++) {
    const key = hashInts(pick, i, 55) >>> 0;
    const a = -edge + pitch * i, c = a + pitch;
    const glow = .84 + (key % 17) * .031;
    if (key % 5 === 0) {
      b.colour.setRGB(glow, .467 * glow, .121 * glow);
      b.paperLight(PAPER_LIGHT.shoji, () => b.front('lamp', a, c, sill, top, -.62));
    } else paintedFront(b, rooms[key % rooms.length]!, a, c, sill, top, -.62, glow * 1.25);
    b.colour.setRGB(glow, .476 * glow, .116 * glow);
    b.paperLight(PAPER_LIGHT.fanlight, () => b.front('lamp', a, c, top, lintel, -.62));
    b.tint(wood);
    if (i === 0) b.box('metal', a - .069, a + .069, sill, lintel, -.744, -.61, 'bkt');
    b.box('metal', c - .069, c + .069, sill, lintel, -.744, -.61, 'bkt');
    b.box('metal', a, c, top - .057, top + .047, -.70, -.60, 'bk');
    const split = key % 3 === 0 ? 2 : 3;
    for (let j = 1; j < split; j++) {
      const x = a + pitch * j / split;
      b.box('metal', x - .034, x + .034, sill, lintel, -.683, -.60, 'bkt');
    }
    if (key % 7 === 0) paintedFront(b, 'blind', a + .08, c - .08, top - .43, lintel, -.708);
  }
  b.tint(wood).box('metal', -edge - .06, edge + .06, 4.08, 4.18, -1.02, -.928, 'bk');
  for (let i = 0; i <= count * 6; i++) {
    const x = -edge + pitch * i / 6;
    b.box('metal', x - .031, x + .031, sill, 4.09, -.99, -.921, 'bkt');
  }
  b.colour.setRGB(.43, .132, .027);
  b.front('lamp', -edge, edge, 4.154, 4.18, -1.028);
  eave(b, lot.width, height - .26, -1.36, false, 0, true);
  eave(b, lot.width, 2.95, -1.51, true, 0, true);
  const lightX = -lot.side * (half - .86);
  paperLamp(b, lightX, 2.73, -1.01, pick % 4 === 1, .76);
  b.wallLamp(lightX, 2.32, -1.03, .72, lot.p);
  if (pick % 3 !== 0) {
    const width = Math.min(2.9, .36 * lot.width);
    const start = lot.side > 0 ? half - .49 - width : -half + .49;
    latticeScreen(b, start, start + width);
  }
  if (pick % 4 === 2 && lot.clearance >= 3.2) hangingSign(b, lot, pick >>> 4);
}
