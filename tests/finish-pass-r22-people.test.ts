import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import pngjs from 'pngjs';
import * as THREE from 'three';
import { createPeriodCityLayout, type PeriodDistrict } from '../src/game/three/period-city/layout';
import { PEOPLE_LOOK, PEOPLE_LOOK_OFF, PEOPLE_LOOK_R21, PeriodPeople } from '../src/game/three/period-city/people';
import { SPRITE_COLUMNS, SPRITE_LADDER1_ROW_COUNT, SPRITE_LADDER2_EXTRA_ROWS, SPRITE_LADDER2_ROWS, SPRITE_LADDER_COLOURS, SPRITE_LADDER_INK, SPRITE_LADDER_ROWS,
  SPRITE_LADDER_UNITS, ladderRow, spriteLadder, spriteLadderLayout, spriteRow } from '../src/game/three/period-city/street-sprites';
import { LADDER_FILE } from '../scripts/build-street-sprites-r21';
import { LADDER2_FILES, LADDER2_LINES, LADDER2_SHEETS, REPAINTS } from '../scripts/build-street-sprites-r22';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
const straight = [0, 6000].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 6 }));
const street = (district: PeriodDistrict) => createPeriodCityLayout({ length: 6000, circuit: false, poses: straight }, { groundHeightAt: () => null, districtAt: () => district });
const TWO = ['a.png', 'b.png'] as const;

test('round twenty-two: the new ladder fits 4096 texels a side in two images, with room for every row', () => {
  const layout = spriteLadderLayout(2), rows = SPRITE_LADDER2_ROWS;
  assert.ok(rows >= SPRITE_LADDER_ROWS.length, `${SPRITE_LADDER_ROWS.length} rows, room for ${rows}`);
  assert.equal(SPRITE_LADDER_ROWS.length, SPRITE_LADDER1_ROW_COUNT + SPRITE_LADDER2_EXTRA_ROWS.length);
  assert.equal(layout.textures.length, 2);
  for (const texture of layout.textures) assert.ok(texture.width <= 4096 && texture.height <= 4096, `${texture.width} x ${texture.height}`);
  // Every level's blocks and the palettes stay inside their image and apart from each other.
  const boxes = layout.levels.map((level, k) => {
    assert.equal(level.cellWidth, 2 * SPRITE_LADDER_UNITS[k]!); assert.equal(level.cellHeight, 3 * SPRITE_LADDER_UNITS[k]!);
    assert.equal(level.blockWidth, level.cellWidth * SPRITE_COLUMNS);
    return { texture: level.texture, x0: level.x, y0: level.y, x1: level.x + level.blockWidth * Math.ceil(rows / level.rowsPerBlock), y1: level.y + level.cellHeight * Math.min(rows, level.rowsPerBlock) };
  });
  boxes.push({ texture: layout.palette.texture, x0: layout.palette.x, y0: layout.palette.y, x1: layout.palette.x + SPRITE_LADDER_COLOURS * 3, y1: layout.palette.y + rows });
  boxes.forEach((a, i) => {
    const size = layout.textures[a.texture]!;
    assert.ok(a.x0 >= 0 && a.y0 >= 0 && a.x1 <= size.width && a.y1 <= size.height, `box ${i} leaves image ${a.texture}`);
    boxes.forEach((b, j) => { if (j > i && a.texture === b.texture) assert.ok(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0, `boxes ${i} and ${j} overlap`); });
  });
  // Round 21's image, described the same way: one block per level, at spriteLadder's places (its 51 rows fix them).
  const first = spriteLadderLayout(1), ladder = spriteLadder();
  assert.equal(first.rows, SPRITE_LADDER1_ROW_COUNT); assert.deepEqual(first.textures, [{ width: 3392, height: 7344 }]);
  first.levels.forEach((level, k) => {
    assert.deepEqual([level.x, level.y, level.cellWidth, level.cellHeight], [ladder.levels[k]!.x, ladder.levels[k]!.y, ladder.levels[k]!.cellWidth, ladder.levels[k]!.cellHeight]);
    assert.deepEqual([level.rowsPerBlock, level.blockWidth, level.texture], [SPRITE_LADDER1_ROW_COUNT, 0, 0]);
  });
});

