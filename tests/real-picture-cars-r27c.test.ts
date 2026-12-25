import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import type { PixelArtStage } from '../src/game/three/pixel-art/pass';

/** A renderer that draws nothing and records each scene it is asked to render (as tests/real-picture-cars.test.ts). */
function stubRenderer(scenes: THREE.Object3D[]): THREE.WebGLRenderer {
  const noop = () => {};
  const shadowMap = { autoUpdate: true, needsUpdate: false, enabled: true };
  return {
    capabilities: { maxSamples: 4 }, xr: { enabled: false }, toneMappingExposure: 1, toneMapping: THREE.NeutralToneMapping, shadowMap,
    getRenderTarget: () => null, setRenderTarget: noop, getDrawingBufferSize: (size: THREE.Vector2) => size.set(1280, 720),
    getPixelRatio: () => 1, setDrawingBufferSize: noop, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0,
    getScissorTest: () => false, setScissorTest: noop, getViewport: noop, setViewport: noop, getScissor: noop, setScissor: noop,
    getClearAlpha: () => 0, getClearColor: noop, setClearColor: noop, clear: noop, async compileAsync() {},
    render(scene: THREE.Object3D) { scenes.push(scene); }, domElement: undefined,
  } as unknown as THREE.WebGLRenderer;
}

function car(z: number): THREE.Group {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.3, 4.2).translate(0, .65, 0), new THREE.MeshStandardMaterial()));
  group.position.set(0, 0, z);
  return group;
}

test('direct HDR skips glass-over on opaque cells and restores the configured mask for painted frames', async t => {
  const { createPixelArtPass } = await import('../src/game/three/pixel-art/pass');
  const { pixelArtGrid } = await import('../src/game/three/pixel-art/grid');
  const renderer = stubRenderer([]), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const direct = { name: 'carExport', enabled: true, setSize() {}, render() {}, dispose() {} };
  let linear = false, interrupt = false;
  const pass = createPixelArtPass(renderer, { grid: pixelArtGrid, linearExport: () => linear ? direct : null });
  t.after(() => pass.dispose());
  pass.insertStage(direct, pass.stageNames().at(-1)!);
  const masks: number[] = [];
  renderer.render = object => {
    const material = (object as THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>).material;
    if (material?.name !== 'SORA pixel-art car mask') return;
    masks.push(material.uniforms.carGlassOver!.value);
    assert.match(material.fragmentShader, /int candidate = glassCar\(cell, data, 0\);/, 'unowned window cells keep their glass search');
    if (interrupt) throw new Error('interrupted mask');
  };
  const draw = (useLinear: boolean) => {
    linear = useLinear;
    pass.render(scene, camera, 1280, 720, masks.length);
  };
  draw(false);
  draw(true);
  interrupt = true;
  assert.throws(() => draw(true), /interrupted mask/);
  interrupt = false;
  draw(false);
  pass.configure({ carGlassOver: 0 });
  draw(true);
  draw(false);
  assert.deepEqual(masks, [1, 0, 0, 1, 0, 0]);
});

test('car mask boxes enclose padded corners through turns and fall back at the camera plane', async t => {
  const { createPixelArtPass } = await import('../src/game/three/pixel-art/pass');
  const { carLayerGrid } = await import('../src/game/three/real/car-layer');
  const renderer = stubRenderer([]), scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(64, 16 / 9, .1, 1600);
  camera.setViewOffset(1440, 810, 17, 3, 1440, 810);
  const direct = { name: 'carExport', enabled: true, setSize() {}, render() {}, dispose() {} };
  const pass = createPixelArtPass(renderer, {
    grid: (w, h) => carLayerGrid(w, h, h, 1), linearExport: () => direct,
  });
  t.after(() => pass.dispose());
  pass.insertStage(direct, pass.stageNames().at(-1)!);
  pass.configure({ sceneSamples: 0, carPadMetres: .35 });
  const moving = car(-14), crossing = car(-1);
  scene.add(moving, crossing);
  pass.setMovers([moving, crossing]);
  let checked = 0;
  renderer.render = object => {
    const m = (object as THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>).material;
    if (!['SORA pixel-art car ids', 'SORA pixel-art car mask'].includes(m?.name)) return;
    assert.equal(m.defines.CAR_MASK_BOUNDS, 1);
    const { artSize, carMaskBounds, moverMin, moverMax } = m.uniforms;
    const size = artSize!.value as THREE.Vector2;
    const [box, full] = carMaskBounds!.value as THREE.Vector4[];
    assert.deepEqual(full!.toArray(), [0, 0, size.x, size.y]);
    assert.ok(box!.z - box!.x < size.x / 2);
    const lo = moverMin!.value[0], hi = moverMax!.value[0];
    for (const x of [lo.x - .35, hi.x + .35]) for (const y of [lo.y, hi.y + .35]) for (const z of [lo.z - .35, hi.z + .35]) {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(moving.matrixWorld).project(camera);
      const u = (p.x + 1) * size.x / 2, v = (p.y + 1) * size.y / 2;
      assert.ok(box!.x <= u && u <= box!.z && box!.y <= v && v <= box!.w);
    }
    checked++;
  };
  for (let i = -3; i <= 3; i++) {
    moving.rotation.set(.05, i * .44, -.12);
    moving.position.x = i * 4;
    scene.updateMatrixWorld();
    pass.render(scene, camera, 1440, 810, i + 3);
  }
  assert.equal(checked, 14);
});

