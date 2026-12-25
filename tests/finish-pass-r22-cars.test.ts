import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PNG } from 'pngjs';
import * as THREE from 'three';
import { CAR_DEFAULTS, EMBLEM_FAR_LIMIT, EMBLEM_HINT_LIMIT, PLATE_SERIALS, createCars, emblemCoverOver, emblemMarkAt, plateCompactAt } from '../src/game/three/pixel-art/cars';
import { EMBLEM_COVER_SIZE, EMBLEM_COVER_WORDS } from '../src/game/three/pixel-art/emblem-mask.generated';
import { createLinework, LINEWORK_DEFAULTS } from '../src/game/three/pixel-art/linework';
import { pixelArtGrid } from '../src/game/three/pixel-art/grid';
import { PIXEL_PALETTE } from '../src/game/three/pixel-art/palette';
import { createQuantizeStage, createSharedUniforms, type PixelArtFrame } from '../src/game/three/pixel-art/stages';
import { createMovers, MAX_MOVERS } from '../src/game/three/pixel-art/surfaces';
import { tailBrake } from '../src/game/three/tail-streaks';
import { plateSerialText } from '../src/game/three/car-plates';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');

const R21 = { carFarParts: 0, carBrakeLamps: 0, carPanelShade: 0, carGlassTint: 0, carPlateShade: 0, carGlassOver: 0 };

