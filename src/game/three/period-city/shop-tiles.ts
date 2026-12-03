import { hashInts } from './layout';

/**
 * Painted street-level shop fronts (graphics round 21). Each tile of the atlas
 * (public/assets/r21/shops/shopfronts-v1.webp, built by scripts/build-r21-shopfronts.ts from four generated sheets,
 * docs/art-prompts/r21-shops.json) is one shop front drawn front-on in the cutscenes' pixel art, lit from inside as at
 * night: its frame, doors, mullions, goods, counter, people and pavement clutter. The period city hangs one or more of
 * them in a shop's opening in place of the stretched room behind bare mullions (buildings.ts), under the awning,
 * fascia, noren and lanterns it already models; materials.ts lights them (the painting's own light glows after dark).
 *
 * This file is pure: the atlas layout, each tile's trade, and how a shop picks and lays out its tiles.
 */
export const SHOP_TILE_SHEETS = ['r21-shops-a-v1.png', 'r21-shops-b-v1.png', 'r21-shops-c-v1.png', 'r21-shops-d-v1.png', 'r21-shops-e-v1.png',
  'r22-shops-f-v1.png', 'r22-shops-g-v1.png', 'r22-shops-h-v2.png'] as const;
/**
 * The same sheets repainted in daylight, tile for tile (round 22): the same shops, open, their lamps off, in neutral
 * daylight. The material shows them as the fronts' albedo by day and fades to the night painting as the city's lights
 * come on (materials.ts shopTileMaterial).
 */
export const SHOP_TILE_DAY_SHEETS = ['r22-shops-a-day-v1.png', 'r22-shops-b-day-v1.png', 'r22-shops-c-day-v1.png', 'r22-shops-d-day-v1.png', 'r22-shops-e-day-v1.png',
  'r22-shops-f-day-v1.png', 'r22-shops-g-day-v1.png', 'r22-shops-h-day-v2.png'] as const;
/** The atlas: `columns` x `rows` tiles of `width` x `height` texels, each inside `pad` texels of its own repeated edge. */
export const SHOP_TILE_GRID = { columns: 6, rows: 16, width: 320, height: 160, pad: 8, sheetColumns: 3, sheetRows: 4 } as const;
/** The shop front one tile paints (m); a `lobby` or `dock` tile paints an office block's or a warehouse's bay at a smaller scale, 8 m by 4 m. */
export const SHOP_TILE_METRES = { width: 5, height: 2.5 } as const;
/** A tile is never hung taller than this (m); a taller opening closes above it with a transom panel. */
export const SHOP_TILE_TALLEST = 2.75;
/** A lobby tile's greatest height (m). */
export const LOBBY_TILE_TALLEST = 4.6;
/** A lobby tile's light against a shop's (round 21: at a shop's level its pale stone and ceiling panels stood as white slabs), and how far it
 * is warmed toward the street's amber (materials.ts). */
export const LOBBY_LEVEL = .42, LOBBY_WARMTH = .7;
/**
 * The switch, read when a chunk is built: 0 builds every ground floor exactly as before round 21, drawing the same
 * random values; 1 hangs round 21's painted fronts; 2 (round 22) also paints the landmarks' lobbies, the low blocks'
 * flanks, car parks' back walls and the warehouses' doors, and keeps modelled clutter away from painted clutter.
 * `PeriodCity.shopArt` sets it and rebuilds the chunks.
 */
export const shopArt = { value: 2 };
/**
 * Where a corrugated shed's name board hangs once its doors are painted (round 22's review), read when a chunk is
 * built: 1 above the dock canopy, clear of the painted doors; 0 across the doors in their own plane, as round 22 first
 * built it (the two fought for every pixel). `PeriodCity.shedSign` sets it and rebuilds the chunks.
 */
export const shedSignAbove = { value: 1 };

/**
 * Showa shopping-street fronts, timber townhouse fronts, an office block's glazed bays, a harbour shed's bays (round
 * 22), and lived-in side walls for flanks and car parks (round 22).
 */
