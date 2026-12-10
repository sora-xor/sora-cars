import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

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

test('third pass: parked cars draw in a pass of their own, every race car keeps its slot (all eight racing)', async () => {
  const { createCarLayer } = await import('../src/game/three/real/car-layer');
  const { parkedCars, PARKED_SLOTS } = await import('../src/game/three/real/parked-spots');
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
  // Neither the small plate's serial nor the cabin test is in the pixel picture's text, not even as a dormant branch.
  assert.ok(!pixelLines.includes('carPartScene.z > 1.5'));
  assert.ok(!pixelLight.includes('artCarFeature(cell) != 3'));
  // The car layer's options write them in (a recompile), and the pixel options take them out to the same text again.
  assert.equal(LAYER_PIXEL_OPTIONS.carPlateSerial, 2); assert.equal(LAYER_PIXEL_OPTIONS.carRimCabin, 1);
  const version = lines.version;
  cars.configure({ ...CAR_DEFAULTS, emitterThreshold: LINEWORK_DEFAULTS.emitterThreshold, ...LAYER_PIXEL_OPTIONS } as never);
  finish.configure({ ...FINISH_LIGHT_DEFAULTS, ...LAYER_PIXEL_OPTIONS } as never);
  assert.ok(lines.fragmentShader.includes('if (carPartScene.z > 1.5 && faceW >= 18 && faceH >= 9) {'));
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