test('round twenty-two: the far cars\' parts, the brake lamps and the review\'s shading are on, and off restores round 21', t => {
  assert.equal(CAR_DEFAULTS.carFarParts, 1);
  assert.equal(CAR_DEFAULTS.carBrakeLamps, 0.5);
  assert.equal(CAR_DEFAULTS.carPlateShade, 1);
  assert.ok(CAR_DEFAULTS.carPanelShade > 0 && CAR_DEFAULTS.carPanelShade <= 0.1);
  assert.ok(CAR_DEFAULTS.carGlassTint > 0 && CAR_DEFAULTS.carGlassTint <= 1);
  const shared = createSharedUniforms();
  const band = createQuantizeStage(shared); t.after(() => band.stage.dispose());
  const exposure = { value: 1 };
  const linework = createLinework(shared, PIXEL_PALETTE, exposure, { value: 1 });
  const cars = createCars(shared, PIXEL_PALETTE, { movers: createMovers(), exposure, key: linework.carHandoff, band: band.uniforms, glints: linework.glintUniforms });
  t.after(() => { for (const stage of [...linework.stages, ...Object.values(cars.stages)]) stage.dispose(); });
  const draws = new Map<string, THREE.RawShaderMaterial>();
  const frame: PixelArtFrame = {
    renderer: {} as THREE.WebGLRenderer, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), time: 0,
    uniforms: shared, grid: pixelArtGrid(1672, 941), targets: {} as PixelArtFrame['targets'],
    draw(material) { draws.set(material.name, material as THREE.RawShaderMaterial); }, beginImageWrite() { throw Error('unused'); }, endImageWrite() {},
  };
  cars.configure({ ...CAR_DEFAULTS, emitterThreshold: LINEWORK_DEFAULTS.emitterThreshold });
  cars.stages.mask.render(frame); cars.stages.paint.render(frame); cars.renderLinesWithGlints(frame);
  const lines = draws.get('SORA pixel-art car lines and glints')!, paint = draws.get('SORA pixel-art car paint')!;
  assert.equal((lines.uniforms.carPartScene!.value as THREE.Vector4).w, 1);
  assert.equal(lines.uniforms.carBrakeLamps!.value, 0.5);
  assert.equal(lines.uniforms.carPlateShade!.value, 1);
  assert.equal(paint.uniforms.carPanelShade!.value, CAR_DEFAULTS.carPanelShade);
  assert.equal(paint.uniforms.carGlassTint!.value, CAR_DEFAULTS.carGlassTint);
  cars.configure({ ...CAR_DEFAULTS, ...R21, emitterThreshold: LINEWORK_DEFAULTS.emitterThreshold });
  assert.equal((lines.uniforms.carPartScene!.value as THREE.Vector4).w, 0);
  for (const name of ['carBrakeLamps', 'carPlateShade']) assert.equal(lines.uniforms[name]!.value, 0, name);
  for (const name of ['carPanelShade', 'carGlassTint']) assert.equal(paint.uniforms[name]!.value, 0, name);
  // Every far part sits behind that one weight in the shader: the small lens, the far glass and roundel, the compact
  // plate and the lit pair.
  const glsl = lines.fragmentShader;
  assert.ok(glsl.includes('if (carPartScene.w > .25 ? cells.x < 2.5 || cells.y < 1.2 : cells.x < 5. || cells.y < 2.5) return plain;'));
  assert.ok(glsl.includes('(far < .5 || carPartScene.w > .25)') && glsl.includes('(far <= 0. || carPartScene.w > .25)'));
  assert.ok(glsl.includes('int compact = carPartScene.w > .25 && carPartScene.z > .5 && carExact > .5 && heldPalest > 0. ? plateCompact(cell, rect, PLATE_SERIALS[id - 1]) : 0;'));
  assert.ok(glsl.includes('bool farBulb = carPartScene.w > .25 && carParts.x > 0. && carExact > .5;'));
  // The reverse insert never takes its lamp-on tone while the brake option is on, and the cream centre waits for the brakes.
  assert.ok(glsl.includes('(emitter && !(family == 2 && carBrakeLamps > .25) ? 1 : 0)'));
  assert.ok(glsl.includes('(carBrakeLamps > .75 ? state.x > .5 : glow > .6)) colour = vec3(1., .847, .565);'));
  // 0.5 keeps only the reflective insert.
  cars.configure({ ...CAR_DEFAULTS, carBrakeLamps: 0.5, emitterThreshold: LINEWORK_DEFAULTS.emitterThreshold });
  assert.equal(lines.uniforms.carBrakeLamps!.value, 0.5);
  // A plate in shade: 0.86 at night (its lamp), 0.74 by day; the option at 0 leaves round 21's floor.
  assert.equal(glsl.split('mix(.86, mix(.74, .86, carPartScene.y), carPlateShade)').length, 3);
  // The paint program's two: each is a no-op at 0.
  const paintGlsl = paint.fragmentShader;
  assert.ok(paintGlsl.includes('if (carPanelShade > 0.) {') && paintGlsl.includes('if (carGlassTint > 0. && (artCarKind(cell) == 2 || carGlassOverAt(cell) > 0) && !emitterAt(cell)) {'));
  // A far roundel is area-sampled between the hinted limit and about two and a half rows.
  assert.ok(EMBLEM_FAR_LIMIT > EMBLEM_HINT_LIMIT && EMBLEM_FAR_LIMIT <= 0.4);
});