export type ShopTileSet = 'showa' | 'trad' | 'lobby' | 'dock' | 'side';
export interface ShopTile {
  readonly id: string;
  readonly set: ShopTileSet;
  /** Its weight when a shop has no trade of its own to show (a neighbouring tenant, a house front); 0: only by its trade. */
  readonly free: number;
  /** A quiet lattice front (a teahouse, a house, an inn): townhouse rows are mostly these. */
  readonly lattice?: true;
  /** The word on the red lanterns at its door (signs.ts LANTERN_WORDS), for the trades that hang them. */
  readonly lantern?: string;
  /** Lettering in the painting: never mirrored, and a narrow shop keeps this side of it (0 left, 1 right). */
  readonly text?: 0 | .5 | 1;
  /** Clutter painted at the pavement line (a bicycle, crates, vending machines): the modelled clutter stays away (round 22). */
  readonly clutter?: true;
  /** A side wall that also suits a timber or plaster building (round 22). */
  readonly wood?: true;
  /** A shop added to a round-21 set in round 22: only round 22's fronts draw it, so round 21's (shopArt 1) pick as they did. */
  readonly extra?: true;
}
const t = (id: string, set: ShopTileSet, free: number, more: Partial<ShopTile> = {}): ShopTile => ({ id, set, free, ...more });
/** The tiles in atlas order: sheets a (Showa street), b (townhouse shops), c (Showa street), d (townhouse fronts), e (office-street bays),
 * f (harbour shed bays), g (side walls), h (more Showa street shops, round 22's fronts only). */
export const SHOP_TILES: readonly ShopTile[] = [
  t('yakitori', 'showa', .5, { lantern: 'やきとり', text: 0 }), t('ramen', 'showa', .5, { lantern: 'ラーメン', text: 1 }), t('kissaten', 'showa', 1),
  t('tobacco', 'showa', 1, { text: 0, clutter: true }), t('bookshop', 'showa', 1), t('pharmacy', 'showa', .7, { text: 0 }),
  t('records', 'showa', 1), t('greengrocer', 'showa', 1.2, { clutter: true }), t('fishmonger', 'showa', 1, { clutter: true }),
  t('bakery', 'showa', .8, { text: 1 }), t('liquor', 'showa', .8, { lantern: '酒', text: 1, clutter: true }), t('barber', 'showa', 1),
  t('wagashi', 'trad', 1), t('tea', 'trad', .7, { text: .5 }), t('sake', 'trad', .7, { lantern: '酒', text: .5, clutter: true }),
  t('pickles', 'trad', 1, { clutter: true }), t('fans', 'trad', 1), t('soba', 'trad', .6, { text: 0, clutter: true }),
  t('ryotei', 'trad', 1, { lattice: true }), t('pottery', 'trad', 1), t('souvenirs', 'trad', 1),
  t('incense', 'trad', .8), t('inn', 'trad', 1, { lattice: true }), t('buns', 'trad', 1),
  t('tonkatsu', 'showa', .5, { text: 1 }), t('sushi', 'showa', .5, { lantern: '寿司', text: 1 }), t('clocks', 'showa', 1),
  t('dentist', 'showa', .4, { text: 0 }), t('estate', 'showa', .8), t('cameras', 'showa', 1),
  t('garage', 'showa', .5), t('chinese', 'showa', .5, { lantern: 'ラーメン', text: .5 }), t('snack', 'showa', .6, { text: 0, clutter: true }),
  t('shutter', 'showa', .5, { clutter: true }), t('flowers', 'showa', 1.2, { clutter: true }), t('toys', 'showa', 1),
  t('ochaya', 'trad', 1, { lattice: true }), t('townhouse', 'trad', 1, { lattice: true }), t('bench', 'trad', 1, { lattice: true, clutter: true }),
  t('kimono', 'trad', .8), t('tofu', 'trad', .8), t('tatami', 'trad', .7),
  t('brewery', 'trad', .7, { lattice: true, lantern: '酒' }), t('sweets', 'trad', .6, { text: .5 }), t('crackers', 'trad', 1),
  t('lanterns', 'trad', .8), t('brushes', 'trad', .8), t('lacquer', 'trad', .8),
  t('bank', 'lobby', 1), t('reception', 'lobby', 1.3), t('travel', 'lobby', 1),
  t('showroom', 'lobby', .8), t('mannequins', 'lobby', .8), t('lounge', 'lobby', 1),
  t('lifts', 'lobby', 1.3), t('electronics', 'lobby', .8), t('securities', 'lobby', .8),
  t('books', 'lobby', .8), t('post', 'lobby', .7), t('hotel', 'lobby', .8),
  t('forklift', 'dock', 1.2), t('sacks', 'dock', 1), t('shipping-office', 'dock', 1),
  t('truck', 'dock', 1), t('cold-store', 'dock', .8), t('welder', 'dock', .8),
  t('ropes', 'dock', .8), t('canteen', 'dock', .8), t('shed-doors', 'dock', 1),
  t('drums', 'dock', 1), t('customs', 'dock', .5), t('containers', 'dock', 1),
  t('service-door', 'side', 1.2), t('vending-row', 'side', .6), t('kitchen-back', 'side', 1),
  t('tin-plates', 'side', 1), t('plant-window', 'side', 1, { wood: true }), t('phone-post', 'side', .7),
  t('jizo', 'side', .5, { wood: true }), t('bikes', 'side', 1, { wood: true }), t('attendant', 'side', .5),
  t('fence-gate', 'side', .8, { wood: true }), t('garage-shutter', 'side', 1), t('block-wall', 'side', 1),
  t('okonomiyaki', 'showa', .6, { extra: true }), t('rice', 'showa', .8, { extra: true, text: 0 }), t('butcher', 'showa', 1, { extra: true, text: 0 }),
  t('cleaner', 'showa', 1, { extra: true }), t('stationery', 'showa', 1, { extra: true }), t('hardware', 'showa', 1, { extra: true }),
  t('bedding', 'showa', 1, { extra: true }), t('shoes', 'showa', 1, { extra: true }), t('arcade', 'showa', .6, { extra: true }),
  t('oden', 'showa', .6, { extra: true, lantern: 'おでん', text: 0 }), t('photo', 'showa', .8, { extra: true }), t('bathhouse', 'showa', .5, { extra: true, text: .5 }),
];
/** Which fronts suit a shop, by the keywords of its fascia title (signs.ts), first match first. */
const BY_TITLE: readonly (readonly [string, readonly string[]])[] = [
  ['喫茶', ['kissaten']], ['中華', ['ramen', 'chinese']], ['とんかつ', ['tonkatsu']], ['寿司', ['sushi']], ['そば', ['soba']],
  ['やきとり', ['yakitori']], ['居酒屋', ['yakitori']], ['書店', ['bookshop']], ['時計', ['clocks']], ['薬局', ['pharmacy']],
  ['歯科', ['dentist']], ['不動産', ['estate']], ['カメラ', ['cameras']], ['レコード', ['records']], ['自動車', ['garage']],
  ['旅館', ['inn']], ['湯波', ['buns', 'souvenirs']], ['寄木', ['souvenirs', 'lacquer']], ['倉庫', ['shutter']], ['漬', ['pickles']],
  ['甘味', ['sweets', 'wagashi']], ['扇子', ['fans']], ['茶舗', ['tea']], ['塗', ['lacquer']], ['酒造', ['sake', 'brewery']], ['墨', ['brushes']],
];
const INDEX = new Map(SHOP_TILES.map((tile, index) => [tile.id, index]));
/** The atlas index of the tile named `id`. */
export function shopTileIndex(id: string): number {
  const index = INDEX.get(id);
  if (index === undefined) throw new Error(`No shop tile "${id}".`);
  return index;
}