test('round twenty-two: the shipped ladder images hold every row at every size; rows not repainted keep round 21\'s level 0', () => {
  const layout = spriteLadderLayout(2);
  const images = LADDER2_FILES.map(file => pngjs.PNG.sync.read(readFileSync(new URL(`../${file}`, import.meta.url))));
  images.forEach((image, t) => { assert.equal(image.width, layout.textures[t]!.width); assert.equal(image.height, layout.textures[t]!.height); });
  const byte = (level: number, row: number, x: number, y: number) => {
    const at = layout.levels[level]!, image = images[at.texture]!, block = Math.floor(row / at.rowsPerBlock);
    return image.data[((at.y + (row - block * at.rowsPerBlock) * at.cellHeight + y) * image.width + at.x + block * at.blockWidth + x) * 4]!;
  };
  SPRITE_LADDER_ROWS.forEach(({ name, layout: kind }, row) => {
    let colours = 0; const palette = images[layout.palette.texture]!;
    for (let i = 1; i < SPRITE_LADDER_COLOURS; i++) {
      const o = ((layout.palette.y + row) * palette.width + layout.palette.x + i * 3) * 4; if (palette.data[o]! + palette.data[o + 4]! + palette.data[o + 8]! > 0) colours++;
    }
    assert.ok(colours >= 8, `${name} has only ${colours} palette colours`);
    // The standing frame every layout has in its first cell (a double-width one for some).
    layout.levels.forEach((level, k) => {
      let filled = 0, rim = 0;
      for (let y = 0; y < level.cellHeight; y++) for (let x = 0; x < level.cellWidth; x++) {
        const value = byte(k, row, x, y); if (!value) continue;
        filled++; if (value & SPRITE_LADDER_INK) rim++;
        assert.ok((value & (SPRITE_LADDER_INK - 1)) > 0 && value < 2 * SPRITE_LADDER_INK, `${name} level ${k}: byte ${value}`);
      }
      assert.ok(filled > (kind === 'cat' ? 20 : 150) * (level.unit / SPRITE_LADDER_UNITS[0]) ** 2 * .5 && rim > 0, `${name} level ${k}: ${filled} texels, ${rim} on the rim`);
    });
  });
  // Level 0 is cut exactly as round 21 cut it (the line weighting only acts on the reduced levels): rows whose sheet
  // did not change are the same texels in both ladders, which also proves the packing.
  const first = spriteLadder(), before = pngjs.PNG.sync.read(readFileSync(new URL(`../${LADDER_FILE}`, import.meta.url)));
  for (const name of ['police', 'calico', 'deer', 'fan-cheer', 'obaachan-painted', 'umbrella-old-man']) {
    assert.ok(!REPAINTS[name], `${name} was repainted`);
    const row = ladderRow(name), at = first.levels[0]!;
    for (let y = 0; y < at.cellHeight; y++) for (let x = 0; x < at.cellWidth * SPRITE_COLUMNS; x += 3)
      assert.equal(byte(0, row, x, y) > 0, before.data[((at.y + row * at.cellHeight + y) * before.width + at.x + x) * 4]! > 0, `${name} differs at ${x},${y}`);
  }
  // A repainted row is a different drawing.
  let differ = 0; const row = spriteRow('salaryman'), at = first.levels[0]!;
  for (let y = 0; y < at.cellHeight; y++) for (let x = 0; x < at.cellWidth; x++)
    if ((byte(0, row, x, y) > 0) !== (before.data[((at.y + row * at.cellHeight + y) * before.width + at.x + x) * 4]! > 0)) differ++;
  assert.ok(differ > 30, `the repainted salaryman differs from round 21's in only ${differ} texels`);
});

