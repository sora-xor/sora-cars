import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import type * as THREE from 'three';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, type CityMaterialKey } from '../src/game/three/period-city/geometry';
import type { PeriodDistrict, PeriodLot, PeriodTypology } from '../src/game/three/period-city/layout';
import { enamelSignGlow, shopTileLight } from '../src/game/three/period-city/materials';
import { lanternIndex } from '../src/game/three/period-city/signs';
import { LOBBY_TILE_TALLEST, SHOP_TILE_GRID, SHOP_TILE_SHEETS, SHOP_TILE_TALLEST, SHOP_TILES, shopArt, shopBays, shopTileFor, shopTileIndex, shopTileLayout,
  shopTilePrint, shopTilesForTitle } from '../src/game/three/period-city/shop-tiles';
import { buildShopfronts, runs, sheetTiles } from '../scripts/build-r21-shopfronts';
import { kerbSigns } from '../src/game/three/period-city/kerb-signs';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');

test('round twenty-one shops: the atlas holds every sheet\'s twelve tiles, each named once, in a grid that fits them', () => {
  const { columns, rows, sheetColumns, sheetRows } = SHOP_TILE_GRID;
  assert.equal(SHOP_TILES.length, SHOP_TILE_SHEETS.length * sheetColumns * sheetRows);
  assert.ok(SHOP_TILES.length <= columns * rows);
  assert.equal(new Set(SHOP_TILES.map(tile => tile.id)).size, SHOP_TILES.length);
  SHOP_TILES.forEach((tile, index) => assert.equal(shopTileIndex(tile.id), index));
  assert.throws(() => shopTileIndex('no such shop'));
  // Each set can fill a front on its own, and every lantern word is one the lantern atlas prints.
  for (const set of ['showa', 'trad', 'lobby', 'dock', 'side'] as const) assert.ok(SHOP_TILES.filter(tile => tile.set === set && tile.free > 0).length >= 8, set);
  for (const tile of SHOP_TILES) if (tile.lantern) assert.doesNotThrow(() => lanternIndex(tile.lantern!), tile.id);
  // Lattice fronts are townhouse fronts; lobby tiles carry no lettering.
  assert.ok(SHOP_TILES.filter(tile => tile.lattice).every(tile => tile.set === 'trad'));
  assert.ok(SHOP_TILES.filter(tile => tile.set === 'lobby').every(tile => tile.text === undefined && !tile.lantern));
});

test('round twenty-one shops: a tile\'s print lies inside its own cell, crops from the side its lettering is on, and mirrors', () => {
  const { columns, rows, width, height, pad } = SHOP_TILE_GRID, W = columns * (width + pad * 2), H = rows * (height + pad * 2);
  SHOP_TILES.forEach((_, index) => {
    const [u0, v0, u1, v1] = shopTilePrint(index), x = index % columns * (width + pad * 2) + pad, y = Math.floor(index / columns) * (height + pad * 2) + pad;
    // Half a texel inside the tile on every side: the padding beyond is the tile's own edge.
    assert.ok(Math.abs(u0 * W - (x + .5)) < 1e-9 && Math.abs(u1 * W - (x + width - .5)) < 1e-9, `tile ${index} u`);
    assert.ok(Math.abs((1 - v1) * H - (y + .5)) < 1e-9 && Math.abs((1 - v0) * H - (y + height - .5)) < 1e-9, `tile ${index} v`);
  });
  const whole = shopTilePrint(7), left = shopTilePrint(7, .75, 0), right = shopTilePrint(7, .75, 1), centre = shopTilePrint(7, .75);
  assert.ok(Math.abs(left[0] - whole[0]) < 1e-9 && left[2] < whole[2]);
  assert.ok(Math.abs(right[2] - whole[2]) < 1e-9 && right[0] > whole[0]);
  assert.ok(centre[0] > whole[0] && centre[2] < whole[2] && Math.abs((centre[0] + centre[2]) - (whole[0] + whole[2])) < 1e-9);
  assert.ok(Math.abs((left[2] - left[0]) * W - (width * .75 - 1)) < 1e-6);
  const mirrored = shopTilePrint(7, 1, .5, true);
  assert.deepEqual(mirrored, [whole[2], whole[1], whole[0], whole[3]]);
});

