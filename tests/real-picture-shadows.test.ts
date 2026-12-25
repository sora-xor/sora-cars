import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { readFile } from 'node:fs/promises';
import { createStaticShadowCache, isStaticCaster, isStaticShadowLight, markStaticCaster, markStaticShadowLight, REAL_STATIC_CASTER_LAYER,
  staticCasterSignature, staticShadowFrames } from '../src/game/three/real/shadows';
import { REAL_LATE_LAYER } from '../src/game/three/real/late';

// Round 26 (PIPELINE): a static sun-shadow light's static casters are drawn into a cached map only when its snapped frame
// moves, the static casters shown change, or its owner asks; every frame its own map takes the moving casters and the
// cached depth is merged in. Three's own renders never redraw it.

function sun(): THREE.DirectionalLight {
  const light = new THREE.DirectionalLight(0xffffff, 1);
  light.castShadow = true;
  Object.assign(light.shadow.camera, { left: -64, right: 64, top: 64, bottom: -64, near: 1, far: 300 });
  light.shadow.mapSize.set(1024, 1024);
  return light;
}

function place(light: THREE.DirectionalLight, x: number, step: number) {
  // The owner snaps the target (here to `step` metres along x) and puts the light at a fixed offset from it.
  const snapped = Math.round(x / step) * step;
  light.target.position.set(snapped, 0, 0); light.target.updateMatrixWorld();
  light.position.set(snapped + 40, 80, 30); light.updateMatrixWorld();
}

test('a static light is drawn when its snapped frame moves, when its owner asks, and never by three on its own', () => {
  const light = sun();
  assert.equal(isStaticShadowLight(light), false);
  markStaticShadowLight(light);
  assert.ok(isStaticShadowLight(light));
  assert.equal(light.shadow.autoUpdate, false, 'three skips a light whose autoUpdate and needsUpdate are both false');
  const frames = staticShadowFrames();
  const drawn: number[] = [];
  for (let frame = 0; frame < 200; frame++) {
    place(light, frame * 0.25, 8); // 0.25 m a frame (15 m/s at 60 Hz), snapped to 8 m
    if (frames.due(light, 0, frame > 0)) { drawn.push(frame); light.shadow.needsUpdate = false; }
  }
  // Drawn at the first frame and once per 8 m of travel (every 32 frames), never in between.
  assert.deepEqual(drawn, [0, 16, 48, 80, 112, 144, 176]);
  light.shadow.needsUpdate = true;
  assert.ok(frames.due(light), 'the owner asks (the scenery changed)');
  light.shadow.needsUpdate = false;
  assert.equal(frames.due(light), false);
  light.shadow.mapSize.set(2048, 2048);
  assert.ok(frames.due(light), 'a new map size');
  assert.equal(frames.due(light), false);
  assert.ok(frames.due(light, 0, false), 'no cached map of its size yet');
  assert.ok(frames.due(light, 1), 'the static casters shown changed');
  assert.equal(frames.due(light, 1), false);
});

test('a restored WebGL context drops the cached static maps, so each static light is drawn again (review 2 #1)', () => {
  // The cache's targets come back from a context restore as new, empty textures: merged, they read as depth 0 (the
  // whole scene in the key's shadow) until the light's frame moved. After the restore the light must be due at once.
  const light = sun(); markStaticShadowLight(light); place(light, 0, 8);
  const canvas = new EventTarget();
  const cache = createStaticShadowCache({ domElement: canvas } as unknown as THREE.WebGLRenderer);
  const frames = staticShadowFrames();
  assert.ok(frames.due(light, 0, cache.has(light)), 'the first frame draws it');
  cache.drawStatic([light], () => {});
  light.shadow.needsUpdate = false;
  assert.ok(cache.has(light));
  assert.equal(frames.due(light, 0, cache.has(light)), false, 'cached: not drawn again while nothing moves');
  canvas.dispatchEvent(new Event('webglcontextlost'));
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  assert.equal(cache.has(light), false, 'the restored context holds no cached map');
  assert.ok(frames.due(light, 0, cache.has(light)), 'so the light is drawn again at once');
  cache.drawStatic([light], () => {});
  assert.ok(cache.has(light));
  cache.dispose();
  canvas.dispatchEvent(new Event('webglcontextrestored')); // no listener left behind to act on a disposed cache
  assert.equal(cache.has(light), false);
});