test('round twenty-two: the repainted sheets exist, keep their rows, and every row has a sheet', () => {
  assert.equal(LADDER2_LINES, 2);
  for (const [row, { file }] of Object.entries(REPAINTS)) {
    assert.ok(ladderRow(row) < SPRITE_LADDER1_ROW_COUNT, `${row} is a row of both ladders`);
    assert.ok(existsSync(new URL(`../art/street-sprites/${file}`, import.meta.url)), `${file} is missing`);
    assert.ok(LADDER2_SHEETS.some(sheet => sheet.file === file && sheet.frames.every(frame => frame.row === row)), `${file} is not cut into ${row}`);
  }
  for (const name of ['salaryman', 'office-lady', 'schoolgirl', 'schoolboy', 'trench', 'umbrella-salaryman']) assert.ok(REPAINTS[name], `${name} is not repainted`);
  const built = new Set(LADDER2_SHEETS.flatMap(sheet => sheet.frames.map(frame => frame.row)));
  for (const { name } of SPRITE_LADDER_ROWS) assert.ok(built.has(name), `no sheet builds ${name}`);
});

test('round twenty-two: the look defaults, round 21\'s look as the before, and a ladder that cannot be drawn gives way', async () => {
  assert.deepEqual(PEOPLE_LOOK, { crisp: 1, levelBias: 0, snap: 0, shape: .8, ink: .7, rim: .45, cap: 2, lift: .3, painted: 1, crowd: 2, ladder: 2, tint: 1, shopRim: 1, canopy: 1 });
  assert.deepEqual(PEOPLE_LOOK_R21, { ...PEOPLE_LOOK, snap: 1, crowd: 1, ladder: 1, tint: 0, shopRim: 0, canopy: 0 });
  assert.deepEqual(new PeriodPeople(undefined, 'ladder.png', TWO).options(), PEOPLE_LOOK);
  // Without round 22's images round 21's ladder draws the same look; with neither, the atlas does.
  assert.deepEqual(new PeriodPeople(undefined, 'ladder.png').options(), { ...PEOPLE_LOOK, ladder: 1 });
  assert.deepEqual(new PeriodPeople(undefined, undefined, TWO).options(), PEOPLE_LOOK);
  assert.deepEqual(new PeriodPeople().options(), { ...PEOPLE_LOOK_OFF, crowd: 2 });
  const people = new PeriodPeople(undefined, 'ladder.png', TWO), state = (people as unknown as { ladders: Record<number, { failed: boolean }> }).ladders;
  await people.configure(PEOPLE_LOOK_R21); assert.deepEqual(people.options(), PEOPLE_LOOK_R21);
  // The round-21 image on a GPU whose textures stop at 4096. Asked for by name (the round-21 comparison) it gives way
  // to the atlas, as it did in round 21; the default look does not need it and draws from round 22's two images.
  state[1]!.failed = true;
  await people.configure({}); assert.equal(people.options().crisp, 0); assert.equal(people.options().painted, 0); assert.equal(people.options().ladder, 1);
  await people.configure(PEOPLE_LOOK); assert.deepEqual(people.options(), PEOPLE_LOOK);
  // Round 22's images failing: round 21's ladder if it can be drawn, else the atlas.
  state[2]!.failed = true; await people.configure({}); assert.equal(people.options().crisp, 0); assert.equal(people.options().painted, 0);
  state[1]!.failed = false; await people.configure(PEOPLE_LOOK); assert.deepEqual(people.options(), { ...PEOPLE_LOOK, ladder: 1 });
  const text = await source('game/three/period-city/people.ts');
  // Each level's place, blocks and texture reach the shader as uniforms; a row's cell is found through its block.
  assert.ok(text.includes('uniform vec4 spriteLevels[${LEVELS}]; uniform vec3 spriteBlocks[${LEVELS}];'));
  assert.ok(text.includes('float block = floor((spriteA.x + .5) / blocks.x);'));
  assert.ok(text.includes('vSpriteCell = vec4(at.x + block * blocks.y + column * at.z, at.y + (spriteA.x - block * blocks.x) * at.w, at.z * wide, at.w);'));
  assert.ok(text.includes('return int((vSpriteTexture < .5 ? texelFetch(spriteLadderA, texel, 0).r : texelFetch(spriteLadderB, texel, 0).r) * 255. + .5);'));
  const world = await source('game/three/world.ts');
  assert.ok(world.includes("[asset('r22/people/street-people-ladder-v2-a.png'), asset('r22/people/street-people-ladder-v2-b.png')]"));
});

