import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createCarModel } from '../src/game/three/car';

function fallback() {
  // Only the unrelated paint and plate textures use canvas. Exercise the
  // actual geometry, enamel pixels and lighting material without a renderer.
  const context = {
    fillRect() {}, strokeRect() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, fill() {}, fillText() {},
    createLinearGradient: () => ({ addColorStop() {} }),
  };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { configurable: true,
    value: { createElement: () => ({ getContext: () => context }) } });
  try {
    const car = createCarModel('#fff', new THREE.Texture());
    car.group.updateMatrixWorld(true);
    return car;
  } finally {
    if (previous) Object.defineProperty(globalThis, 'document', previous);
    else Reflect.deleteProperty(globalThis, 'document');
  }
}

function checkBadge(car: THREE.Group, centre: THREE.Vector3, normal: THREE.Vector3, top: THREE.Vector3, radius: number) {
  const right = new THREE.Vector3().crossVectors(top, normal);
  const sample = (x: number, y: number) => {
    const origin = centre.clone().addScaledVector(normal, 0.2).addScaledVector(top, y * radius).addScaledVector(right, x * radius);
    const hit = new THREE.Raycaster(origin, normal.clone().negate()).intersectObject(car, true)[0];
    assert.equal(hit?.object.name, 'Coupe chrome', `occluded badge at ${centre.toArray()}`);
    const material = (hit!.object as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>).material;
    const { data, width, height } = material.map!.image as { data: Uint8Array; width: number; height: number };
    const pixel = Math.floor(hit!.uv!.x * width) + width * Math.floor(hit!.uv!.y * height);
    const [r, g, b] = data.subarray(4 * pixel, 4 * pixel + 3);
    return g! < 60 && r! > 180 ? 'red' : b! > 235 ? 'white' : 'silver';
  };
  assert.equal(sample(0.28, 0.42), 'white'); // top bar
  assert.equal(sample(0, -0.42), 'red'); // between the two legs
  assert.equal(sample(0, 0.97), 'silver'); // rolled edge
}

test('the fallback coupe carries outward-facing badges in its existing chrome batches', () => {
  const { group } = fallback(), up = new THREE.Vector3(0, 1, 0);
  const trim: THREE.Mesh[] = [];
  group.traverse(mesh => { if (mesh instanceof THREE.Mesh && mesh.name === 'Coupe chrome') trim.push(mesh); });
  assert.equal(trim.length, 5);
  assert.equal(new Set(trim.map(mesh => mesh.material)).size, 1);
  assert.equal(new Set(trim.map(mesh => mesh.geometry)).size, 2);
  checkBadge(group, new THREE.Vector3(0, 0.61, 2.155), new THREE.Vector3(0, 0, 1), up, 0.045);
  checkBadge(group, new THREE.Vector3(0, 0.759, -2.067), new THREE.Vector3(0, 0, -1), up, 0.039);
  for (const side of [-1, 1]) {
    checkBadge(group, new THREE.Vector3(side * 0.95, 0.742, 0.993), new THREE.Vector3(side, 0, 0), up, 0.046);
    const axis = new THREE.Vector3(0, 0, 1).applyAxisAngle(up, side * 0.12);
    checkBadge(group, new THREE.Vector3(side * 1.004, 1.047, 0.805).addScaledVector(axis, 0.122), axis, up, 0.021);
  }
});

test('the four fallback hub emblems roll with the wheels and fade with the body', () => {
  const model = fallback();
  const checkWheels = (up: THREE.Vector3) => {
    model.group.updateMatrixWorld(true);
    for (const z of [-1.285, 1.285]) for (const side of [-1, 1]) {
      checkBadge(model.group, new THREE.Vector3(side * 1.047, 0.358, z), new THREE.Vector3(side, 0, 0), up, 0.035);
    }
  };
  checkWheels(new THREE.Vector3(0, 1, 0));
  model.animate(0, 0, false, false, 0);
  model.animate(0.358 * 5 * Math.PI, 0, false, false, 0.1);
  checkWheels(new THREE.Vector3(0, 0, 1));
  const uniforms = (name: string) => {
    const material = (model.group.getObjectByName(name) as THREE.Mesh<THREE.BufferGeometry, THREE.Material>).material;
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    return shader.uniforms.uSoraModelOpacity!;
  };
  const opacity = uniforms('Coupe chrome');
  assert.equal(opacity, uniforms('Coupe paint'));
  model.setOpacity(0.32);
  assert.equal(opacity.value, 0.32);
  model.setOpacity(1);
  assert.equal(opacity.value, 1);
});
