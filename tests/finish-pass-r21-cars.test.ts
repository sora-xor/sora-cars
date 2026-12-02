import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { PNG } from 'pngjs';
import * as THREE from 'three';
import {
  CAR_DEFAULTS, CAR_STREET_LAMPS, EMBLEM_HINT_LIMIT, EMBLEM_MARK, EMBLEM_ROWS, EMBLEM_TALLEST, PLATE_DIGITS, PLATE_SERIALS,
  createCars, emblemMarkAt, measureCarParts,
} from '../src/game/three/pixel-art/cars';
import { createLinework, LINEWORK_DEFAULTS } from '../src/game/three/pixel-art/linework';
import { pixelArtGrid } from '../src/game/three/pixel-art/grid';
import { PIXEL_PALETTE } from '../src/game/three/pixel-art/palette';
import { createQuantizeStage, createSharedUniforms, type PixelArtFrame } from '../src/game/three/pixel-art/stages';
import { createMovers, MAX_MOVERS } from '../src/game/three/pixel-art/surfaces';
import { EMBLEM_CIRCLE } from '../src/game/three/sora-emblem';

const OFF = { carLampRelief: 0, carLampHalo: 0, carRearGlassDetail: 0, carEmblemCrisp: 0, carPlateSerial: 0 };

function build(t: { after(fn: () => void): void }) {
  const shared = createSharedUniforms();
  const band = createQuantizeStage(shared); t.after(() => band.stage.dispose());
  const exposure = { value: 1 };
  const linework = createLinework(shared, PIXEL_PALETTE, exposure, { value: 1 });
  const movers = createMovers();
  const cars = createCars(shared, PIXEL_PALETTE, { movers, exposure, key: linework.carHandoff, band: band.uniforms, glints: linework.glintUniforms });
  t.after(() => { for (const stage of [...linework.stages, ...Object.values(cars.stages)]) stage.dispose(); });
  const draws = new Map<string, THREE.RawShaderMaterial>();
  const frame: PixelArtFrame = {
    renderer: {} as THREE.WebGLRenderer, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), time: 0,
    uniforms: shared, grid: pixelArtGrid(1672, 941), targets: {} as PixelArtFrame['targets'],
    draw(material) { draws.set(material.name, material as THREE.RawShaderMaterial); }, beginImageWrite() { throw Error('unused'); }, endImageWrite() {},
  };
  const render = () => { cars.stages.mask.render(frame); cars.stages.paint.render(frame); cars.stages.lines.render(frame); cars.renderLinesWithGlints(frame); };
  return { cars, movers, draws, frame, render, shared };
}

test('round twenty-one: the car parts are on by default and each switches off to the frame before', t => {
  for (const key of ['carLampRelief', 'carLampHalo', 'carRearGlassDetail', 'carEmblemCrisp', 'carEmblemTall', 'carPlateSerial'] as const) {
    assert.ok(Number.isFinite(CAR_DEFAULTS[key]) && CAR_DEFAULTS[key] > 0, key);
  }
  assert.ok(CAR_DEFAULTS.carLampRelief <= 1 && CAR_DEFAULTS.carRearGlassDetail <= 1);
  const { cars, draws, render } = build(t);
  cars.configure({ ...CAR_DEFAULTS, ...OFF, emitterThreshold: LINEWORK_DEFAULTS.emitterThreshold });
  cars.setWetness(1, 1); cars.setNight(1);
  render();
  const lines = draws.get('SORA pixel-art car lines and glints')!, paint = draws.get('SORA pixel-art car paint')!;
  // Off: every part's weight is zero (the shader's branches then leave the earlier colours untouched) and the cabin keeps its flat remap.
  assert.deepEqual((lines.uniforms.carParts!.value as THREE.Vector4).toArray(), [0, 0, 0, 0]);
  assert.equal((lines.uniforms.carPartScene!.value as THREE.Vector4).z, 0);
  assert.equal(paint.uniforms.carGlassDepth!.value, 0);
  cars.configure({ ...CAR_DEFAULTS, emitterThreshold: LINEWORK_DEFAULTS.emitterThreshold });
  assert.deepEqual((lines.uniforms.carParts!.value as THREE.Vector4).toArray(),
    [CAR_DEFAULTS.carLampRelief, CAR_DEFAULTS.carRearGlassDetail, 1, CAR_DEFAULTS.carLampHalo]);
  assert.equal(paint.uniforms.carGlassDepth!.value, CAR_DEFAULTS.carRearGlassDetail);
  // Rain and night are clamped; a damp road (0.85, the street routes' night) wets the glass as it does the paint.
  const scene = lines.uniforms.carPartScene!.value as THREE.Vector4;
  cars.setWetness(0.85, 0); cars.setNight(7);
  assert.equal(scene.x, 1); assert.equal(scene.y, 1); assert.equal(scene.z, 1);
  cars.setWetness(0.2, 0); cars.setNight(Number.NaN);
  assert.equal(scene.x, 0); assert.equal(scene.y, 0);
  cars.setWetness(0.2, 0.5);
  assert.equal(scene.x, 0.5);
});