/** Rows seen along a street and each figure's place, over a few windows away from the start line. */
function walk(people: PeriodPeople, layout: ReturnType<typeof street>, wetness: number) {
  const seen = new Map<string, number>(), places = new Set<string>(), at = new THREE.Vector3(), matrix = new THREE.Matrix4();
  for (let p = 600; p < 5400; p += 270) {
    people.update(layout, p, 3, wetness);
    const cell = people.mesh.geometry.getAttribute('spriteA');
    for (let i = 0; i < people.mesh.count; i++) {
      const name = SPRITE_LADDER_ROWS[cell.getX(i)]!.name; seen.set(name, (seen.get(name) ?? 0) + 1);
      people.mesh.getMatrixAt(i, matrix); places.add(at.setFromMatrixPosition(matrix).toArray().map(v => v.toFixed(3)).join());
    }
  }
  const total = [...seen.values()].reduce((a, b) => a + b, 0);
  const umbrellas = [...seen].filter(([name]) => name.startsWith('umbrella-')).reduce((n, [, count]) => n + count, 0);
  return { seen, places, total, umbrellas };
}
/** A crowd drawing from both ladders, or (`second` false) from round 21's alone. */
const crowd = async (value: number, second = true) => { const people = new PeriodPeople(undefined, 'ladder.png', second ? TWO : undefined); await people.configure({ crowd: value }); return people; };

test('round twenty-two: SORA\'s fans and crew keep to the start and the kerb; on the pavements they wear street clothes', async () => {
  const kanda = street('kanda'), [shipped, r21, r22] = await Promise.all([crowd(0), crowd(1), crowd(2)]);
  const before = walk(shipped, kanda, 1), last = walk(r21, kanda, 1), now = walk(r22, kanda, 1);
  // The shipped and round-21 crowds cast fans and crew among Kanda's ordinary walkers (the white T-shirt in the rain).
  assert.ok((before.seen.get('fan') ?? 0) > 5 && (last.seen.get('fan') ?? 0) > 5 && (last.seen.get('crew') ?? 0) > 2);
  assert.equal(now.seen.get('fan'), undefined); assert.equal(now.seen.get('crew'), undefined);
  // Every shipped figure keeps their place: round 22 draws nothing of its own from the shipped stream.
  for (const place of before.places) assert.ok(now.places.has(place), `a shipped figure moved from ${place}`);
  // The start line still has its fans, flags up, and its crew.
  const start = new Map<string, number>();
  r22.update(kanda, 30, 3, 1);
  const cell = r22.mesh.geometry.getAttribute('spriteA');
  for (let i = 0; i < r22.mesh.count; i++) { const name = SPRITE_LADDER_ROWS[cell.getX(i)]!.name; start.set(name, (start.get(name) ?? 0) + 1); }
  assert.ok((start.get('fan-cheer') ?? 0) > 10 && (start.get('crew') ?? 0) > 0, [...start].join(' '));
});

