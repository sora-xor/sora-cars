import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import pngjs from 'pngjs';
import * as THREE from 'three';
import { publishedStreetBundle } from './helpers/published-street';
import { createGroundHeightSampler } from '../src/game/three/ground-sampler';
import { createUrbanGround } from '../src/game/three/urban-ground';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { buildShopPeople, SHOP_PEOPLE_ROWS } from '../scripts/build-r25-shop-people';
import { buildLot, SHOP_BOARD_WORDS } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder, type CityMaterialKey } from '../src/game/three/period-city/geometry';
import { boardSize, FASCIA_BOARD_WORDS, KERB_TRADE_WORDS, kerbSigns, kerbWord, shortWord, tenantWords, UPSTAIRS_WORDS } from '../src/game/three/period-city/kerb-signs';
import { createPeriodCityLayout, periodCityGroundCut, periodCityOpenRuns, type PeriodDistrict, type PeriodLot, type PeriodSide, type PeriodTypology } from '../src/game/three/period-city/layout';
import { KERB_PROFILE, POOL_CURB_GAP, POOL_DEEPEST, POOL_KERB_EXACT, POOL_KERB_SAG, POOL_OVERHANG, POOL_PIECE, poolBays, poolKerb, poolKerbPieces, poolRuns, roadEdgeAt, roadEdgeKinks, shopPool,
  shopPoolLight, shopPoolMaterial, shopPools, type PoolRoad } from '../src/game/three/period-city/shop-light';
import { SHOP_PEOPLE, SHOP_ROOM_DECLARATIONS, SHOP_ROOM_KINDS, SHOP_ROOM_LEAST_WIDTH, SHOP_ROOM_TRACE, SHOP_ROOM_WINDOW, shopRoom, shopRoomDay, shopRoomFit, shopRoomKind }
  from '../src/game/three/period-city/shop-rooms';
import { LOBBY_TILE_TALLEST, SHOP_TILES, shopArt, shopTileIndex, shopTileLayout, shopTilePrint } from '../src/game/three/period-city/shop-tiles';
import { COMMON_VERTICAL_SIGNS, fasciaTitle, printSlice, SIGN_COUNTS, SIGN_REGIONS, signIndex, signPrint, verticalIndex, verticalWord, verticalWordSlice } from '../src/game/three/period-city/signs';
import { SPRITE_CELL, spriteRow } from '../src/game/three/period-city/street-sprites';
import { WINDOW_DUSK, WINDOW_LADDER, WINDOW_SASH, WINDOW_TREATMENTS, windowDuskLift, windowDuskWeight, windowLook } from '../src/game/three/period-city/materials';
import { SUITE_RUN, SUITE_SHARES, suiteRuns, suiteSeed, windowSuites } from '../src/game/three/period-city/window-suites';
import { massif, mountain, snowLineCut } from '../src/game/three/period-city/skyline';

const { PNG } = pngjs;
/** three.js CustomBlending; ZeroFactor 200, OneFactor 201. */
const THREE_CUSTOM_BLENDING = 5;
const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');

test('round twenty-five city: every painted tile has a room kind; walls, lattices and shutters stay flat', () => {
  assert.equal(SHOP_ROOM_KINDS.length, SHOP_TILES.length);
  SHOP_TILES.forEach((tile, i) => {
    const kind = shopRoomKind(tile);
    assert.equal(SHOP_ROOM_KINDS[i], kind);
    if (tile.set === 'side' || tile.lattice || ['shutter', 'shed-doors', 'garage-shutter'].includes(tile.id)) assert.equal(kind, 0, tile.id);
    else assert.equal(kind, tile.set === 'lobby' || tile.set === 'dock' ? 2 : 1, tile.id);
  });
  // Most shops and every set's open tiles get a room.
  assert.ok(SHOP_ROOM_KINDS.filter(kind => kind === 1).length >= 30);
  assert.ok(SHOP_ROOM_KINDS.filter(kind => kind === 2).length >= 8);
  // The window lies inside the painted frame.
  const [x0, y0, x1, y1] = SHOP_ROOM_WINDOW;
  assert.ok(x0 > 0 && y0 > 0 && x1 < 1 && y1 < 1 && x0 < x1 && y0 < y1);
  // Every bay's opening is at least SHOP_ROOM_LEAST_WIDTH of its window's height wide (the rooms' fit judges by that).
  for (let width = 3; width <= 24; width += .37) for (const height of [2.3, 2.5, 2.75, 3.3, 4.2]) for (const tallest of [undefined, LOBBY_TILE_TALLEST]) {
    const { count, tall } = shopTileLayout(width, height, tallest);
    const least = tallest ? SHOP_ROOM_LEAST_WIDTH.hall : SHOP_ROOM_LEAST_WIDTH.shop;
    assert.ok(width / count >= least * tall * (y1 - y0) - 1e-9, `${width} x ${height}`);
  }
  assert.ok(SHOP_ROOM_TRACE.includes('srWinM.x = min(srWinM.x, srWinM.y * (srKind > 1.5 ? 0.85 : 1.3));'));
});

test('round twenty-five city: the defaults, and the rooms\' off value is round 22\'s flat painting', async () => {
  assert.deepEqual(shopRoom.value.toArray(), [1.3, 2.4, 1, 1]);
  assert.equal(shopRoomDay.value, .8);
  assert.deepEqual(shopRoomFit.value.toArray(), [.4, .3, .45]);
  assert.equal(kerbSigns.value, 1);
  assert.equal(tenantWords.value, 1);
  // The room's depth is 0 unless x (a shop) or y (a hall) is above 0, and a painted side wall never gets one; with depth 0
  // nothing sees into a room and no person is drawn, so the painting is read exactly as before.
  assert.ok(SHOP_ROOM_TRACE.includes('float srDepthM = vColor.r > 1.5 ? 0. : srKind > 1.5 ? cityShopRoom.y : srKind > .5 ? cityShopRoom.x : 0.;'));
  assert.ok(SHOP_ROOM_TRACE.includes('srDepthM = min(srDepthM, min('), 'the fit only ever makes a room shallower');
  assert.ok(SHOP_ROOM_TRACE.includes('bool srInside = srDepthM > 0. &&'));
  assert.ok(/vec4 srPerson = vec4\(0\.\);\s*if \(srInside\) \{/.test(SHOP_ROOM_TRACE), 'people only inside a room');
  const materials = await source('game/three/period-city/materials.ts');
  assert.ok(materials.includes('if (srInside) shopPaint.rgb = srRoomColour(map,'));
  assert.ok(materials.includes('if (srPerson.a > 0.) shopPaint.rgb = srFigure;'));
  assert.ok(materials.includes('vec3 shopDayPaint = srInside ? srRoomColour(cityShopDayMap,'));
  // The flat painting is read in the uniform branch before the per-fragment choice (review of round 25).
  assert.ok(materials.includes('vec3 shopDayFlat = texture2D(cityShopDayMap, vMapUv, cityShopLight.w).rgb;'));
  assert.ok(materials.includes('cityShopRoom.w, srAa) : shopDayFlat;'));
  assert.ok(materials.includes('if (srInside) shopDayPaint *= cityShopRoomDay'));
  // Uniforms wired to the live values; the program's cache key moved with the shader.
  for (const name of ['cityShopRoom = shopRoom', 'cityShopRoomFit = shopRoomFit', 'cityShopRoomDay = shopRoomDay', 'cityShopPeopleReady = shopPeopleLoaded'])
    assert.ok(materials.includes(`shader.uniforms.${name}`), name);
  assert.ok(materials.includes("'period-city-shop-fronts-v13'"));
  const index = await source('game/three/period-city/index.ts');
  assert.ok(index.includes('get shopRoom(): THREE.Vector4 { return shopRoom.value; }'));
  assert.ok(index.includes('get shopRoomFit(): THREE.Vector3 { return shopRoomFit.value; }'));
});

test('round twenty-five city: derivatives only in uniform control flow, the back wall read with explicit gradients', () => {
  // srRoomColour runs inside the room branch: no screen derivatives there, its antialiasing comes from the trace's footprint.
  assert.ok(!/\b(dFdx|dFdy|fwidth)\b/.test(SHOP_ROOM_DECLARATIONS));
  // GFX-CITY-2 (merged-round review): the back wall read at the gradients its caller scaled by the frame's mip bias.
  assert.ok(SHOP_ROOM_DECLARATIONS.includes('textureGrad(tex, back, backDx, backDy)'));
  const branch = SHOP_ROOM_TRACE.indexOf('if (srInside) {');
  assert.ok(branch > 0);
  assert.ok(!/\b(dFdx|dFdy|fwidth)\b/.test(SHOP_ROOM_TRACE.slice(branch)), 'no derivative inside the branch');
  // Only first derivatives, each of a varying (GLSL ES leaves a derivative of a value built from derivatives undefined):
  // the back wall's gradients are worked out from them, not taken with dFdx again.
  const derivatives = [...SHOP_ROOM_TRACE.matchAll(/\b(?:dFdx|dFdy|fwidth)\(([^()]*)\)/g)].map(m => m[1]);
  assert.deepEqual([...new Set(derivatives)].sort(), ['srP', 'vMapUv']);
  assert.equal(derivatives.length, SHOP_ROOM_TRACE.match(/\b(?:dFdx|dFdy|fwidth)\b/g)!.length, 'every derivative of a plain name');
  assert.ok(SHOP_ROOM_TRACE.includes('vec2 srBackDx = (srLx + srDepthM * (srDx.xy * srIn + srD.xy * srDx.z * srInGrows) / (srIn * srIn) / srDims) / srScale;'));
  // One room kind per tile in the shader's table, in the atlas's order.
  assert.ok(SHOP_ROOM_DECLARATIONS.includes(`const float SHOP_ROOM_KIND[${SHOP_TILES.length}]`));
});

test('round twenty-five city: the customers are the street atlas\'s back views, one per cell, transparent texels black', () => {
  assert.equal(SHOP_PEOPLE_ROWS.length, SHOP_PEOPLE.cells);
  assert.deepEqual(SHOP_PEOPLE.cell, SPRITE_CELL);
  for (const name of SHOP_PEOPLE_ROWS) assert.doesNotThrow(() => spriteRow(name), name);
  // A synthetic atlas: every texel of row r, column c carries (r, c, 7) and alpha 255 where x + y is even.
  const rows = Math.max(...SHOP_PEOPLE_ROWS.map(spriteRow)) + 1, width = SPRITE_CELL.width * 16, height = SPRITE_CELL.height * rows;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    data.set([Math.floor(y / SPRITE_CELL.height), Math.floor(x / SPRITE_CELL.width), 7, (x + y) % 2 ? 0 : 255], i);
  }
  const out = buildShopPeople({ width, height, data });
  assert.equal(out.width, SPRITE_CELL.width * SHOP_PEOPLE.cells);
  assert.equal(out.height, SPRITE_CELL.height);
  SHOP_PEOPLE_ROWS.forEach((name, cell) => {
    for (const [x, y] of [[0, 0], [1, 0], [40, 77]] as const) {
      const i = (y * out.width + cell * SPRITE_CELL.width + x) * 4, opaque = (x + y) % 2 === 0;
      assert.deepEqual([...out.data.subarray(i, i + 4)], opaque ? [spriteRow(name), 5, 7, 255] : [0, 0, 0, 0], `${name} ${x},${y}`);
    }
  });
});