test('round twenty-two: a small plate is a white plate with strokes for its serial', () => {
  const draw = (w: number, h: number, serial: number) => Array.from({ length: h }, (_, row) =>
    Array.from({ length: w }, (_, x) => '?#.I'[plateCompactAt(w, h, x, h - 1 - row, serial)]).join(''));
  // The near plate (27 x 14 cells) carries its full lettering: not a compact plate.
  assert.equal(plateCompactAt(27, 14, 5, 5), 0);
  assert.equal(plateCompactAt(25, 11, 5, 5), 0);
  // A mid-distance plate with a frame: a class line of dots, then two pairs of strokes and the dash, each digit its
  // own cluster (13-54 and 17-24 do not read alike).
  assert.deepEqual(draw(13, 8, 1354), [
    '#############',
    '#...........#',
    '#..I.I.I.I..#',
    '#...........#',
    '#.I.I..I..I.#',
    '#...III.II..#',
    '#...........#',
    '#############',
  ]);
  assert.deepEqual(draw(13, 8, 1724), [
    '#############',
    '#...........#',
    '#..I.I.I.I..#',
    '#...........#',
    '#.I.II....I.#',
    '#.....IIII..#',
    '#...........#',
    '#############',
  ]);
  // Smaller, no frame: the strokes fill the face's height.
  assert.deepEqual(draw(9, 3, 1354), ['I.I..I..I', 'I.I.I.I.I', '..II..II.']);
  assert.deepEqual(draw(9, 3, 8619), ['.III..III', 'I.I.I.I.I', 'I.I.....I']);
  assert.deepEqual(draw(10, 5, 2468), ['.I.I.I.I..', '..........', '..I..III..', 'I.I.I.I.I.', 'II.I..I.I.']);
  // Smaller still: two short dashes; then a plain white plate.
  assert.deepEqual(draw(7, 3, 1354), ['.......', '.II.II.', '.......']);
  assert.deepEqual(draw(4, 2, 1354), ['....', '....']);
  // Every slot's plate differs from every other's at the mid-distance size, and each keeps its dash.
  const faces = PLATE_SERIALS.map(serial => draw(9, 3, serial).join('/'));
  assert.equal(new Set(faces).size, PLATE_SERIALS.length);
  for (const serial of PLATE_SERIALS) assert.equal(plateCompactAt(9, 3, 4, 1, serial), 3);
});

test('round twenty-two: the shader\'s compact plate is the tested rule', async () => {
  const cars = await source('game/three/pixel-art/cars.ts');
  for (const line of [
    'if (min((w - 2) / 23, (h - 2) / 9) >= 1) return 0;',
    'int frame = w >= 11 && h >= 6 ? 1 : 0;',
    'if (frame == 1 && (x == 0 || x == w - 1 || y == 0 || y == h - 1)) return 1;',
    'int classRow = faceH >= 6 ? faceH - 2 : faceH - 1;',
    'int low = faceH >= 6 ? 1 : 0, high = faceH >= 5 ? classRow - 2 : faceH - 1;',
    'if (beside) return (digit >= 5 ? row == rows - 1 : digit >= 2 ? row == 0 : false) ? 1 : 0;',
    'return (digit % 3 == 1 && row == 0) || (digit % 3 == 2 && row == rows - 1) ? 0 : 1;',
    'int digit = at <= 1 ? (serial / 1000) % 10 : at <= 3 ? (serial / 100) % 10 : at <= 6 ? (serial / 10) % 10 : serial % 10;',
    'bool beside = at == 1 || at == 3 || at == 5 || at == 7;',
    'if (at >= 0 && at <= 8 && at != 4 && plateDigitInk(digit, fy - low, high - low + 1, beside) == 1) return 3;',
    'if (at == 4 && fy == (low + high) / 2) return 3;',
    'if (faceH >= 5 && fy == classRow && (at == 1 || at == 3 || at == 5 || at == 7)) return 3;',
    'return fy == faceH / 2 && (at == 0 || at == 1 || at == 3 || at == 4) ? 3 : 2;',
  ]) assert.ok(cars.includes(line), line);
});

test('round twenty-two: a braking car\'s wet-road streaks reach farther, and the lamp state reaches them', async () => {
  assert.ok(tailBrake.length > 1 && tailBrake.length <= 1.6 && tailBrake.width >= 1 && tailBrake.width <= 1.4);
  const streaks = await source('game/three/tail-streaks.ts');
  assert.ok(streaks.includes("(car.group.userData.tailLamp as { braking?: boolean } | undefined)?.braking === true"));
  assert.ok(streaks.includes('braking ? this.reach.set(tailBrake.width, 1, tailBrake.length) : this.one'));
});

test('round twenty-two: the clean picture\'s plates carry the pixel plates\' serials', async () => {
  // Two pairs with a hyphen, the serial the pixel-art plate draws for the same slot.
  assert.equal(plateSerialText(0), '13-54');
  assert.equal(plateSerialText(1), '17-24');
  for (let slot = 0; slot < 16; slot++) {
    const text = plateSerialText(slot), serial = PLATE_SERIALS[slot % PLATE_SERIALS.length]!;
    assert.match(text, /^\d\d-\d\d$/);
    assert.equal(Number(text.replace('-', '')), serial);
  }
  const detailed = await source('game/three/asset-car.ts');
  assert.ok(detailed.includes("material.name === 'LicensePlate'"));
});