test('round twenty-one shops: tiles fill an opening without stretching by more than a quarter or squeezing by more than a tenth', () => {
  for (let width = 3; width <= 24; width += .37) for (const height of [2.3, 2.5, 2.75, 3.3]) {
    const { count, crop, tall } = shopTileLayout(width, height), natural = tall * 2;
    assert.equal(tall, Math.min(height, SHOP_TILE_TALLEST));
    assert.ok(count >= 1 && crop >= .6 && crop <= 1);
    // What is shown of the painting, at the scale it is shown: a narrow shop shows less of it rather than squeezing it.
    const scale = width / count / (natural * crop);
    assert.ok(scale <= 1.2501 && scale >= .899, `${width} x ${height}: ${count} tiles at ${scale}`);
  }
  // A lobby bay hangs its tile up to an office ground floor's height, a shop front never taller than its own storey.
  assert.equal(shopTileLayout(5.3, 4.2, LOBBY_TILE_TALLEST).tall, 4.2);
  assert.equal(shopTileLayout(5.3, 4.2).tall, SHOP_TILE_TALLEST);
  assert.equal(shopBays('', 'lobby', 7, 5.3, 4.2).tall, 4.2);
});

test('round twenty-one shops: a shop shows the trade its fascia names, and its other bays never repeat their neighbour', () => {
  // Every fascia title of the sign atlas that names a painted trade finds its tile.
  const titles: Record<string, string> = { '喫茶 白鳥': 'kissaten', '純喫茶 夕凪': 'kissaten', 'とんかつ 平八': 'tonkatsu', '寿司 政': 'sushi', 'そば処 長寿庵': 'soba',
    'やきとり 鳥八': 'yakitori', '居酒屋 さくら': 'yakitori', '松風書店': 'bookshop', '丸山時計店': 'clocks', '小林薬局': 'pharmacy', '千代田歯科': 'dentist',
    '九段不動産': 'estate', '神田カメラ': 'cameras', 'レコード 音楽堂': 'records', 'SORA 自動車': 'garage', '旅館 山水': 'inn', '三栄倉庫': 'shutter',
    '京漬物 花よし': 'pickles', '奈良漬 森の屋': 'pickles', '京扇子 白梅堂': 'fans', '茶舗 宇治園': 'tea', '会津塗 漆器 塗師屋': 'lacquer', '奈良墨 古梅堂': 'brushes' };
  for (const [title, id] of Object.entries(titles)) {
    assert.deepEqual(shopTilesForTitle(title), [shopTileIndex(id)], title);
    for (let seed = 1; seed < 40; seed++) assert.equal(shopTileFor(title, 'showa', seed, 0), shopTileIndex(id));
  }
  assert.deepEqual(shopTilesForTitle('中華料理 龍門').map(i => SHOP_TILES[i]!.id), ['ramen', 'chinese']);
  assert.deepEqual(shopTilesForTitle(''), []);
  assert.deepEqual(shopTilesForTitle('天空生命'), []);
  const seen = new Set<number>();
  for (let seed = 1; seed < 400; seed++) {
    for (const set of ['showa', 'trad', 'lobby', 'dock', 'side'] as const) {
      const tile = shopTileFor('', set, seed, 0);
      assert.equal(SHOP_TILES[tile]!.set, set);
      assert.equal(shopTileFor('', set, seed, 0), tile, 'by the seed alone');
      seen.add(tile);
      // A second bay is a neighbouring tenant: of the set, whatever the fascia says, and never the tile beside it.
      const next = shopTileFor('松風書店', set, seed, 1, 1, tile);
      assert.ok(SHOP_TILES[next]!.set === set && next !== tile);
    }
    const { bays } = shopBays('松風書店', 'showa', seed, 13, 2.5);
    assert.equal(bays.length, 3);
    assert.equal(bays[0]!.tile, shopTileIndex('bookshop'));
    bays.forEach((bay, i) => {
      assert.ok(Math.abs(bay.from - 13 * i / 3) < 1e-9 && Math.abs(bay.to - 13 * (i + 1) / 3) < 1e-9);
      if (i) assert.notEqual(bay.tile, bays[i - 1]!.tile);
      // Lettering is never mirrored.
      if (SHOP_TILES[bay.tile]!.text !== undefined) assert.ok(bay.print[0] < bay.print[2]);
    });
    assert.equal(shopBays('', 'showa', seed, 5, 2.5, 1, shopTileIndex('shutter')).bays[0]!.tile, shopTileIndex('shutter'));
  }
  // Over many lots every free tile turns up; a townhouse row asked for lattice fronts is mostly lattice.
  // (Round 22's extra shops are drawn only by round 22's fronts: tests/finish-pass-r22-shops.test.ts.)
  for (const [index, tile] of SHOP_TILES.entries()) if (tile.free > 0 && !tile.extra) assert.ok(seen.has(index), tile.id);
  let lattice = 0;
  for (let seed = 1; seed <= 400; seed++) if (SHOP_TILES[shopTileFor('', 'trad', seed, 0, 40)]!.lattice) lattice++;
  assert.ok(lattice > 360, `${lattice} of 400 lattice fronts`);
});