test('round twenty-one: the car programs stay inside the guaranteed uniform budget and use no reserved words', t => {
  const { cars, draws, render } = build(t);
  cars.configure({ ...CAR_DEFAULTS, emitterThreshold: LINEWORK_DEFAULTS.emitterThreshold });
  render();
  const size: Record<string, number> = { float: 1, int: 1, bool: 1, uint: 1, vec2: 1, vec3: 1, vec4: 1, ivec2: 1, ivec3: 1, ivec4: 1, mat2: 2, mat3: 3, mat4: 4 };
  for (const name of ['SORA pixel-art car lines', 'SORA pixel-art car lines and glints', 'SORA pixel-art car paint']) {
    const source = draws.get(name)!.fragmentShader.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    const consts = new Map<string, number>();
    for (const m of source.matchAll(/const\s+int\s+(\w+)\s*=\s*(\d+)\s*;/g)) consts.set(m[1]!, Number(m[2]));
    let vectors = 0;
    for (const m of source.matchAll(/uniform\s+(?:(?:lowp|mediump|highp)\s+)?(\w+)\s+([^;]+);/g)) {
      if (!(m[1]! in size)) continue;
      for (const declarator of m[2]!.split(',')) {
        const array = /\[\s*([^\]]+)\s*\]/.exec(declarator);
        const count = array ? Number(Function(`return (${array[1]!.replace(/\b[A-Za-z_]\w*\b/g, id => String(consts.get(id) ?? NaN))})`)()) : 1;
        assert.ok(Number.isFinite(count), `${name}: ${declarator}`);
        vectors += size[m[1]!]! * count;
      }
    }
    // WebGL 2 guarantees 224 fragment uniform vectors (a conservative count: every declared uniform).
    assert.ok(vectors <= 224, `${name}: ${vectors} uniform vectors`);
    // GLSL ES 3.00 reserves these; a browser refuses the program (they compiled as TypeScript strings).
    for (const word of ['half', 'flat', 'fixed', 'input', 'output', 'sample', 'filter', 'common', 'partition', 'active']) {
      assert.ok(!new RegExp(`\\b(?:float|int|bool|vec[234]|ivec[234])\\s+${word}\\b`).test(source), `${name} declares ${word}`);
    }
  }
});

test("round twenty-one: the drawn emblem is the master's own geometry", async () => {
  const png = PNG.sync.read(await readFile(new URL('../public/assets/branding/sora-emblem-source.png', import.meta.url)));
  const white = (x: number, y: number) => {
    const i = (Math.round(EMBLEM_CIRCLE.y + y * EMBLEM_CIRCLE.size) * png.width + Math.round(EMBLEM_CIRCLE.x + x * EMBLEM_CIRCLE.size)) * 4;
    return png.data[i]! > 170 && png.data[i + 1]! > 170 && png.data[i + 2]! > 170;
  };
  let inside = 0, wrong = 0, marked = 0;
  for (let j = 0; j < 400; j++) for (let i = 0; i < 400; i++) {
    const x = (i + .5) / 400, y = (j + .5) / 400;
    // Inside the red disc, clear of its antialiased rim.
    if (Math.hypot(x - .5, y - .5) > .49) continue;
    inside++;
    const mark = emblemMarkAt(x, y);
    if (mark) marked++;
    if (mark !== white(x, y)) wrong++;
  }
  // Two equal bars, the connector between them and two straight legs: under half a percent of the disc differs (edge pixels).
  assert.ok(wrong / inside < .005, `${wrong} of ${inside} points differ from the artwork`);
  assert.ok(marked / inside > .15 && marked / inside < .35);
  // The connector never rises above the top bar; the legs reach the rim.
  assert.equal(emblemMarkAt(.5, EMBLEM_MARK.topBar[0] - .02), false);
  assert.equal(emblemMarkAt(.5, (EMBLEM_MARK.topBar[1] + EMBLEM_MARK.bottomBar[0]) / 2), true);
  assert.equal(emblemMarkAt(.3, (EMBLEM_MARK.topBar[1] + EMBLEM_MARK.bottomBar[0]) / 2), false);
  assert.equal(emblemMarkAt(.5 - .0415 - .67 * (.9 - EMBLEM_MARK.bottomBar[1]) + .02, .9), true);
  assert.equal(emblemMarkAt(.5, .9), false);
});

