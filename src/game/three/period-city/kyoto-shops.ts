import { type CityMaterialKey, type CityMeshBuilder, type Vec3, WALL_PATTERN, WINDOW_KIND } from './geometry';
import { LOBBY_LEVEL, LOBBY_WARMTH, shopArt, shopTileIndex, shopTilePrint } from './shop-tiles';

/**
 * South corners of Shijō/Kawaramachi. Approximate the street walls on the
 * GSI gazo2 aerial (17/114967–8/51915), preserving the cut corners and the
 * opening between them. Bay spacing and display contents are interpretations.
 * Takashimaya's 1974 extension and the pale, windowed pre-refit exterior:
 * https://www.takashimaya.co.jp/kyoto/departmentstore/special/kyoto_kawaramachi_80th_photographs/
 * https://ameblo.jp/ryuw-3/entry-12956573925.html (1992 photograph)
 * Original 1976 Hankyu exterior, p. 3, and store history, p. 4:
 * https://www.sumitomo-rd.co.jp/uploads/20210323_kyotokawaramatigarden_newshop.pdf
 * https://www.sumitomo-rd.co.jp/uploads/20210415_kyotokawaramachi-garden_Opening-date-decided.pdf
 */
type Random = () => number;

/** A run of bays, left to right as seen from outside, including on a chamfer. */
function facade(b: CityMeshBuilder, random: Random, x: number, z: number, endX: number, endZ: number, hankyu: boolean) {
  const width = Math.hypot(endX - x, endZ - z), dx = (endX - x) / width, dz = (endZ - z) / width;
  const point = (u: number, y: number, out: number): Vec3 => [x + dx * u - dz * out, y, z + dz * u + dx * out];
  const face = (key: CityMaterialKey, a: number, c: number, low: number, high: number, out: number) =>
    b.face(key, [point(a, low, out), point(c, low, out), point(c, high, out), point(a, high, out)], [-dz, 0, dx]);
  const corner = dx !== 0 && dz !== 0;
  b.tint(hankyu ? '#52443a' : '#d8d3c4');
  face('wall', 0, width, -1, 31, 0);
  const bays = Math.round(width / 7), step = width / bays;
  const displays = ['mannequins', 'lifts', 'books', 'electronics', 'mannequins', 'lounge'];
  for (let i = 0; i < bays; i++) {
    const u = i * step;
    b.tint('#5b5045');
    face('metal', u, u + .28, -.2, hankyu ? 4.1 : 30.8, .08);
    if (shopArt.value >= 2) {
      b.print = shopTilePrint(shopTileIndex(corner ? 'lifts' : displays[i % displays.length]!));
      b.colour.setRGB(.05, LOBBY_LEVEL, LOBBY_WARMTH);
      face('shop', u + .29, u + step - .08, .08, 3.95, .06);
    } else {
      b.window = [random(), WINDOW_KIND.shop];
      b.tint('#4c4644');
      face('glass', u + .29, u + step - .08, .08, 3.95, .06);
    }
    if (hankyu && corner) continue;
    for (let floor = hankyu ? 6 : 0; floor <= 6; floor++) {
      const low = floor * 3.7 + 5.55;
      b.window = [random(), WINDOW_KIND.shop];
      b.tint(hankyu ? '#687478' : '#555354');
      const inset = hankyu ? .13 : .65;
      face('glass', u + inset, u + step - inset, low, low + (hankyu ? 2.96 : 2.12), .055);
      b.tint('#887e73');
      for (let m = 1; m <= 3; m++) {
        const p = u + inset + (step - 2 * inset) * m / 4;
        face('metal', p - .045, p + .045, low, low + (hankyu ? 2.96 : 2.12), .1);
      }
    }
  }
  if (hankyu && !corner) {
    for (let row = 0; row < 44; row++) {
      b.tint(row % 3 ? '#84694f' : '#97775a');
      face('metal', 0, width, 4.7 + row * .51, 5.06 + row * .51, .09);
    }
  }
  return { point, face, width };
}