/** The tiles that show the trade of a fascia `title` (atlas indices; none when the title names no painted trade). */
export function shopTilesForTitle(title: string): readonly number[] {
  return title ? BY_TITLE.find(([key]) => title.includes(key))?.[1].map(shopTileIndex) ?? [] : [];
}

/**
 * The tile for one bay of a shop front: bay 0 shows the trade its fascia `title` names (so board, awning and shop
 * agree); the other bays, and shops without a painted trade, take a front of `set` by the lot's `seed`, lattice fronts
 * `lattice` times as often (a townhouse row is mostly teahouses and homes), never `avoid` (the bay beside it).
 */
export function shopTileFor(title: string, set: ShopTileSet, seed: number, bay: number, lattice = 1, avoid = -1, wood = false, spread = false): number {
  const own = bay === 0 ? shopTilesForTitle(title) : [];
  if (own.length) return own[hashInts(seed, 2021, 3) % own.length]!;
  let total = 0;
  // `wood`: only the side walls that suit a timber or plaster building. A round-22 shop is drawn only by round 22's fronts (`spread`).
  const weight = (tile: ShopTile, index: number) => tile.set !== set || index === avoid || wood && !tile.wood || tile.extra && !spread ? 0
    : tile.free * (tile.lattice ? lattice : 1);
  SHOP_TILES.forEach((tile, index) => { total += weight(tile, index); });
  // `spread` (round 22): the bays after the first draw from a well-mixed hash. hashInts changes only its low bits with
  // its last value, so round 21's bays drew almost the same roll and a wide front alternated two tiles.
  let hash = hashInts(seed, 2021, 5, bay);
  if (spread && bay > 0) { hash ^= hash >>> 16; hash = Math.imul(hash, 0x7feb352d); hash ^= hash >>> 15; hash = Math.imul(hash, 0x846ca68b); hash = (hash ^ hash >>> 16) >>> 0; }
  let roll = hash / 4294967296 * total;
  for (let index = 0; index < SHOP_TILES.length; index++) {
    roll -= weight(SHOP_TILES[index]!, index);
    if (roll < 0) return index;
  }
  return SHOP_TILES.findIndex(tile => tile.set === set);
}