test('direct HDR resolves single-sample depth on the ID tiles and preflights the ordinary resolve', async t => {
  const { createPixelArtPass } = await import('../src/game/three/pixel-art/pass');
  const { carLayerGrid } = await import('../src/game/three/real/car-layer');
  const renderer = stubRenderer([]), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const cells = { quads: new Float32Array([0, 0, 16, 16, 48, 16, 64, 32]), count: 2, bounds: new THREE.Vector4(0, 0, 64, 32) };
  let side = 1, linear = true, fail = false, single = false;
  let active: THREE.Texture[] = [], idsDepth: THREE.Texture | undefined, ordinary: THREE.Texture | undefined;
  const direct: PixelArtStage = {
    name: 'carExport', enabled: true, setSize() {}, dispose() {},
    render(frame) {
      assert.equal(frame.uniforms.resolvedData.value, single ? idsDepth : ordinary);
      assert.equal(frame.uniforms.artSignedDepth.value, single);
      if (fail) throw new Error('interrupted export');
    },
  };
  const pass = createPixelArtPass(renderer, {
    grid: (w, h) => carLayerGrid(w, h, h, side), cells: () => cells, linearExport: () => linear ? direct : null,
  });
  t.after(() => pass.dispose());
  pass.insertStage(direct, pass.stageNames().at(-1)!);
  pass.configure({ sceneSamples: 0 });
  const calls: string[] = [];
  renderer.setRenderTarget = target => { active = (target?.textures ?? []) as THREE.Texture[]; };
  renderer.readRenderTargetPixels = () => {};
  let preparing = true;
  const record = (object: THREE.Object3D) => {
    const mesh = object as THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
    const m = mesh.material;
    if (m?.name === 'SORA pixel-art cell resolve') {
      ordinary = active[1];
      calls.push('resolve');
    } else if (m?.name === 'SORA pixel-art car ids') {
      idsDepth = active[1];
      assert.equal(idsDepth?.type, THREE.FloatType);
      assert.equal(idsDepth?.format, THREE.RedFormat);
      assert.equal(active[0]?.format, THREE.RedFormat);
      assert.equal(m.uniforms.resolvedData!.value, ordinary, 'never sample the ID target while writing it');
      assert.ok(m.defines.CAR_DEPTH_OUTPUT);
      assert.match(m.fragmentShader, /float z = artLinearDepth\(raw\);\s*data = vec4\(z, 1\., z, step\(1\., raw\)\);/);
      assert.equal(m.uniforms.artSignedDepth!.value, false);
      const write = m.fragmentShader.indexOf('outData = vec4(data.w >= .5 ? -data.x : data.x,');
      assert.ok(write >= 0 && write < m.fragmentShader.indexOf('if (data.w >= .5) return;'));
      single = m.uniforms.carSingleSample!.value;
      calls.push(single ? 'ids+depth' : 'ids');
    } else if (m?.name === 'SORA pixel-art car mask') {
      assert.equal(m.uniforms.resolvedData!.value, single ? idsDepth : ordinary);
      assert.equal(m.uniforms.artSignedDepth!.value, single);
      calls.push('mask');
    } else return;
    if (!preparing) assert.equal(mesh.geometry.drawRange.count, cells.count * 6);
  };
  renderer.compileAsync = async object => { record(object); return object; };
  renderer.render = record;
  const fallback = ['resolve', 'ids', 'mask'], fused = ['ids+depth', 'mask'];
  await pass.prepare(scene, camera, 64, 32, 0);
  assert.deepEqual(calls, fallback);
  preparing = false;
  const draw = () => { calls.length = 0; pass.render(scene, camera, 64, 32, 1); return calls.slice(); };
  assert.deepEqual(draw(), fused);
  pass.inspectViews(['depth', 'coverage']);
  assert.deepEqual(calls, [...fused, 'resolve'], 'inspection replays the original tiles once');
  cells.count = 0;
  assert.deepEqual(draw(), fused);
  cells.count = 2;
  fail = true;
  assert.throws(draw, /interrupted export/);
  fail = false;
  assert.deepEqual(draw(), fused);
  pass.setDebugView('depth');
  assert.deepEqual(draw(), fallback);
  pass.setDebugView('final');
  pass.configure({ sceneSamples: 4 });
  assert.deepEqual(draw(), fallback);
  pass.configure({ sceneSamples: 0 });
  side = 2;
  assert.deepEqual(draw(), fallback);
  side = 1;
  linear = false;
  assert.deepEqual(draw(), fallback);
  linear = true;
  assert.deepEqual(draw(), fused);
});

test('hair widths use the active car target and restore the scaled world height even after a failed draw', async () => {
  const { createCarLayer, carsOptions } = await import('../src/game/three/real/car-layer');
  const { realThinWire } = await import('../src/game/three/real/thin-wires');
  const renderer = stubRenderer([]), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const racer = car(-4);
  scene.add(racer);
  scene.updateMatrixWorld(true);
  const savedHeight = realThinWire.height.value, savedSamples = carsOptions.supersample;
  const layer = createCarLayer(renderer);
  let targetHeight = 0;
  const draws: number[][] = [];
  renderer.setRenderTarget = target => { targetHeight = target?.height ?? 0; };
  renderer.render = object => {
    if (object.children.includes(racer)) draws.push([targetHeight, realThinWire.height.value]);
  };
  try {
    layer.setMovers([racer]);
    realThinWire.height.value = 486;
    carsOptions.supersample = 1;
    layer.render(scene, camera, 3840, 2160, 0);
    assert.equal(realThinWire.height.value, 486);
    carsOptions.supersample = 2;
    layer.render(scene, camera, 2560, 1441, 1);
    assert.deepEqual(draws, [[720, 720], [1442, 1442]]);
    assert.equal(realThinWire.height.value, 486);
    renderer.render = () => { throw new Error('interrupted draw'); };
    assert.throws(() => layer.render(scene, camera, 1280, 720, 2), /interrupted draw/);
    assert.equal(realThinWire.height.value, 486);
  } finally {
    carsOptions.supersample = savedSamples;
    realThinWire.height.value = savedHeight;
    layer.dispose();
  }
});

