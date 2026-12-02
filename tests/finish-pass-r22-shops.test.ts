import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import type * as THREE from 'three';
import { buildLot, SHOP_BOARD_WORDS } from '../src/game/three/period-city/buildings';
import { signIndex } from '../src/game/three/period-city/signs';
import { CityMeshBuilder, type CityMaterialKey } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { seeded, type PeriodDistrict, type PeriodLot, type PeriodTypology } from '../src/game/three/period-city/layout';
import { shopHallDay, shopTileDay, shopWallLight } from '../src/game/three/period-city/materials';
import { LOBBY_TILE_TALLEST, SHOP_TILE_DAY_SHEETS, SHOP_TILE_GRID, SHOP_TILE_SHEETS, SHOP_TILES, shopArt, shopBays, shopBaySlice, shopTileFor, shopTileIndex,
  shopTileLayout, shopTilePrint } from '../src/game/three/period-city/shop-tiles';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
const { columns, rows, width, height, pad } = SHOP_TILE_GRID, ATLAS_H = rows * (height + pad * 2);
/** The atlas tile a print's v range lies in (its row) and u range (its column). */
function tileOf(u: number, v: number): number {
  const row = Math.floor((1 - v) * ATLAS_H / (height + pad * 2)), column = Math.floor(u * columns);
  return row * columns + column;
}

test('round twenty-two shops: every night sheet has its daylight sheet, and the new sets are catalogued', () => {
  assert.equal(SHOP_TILE_DAY_SHEETS.length, SHOP_TILE_SHEETS.length);
  assert.equal(SHOP_TILES.length, SHOP_TILE_SHEETS.length * 12);
  assert.ok(SHOP_TILES.length <= columns * rows);
  // Round 21's sixty tiles keep their places, so its fronts pick the same paintings.
  assert.deepEqual(SHOP_TILES.slice(0, 60).map(tile => tile.set), [...Array(12).fill('showa'), ...Array(12).fill('trad'), ...Array(12).fill('showa'), ...Array(12).fill('trad'),
    ...Array(12).fill('lobby')]);
  assert.equal(shopTileIndex('yakitori'), 0); assert.equal(shopTileIndex('hotel'), 59);
  assert.deepEqual(SHOP_TILES.slice(60, 72).map(tile => tile.set), Array(12).fill('dock'));
  assert.deepEqual(SHOP_TILES.slice(72, 84).map(tile => tile.set), Array(12).fill('side'));
  // Twelve more Showa shops, which only round 22's fronts draw: round 21's (shopArt 1) pick among the first sixty as they did.
  assert.ok(SHOP_TILES.slice(84, 96).every(tile => tile.set === 'showa' && tile.extra));
  assert.ok(SHOP_TILES.slice(0, 84).every(tile => !tile.extra));
  let extras = 0;
  for (let seed = 1; seed <= 400; seed++) {
    assert.ok(!SHOP_TILES[shopTileFor('', 'showa', seed, 0)]!.extra);
    assert.ok(!SHOP_TILES[shopTileFor('', 'showa', seed, 1, 1, 3)]!.extra);
    if (SHOP_TILES[shopTileFor('', 'showa', seed, 0, 1, -1, false, true)]!.extra) extras++;
  }
  assert.ok(extras > 80 && extras < 200, `${extras} of 400 round-22 fronts show one of the twelve new shops`);
  // The harbour and side-wall sheets carry no lettering and no lantern word; four side walls suit timber and plaster buildings.
  assert.ok(SHOP_TILES.slice(60, 84).every(tile => tile.text === undefined && !tile.lantern && !tile.lattice));
  assert.equal(SHOP_TILES.filter(tile => tile.wood).length, 4);
  assert.ok(SHOP_TILES.filter(tile => tile.wood).every(tile => tile.set === 'side'));
  for (let seed = 1; seed < 200; seed++) {
    assert.ok(SHOP_TILES[shopTileFor('', 'side', seed, 0, 1, -1, true)]!.wood, 'a timber building takes a wall that suits it');
    assert.equal(SHOP_TILES[shopTileFor('', 'dock', seed, 0)]!.set, 'dock');
  }
  // Painted clutter is marked on the fronts that draw a bicycle, crates or vending machines of their own.
  for (const id of ['tobacco', 'greengrocer', 'liquor', 'soba', 'snack', 'shutter', 'flowers']) assert.ok(SHOP_TILES[shopTileIndex(id)]!.clutter, id);
  assert.ok(!SHOP_TILES[shopTileIndex('kissaten')]!.clutter);
});

