import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { casterKind, snapKeyFrame, StaticShadowCasters } from '../src/game/three/real/light-casters';
import { isStaticCaster, isStaticShadowLight, REAL_STATIC_CASTER_LAYER, shadowFrameKey, staticCasterSignature } from '../src/game/three/real/shadows';
import { TreeBatch } from '../src/game/three/tree-batch';
import { createCrashEffects } from '../src/game/three/crash-effects';
import { configureReal, realOptions } from '../src/game/three/real/options';
import { periodCityAttachments } from '../src/game/three/period-city/attachments';

function keyLight(): THREE.DirectionalLight {
  const light = new THREE.DirectionalLight();
  light.castShadow = true;
  light.shadow.mapSize.set(1536, 1536);
  Object.assign(light.shadow.camera, { left: -48, right: 48, top: 60, bottom: -36, near: 1, far: 190 });
  return light;
}

/** world.ts's placement: the target 16 m ahead of the car, the light 120 m toward the sun from it. */
function place(light: THREE.DirectionalLight, at: THREE.Vector3, direction: THREE.Vector3): void {
  light.target.position.copy(at);
  light.position.copy(at).addScaledVector(direction, 120);
}

function mesh(name: string, materialName = 'MeshStandardMaterial', cast = true): THREE.Mesh {
  const material = new THREE.MeshStandardMaterial(); material.name = materialName;
  const m = new THREE.Mesh(new THREE.BoxGeometry(), material);
  m.name = name; m.castShadow = cast;
  return m;
}

test('static casters: cars, people, flags and the swaying plants are never cached; scenery is', () => {
  const car = new THREE.Group(), body = mesh('Detailed coupe Primary');
  car.add(body);
  const cars = new Set<THREE.Object3D>([car]);
  assert.equal(casterKind(body, cars), 'car');
  assert.equal(casterKind(mesh('Period city 38 wall', 'real-city-wall'), cars), 'static');
  assert.equal(casterKind(mesh('Instanced street lamps'), cars), 'static');
  assert.equal(casterKind(mesh('r26 maple crown 2', 'r26-mountain-crown'), cars), 'plant');
  assert.equal(casterKind(mesh('Period flora r26 oak bark', 'r26-street-bark'), cars), 'plant');
  const understory = new THREE.Group(); understory.name = 'SORA instanced forest understory';
  const fern = mesh('Understory 2 near shadows', 'fern_02'); understory.add(fern);
  assert.equal(casterKind(fern, cars), 'plant');
  assert.equal(casterKind(mesh('Shop banner', 'cloth'), cars), 'moving');
  assert.equal(casterKind(mesh('SORA street people (12 sprites)'), cars), 'moving');
  const marked = mesh('anything'); marked.userData.realMoving = true;
  assert.equal(casterKind(marked, cars), 'moving');
});

test('a sign thrown by a crash casts in the moving pass from its first frame, including nested parts', t => {
  const scene = new THREE.Scene(), crash = createCrashEffects(scene);
  const original = new THREE.Group(), board = new THREE.Group();
  board.add(mesh('front'), mesh('back'));
  original.add(board, mesh('post'));
  original.traverse(part => {
    part.layers.enable(REAL_STATIC_CASTER_LAYER);
    part.layers.enable(9);
  });
  scene.add(original);
  const flying = original.clone();
  t.after(() => {
    crash.dispose();
    original.traverse(part => {
      if (part instanceof THREE.Mesh) { part.geometry.dispose(); part.material.dispose(); }
    });
  });
  crash.debris(flying, new THREE.Vector3(3,4,1), new THREE.Vector3(1,2,3), 0, 1, 0);
  assert.equal(flying.parent, scene);
  flying.traverse(part => {
    assert.equal(part.layers.mask, 1 | (1 << 9));
    if (part instanceof THREE.Mesh) {
      assert.equal(part.castShadow, true);
      assert.equal(casterKind(part, new Set()), 'moving');
    }
  });
  original.traverse(part => {
    assert.ok(isStaticCaster(part));
    assert.equal(casterKind(part, new Set()), 'static');
  });
});

