import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as THREE from 'three';

// Vite's import.meta.env (the asset base) does not exist in node: the car modules read it at load (as tests/real-picture-fleet-dispose.test.ts).
registerHooks({
  load(url, context, next) {
    const loaded = next(url, context);
    if (!url.includes('/src/') || loaded.source == null) return loaded;
    return { ...loaded, source: String(loaded.source).replaceAll('import.meta.env.BASE_URL', '"/"') };
  },
});

/** A renderer that draws nothing and records each scene it is asked to render (as tests/real-picture-cars-r27c.test.ts). */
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

/** A straight course of 40 car parks either side (as tests/real-picture-fleet-dispose.test.ts). */
function carParks() {
  const lot = (p: number, side: 1 | -1) => ({
    id: `l${p}`, seed: p * 7 + 3, typology: 'parking', district: 'shitamachi', row: 1, side, p, x: p, z: side * 9, yaw: side > 0 ? 0 : Math.PI,
    clearance: 3.4, width: 12, depth: 12, storeys: 0, base: 0, rise: 0, footprint: { x: 0, z: 0, yaw: 0, halfX: 6, halfZ: 6 },
  });
  return { course: { length: 2400, circuit: false, poses: [] }, lots: Array.from({ length: 40 }, (_, i) => lot(i * 60, i % 2 ? 1 : -1)) } as never;
}

/** What a camera on the default layer would draw under `root`: its shown meshes. */
function drawable(root: THREE.Object3D): THREE.Mesh[] {
  const layers = new THREE.Layers(), found: THREE.Mesh[] = [];
  root.traverseVisible(object => { if ((object as THREE.Mesh).isMesh && object.layers.test(layers)) found.push(object as THREE.Mesh); });
  return found;
}

function viewOf(camera: THREE.PerspectiveCamera): number[] {
  camera.updateMatrixWorld(true);
  return new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements.slice();
}

test('fifth pass: the shown parked cars draw in one draw per material group, however many there are; each paint per car', async () => {
  const { ParkedCars, parkedCars, PARKED_SLOTS } = await import('../src/game/three/real/parked-cars');
  const parked = new ParkedCars();
  parkedCars.viewKnown = false;
  try {
    parked.update(carParks(), 0);
    const shown = parkedCars.objects.filter(object => object !== null);
    assert.ok(shown.length >= 4, `${shown.length} cars shown`);
    const meshes = drawable(parked.group);
    // Fourth pass: each car's 11 to 20 meshes apiece (six cars, about a hundred draws in each pass).
    assert.ok(meshes.length > 0 && meshes.length <= 12, `${meshes.length} meshes drawn for ${shown.length} cars`);
    for (const mesh of meshes) assert.ok((mesh as unknown as THREE.BatchedMesh).isBatchedMesh, `${mesh.name} is a batch of every car`);
    // The cars' stand-ins (the car layer's slots, the contact shadows) draw nothing themselves, but carry the car's boxes.
    for (const standIn of shown) {
      assert.equal(drawable(standIn!).length, 0, `${standIn!.name} draws nothing`);
      const box = new THREE.Box3().setFromObject(standIn!);
      assert.ok(box.max.y - box.min.y > .8 && Math.max(box.max.x - box.min.x, box.max.z - box.min.z) > 1.4, `${standIn!.name} box`);
    }
    // Each car's paint is its batch instance's colour (the paint's material is shared: its colour white).
    const paint = meshes.find(mesh => mesh.name.includes('Primary')) as unknown as THREE.BatchedMesh;
    assert.ok(paint, 'the paint batch draws');
    const colour = new THREE.Color();
    for (let k = 0; k < PARKED_SLOTS; k++) {
      if (!parkedCars.colours[k]) continue;
      paint.getColorAt(k, colour);
      // Stored as 32-bit floats, as a uniform colour is uploaded.
      const want = new THREE.Color(parkedCars.colours[k]!);
      assert.ok(Math.abs(colour.r - want.r) + Math.abs(colour.g - want.g) + Math.abs(colour.b - want.b) < 1e-6, `slot ${k} paint ${colour.getHexString()} for ${parkedCars.colours[k]}`);
    }
    assert.equal((paint.material as THREE.MeshStandardMaterial).color.getHex(), 0xffffff);
    // Along the course the slots take other kinds: the frame's matrix walk still visits only the shown cars' stand-ins
    // (three objects each) and the batches, none of them recomputing its matrix.
    for (const progress of [500, 1000, 1500, 2000]) parked.update(carParks(), progress);
    const walked: THREE.Object3D[] = [];
    parked.group.traverse(object => walked.push(object));
    const nowShown = parkedCars.objects.filter(object => object !== null).length;
    const batches = walked.filter(object => (object as THREE.BatchedMesh).isBatchedMesh).length;
    assert.ok(walked.length <= 2 + batches + 3 * nowShown, `${walked.length} objects walked for ${nowShown} cars and ${batches} batches`);
    for (const object of walked) if (object !== parked.group) assert.equal(object.matrixAutoUpdate, false, `${object.name} matrix kept`);
    // An opaque batch does no work of its own in a pass while no car comes or goes (its draw list and its upload kept).
    const opaque = walked.find(object => (object as THREE.BatchedMesh).isBatchedMesh && !((object as THREE.Mesh).material as THREE.Material).transparent) as THREE.BatchedMesh;
    const camera = new THREE.PerspectiveCamera(), list = opaque as unknown as { _indirectTexture: THREE.DataTexture };
    opaque.onBeforeRender(null as never, null as never, camera, opaque.geometry, opaque.material as THREE.Material, null as never);
    const version = list._indirectTexture.version;
    opaque.onBeforeRender(null as never, null as never, camera, opaque.geometry, opaque.material as THREE.Material, null as never);
    assert.equal(list._indirectTexture.version, version, `${opaque.name} re-uploads its draw list in every pass`);
  } finally {
    parked.dispose();
  }
});