test('third pass: parked cars draw in a pass of their own, every race car keeps its slot (all eight racing)', async () => {
  const { createCarLayer, carsOptions } = await import('../src/game/three/real/car-layer');
  const { parkedCars, PARKED_SLOTS } = await import('../src/game/three/real/parked-spots');
  // The second pass is a measurement switch since the fourth pass (`parkedPass` 1); this test is of the pass itself.
  const parkedBefore = carsOptions.parked, passBefore = carsOptions.parkedPass;
  carsOptions.parked = 1; carsOptions.parkedPass = 1;
  const global = globalThis as { window?: unknown };
  const had = 'window' in global, saved = global.window;
  const page: { __soraCarLayer?: { parkedMovers: THREE.Object3D[]; pass: { setMovers: unknown } } } = {};
  global.window = page;
  const scenes: THREE.Object3D[] = [];
  const layer = createCarLayer(stubRenderer(scenes));
  try {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 16 / 9, .1, 2000);
    camera.position.set(0, 2, -8); camera.lookAt(0, 1, 20); camera.updateMatrixWorld(true);
    const racers = Array.from({ length: 8 }, (_, i) => car(4 + i * 6));
    const parked = [car(10), car(30)];
    for (const object of [...racers, ...parked]) scene.add(object);
    parked[0]!.position.x = 6; parked[1]!.position.x = -6;
    scene.updateMatrixWorld(true);
    layer.setMovers(racers);
    parkedCars.objects[0] = parked[0]!; parkedCars.objects[3] = parked[1]!;
    parkedCars.colours[0] = '#e8e4da'; parkedCars.colours[3] = '#34435f';
    parkedCars.version++;
    for (let frame = 0; frame < 4; frame++) layer.render(scene, camera, 1280, 720, frame / 60);
    const inspection = page.__soraCarLayer!;
    // The parked pass's slots hold the parked cars in their registry slots; the race's eight are untouched.
    assert.equal(inspection.parkedMovers[0], parked[0]);
    assert.equal(inspection.parkedMovers[3], parked[1]);
    assert.equal(inspection.parkedMovers.length, PARKED_SLOTS);
    // Each frame draws the parked cars' own scene (both cars, no racer) and the race's (no parked car).
    const parkedScene = scenes.find(s => s.name === 'SORA real parked car layer (own scene)');
    assert.ok(parkedScene, 'the parked pass drew its scene');
    const raceScene = scenes.find(s => s.name === 'SORA real car layer (own scene)');
    assert.ok(raceScene, 'the race pass drew its scene');
    // The world pass draws neither: a racer is never drawn as the smooth model (every one is in its slot).
    const restore = layer.hideForWorld(0);
    for (const object of [...racers, ...parked]) assert.equal(object.visible, false);
    restore();
    for (const object of [...racers, ...parked]) assert.equal(object.visible, true);
  } finally {
    for (let k = 0; k < PARKED_SLOTS; k++) { parkedCars.objects[k] = null; parkedCars.colours[k] = null; }
    parkedCars.version++;
    layer.dispose();
    carsOptions.parked = parkedBefore; carsOptions.parkedPass = passBefore;
    if (had) global.window = saved; else delete global.window;
  }
});