/** The corner towers' lettering is part of the mesh, independent of the street sign atlas. */
function lettering(panel: ReturnType<typeof facade>, text: string,
  centre: number, top: number, size: number): void {
  const glyphs: Record<string, string[]> = {
    '高': ['000010000', '111111111', '001000100', '001111100', '000000000', '111111111', '101111101', '101000101', '101111101', '100000011'],
    '阪': ['111011111', '101010000', '110010000', '110011111', '101011001', '101011001', '111010110', '100100110', '100101001', '101010001'],
    '急': ['001111100', '010001000', '111111110', '000000010', '011111110', '000000010', '111111110', '000010000', '101001001', '101000011', '001111100'],
  };
  const pitch = size / 11;
  Array.from(text).forEach((glyph, index) => {
    const left = centre + (index - text.length / 2) * size + pitch;
    glyphs[glyph]!.forEach((bits, row) => {
      for (const stroke of bits.matchAll(/1+/g)) {
        const u = left + stroke.index! * pitch;
        panel.face('metal', u, u + stroke[0].length * pitch, top - (row + 1) * pitch, top - row * pitch, .21);
      }
    });
  });
}

/** Pale concrete piers and the round red seal over the old store's corner. */
export function takashimaya(b: CityMeshBuilder, random: Random): void {
  b.pattern = WALL_PATTERN.plain;
  facade(b, random, 35, 3, -61, 3, false);
  const corner = facade(b, random, 47.8, 15.8, 35, 3, false);
  facade(b, random, 47.8, 93, 47.8, 15.8, false);
  b.tint('#c7bfb1').box('wall', -61, 47.8, -1, 31, 15.8, 93, 'bfr');
  b.side('wall', -61, 3, 15.8, -1, 31, -1);
  b.flat('wall', -61, 35, 3, 15.8, 31);
  b.face('wall', [[35, 31, 3], [47.8, 31, 15.8], [35, 31, 15.8]], [0, 1, 0]);
  b.tint('#ece1cb').box('metal', -61.2, 36, 4, 4.54, .1, 3.2);
  b.tint('#ffedc4').soffit(-61, 35, .2, 2.98, 3.99);
  b.tint('#d6ccbc');
  corner.face('metal', 0, corner.width, 4, 4.54, .14);
  const cx = corner.width / 2;
  b.tint('#655953');
  corner.face('metal', cx - .25, cx + .25, 30.7, 33, .11);
  b.tint('#b1252b');
  for (let i = 0; i < 24; i++) {
    const rim = (a: number) => corner.point(cx + 2.3 * Math.cos(a), 33.7 + 2.3 * Math.sin(a), .16);
    b.face('metal', [corner.point(cx, 33.7, .16), rim(i * Math.PI / 12), rim((i + 1) * Math.PI / 12)],
      [Math.SQRT1_2, 0, -Math.SQRT1_2]);
  }
  b.tint('#fff6df');
  lettering(corner, '高', cx, 35.14, 3.14);
}

/** Eight floors in the Sumitomo building, dark horizontal cladding around a glazed crown. */
export function kawaramachiHankyu(b: CityMeshBuilder, random: Random): void {
  b.pattern = WALL_PATTERN.plain;
  facade(b, random, 33, 3, -10, 3, true);
  const corner = facade(b, random, -10, 3, -19.8, 12.8, true);
  facade(b, random, -19.8, 12.8, -19.8, 61, true);
  b.tint('#655449').box('wall', -19.8, 33, -1, 31, 12.8, 61, 'bfl');
  b.side('wall', 33, 3, 12.8, -1, 31, 1);
  b.flat('wall', -10, 33, 3, 12.8, 31);
  b.face('wall', [[-10, 31, 3], [-19.8, 31, 12.8], [-10, 31, 12.8]], [0, 1, 0]);
  b.tint('#574337').box('metal', -10, 33.2, 4, 4.61, .1, 3.2);
  b.tint('#ffefcf').soffit(-10, 33, .2, 2.98, 3.99);
  b.tint('#3f3838');
  const cx = corner.width / 2;
  corner.face('metal', cx - 4, cx + 4, 4, 38, .14);
  b.face('metal', [corner.point(cx - 4, 38, .14), corner.point(cx + 4, 38, .14), corner.point(cx + 4, 38, -7),
    corner.point(cx - 4, 38, -7)], [0, 1, 0]);
  b.face('metal', [corner.point(cx - 4, 31, -7), corner.point(cx + 4, 31, -7), corner.point(cx + 4, 38, -7),
    corner.point(cx - 4, 38, -7)], [Math.SQRT1_2, 0, Math.SQRT1_2]);
  for (const s of [-1, 1]) {
    const u = cx + s * 4;
    b.face('metal', [corner.point(u, 31, .14), corner.point(u, 38, .14), corner.point(u, 38, -7), corner.point(u, 31, -7)],
      [-s * Math.SQRT1_2, 0, s * Math.SQRT1_2]);
  }
  b.tint('#fff2d1');
  lettering(corner, '阪急', cx, 35.6, 3.3);
}
