import { Vector3 } from 'three';
import { roadEdgeAt, type PoolRoad } from './shop-light';
import { paperLamp } from './town-eaves';
import { REAL_FLOODLIT_SIGN, REAL_DIRECTORY } from '../real/city';
import { shopArt, shopTileIndex, shopTilePrint } from './shop-tiles';
import type { CityMeshBuilder } from './geometry';
import { hashInts, type PeriodLot } from './layout';
import { SORA_BOARDS, printSlice, signPrint, tokyoPanel, verticalIndex, verticalWordSlice, type TokyoPanel } from './signs';

/** A double-decker steel frame above the boutique in Kanda. Cant the face
 * toward approaching drivers, leaving a walkway below and behind it. */
export function clubBoard(b: CityMeshBuilder, lot: PeriodLot): void {
  if (lot.style !== 'glass-boutique' || lot.clearance < 3 || lot.width < 24) return;
  // Above the row of sleeve signs and the lower branches of the street trees.
  const cx = -8.8, cz = -1.5, yaw = -.32, half = 3.72;
  const centre = b.world(new Vector3(cx, 0, cz));
  const low = 9.54, high = 16.16;
  b.colour.set('#343039');
  for (const y of [low + .62, high - .62]) for (const dx of [-3.4, 0, 3.4]) {
    const x = cx + dx * Math.cos(yaw);
    b.box('metal', x - .09, x + .09, y, y + .12, cz - dx * Math.sin(yaw), 0);
  }
  b.frame(centre.x, centre.y, centre.z, lot.yaw + yaw);
  b.box('metal', -half, half, low, high, -.11, .2);
  // The wide billboard print holds the roundel and both lines of type
  // in its centre. Crop only the blank margins for the nearly square box.
  const [u, v, s, t] = signPrint('board', SORA_BOARDS[0]!);
  b.print = [u + .21 * (s-u), v, s - .21 * (s-u), t];
  b.colour.setRGB(...REAL_FLOODLIT_SIGN);
  b.front('sign', -half + .13, half - .13, low + .14, high - .14, -.12);
  for (const y of [low, high]) {
    b.colour.set('#814224');
    b.box('metal', -half - .08, half + .08, y - .09, y + .09, -.22, .23);
    b.colour.setRGB(3.4, 1.33, .18);
    for (let j = -10; j <= 10; j++) {
      const x = j * half / 10;
      b.front('lamp', x - .073, x + .073, y - .07, y + .07, -.24);
    }
  }
  for (const x of [-half, half]) {
    b.colour.set('#814224');
    b.box('metal', x - .09, x + .09, low, high, -.22, .23);
    b.colour.setRGB(3.4, 1.33, .18);
    for (let j = 1; j < 20; j++) {
      const y = low + (high - low) * j / 20;
      b.front('lamp', x - .066, x + .066, y - .066, y + .066, -.23);
    }
  }
  b.frame(lot.x, centre.y, lot.z, lot.yaw);
}

// Indigo, red, emerald and ochre signs on the business streets around
// the outer moat. Each panel names one business on an upper floor.
const TENANTS = ['寿司', '金融', '学習塾', '理容', 'スナック', '時計', 'カメラ', '不動産', '焼肉', '薬局', '電器', 'レコード'];
const OFFICES: readonly TokyoPanel[] = ['東雲電気', '天空生命', '朝凪銀行', '計算センター', '旅行案内', '九段不動産', '東都証券', '大手町歯科'];
const SHOPS: readonly TokyoPanel[] = ['神田カメラ', '松風書店', '音楽堂', '喫茶白鳥'];

/** An illustrated tenant directory by the far pier of the Ōtemachi podium.
 * The top stands above the low roof on its own twin steel uprights. */