test('round twenty-two: umbrellas open one by one as the road wets, everyone under their own', async () => {
  const kanda = street('kanda'), r22 = await crowd(2), share = (wetness: number) => { const { umbrellas, total } = walk(r22, kanda, wetness); return umbrellas / total; };
  const [dry, damp, shijo, hakone, soaked, rain] = [.44, .5, .55, .6, .66, 1].map(share);
  assert.equal(dry, 0);
  assert.ok(damp > .1 && damp < shijo && shijo < hakone && hakone < soaked, `${[damp, shijo, hakone, soaked].map(v => v.toFixed(2)).join(' < ')}`);
  assert.equal(soaked, rain); assert.ok(rain > .7, `${rain.toFixed(2)} of Kanda under umbrellas in the rain`);
  // The shipped rule opened them all at 0.7 and none below.
  const shipped = await crowd(0), at = (wetness: number) => walk(shipped, kanda, wetness).umbrellas;
  assert.equal(at(.69), 0); assert.ok(at(.7) > 0); assert.equal(at(.7), at(1));
  // The onsen town's strollers take the inn's paper umbrellas, which only round 22's ladder holds.
  const onsen = street('onsen'), strollers = walk(r22, onsen, 1).seen;
  assert.ok((strollers.get('umbrella-yukata-woman') ?? 0) > 5 && (strollers.get('umbrella-yukata-man') ?? 0) > 5, [...strollers.keys()].join(' '));
  const first = walk(await crowd(2, false), onsen, 1);
  assert.ok((first.seen.get('yukata-woman') ?? 0) > 5);
  for (const name of first.seen.keys()) assert.ok(ladderRow(name) < SPRITE_LADDER1_ROW_COUNT, `${name} is not in round 21's ladder`);
  assert.equal(first.total, walk(r22, onsen, 1).total);
});

test('round twenty-two: the shopping streets are busier, most of all the towns', async () => {
  for (const [district, least, most] of [['kanda', 1, 1.15], ['town', 1.3, 1.6], ['nikko', 1.3, 1.6], ['onsen', 1, 1.2], ['office', .95, 1.1], ['government', 1, 1]] as const) {
    const layout = street(district), [last, now] = [walk(await crowd(1), layout, 0).total, walk(await crowd(2), layout, 0).total];
    assert.ok(now >= last * least && now <= last * most, `${district}: ${now} figures against round 21's ${last}`);
  }
  // Those who join are passers-by and shoppers, never fans, crew, drunks or police.
  const joined = walk(await crowd(2), street('town'), 0).seen;
  assert.ok((joined.get('shopper') ?? 0) > 20);
  for (const name of ['fan', 'crew']) assert.equal(joined.get(name), undefined);
});