test('round twenty-one: on a few rows every stroke of the emblem is exactly one cell', () => {
  // The chase camera gives the roof's disc about six rows (EMBLEM_ROWS): half a cell is 1/12 of the disc.
  assert.equal(EMBLEM_ROWS, 6);
  assert.ok(EMBLEM_TALLEST > 1 && EMBLEM_TALLEST <= 1.5 && EMBLEM_HINT_LIMIT > 1 / 12);
  for (const rows of [6, 7, 8, 10]) {
    const hy = .5 / rows, hx = .5 / 40;
    for (let phase = 0; phase < 10; phase++) {
      // Row centres down a column through the bars (x 0.3) and through the centre (x 0.5), at any sub-cell phase.
      const ys = Array.from({ length: rows + 1 }, (_, k) => (k + phase / 10) * 2 * hy).filter(y => y < 1);
      const bars = ys.map(y => emblemMarkAt(.3, y, hx, hy)), centre = ys.map(y => emblemMarkAt(.5, y, hx, hy));
      const text = bars.map(on => on ? '#' : '.').join('');
      // A row of disc above the top bar, then bar, gap, bar: each bar and the gap exactly one row.
      const first = bars.indexOf(true);
      assert.ok(first >= 1, `${rows} rows, phase ${phase}: ${text} has no disc above the top bar`);
      assert.ok(text.slice(first).startsWith('#.#'), `${rows} rows, phase ${phase}: ${text}`);
      // The connector joins the bars and never stands above the top one.
      assert.equal(centre[first + 1], true);
      for (let k = 0; k < first; k++) assert.equal(centre[k], false);
      // Under the lower bar the legs part: a row is left for them, the centre is disc again there, and a leg shows beside it.
      const below = ys.slice(first + 3);
      assert.ok(below.length >= 1, `${rows} rows, phase ${phase}: no row for the legs`);
      assert.equal(emblemMarkAt(.5, below.at(-1)!, hx, hy), false);
      assert.ok(below.some(y => Array.from({ length: 40 }, (_, i) => (i + .5) / 40).some(x => x < .5 && emblemMarkAt(x, y, hx, hy))));
    }
  }
  // At the master's own size nothing moves.
  for (let j = 0; j < 100; j++) for (let i = 0; i < 100; i++) {
    assert.equal(emblemMarkAt((i + .5) / 100, (j + .5) / 100, .002, .002), emblemMarkAt((i + .5) / 100, (j + .5) / 100));
  }
});

