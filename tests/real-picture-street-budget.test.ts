import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { opaqueOrder } from '../src/game/three/real/opaque-order';
import { warmSurfaceDraws } from '../src/game/three/shader-warmup';
import { setGiEmitter, clearGiEmitters, GI_SHOPS, shareWorldGiUniforms } from '../src/game/three/world-gi';

test('shop and lamp bounds contain the full reach of each current emitter, including a moving edge slot', t => {
  clearGiEmitters();
  t.after(() => clearGiEmitters());
  const colour = new THREE.Color(1,.7,.3), aim = new THREE.Vector3(0,-1,0);
  const put = (slot: number, x: number, z: number, r: number) =>
    setGiEmitter(slot, { x, y: 2, z }, r, colour, 1, aim, 1);
  const shader = { uniforms: {} as Record<string, THREE.IUniform> };
  shareWorldGiUniforms(shader);
  const shops = () => shader.uniforms.soraShopExtent!.value as THREE.Vector4;
  const lamps = () => shader.uniforms.soraLampExtent!.value as THREE.Vector4;
  assert.ok(shops().x > shops().z && lamps().x > lamps().z);
  put(0, -1700.314, 226.876, 7.5);
  put(GI_SHOPS - 1, -1640, 231, 7.5);
  put(GI_SHOPS, -1662, 211, 11);
  assert.ok(shops().x <= -1707.814 && shops().z >= -1632.5);
  assert.ok(shops().y <= 219.376 && shops().w >= 238.5);
  const before = lamps().clone();
  assert.ok(before.x <= -1673 && before.z >= -1651 && before.y <= 200 && before.w >= 222);
  put(GI_SHOPS - 1, -1720, 205, 5);
  assert.ok(shops().x <= -1725 && shops().z < -1692 && shops().y <= 200);
  clearGiEmitters(0, GI_SHOPS);
  assert.ok(shops().x > shops().z && lamps().equals(before));
});

test('a first draw borrows the hidden cabin and live lights, restoring its graph and target even on failure', () => {
  const target = new THREE.WebGLRenderTarget(192, 128);
  target.scissorTest = true;
  target.scissor.set(10, 7, 91, 112);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const light = new THREE.AmbientLight(), off = new THREE.PointLight();
  const car = new THREE.Group(), wheel = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  off.visible = wheel.visible = false;
  const child = new THREE.Group();
  wheel.add(child); car.add(wheel); scene.add(car, light, off);
  const children = wheel.children;
  let bindings = 0;
  const renderer = {
    getRenderTarget: () => target, getActiveCubeFace: () => 3, getActiveMipmapLevel: () => 0,
    setRenderTarget(t: unknown, face: number, mip: number) {
      ++bindings;
      assert.equal(t, target); assert.equal(face, 3); assert.equal(mip, 0);
    },
    render(draw: THREE.Scene, view: THREE.Camera) {
      assert.equal(view, camera);
      assert.deepEqual(target.scissor.toArray(), [10, 7, 1, 1]);
      assert.deepEqual(draw.children, [light, wheel]);
      assert.ok(wheel.visible && !wheel.frustumCulled && wheel.children.length === 0);
      assert.equal(wheel.parent, car);
      throw Error('cancelled');
    },
  } as unknown as THREE.WebGLRenderer;
  assert.throws(() => warmSurfaceDraws(renderer, scene, camera, [car]), /cancelled/);
  assert.equal(wheel.children, children);
  assert.equal(wheel.children[0], child);
  assert.ok(!wheel.visible && wheel.frustumCulled && target.scissorTest);
  assert.deepEqual(target.scissor.toArray(), [10, 7, 91, 112]);
  assert.equal(bindings, 2);
});

test('opaque sort keys last one view and follow recycled entries into the next view', () => {
  const render = { frame: 0 };
  const first = new THREE.MeshStandardMaterial(), second = new THREE.MeshStandardMaterial();
  let reads = 0, program = 1;
  const compare = opaqueOrder({
    info: { render },
    properties: { get(material: THREE.Material) {
      ++reads;
      return { currentProgram: { id: material === first ? program : 2 } };
    } },
  } as unknown as THREE.WebGLRenderer);
  const geometry = new THREE.BufferGeometry();
  const entry = (material: THREE.MeshStandardMaterial) => ({
    material, geometry, object: new THREE.Mesh(geometry, material), group: null, materialVariant: 0,
    groupOrder: 0, renderOrder: 0, z: 0, id: 1,
  });
  const a = entry(first), b = entry(second);
  assert.ok(compare(a, b) < 0);
  assert.ok(compare(b, a) > 0);
  assert.equal(reads, 2);
  render.frame++;
  program = 3;
  assert.ok(compare(a, b) > 0);
  assert.equal(reads, 4);
  render.frame++;
  b.material = first;
  b.materialVariant = 1;
  assert.ok(compare(a, b) < 0);
  b.renderOrder = -1;
  assert.ok(compare(a, b) > 0);
});
