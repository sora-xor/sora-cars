import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';

/** A renderer that draws nothing: every method a no-op unless listed; records the cube faces drawn into. */
function stubRenderer(faces: number[]): THREE.WebGLRenderer {
  const shadowMap = { autoUpdate: true, needsUpdate: false, enabled: true };
  let target: THREE.WebGLRenderTarget | null = null, face = 0;
  const known: Record<string, unknown> = {
    capabilities: { maxSamples: 4, isWebGL2: true }, xr: { enabled: false }, shadowMap, toneMapping: THREE.NoToneMapping,
    autoClear: true, autoClearColor: true, autoClearDepth: true, autoClearStencil: true, outputColorSpace: THREE.SRGBColorSpace,
    coordinateSystem: THREE.WebGLCoordinateSystem, domElement: undefined,
    getRenderTarget: () => target, getActiveCubeFace: () => face, getActiveMipmapLevel: () => 0,
    setRenderTarget(next: THREE.WebGLRenderTarget | null, nextFace = 0) { target = next; face = nextFace; },
    getScissorTest: () => false, getClearAlpha: () => 1, getPixelRatio: () => 1,
    getClearColor: (c: THREE.Color) => c.set(0), getViewport: (v: THREE.Vector4) => v.set(0, 0, 1, 1), getScissor: (v: THREE.Vector4) => v.set(0, 0, 1, 1),
    getSize: (v: THREE.Vector2) => v.set(1280, 720), getDrawingBufferSize: (v: THREE.Vector2) => v.set(1280, 720),
    render() { if (target?.texture.name === 'SORA local reflection HDR capture') faces.push(face); },
    async compileAsync() {},
  };
  return new Proxy(known, { get: (t, k: string) => k in t ? t[k] : () => undefined, set: (t, k: string, v) => { t[k] = v; return true; } }) as unknown as THREE.WebGLRenderer;
}

test('cube faces retain edge fixtures and restore rows and nested LOD state after an interrupted capture', async t => {
  const { createLocalCarReflections } = await import('../src/game/three/reflections');
  const renderer = stubRenderer([]), scene = new THREE.Scene(), cameraPosition = new THREE.Vector3(0, 1, 0);
  scene.matrixWorldAutoUpdate = false;
  const geometry = new THREE.BoxGeometry(.5, .3, .9), material = new THREE.MeshStandardMaterial();
  const rows = ['Instanced street lamps', '沿道放送 / SORA', 'SORA Motor Club • roadside banners'].map(name => {
    const row = new THREE.InstancedMesh(geometry, material, 64);
    row.name = name;
    for (let i = 0; i < row.count; i++)
      row.setMatrixAt(i, new THREE.Matrix4().makeTranslation(6, 1, 5 * i - 45));
    row.rotation.y = .17;
    scene.add(row);
    return row;
  });
  const branch = new THREE.Group(), lod = new THREE.LOD();
  scene.add(branch); branch.add(lod);
  const near = new THREE.Group(), far = new THREE.Group();
  lod.addLevel(near, 0); lod.addLevel(far, 10);
  near.visible = false;
  const probe = createLocalCarReflections(renderer);
  t.after(() => { probe.dispose(); rows.forEach(row => row.dispose()); geometry.dispose(); material.dispose(); });
  const versions = rows.map(row => row.instanceMatrix.version);
  let abort = true, skipped = 0, draws = 0;
  renderer.render = (world, camera) => {
    if (world !== scene) return;
    assert.ok(!lod.autoUpdate && near.visible && !far.visible);
    if (abort) { branch.remove(lod); throw Error('interrupted'); }
    const clip = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const view = new THREE.Frustum().setFromProjectionMatrix(clip);
    for (const row of rows) {
      assert.equal(row.visible, row.count > 0);
      for (let i = row.count; i < 64; i++) {
        const pose = new THREE.Matrix4();
        row.getMatrixAt(i, pose);
        const bounds = geometry.boundingSphere!.clone();
        bounds.radius += .031;
        assert.ok(!view.intersectsSphere(bounds.applyMatrix4(pose).applyMatrix4(row.matrixWorld)));
        skipped++;
      }
    }
    draws++;
  };
  scene.updateMatrixWorld(true);
  const draw = () => probe.update(scene, [], cameraPosition, 10);
  const restored = () => {
    assert.ok(lod.autoUpdate && !near.visible && far.visible);
    assert.ok(rows.every(row => row.visible && row.count === 64));
    assert.deepEqual(rows.map(row => row.instanceMatrix.version), versions);
  };
  assert.throws(draw, /interrupted/);
  restored();
  abort = false; branch.add(lod);
  for (let i = 0; i < 6; i++) { assert.equal(draw().face, i); restored(); }
  assert.equal(draws, 6);
  assert.ok(skipped > 64 * 3 * 3);
});