test('fourth pass: parked cars draw in the race pass as its scenery, with no second pass; at night their paint glows', async () => {
  const { createCarLayer, carsOptions, carLayerInputs } = await import('../src/game/three/real/car-layer');
  const { parkedCars, PARKED_SLOTS } = await import('../src/game/three/real/parked-spots');
  const parkedBefore = carsOptions.parked, nightBefore = carLayerInputs.night;
  carsOptions.parked = 1;
  const global = globalThis as { window?: unknown };
  const had = 'window' in global, saved = global.window;
  global.window = {};
  const scenes: THREE.Object3D[] = [];
  // The race pass's scene is emptied after each frame: what it held when drawn.
  let drawn: THREE.Object3D[] = [];
  const renderer = stubRenderer(scenes);
  renderer.render = ((s: THREE.Object3D) => { scenes.push(s); if (s.name === 'SORA real car layer (own scene)') drawn = [...s.children]; }) as never;
  const layer = createCarLayer(renderer);
  const parked = [car(10), car(30)];
  const paint = (parked[0]!.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
  paint.color.set('#e8e4da');
  parkedCars.paints.push(paint);
  try {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 16 / 9, .1, 2000);
    camera.position.set(0, 2, -8); camera.lookAt(0, 1, 20); camera.updateMatrixWorld(true);
    const racers = Array.from({ length: 8 }, (_, i) => car(4 + i * 6));
    for (const object of [...racers, ...parked]) scene.add(object);
    parked[0]!.position.x = 6; parked[1]!.position.x = -6;
    scene.updateMatrixWorld(true);
    layer.setMovers(racers);
    parkedCars.objects[0] = parked[0]!; parkedCars.objects[3] = parked[1]!;
    parkedCars.colours[0] = '#e8e4da'; parkedCars.colours[3] = '#34435f';
    parkedCars.version++;
    carLayerInputs.night = 1;
    for (let frame = 0; frame < 4; frame++) layer.render(scene, camera, 1280, 720, frame / 60);
    // One pass: no second scene is drawn, and the race pass's scene holds both parked cars with the racers.
    assert.equal(scenes.find(s => s.name === 'SORA real parked car layer (own scene)'), undefined, 'no second pass');
    const raceScene = scenes.find(s => s.name === 'SORA real car layer (own scene)');
    assert.ok(raceScene, 'the race pass drew its scene');
    for (const object of [...racers, ...parked]) assert.ok(drawn.includes(object));
    // At night the parked paint gives off a share of its own colour (no car stage lifts it); by day none.
    assert.ok(paint.emissive.r > .1 * paint.color.r && paint.emissive.r < .5 * paint.color.r, `night glow ${paint.emissive.r}`);
    carLayerInputs.night = 0;
    layer.render(scene, camera, 1280, 720, 5 / 60);
    assert.equal(paint.emissive.r, 0);
    // The quality ladder's rung 1 drops them from the race pass too.
    parkedCars.ladder = false;
    layer.render(scene, camera, 1280, 720, 6 / 60);
    for (const object of parked) assert.ok(!drawn.includes(object));
    for (const object of racers) assert.ok(drawn.includes(object));
  } finally {
    parkedCars.ladder = true;
    parkedCars.paints.splice(parkedCars.paints.indexOf(paint), 1);
    for (let k = 0; k < PARKED_SLOTS; k++) { parkedCars.objects[k] = null; parkedCars.colours[k] = null; }
    parkedCars.version++;
    layer.dispose();
    carsOptions.parked = parkedBefore; carLayerInputs.night = nightBefore;
    if (had) global.window = saved; else delete global.window;
  }
});

test('third pass: houses park in their yards, offices on forecourts, shops a scooter by the door, clear of the kerb', async () => {
  const { parkedSpots, FRONT_KEEP, KIND_SIZE } = await import('../src/game/three/real/parked-spots');
  const lot = (id: string, p: number, typology: string, clearance: number, width = 12) => ({
    id, seed: p * 13 + 5, typology, district: 'town', row: 1, side: 1, p, x: 0, z: p, yaw: Math.PI / 2,
    clearance, width, depth: 10, storeys: 2, base: .1, rise: 0, footprint: { x: 0, z: 0, yaw: 0, halfX: 6, halfZ: 5 },
  });
  const lots: ReturnType<typeof lot>[] = [];
  for (let i = 0; i < 200; i++) lots.push(lot(`h${i}`, i * 20, 'house', 5.2), lot(`s${i}`, i * 20 + 5, 'shophouse', 3.5),
    lot(`o${i}`, i * 20 + 10, 'office', 4.8), lot(`n${i}`, i * 20 + 15, 'shophouse', 2.8));
  const spots = parkedSpots({ course: { length: 4000, circuit: false, poses: [] }, lots } as never);
  const at = (rest: number) => spots.filter(spot => ((spot.p % 20) + 20) % 20 === rest);
  // About half the houses, a fifth of the shops, a third of the offices; none before a shop too close to the road.
  assert.ok(Math.abs(at(0).length / 200 - .5) < .12, `houses ${at(0).length}`);
  assert.ok(Math.abs(at(5).length / 200 - .22) < .1, `shops ${at(5).length}`);
  assert.ok(Math.abs(at(10).length / 200 - .3) < .12, `offices ${at(10).length}`);
  assert.equal(at(15).length, 0);
  // The new kinds are parked; a shop's is mostly a scooter.
  for (const kind of ['keitruck', 'van', 'scooter'] as const) assert.ok(spots.some(spot => spot.kind === kind), kind);
  assert.ok(at(5).filter(spot => spot.kind === 'scooter').length > at(5).length * .6);
  for (const spot of spots) {
    // The facade faces the road at x = 0 (yaw pi/2: the lot's depth runs along +x); the road's edge is `clearance` before it.
    const owner = lots.find(l => l.p === spot.p)!;
    const [half, length] = KIND_SIZE[spot.kind];
    const off = -spot.x;
    assert.ok(off - half > 0, 'before the facade, never in it');
    assert.ok(owner.clearance - (off + half) >= FRONT_KEEP - 1e-9, `${spot.kind} clear of the kerb (${owner.clearance - off - half})`);
    // Along the facade (its nose across the frontage) and within the lot's width.
    assert.ok(Math.abs(Math.cos(spot.yaw - owner.yaw)) < .05);
    assert.ok(Math.abs(spot.z - owner.z) + length <= owner.width / 2 + 1e-9);
    assert.equal(spot.y, owner.base);
  }
});