// ---- Round 22 review fixes (Codex's review of the merged round).

function build(t: { after(fn: () => void): void }) {
  const shared = createSharedUniforms();
  const band = createQuantizeStage(shared); t.after(() => band.stage.dispose());
  const exposure = { value: 1 };
  const linework = createLinework(shared, PIXEL_PALETTE, exposure, { value: 1 });
  const cars = createCars(shared, PIXEL_PALETTE, { movers: createMovers(), exposure, key: linework.carHandoff, band: band.uniforms, glints: linework.glintUniforms });
  t.after(() => { for (const stage of [...linework.stages, ...Object.values(cars.stages)]) stage.dispose(); });
  const draws = new Map<string, THREE.RawShaderMaterial>();
  const frame: PixelArtFrame = {
    renderer: {} as THREE.WebGLRenderer, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), time: 0,
    uniforms: shared, grid: pixelArtGrid(1672, 941), targets: {} as PixelArtFrame['targets'],
    draw(material) { draws.set(material.name, material as THREE.RawShaderMaterial); }, beginImageWrite() { throw Error('unused'); }, endImageWrite() {},
  };
  cars.configure({ ...CAR_DEFAULTS, emitterThreshold: LINEWORK_DEFAULTS.emitterThreshold });
  cars.stages.mask.render(frame); cars.stages.paint.render(frame); cars.renderLinesWithGlints(frame);
  return { cars, draws };
}