test('round twenty-two shops: a wide front\'s bays draw from the whole set, where round 21\'s alternated two tiles', () => {
  let alternating = 0, varied = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const before = shopBays('', 'lobby', seed, 62, 4.6).bays.map(bay => bay.tile), after = shopBays('', 'lobby', seed, 62, 4.6, 1, -1, { spread: true }).bays.map(bay => bay.tile);
    assert.equal(before.length, 6); assert.equal(after.length, 6);
    // The first bay is the same either way, and no bay repeats its neighbour.
    assert.equal(after[0], before[0]);
    after.forEach((tile, i) => { if (i) assert.notEqual(tile, after[i - 1]); });
    if (new Set(before).size <= 2) alternating++;
    if (new Set(after).size >= 4) varied++;
  }
  assert.ok(alternating > 100, `${alternating} of 200 round-21 rows alternate two tiles`);
  assert.ok(varied > 150, `${varied} of 200 round-22 rows show four or more`);
});

test('round twenty-two shops: a tall narrow pane shows a slice of a hall, and a row of panes one hall behind its piers', () => {
  // Mitsui Bussan's panes are 3.6 m by 4.6 m: round 21's layout squeezed the painting by a third; a slice does not.
  const squeezed = shopTileLayout(3.6, 4.6, LOBBY_TILE_TALLEST), slice = shopTileLayout(3.6, 4.6, LOBBY_TILE_TALLEST, .3);
  assert.ok(3.6 / (9.2 * squeezed.crop) < .7);
  assert.ok(Math.abs(3.6 / (9.2 * slice.crop) - .9) < 1e-9 && slice.crop > .3 && slice.crop < .5);
  // The default layout is round 21's.
  assert.deepEqual(shopTileLayout(5.3, 4.2, LOBBY_TILE_TALLEST), shopTileLayout(5.3, 4.2, LOBBY_TILE_TALLEST, .6));
  assert.equal(shopBays('', 'dock', 5, 4.4, 4.4, 1, -1, { least: .3 }).tall, 4.4);
  // A slice of a bay is linear in its print, whichever way the print runs.
  const { bays } = shopBays('', 'lobby', 11, 20, 4);
  for (const bay of bays) {
    const [u0, v0, u1, v1] = bay.print, mid = (bay.from + bay.to) / 2;
    assert.deepEqual(shopBaySlice(bay, bay.from, bay.to), bay.print);
    const [a, b, c, d] = shopBaySlice(bay, bay.from, mid);
    assert.ok(Math.abs(a - u0) < 1e-12 && Math.abs(c - (u0 + u1) / 2) < 1e-12 && b === v0 && d === v1);
    const [e, , f] = shopBaySlice(bay, mid, bay.to);
    assert.ok(Math.abs(e - (u0 + u1) / 2) < 1e-12 && Math.abs(f - u1) < 1e-12);
  }
});

function lot(typology: PeriodTypology, district: PeriodDistrict, seed: number, w: number, storeys: number, depth = 11): PeriodLot {
  return { id: `${typology}-${seed}`, seed, typology, district, row: 1, side: 1, p: 0, x: 0, z: 0, yaw: 0, clearance: 3.5, width: w, depth, storeys, base: 0, rise: 0,
    footprint: { x: 0, z: depth / 2, yaw: 0, halfX: w / 2, halfZ: depth / 2 } };
}
function build(lots: readonly PeriodLot[], level: number): Map<CityMaterialKey, THREE.BufferGeometry> {
  const was = shopArt.value;
  shopArt.value = level;
  try {
    const builder = new CityMeshBuilder(0, 0);
    for (const item of lots) buildLot(builder, item, []);
    return builder.finish();
  } finally { shopArt.value = was; }
}
const array = (geometry: THREE.BufferGeometry | undefined, name: string) => geometry ? Array.from(geometry.getAttribute(name).array as Float32Array) : [];
/** The atlas tiles a shop mesh shows (by its faces' UV centres). */
function tilesShown(shop: THREE.BufferGeometry | undefined): Set<string> {
  const out = new Set<string>();
  if (!shop) return out;
  const uv = shop.getAttribute('uv');
  for (let i = 0; i < uv.count; i += 4) {
    let u = 0, v = 0;
    for (let k = 0; k < 4; k++) { u += uv.getX(i + k) / 4; v += uv.getY(i + k) / 4; }
    out.add(SHOP_TILES[tileOf(u, v)]!.set);
  }
  return out;
}