test('round twenty-two: suits come in five cloths, neighbours never alike; the shop fronts light the side that faces them', async () => {
  const kanda = street('kanda'), people = new PeriodPeople(undefined, 'ladder.png', TWO);
  const stations = (people as unknown as { station(layout: unknown, k: number): { row: number; side: number; tint?: number; glow?: number }[] });
  const suited = new Set([ladderRow('salaryman'), ladderRow('office-lady')]), worn = [0, 0, 0, 0, 0];
  const suits = (k: number, side: number) => stations.station(kanda, k).filter(figure => figure.side === side && suited.has(figure.row));
  for (let k = 30; k < 330; k++) {
    for (const side of [-1, 1]) suits(k, side).forEach((figure, i, all) => {
      assert.ok(Number.isInteger(figure.tint) && figure.tint! >= 0 && figure.tint! < 5); worn[figure.tint!]!++;
      // Side by side in a station never the same cloth; nor the first suits of five stations running.
      if (i > 0) assert.notEqual(figure.tint, all[i - 1]!.tint);
      if (i === 0) for (let ahead = 1; ahead < 5; ahead++) { const next = suits(k + ahead, side)[0]; if (next) assert.notEqual(figure.tint, next.tint, `stations ${k} and ${k + ahead}`); }
    });
    for (const figure of stations.station(kanda, k)) { if (!suited.has(figure.row)) assert.equal(figure.tint, undefined); assert.equal(figure.glow, 3); }
  }
  assert.ok(Math.min(...worn) > 30 && Math.max(...worn) < Math.min(...worn) * 1.5, `navy, charcoal, brown, grey, moss: ${worn}`);
  // The dress rides in spriteB.w (cloth, the shop fronts' bearing and glow); with the two switches off it is 0, as before.
  const dress = () => { people.update(kanda, 900, 3, 1); const b = people.mesh.geometry.getAttribute('spriteB'); return Array.from({ length: people.mesh.count }, (_, i) => b.getW(i)); };
  const on = dress();
  assert.ok(on.filter(w => w % 8 > 0).length > 5 && on.filter(w => w >= 512 * 3).length > on.length * .9, 'cloths and glow reach the instances');
  await people.configure({ tint: 0 }); assert.ok(dress().every(w => w % 8 === 0));
  await people.configure({ shopRim: 0 }); assert.ok(dress().every(w => w % 2048 === 0));
  await people.configure({ canopy: 0 }); assert.ok(dress().every(w => w === 0));
  // A government street has no shop fronts to light anyone.
  await people.configure({ tint: 1, shopRim: 1, canopy: 1 });
  people.update(street('government'), 900, 3, 1);
  const b = people.mesh.geometry.getAttribute('spriteB');
  for (let i = 0; i < people.mesh.count; i++) assert.ok(b.getW(i) % 2048 < 8);
  const text = await source('game/three/period-city/people.ts');
  assert.ok(text.includes('vSpriteDress = vec4(mod(dress, 8.), dot(vec2(cos(turn), sin(turn)), right), mod(floor(shops / 64.), 4.) / 3., floor(dress / 2048.));'));
  // The suit's blue is dyed; blue-black hair and outlines (darker) keep their colour.
  assert.ok(text.includes('if (blue > 0. && value > .012) {'));
  assert.ok(text.includes('smoothstep(.2 * cloth.b, .6 * cloth.b, blue) * smoothstep(.012, .02, value)'));
  assert.ok(text.includes('float shop = spriteShop * vSpriteDress.z * spriteNight * vSpritePerson, toShop = spriteAcross * vSpriteDress.y;'));
  assert.ok(text.includes('if (shop > 0.) outgoingLight += diffuseColor.rgb / (1. + 1.5 * albedo) * vec3(1.9, 1.15, .55) * shop * (smoothstep(.1, .8, toShop) * .5 + shopEdge);'));
});

test('round twenty-two review: every waiter sees a failed ladder\'s fallback, and a look switch frees the images it no longer draws from', async () => {
  type Ladders = Record<number, { failed: boolean; ready: Promise<void> | null; textures: THREE.Texture[] }>;
  const inner = (people: PeriodPeople) => people as unknown as { ladders: Ladders; atlas: THREE.Texture; empty: THREE.Texture; material: THREE.MeshStandardMaterial; ladderA: { value: THREE.Texture }; ladderB: { value: THREE.Texture } };
  // One of a ladder's images has failed while the other is still on its way: `failed` is set, the fallback has not
  // started. ready() must hand out the load in flight (whose tail is the fallback), not a settled promise.
  const racing = new PeriodPeople(undefined, 'ladder.png', TWO), inFlight = new Promise<void>(() => {});
  inner(racing).ladders[2]!.failed = true; inner(racing).ladders[2]!.ready = inFlight;
  assert.equal(racing.ready(), inFlight);
  assert.ok((await source('game/three/period-city/people.ts')).includes('if (ladder.ready) return ladder.ready;\n    if (!ladder.urls.length) ladder.failed = true;'));

  // Releasing: only what the look draws from keeps its GPU copy (three.js uploads a texture again when it is next used).
  const people = new PeriodPeople('atlas.png', 'ladder.png', TWO), { ladders, atlas, empty, material, ladderA, ladderB } = inner(people), freed: string[] = [];
  const names = new Map<THREE.Texture, string>([[atlas, 'atlas'], [ladders[1]!.textures[0]!, 'v1'], [ladders[2]!.textures[0]!, 'v2a'], [ladders[2]!.textures[1]!, 'v2b']]);
  for (const [texture, name] of names) texture.addEventListener('dispose', () => freed.push(name));
  const after = async (look: Parameters<PeriodPeople['configure']>[0]) => { freed.length = 0; await people.configure(look); return [...freed].sort().join(' '); };
  // Round 22's look draws from its two images; the map is an empty stand-in, so the atlas is never uploaded.
  assert.equal(material.map, empty); assert.deepEqual(material.userData.warmTextures, ladders[2]!.textures);
  assert.equal(await after(PEOPLE_LOOK_R21), 'atlas v2a v2b'); assert.equal(material.map, empty); assert.deepEqual(material.userData.warmTextures, ladders[1]!.textures);
  assert.equal(await after(PEOPLE_LOOK), 'atlas v1'); assert.deepEqual(material.userData.warmTextures, ladders[2]!.textures);
  assert.equal(await after(PEOPLE_LOOK_OFF), 'v1 v2a v2b'); assert.equal(material.map, atlas); assert.deepEqual(material.userData.warmTextures, []);
  // No sampler keeps a released ladder: bound, three.js would upload it again at the next draw.
  assert.equal(ladderA.value, empty); assert.equal(ladderB.value, empty);
  assert.equal(await after({ crisp: 1, ladder: 2 }), 'atlas v1'); assert.equal(material.map, empty); assert.deepEqual([ladderA.value, ladderB.value], ladders[2]!.textures);
  // Without a ladder the atlas is the map from the start.
  const plain = inner(new PeriodPeople('atlas.png')); assert.equal(plain.material.map, plain.atlas);
});