test('static casters keep their own layers; their signature follows what is shown and cast', () => {
  const scene = new THREE.Scene(), block = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry()), trees = new THREE.InstancedMesh(new THREE.BoxGeometry(), undefined, 8);
  for (const mesh of [wall, trees]) { mesh.castShadow = true; markStaticCaster(mesh); }
  block.add(wall); scene.add(block, trees);
  assert.ok(wall.layers.isEnabled(0), 'still drawn by the main camera');
  assert.ok(isStaticCaster(wall) && isStaticCaster(trees) && !isStaticCaster(block));
  const casters = [wall, trees], first = staticCasterSignature(casters, scene);
  assert.equal(staticCasterSignature(casters, scene), first);
  block.visible = false;
  const hidden = staticCasterSignature(casters, scene);
  assert.notEqual(hidden, first, 'a parent hidden');
  block.visible = true; trees.count = 5;
  assert.notEqual(staticCasterSignature(casters, scene), first, 'an instanced batch refilled to a new count');
  trees.count = 8; wall.castShadow = false;
  assert.notEqual(staticCasterSignature(casters, scene), first, 'one turned off');
  wall.castShadow = true;
  assert.equal(staticCasterSignature(casters, scene), first);
  assert.notEqual(staticCasterSignature([wall], scene), staticCasterSignature([trees], scene));
});

test('the static map is due after a same-count refill and after count changes that cancel (review 2 #7)', () => {
  // Two batches of held tree shadows. The old signature (a sum of (i + 1) x (count + 1)) stayed equal through both, so
  // the map kept the old trees' shadows until the light's next step (LIGHT: about 7 of 600 frames at Tokyo).
  const scene = new THREE.Scene(), light = sun(); markStaticShadowLight(light); place(light, 0, 8);
  const a = new THREE.InstancedMesh(new THREE.BoxGeometry(), undefined, 16), b = new THREE.InstancedMesh(new THREE.BoxGeometry(), undefined, 16);
  a.count = 6; b.count = 9;
  for (const batch of [a, b]) { batch.castShadow = true; markStaticCaster(batch); scene.add(batch); }
  const casters = [a, b], frames = staticShadowFrames();
  const due = () => { const now = frames.due(light, staticCasterSignature(casters, scene)); light.shadow.needsUpdate = false; return now; };
  assert.ok(due(), 'the first frame draws it');
  assert.equal(due(), false, 'nothing changed: cached');
  // A refill to the same count: other trees, as many.
  a.setMatrixAt(0, new THREE.Matrix4().makeTranslation(12, 0, 3)); a.instanceMatrix.needsUpdate = true;
  assert.ok(due(), 'a same-count refill makes it due');
  assert.equal(due(), false);
  // Two refills whose counts cancel in the sum: +2 on the first batch (x1), -1 on the second (x2).
  a.count += 2; b.count -= 1;
  assert.ok(due(), 'count changes that cancel make it due');
  assert.equal(due(), false);
  // A static caster moved (a rebased chunk) without any count or version change.
  b.position.x += 0.5; b.updateMatrixWorld();
  assert.ok(due(), 'a moved caster makes it due');
  assert.equal(due(), false);
});