test('fifth pass: the parked batches that compile to one program draw one after another, the paint\'s after the shared parts\'', async () => {
  const { batchOrder } = await import('../src/game/three/real/parked-cars');
  // As at Nara: the bodies' parts, a plate with its texture, the bodies' parts that cast no shadow, the other plate.
  const plate = new THREE.Texture();
  const body = () => new THREE.MeshStandardMaterial({ color: '#202020' }), lettered = () => new THREE.MeshStandardMaterial({ map: plate });
  const group = (tint: 'paint' | 'lower' | null, material: THREE.Material, first: number) =>
    ({ tint, first, name: (material as THREE.MeshStandardMaterial).map ? 'plate' : tint ?? 'body', parts: [{ kind: 'saloon' as const, part: { geometry: new THREE.BufferGeometry(), material, role: tint ?? 'shared' as const, shadow: true, order: 0 } }] });
  const groups = [group(null, body(), 1), group(null, lettered(), 2), group(null, body(), 3), group(null, lettered(), 4), group('paint', body(), 5)];
  assert.deepEqual(batchOrder(groups).map(g => `${g.name}${g.first}`), ['body1', 'body3', 'plate2', 'plate4', 'paint5']);
});

test('fifth pass: in the old pictures (no city) the parked cars make no three object beyond their group', async () => {
  // A three object made takes four of Math.random's numbers for its uuid: one more would move every later draw on them.
  const { ParkedCars } = await import('../src/game/three/real/parked-cars');
  const random = Math.random;
  let calls = 0;
  Math.random = () => { calls++; return random(); };
  try {
    const parked = new ParkedCars();
    parked.update(null, 0); parked.update(null, 120);
    assert.equal(calls, 4, 'only the group\'s uuid');
    parked.dispose();
  } finally {
    Math.random = random;
  }
});