test('the key light steps: its frame holds while the car moves inside a step, and moves a whole step at once', () => {
  const light = keyLight(), held = new THREE.Vector3();
  const sun = new THREE.Vector3(.4, .6, .3).normalize();
  const frames: string[] = [];
  for (let s = 0; s <= 40; s += .5) {
    place(light, new THREE.Vector3(s, 0, s * .3), sun);
    snapKeyFrame(light, held, 8, .002);
    frames.push(shadowFrameKey(light).join());
    // The light stays as far from its target, toward the same sun.
    const toward = light.position.clone().sub(light.target.position);
    assert.ok(Math.abs(toward.length() - 120) < 1e-6);
    assert.ok(toward.normalize().angleTo(sun) < 1e-9);
    // The snapped target stays within the step's half-diagonal of world.ts's.
    assert.ok(light.target.position.distanceTo(new THREE.Vector3(s, 0, s * .3)) <= 8 * Math.sqrt(3) / 2 + .1);
  }
  const changes = frames.filter((f, i) => i > 0 && f !== frames[i - 1]).length;
  // About 42 m of road at a step of 8 m: a handful of redraws, not one per frame (80 frames).
  assert.ok(changes >= 3 && changes <= 12, `${changes} frame changes over ${frames.length} frames`);
  // A small turn of the sun is held; a larger one is taken.
  place(light, new THREE.Vector3(3, 0, 1), sun);
  snapKeyFrame(light, held, 8, .002);
  const before = held.clone();
  place(light, new THREE.Vector3(3, 0, 1), sun.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), .001));
  assert.equal(snapKeyFrame(light, held, 8, .002), false);
  assert.ok(held.equals(before));
  place(light, new THREE.Vector3(3, 0, 1), sun.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), .01));
  assert.equal(snapKeyFrame(light, held, 8, .002), true);
  // world.ts turning its key by less than the turn every frame (Tokyo's late chapters): the frame holds to the bit, though
  // the direction's length differs in the last place from frame to frame.
  const start = shadowFrameKey(light).join();
  for (let k = 1; k <= 60; k++) {
    const turning = sun.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), .01 + k * 1e-6);
    light.target.position.set(3, 0, 1);
    light.position.set(3 + turning.x * 120, turning.y * 120, 1 + turning.z * 120);
    snapKeyFrame(light, held, 8, .002);
    assert.equal(shadowFrameKey(light).join(), start, `frame ${k}`);
  }
});