test('round twenty-five city: the shipped customers strip is what the script builds from the shipped atlas', (t) => {
  const strip = new URL('../public/assets/r25/city/shop-people-v1.png', import.meta.url), atlas = new URL('../public/assets/sprites/street-people.png', import.meta.url);
  // Skipped only without the source atlas: a checkout that has it but lacks the strip fails (merged-round review).
  if (!existsSync(atlas)) { t.skip('the source atlas is not present'); return; }
  assert.ok(existsSync(strip), 'the shipped customers strip');
  const built = PNG.sync.write(buildShopPeople(PNG.sync.read(readFileSync(atlas))));
  assert.ok(Buffer.compare(built, readFileSync(strip)) === 0);
});

test('round twenty-five city: the world hands the city its customers', async () => {
  const world = await source('game/three/world.ts');
  assert.ok(world.includes("asset('r25/city/shop-people-v1.png'), this.flag);"));
  // GFX-CITY-2 (merged-round review): the optional strip loads outside the scene's managed downloads, so a missing file
  // leaves the rooms empty rather than telling the player that loading stopped; the frame's mip bias reaches the back wall.
  const materials = await source('game/three/period-city/materials.ts');
  assert.ok(materials.includes('people = new THREE.TextureLoader().load(peopleUrl, () => { shopPeopleLoaded.value = 1; }, undefined, () => undefined);'));
  assert.ok(!materials.includes('new ManagedTextureLoader().load(peopleUrl'));
  assert.ok(materials.includes('srBackDx *= exp2(cityShopLight.w); srBackDy *= exp2(cityShopLight.w);'));
  assert.ok(materials.indexOf('srBackDx *= exp2(cityShopLight.w)') < materials.indexOf('srRoomColour(map,'));
});

test('round twenty-five city: a whole word fits its slice; panels take short names; boards keep the print\'s shape', () => {
  for (let index = 0; index < SIGN_COUNTS.vertical + 16; index++) {
    const word = verticalWord(index), n = [...word].length;
    assert.ok(n >= 1, `${index}`);
    const [from, to] = verticalWordSlice(index, 14, .4), step = Math.min(104, 468 / n);
    assert.ok(from >= 0 && to <= 1 && Math.abs(from + to - 1) < 1e-12, word);
    // The characters' cells, centred as the atlas draws them, lie inside the slice.
    assert.ok(.5 - n * step / 2 / 512 >= from - 1e-12 && .5 + n * step / 2 / 512 <= to + 1e-12, word);
    assert.ok(to - from >= .4 - 1e-12);
  }
  // Two-character names fill a panel of a tenant tower's aspect (about 1:1.6 to 1:2).
  const [a, b] = verticalWordSlice(signIndex('vertical', '内科'), 14, .4), aspect = (b - a) * 512 / 128;
  assert.ok(aspect > 1.6 && aspect < 2, `${aspect}`);
  // A street without its own pool (Tokyo) names its tenants from the common shop words: the original set, no place names.
  for (const index of COMMON_VERTICAL_SIGNS) {
    assert.ok(index < SIGN_COUNTS.vertical);
    assert.ok(!['日光', '箱根', '倉庫', '海運', '運送', '冷蔵'].includes(verticalWord(index)), verticalWord(index));
  }
  // Every street's pool offers short names from any position.
  for (const pool of [...Object.values(SIGN_REGIONS).map(region => region.vertical), COMMON_VERTICAL_SIGNS])
    for (let from = 0; from < pool.length; from++) {
      const index = shortWord(pool, from, verticalWord);
      assert.ok(pool.includes(index) && [...verticalWord(index)].length <= 2);
    }
  assert.equal(shortWord([1, 2], 0, () => 'ながいなまえ'), 1, 'no short name: the first');
  // A board is the slice's aspect at its width, or narrower to stay under its tallest.
  const slice: [number, number] = [.27, .73];
  const free = boardSize(slice, .5, 2);
  assert.ok(free.width === .5 && Math.abs(free.height - .5 * .46 * 4) < 1e-12);
  const capped = boardSize(slice, .5, .6);
  assert.ok(Math.abs(capped.height - .6) < 1e-12 && Math.abs(capped.height / capped.width - .46 * 4) < 1e-9);
});

function lot(typology: PeriodTypology, district: PeriodDistrict, seed: number, width: number, storeys: number): PeriodLot {
  return { id: `${typology}-${seed}`, seed, typology, district, row: 1, side: seed % 2 ? 1 : -1, p: 0, x: 0, z: 0, yaw: 0, clearance: 3.5, width, depth: 11, storeys,
    base: 0, rise: 0, footprint: { x: 0, z: 5.5, yaw: 0, halfX: width / 2, halfZ: 5.5 } };
}
function build(lots: readonly PeriodLot[], signs: typeof SIGN_REGIONS.kyoto | null, kerb: number, words: number, pools = 0): Map<CityMaterialKey, THREE.BufferGeometry> {
  const was = [kerbSigns.value, tenantWords.value, shopPools.value];
  kerbSigns.value = kerb; tenantWords.value = words; shopPools.value = pools;
  try {
    const builder = new CityMeshBuilder(0, 0);
    builder.signs = signs;
    for (const item of lots) buildLot(builder, item, []);
    return builder.finish();
  } finally { [kerbSigns.value, tenantWords.value, shopPools.value] = was as [number, number, number]; }
}
const attributes = (geometry: THREE.BufferGeometry | undefined) => geometry
  ? [...Object.entries(geometry.attributes).map(([name, a]) => [name, Array.from(a.array as ArrayLike<number>)] as const), ['index', Array.from(geometry.getIndex()!.array)] as const] : [];