test('round twenty-two review: the far roundel is the master artwork\'s own coverage', async t => {
  // The table in the repository is the one the artwork gives (rebuilt here from the PNG).
  const script = new URL('../scripts/build-emblem-mask.mjs', import.meta.url).href;
  const builder = await import(script) as {
    emblemCoverWords(png: PNG, circle: { x: number; y: number; size: number }): Uint32Array;
    emblemCircle(root: URL): { x: number; y: number; size: number };
    emblemWhite(png: PNG, circle: { x: number; y: number; size: number }, u: number, v: number): boolean;
    EMBLEM_COVER_SIZE: number;
  };
  const root = new URL('../', import.meta.url);
  const png = PNG.sync.read(await readFile(new URL('public/assets/branding/sora-emblem-source.png', root)));
  const circle = builder.emblemCircle(root);
  assert.equal(builder.EMBLEM_COVER_SIZE, EMBLEM_COVER_SIZE);
  assert.deepEqual(Array.from(builder.emblemCoverWords(png, circle)), EMBLEM_COVER_WORDS.map(word => word >>> 0));
  assert.equal(EMBLEM_COVER_WORDS.length, EMBLEM_COVER_SIZE * EMBLEM_COVER_SIZE / 4);

  // Against the artwork's true area over a far cell (40 x 40 points of the PNG; white beyond the circle's square).
  const white = (x: number, y: number) => x < 0 || y < 0 || x >= 1 || y >= 1 || builder.emblemWhite(png, circle, x, y);
  const tone = (cover: number) => cover > .6 ? 2 : cover > .28 ? 1 : 0;
  let seed = 20261201;
  const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  let cells = 0, tableWrong = 0, outlineWrong = 0, error = 0;
  for (let trial = 0; trial < 1500; trial++) {
    // Half a cell in master units, as far cars' roundels have them (cars.ts: EMBLEM_HINT_LIMIT .. EMBLEM_FAR_LIMIT down the roof).
    const hx = .02 + .06 * random(), hy = EMBLEM_HINT_LIMIT + (EMBLEM_FAR_LIMIT - EMBLEM_HINT_LIMIT) * random();
    const cx = .1 + .8 * random(), cy = .1 + .8 * random();
    if (Math.hypot(cx - .5, cy - .5) > .5) continue;
    let fine = 0;
    for (let b = 0; b < 40; b++) for (let a = 0; a < 40; a++) if (white(cx + ((a + .5) / 20 - 1) * hx, cy + ((b + .5) / 20 - 1) * hy)) fine++;
    const truth = fine / 1600, cover = emblemCoverOver(cx, cy, hx, hy);
    // The first version: 3 x 4 point samples of the fitted outline (white beyond the disc).
    let outline = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) {
      const x = cx + ((i + .5) / 1.5 - 1) * hx, y = cy + ((j + .5) / 2 - 1) * hy;
      if (Math.hypot(x - .5, y - .5) > .5 || emblemMarkAt(x, y)) outline++;
    }
    cells++; error += Math.abs(cover - truth);
    if (tone(cover) !== tone(truth)) tableWrong++;
    if (tone(outline / 12) !== tone(truth)) outlineWrong++;
  }
  assert.ok(cells > 1000);
  // The table's integral is the artwork's area to within a hundredth on average, and lands on the artwork's tone in
  // 97% of cells or more; twelve point samples of the outline missed the tone in a sixth of them or more.
  assert.ok(error / cells < .012, `mean coverage error ${error / cells}`);
  assert.ok(tableWrong / cells < .03, `${tableWrong} of ${cells} cells off the artwork's tone`);
  assert.ok(outlineWrong / cells > .15, `${outlineWrong} of ${cells}`);
  // A cell wholly on the disc's red is 0; wholly beyond the circle, white; half across a bar's edge, half.
  assert.ok(emblemCoverOver(.5, .15, .02, .02) < .01);
  assert.ok(Math.abs(emblemCoverOver(1.4, .5, .1, .1) - 1) < 1e-9);
  assert.ok(Math.abs(emblemCoverOver(.5, .25, .05, .03) - .5) < .06);

  // The shader integrates the same table: the same words, and the far path calls the integral (the first sampler
  // stays behind carFarParts 0.5 for a before | after).
  const { draws } = build(t);
  const glsl = draws.get('SORA pixel-art car lines and glints')!.fragmentShader;
  assert.ok(glsl.includes(`const uint EMBLEM_COVER_WORDS[${EMBLEM_COVER_WORDS.length}] = uint[${EMBLEM_COVER_WORDS.length}](${EMBLEM_COVER_WORDS.map(word => `${word >>> 0}u`).join(', ')});`));
  assert.ok(glsl.includes('if (sampled && carPartScene.w > .75) {\n    cover = emblemCover(.5 + q * (.5 / disc), h * (.5 / disc));'));
  assert.ok(glsl.includes('if (x < 0 || y < 0 || x >= EMBLEM_COVER || y >= EMBLEM_COVER) return 1.;'));

  // The near emblem keeps the fitted outline: it is within 0.2% of the artwork point for point (a table this size is
  // ten times farther), and its strokes are moved to whole cells, which no table can do.
  let inside = 0, wrong = 0;
  for (let j = 0; j < 400; j++) for (let i = 0; i < 400; i++) {
    const x = (i + .5) / 400, y = (j + .5) / 400;
    if (Math.hypot(x - .5, y - .5) > .49) continue;
    inside++;
    if (emblemMarkAt(x, y) !== builder.emblemWhite(png, circle, x, y)) wrong++;
  }
  assert.ok(wrong / inside < .002, `${wrong} of ${inside}`);
});