test('fifth pass: no parked car is drawn when none is in the last frame\'s view; one in it is', async () => {
  const { ParkedCars, parkedCars } = await import('../src/game/three/real/parked-cars');
  const parked = new ParkedCars();
  try {
    // Looking up into the sky above the course.
    const camera = new THREE.PerspectiveCamera(50, 16 / 9, .1, 2000);
    camera.position.set(0, 400, 0); camera.lookAt(0, 800, 1);
    parkedCars.view.splice(0, 16, ...viewOf(camera)); parkedCars.viewKnown = true;
    parked.update(carParks(), 0);
    assert.ok(parkedCars.objects.some(object => object !== null), 'cars are placed near the player');
    assert.equal(drawable(parked.group).length, 0, 'nothing drawn');
    assert.equal(parkedCars.drawn?.visible, false);
    for (const standIn of parkedCars.objects) if (standIn) assert.equal(standIn.visible, false, 'no stand-in shown (no contact shadow, no cells)');
    // Looking at the first placed car from behind the player: it, and so the batches, are drawn.
    const first = parkedCars.objects.find(object => object !== null)!;
    const at = new THREE.Vector3().setFromMatrixPosition(first.matrixWorld);
    camera.position.set(at.x - 12, 3, at.z * .3); camera.lookAt(at.x, .7, at.z);
    parkedCars.view.splice(0, 16, ...viewOf(camera));
    parked.update(carParks(), 0);
    assert.equal(first.visible, true, 'the car in the view is shown');
    assert.ok(drawable(parked.group).length > 0, 'and drawn');
  } finally {
    parkedCars.viewKnown = false;
    parked.dispose();
  }
});

test('fifth pass: the race pass draws the parked batches once, marks each car by its stand-in, and keeps the view', async () => {
  const { createCarLayer, carsOptions } = await import('../src/game/three/real/car-layer');
  const { parkedCars, PARKED_SLOTS } = await import('../src/game/three/real/parked-spots');
  const parkedBefore = carsOptions.parked;
  carsOptions.parked = 1;
  const global = globalThis as { window?: unknown };
  const had = 'window' in global, saved = global.window;
  global.window = {};
  const scenes: THREE.Object3D[] = [];
  let drawn: THREE.Object3D[] = [];
  const renderer = stubRenderer(scenes);
  renderer.render = ((s: THREE.Object3D) => { scenes.push(s); if (s.name === 'SORA real car layer (own scene)') drawn = [...s.children]; }) as never;
  const layer = createCarLayer(renderer);
  const batches = new THREE.Group(), standIns = [new THREE.Group(), new THREE.Group()];
  batches.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()));
  for (const standIn of standIns) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.3, 4.2), new THREE.MeshBasicMaterial({ visible: false }));
    box.layers.disableAll(); standIn.add(box);
  }
  try {
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 16 / 9, .1, 2000);
    camera.position.set(0, 2, -8); camera.lookAt(0, 1, 20); camera.updateMatrixWorld(true);
    standIns[0]!.position.set(6, 0, 10); standIns[1]!.position.set(-6, 0, 30);
    scene.add(batches, ...standIns);
    scene.updateMatrixWorld(true);
    parkedCars.drawn = batches; parkedCars.viewKnown = false;
    parkedCars.objects[0] = standIns[0]!; parkedCars.objects[3] = standIns[1]!;
    parkedCars.colours[0] = '#e8e4da'; parkedCars.colours[3] = '#34435f';
    parkedCars.version++;
    for (let frame = 0; frame < 3; frame++) layer.render(scene, camera, 1280, 720, frame / 60);
    // The race pass's scene holds the batches once and no stand-in.
    assert.equal(drawn.filter(object => object === batches).length, 1);
    for (const standIn of standIns) assert.ok(!drawn.includes(standIn));
    // The world pass draws no parked car.
    const restore = layer.hideForWorld(0);
    assert.equal(batches.visible, false);
    restore();
    assert.equal(batches.visible, true);
    // The frame's view is kept for the next frame's parked cars.
    assert.equal(parkedCars.viewKnown, true);
    const view = viewOf(camera);
    for (let i = 0; i < 16; i++) assert.ok(Math.abs(parkedCars.view[i]! - view[i]!) < 1e-9, `view ${i}`);
    // With the layer's parked cars off, none is wanted (none is drawn at all, shadows and reflections included).
    carsOptions.parked = 0;
    layer.render(scene, camera, 1280, 720, 4 / 60);
    assert.equal(parkedCars.wanted, false);
    assert.ok(!drawn.includes(batches));
  } finally {
    parkedCars.drawn = null; parkedCars.viewKnown = false; parkedCars.wanted = true;
    for (let k = 0; k < PARKED_SLOTS; k++) { parkedCars.objects[k] = null; parkedCars.colours[k] = null; }
    parkedCars.version++;
    layer.dispose();
    carsOptions.parked = parkedBefore;
    if (had) global.window = saved; else delete global.window;
  }
});