/** The sliced prints a kerb board may show: the shops' own trades, the trades the atlas prints a word for, the fascias' words, the upstairs tenants. */
const boardWords = [...new Set([...Object.values(SHOP_BOARD_WORDS), ...Object.values(KERB_TRADE_WORDS).flat(), ...Object.values(FASCIA_BOARD_WORDS), ...UPSTAIRS_WORDS])].map(word => {
  const index = verticalIndex(word), slice = verticalWordSlice(index, 16, .3);
  return printSlice(signPrint('vertical', index), slice[0], slice[1]);
});

test('round twenty-five city: a kerb board prints the shop\'s trade in its street\'s words, or an upstairs tenant\'s', () => {
  const ids = new Set(SHOP_TILES.map(tile => tile.id));
  for (const [trade, words] of Object.entries(KERB_TRADE_WORDS)) {
    assert.ok(ids.has(trade) && !(trade in SHOP_BOARD_WORDS), trade);
    for (const word of words) assert.equal(verticalWord(verticalIndex(word)), word);
  }
  // The tenants are in every street's pool and the original set, and are no place names.
  for (const word of UPSTAIRS_WORDS) {
    const index = verticalIndex(word);
    assert.ok(index < SIGN_COUNTS.vertical && [SIGN_REGIONS.kyoto, SIGN_REGIONS.nara, SIGN_REGIONS.aizu].every(region => region.vertical.includes(index)), word);
    assert.ok(!['日光', '箱根', '倉庫', '海運', '運送', '冷蔵'].includes(word));
  }
  const at = (trade: string, region: typeof SIGN_REGIONS.kyoto | null, showa = false, roll = 0) =>
    verticalWord(kerbWord(trade, -1, '', showa, region?.vertical ?? null, SIGN_COUNTS.vertical, verticalIndex, roll));
  assert.equal(kerbWord('ramen', 7, '寿司 政', true, null, SIGN_COUNTS.vertical, verticalIndex, .5), 7, 'a named trade keeps its word');
  assert.equal(at('kimono', SIGN_REGIONS.kyoto), '西陣織');
  assert.equal(kerbWord('kimono', -1, '', false, SIGN_REGIONS.aizu.vertical, SIGN_COUNTS.vertical, verticalIndex, .5), -1, 'no Nishijin in Aizu');
  assert.equal(at('lacquer', SIGN_REGIONS.aizu), '会津塗');
  assert.equal(at('pickles', SIGN_REGIONS.nara), '奈良漬');
  assert.equal(at('wagashi', SIGN_REGIONS.kyoto), '京菓子');
  assert.equal(at('wagashi', null), '饅頭', 'Tokyo: the original set only');
  for (let roll = 0; roll < 1; roll += .01) assert.ok(UPSTAIRS_WORDS.includes(at('greengrocer', null, true, roll)));
  assert.equal(kerbWord('pottery', -1, '', false, SIGN_REGIONS.kyoto.vertical, SIGN_COUNTS.vertical, verticalIndex, .5), -1);
  // A front with no word of its own takes its fascia's (a pottery front under 寄木細工 箱根堂 hangs 寄木), before any tenant's.
  assert.equal(verticalWord(kerbWord('pottery', -1, '寄木細工 箱根堂', false, null, SIGN_COUNTS.vertical, verticalIndex, .5)), '寄木');
  assert.equal(verticalWord(kerbWord('greengrocer', -1, '小林薬局', true, null, SIGN_COUNTS.vertical, verticalIndex, .5)), '薬局');
  assert.equal(verticalWord(kerbWord('tea', -1, '喫茶 白鳥', false, SIGN_REGIONS.nara.vertical, SIGN_COUNTS.vertical, verticalIndex, .5)), '茶舗', 'the trade first');
  const titles = new Set(Array.from({ length: SIGN_COUNTS.fascia + 16 }, (_, i) => fasciaTitle(i)));
  for (const [title, word] of Object.entries(FASCIA_BOARD_WORDS)) {
    assert.ok(titles.has(title), title);
    assert.equal(verticalWord(verticalIndex(word)), word);
    assert.ok(title.includes(word) || (word === '酒蔵' && title.startsWith('酒造')) || word === '寄木' || word === '墨', `${title} → ${word}`);
  }
});

test('round twenty-five city: the kerb boards add signs and their brackets only, turned up and down the street, at the eye line and the kerb', () => {
  const cases: [PeriodTypology, PeriodDistrict, number, number][] = [['shophouse', 'kanda', 6, 2], ['zakkyo', 'kanda', 9.5, 6], ['machiya', 'town', 7, 2],
    ['shophouse', 'town', 6.5, 2], ['zakkyo', 'harbour', 7, 4], ['shophouse', 'residential', 5, 3], ['office', 'office', 26, 8]];
  const lots = cases.flatMap(([typology, district, width, storeys], i) => Array.from({ length: 12 }, (_, k) => lot(typology, district, 4000 + i * 89 + k * 17, width, storeys)));
  for (const signs of [null, SIGN_REGIONS.kyoto, SIGN_REGIONS.aizu]) {
    const off = build(lots, signs, 0, 0), on = build(lots, signs, 1, 0);
    // Everything but the signs and the steel is exactly as before (the boards draw from the lot's own stream).
    assert.deepEqual([...on.keys()].sort(), [...off.keys()].sort());
    for (const key of off.keys()) if (key !== 'sign' && key !== 'metal') assert.deepEqual(attributes(on.get(key)), attributes(off.get(key)), key);
    // The signs built before are where they were; the new ones follow them.
    const before = off.get('sign')!, after = on.get('sign')!, p0 = before.getAttribute('position'), p1 = after.getAttribute('position'), n1 = after.getAttribute('normal');
    assert.ok(p1.count > p0.count + 4 * 20, `${(p1.count - p0.count) / 4} new sign faces`);
    // Each new face looks along the street (its normal nearly ±X in the lot's frame) and sits above the heads or at the kerb
    // (the lot stands 0.1 m up on its plinth).
    const old = new Set<string>();
    for (let i = 0; i < p0.count; i += 4) old.add([0, 1, 2, 3].map(k => [p0.getX(i + k), p0.getY(i + k), p0.getZ(i + k)].map(v => v.toFixed(4)).join(',')).join(';'));
    let hung = 0, stood = 0;
    const uv1 = after.getAttribute('uv');
    for (let i = 0; i < p1.count; i += 4) {
      const key = [0, 1, 2, 3].map(k => [p1.getX(i + k), p1.getY(i + k), p1.getZ(i + k)].map(v => v.toFixed(4)).join(',')).join(';');
      if (old.has(key)) continue;
      const ys = [0, 1, 2, 3].map(k => p1.getY(i + k)), low = Math.min(...ys), high = Math.max(...ys);
      assert.ok(Math.abs(n1.getX(i)) > .97, `face ${i / 4} faces along the street`);
      // Its word is a shop's trade or an upstairs tenant's, never a place name.
      const us = [0, 1, 2, 3].map(k => uv1.getX(i + k)), vs = [0, 1, 2, 3].map(k => uv1.getY(i + k));
      const box = [Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)];
      assert.ok(boardWords.some(rect => rect.every((value, k) => Math.abs(value - box[k]!) < 1e-5)), `face ${i / 4} prints a shop's or a tenant's word`);
      if (low >= 1.94) hung++;
      else { assert.ok(low >= .19 && high <= 1.25, `a standing board ${low}..${high}`); stood++; }
    }
    assert.ok(hung > 10 && stood > 10, `${hung} hanging, ${stood} standing faces`);
  }
  // No boards without painted fronts.
  const was = shopArt.value;
  try {
    shopArt.value = 0;
    const off = build(lots, null, 0, 0), on = build(lots, null, 1, 0);
    for (const key of off.keys()) assert.deepEqual(attributes(on.get(key)), attributes(off.get(key)), key);
  } finally { shopArt.value = was; }
});

test('round twenty-five city: tenant names move only the signs\' prints', () => {
  const lots = Array.from({ length: 30 }, (_, k) => lot('zakkyo', 'kanda', 6000 + k * 23, 9.5, 6));
  const off = build(lots, null, 0, 0), on = build(lots, null, 0, 1);
  for (const key of off.keys()) {
    if (key !== 'sign') { assert.deepEqual(attributes(on.get(key)), attributes(off.get(key)), key); continue; }
    const a = attributes(on.get(key)), b = attributes(off.get(key));
    for (const [[name, values], [, was]] of a.map((entry, i) => [entry, b[i]!] as const)) if (name !== 'uv') assert.deepEqual(values, was, name);
    assert.notDeepEqual(a.find(([name]) => name === 'uv'), b.find(([name]) => name === 'uv'));
  }
});

