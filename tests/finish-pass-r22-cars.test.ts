import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { CAR_DEFAULTS, EMBLEM_FAR_LIMIT, EMBLEM_HINT_LIMIT, PLATE_SERIALS, createCars, plateCompactAt } from '../src/game/three/pixel-art/cars';
import { createLinework, LINEWORK_DEFAULTS } from '../src/game/three/pixel-art/linework';
import { pixelArtGrid } from '../src/game/three/pixel-art/grid';
import { PIXEL_PALETTE } from '../src/game/three/pixel-art/palette';
import { createQuantizeStage, createSharedUniforms, type PixelArtFrame } from '../src/game/three/pixel-art/stages';
import { createMovers } from '../src/game/three/pixel-art/surfaces';
import { tailBrake } from '../src/game/three/tail-streaks';
import { plateSerialText } from '../src/game/three/car-plates';

const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');

const R21 = { carFarParts: 0, carBrakeLamps: 0, carPanelShade: 0, carGlassTint: 0, carPlateShade: 0 };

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
  assert.ok(glsl.includes('if (carPartScene.w > .5 ? cells.x < 2.5 || cells.y < 1.2 : cells.x < 5. || cells.y < 2.5) return plain;'));
  assert.ok(glsl.includes('(far < .5 || carPartScene.w > .5)') && glsl.includes('(far <= 0. || carPartScene.w > .5)'));
  assert.ok(glsl.includes('int compact = carPartScene.w > .5 && carPartScene.z > .5 && carExact > .5 && heldPalest > 0. ? plateCompact(cell, rect, PLATE_SERIALS[id - 1]) : 0;'));
  assert.ok(glsl.includes('bool farBulb = carPartScene.w > .5 && carParts.x > 0. && carExact > .5;'));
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
  assert.ok(paintGlsl.includes('if (carPanelShade > 0.) {') && paintGlsl.includes('if (carGlassTint > 0. && artCarKind(cell) == 2 && !emitterAt(cell)) {'));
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
