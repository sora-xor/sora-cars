import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { driverHair } from '../src/game/three/real/car-driver';
import { driverRegistration } from '../src/game/three/real/driver-finish';
import { illustratedPart, updateEnamelLights } from '../src/game/three/real/car-enamel';
import { realFrame } from '../src/game/three/real/frame';
import { dressDriver } from '../src/game/three/real/driver-seat';

test('the footwell uses its own leather and normal maps without loading facial textures', () => {
  const driver = new THREE.Group();
  const face = new THREE.MeshStandardMaterial({ name: 'GenericDriver.body' });
  const shoe = new THREE.MeshStandardMaterial({
    name: 'GenericDriver.shoes01', map: new THREE.Texture(), normalMap: new THREE.Texture(),
  });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), [face, shoe]);
  driver.add(mesh);
  const fade = { value: .71 };
  const programs = new Map<string, string | undefined>();
  dressDriver(driver, 0, new THREE.Matrix4(), undefined, fade, (material, opacity, extra) => {
    assert.equal(opacity, fade);
    programs.set(material.name, extra?.key);
  }, true);
  assert.equal(programs.get(face.name), 'sora-illustrated-portrait');
  assert.ok(programs.has(shoe.name));
  assert.equal(programs.get(shoe.name), undefined);
  assert.notEqual(mesh.material[1], shoe);
  assert.equal(mesh.material[1]!.map, shoe.map);
  assert.equal(mesh.material[1]!.normalMap, shoe.normalMap);
});

test('swept locks fit the seated head and share geometry across the field', () => {
  const first = driverHair(), second = driverHair();
  assert.notEqual(first, second);
  assert.equal(first.geometry, second.geometry);
  assert.equal(first.material, second.material);
  const geometry = first.geometry;
  geometry.computeBoundingBox();
  const box = geometry.boundingBox!;
  assert.ok(box.min.x > -.49 && box.max.x < -.22);
  assert.ok(box.min.y > .98 && box.max.y < 1.21);
  assert.ok(box.min.z > -.36 && box.max.z < -.055);
  const positions = geometry.getAttribute('position');
  assert.equal(geometry.getAttribute('color').count, positions.count);
  const face = new THREE.Triangle(), index = geometry.getIndex()!;
  assert.ok(index.count > 0 && index.count < 1800);
  for (let i = 0; i < index.count; i += 3) {
    face.a.fromBufferAttribute(positions, index.getX(i));
    face.b.fromBufferAttribute(positions, index.getX(i + 1));
    face.c.fromBufferAttribute(positions, index.getX(i + 2));
    assert.ok(face.getArea() > 0);
  }
});

test('swept fringe leaves both eyes open and maps fibres along the hair', () => {
  const mesh = driverHair();
  const uv = mesh.geometry.getAttribute('uv');
  const points = mesh.geometry.getAttribute('position');
  assert.equal(uv.count, points.count);
  let roots = 0, tips = 0;
  for (let i = 0; i < uv.count; ++i) {
    const u = uv.getX(i), t = uv.getY(i);
    assert.ok(u >= 0 && u <= 1 && t >= 0 && t <= 1);
    if (t === 0) { roots++; assert.ok(points.getY(i) > 1.12); }
    if (t === 1) { tips++; assert.ok(points.getY(i) < 1.14); }
  }
  assert.ok(roots > 0 && tips === roots);
  // Trace from the front glass to the measured eye openings in head space,
  // including the corners. Test opaque geometry, even the feathered ends.
  for (const side of [-1, 1]) for (const across of [-.012, 0, .012]) {
    const eye = new THREE.Vector3(-.3528 + side * .03152 + across, 1.0858, 0);
    const ray = new THREE.Raycaster(eye, new THREE.Vector3(0, 0, -1), 0, .123);
    assert.equal(ray.intersectObject(mesh).length, 0);
  }
});

test('the club jacket borrows the car emblem, with an independent cache entry for an unbadged shirt', () => {
  const patch = new THREE.Texture();
  const shirt = illustratedPart('shirt'), club = illustratedPart('shirt', undefined, 0, undefined, patch);
  assert.notEqual(club.key, shirt.key);
  for (const part of [shirt, club, illustratedPart('portrait', undefined, 0, undefined, patch)]) {
    const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
    part.compile(shader);
    assert.equal(shader.uniforms.soraClubPatch?.value, part === club ? patch : undefined);
    assert.equal(shader.fragmentShader.includes('#define DRIVER_CLUB_PATCH'), part === club);
  }
  patch.dispose();
});

test('the driver skin registers to the real eye joints and lips without sampling the adjacent face', () => {
  const landmarks = [[-30,42,71],[-30,38,74],[-32,37,71],[-30,36,75],[-31,44,68],[-32,43,68]];
  for (let slot = 0; slot < 8; slot++) {
    const id = slot % landmarks.length;
    const [left, right, lips] = landmarks[id]!;
    const [x, y, su, sv] = driverRegistration(slot);
    const xr = x - (id * 256 + 128);
    assert.ok(Math.abs(xr - .03152 * su - left!) < .01);
    assert.ok(Math.abs(xr + .03152 * su - right!) < .01);
    assert.ok(Math.abs(y + .0728 * sv - (6 * 384 + 192) - lips!) < .01);
    // Keep a half texel of clearance at the coarsest sampled mip.
    assert.ok(Math.abs(xr) + 104 + 8 < 128);
    assert.ok(Math.abs(y - (6 * 384 + 192)) + 128 + 8 < 192);
    const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
    illustratedPart('portrait', undefined, slot).compile(shader);
    assert.deepEqual(shader.uniforms.soraCast!.value.toArray(), [x,y,su,sv]);
    assert.equal(shader.uniforms.soraCastReady!.value, 0, 'a missing atlas keeps the original skin');
  }
});

test('driver parts follow one pose and the player jacket follows seat changes without recompiling', () => {
  function finish(name: Parameters<typeof illustratedPart>[0], slot: number) {
    const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
    illustratedPart(name, undefined, slot).compile(shader);
    return shader;
  }
  const first = finish('shirt', 1), second = finish('shirt', 6);
  assert.equal(first.vertexShader, finish('portrait', 1).vertexShader);
  assert.equal(first.vertexShader, finish('locks', 1).vertexShader);
  assert.notEqual(first.vertexShader, finish('glass', 1).vertexShader);
  assert.equal(first.uniforms.soraPlayer, second.uniforms.soraPlayer);
  try {
    updateEnamelLights({ ...realFrame, playerSlot: 6 });
    assert.equal(second.uniforms.soraPlayer!.value, second.uniforms.soraSlot!.value);
    updateEnamelLights({ ...realFrame, playerSlot: 1 });
    assert.equal(first.uniforms.soraPlayer!.value, first.uniforms.soraSlot!.value);
    assert.notEqual(second.uniforms.soraPlayer!.value, second.uniforms.soraSlot!.value);
  } finally { updateEnamelLights(realFrame); }
});