test('round twenty-five city: the kerb boards keep the lot\'s streams, and stacked signs spend their draws as before', async () => {
  const buildings = await source('game/three/period-city/buildings.ts');
  const body = buildings.slice(buildings.indexOf('function kerbBoards('), buildings.indexOf('\n}\n', buildings.indexOf('function kerbBoards(')));
  assert.ok(body.length > 200);
  assert.ok(!/\brandom\(\)|\bextra\(\)|x\.random|x\.extra/.test(body), 'the boards draw from their own stream');
  assert.ok(body.includes('seeded(hashInts(lot.seed, 2512, 5))'));
  // The tenant panels' round-24 slice (and its two draws) is still taken first.
  assert.ok(buildings.includes("let print = panels === 1 ? signPrint('vertical', base) : printSlice(signPrint('vertical', tenant), .3 + random() * .1, .7 + random() * .1);"));
  // A painted shop's own board word is the hanging board's word.
  for (const word of Object.values(SHOP_BOARD_WORDS)) assert.doesNotThrow(() => signIndex('vertical', word));
  const index = await source('game/three/period-city/index.ts');
  for (const name of ['kerbSigns', 'tenantWords']) assert.ok(index.includes(`${name}.value = next;\n    this.rebuild();`), name);
});

test('round twenty-five city: the light pools add only their own faces, flat on the pavement before lit fronts, after dark', () => {
  assert.equal(shopPools.value, 2, 'GFX-CITY-2: on the drawn kerb by default');
  const cases: [PeriodTypology, PeriodDistrict, number, number][] = [['shophouse', 'kanda', 6, 2], ['machiya', 'town', 7, 2], ['office', 'office', 26, 8],
    ['zakkyo', 'kanda', 9.5, 6], ['shophouse', 'town', 6.5, 2]];
  const lots = cases.flatMap(([typology, district, width, storeys], i) => Array.from({ length: 10 }, (_, k) => lot(typology, district, 7000 + i * 97 + k * 13, width, storeys)));
  for (const signs of [null, SIGN_REGIONS.kyoto]) {
    const off = build(lots, signs, 1, 1, 0), on = build(lots, signs, 1, 1, 1);
    assert.ok(!off.has('pool'));
    // Every other stream is exactly as before: the pools draw nothing and leave the builder's colour as they found it.
    for (const key of off.keys()) assert.deepEqual(attributes(on.get(key)), attributes(off.get(key)), key);
    const pool = on.get('pool')!, position = pool.getAttribute('position'), normal = pool.getAttribute('normal'), colour = pool.getAttribute('color');
    let flat = 0, kerb = 0;
    for (let i = 0; i < position.count; i += 4) {
      const ys = [0, 1, 2, 3].map(k => position.getY(i + k)), zs = [0, 1, 2, 3].map(k => position.getZ(i + k));
      assert.ok(colour.getX(i) > 0 && colour.getX(i) <= 1, 'a level');
      if (normal.getY(i) > .99) {
        // On the ground. The lot (base 0, rise 0) stands 0.1 m over the urban ground at 0, the road 0.08 above that: the
        // frontage's light at the road's level (0.08, clear of the urban ground's blend) out to the walk's back, the raised
        // walk's top (0.18 m over the road, 0.272) out to its bevel; never past the curb.
        flat++;
        const y = ys[0]!, z0 = Math.max(...zs), z1 = Math.min(...zs);
        assert.ok(ys.every(v => Math.abs(v - y) < 1e-6));
        if (Math.abs(y - .08) < 1e-4) assert.ok(Math.abs(z0) < 1e-4 && Math.abs(z1 + (3.5 - KERB_PROFILE.back)) < 1e-4, `frontage ${zs}`);
        else assert.ok(Math.abs(y - .272) < 1e-4 && Math.abs(z0 + 3.5 - KERB_PROFILE.walkTo) < 1e-4
          && Math.abs(z1 + 3.5 - KERB_PROFILE.walkFrom) < 1e-4, `walk ${ys} ${zs}`);
        // Where it starts and how far it runs, in metres from the facade.
        assert.ok(colour.getZ(i) > 0 && Math.abs(colour.getY(i) - Math.abs(z0)) < 1e-4 && Math.abs(colour.getZ(i) - (z0 - z1)) < 1e-4, 'its metres from the facade');
      } else {
        kerb++;
        assert.ok(Math.abs(normal.getZ(i)) > .99 && colour.getZ(i) === 0 && Math.abs(colour.getY(i) - (3.5 - KERB_PROFILE.walkFrom)) < 1e-4, 'the curb face looks at the road');
        assert.ok(zs.every(z => Math.abs(z + 3.5 - KERB_PROFILE.face + .006) < 1e-4), `${zs}`);
        // From the curb's foot (0.04 m) to its lip (0.20 m).
        assert.ok(Math.abs(Math.min(...ys) - .04) < 1e-4 && Math.abs(Math.max(...ys) - .2) < 1e-4, `${ys}`);
      }
    }
    assert.ok(flat >= 30 && kerb >= 10, `${flat} pool faces, ${kerb} curb faces`);
  }
  assert.ok(POOL_OVERHANG > 0 && POOL_OVERHANG < 1.5);
  // A deep setback still lights its walk (dimmer, by its metres from the facade); past POOL_DEEPEST, or on a sloping lot, none.
  const at = (clearance: number, rise = 0) => build([{ ...lot('shophouse', 'kanda', 7001, 6, 2), clearance, rise }], null, 1, 1, 1).get('pool');
  // On a gentle grade the pool is laid for the uphill end, where the frame stands 0.1 m over the ground: the walk's light
  // at 0.272 m over the frame's foot whatever the rise, so it floats over the downhill end and never sinks at the uphill one.
  const graded = at(3.5, .06)!, gradedAt = graded.getAttribute('position'), gradedNormal = graded.getAttribute('normal');
  const walkYs = new Set<string>();
  for (let i = 0; i < gradedAt.count; i++) if (gradedNormal.getY(i) > .99) walkYs.add((gradedAt.getY(i) - .06).toFixed(4));
  assert.deepEqual([...walkYs].sort(), ['0.0800', '0.2720']);
  const deep = at(7)!, deepColour = deep.getAttribute('color');
  assert.ok(Array.from({ length: deepColour.count }, (_, i) => deepColour.getY(i)).some(g => g > 5), 'the walk, 5 m and more out');
  assert.ok(!at(POOL_DEEPEST + 1) && !at(3.5, .2));
  // The material adds light after dark only: it scales by the city's night and never writes depth or casts shadow.
  const night = { value: 0 }, material = shopPoolMaterial(night);
  // Colour added, the scene alpha (the pixel pass's material tag) kept as it was.
  assert.equal(material.blending, THREE_CUSTOM_BLENDING); assert.equal(material.blendSrc, 201); assert.equal(material.blendDst, 201);
  assert.equal(material.blendSrcAlpha, 200); assert.equal(material.blendDstAlpha, 201);
  assert.equal(material.depthWrite, false); assert.ok(material.transparent);
  assert.equal(material.uniforms.cityNight, night); assert.equal(material.uniforms.cityShopPool!.value, shopPoolLight.value);
  assert.ok(material.fragmentShader.includes('clamp(cityNight, 0., 1.)'));
  // GFX-CITY-2: a non-negative blue reads as before (a piece on a bend, blue -1 or -2, carries its metres in v).
  assert.ok(material.fragmentShader.includes('float metres = vPool.b < 0. ? vPoolUv.y : vPool.g + vPoolUv.y * vPool.b;'));
  assert.ok(material.fragmentShader.includes('float fall = exp(-metres / max(cityShopPool.y, .01)) * (vPool.b > 0. || (vPool.b < 0. && vPool.b > -1.5) ? 1. : cityShopPool.w);'));
});

test('round twenty-five city: the pools are drawn after dark only and cast or take no shadow', async () => {
  const [materials, index] = await Promise.all([source('game/three/period-city/materials.ts'), source('game/three/period-city/index.ts')]);
  assert.ok(materials.includes('if (shared) shared.pool.visible = cityNight.value > 0;'));
  assert.ok(materials.includes('shared.pool.visible = cityNight.value > 0;\n  return shared;'));
  assert.ok(index.includes("if (material === 'pool') mesh.castShadow = mesh.receiveShadow = false;"));
  for (const name of ['shopPools']) assert.ok(index.includes(`${name}.value = next;\n    this.rebuild();`), name);
});