test('round twenty-two review: glazing over another car is recorded, tinted and drawn as glass', async t => {
  assert.equal(CAR_DEFAULTS.carGlassOver, 1);
  const { cars, draws } = build(t);
  const mask = draws.get('SORA pixel-art car mask')!, paint = draws.get('SORA pixel-art car paint')!.fragmentShader;
  const lines = draws.get('SORA pixel-art car lines and glints')!.fragmentShader;
  assert.equal(mask.uniforms.carGlassOver!.value, 1);
  cars.configure({ ...CAR_DEFAULTS, carGlassOver: 0, emitterThreshold: LINEWORK_DEFAULTS.emitterThreshold });
  assert.equal(mask.uniforms.carGlassOver!.value, 0);
  // Off, the mask's alpha is 1 everywhere it was (no slot is 255, so nothing downstream reads it as glazing).
  const maskGlsl = mask.fragmentShader;
  assert.ok(maskGlsl.includes('float over = carGlassOver > .5 ? float(glassCar(cell, data, id)) / 255. : 1.;'));
  assert.ok(maskGlsl.includes('outCar = vec4(float(candidate) / 255., 2. / 255., 3. / 255., carGlassOver > .5 ? 0. : 1.);'));
  // A cell's own car is never its own glazing.
  assert.ok(maskGlsl.includes('if (moverMax[i].w < .5 || i + 1 == own) continue;'));
  // From the driver's seat the source box starts at zero. A mirror and
  // pillar enclosing a patch of road must not turn that patch into glass.
  assert.ok(maskGlsl.includes('if (enter > 0. && enter < distance - .05 && enter < nearest)'));
  for (const glsl of [paint, lines]) {
    assert.ok(glsl.includes(`return over <= ${MAX_MOVERS} ? over : 0;`));
  }
  // The tint reaches a car seen through a nearer car's glazing, not only the scene beyond both panes.
  assert.ok(paint.includes('if (carGlassTint > 0. && (artCarKind(cell) == 2 || carGlassOverAt(cell) > 0) && !emitterAt(cell)) {'));
  // Behind glass, the car draws none of its own lines, lamps or plate; the pane in front draws its detail.
  assert.ok(lines.includes('if (through > 0) {\n    carOwnLight = carParts.w > 0.;\n    if (!emitterAt(cell)) drawRearGlass(cell, through, data, current, prior);\n    return;\n  }'));
  assert.ok(lines.includes('if (otherId == id || carGlassOverAt(other) == id) continue;'));
  // A broad glare in the pane is glass; a lamp of a few cells keeps its light.
  assert.ok(lines.includes('return n >= 7;') && lines.includes('(!emitter || (artCarKind(cell) == 1 && carGlassOwns(cell) && broadGlare(cell, id)))'));
  const source = await readFile(new URL('../src/game/three/pixel-art/glsl.ts', import.meta.url), 'utf8');
  // Nothing else reads the mask's alpha.
  assert.ok(!/texelFetch\(cars[^)]*\)[^;]*\.a\b/.test(source));
});

test('round twenty-two review: a neutral colour never reaches atan(0, 0)', t => {
  const { draws } = build(t);
  const paint = draws.get('SORA pixel-art car paint')!.fragmentShader, lines = draws.get('SORA pixel-art car lines and glints')!.fragmentShader;
  // Glass seen through: a neutral stays neutral (its hue is undefined, and a product with zero keeps a NaN).
  assert.ok(paint.includes('if (chroma < 1e-5) { outGraded = vec4(glassL, source.yz, 0.); return; }'));
  // The cabin's glass and the red test.
  assert.ok(paint.includes('hue = length(source.yz) > 1e-5 ? atan(source.z, source.y) : radians(285.);'));
  assert.ok(paint.includes('if (chroma < 1e-5) return 0.;'));
  assert.ok(lines.includes('hue = chroma > 1e-5 ? degrees(atan(lab.z, lab.y)) : 0.;'));
  // Every atan over a colour's a, b in the car programs is behind a chroma test in its own statement or the lines before it.
  for (const glsl of [paint, lines]) {
    const text = glsl.split('\n');
    text.forEach((line, k) => {
      if (!/atan\((?:lab|source|paint|livery)\.z/.test(line)) return;
      const before = text.slice(Math.max(0, k - 6), k + 1).join('\n');
      assert.ok(/chroma\s*(?:<|>)|length\((?:lab|source)\.yz\)\s*>|liveryChroma > \.05|red > 0\.|lit = smoothstep/.test(before), line.trim());
    });
  }
});