test('round twenty-two review: an umbrella keeps its own colour over a dyed suit, and clear vinyl shows the night through it', async () => {
  const people = new PeriodPeople(undefined, 'ladder.png', TWO), kinds = new Map<string, Set<number>>();
  // Each instance carries its row's canopy: 0 none, 1 an umbrella's cloth, 2 and 3 clear vinyl.
  for (let p = 600; p < 5400; p += 270) {
    people.update(street('kanda'), p, 3, 1);
    const a = people.mesh.geometry.getAttribute('spriteA'), b = people.mesh.geometry.getAttribute('spriteB');
    for (let i = 0; i < people.mesh.count; i++) {
      const name = SPRITE_LADDER_ROWS[a.getX(i)]!.name; if (!kinds.has(name)) kinds.set(name, new Set());
      kinds.get(name)!.add(Math.floor(b.getW(i) / 2048));
    }
  }
  const vinyl: Record<string, number> = { 'umbrella-youth': 2, 'umbrella-denim': 2, 'umbrella-schoolboy': 2, 'umbrella-woman': 3 };
  for (const [name, seen] of kinds) assert.deepEqual([...seen], [name.startsWith('umbrella-') ? vinyl[name] ?? 1 : 0], name);
  for (const name of [...Object.keys(vinyl), 'umbrella-salaryman', 'umbrella-office-lady', 'salaryman']) assert.ok(kinds.has(name), `no ${name} in Kanda's rain`);
  const text = await source('game/three/period-city/people.ts');
  // The canopy (the top of the cell, by the row's kind) is left out of the suit's dye.
  assert.ok(text.includes('bool canopy = spriteCanopy > .5 && vSpriteDress.w > .5 && at.y < (vSpriteDress.w > 2.5 ? .31 : vSpriteDress.w > 1.5 ? .27 : .3);'));
  assert.ok(text.includes('if (vSpriteDress.x > .5 && !canopy) {'));
  // Clear vinyl: pale, cool texels of the canopy are dimmed after dark (panels more than ribs), the rim texels are not, and it is not inked.
  assert.ok(text.includes('if (value > .1 && vinyl.b > vinyl.r * .85 && most - min(vinyl.r, min(vinyl.g, vinyl.b)) < most * .5) {'));
  assert.ok(text.includes('if (byte < 64) diffuseColor.rgb *= value < .66 ? mix(.75, .3, spriteNight) : mix(.9, .55, spriteNight);'));
  assert.ok(text.includes('smoothstep(12., 34., vSpriteInfo.w) * (1. - spriteVinyl);'));
  assert.ok(text.includes('this.canopy.value = look.crisp >= .5 ? look.canopy : 0;'));
});