// GFX-CITY-2: the light pools on the drawn kerb.

/** A course's layout as the race builds it (world.ts setCourse, style 3): the published bundle, its scene, the urban ground. */
function cityCourse(id: string) {
  const track = publishedStreetBundle(id).track, samples = track.samples, scene = streetScene(id)!;
  const poses = samples.map(s => ({ p: s.progressMm! / 1000, x: -s.eastMm! / 1000, z: s.northMm! / 1000, y: s.elevationMm! / 1000,
    heading: -s.headingMicroturn! * Math.PI * 2 / 1e6, width: s.halfWidthMm! / 1000 }));
  const course = { length: track.lengthMm / 1000, circuit: track.topology === 'circuit', poses };
  const sectorAt = (p: number) => {
    const mm = ((p % course.length) + course.length) % course.length * 1000;
    let lo = 0, hi = samples.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >>> 1; if (samples[mid]!.progressMm! <= mm) lo = mid; else hi = mid - 1; }
    return samples[lo]!.sector!;
  };
  const districtAt = (p: number, side: PeriodSide): PeriodDistrict => {
    const lap = course.circuit ? ((p % course.length) + course.length) % course.length : p;
    const override = (scene.overrides ?? []).find(item => item.side === side && lap >= item.from && lap < item.to);
    if (override) return override.district;
    const row = scene.districts[sectorAt(p)] ?? scene.districts[0]!;
    return side < 0 ? row.right : row.left;
  };
  const open = periodCityOpenRuns(course, districtAt);
  const ground = createUrbanGround(poses, new THREE.MeshBasicMaterial(),
    periodCityGroundCut(course, open, scene.crossings, scene.street?.forestBanks, scene.street?.canals ?? []));
  const layout = createPeriodCityLayout(course, { districtAt, groundHeightAt: createGroundHeightSampler(ground), open, crossings: scene.crossings,
    landmarks: scene.landmarks, street: scene.street });
  return { course, layout, signs: scene.signs ? SIGN_REGIONS[scene.signs] : null };
}

/**
 * How far a world point lies beyond the drawn road's edge (negative over the road), measured independently of the
 * builder: the road is each pair of poses' quad between their edges along each pose's own normal (infrastructure.ts),
 * on every leg of the course.
 */
function roadBeyond(road: PoolRoad): (x: number, z: number) => number {
  const edge = (i: number, side: number) => {
    const p = road.poses[i]!, l = side * p.width; return [p.x + Math.cos(p.heading) * l, p.z - Math.sin(p.heading) * l] as const;
  };
  const quads: (readonly (readonly [number, number])[])[] = [], cells = new Map<string, number[]>(), size = 16;
  for (let i = 0; i + 1 < road.poses.length; i++) {
    const q = [edge(i, -1), edge(i + 1, -1), edge(i + 1, 1), edge(i, 1)];
    const xs = q.map(c => c[0]), zs = q.map(c => c[1]);
    for (let cx = Math.floor((Math.min(...xs) - 4) / size); cx <= Math.floor((Math.max(...xs) + 4) / size); cx++)
      for (let cz = Math.floor((Math.min(...zs) - 4) / size); cz <= Math.floor((Math.max(...zs) + 4) / size); cz++) {
        const key = `${cx},${cz}`, list = cells.get(key) ?? []; list.push(quads.length); cells.set(key, list);
      }
    quads.push(q);
  }
  return (x, z) => {
    let inside = false, nearest = 4;
    for (const index of cells.get(`${Math.floor(x / size)},${Math.floor(z / size)}`) ?? []) {
      const q = quads[index]!;
      let crossings = false;
      for (let i = 0, j = 3; i < 4; j = i++) {
        const [ax, az] = q[i]!, [bx, bz] = q[j]!;
        if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) crossings = !crossings;
      }
      inside ||= crossings;
      // The distance to its two edge sides (the road's edges).
      for (const [[ax, az], [bx, bz]] of [[q[0]!, q[1]!], [q[3]!, q[2]!]] as const) {
        const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        nearest = Math.min(nearest, Math.hypot(x - ax - dx * t, z - az - dz * t));
      }
    }
    return inside ? -nearest : nearest;
  };
}

test('GFX-CITY-2: the road edge before a facade, measured along the lot\'s -Z, and the kerb\'s pieces', () => {
  // A straight road along +Z (heading 0: local X is (cos, -sin) = +X), half-width 5; a lot on the right (side 1) at 3 m.
  const straight: PoolRoad = { length: 200, circuit: false, poses: Array.from({ length: 41 }, (_, i) => ({ p: i * 5, x: 0, z: i * 5, heading: 0, width: 5 })) };
  const yaw = Math.PI / 2, lot = { p: 100, side: 1 as const, x: 8, z: 100, yaw, width: 10 };
  for (const x of [-6, 0, 4.5]) assert.ok(Math.abs(roadEdgeAt(straight, lot, x)! - 3) < 1e-9, `${x}`);
  // Past the road's end (no circuit) there is no kerb before the facade.
  assert.equal(roadEdgeAt(straight, { ...lot, p: 200, z: 200 }, -8), null);
  const flat = poolKerbPieces(at => roadEdgeAt(straight, lot, at), -6, 6, 3)!;
  assert.deepEqual(flat.x, [-6, -4, -2, 0, 2, 4, 6]);
  assert.ok(flat.clearance.every(c => Math.abs(c - 3) < POOL_KERB_EXACT));
  // A circle of radius 30 about the origin, the road's centre on it, half-width 4: a lot outside it at 3 m, facing the centre.
  const R = 30, w = 4, poses = Array.from({ length: 41 }, (_, i) => {
    const a = -1 + i * .05; return { p: R * (a + 1), x: R * Math.sin(a), z: R * Math.cos(a), heading: a + Math.PI / 2, width: w };
  });
  const circle: PoolRoad = { length: R * 2, circuit: false, poses };
  // At angle 0 the road runs along +X (heading pi/2), its left edge (side -1) toward +Z: the lot stands outside the bend.
  // Its yaw is the heading less a quarter turn (layout.ts place): 0, so its -Z points at the centre.
  const out = { p: R, side: -1 as const, x: 0, z: R + w + 3, yaw: 0, width: 8 };
  const kerb = (at: number) => roadEdgeAt(circle, out, at);
  // Square to the facade, the kerb lies further off toward the lot's ends (the bend turns away): about R + w + 3 - sqrt((R + w)^2 - x^2) at x.
  for (const x of [0, 3, 5]) {
    const expected = R + w + 3 - Math.sqrt((R + w) ** 2 - x * x);
    assert.ok(Math.abs(kerb(x)! - expected) < .03, `${x}: ${kerb(x)} against ${expected}`);
  }
  const pieces = poolKerbPieces(kerb, -5, 5, 3)!;
  assert.ok(pieces.x.length > 3 && pieces.x[0] === -5 && pieces.x.at(-1) === 5);
  // Each piece's straight run stays within the sag of the kerb between its ends.
  for (let i = 1; i < pieces.x.length; i++) {
    const a = pieces.x[i - 1]!, b = pieces.x[i]!;
    assert.ok(b - a <= POOL_PIECE + 1e-9);
    const mid = kerb((a + b) / 2)!;
    assert.ok(Math.abs(mid - (pieces.clearance[i - 1]! + pieces.clearance[i]!) / 2) <= POOL_KERB_SAG + 1e-9);
  }
  // No kerb at one end (a road's end): no pool.
  assert.equal(poolKerbPieces(at => at > 4 ? null : 3, -5, 5, 3), null);
  // Bounds that are not a run: none (Codex review: NaN corners).
  for (const [a, c] of [[0, NaN], [NaN, 2], [2, 2], [3, 1]]) assert.equal(poolKerbPieces(() => 3, a!, c!, 3), null);
  // A kink of the kerb between the samples (Codex review: 1.502 m off at x 2.25, missed by the quarter points): broken at the
  // kerb's corners, the piece sees it and the pool goes.
  const bent = (x: number) => x <= 2.25 ? 4.498 + (x - 2) / .25 * .004 : 4.502 - (x - 2.25) / 1.75 * .022;
  assert.equal(poolKerbPieces(bent, 2, 4, 3, [2.25]), null);
  // The kerb's corners in the lot's frame: the circle's poses every .05 rad, on the street side, inside the run only.
  const corners = roadEdgeKinks(circle, out, -5, 5, [0]);
  assert.ok(corners.length >= 5 && corners.every((x, i) => x > -5 && x < 5 && (i === 0 || x > corners[i - 1]!)));
  for (const x of corners) { const turn = Math.asin(x / (R + w)) / .05; assert.ok(Math.abs(turn - Math.round(turn)) < 1e-6, `${x}`); }
});