test('review 1: the pixel picture compiles its car lines and finish light unchanged; only the layer\'s options write the branches in', async () => {
  const { CAR_DEFAULTS, createCars } = await import('../src/game/three/pixel-art/cars');
  const { createLinework, LINEWORK_DEFAULTS } = await import('../src/game/three/pixel-art/linework');
  const { pixelArtGrid } = await import('../src/game/three/pixel-art/grid');
  const { PIXEL_PALETTE } = await import('../src/game/three/pixel-art/palette');
  const { createQuantizeStage, createSharedUniforms } = await import('../src/game/three/pixel-art/stages');
  const { createMovers } = await import('../src/game/three/pixel-art/surfaces');
  const { createFinishLightStage, FINISH_LIGHT_DEFAULTS } = await import('../src/game/three/pixel-art/finish-light');
  const { LAYER_PIXEL_OPTIONS } = await import('../src/game/three/real/car-layer');
  const shared = createSharedUniforms(), band = createQuantizeStage(shared), exposure = { value: 1 };
  const linework = createLinework(shared, PIXEL_PALETTE, exposure, { value: 1 });
  const cars = createCars(shared, PIXEL_PALETTE, { movers: createMovers(), exposure, key: linework.carHandoff, band: band.uniforms, glints: linework.glintUniforms });
  const finish = createFinishLightStage(shared, linework.carHandoff);
  const programs = new Map<string, THREE.RawShaderMaterial>();
  const frame = {
    renderer: {} as THREE.WebGLRenderer, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), time: 0, uniforms: shared,
    grid: pixelArtGrid(1672, 941), targets: {}, draw(material: THREE.RawShaderMaterial) { programs.set(material.name, material); },
    beginImageWrite() { throw Error('unused'); }, endImageWrite() {},
  } as never;
  const draw = () => { cars.stages.mask.render(frame); cars.stages.paint.render(frame); cars.renderLinesWithGlints(frame); finish.stage.render(frame); };
  cars.configure({ ...CAR_DEFAULTS, emitterThreshold: LINEWORK_DEFAULTS.emitterThreshold });
  finish.configure(FINISH_LIGHT_DEFAULTS);
  draw();
  const lines = programs.get('SORA pixel-art car lines and glints')!, light = programs.get('SORA pixel-art finish light')!;
  const pixelLines = lines.fragmentShader, pixelLight = light.fragmentShader;
  const plateClip = 'if (onPlate == 1 && (feature == 2 || carPlateRect[id - 1].z - carPlateRect[id - 1].x <= 14.))';
  assert.ok(!pixelLines.includes(plateClip), 'Pixel keeps the full held rectangle');
  // Neither the small plate's serial nor the cabin test is in the pixel picture's text, not even as a dormant branch.
  assert.ok(!pixelLines.includes('carPartScene.z > 1.5'));
  assert.ok(!pixelLight.includes('artCarFeature(cell) != 3'));
  // The car layer's options write them in (a recompile), and the pixel options take them out to the same text again.
  assert.equal(LAYER_PIXEL_OPTIONS.carPlateSerial, 2); assert.equal(LAYER_PIXEL_OPTIONS.carRimCabin, 1);
  const version = lines.version;
  cars.configure({ ...CAR_DEFAULTS, emitterThreshold: LINEWORK_DEFAULTS.emitterThreshold, ...LAYER_PIXEL_OPTIONS } as never);
  finish.configure({ ...FINISH_LIGHT_DEFAULTS, ...LAYER_PIXEL_OPTIONS } as never);
  assert.ok(lines.fragmentShader.includes('if (carPartScene.z > 1.5 && faceW >= 18 && faceH >= 9) {'));
  assert.ok(lines.fragmentShader.includes(plateClip), 'a resolved plate cannot paint the bumper beside it');
  assert.ok(light.fragmentShader.includes('id > 0 && artCarKind(cell) == 1 && artCarFeature(cell) != 3'));
  assert.ok(lines.version > version, 'the program is rebuilt');
  cars.configure({ ...CAR_DEFAULTS, emitterThreshold: LINEWORK_DEFAULTS.emitterThreshold });
  finish.configure(FINISH_LIGHT_DEFAULTS);
  assert.equal(lines.fragmentShader, pixelLines);
  assert.equal(light.fragmentShader, pixelLight);
  for (const stage of [...linework.stages, ...Object.values(cars.stages), finish.stage, band.stage]) stage.dispose();
});

test('third pass: cars nose into the gaps between frontage lots and stand on the ground\'s grade, never too steep', async () => {
  const { parkedSpots, FRONT_KEEP, FRONT_GRADE, KIND_SIZE, MOUTHS } = await import('../src/game/three/real/parked-spots');
  // Houses 8 m wide every 12 m along +z (yaw pi/2: the depth runs along +x, the road's edge 5 m before x = 0): 4 m gaps.
  const lot = (i: number) => ({
    id: `g${i}`, seed: i * 7 + 3, typology: 'warehouse', district: 'town', row: 1, side: 1, p: i * 12, x: 0, z: i * 12, yaw: Math.PI / 2,
    clearance: 5, width: 8, depth: 10, storeys: 2, base: .1, rise: 1.2, footprint: { x: 5, z: i * 12, yaw: Math.PI / 2, halfX: 4, halfZ: 5 },
  });
  const lots = Array.from({ length: 300 }, (_, i) => lot(i));
  const at = (grade: number) => parkedSpots({ course: { length: 4000, circuit: false, poses: [] }, lots,
    groundHeightAt: (x: number) => .1 + grade * x } as never);
  const spots = at(.05);
  assert.ok(Math.abs(spots.length / 299 - MOUTHS.share) < .1, `mouths ${spots.length}`);
  for (const spot of spots) {
    const [half, length] = KIND_SIZE[spot.kind];
    // In the gap between its two lots (z between i*12+4 and i*12+8), clear of their walls.
    const rest = ((spot.z % 12) + 12) % 12;
    assert.ok(rest - half >= 4 - 1e-6 && rest + half <= 8 + 1e-6, `in the gap (${rest.toFixed(2)})`);
    // Across the road's line, its road end FRONT_KEEP clear of the kerb.
    assert.ok(Math.abs(Math.sin(spot.yaw)) > .999);
    assert.ok(spot.x - length >= -5 + FRONT_KEEP - 1e-6, `clear of the kerb (${(spot.x - length).toFixed(2)})`);
    // On the grade: its middle on the ground, nose and tail tilted with it.
    assert.ok(Math.abs(spot.y - (.1 + .05 * spot.x)) < 1e-6);
    const noseDown = Math.sin(spot.yaw) > 0 ? -1 : 1;
    assert.ok(Math.abs(spot.pitch - noseDown * Math.atan(.05)) < 1e-6, `pitch ${spot.pitch}`);
  }
  // Nothing stands on ground steeper than FRONT_GRADE.
  assert.equal(at(FRONT_GRADE * 1.5).length, 0);
});