function lot(typology: PeriodTypology, district: PeriodDistrict, seed: number, width: number, storeys: number): PeriodLot {
  return { id: `${typology}-${seed}`, seed, typology, district, row: 1, side: 1, p: 0, x: 0, z: 0, yaw: 0, clearance: 3.5, width, depth: 11, storeys, base: 0, rise: 0,
    footprint: { x: 0, z: 5.5, yaw: 0, halfX: width / 2, halfZ: 5.5 } };
}
function build(lots: readonly PeriodLot[]): Map<CityMaterialKey, THREE.BufferGeometry> {
  const builder = new CityMeshBuilder(0, 0);
  for (const item of lots) buildLot(builder, item, []);
  return builder.finish();
}
const positions = (geometry: THREE.BufferGeometry | undefined) => geometry ? Array.from(geometry.getAttribute('position').array as Float32Array) : [];

test('round twenty-one shops: switched off, no painted front is built; switched on, the fronts are painted and every other draw is as before', () => {
  const cases: [PeriodTypology, PeriodDistrict, number, number][] = [['shophouse', 'kanda', 6, 2], ['zakkyo', 'kanda', 9.5, 6], ['machiya', 'nikko', 7, 2],
    ['ryokan', 'onsen', 18, 3], ['mansion', 'kanda', 24, 5], ['office', 'office', 26, 8], ['shophouse', 'residential', 5, 3], ['zakkyo', 'harbour', 7, 4]];
  const lots = cases.flatMap(([typology, district, width, storeys], i) => Array.from({ length: 6 }, (_, k) => lot(typology, district, 1000 + i * 97 + k * 13, width, storeys)));
  const was = shopArt.value, kerb = kerbSigns.value;
  try {
    // Round 25's boards before painted shops (kerb-signs.ts, tests/finish-pass-r25-city.test.ts) are off: this is round 21's fronts.
    kerbSigns.value = 0;
    shopArt.value = 0;
    const off = build(lots);
    assert.equal(off.has('shop'), false);
    shopArt.value = 1;
    const on = build(lots), shop = on.get('shop');
    assert.ok(shop && shop.getAttribute('position').count >= lots.length * 4, 'a painted front on every lot');
    // Signs, roofs and banners come from the lots' random streams after their ground floors: unchanged, they show the
    // painted fronts took no draw from those streams.
    for (const key of ['sign', 'roof', 'flag'] as const) assert.deepEqual(positions(on.get(key)), positions(off.get(key)), key);
    // The painted fronts replace modelled bars, mullions and panes: fewer triangles, not more.
    const triangles = (map: Map<CityMaterialKey, THREE.BufferGeometry>) => [...map.values()].reduce((sum, g) => sum + g.getIndex()!.count / 3, 0);
    assert.ok(triangles(on) < triangles(off), `${triangles(on)} triangles on, ${triangles(off)} off`);
    // Every painted face carries a tile's print inside the atlas and its light: a seed that lights it with the shops
    // (under the dusk's ground share) unless it is a house's lattice, and a level near 1.
    const uv = shop.getAttribute('uv'), colour = shop.getAttribute('color');
    for (let i = 0; i < uv.count; i++) {
      assert.ok(uv.getX(i) > 0 && uv.getX(i) < 1 && uv.getY(i) > 0 && uv.getY(i) < 1);
      assert.ok(colour.getX(i) >= 0 && colour.getX(i) < .6 && colour.getY(i) > .33 && colour.getY(i) < 1.15 && (colour.getZ(i) === 0 || Math.abs(colour.getZ(i) - .7) < 1e-6));
    }
    for (const map of [off, on]) for (const geometry of map.values()) geometry.dispose();
  } finally { shopArt.value = was; kerbSigns.value = kerb; }
});