test('static casters: marked with the light, re-marked when a city chunk streams in, all taken back on release', () => {
  const scene = new THREE.Scene(), light = keyLight();
  scene.add(light, light.target);
  const city = new THREE.Group(), wall = mesh('Period city 38 wall', 'real-city-wall'), crown = mesh('r26 oak crown', 'r26-mountain-crown');
  const hidden = mesh('r26 maple bark 0 source', 'MeshStandardMaterial'); hidden.layers.disableAll();
  const glass = mesh('Period city 38 glass', 'real-city-glass', false);
  city.add(wall, crown, hidden, glass);
  const car = { group: new THREE.Group() }, body = mesh('Detailed coupe Primary');
  car.group.add(body);
  scene.add(city, car.group);
  place(light, new THREE.Vector3(0, 0, 16), new THREE.Vector3(.3, .7, .2).normalize());
  const casters = new StaticShadowCasters(), cameraLayers = new THREE.Camera().layers.mask;
  casters.update(scene, light, [car], 8, .002, false, cameraLayers);
  assert.ok(isStaticShadowLight(light));
  assert.ok(isStaticCaster(wall));
  assert.ok(!isStaticCaster(crown) && !isStaticCaster(body) && !isStaticCaster(glass), 'plants, cars and non-casters stay moving');
  assert.ok(!isStaticCaster(hidden), 'a mesh off every camera layer never starts casting through the static layer');
  // The box is a step wider, half on each side.
  assert.deepEqual([light.shadow.camera.left, light.shadow.camera.right, light.shadow.camera.top, light.shadow.camera.bottom], [-52, 52, 64, -40]);
  // Nothing changed: no new pass.
  const passes = casters.passes;
  casters.update(scene, light, [car], 8, .002, false, cameraLayers);
  assert.equal(casters.passes, passes);
  // A chunk streams in (CITY's counter rises): marked the same frame, and the cache asked to redraw.
  const chunk = new THREE.Group(), roof = mesh('Period city 39 roof', 'period-city-roof');
  chunk.add(roof); city.add(chunk); periodCityAttachments.value++;
  light.shadow.needsUpdate = false;
  casters.update(scene, light, [car], 8, .002, false, cameraLayers);
  assert.ok(isStaticCaster(roof) && light.shadow.needsUpdate);
  // Still plants: the crowns join the cache (their shadows then stand still).
  casters.update(scene, light, [car], 8, .002, true, cameraLayers);
  assert.ok(isStaticCaster(crown));
  casters.update(scene, light, [car], 8, .002, false, cameraLayers);
  assert.ok(!isStaticCaster(crown));
  // Off (or the rig released): every mark back, the light whole again in world.ts's box.
  casters.update(scene, light, [car], 0, .002, false, cameraLayers);
  assert.ok(!isStaticShadowLight(light) && !isStaticCaster(wall) && !isStaticCaster(roof));
  assert.ok(light.shadow.autoUpdate);
  assert.deepEqual([light.shadow.camera.left, light.shadow.camera.right, light.shadow.camera.top, light.shadow.camera.bottom], [-48, 48, 60, -36]);
});