test('review 8: a dawn grid\'s exhaust has a ring of its own, so a drift keeps all of its smoke', async () => {
  const { createDrivingEffects, EXHAUST, PUFF_SLOTS, SMOKE } = await import('../src/game/three/driving-effects');
  const { getPicture, setPicture } = await import('../src/game/three/graphics');
  const before = getPicture();
  try {
    setPicture('real');
    const car = (x: number, speed: number, slip: number) => ({ rearTyres: [new THREE.Vector3(x + .7, 0, -1.1), new THREE.Vector3(x - .7, 0, -1.1)],
      heading: 0, speed, slip, braking: false, visible: true });
    const run = (idlers: number) => {
      const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
      const puffs = scene.children.find(child => child.name === 'Tyre smoke in world space') as THREE.Mesh;
      effects.setPainted(false); effects.setRealSpray(true, new THREE.Color(.5, .5, .5), .5, 1, 0);
      const cars = [car(0, 30, .3), ...Array.from({ length: idlers }, (_, i) => car(3 + i * 3, 0, 0))];
      let t = 1;
      for (; t < 4; t += 1 / 60) effects.update(cars, t, false, false, 0);
      const motion = (puffs.geometry.getAttribute('motion') as THREE.BufferAttribute).array as Float32Array;
      const births = (puffs.geometry.getAttribute('particleBirth') as THREE.BufferAttribute).array as Float32Array;
      let smoke = 0, exhaustInSmoke = 0, exhaust = 0;
      for (let i = 0; i < births.length; i++) {
        const seed = motion[i * 4 + 3]!, young = t - births[i]! < 1.4;
        if (i < PUFF_SLOTS.smoke && seed > EXHAUST.seed) exhaustInSmoke++;
        // Round 28: the real picture's smoke lies in the wake's ring, which a dry road leaves free.
        if (young && seed < SMOKE.seed) smoke++;
        if (young && seed > EXHAUST.seed) exhaust++;
      }
      effects.dispose();
      return { smoke, exhaustInSmoke, exhaust };
    };
    const alone = run(0), grid = run(8);
    assert.ok(alone.smoke > 30, `${alone.smoke} smoke puffs`);
    assert.equal(grid.exhaustInSmoke, 0, 'no exhaust in the smoke ring');
    assert.equal(grid.smoke, alone.smoke, 'the drift keeps every puff younger than 1.4 s');
    assert.ok(grid.exhaust > 40, `${grid.exhaust} exhaust wisps`);
  } finally { setPicture(before); }
});

test('review 7: a facing car\'s head-lamp track never spans more than HEAD_SPAN_MAX tail lengths, however far the car', async () => {
  const { realHeadSpan, HEAD_SPAN_MAX } = await import('../src/game/three/tail-streaks');
  assert.ok(HEAD_SPAN_MAX >= 3 && HEAD_SPAN_MAX <= 4);
  for (const d of [30, 40, 60, 100, 200]) assert.ok(realHeadSpan(d, { headGrow: 8 }) <= HEAD_SPAN_MAX, `${d} m: ${realHeadSpan(d, { headGrow: 8 })}`);
  assert.equal(realHeadSpan(200, { headGrow: 8 }), HEAD_SPAN_MAX);
  assert.ok(realHeadSpan(25, { headGrow: 8 }) > 2, 'a near car\'s track still grows');
});

test('review 4: a dark car\'s pillar between the side glass and the rear screen stays body; the cabin seen through the screen is glass', async () => {
  const { cabinThroughGlass } = await import('../src/game/three/real/car-layer');
  // A rear three-quarter view, y up: roof (0) on rows 9-10, side glass (3) at x 0-3 and the rear screen at x 6-15 on rows
  // 4-8, the C pillar (0) at x 4-5 between them, a headrest (0) inside the screen at x 9-11 on rows 4-6, the boot below.
  const grid = (x: number, y: number) => {
    if (x < 0 || x > 16 || y < 0 || y > 10) return -1;
    if (y >= 9 || y < 4) return 0;
    if (x >= 4 && x <= 5) return 0;
    if (x >= 9 && x <= 11 && y <= 6) return 0;
    return 3;
  };
  for (const y of [4, 5, 6, 7, 8]) for (const x of [4, 5]) assert.ok(!cabinThroughGlass(grid, x, y), `pillar (${x}, ${y})`);
  for (const y of [4, 5, 6]) for (const x of [9, 10, 11]) assert.ok(cabinThroughGlass(grid, x, y), `headrest (${x}, ${y})`);
  // The boot under the screen has glass above it but none beside it: body.
  assert.ok(!cabinThroughGlass(grid, 10, 2));
});