test('GFX-CITY-2: on a bend each strip stands on its own line, and the light runs on unbroken from piece to piece', () => {
  // A bend of radius 30 that widens .05 m per metre (a widening road: the profile's widths stand out along each pose's
  // normal, not along the lot's -Z scaled by the edge's slope).
  const R = 30, poses = Array.from({ length: 41 }, (_, i) => {
    const a = -1 + i * .05; return { p: R * (a + 1), x: R * Math.sin(a), z: R * Math.cos(a), heading: a + Math.PI / 2, width: 4 + .05 * R * (a + 1) };
  });
  const road: PoolRoad = { length: R * 2, circuit: false, poses }, lot = { p: R, side: -1 as const, x: 0, z: R + 4 + .05 * R + 3, yaw: 0, width: 8 };
  const kerb = poolKerb(road, lot), b = new CityMeshBuilder(0, 0);
  shopPool(b, -3, 3, kerb.at(0)!, 0, 1, kerb);
  const pool = b.finish().get('pool')!, position = pool.getAttribute('position'), uv = pool.getAttribute('uv'), colour = pool.getAttribute('color');
  assert.ok(position.count > 12, 'laid in pieces');
  let curbCorners = 0;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i), flag = colour.getZ(i);
    assert.ok(flag === -1 || flag === -2, `piece ${flag}`);
    if (flag === -1) {
      // The pavement: v is the corner's own metres from the facade (so pieces sharing a corner share its light).
      assert.ok(Math.abs(uv.getY(i) + z) < 1e-5, `${x} ${z} ${uv.getY(i)}`);
      if (y > .1 && Math.abs(-z - kerb.at(x, KERB_PROFILE.walkFrom)!) > 1e-5) assert.ok(Math.abs(-z - Math.max(0, kerb.at(x, KERB_PROFILE.walkTo)!)) < 1e-5, `walk ${x} ${z}`);
    } else {
      // The curb's face on the line 6 mm before the curb, its light that of the walk's front edge above it.
      curbCorners++;
      assert.ok(Math.abs(-z - kerb.at(x, KERB_PROFILE.face - POOL_CURB_GAP)!) < 1e-5, `curb ${x} ${z}`);
      assert.ok(Math.abs(uv.getY(i) - kerb.at(x, KERB_PROFILE.walkFrom)!) < 1e-5);
    }
  }
  assert.ok(curbCorners > 8);
});

test('GFX-CITY-2: level 1 builds round 25\'s pools exactly; a straight kerb keeps them; the builder without a road too', () => {
  // A synthetic straight street: lots whose facades stand 3.5 m from its edge, parallel to it.
  const road: PoolRoad = { length: 400, circuit: false, poses: Array.from({ length: 81 }, (_, i) => ({ p: i * 5, x: i * 5, z: 0, heading: Math.PI / 2, width: 4 })) };
  // Heading pi/2: local X is (0, -1): the right (side 1) is -Z. A lot on side 1 faces +Z (yaw 0 puts local -Z toward the road).
  const lots = Array.from({ length: 12 }, (_, k) => ({ ...lot('shophouse', 'kanda', 7100 + k * 31, 6, 2), side: 1 as const, p: 100 + k * 8, x: 100 + k * 8, z: -7.5, yaw: Math.PI }));
  for (const item of lots) assert.ok(Math.abs(roadEdgeAt(road, item, 0)! - 3.5) < 1e-9);
  const was = shopPools.value;
  const make = (level: number, withRoad: boolean) => {
    shopPools.value = level;
    try { const b = new CityMeshBuilder(0, 0); for (const item of lots) buildLot(b, item, [], withRoad ? road : null); return b.finish(); }
    finally { shopPools.value = was; }
  };
  const straight = make(1, false);
  assert.ok(straight.has('pool'));
  for (const [level, withRoad] of [[1, true], [2, true], [2, false]] as const) {
    const other = make(level, withRoad);
    for (const key of straight.keys()) assert.deepEqual(attributes(other.get(key)), attributes(straight.get(key)), `${level} ${withRoad} ${key}`);
  }
});

test('GFX-CITY-2: a painted front lays its pools bay by bay, none before a shutter, its open bays lit beside one', () => {
  assert.equal(poolBays.value, 1);
  // Runs of lit neighbours, each at its brightest bay's light; an unlit bay breaks a run.
  assert.deepEqual(poolRuns([{ x0: 2, x1: 4, level: 1 }, { x0: -2, x1: 0, level: .4 }, { x0: 0, x1: 2, level: 0 }, { x0: 4, x1: 5, level: .4 }]),
    [{ x0: -2, x1: 0, level: .4 }, { x0: 2, x1: 5, level: 1 }]);
  assert.deepEqual(poolRuns([{ x0: 0, x1: 1, level: 0 }]), []);
  // Built fronts: each painted bay (a shop face 0.12 m behind the facade) by its tile, read back from its print.
  const shut = ['shutter', 'shed-doors', 'garage-shutter'].map(id => shopTilePrint(shopTileIndex(id)));
  const lots = (['shophouse', 'zakkyo'] as const).flatMap(typology => (['town', 'office', 'kanda'] as const).flatMap(district =>
    Array.from({ length: 60 }, (_, k) => lot(typology, district, 9100 + k * 7, typology === 'zakkyo' ? 9.5 : 7.5, typology === 'zakkyo' ? 5 : 2))));
  const breaks = (bays: number) => {
    const was = poolBays.value; poolBays.value = bays;
    let shuttered = 0, broken = 0;
    try {
      for (const item of lots) {
        const built = build([item], null, 1, 1, 1), shop = built.get('shop')!, pool = built.get('pool');
        const position = shop.getAttribute('position'), normal = shop.getAttribute('normal'), uv = shop.getAttribute('uv');
        const lit: [number, number][] = [], closed: [number, number][] = [];
        for (let i = 0; i < position.count; i += 4) {
          if (normal.getZ(i) > -.99 || [0, 1, 2, 3].some(c => Math.abs(position.getZ(i + c) - .12) > 1e-4) || position.getY(i) > 1) continue;
          const us = [0, 1, 2, 3].map(c => uv.getX(i + c)), vs = [0, 1, 2, 3].map(c => uv.getY(i + c)), xs = [0, 1, 2, 3].map(c => position.getX(i + c));
          const isShut = shut.some(([u0, v0, u1, v1]) => Math.min(...us) >= Math.min(u0, u1) - 1e-4 && Math.max(...us) <= Math.max(u0, u1) + 1e-4
            && Math.abs(Math.min(...vs) - v0) < 1e-4 && Math.abs(Math.max(...vs) - v1) < 1e-4);
          (isShut ? closed : lit).push([Math.min(...xs), Math.max(...xs)]);
        }
        if (!closed.length) continue;
        shuttered++;
        const xs = pool ? Array.from({ length: pool.getAttribute('position').count }, (_, i) => pool.getAttribute('position').getX(i)) : [];
        // Every pool corner within the overhang of a lit bay, and every lit bay's middle under the pool.
        const near = xs.every(x => lit.some(([a, c]) => x >= a - POOL_OVERHANG - 1e-4 && x <= c + POOL_OVERHANG + 1e-4));
        const covered = lit.every(([a, c]) => xs.length > 0 && Math.min(...xs) <= (a + c) / 2 && Math.max(...xs) >= (a + c) / 2);
        if (!near || !covered) broken++;
      }
    } finally { poolBays.value = was; }
    return { shuttered, broken };
  };
  const now = breaks(1), before = breaks(0);
  console.log(`pools bay by bay: ${now.shuttered} of ${lots.length} fronts have a shutter tile; the frontage-wide choice missed on ${before.broken}, now ${now.broken}`);
  assert.ok(now.shuttered >= 10, `${now.shuttered} fronts with a shutter tile`);
  assert.equal(now.broken, 0);
  assert.ok(before.broken > 0, 'the frontage-wide choice lit a shutter or left an open bay dark');
});