test('the pass holds the static casters back from a static light\'s map and merges its cached depth after', async () => {
  const pass = await readFile(new URL('../src/game/three/real/pass.ts', import.meta.url), 'utf8');
  // The replacement draw is made once (round 27: no closure a frame); the due static maps through three's own draw.
  assert.match(pass, /const drawStaticDue = \(due: THREE\.Light\[\]\) => \{ renderer\.shadowMap\.needsUpdate = shadowWanted; shadowDraw!\.call\(renderer\.shadowMap, due, shadowDrawScene!, staticView\); \};/);
  assert.match(pass, /staticCache\.drawStatic\(staticDue, drawStaticDue\);/);
  // Only what is still on the static layer (review 3 #15), put back after the draw (round 27 third pass: shadows.ts's
  // holdBackStaticCasters and restoreStaticCasters, the restore last first; their behaviour is tested in
  // real-picture-reset-parity.test.ts).
  assert.match(pass, /holdBackStaticCasters\(staticCasters, staticCasting\);\s+this\.needsUpdate = shadowWanted;\s+try \{ draw\.call\(this, staticLights, scene, shadowView\); \} finally \{ restoreStaticCasters\(staticCasters, staticCasting\); \}/);
  assert.match(pass, /staticDue\.length === 1 && lights\.length === 1/);
  assert.match(pass, /sun\.shadow\.updateMatrices\(sun\);\s+street\.beginTrees\(sun\.shadow\.camera\);/);
  assert.match(pass, /finally \{\s+shadows\.render = shadowDraw; shadowDraw = null; shadowDrawScene = null;\s+street\?\.endTrees\(\);\s+\}\s+\/\/ Then their cached static depth, merged where it is nearer\.\s+if \(staticLights\.length > 0\) staticCache\.merge\(staticLights\);/);
  const shadows = await readFile(new URL('../src/game/three/real/shadows.ts', import.meta.url), 'utf8');
  // The merge keeps the nearer depth and never touches colour.
  assert.match(shadows, /depthTest: true, depthWrite: true, colorWrite: false, depthFunc: THREE\.LessEqualDepth/);
  assert.match(shadows, /if \(depth >= 1\.0\) discard;\s+gl_FragDepth = depth;/);
});

test('the static casters\' layer is its own', () => {
  assert.notEqual(REAL_STATIC_CASTER_LAYER, 0);
  assert.notEqual(REAL_STATIC_CASTER_LAYER, 1);
  assert.notEqual(REAL_STATIC_CASTER_LAYER, REAL_LATE_LAYER);
});

test('matching shadow maps seed the live depth before drawing, with a merge fallback and exception-safe state', t => {
  const light = sun(), live = new THREE.WebGLRenderTarget(1024, 1024);
  live.depthTexture = new THREE.DepthTexture(1024, 1024, THREE.UnsignedIntType);
  light.shadow.map = live;
  let bound: THREE.WebGLRenderTarget | null = live;
  const calls: string[] = [];
  const clear = (_colour = true, depth = true) => calls.push(depth ? 'clear' : 'colour');
  let source: THREE.DepthTexture | null = null;
  const renderer = {
    shadowMap: { type: THREE.PCFShadowMap }, clear,
    getRenderTarget: () => bound,
    setRenderTarget: (target: THREE.WebGLRenderTarget) => { bound = target; },
    copyTextureToTexture(from: THREE.Texture, to: THREE.Texture) {
      assert.equal(from, source);
      assert.equal(to, live.depthTexture);
      calls.push('depth');
      bound = null;
    },
    render: () => calls.push('merge'),
  } as unknown as THREE.WebGLRenderer;
  const cache = createStaticShadowCache(renderer);
  t.after(() => { cache.dispose(); live.dispose(); });
  cache.drawStatic([light], () => { source = light.shadow.map!.depthTexture; });
  const draw = () => {
    renderer.clear();
    assert.equal(bound, live);
    calls.push('moving');
  };
  cache.drawMoving([light], draw);
  cache.merge([light]);
  assert.deepEqual(calls, ['depth', 'colour', 'moving']);
  assert.equal(renderer.clear, clear);
  calls.length = 0;
  live.depthTexture.type = THREE.FloatType;
  cache.drawMoving([light], draw);
  cache.merge([light]);
  assert.deepEqual(calls, ['clear', 'moving', 'merge']);
  live.depthTexture.type = THREE.UnsignedIntType;
  renderer.copyTextureToTexture = () => { bound = null; throw new Error('lost'); };
  assert.throws(() => cache.drawMoving([light], draw), /lost/);
  assert.equal(bound, live);
  assert.equal(renderer.clear, clear);
});