test('review 5: by day a braking car\'s lit lens keeps its warm-white core; a dark lens is still held red', async () => {
  const { lensHeld } = await import('../src/game/three/real/car-layer');
  const core = lensHeld([1, .85, .6], 1, 1);
  assert.ok(core[1] > .8 && core[2] > .55, `braking core ${core}`);
  const washed = lensHeld([1, .8, .55], 1, 0);
  assert.ok(washed[1] <= .21 && washed[2] <= .17, `washed lens ${washed}`);
});

test('review 6: the despeckle takes a lone crown-shadow speck, never a panel line, a door handle or a cell by a feature', async () => {
  const { despeckled } = await import('../src/game/three/real/car-layer');
  const flat = [0, 0, 1] as const;
  const ring = (lums: number[], normal: readonly [number, number, number] = flat, paint = true) => lums.map(lum => ({ lum, paint, normal }));
  // A lone dark speck on a smooth panel: taken (the nearest neighbour's colour).
  assert.ok(despeckled(.2, flat, ring([.4, .42, .4, .41, .4, .43, .4, .44])) >= 0);
  // A panel line: two neighbours along it as dark: left.
  assert.equal(despeckled(.2, flat, ring([.4, .2, .4, .4, .4, .4, .21, .4])), -1);
  // A door handle: its normal turned from the panel's: left.
  assert.equal(despeckled(.2, [0, .5, .866], ring([.4, .4, .4, .4, .4, .4, .4, .4])), -1);
  // Next to a feature (a lamp, the glass, a mark): left.
  const byFeature = ring([.4, .4, .4, .4, .4, .4, .4, .4]);
  byFeature[3] = { lum: .4, paint: false, normal: flat };
  assert.equal(despeckled(.2, flat, byFeature), -1);
});

test('third pass: the quality ladder drops the parked cars\' pass with the occlusion; rung 0 keeps them', async () => {
  const { QUALITY_LADDER } = await import('../src/game/three/real/scale');
  const { parkedCars, setParkedRung } = await import('../src/game/three/real/parked-spots');
  assert.notEqual(QUALITY_LADDER[0]!.parked, false);
  for (const rung of QUALITY_LADDER.slice(1)) assert.equal(rung.parked, false);
  setParkedRung(QUALITY_LADDER[1]!); assert.equal(parkedCars.ladder, false);
  setParkedRung(QUALITY_LADDER[0]!); assert.equal(parkedCars.ladder, true);
});

test('item 2: in the rain the real picture throws one plume per rear tyre in a ring of its own; plume 0 the puffs as before', async () => {
  const { createDrivingEffects, PLUME, PUFF_SLOTS } = await import('../src/game/three/driving-effects');
  const { getPicture, setPicture } = await import('../src/game/three/graphics');
  const { carsOptions } = await import('../src/game/three/real/car-layer');
  const before = getPicture(), plumeBefore = carsOptions.plume;
  try {
    setPicture('real');
    const run = (plume: number) => {
      carsOptions.plume = plume;
      const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
      const puffs = scene.children.find(child => child.name === 'Tyre smoke in world space') as THREE.Mesh;
      effects.setPainted(false); effects.setRealSpray(true, new THREE.Color(.5, .5, .5), .5, 0, 0);
      const car = { rearTyres: [new THREE.Vector3(.7, 0, -1.1), new THREE.Vector3(-.7, 0, -1.1)], heading: 0, speed: 30, slip: 0, braking: false, visible: true };
      let t = 1;
      for (; t < 3; t += 1 / 60) effects.update([car], t, true, false, 1);
      const motion = (puffs.geometry.getAttribute('motion') as THREE.BufferAttribute).array as Float32Array;
      const births = (puffs.geometry.getAttribute('particleBirth') as THREE.BufferAttribute).array as Float32Array;
      const plumeBase = PUFF_SLOTS.smoke + PUFF_SLOTS.spray + PUFF_SLOTS.exhaust;
      let inPlume = 0, inSpray = 0;
      for (let i = 0; i < births.length; i++) {
        if (t - births[i]! > PLUME.life) continue;
        const seed = motion[i * 4 + 3]!;
        if (i >= plumeBase && seed < PLUME.seed) inPlume++;
        if (i >= PUFF_SLOTS.smoke && i < PUFF_SLOTS.smoke + PUFF_SLOTS.spray && seed < 0) inSpray++;
      }
      effects.dispose();
      return { inPlume, inSpray };
    };
    const plume = run(1), puffs = run(0);
    // Both tyres, every 45 ms, alive for PLUME.life: the plume's sprites overlap all the way back.
    assert.ok(plume.inPlume >= 2 * Math.floor(PLUME.life / .05), `${plume.inPlume} plume sprites`);
    assert.equal(plume.inSpray, 0);
    assert.equal(puffs.inPlume, 0);
    assert.ok(puffs.inSpray > 10);
    // The exhaust and plume rings are drawn in the real picture only: the old pictures draw round 26's two rings.
    const scene = new THREE.Scene(), effects = createDrivingEffects(scene);
    const geometry = (scene.children.find(child => child.name === 'Tyre smoke in world space') as THREE.Mesh).geometry as THREE.InstancedBufferGeometry;
    const all = PUFF_SLOTS.smoke + PUFF_SLOTS.spray + PUFF_SLOTS.exhaust + PUFF_SLOTS.plume, old = PUFF_SLOTS.smoke + PUFF_SLOTS.spray;
    assert.equal(geometry.instanceCount, all);
    setPicture('pixel'); effects.setPainted(false); assert.equal(geometry.instanceCount, old);
    setPicture('real'); effects.setPainted(false); assert.equal(geometry.instanceCount, all);
    effects.dispose();
    setPicture('clean');
    const clean = new THREE.Scene(), cleanEffects = createDrivingEffects(clean);
    assert.equal(((clean.children.find(child => child.name === 'Tyre smoke in world space') as THREE.Mesh).geometry as THREE.InstancedBufferGeometry).instanceCount, old);
    cleanEffects.dispose();
  } finally { setPicture(before); carsOptions.plume = plumeBefore; }
});