test('round twenty-one: lens, rear glass and roof emblem are measured from the model', () => {
  const car = new THREE.Group();
  const named = (name: string) => new THREE.MeshStandardMaterial({ name });
  const quad = (points: number[][], material: THREE.Material, uv?: number[][]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    if (uv) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv.flat(), 2));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const mesh = new THREE.Mesh(geometry, material); car.add(mesh);
    return mesh;
  };
  // The car's front is +z. A rear screen from (y 1.2, z -1) down to (y 0.9, z -1.7), narrower at the top; the outer face
  // looks back and up. The instrument glass faces the same way at the front of the cabin, and a side window does not.
  quad([[-0.5, 1.2, -1], [0.5, 1.2, -1], [0.7, 0.9, -1.7], [-0.7, 0.9, -1.7]], named('Windows'));
  quad([[-0.1, 0.95, 0.5], [0.1, 0.95, 0.5], [0.1, 0.85, 0.45], [-0.1, 0.85, 0.45]], named('Windows'));
  quad([[0.74, 1.1, -0.9], [0.74, 1.1, 0.5], [0.74, 0.8, 0.5], [0.74, 0.8, -0.9]], named('Windows'));
  // Lenses either side of the plate, and a headlamp cover at the front that is no rear lens.
  for (const side of [-1, 1]) quad([[side * 0.3, 0.62, -2], [side * 0.72, 0.62, -2], [side * 0.72, 0.74, -2], [side * 0.3, 0.74, -2]], named('LampCovers'));
  quad([[0.3, 0.62, 2], [0.6, 0.62, 2], [0.6, 0.74, 2], [0.3, 0.74, 2]], named('LampCovers'));
  // The roof's roundel: 0.8 m across, centred at z -0.4, its top (v 1) toward the car's front; a ring of 0.3.
  const roundel = new THREE.Texture(); roundel.name = 'SORA emblem roundel'; roundel.userData.ring = 0.3;
  const emblem = new THREE.MeshStandardMaterial({ map: roundel });
  // (Two halves, so the patch has vertices on the car's centre line: the roof's profile.)
  quad([[0.4, 1.26, -0.8], [0, 1.26, -0.8], [0, 1.25, 0], [0.4, 1.25, 0]], emblem, [[0, 0], [.5, 0], [.5, 1], [0, 1]]);
  quad([[0, 1.26, -0.8], [-0.4, 1.26, -0.8], [-0.4, 1.25, 0], [0, 1.25, 0]], emblem, [[.5, 0], [1, 0], [1, 1], [.5, 1]]);
  quad([[0.25, 0.84, 1.05], [-0.25, 0.84, 1.05], [-0.25, 0.84, 1.55], [0.25, 0.84, 1.55]], emblem, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  car.position.set(3, 0.2, -5); car.rotation.y = 0.7; car.updateMatrixWorld(true);
  const tail = new THREE.Box3(new THREE.Vector3(-0.73, 0.61, -2.02), new THREE.Vector3(0.73, 0.745, -1.89));
  const cabin = new THREE.Box3(new THREE.Vector3(-0.74, 0.5, -1.7), new THREE.Vector3(0.74, 1.2, 0.8));
  const parts = measureCarParts(car, tail, cabin);
  const near = (a: number, b: number, eps = 1e-3) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);
  assert.ok(parts.lens);
  near(parts.lens.inner, 0.3); near(parts.lens.outer, 0.72); near(parts.lens.bottom, 0.62); near(parts.lens.top, 0.74);
  assert.ok(parts.glass);
  const slope = new THREE.Vector3(0, -0.3, -0.7).normalize();
  near(parts.glass.slope.x, 0); near(parts.glass.slope.y, slope.y); near(parts.glass.slope.z, slope.z);
  near(parts.glass.top.x, 0); near(parts.glass.top.y, 1.2); near(parts.glass.top.z, -1);
  near(parts.glass.length, Math.hypot(0.3, 0.7)); near(parts.glass.halfTop, 0.5); near(parts.glass.halfBottom, 0.7);
  assert.ok(parts.emblem);
  // Master coordinates (y down): the roundel's centre is the circle's centre; the circle is 0.7 of the roundel.
  const at = (x: number, z: number) => [parts.emblem!.u[0] * x + parts.emblem!.u[1] * z + parts.emblem!.u[2], parts.emblem!.v[0] * x + parts.emblem!.v[1] * z + parts.emblem!.v[2]];
  near(at(0, -0.4)[0]!, 0.5); near(at(0, -0.4)[1]!, 0.5);
  near(parts.emblem.rim, 0.5 / 0.7);
  // The roundel's rim toward the car's front is the master's top; toward the rear, its bottom (upright from behind).
  near(at(0, 0)[1]!, 0.5 - parts.emblem.rim); near(at(0, -0.8)[1]!, 0.5 + parts.emblem.rim);
  near(at(-0.4, -0.4)[0]!, 0.5 + parts.emblem.rim);
  assert.ok(parts.emblem.floor < 1.25 && parts.emblem.floor > 1.1 && parts.emblem.profile.length >= 4);
  // No tail frame and no glazing: nothing is guessed.
  const bare = new THREE.Group(); bare.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), named('Primary'))); bare.updateMatrixWorld(true);
  assert.deepEqual(measureCarParts(bare, null), { lens: null, glass: null, emblem: null });
});

test('round twenty-one: plates carry four-digit serials in two pairs, one per car', () => {
  assert.equal(PLATE_SERIALS.length, MAX_MOVERS);
  assert.equal(new Set(PLATE_SERIALS).size, PLATE_SERIALS.length);
  for (const serial of PLATE_SERIALS) assert.ok(Number.isInteger(serial) && serial >= 1000 && serial <= 9999, String(serial));
  // The first two are the Kanda repaint's (13-54 and 17-24).
  assert.deepEqual(PLATE_SERIALS.slice(0, 2), [1354, 1724]);
  assert.equal(PLATE_DIGITS.length, 10);
  assert.equal(new Set(PLATE_DIGITS).size, 10);
  for (const bits of PLATE_DIGITS) assert.ok(bits > 0 && bits < 2 ** 15);
  assert.ok(CAR_STREET_LAMPS >= 4 && CAR_STREET_LAMPS <= 16);
});

test('round twenty-one: the car models publish their rear lamp state for the lamp drawing', async () => {
  const source = (file: string) => readFile(new URL(`../src/${file}`, import.meta.url), 'utf8');
  const [detailed, period, pass, cars] = await Promise.all([source('game/three/asset-car.ts'), source('game/three/period-cars/model.ts'),
    source('game/three/pixel-art/pass.ts'), source('game/three/pixel-art/cars.ts')]);
  for (const model of [detailed, period]) {
    assert.ok(model.includes('group.userData.tailLamp = tailLamp;') && model.includes('tailLamp.braking = braking;'));
  }
  // The pass hands the wetness, the night level and the ground stage's lamp heads to the car stage.
  assert.ok(pass.includes('cars.setWetness(wetness, rain);') && pass.includes('cars.setNight(next);') && pass.includes('lampHeads: surfaces.lampHeads'));
  // A bulb behind a red lens is never white, and the bloom leaves lamps and plates alone.
  assert.ok(cars.includes('if (carParts.w > 0. && !carOwnLight && artCarId(cell) > 0)'));
});