test('GFX-CITY-2: no pool face lies over the road or off the kerb on Tokyo, Kyoto, Aizu and Nara', { timeout: 1_200_000 }, () => {
  const tolerance = .03, loose = .03, k = KERB_PROFILE, report: string[] = [];
  // The merged round's review (C1) measured round 25's straight strips on two Tokyo offices: at 6,261.8 m the curb's light
  // stood over the asphalt, at 4,358.6 m it ended metres landward. Both must have strayed before and be laid on the kerb now
  // (checked while the layout still places them).
  const named = new Map(['tokyo-1986 1:-1:62618', 'tokyo-1986 1:-1:43586'].map(name => [name, { found: false, stray: false, pooled: false }]));
  for (const id of ['tokyo-1986', 'kyoto-1986', 'aizu-wakamatsu-1986', 'nara-1986']) {
    const { course, layout, signs } = cityCourse(id), beyond = roadBeyond(course);
    let pooled = 0, pieced = 0, before = 0, strayBefore = 0, facesBefore = 0, facesNow = 0;
    for (const item of layout.lots) {
      if (item.row !== 1 || item.clearance < 2 || item.clearance > POOL_DEEPEST || item.rise > .08) continue;
      const faces = (road: PoolRoad | null) => { const b = new CityMeshBuilder(0, 0); b.signs = signs; buildLot(b, item, [], road); return b.finish().get('pool'); };
      const pool = faces(course), straight = faces(null);
      const measure = (geometry: THREE.BufferGeometry, check: boolean) => {
        const position = geometry.getAttribute('position'), colour = geometry.getAttribute('color'), normal = geometry.getAttribute('normal');
        let stray = false;
        for (let i = 0; i < position.count; i += 4) {
          const corners = [0, 1, 2, 3].map(c => new THREE.Vector3(position.getX(i + c), position.getY(i + c), position.getZ(i + c)));
          const curb = Math.abs(normal.getY(i)) < .5, walk = !curb && colour.getY(i) > 0, start = colour.getY(i);
          for (let u = 0; u <= 12; u++) for (let v = 0; v <= (curb ? 0 : 3); v++) {
            const at = corners[0]!.clone().lerp(corners[1]!, u / 12).lerp(corners[3]!.clone().lerp(corners[2]!, u / 12), v / 3);
            const d = beyond(at.x, at.z);
            // The curb's face and the walk's road-side edge within 3 cm of the kerb; the walk's back (where it bevels down to the
            // frontage) and the frontage within 6 cm (a little over the bevel or under the walk, never near the road).
            // The frontage need only stay behind the walk's top: measured square to the edge, the drawn walk's back (out along each
          // pose's normal) reads a little nearer on the tightest bends.
          const [low, high] = curb ? [k.face - .006, k.face - .006] : walk ? [k.walkFrom, k.walkTo + loose] : [k.walkTo, Infinity];
            // The curb's light never beyond the curb's face (into the concrete: Codex review); the unit test above holds it to its line.
            const off = curb ? d < low - tolerance || d > k.face + .001 : d < low - tolerance || d > high + tolerance;
            stray ||= off;
            if (check) assert.ok(!off, `${id} ${item.id} ${curb ? 'curb' : walk ? 'walk' : 'frontage'} face ${i / 4} (from ${start.toFixed(2)} m) at ${d.toFixed(3)} m beyond the road's edge`);
          }
        }
        return stray;
      };
      const known = named.get(`${id} ${item.id}`);
      if (known) known.found = true;
      if (straight) { before++; facesBefore += straight.getAttribute('position').count / 4; const stray = measure(straight, false); if (stray) strayBefore++; if (known) known.stray = stray; }
      if (!pool) continue;
      if (known) known.pooled = true;
      pooled++; facesNow += pool.getAttribute('position').count / 4;
      if (pool.getAttribute('position').count !== straight?.getAttribute('position').count) pieced++;
      measure(pool, true);
    }
    // Most fronts keep their pool; on a bend it follows the kerb rather than going.
    assert.ok(pooled >= before * .97, `${id}: ${pooled} pooled lots of ${before}`);
    report.push(`${id}: ${before} lots pooled before (${strayBefore} off the kerb or over the road), ${pooled} now, ${pieced} laid in pieces; ${facesBefore} faces before, ${facesNow} now`);
  }
  report.push(`C1 lots: ${[...named].map(([name, v]) => `${name} ${v.found ? `strayed ${v.stray}, pooled ${v.pooled}` : 'not in the layout'}`).join('; ')}`);
  console.log(report.join('\n'));
  for (const [name, { found, stray, pooled }] of named) if (found) assert.ok(stray && pooled, `${name}: strayed before ${stray}, pooled now ${pooled}`);
});

test('GFX-CITY-2: the window look\'s defaults; the dusk lift\'s off value is the share and light before', () => {
  assert.deepEqual(windowLook.value.toArray(), [1, 1, 1]);
  assert.equal(windowSuites.value, 1);
  assert.deepEqual(WINDOW_DUSK, { share: .6, gain: 1.05 });
  assert.equal(WINDOW_SASH, 1.6);
  // The ladder's thresholds and levels in order; its ordinary room as bright as round 25's brightest.
  assert.ok(WINDOW_LADDER.dim < WINDOW_LADDER.bright && WINDOW_LADDER.bright < 1);
  assert.ok(WINDOW_LADDER.dimLevel < WINDOW_LADDER.level && WINDOW_LADDER.level < WINDOW_LADDER.brightLevel);
  // On the mean as bright as round 25's rooms (.7 to 1 by an even hash: .85), so the ladder spreads the light without dimming the street.
  const mean = WINDOW_LADDER.dim * WINDOW_LADDER.dimLevel + (WINDOW_LADDER.bright - WINDOW_LADDER.dim) * WINDOW_LADDER.level + (1 - WINDOW_LADDER.bright) * WINDOW_LADDER.brightLevel;
  assert.ok(Math.abs(mean - .85) < .01, `${mean}`);
  assert.ok(WINDOW_TREATMENTS.curtains < WINDOW_TREATMENTS.frosted && WINDOW_TREATMENTS.blinds < .5);
  // Off: the share clamped and the upper floors' light 1, whatever the night.
  for (const upper of [-.2, 0, .3, .455, .5, .72, 1, 1.4]) for (const night of [0, .2, .5, .61, .9, 1.08])
    assert.deepEqual(windowDuskLift(upper, night, 0), [Math.min(1, Math.max(0, upper)), 1]);
  // The weight: nothing by day or at full night, all of it over the dusk scenes' night (.52-.63).
  assert.equal(windowDuskWeight(0), 0); assert.equal(windowDuskWeight(.15), 0); assert.equal(windowDuskWeight(1.08), 0);
  for (const night of [.4, .52, .61, .63, .75]) assert.equal(windowDuskWeight(night), 1);
  // Tokyo's dusk (.455 lit at .61) comes up to .6 at 1.05; a share above .6 is never lowered; full night is untouched.
  const [share, gain] = windowDuskLift(.455, .61, 1);
  assert.ok(Math.abs(share - .6) < 1e-12 && Math.abs(gain - 1.05) < 1e-12);
  assert.deepEqual(windowDuskLift(.9, .61, 1), [.9, 1.05]);
  assert.deepEqual(windowDuskLift(.72, 1.08, 1), [.72, 1]);
  assert.deepEqual(windowDuskLift(.455, 0, 1), [.455, 1]);
});

test('GFX-CITY-2: every look is gated on its own component, so 0 reads the window as before', async () => {
  const materials = await source('game/three/period-city/materials.ts');
  // Wired to the live values in the walls and the glass; both programs' keys moved.
  assert.equal(materials.split('shader.uniforms.cityWindowLook = windowLook; shader.uniforms.cityUpperGain = upperGain;').length, 3);
  assert.ok(materials.includes('material.customProgramCacheKey = () => `${name}-v20`;'));
  assert.ok(materials.includes("'period-city-window-glass-v18'"));
  assert.ok(materials.includes('upperGain.value = liftGain;') && materials.includes('const [lit, liftGain] = windowDuskLift(upper, signs, windowLook.value.z);'));
  // The ladder (x) and the room look, sash and warm atlas (y) each only under their component above 0.
  assert.ok(materials.includes('if (cityWindowLook.x > 0. && upperRoom > .5) {\n            vec4 ladder = cityWindowLadder(seed, kind, tone);'));
  assert.ok(materials.includes('if (cityWindowLook.y > 0. && upperRoom > .5 && room < 1.) {'));
  assert.ok(materials.includes('if (cityWindowLook.y > 0. && upperRoom > .5)\n              inside = mix('));
  assert.ok(materials.includes('if (cityWindowLook.y > 0. && upperRoom > .5) {\n            float edge ='));
  assert.ok(materials.includes('uniform vec3 cityWindowLook;') && !materials.includes('cityWindowLook.w'));
  // Without the ladder the room's level is round 25's, and the light is times the dusk gain (1 when off) on the upper rooms only.
  assert.ok(materials.includes('roomLevel = mix(.7, 1., level);'));
  assert.ok(materials.includes('totalEmissiveRadiance += glow * cityWindows.y * roomLevel * (upperRoom > .5 ? cityUpperGain : 1.);'));
  // The spill: round 23's tone without the ladder, times the gain; a shop front's untouched.
  assert.ok(materials.includes('vec3 cityGiSpilled = cityWindowSpill(vCitySpill.w, cityGiKind) * (cityWindowLit(vCitySpill.w, cityGiKind)'));
  assert.ok(materials.includes('if (kind > 1.5) return tone;\n  if (cityWindowLook.x > 0.) {'));
  assert.ok(materials.includes('  return tone * cityUpperGain;\n}'));
});