test('a hidden tree can return between faces and nested levels follow the outer selection', async t => {
  const { createLocalCarReflections } = await import('../src/game/three/reflections');
  const renderer = stubRenderer([]), scene = new THREE.Scene(), at = new THREE.Vector3();
  const tree = new THREE.Group(), species = new THREE.LOD(), crown = new THREE.LOD();
  const bare = new THREE.Group(), close = new THREE.Group(), far = new THREE.Group();
  scene.add(tree); tree.add(species);
  species.addLevel(crown,0); species.addLevel(bare,10);
  crown.addLevel(close,0); crown.addLevel(far,5);
  crown.visible = close.visible = false; // Previous selection for the race camera.
  const probe = createLocalCarReflections(renderer);
  t.after(() => probe.dispose());
  let face = 0;
  renderer.render = world => {
    if (world !== scene) return;
    const hasTree = face !== 0 && face !== 4, hasCrown = hasTree && face !== 3;
    assert.equal(species.autoUpdate,!hasTree);
    assert.equal(crown.visible,hasCrown);
    assert.equal(bare.visible,!hasCrown);
    assert.equal(crown.autoUpdate,!hasCrown);
    assert.equal(close.visible,hasCrown && face !== 2);
    assert.equal(far.visible,!close.visible);
  };
  for (; face < 6; ++face) {
    tree.visible = face !== 0 && face !== 4;
    tree.position.z = face === 2 ? -7 : face === 3 ? -12 : -2;
    assert.equal(probe.update(scene,[],at,1).face,face);
    assert.ok(species.autoUpdate && crown.autoUpdate && !crown.visible && bare.visible && !close.visible && far.visible);
  }
});

test('the probe retains a shared paint until the last nearby car leaves and respects explicit replacements', async t => {
  const { createLocalCarReflections } = await import('../src/game/three/reflections');
  const renderer = stubRenderer([]), probe = createLocalCarReflections(renderer);
  const scene = new THREE.Scene(), p = new THREE.Vector3();
  const original = new THREE.Texture(), override = new THREE.Texture();
  const paint = new THREE.MeshStandardMaterial({ name: 'Primary', envMap: original });
  paint.envMapRotation.y = .43;
  const a = new THREE.Mesh(new THREE.BoxGeometry(), paint), b = new THREE.Mesh(a.geometry, paint);
  scene.add(a, b);
  t.after(() => { probe.dispose(); a.geometry.dispose(); paint.dispose(); original.dispose(); override.dispose(); });
  const draw = () => probe.update(scene, [a, b], p, 1);
  for (let i = 0; i < 7; i++) draw();
  const published = paint.envMap, version = paint.version;
  assert.ok(published && published !== original);
  a.position.x = 30; draw();
  assert.equal(paint.envMap, published);
  assert.equal(paint.version, version);
  b.position.x = 40; draw();
  assert.equal(paint.envMap, original);
  assert.equal(paint.envMapRotation.y, .43);
  b.position.x = 1; draw();
  paint.envMap = override;
  b.position.x = 40; draw();
  assert.equal(paint.envMap, override);
});

test('fourth pass: a still frame\'s reflection probe captures again when the real sky\'s light changes in place', async () => {
  const { createLocalCarReflections } = await import('../src/game/three/reflections');
  const faces: number[] = [];
  const probe = createLocalCarReflections(stubRenderer(faces));
  const scene = new THREE.Scene();
  scene.environment = new THREE.Texture();
  const at = new THREE.Vector3(0, 1.1, 0);
  try {
    // A still frame (one time, one place): the first capture's six faces and filter, then nothing more.
    for (let i = 0; i < 12; i++) probe.update(scene, [], at, 5, undefined, 1, 4);
    assert.deepEqual(faces, [0, 1, 2, 3, 4, 5]);
    assert.equal(probe.update(scene, [], at, 5, undefined, 1, 4).generations, 1);
    // The real sky's rebuild swaps in and fades (its environment texture is the same object): the probe captures again,
    // so a fresh load (the sky rebuilt after the first capture began) and a later shot of that place agree.
    faces.length = 0;
    for (let i = 0; i < 7; i++) probe.update(scene, [], at, 5, undefined, 1, 5);
    assert.deepEqual(faces, [0, 1, 2, 3, 4, 5]);
    assert.equal(probe.update(scene, [], at, 5, undefined, 1, 5).generations, 2);
    // The old pictures pass no sky: nothing moves on.
    faces.length = 0;
    for (let i = 0; i < 7; i++) probe.update(scene, [], at, 5, undefined, 1, undefined);
    assert.deepEqual(faces, []);
  } finally { probe.dispose(); }
});
