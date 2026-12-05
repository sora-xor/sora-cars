/**
 * Signs at the eye line and the kerb (graphics round 25, docs/graphics-r25/city.md).
 *
 * The chase camera sees every shop front at a slant down the street, so a fascia and a painted front read as thin
 * wedges; what faces it front on is anything that stands out from the facade at right angles. The repaints and the
 * street cutscenes are full of exactly that at head height: a shop's board hung from a bracket over the pavement
 * (吊り看板), the standing board by its door (立て看板), each with the shop's own word. Round 24's street had them only
 * high up (the tall 袖看板) or flat against the wall.
 *
 * `kerbSigns` (PeriodCity.kerbSigns): 1 hangs a board from a bracket at the near edge of an open painted shop (the edge
 * drivers come toward; at the far edge the shop's own awning hid it) and stands an A-board on the pavement by its far
 * edge, both turned to the street's two directions; 0 builds the street exactly as round 24 did.
 * `tenantWords` (PeriodCity.tenantWords): 1 gives each panel of a stacked tenant sign a whole name of at most two
 * characters, centred (round 24 stretched a slice of a taller print over each panel, cutting strokes at its edges); 0
 * as before. Both are build-time switches: setting one rebuilds the city's chunks.
 */

export const kerbSigns = { value: 1 };
export const tenantWords = { value: 1 };

/**
 * The boards' words for painted trades the shop-board list (buildings.ts SHOP_BOARD_WORDS) leaves out, where the sign
 * atlas prints one (signs.ts, its regional words included). The first the street's own sign pool holds is used (with no
 * pool, as in Tokyo, the first of the original set), so Nishijin weaving is Kyoto's and Aizu lacquer Aizu's.
 */
export const KERB_TRADE_WORDS: Readonly<Record<string, readonly string[]>> = { wagashi: ['京菓子', '饅頭'], tea: ['茶舗'], sake: ['酒蔵'],
  pickles: ['漬物', '奈良漬'], fans: ['扇子'], tofu: ['豆腐', '湯葉'], sweets: ['甘味', '饅頭'], brushes: ['筆', '墨'], lacquer: ['会津塗'],
  kimono: ['西陣織'], incense: ['仏具'] };
/**
 * A Shōwa shop front whose trade the atlas has no word for hangs an upstairs tenant's board, as such streets do (2F 麻雀,
 * a clinic, a pawnbroker): never another shop's trade or a place name (日光 over a Tokyo greengrocer, round 25's first
 * cut). A traditional front with no word of its own hangs none.
 */
export const UPSTAIRS_WORDS: readonly string[] = ['麻雀', '質', '歯科', '内科', '不動産', '学習塾', '英会話', '金融', 'スナック', '喫茶'];

/** A vertical sign print's width and height in texels (signs.ts VERTICAL). */
const PRINT = { width: 128, height: 512 } as const;

/**
 * A board showing `slice` (0 bottom .. 1 top) of a vertical print at its own aspect, `width` metres across, no taller
 * than `tallest` (narrower then, so the lettering keeps its shape).
 */
export function boardSize(slice: readonly [number, number], width: number, tallest: number): { width: number; height: number } {
  const aspect = (slice[1] - slice[0]) * PRINT.height / PRINT.width, height = width * aspect;
  return height <= tallest ? { width, height } : { width: width * tallest / height, height: tallest };
}

/**
 * The word index a shop's kerb boards print: its own trade's word (`named`, an index), else the first of its trade's
 * KERB_TRADE_WORDS the street's `pool` holds (no pool: the original `originals` signs), else an upstairs tenant's for a
 * Shōwa front (`roll` in 0..1 picks it), else -1 for no boards.
 */
export function kerbWord(trade: string, named: number, showa: boolean, pool: readonly number[] | null, originals: number,
  indexOf: (word: string) => number, roll: number): number {
  if (named >= 0) return named;
  for (const word of KERB_TRADE_WORDS[trade] ?? []) {
    const index = indexOf(word);
    if (pool ? pool.includes(index) : index < originals) return index;
  }
  return showa ? indexOf(UPSTAIRS_WORDS[Math.min(UPSTAIRS_WORDS.length - 1, Math.floor(roll * UPSTAIRS_WORDS.length))]!) : -1;
}

/** The first sign in `pool` from position `from` on (wrapping) whose word `wordOf` gives at most `most` characters; `pool[from]` if none. */
export function shortWord(pool: readonly number[], from: number, wordOf: (index: number) => string, most = 2): number {
  for (let i = 0; i < pool.length; i++) {
    const index = pool[(from + i) % pool.length]!;
    if ([...wordOf(index)].length <= most) return index;
  }
  return pool[from % pool.length]!;
}