test('round twenty-one shops: the material lights the painting by its own light and the city can switch the fronts off', async () => {
  assert.deepEqual(shopTileLight.value.toArray(), [.75, 1.8, .6, -.5]);
  // Round 22 raised the default to 2 (tests/finish-pass-r22-shops.test.ts); 1 is still round 21's fronts.
  assert.equal(shopArt.value, 2);
  const [materials, index, geometry, world] = await Promise.all([source('game/three/period-city/materials.ts'), source('game/three/period-city/index.ts'),
    source('game/three/period-city/geometry.ts'), source('game/three/world.ts')]);
  // The painting's light parts glow with the windows' gain, its cores above the rest; a face is lit by its seed as a shop window is.
  assert.ok(materials.includes('totalEmissiveRadiance += shopPaint.rgb * mix(vec3(1.), vec3(1., .78, .5), vColor.b) * shopGlow * (shopRoom + cityShopLight.y * shopCore * mix(1., cityShopWall.z, shopWall))\n'));
  assert.ok(materials.includes('float shopLit = cityWindows.y > 0. && vColor.r - 2. * shopWall < cityWindows.w ? 1. : 0.;'));
  assert.ok(materials.includes('vec4 shopPaint = texture2D(map, vMapUv, cityShopLight.w);'));
  // Hidden until its atlas has loaded; a failed load turns the fronts off rather than leaving holes.
  assert.ok(materials.includes("material.name = 'period-city-shop-fronts'; material.visible = false;"));
  assert.ok(materials.includes('() => { material.visible = true; settle(); }, undefined,\n    () => { shopTilesFailed.value = true; settle(); });'));
  // The race waits for the atlas (loaded or failed) before it warms up, so no ground floor is a hole at GO.
  assert.ok(materials.includes('const night = new Promise<void>(resolve => { settle = resolve; });'));
  assert.ok(materials.includes('material.userData.ready = Promise.all([night, dayReady]).then(() => undefined);'));
  const ready = index.match(/artReady\(\): Promise<void> \{[\s\S]*?\n  \}/)?.[0] ?? '';
  assert.ok(ready.includes('return Promise.all(art).then(() => undefined);'));
  assert.ok(ready.includes('const art = [this.materials.shop.userData.ready as Promise<void> | undefined, this.people.ready()];'));
  assert.ok(ready.includes('art.push(this.materials.forecourt.userData.ready)'));
  assert.ok(world.includes('this.architectureAmbient.apply([...this.buildings, ...this.apartments]), this.periodCity.artReady()]).then(async ([assets, props]) => {'));
  assert.ok(index.includes('const real = isRealPicture(), paintedFailed = shopTilesFailed.value && !real;'));
  assert.ok(index.includes('if (paintedFailed && shopArt.value > 0) { shopArtSetAside = shopArt.value; shopArt.value = 0;'));
  assert.ok(index.includes("mesh.castShadow = !SHADOWLESS.has(material) && material !== 'shop';"));
  assert.ok(index.includes('if (!shopfrontsUrl) shopArt.value = 0;'));
  assert.ok(geometry.includes("key === 'awning' || key === 'shop'"));
  // Round 22's atlas holds round 21's tiles first, in the same order, and more after them.
  assert.ok(world.includes("asset('r22/shops/shopfronts-v3-night.webp')"));
});