/**
 * How tiles fill an opening `width` x `height` (m): `count` side by side, each `tall` high from the pavement, showing
 * the share `crop` of its width (a narrow shop shows less of the painting rather than squeezing it by more than a
 * tenth; a wide one stretches it by at most a quarter before another tile joins).
 */
export function shopTileLayout(width: number, height: number, tallest: number = SHOP_TILE_TALLEST, least = .6): { count: number; crop: number; tall: number } {
  const tall = Math.min(height, tallest), natural = tall * SHOP_TILE_METRES.width / SHOP_TILE_METRES.height;
  const count = Math.max(1, Math.ceil(width / (natural * 1.25) - 1e-6)), stretch = width / count / natural;
  // `least`: the smallest share of a tile shown (a tall narrow pane shows a slice of a hall rather than squeezing it).
  return { count, crop: Math.min(1, Math.max(least, stretch / .9)), tall };
}

/**
 * The atlas rectangle (u0, v0, u1, v1) of tile `index`, showing the share `crop` of its width from the side `anchor`
 * (0 left, .5 centred, 1 right); `mirror` flips it left to right (a tile without lettering shown both ways).
 */
export function shopTilePrint(index: number, crop = 1, anchor = .5, mirror = false): [number, number, number, number] {
  const { columns, rows, width, height, pad } = SHOP_TILE_GRID, cellW = width + pad * 2, cellH = height + pad * 2;
  const i = ((index % SHOP_TILES.length) + SHOP_TILES.length) % SHOP_TILES.length;
  const x = i % columns * cellW + pad, y = Math.floor(i / columns) * cellH + pad, shown = width * Math.min(1, Math.max(.1, crop));
  const x0 = x + (width - shown) * Math.min(1, Math.max(0, anchor)), x1 = x0 + shown, W = columns * cellW, H = rows * cellH;
  const u0 = (x0 + .5) / W, u1 = (x1 - .5) / W, v0 = 1 - (y + height - .5) / H, v1 = 1 - (y + .5) / H;
  return mirror ? [u1, v0, u0, v1] : [u0, v0, u1, v1];
}

/** One tile of a laid-out front: its atlas index, print rectangle and span along the opening (m from its left end). */
export interface ShopBay { readonly tile: number; readonly print: [number, number, number, number]; readonly from: number; readonly to: number }
/**
 * The bays of a shop front `width` x `height` (m): which tile hangs in each and the part of it shown. Bay 0, the
 * fascia's own trade (or the tile `first`, if given), is at `from` 0, which the builder puts at the viewer's left.
 */
export function shopBays(title: string, set: ShopTileSet, seed: number, width: number, height: number, lattice = 1, first = -1,
  more: { readonly least?: number; readonly wood?: boolean; readonly spread?: boolean } = {}): { bays: ShopBay[]; tall: number } {
  const { count, crop, tall } = shopTileLayout(width, height, set === 'lobby' || set === 'dock' ? LOBBY_TILE_TALLEST : SHOP_TILE_TALLEST, more.least), bays: ShopBay[] = [];
  for (let bay = 0, last = -1; bay < count; bay++) {
    const tile = bay === 0 && first >= 0 ? first : shopTileFor(title, set, seed, bay, lattice, last, more.wood, more.spread), about = SHOP_TILES[tile]!;
    const mirror = about.text === undefined && hashInts(seed, 2021, 7, bay) % 2 === 1;
    bays.push({ tile, print: shopTilePrint(tile, crop, about.text ?? .5, mirror), from: width * bay / count, to: width * (bay + 1) / count });
    last = tile;
  }
  return { bays, tall };
}

/**
 * The part of a bay's print behind the stretch `from`..`to` of the opening (m, within the bay): a row of panes shows
 * one painted hall continuing behind its piers (round 22, the landmarks' colonnades).
 */
export function shopBaySlice(bay: ShopBay, from: number, to: number): [number, number, number, number] {
  const [u0, v0, u1, v1] = bay.print, span = bay.to - bay.from || 1;
  return [u0 + (u1 - u0) * (from - bay.from) / span, v0, u0 + (u1 - u0) * (to - bay.from) / span, v1];
}