export function plazaDirectory(b: CityMeshBuilder): void {
  for (const z of [-1.37, -3.71]) b.tint('#292634').box('metal', 32.82, 33.18, 0, 24, z - .09, z + .09);
  b.box('metal', 32.65, 33.35, 0, .43, -3.92, -1.16);
  panelCase(b, 33, 3.47, 24, 2.48, ['コンピュータ', 'パーソナル', '椿会', '湯波'], true);
  // Two tenants occupy the end bays under the tower. Keep the old high
  // transoms visible above their bronze canopies and the hall doors clear.
  if (shopArt.value < 2) return;
  for (const [c, shop] of [[40 / 3, 'yakitori'], [56 / 3, 'kissaten']] as const) {
    b.print = shopTilePrint(shopTileIndex(shop));
    b.colour.setRGB(.08, .91, .81);
    b.front('shop', c - 2.14, c + 2.14, .09, 3.11, -.31);
    b.tint('#342636');
    for (const x of [-2.09, -.64, .64, 2.09]) b.box('metal', c + x - .05, c + x + .05, .07, 3.14, -.46, -.28);
    b.box('metal', c - 2.3, c + 2.3, 3.08, 3.56, -1.64, 0);
    b.tint('#a25432').box('metal', c - 2.35, c + 2.35, 3.47, 3.55, -1.7, -.07);
    b.tint('#ffd796').soffit(c - 2.15, c + 2.15, -1.61, -.52, 3.06);
    for (const dx of [-1.86, 1.86]) paperLamp(b, c + dx, 3.07, -1.23, dx > 0, .89);
  }
}

/** Twin-sided acrylic cabinets. The brackets land on the wall above the
 * shorter shop signs, each case has a narrow reveal and metal drip caps. */
function panelCase(b: CityMeshBuilder, x: number, start: number, end: number, width: number,
  names: readonly TokyoPanel[], freestanding = false): void {
  const back = freestanding ? -1.3 : -.74, front = back - width;
  const letters = names.reduce((n, name) => n + name.length, 0);
  let y = start;
  b.tint('#201c2b').box('metal', x - .2, x + .2, start, end, front - .07, back + .07);
  for (let i = 0; i <= names.length; i++) {
    b.tint('#4d4655').box('metal', x - .23, x + .23, y - .055, y + .055, front - .11, back + .1);
    if (!freestanding) b.box('metal', x - .12, x + .12, y - .09, y + .09, back + .07, .04);
    if (i === names.length) break;
    const name = names[i]!, step = (end - start) * name.length / letters;
    b.print = tokyoPanel(name);
    b.colour.setRGB(...REAL_DIRECTORY);
    for (const face of [-1, 1] as const) b.side('sign', x + face * .209, front, back, y + .08, y + step - .08, face);
    y += step;
  }
}