test('round twenty-one shops: enamel and painted wall signs are marked, and keep a quarter of a lit box\'s own light', async () => {
  assert.equal(enamelSignGlow.value, .25);
  const [materials, buildings, index] = await Promise.all([source('game/three/period-city/materials.ts'), source('game/three/period-city/buildings.ts'),
    source('game/three/period-city/index.ts')]);
  // Only faces carrying the marker colour lose light; the sign material reads the vertex colour for nothing else (no tint), so at 1 every sign is as before.
  assert.ok(materials.includes("if (vColor.b > .99 && vColor.r + vColor.g < .01) totalEmissiveRadiance *= cityEnamelGlow;"));
  assert.ok(materials.includes(".replace('#include <color_fragment>', '')"));
  assert.ok(buildings.includes('const ENAMEL_SIGN = new THREE.Color(0, 0, 1);'));
  // Round 26 (CITY) marks two more painted faces in the real picture only (the A-board, a shed's lettering), each behind
  // isRealPicture() on its own line: the pixel and clean pictures still mark these three.
  const marks = buildings.split('\n').filter(line => line.includes('b.colour.copy(ENAMEL_SIGN);'));
  // The pachinko hall's board is a fourth unguarded line, but its panel exists in the real picture only.
  const hall = '  const fitted = isRealPicture() && pachinkoEntrance(lot);\n  const panel = fitted ? hallBoard(b, lot, ground, h + 2.2, detail === 2) : null;\n';
  assert.ok(buildings.includes(hall) && buildings.includes('  if (panel) {\n    b.colour.copy(ENAMEL_SIGN);\n'), 'the pachinko board is marked in the real picture only');
  assert.equal(marks.filter(line => !line.includes('isRealPicture()')).length, 3 + 1, 'the tin strips, the tin board and the painted flank advertisement, then the pachinko board');
  assert.equal(marks.filter(line => line.includes('if (isRealPicture()) b.colour.copy(ENAMEL_SIGN);')).length, 2, 'the real picture\'s A-board and shed lettering');
  assert.ok(index.includes('set enamelGlow(value: number) { enamelSignGlow.value = Math.max(0, value); }'));
  // A low shed's flank carries marked strips; a fascia board, a lit box, is not marked.
  const builder = new CityMeshBuilder(0, 0);
  for (let k = 0; k < 40; k++) buildLot(builder, lot('shophouse', 'kanda', 5000 + k * 31, 6, 2), []);
  const sign = builder.finish().get('sign')!, colour = sign.getAttribute('color');
  let marked = 0, plain = 0;
  for (let i = 0; i < colour.count; i++) if (colour.getZ(i) > .99 && colour.getX(i) + colour.getY(i) < .01) marked++; else plain++;
  assert.ok(marked >= 40 && plain >= 160, `${marked} marked, ${plain} plain sign corners`);
});

test('round twenty-one shops: the atlas build finds tiles between white gutters, wherever the model drew them', () => {
  assert.deepEqual(runs(10, at => at < 2 || at === 5 || at > 8, 2), [[2, 5], [6, 9]]);
  assert.deepEqual(runs(6, () => false, 2), [[0, 6]]);
  // A 2 x 2 sheet with uneven gutters: tiles of a flat colour each.
  const width = 120, height = 80, data = new Uint8Array(width * height * 4).fill(255);
  const cells: [number, number, number, number, number][] = [[6, 5, 55, 36, 40], [63, 5, 114, 36, 90], [6, 44, 55, 75, 140], [63, 44, 114, 75, 190]];
  for (const [x0, y0, x1, y1, value] of cells) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) data.set([value, value / 2, 10, 255], (y * width + x) * 4);
  const sheet = { width, height, data };
  assert.deepEqual(sheetTiles(sheet, 2, 2), cells.map(([x0, y0, x1, y1]) => [x0 + 3, y0 + 3, x1 - 3, y1 - 3]));
  assert.throws(() => sheetTiles(sheet, 3, 2));
  // Packed in sheet order, each tile inside its own repeated edge.
  const { columns, rows, width: w, height: h, pad, sheetColumns, sheetRows } = SHOP_TILE_GRID;
  const full = { width: 60 * sheetColumns, height: 40 * sheetRows, data: new Uint8Array(60 * sheetColumns * 40 * sheetRows * 4).fill(255) };
  for (let r = 0; r < sheetRows; r++) for (let c = 0; c < sheetColumns; c++) for (let y = r * 40 + 4; y < r * 40 + 36; y++) for (let x = c * 60 + 4; x < c * 60 + 56; x++)
    full.data.set([20 + (r * sheetColumns + c) * 15, 60, 30, 255], (y * full.width + x) * 4);
  const atlas = buildShopfronts([full]);
  assert.equal(atlas.width, columns * (w + pad * 2)); assert.equal(atlas.height, rows * (h + pad * 2));
  for (let index = 0; index < sheetColumns * sheetRows; index++) {
    const x = index % columns * (w + pad * 2), y = Math.floor(index / columns) * (h + pad * 2);
    for (const [px, py] of [[x, y], [x + pad + w / 2, y + pad + h / 2], [x + w + pad * 2 - 1, y + h + pad * 2 - 1]] as const)
      assert.equal(atlas.data[(py * atlas.width + px) * 4], 20 + index * 15, `tile ${index} at ${px}, ${py}`);
  }
});