test('item 3: distant figures keep whole texels and nearby figures grow continuously as the car approaches', async () => {
  const { PeriodPeople, wholeFigureCells, WHOLE_BLEND } = await import('../src/game/three/period-city/people');
  const { spriteLadderLayout } = await import('../src/game/three/period-city/street-sprites');
  assert.equal(new PeriodPeople(undefined, 'ladder.png').wholeTexels, 3);
  const levels = spriteLadderLayout(2).levels.map(level => level.cellHeight);
  let worst2 = 1, worst3 = 1, distant = 0, held = 0;
  // Cross every artwork boundary, including a close-up beyond the largest drawing.
  for (let cells = 3.5; cells < 240; cells *= 1.005) {
    const a2 = wholeFigureCells(levels, cells, 0, 2), b2 = wholeFigureCells(levels, cells * 1.005, 0, 2);
    const a3 = wholeFigureCells(levels, cells, 0, 3), b3 = wholeFigureCells(levels, cells * 1.005, 0, 3);
    worst2 = Math.max(worst2, b2 / a2); worst3 = Math.max(worst3, b3 / a3);
    if (cells <= 12) { distant++; if (levels.includes(a3)) held++; }
    if (cells >= 24) assert.equal(a3, cells, 'nearby figures keep their projected height');
  }
  assert.ok(worst2 > 1.3, `whole texels 2 jump by a level (${worst2.toFixed(2)})`);
  assert.ok(worst3 < 1.06, `blended: at most ${worst3.toFixed(3)} per step`);
  assert.ok(WHOLE_BLEND <= .2 && held > .8 * distant, `${held} of ${distant} distant steps at a level's size`);
});

test('item 4: in the real picture a lamp cover draws in one pass and a tyre\'s sun shadow from its coarsest level; the old pictures as before', async () => {
  const { coarseTyreShadow, singlePassCover } = await import('../src/game/three/real/car-layer');
  const { addDetailLevels, detailLevels } = await import('../src/game/three/detail-levels');
  const { getPicture, setPicture } = await import('../src/game/three/graphics');
  const before = getPicture();
  try {
    const cover = new THREE.MeshPhysicalMaterial({ name: 'LampCovers', transparent: true, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), cover);
    singlePassCover(mesh);
    const draw = () => { mesh.onBeforeRender({} as THREE.WebGLRenderer, new THREE.Scene(), new THREE.Camera(), mesh.geometry, cover, null as never); return cover.forceSinglePass; };
    setPicture('real'); assert.equal(draw(), true);
    setPicture('pixel'); assert.equal(draw(), false);
    setPicture('clean'); assert.equal(draw(), false);
    // An opaque or one-sided material is left alone.
    const glass = new THREE.MeshStandardMaterial({ name: 'Windows', transparent: true });
    const pane = new THREE.Mesh(new THREE.BoxGeometry(), glass);
    singlePassCover(pane); setPicture('real');
    pane.onBeforeRender({} as THREE.WebGLRenderer, new THREE.Scene(), new THREE.Camera(), pane.geometry, glass, null as never);
    assert.equal(glass.forceSinglePass, false);

    const tyre = new THREE.TorusGeometry(.3, .1, 24, 64);
    assert.ok(await addDetailLevels(tyre));
    const levels = detailLevels(tyre)!, wheel = new THREE.Mesh(tyre, new THREE.MeshStandardMaterial({ name: 'TireMaterial' }));
    coarseTyreShadow(wheel);
    const shadow = () => {
      wheel.onBeforeShadow({} as THREE.WebGLRenderer, new THREE.Scene(), new THREE.Camera(), new THREE.Camera(), tyre, wheel.material as THREE.Material, null as never);
      const range = { ...tyre.drawRange };
      wheel.onAfterShadow({} as THREE.WebGLRenderer, new THREE.Scene(), new THREE.Camera(), new THREE.Camera(), tyre, wheel.material as THREE.Material, null as never);
      return range;
    };
    setPicture('real');
    assert.deepEqual(shadow(), { start: levels.at(-1)!.start, count: levels.at(-1)!.count });
    assert.deepEqual({ ...tyre.drawRange }, { start: levels[0]!.start, count: levels[0]!.count }, 'the full range after');
    setPicture('pixel');
    assert.deepEqual(shadow(), { start: levels[0]!.start, count: levels[0]!.count });
  } finally { setPicture(before); }
});
