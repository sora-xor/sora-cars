import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { casterKind, snapKeyFrame, StaticShadowCasters } from '../src/game/three/real/light-casters';
import { isStaticCaster, isStaticShadowLight, shadowFrameKey } from '../src/game/three/real/shadows';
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