test('the trees\' shadow batches: held as a static copy that changes only when the key\'s frame steps, not as the camera picks levels', () => {
  const scene = new THREE.Scene(), light = keyLight();
  scene.add(light, light.target);
  // A row of maples along the road, each a LOD: the full crown near the camera, a cheaper one past 30 m.
  const near = new THREE.BoxGeometry(), far = new THREE.BoxGeometry(), crown = new THREE.MeshStandardMaterial({ name: 'r26-mountain-crown' });
  const trees: THREE.Group[] = [];
  for (let i = 0; i < 12; i++) {
    const tree = new THREE.Group(), lod = new THREE.LOD();
    const full = new THREE.Mesh(near, crown), cheap = new THREE.Mesh(far, crown);
    full.name = 'r26 maple crown 1'; cheap.name = 'r26 maple crown far';
    full.castShadow = cheap.castShadow = true;
    lod.addLevel(full, 0); lod.addLevel(cheap, 30);
    tree.add(lod); tree.position.set(6, 0, i * 8); trees.push(tree); scene.add(tree);
  }
  const batch = new TreeBatch(trees, true);
  scene.add(batch.group);
  const shadowBatches = batch.group.children.filter(o => (o as THREE.Mesh).castShadow) as THREE.InstancedMesh[];
  assert.equal(shadowBatches.length, 2);
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, .1, 500);
  const casters = new StaticShadowCasters(), cameraLayers = camera.layers.mask;
  const frame = (cameraZ: number, lightZ: number, holdTrees = true) => {
    place(light, new THREE.Vector3(0, 0, lightZ), new THREE.Vector3(.3, .7, .2).normalize());
    camera.position.set(0, 2, cameraZ); camera.lookAt(0, 1, cameraZ + 20);
    scene.updateMatrixWorld();
    casters.update(scene, light, [], 8, .002, true, cameraLayers, holdTrees);
    batch.update(camera, light);
    casters.hold();
  };
  frame(0, 40);
  const copies = casters.heldCopies;
  assert.equal(copies.length, 2);
  for (const copy of copies) {
    assert.ok(isStaticCaster(copy) && copy.castShadow, 'the copies are static casters');
    assert.equal(copy.layers.mask, 1 << REAL_STATIC_CASTER_LAYER, 'only the static view draws them');
  }
  assert.ok(shadowBatches.every(b => !b.castShadow && !isStaticCaster(b)), 'the batches themselves cast nothing while held');
  const counts = () => shadowBatches.map(b => b.count).join();
  const held = () => copies.map(c => c.count).join();
  assert.equal(held(), counts());
  const signature = staticCasterSignature(copies, scene), refills = casters.refills, before = counts();
  // The car drives on inside the key's step: trees cross from the full crown to the cheap one.
  frame(14, 40);
  assert.notEqual(counts(), before, 'the camera picked other levels');
  assert.equal(held(), before, 'the held copies keep the step\'s trees');
  assert.equal(staticCasterSignature(copies, scene), signature, 'so the cache is not due');
  assert.equal(casters.refills, refills);
  // The key's frame steps: the copies take the batches' trees as filled for it.
  frame(14, 72);
  assert.equal(casters.refills, refills + 1);
  assert.equal(held(), counts());
  const copy = copies[0]!, filled = shadowBatches[0]!;
  assert.deepEqual([...copy.instanceMatrix.array.slice(0, filled.count * 16)], [...filled.instanceMatrix.array.slice(0, filled.count * 16)]);
  // PIPELINE's whole walk (its A/B) sees only the camera's layers: the batches cast for themselves those frames, with
  // no new marks (the walk alternates with the cached path frame by frame).
  realOptions('pipeline', { shadowCasters: 1 });
  const passes = casters.passes;
  configureReal('pipeline', { shadowCasters: 0 });
  frame(14, 72);
  assert.ok(shadowBatches.every(b => b.castShadow && !isStaticCaster(b)));
  configureReal('pipeline', { shadowCasters: 1 });
  frame(14, 72);
  assert.ok(shadowBatches.every(b => !b.castShadow));
  assert.equal(casters.passes, passes);
  // Off (A/B): the batches are cached as they are again, and the copies go.
  frame(14, 72, false);
  assert.ok(shadowBatches.every(b => b.castShadow && isStaticCaster(b)));
  assert.equal(casters.heldCopies.length, 0);
  frame(14, 72);
  assert.equal(casters.heldCopies.length, 2);
  // Released: the batches cast for themselves and the copies leave the scene.
  casters.release();
  assert.ok(shadowBatches.every(b => b.castShadow && !isStaticCaster(b)));
  assert.equal(casters.heldGroup.parent, null);
});

test('a diagonal street scrolls within one shared shadow border, on integral texels, in both directions',async () => {
  const { ShadowAnchor } = await import('../src/game/three/real/light-casters');
  const anchor = new ShadowAnchor();
  const step = 8, tx = 125/2048, ty = 96/2048;
  let changes = 0, old = '';
  const grid = new Set<string>();
  for (let i=0; i<=200; i++) {
    const s = i > 100 ? 200-i : i;
    const x = .79*s, y = .72*s, z = -.55*s;
    grid.add([x,y,z].map(n=>Math.round(n/step)).join());
    const v = anchor.place(x,y,z,step,tx,ty,i===0);
    assert.ok(Math.max(Math.abs(x-v.x),Math.abs(y-v.y),Math.abs(z-v.z))<=step/2);
    assert.ok(Number.isInteger(v.x/tx) && Number.isInteger(v.y/ty));
    if (old!==v.toArray().join()) changes++;
    old=v.toArray().join();
  }
  assert.ok(changes < grid.size*1.3);
  assert.ok(anchor.place(1000,250,76,step,tx,ty,false).distanceTo(new THREE.Vector3(1000,250,76))<7);
});