test('round twenty-two shops: level 1 builds round 21\'s fronts; level 2 adds side walls, car park backs and open shed doors', () => {
  const lots = [
    ...Array.from({ length: 8 }, (_, k) => lot('shophouse', 'kanda', 3000 + k * 17, 6, 2)),
    ...Array.from({ length: 4 }, (_, k) => lot('zakkyo', 'kanda', 3200 + k * 17, 9.5, 6)),
    ...Array.from({ length: 4 }, (_, k) => lot('machiya', 'nikko', 3300 + k * 17, 7, 2)),
    ...Array.from({ length: 4 }, (_, k) => lot('parking', 'kanda', 3400 + k * 17, 14, 0)),
    ...Array.from({ length: 12 }, (_, k) => lot('warehouse', 'harbour', 3500 + k * 17, 20, 2, 16)),
  ];
  const one = build(lots, 1), two = build(lots, 2);
  // Level 1 knows nothing of the new sets; level 2 shows both.
  assert.deepEqual([...tilesShown(one.get('shop'))].sort(), ['showa', 'trad']);
  const shown = tilesShown(two.get('shop'));
  assert.ok(shown.has('side') && shown.has('dock') && shown.has('showa') && shown.has('trad'));
  assert.ok(two.get('shop')!.getAttribute('position').count > one.get('shop')!.getAttribute('position').count + 4 * 30);
  // Side walls are marked in the vertex colour's red (2 and up); every other painted face keeps a seed under 1.
  const red = two.get('shop')!.getAttribute('color');
  let walls = 0;
  for (let i = 0; i < red.count; i++) { const r = red.getX(i); assert.ok(r < .7 || r >= 2 && r < 2.7); if (r >= 2) walls++; }
  assert.ok(walls >= 4 * 20, `${walls / 4} side-wall faces`);
  // The painted additions take no draw from the lots' streams: roofs and banners are where they were.
  for (const key of ['roof', 'flag'] as const) assert.deepEqual(array(two.get(key), 'position'), array(one.get(key), 'position'), key);
  // A painted side wall replaces the flank's tin strips; the lit boards and fascias stay.
  assert.ok(two.get('sign')!.getAttribute('position').count < one.get('sign')!.getAttribute('position').count);
  // Timber townhouses take only the walls that suit them.
  const town = build(lots.filter(item => item.typology === 'machiya'), 2).get('shop')!, uv = town.getAttribute('uv');
  for (let i = 0; i < uv.count; i += 4) {
    const tile = SHOP_TILES[tileOf((uv.getX(i) + uv.getX(i + 2)) / 2, (uv.getY(i) + uv.getY(i + 2)) / 2)]!;
    assert.ok(tile.set === 'trad' || tile.wood, tile.id);
  }
  for (const map of [one, two]) for (const geometry of map.values()) geometry.dispose();
});

test('round twenty-two shops: modelled clutter stays away from painted clutter, the lot\'s draws unchanged', () => {
  // A muted builder runs for its draws alone.
  const builder = new CityMeshBuilder(0, 0);
  builder.mute = true;
  builder.box('metal', 0, 1, 0, 1, 0, 1); builder.beacon(0, 1, 0, 1, 1, 1, .4); builder.plant(0, 0, 0, 0, 0, 1, 1, 1, 1, 0);
  assert.equal(builder.triangles, 0); assert.equal(builder.beacons.length, 0); assert.equal(builder.flora.length, 0);
  builder.mute = false;
  builder.box('metal', 0, 1, 0, 1, 0, 1, '');
  assert.equal(builder.triangles, 12);
  // Shop-houses whose painted front has its own clutter lose metal (the bicycle, crates, vending machine) at level 2,
  // and none gains any; nobori and banners, drawn after the clutter from the same stream, are where they were.
  const lots = Array.from({ length: 60 }, (_, k) => lot('shophouse', 'kanda', 7000 + k * 29, 6.5, 2));
  let fewer = 0;
  for (const item of lots) {
    const one = build([item], 1), two = build([item], 2), metal = (map: typeof one) => map.get('metal')?.getIndex()?.count ?? 0;
    assert.deepEqual(array(two.get('flag'), 'position'), array(one.get('flag'), 'position'));
    // Level 2 adds a side wall's ledge (12 triangles) and may leave clutter out.
    assert.ok(metal(two) <= metal(one) + 36);
    if (metal(two) < metal(one)) fewer++;
    for (const map of [one, two]) for (const geometry of map.values()) geometry.dispose();
  }
  assert.ok(fewer >= 5, `${fewer} of 60 shop-houses left clutter out`);
});

