import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import pngjs from 'pngjs';
import { createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { PEOPLE_LOOK, PEOPLE_LOOK_OFF, PEOPLE_LOOK_R21, PeriodPeople } from '../src/game/three/period-city/people';
import { SPRITE_ATLAS, SPRITE_CELL, SPRITE_COLUMNS, SPRITE_LADDER1_ROW_COUNT, SPRITE_LADDER_COLOURS, SPRITE_LADDER_EXTRA_ROWS, SPRITE_LADDER_INK, SPRITE_LADDER_ROWS, SPRITE_LADDER_UNITS,
  SPRITE_ROWS, ladderRow, spriteLadder, spriteRow } from '../src/game/three/period-city/street-sprites';
import { EMBLEM_SHEETS, indexCell, LADDER_FILE, LADDER_SHEETS, rowPalette, stampEmblems } from '../scripts/build-street-sprites-r21';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
const straight = [0, 1200].map(p => ({ p, x: 0, y: 0, z: p, heading: 0, width: 6 }));
const kanda = createPeriodCityLayout({ length: 1200, circuit: false, poses: straight }, { groundHeightAt: () => null, districtAt: () => 'kanda' });

test('round twenty-one: the ladder keeps the shipped rows in place, adds its own after them, and its levels step by about 1/sqrt(2)', () => {
  SPRITE_ROWS.forEach((row, i) => { assert.equal(SPRITE_LADDER_ROWS[i], row); assert.equal(ladderRow(row.name), spriteRow(row.name)); });
  // Round 22 added rows after these; round 21's image holds the first SPRITE_LADDER1_ROW_COUNT.
  assert.equal(SPRITE_LADDER1_ROW_COUNT, SPRITE_ROWS.length + SPRITE_LADDER_EXTRA_ROWS.length);
  assert.equal(SPRITE_LADDER1_ROW_COUNT, 51);
  for (const name of ['umbrella-schoolgirl', 'umbrella-schoolboy', 'umbrella-youth', 'umbrella-housewife', 'shopper', 'obaachan-painted', 'umbrella-obaachan',
    'umbrella-trench', 'umbrella-office-lady', 'umbrella-denim', 'umbrella-old-man'])
    assert.ok(ladderRow(name) >= SPRITE_ROWS.length, `${name} is a ladder-only row`);
  assert.equal(SPRITE_LADDER_UNITS[0] * 2, SPRITE_CELL.width); assert.equal(SPRITE_LADDER_UNITS[0] * 3, SPRITE_CELL.height);
  for (let k = 1; k < SPRITE_LADDER_UNITS.length; k++) {
    const step = SPRITE_LADDER_UNITS[k]! / SPRITE_LADDER_UNITS[k - 1]!;
    assert.ok(step > .64 && step < .78, `level ${k} is ${step.toFixed(3)} of the level above`);
  }
  // Every row's sheet is listed for the builder.
  const built = new Set(LADDER_SHEETS.flatMap(sheet => sheet.frames.map(frame => frame.row)));
  for (const { name } of SPRITE_LADDER_ROWS.slice(0, SPRITE_LADDER1_ROW_COUNT)) assert.ok(built.has(name), `no sheet builds ${name}`);
});

test('round twenty-one: the ladder image holds every level and the palettes without overlap', () => {
  const ladder = spriteLadder(), rows = SPRITE_LADDER1_ROW_COUNT;
  const boxes = [...ladder.levels.map(level => ({ x0: level.x, y0: level.y, x1: level.x + level.cellWidth * SPRITE_COLUMNS, y1: level.y + level.cellHeight * rows })),
    { x0: ladder.palette.x, y0: ladder.palette.y, x1: ladder.palette.x + SPRITE_LADDER_COLOURS * 3, y1: ladder.palette.y + rows }];
  boxes.forEach((a, i) => {
    assert.ok(a.x0 >= 0 && a.y0 >= 0 && a.x1 <= ladder.width && a.y1 <= ladder.height, `box ${i} leaves the image`);
    boxes.forEach((b, j) => { if (j > i) assert.ok(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0, `boxes ${i} and ${j} overlap`); });
  });
  ladder.levels.forEach((level, k) => { assert.equal(level.cellWidth, 2 * SPRITE_LADDER_UNITS[k]!); assert.equal(level.cellHeight, 3 * SPRITE_LADDER_UNITS[k]!); });
  assert.ok(ladder.width <= 4096 && ladder.height <= 8192, 'within every WebGL 2 texture limit');
  assert.equal(SPRITE_LADDER_INK, SPRITE_LADDER_COLOURS);
});

test('round twenty-one: the shipped ladder has every frame at every size, in its row palette, level 0 matching the shipped atlas', () => {
  const ladder = spriteLadder(), image = pngjs.PNG.sync.read(readFileSync(new URL(`../${LADDER_FILE}`, import.meta.url)));
  assert.equal(image.width, ladder.width); assert.equal(image.height, ladder.height);
  const byte = (x: number, y: number) => image.data[(y * image.width + x) * 4]!;
  const frames: Record<string, readonly (readonly [number, boolean])[]> = {
    walker: Array.from({ length: 15 }, (_, c) => [c, false] as const), cheer: [0, 2, 4, 6, 8, 10, 12, 14].map(c => [c, true] as const),
    squat: [0, 1, 2, 3].map(c => [c, false] as const), signal: [0, 2, 4, 6, 8, 10].map(c => [c, true] as const),
    cat: Array.from({ length: 8 }, (_, c) => [c, false] as const), rider: [[0, true], [2, true], [4, true], [6, true], [8, false], [9, false], [10, false], [11, false]],
    bike: [[0, true], [2, false], [3, false]],
    deer: [[0, true], [2, true], [4, true], [6, true], [8, true], [10, true], [12, false], [13, false], [14, false], [15, false]],
  };
  SPRITE_LADDER_ROWS.slice(0, SPRITE_LADDER1_ROW_COUNT).forEach(({ name, layout }, row) => {
    // The palette: colours 1.. in use, none of them left black-on-black by accident.
    let colours = 0;
    for (let i = 1; i < SPRITE_LADDER_COLOURS; i++) {
      const at = ladder.palette.x + i * 3; if (byte(at, ladder.palette.y + row) + byte(at + 1, ladder.palette.y + row) + byte(at + 2, ladder.palette.y + row) > 0) colours++;
    }
    assert.ok(colours >= 8, `${name} has only ${colours} palette colours`);
    for (const [column, wide] of frames[layout]!) ladder.levels.forEach((level, k) => {
      let filled = 0, rim = 0, inner = 0;
      for (let y = 0; y < level.cellHeight; y++) for (let x = 0; x < level.cellWidth * (wide ? 2 : 1); x++) {
        const value = byte(level.x + column * level.cellWidth + x, level.y + row * level.cellHeight + y); if (!value) continue;
        filled++; if (value & SPRITE_LADDER_INK) rim++; else inner++;
        assert.ok((value & (SPRITE_LADDER_INK - 1)) > 0 && value < 2 * SPRITE_LADDER_INK, `${name} level ${k}: byte ${value}`);
      }
      const least = (layout === 'cat' ? 40 : 300) * (level.unit / SPRITE_LADDER_UNITS[0]) ** 2 * .5;
      assert.ok(filled > least, `${name} frame ${column} level ${k} is empty (${filled})`);
      assert.ok(rim > 0, `${name} frame ${column} level ${k} has no inked rim`);
      if (k < 3) assert.ok(inner > rim * .4, `${name} frame ${column} level ${k} is all rim`);
    });
  });
  // Level 0 is the shipped atlas's figure: the same silhouette, cell for cell.
  const atlas = pngjs.PNG.sync.read(readFileSync(new URL('../public/assets/sprites/street-people.png', import.meta.url)));
  assert.equal(atlas.width, SPRITE_ATLAS.width);
  for (const name of ['salaryman', 'schoolgirl', 'calico', 'deer']) {
    const row = spriteRow(name); let differ = 0, opaque = 0;
    for (let y = 0; y < SPRITE_CELL.height; y++) for (let x = 0; x < SPRITE_CELL.width * 4; x++) {
      const shipped = atlas.data[((row * SPRITE_CELL.height + y) * atlas.width + x) * 4 + 3]! > 0, ours = byte(x, row * SPRITE_CELL.height + y) > 0;
      if (shipped) opaque++; if (shipped !== ours) differ++;
    }
    assert.ok(opaque > 1000 && differ === 0, `${name}: ${differ} of ${opaque} level-0 texels differ from the shipped atlas`);
  }
});

test('round twenty-one: a cell snaps to its palette, and its rim carries the ink bit with the colour inside it', () => {
  // A 6 x 6 red square with a blue centre on a clear ground, one dark outline texel wide (as the generated art has).
  const size = 8, data = new Uint8ClampedArray(size * size * 4);
  for (let y = 1; y < 7; y++) for (let x = 1; x < 7; x++) {
    const edge = x === 1 || x === 6 || y === 1 || y === 6, centre = x > 2 && x < 5 && y > 2 && y < 5;
    data.set(edge ? [30, 10, 40, 255] : centre ? [20, 40, 220, 255] : [220, 30, 30, 255], (y * size + x) * 4);
  }
  const cell = { width: size, height: size, data }, palette = rowPalette([cell], 63), bytes = indexCell(cell, palette);
  assert.equal(palette.length, 3);
  const colour = (x: number, y: number) => palette[(bytes[y * size + x]! & (SPRITE_LADDER_INK - 1)) - 1]!;
  assert.equal(bytes[0], 0);
  // The dark outline texel takes the red just inside it and the ink bit; inner texels keep their own colour, no ink.
  assert.ok(bytes[1 * size + 3]! & SPRITE_LADDER_INK); assert.deepEqual(colour(3, 1), [220, 30, 30]);
  assert.equal(bytes[2 * size + 3]! & SPRITE_LADDER_INK, 0); assert.deepEqual(colour(3, 2), [220, 30, 30]);
  assert.deepEqual(colour(3, 3), [20, 40, 220]);
});

test('round twenty-one: the look defaults, and every field at its off value is the round-20 picture', async () => {
  assert.deepEqual(PEOPLE_LOOK_OFF, { crisp: 0, levelBias: 0, snap: 0, shape: 0, ink: 0, rim: 0, cap: 0, lift: .1, painted: 0, crowd: 0, ladder: 1, tint: 0, shopRim: 0, canopy: 0 });
  // Round 21's look, kept as round 22's "before" (tests/finish-pass-r22-people.test.ts has the current defaults).
  assert.deepEqual(PEOPLE_LOOK_R21, { crisp: 1, levelBias: 0, snap: 1, shape: .8, ink: .7, rim: .45, cap: 2, lift: .3, painted: 1, crowd: 1, ladder: 1, tint: 0, shopRim: 0, canopy: 0 });
  // With a ladder the round's look is on; without one the atlas draws the crowd (crisp and painted need the ladder).
  assert.deepEqual(new PeriodPeople(undefined, 'ladder.png').options(), { ...PEOPLE_LOOK, ladder: 1 });
  const plain = new PeriodPeople();
  assert.equal(plain.options().crisp, 0); assert.equal(plain.options().painted, 0); assert.equal(plain.options().shape, 0);
  await plain.configure({ crowd: 0 });
  assert.deepEqual(plain.options(), PEOPLE_LOOK_OFF);
  const people = await source('game/three/period-city/people.ts');
  // The off path keeps the round-20 expressions: the atlas a mip sharper, the even 0.1 lift, the one camera-facing normal.
  assert.ok(people.includes("replace('texture2D( map, vMapUv )', 'texture2D( map, vMapUv, -1. )')"));
  assert.ok(people.includes('if (spriteLook.x < .5) {'));
  assert.ok(people.includes('diffuseColor.rgb * spriteNight * (spriteLook.x < .5 ? vec3(.1) : spriteShade.w * vec3(.92, .86, 1.3))'));
  assert.ok(people.includes('float spriteShape = spriteLook.x < .5 ? 0. : spriteLook.w * vSpritePerson * smoothstep(9., 26., vSpriteInfo.w);'));
  assert.ok(people.includes('if (spriteLook.x > .5) {\n    const vec3 LUMA'));
  // After dark no figure reaches the glow stage's emitter threshold (0.9).
  assert.ok(people.includes('float top = .78 / max(spriteNight, .05), radiance = dot(outgoingLight, LUMA);'));
  // One texel of the ladder to an art cell: the lookup moves to the cell's centre for every sample of the cell.
  assert.ok(people.includes('vec2 toCentre = (floor(gl_FragCoord.xy / spriteArt.x) + .5) * spriteArt.x - gl_FragCoord.xy;'));
  assert.ok(people.includes("if (spriteLook.z > .5 && spriteArt.x > 0. && spriteFoot.w > 0.) {"));
  // The world hands the people the art cell with the sky's and the tail streaks'.
  const world = await source('game/three/world.ts');
  assert.ok(world.includes('this.periodCity.setArtCell(this.pixelArtActive ? this.artGridSupersample : 0);'));
  assert.ok(world.includes("asset('r21/people/street-people-ladder-v1.png')"));
});

test('round twenty-one: the generated SORA marks on crew and fans are replaced by the exact emblem and flag disc', () => {
  const read = (file: string) => pngjs.PNG.sync.read(readFileSync(new URL(`../art/street-sprites/${file}`, import.meta.url)));
  const expected: Record<string, readonly [number, number]> = { 'crew.png': [4, 0], 'fan.png': [8, 12], 'fan-cheer.png': [7, 7] };
  assert.deepEqual([...EMBLEM_SHEETS].sort(), Object.keys(expected).sort());
  for (const [file, [emblems, flags]] of Object.entries(expected)) {
    const image = read(file), marks = stampEmblems(image);
    assert.equal(marks.filter(mark => mark.kind === 'emblem').length, emblems, `${file}: emblems`);
    assert.equal(marks.filter(mark => mark.kind === 'flag').length, flags, `${file}: flags`);
    const at = (x: number, y: number) => { const i = (Math.round(y) * image.width + Math.round(x)) * 4; return [image.data[i]!, image.data[i + 1]!, image.data[i + 2]!]; };
    const white = ([r, g, b]: number[]) => r! > 190 && g! > 190 && b! > 190, red = ([r, g, b]: number[]) => r! > 170 && g! < 90 && b! < 90;
    for (const mark of marks) {
      if (mark.r < 20) continue; // A shirt badge is a few pixels: only its size and place are checked.
      // The emblem: a white top bar on the red disc, red beside the stem; the flag's disc is the reverse. A flag's turns with its cloth.
      const turn = mark.degrees * Math.PI / 180, point = (dx: number, dy: number) => at(mark.x + (dx * Math.cos(turn) - dy * Math.sin(turn)) * mark.r, mark.y + (dx * Math.sin(turn) + dy * Math.cos(turn)) * mark.r);
      const [bar, field] = mark.kind === 'emblem' ? [white, red] : [red, white];
      assert.ok(bar(point(0, -.45)), `${file}: no top bar at ${Math.round(mark.x)},${Math.round(mark.y)} (${point(0, -.45)})`);
      assert.ok(field(point(-.72, .05)) && field(point(.72, .05)), `${file}: the field beside the mark at ${Math.round(mark.x)},${Math.round(mark.y)}`);
      // The connector never rises above the top bar.
      assert.ok(field(point(0, -.75)), `${file}: something above the top bar at ${Math.round(mark.x)},${Math.round(mark.y)}`);
    }
  }
});

function rows(people: PeriodPeople, wetness: number): Map<string, number> {
  const seen = new Map<string, number>();
  for (let p = 60; p < 1100; p += 90) {
    people.update(kanda, p, p / 7, wetness);
    const cell = people.mesh.geometry.getAttribute('spriteA');
    for (let i = 0; i < people.mesh.count; i++) { const name = SPRITE_LADDER_ROWS[cell.getX(i)]!.name; seen.set(name, (seen.get(name) ?? 0) + 1); }
  }
  return seen;
}
const total = (seen: Map<string, number>) => [...seen.values()].reduce((a, b) => a + b, 0);

test('round twenty-one: the new crowd fills the shopping street, opens more umbrellas in the rain, and falls back to shipped rows without the ladder', async () => {
  const ladder = new PeriodPeople(undefined, 'ladder.png');
  await ladder.configure({ crowd: 1 });   // round 21's crowd
  const dry = rows(ladder, 0), wet = rows(ladder, 1);
  assert.ok(dry.has('shopper'), 'no shoppers in Kanda');
  // The repainted grandmother stands in for the shipped one, wet or dry.
  assert.ok(dry.has('obaachan-painted') && !dry.has('obaachan'), [...dry.keys()].join(', '));
  for (const name of ['umbrella-schoolgirl', 'umbrella-schoolboy', 'umbrella-youth', 'umbrella-housewife', 'umbrella-salaryman', 'umbrella-woman',
    'umbrella-trench', 'umbrella-office-lady', 'umbrella-denim', 'umbrella-old-man', 'umbrella-obaachan'])
    assert.ok(wet.has(name) && !dry.has(name), `${name}: wet ${wet.get(name)}, dry ${dry.get(name)}`);
  const umbrellas = (seen: Map<string, number>) => [...seen].filter(([name]) => name.startsWith('umbrella-')).reduce((n, [, count]) => n + count, 0);
  assert.equal(total(wet), total(dry), 'rain changes no one\'s place');
  // The shipped crowd: fewer people, fewer umbrellas, and no one who stands still opens one.
  await ladder.configure({ crowd: 0 });
  const before = rows(ladder, 0), beforeWet = rows(ladder, 1);
  assert.ok(total(dry) > total(before) * 1.25, `the new crowd has ${total(dry)}, the shipped one ${total(before)}`);
  assert.ok(total(dry) < total(before) * 2.2, 'but the pavement is not a festival');
  assert.ok(umbrellas(wet) / total(wet) > umbrellas(beforeWet) / total(beforeWet) * 1.4, `umbrellas: ${umbrellas(wet)}/${total(wet)} against ${umbrellas(beforeWet)}/${total(beforeWet)}`);
  assert.ok(!before.has('shopper') && !beforeWet.has('umbrella-schoolgirl'));
  // Without the ladder (or with `crisp` off) only shipped rows are drawn, the new crowd included.
  await ladder.configure({ crowd: 1, crisp: 0 });
  for (const seen of [rows(ladder, 0), rows(ladder, 1)]) for (const name of seen.keys()) assert.ok(SPRITE_ROWS.some(row => row.name === name), `${name} is not in the shipped atlas`);
  // The shipped crowd is the same crowd from the atlas or from the ladder's shipped rows.
  const off = new PeriodPeople(); await off.configure(PEOPLE_LOOK_OFF);
  await ladder.configure({ ...PEOPLE_LOOK_R21, crowd: 0, painted: 0 });
  assert.deepEqual(rows(off, 1), rows(ladder, 1));
  assert.deepEqual(rows(off, 0), rows(ladder, 0));
});

test('round twenty-one people: the ladder is warmed before GO, and a failed or oversized ladder keeps the atlas look', async () => {
  const [people, warmup, index, world] = await Promise.all([source('game/three/period-city/people.ts'), source('game/three/shader-warmup.ts'),
    source('game/three/period-city/index.ts'), source('game/three/world.ts')]);
  // The ladder is bound only through onBeforeCompile, so the material lists its textures for the warm-up's upload.
  assert.ok(people.includes('this.material.userData.warmTextures = crisp ? [...textures] : [];'));
  assert.ok(warmup.includes('const warm = (surface as THREE.Material).userData?.warmTextures;'));
  // Larger than MAX_TEXTURE_SIZE, three.js would rescale it and lose the palette indices: it is not drawn.
  assert.ok(people.includes('if (Math.max(image?.width ?? 0, image?.height ?? 0) > this.maxTextureSize)'));
  assert.ok(index.includes('set maxTextureSize(texels: number) { this.people.maxTextureSize = texels; }'));
  assert.ok(world.includes('this.periodCity.maxTextureSize = this.renderer.capabilities.maxTextureSize;'));
  // Once failed, the look stays on the atlas: a later configure cannot turn a ladder that cannot be drawn back on.
  const crowd = new PeriodPeople(undefined, 'ladder.png');
  assert.equal(crowd.options().crisp, 1);
  (crowd as unknown as { ladders: Record<number, { failed: boolean }> }).ladders[1]!.failed = true;
  await crowd.configure({ ...PEOPLE_LOOK });
  assert.equal(crowd.options().crisp, 0);
  assert.equal(crowd.options().painted, 0);
  assert.equal(crowd.options().shape, PEOPLE_LOOK.shape);
});