export function tokyoDirectory(b: CityMeshBuilder, lot: PeriodLot, height: number): void {
  if (lot.row !== 1 || height < 13 || lot.width < 6 || lot.clearance < 2.75) return;
  // The glass shops carry their signs on the high corner piers, above the street canopy.
  // Leave the centre clear for the hotel blade on one side and the club board on the other.
  if (lot.style && lot.district === 'kanda' && lot.width > 35 && lot.clearance >= 3) {
    const boutique = lot.style === 'glass-boutique';
    directory(b, boutique ? 8 : 12, Math.min(height, boutique ? 19 : 25), 1.93, boutique
      ? ['麻雀', '居酒屋'] : ['薬局', '喫茶', '不動産', '中華', '寿司']);
    directory(b, boutique ? -17 : -4, Math.min(height, boutique ? 21 : 18), 1.72, boutique
      ? ['カメラ', '電器', 'やきとり'] : ['理容', '古書']);
    return;
  }
  if (lot.style || lot.realSign) return;
  const moat = lot.p > 1650 && lot.p < 1920 && lot.side === -1;
  const business = lot.district === 'office' && lot.typology === 'office' && lot.width > 12;
  const seed = hashInts(lot.seed, 126) >>> 0;
  if (business || moat) {
    // The long Marunouchi blocks have one directory per building.
    const width = Math.min(lot.clearance - 1.36, business ? 1.72 : 1.81);
    const n = Math.min(4, Math.floor((height - 10.2) / 4.2));
    if (n > 0) panelCase(b, -lot.side * (lot.width / 2 - 1.5), 9.83, 9.83 + 4.2 * n, width,
      Array.from({ length: n }, (_, i) => OFFICES[(seed + 3 * i) % OFFICES.length]!));
    if (moat && lot.width > 29 && height > 18) {
      panelCase(b, -lot.width / 2 + 2.1, 9.75, 17.8, width, ['松風書店', '音楽堂']);
      panelCase(b, 1.4, 10.4, height - .3, width, ['東雲電気', '天空生命', '朝凪銀行']);
    }
    return;
  }
  if (lot.district !== 'kanda' || lot.typology !== 'zakkyo') return;
  const x = -lot.side * (lot.width * .5 - 1.2);
  const start = 9.6, step = 2.72, count = Math.min(6, Math.floor((height - start - .45) / step));
  if (!count) return;
  if (count >= 3 && (seed & 1)) {
    const n = count - 1;
    panelCase(b, x, start, start + count * step, 1.84, Array.from({ length: n }, (_, i) => SHOPS[(seed + i) % SHOPS.length]!));
    return;
  }
  const index = seed % TENANTS.length;
  directory(b, x, start + count * step, 1.67, Array.from({ length: count }, (_, i) => TENANTS[(index + 5*i) % TENANTS.length]!));
}

function directory(b: CityMeshBuilder, x: number, end: number, width: number, words: string[]): void {
  const start = 9.6, step = (end - start) / words.length, edge = -.48 - width;
  b.colour.set('#261d29');
  b.box('metal', x - .17, x + .17, start - .12, end + .12, edge - .06, -.42);
  for (let k = 0; k < words.length; k++) {
    const y = start + step * k;
    b.colour.set('#454457');
    b.box('metal', x - .09, x + .09, y, y + .13, -.42, .02);
    b.box('metal', x - .19, x + .19, y - .05, y + .05, edge - .09, -.4);
    const word = verticalIndex(words[k]!);
    b.print = printSlice(signPrint('vertical', word), ...verticalWordSlice(word));
    b.colour.set('#ffffff');
    b.side('sign', x - .18, edge, -.48, y + .07, y + step - .07, -1);
    b.side('sign', x + .18, edge, -.48, y + .07, y + step - .07, 1);
  }
}

/** A single festoon between the two facing office blocks. Span the kerbs in
 * the actual road drawing and return across the matching 3.4 m pavement.
 * Both ends anchor in the walls, well above the utility wires. */
export function kandaLights(b: CityMeshBuilder, lot: PeriodLot, road: PoolRoad): void {
  // The reconstructed road leaves a 16.6 m block, the original replay
  // drawing 28.5 m. Land clear of the boutique's angled billboard on both.
  if (lot.style !== 'glass-shops' || lot.side !== -1 || lot.district !== 'kanda' || lot.width < 15) return;
  const x = lot.width / 2 - (lot.width < 24 ? 4.7 : 2.4);
  const near = roadEdgeAt(road, lot, x), far = roadEdgeAt(road, { ...lot, side: 1 }, x);
  if (near === null || far === null || far <= near || near + far > 40) return;
  const span = near + far + .3, n = Math.max(6, Math.round(span / 1.65));
  const height = (t: number) => 10.2 - 7.8 * t * (1 - t);
  for (let i = 0; i < n; i++) {
    const z = -span * i / n, next = -span * (i + 1) / n, y = height(i / n), end = height((i + 1) / n);
    b.colour.set('#242031');
    for (const s of [-1, 1]) b.face('metal', [[x, y, z], [x, end, next], [x, end + .046, next], [x, y + .046, z]], [s, 0, 0]);
    if (i >= 2 && i <= n - 2) paperLamp(b, x, y, z, i % 3 === 0, .68);
  }
}