test('round twenty-two shops: a painted shop\'s standing board carries its own trade\'s word', async () => {
  // Every word is one the sign atlas prints, for a tile that exists.
  for (const [id, word] of Object.entries(SHOP_BOARD_WORDS)) {
    assert.doesNotThrow(() => shopTileIndex(id), id);
    assert.doesNotThrow(() => signIndex('vertical', word), word);
  }
  assert.equal(SHOP_BOARD_WORDS.soba, 'そば'); assert.equal(SHOP_BOARD_WORDS.tea, undefined);
  const buildings = await source('game/three/period-city/buildings.ts');
  // Round 21's fronts and unpainted lots keep the street's word; a trade without a printed word stands no board.
  assert.ok(buildings.includes('if (!art22() || x.tile < 0) return drawn;'));
  assert.ok(buildings.includes("return word ? signIndex('vertical', word) : -1;"));
  // Both boards take their draw before deciding, so the lot's streams are unchanged.
  assert.ok(buildings.includes("board = boardWord(x, pickSign(b.signs, 'vertical', extra));"));
  assert.ok(buildings.includes("board = boardWord(x, pickSign(x.b.signs, 'vertical', random));"));
});

test('round twenty-two shops: a landmark\'s street-level lobby panes show one painted hall behind the piers', () => {
  const mitsui = (level: number) => {
    const was = shopArt.value;
    shopArt.value = level;
    try { const b = new CityMeshBuilder(0, 0); buildLandmark(b, 'mitsui-bussan', seeded(42)); return b.finish(); } finally { shopArt.value = was; }
  };
  const one = mitsui(1), two = mitsui(2);
  assert.equal(one.has('shop'), false);
  const shop = two.get('shop')!, uv = shop.getAttribute('uv'), position = shop.getAttribute('position');
  assert.ok(position.count >= 12 * 4, 'a painted pane in each of the twelve bays');
  // Every face is a lobby tile, hung from 1.3 m to 5.9 m (the panes' own height).
  let low = Infinity, high = -Infinity;
  for (let i = 0; i < position.count; i++) { low = Math.min(low, position.getY(i)); high = Math.max(high, position.getY(i)); }
  assert.ok(Math.abs(low - 1.3) < 1e-6 && Math.abs(high - 5.9) < 1e-6);
  for (let i = 0; i < uv.count; i += 4) assert.equal(SHOP_TILES[tileOf((uv.getX(i) + uv.getX(i + 2)) / 2, (uv.getY(i) + uv.getY(i + 2)) / 2)]!.set, 'lobby');
  // The painting continues behind the piers: metres per unit of u is the same on every face of a tile.
  const scale = new Map<number, number>();
  for (let i = 0; i < uv.count; i += 4) {
    const du = Math.abs(uv.getX(i + 1) - uv.getX(i)), dx = Math.abs(position.getX(i + 1) - position.getX(i)), tile = tileOf((uv.getX(i) + uv.getX(i + 2)) / 2, uv.getY(i) + 1e-4);
    if (du < 1e-6) continue;
    const s = dx / du;
    if (scale.has(tile)) assert.ok(Math.abs(scale.get(tile)! - s) / s < 1e-3, `tile ${tile}`); else scale.set(tile, s);
  }
  assert.ok(scale.size >= 4, 'several halls along the colonnade');
  // The lobby glass the tiles cover is gone; everything else is as it was.
  assert.ok(two.get('glass')!.getAttribute('position').count < one.get('glass')!.getAttribute('position').count);
  for (const key of ['wall', 'stone', 'sign'] as const) assert.deepEqual(array(two.get(key), 'position'), array(one.get(key), 'position'), key);
  for (const map of [one, two]) for (const geometry of map.values()) geometry.dispose();
  // A theatre's foyer, a station's concourse and a museum's doors keep their lit glass: no bank counter behind them.
  for (const kind of ['national-theatre', 'minamiza', 'nara-station', 'nikko-station', 'kyoto-museum', 'osanbashi', 'daibutsuden'] as const) {
    const was = shopArt.value;
    shopArt.value = 2;
    try { const b = new CityMeshBuilder(0, 0); buildLandmark(b, kind, seeded(7)); const built = b.finish(); assert.equal(built.has('shop'), false, kind); for (const g of built.values()) g.dispose(); }
    finally { shopArt.value = was; }
  }
  // The hotels and offices take them.
  for (const kind of ['palace-hotel', 'grand-palace', 'meiji-seimei', 'yusen', 'daiichi', 'bund-hotel'] as const) {
    const b = new CityMeshBuilder(0, 0); buildLandmark(b, kind, seeded(7));
    const built = b.finish(); assert.ok(built.has('shop'), kind); for (const g of built.values()) g.dispose();
  }
});