test('GFX-CITY-2: a floor\'s windows run in suites of two to four, their seeds close within a suite', () => {
  for (const office of [false, true]) {
    const [least, most] = office ? SUITE_RUN.office : SUITE_RUN.home, shares = office ? SUITE_SHARES.office : SUITE_SHARES.home;
    assert.ok(Math.abs(shares[0] + shares[1] + shares[2] - 1) < 1e-12);
    for (let seed = 1; seed < 400; seed += 7) for (const columns of [1, 2, 3, 5, 8, 13]) {
      const runs = suiteRuns(seed * 7919, 401, seed % 9, columns, office);
      assert.equal(runs.length, columns);
      assert.equal(runs[0], 0);
      const lengths: number[] = [];
      runs.forEach((suite, i) => {
        if (i > 0) assert.ok(suite === runs[i - 1] || suite === runs[i - 1]! + 1);
        lengths[suite] = (lengths[suite] ?? 0) + 1;
      });
      // Every suite but the last (cut at the floor's end) is a whole run.
      lengths.slice(0, -1).forEach(length => assert.ok(length >= least && length <= most, `${length}`));
      assert.ok(lengths.at(-1)! <= most);
      // One floor seed: a suite's windows lie within their own share of each other; the seed stays in [0, 1).
      const floorSeed = (seed % 13) / 13, seeds = runs.map((suite, i) => suiteSeed(seed * 7919, 401, seed % 9, suite, floorSeed, ((i * 37 + seed) % 100) / 100, office));
      seeds.forEach(s => assert.ok(s >= 0 && s < 1));
      for (let i = 1; i < columns; i++) if (runs[i] === runs[i - 1]) assert.ok(Math.abs(seeds[i]! - seeds[i - 1]!) < shares[2] + 1e-12);
    }
  }
});

test('GFX-CITY-2: suites move only the windows\' seeds (the glass\'s and the wall spill\'s), never a vertex', () => {
  const lots = ([['zakkyo', 'kanda', 9.5, 6], ['office', 'office', 24, 9], ['mansion', 'residential', 16, 5], ['machiya', 'town', 8, 2], ['hotel', 'town', 18, 7],
    ['ryokan', 'onsen', 14, 3], ['shophouse', 'kanda', 7, 3], ['ministry', 'government', 30, 6]] as const)
    .flatMap(([typology, district, width, storeys], k) => Array.from({ length: 4 }, (_, j) => lot(typology, district, 7100 + k * 97 + j * 13, width, storeys)));
  const was = windowSuites.value;
  let off: Map<CityMaterialKey, THREE.BufferGeometry>, on: Map<CityMaterialKey, THREE.BufferGeometry>;
  try {
    windowSuites.value = 0; off = build(lots, null, 0, 0);
    windowSuites.value = 1; on = build(lots, null, 0, 0);
  } finally { windowSuites.value = was; }
  assert.deepEqual([...on.keys()], [...off.keys()]);
  let moved = 0;
  for (const key of off.keys()) {
    const a = attributes(on.get(key)), b = attributes(off.get(key));
    assert.deepEqual(a.map(([name]) => name), b.map(([name]) => name), key);
    a.forEach(([name, values], i) => {
      const before = b[i]![1];
      if (name !== 'cityWindow' && name !== 'citySpill') { assert.deepEqual(values, before, `${key} ${name}`); return; }
      // cityWindow is (seed, kind), citySpill (x, y, kind, seed): only the seed moves.
      const stride = name === 'cityWindow' ? 2 : 4, seedAt = name === 'cityWindow' ? 0 : 3;
      assert.equal(values.length, before.length);
      values.forEach((value, j) => {
        if (j % stride !== seedAt) assert.equal(value, before[j], `${key} ${name} ${j}`);
        else if (value !== before[j]) moved++;
      });
    });
  }
  assert.ok(moved > 100, `${moved} seeds moved`);
});

test('GFX-CITY-2: a far mountain\'s snow line runs on unbroken; 0 colours whole faces as before', () => {
  assert.equal(snowLineCut.value, 1);
  const rock = new THREE.Color('#3a466e'), cap = new THREE.Color('#d9dbea');
  const build = (cut: number, make: (b: CityMeshBuilder) => void) => {
    const was = snowLineCut.value; snowLineCut.value = cut;
    try { const b = new CityMeshBuilder(0, 0); b.frame(0, 0, 0, 0); make(b); return b.finish().get('wall')!; } finally { snowLineCut.value = was; }
  };
  // A cone (Fuji's shape) and a massif (Hakone's), with the random draw fixed.
  // The line as drawn: the ragged edge sampled at each column's sides, straight across the column.
  for (const [name, make, height, ragged, segments] of [
    ['cone', (b: CityMeshBuilder) => mountain(3000, 9000, .6, '#3a466e', '#d9dbea')(b, () => .3), 3000, (a: number) => .6 + .05 * Math.sin(a * 7 + 3) + .03 * Math.sin(a * 17 + 6), 44],
    ['massif', (b: CityMeshBuilder) => massif(900, 2400, .5, '#3a466e', '#d9dbea')(b, () => .3), 900, (a: number) => .5 + .05 * Math.sin(a * 6 + 3) + .03 * Math.sin(a * 13 + 6), 32],
  ] as const) {
    const step = Math.PI * 2 / segments, line = (a: number) => { const k = Math.min(segments - 1, Math.floor(a / step)), f = a / step - k; return ragged(k * step) * (1 - f) + ragged((k + 1) * step) * f; };
    const off = build(0, make), on = build(1, make);
    // Off: the cone one quad per band (18 rings by 44 columns), as before.
    if (name === 'cone') assert.equal(off.getAttribute('position').count, 18 * 44 * 4);
    const position = on.getAttribute('position'), colour = on.getAttribute('color'), index = on.getIndex()!;
    const snowy = (i: number) => colour.getX(i) > (rock.r + cap.r) / 2 * .9;
    // On: across every triangle of the cone, rock lies under the line and snow over it (the massif's domes each have their own
    // centre; it shares the cut, `snowBand`, and is checked for its cut faces only).
    let checked = 0;
    for (let f = 0; f < (name === 'cone' ? index.count : 0); f += 3) {
      const ids = [index.getX(f), index.getX(f + 1), index.getX(f + 2)];
      const cx = ids.reduce((sum, i) => sum + position.getX(i), 0) / 3, cz = ids.reduce((sum, i) => sum + position.getZ(i), 0) / 3;
      if (name === 'massif' && Math.hypot(cx, cz) > 2400 * .78 * 1.3) continue;
      for (const i of ids) {
        const t = position.getY(i) / height, a = Math.atan2(position.getZ(i), position.getX(i)), edge = line(a < 0 ? a + Math.PI * 2 : a);
        if (name === 'massif' && Math.hypot(position.getX(i), position.getZ(i)) > 2400 * .78 * 1.26) continue;
        if (t > .89 && name === 'massif') continue;
        assert.ok(snowy(i) ? t >= edge - 1e-4 : t <= edge + 1e-4, `${name}: ${snowy(i) ? 'snow' : 'rock'} at ${t.toFixed(3)} against the line ${edge.toFixed(3)}`);
        checked++;
      }
    }
    if (name === 'cone') assert.ok(checked > 1000, `${checked}`);
    assert.ok(position.count > off.getAttribute('position').count, 'faces cut along the line');
  }
});