test('round twenty-two shops: by day the fronts are the daylight painting, by night round 21\'s frame', async () => {
  assert.deepEqual(shopTileDay.value.toArray(), [1, .5, 1, 0]);
  assert.equal(shopArt.value, 2);
  const [materials, index, world, script] = await Promise.all([source('game/three/period-city/materials.ts'), source('game/three/period-city/index.ts'),
    source('game/three/world.ts'), readFile(new URL('../scripts/build-r21-shopfronts.ts', import.meta.url), 'utf8')]);
  // The weight is 0 when the daylight painting is off, not loaded, or the city's night factor is 1: mix(a, b, 0.) is a.
  assert.ok(materials.includes('float shopDayness = cityShopDay.x * cityShopDayLoaded * (1. - clamp(cityNight, 0., 1.));'));
  assert.ok(materials.includes('diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(cityShopDayMap, vMapUv, cityShopLight.w).rgb * cityShopDay.z, shopDayness);'));
  // A hall (marked by the lobby's warmth in the vertex colour's blue, .7) keeps its night painting by day.
  assert.equal(shopHallDay.value, 0);
  assert.ok(materials.includes('shopDayness *= mix(1., cityShopHall, clamp(vColor.b * 1.4286, 0., 1.));'));
  // By day the lit room keeps cityShopDay.y of its light; the lamps' cores keep all of theirs. By night (weight 0) and off a
  // side wall the room's light is cityShopLight.x, as in round 21.
  assert.ok(materials.includes('float shopRoom = cityShopLight.x * mix(1., cityShopDay.y, shopDayness) * mix(1., mix(1., shopEdge, cityShopWall.x), shopWall);'));
  // A side wall (the vertex colour's red from 2 up) fades its lit plaster toward the tile's edges and is held lower.
  assert.deepEqual(shopWallLight.value.toArray(), [1, .5, .4]);
  assert.ok(materials.includes('float shopWall = step(1.5, vColor.r);'));
  assert.ok(materials.includes('* cityWindows.y * vColor.g * shopLit * mix(1., cityShopWall.y, shopWall);'));
  assert.ok(materials.includes('cityShopLight.y * shopCore * mix(1., cityShopWall.z, shopWall))'));
  // The tile's own coordinates come from the atlas grid itself, so they follow it when it grows.
  assert.ok(materials.includes('vec2 shopLocal = (fract(vMapUv * vec2(${SHOP_TILE_GRID.columns}., ${SHOP_TILE_GRID.rows}.))'));
  assert.ok(materials.includes('float shopEdge = smoothstep(0., .16, shopLocal.x) * smoothstep(0., .16, 1. - shopLocal.x) * smoothstep(0., .22, 1. - shopLocal.y);'));
  // The daylight atlas is awaited with the night one and named for the race's warm-up; a failed load leaves the night painting.
  assert.ok(materials.includes('material.userData.warmTextures = [day];'));
  assert.ok(materials.includes('day = new ManagedTextureLoader().load(dayUrl, () => { shopDayLoaded.value = 1; settleDay(); }, undefined, () => settleDay());'));
  assert.ok(materials.includes('material.userData.ready = Promise.all([night, dayReady]).then(() => undefined);'));
  assert.ok(index.includes('get shopDay(): THREE.Vector4 { return shopTileDay.value; }'));
  assert.ok(index.includes('const next = shopTilesFailed.value ? 0 : Math.max(0, Math.min(2, Math.round(value)));'));
  assert.ok(world.includes("asset('r22/shops/shopfronts-v2-night.webp'), asset('r21/people/street-people-ladder-v1.png'), asset('r22/shops/shopfronts-v2-day.webp'));"));
  // Both atlases are built in the same tile order, under 4096 texels a side.
  assert.ok(script.includes("for (const [name, list] of [['night', SHOP_TILE_SHEETS], ['day', SHOP_TILE_DAY_SHEETS]] as const) {"));
  assert.ok(columns * (width + pad * 2) <= 4096 && ATLAS_H <= 4096);
  const [u0, v0, u1, v1] = shopTilePrint(83);
  assert.ok(u0 > 0 && u1 < 1 && v0 > 0 && v1 < 1);
});
