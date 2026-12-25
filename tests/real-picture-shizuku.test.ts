import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { StreetWalkers } from '../src/game/three/period-city/walkers';
import { SPRITE_LADDER_ROWS } from '../src/game/three/period-city/street-sprites';
import { finishWalkers } from '../src/game/three/real/walker-finish';
import { wetEyes } from '../src/game/three/period-city/shizuku';

const model = (asset: string) => async () => {
  const path = new URL('../public/assets/models/' + asset + '.glb', import.meta.url);
  return decodeModel(new Uint8Array(await readFile(path)).buffer);
};
const eyes = model('shizuku/orbits');

test('the wet shell rolls under both moving lids and maintains winding after compression', async t => {
  const surface = await eyes();
  t.after(() => surface.dispose());
  const p = surface.getAttribute('position'), key = surface.getAttribute('_finish'), indices = surface.index!;
  const white = surface.getAttribute('_surface');
  const sides = [0, 0];
  for (let k = 0; k < p.count; k++) {
    const e = (1000 * Math.abs(p.getX(k)) - 32) / 16.5;
    const span = 1 - e * e;
    assert.ok(span > 0);
    const top = 1.2 * e + 5.22 * span ** .73 * (1 - .11 * e);
    const bottom = 1.2 * e - 4.08 * span ** .8 * (1 + .10 * e);
    const y = 1000 * p.getY(k);
    const squeeze = Math.min(.94, 1 - .5 / (top - bottom));
    assert.ok(Math.abs(y - bottom - white.getZ(k) * (top - bottom)) < .01);
    assert.ok(Math.abs(1000 * key.getY(k) - 1.46 * span + squeeze * (y - bottom)) < .01);
    assert.ok(key.getX(k) > 0 && key.getX(k) < .0035);
    assert.ok(key.getZ(k) >= 0 && key.getZ(k) <= 1);
    sides[Number(p.getX(k) < 0)]++;
  }
  assert.ok(sides[0] > 2000 && sides[0] === sides[1]);
  for (const closure of [0, .54, 1]) {
    const y = (i: number) => p.getY(i) + closure * key.getY(i);
    for (let k = 0; k < indices.count; k += 3) {
      const a = indices.getX(k), b = indices.getX(k + 1), c = indices.getX(k + 2);
      const area = (p.getX(b) - p.getX(a)) * (y(c) - y(a)) - (p.getX(c) - p.getX(a)) * (y(b) - y(a));
      assert.ok(area > 0, 'no inverted or degenerate eye triangles during a blink');
    }
  }
});

test('both eyes follow the lashes in one draw, leaving the ordinary portrait intact at distance', async t => {
  const walkers = new StreetWalkers(1, undefined, null, model('hitomi/face'), null, model('nagisa/groom'),
    model('kinu/filaments'), eyes);
  t.after(() => walkers.mesh.dispose());
  await walkers.ready;
  const batch = walkers.mesh.getObjectByName('Kinu / fine hair') as THREE.BatchedMesh;
  const head = walkers.mesh.getObjectByName('Hitomi / street portraits') as THREE.BatchedMesh;
  const cloth = batch.geometry.getAttribute('garment'), pattern = batch.geometry.getAttribute('pattern');
  const { vertexStart, vertexCount } = batch.getGeometryRangeAt(21)!;
  let surface = 0, lashes = 0;
  for (let i = vertexStart; i < vertexStart + vertexCount; i++) {
    assert.equal(cloth.getZ(i), -8);
    assert.equal(cloth.getW(i), 48);
    if (cloth.getY(i) < 0) {
      surface++;
      assert.ok(pattern.getX(i) > 0 && pattern.getX(i) < .0035);
      assert.equal(pattern.getY(i), 0);
    } else {
      assert.ok(pattern.getX(i) >= 3);
      lashes++;
    }
  }
  assert.ok(surface >= 4000 && lashes > 2000);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial(),1);
  t.after(() => { cards.geometry.dispose(); cards.material.dispose(); cards.dispose(); });
  const row = SPRITE_LADDER_ROWS.findIndex(r => r.name === 'office-lady');
  const a = new THREE.InstancedBufferAttribute(new Float32Array([row,0,0,.18]),4);
  const b = new THREE.InstancedBufferAttribute(new Float32Array([0,.84,1,7]),4);
  const view = (z: number) => walkers.update(cards,a,b,{ x:0,z },1,1);
  const colour = new THREE.Vector4();
  view(2);
  assert.equal(batch.getGeometryIdAt(2),21);
  assert.equal(batch.getVisibleAt(2),true);
  assert.deepEqual(head.getMatrixAt(0,new THREE.Matrix4()),batch.getMatrixAt(2,new THREE.Matrix4()));
  head.getColorAt(0,colour);
  const near = colour.w;
  view(12);
  head.getColorAt(0,colour);
  assert.equal(near - colour.w,32768);
  assert.equal(batch.getVisibleAt(2),false);
  assert.equal(head.getVisibleAt(0),true);
});

test('bad or cancelled eye data is released and never removes the original eye', async t => {
  const warnings = t.mock.method(console, 'warn', () => undefined);
  const abort = new AbortController();
  const bad = new THREE.BufferGeometry();
  const release = t.mock.fn();
  bad.addEventListener('dispose',release);
  const load = async () => bad;
  assert.equal(await wetEyes(abort.signal, null), undefined);
  assert.equal(await wetEyes(abort.signal, load), undefined);
  abort.abort();
  assert.equal(await wetEyes(abort.signal, load), undefined);
  assert.equal(warnings.mock.callCount(),1);
  assert.equal(release.mock.callCount(),2);
});

test('the three linear channels of eye detail use a filtered atlas with a procedural fallback', async () => {
  const bytes = await readFile(new URL('../public/assets/models/shizuku/iris.png', import.meta.url));
  assert.equal(bytes.readUInt32BE(16),1024);
  assert.equal(bytes.readUInt32BE(20),1024);
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  finishWalkers(shader);
  const map = shader.uniforms.irisSheet!.value as THREE.Texture;
  assert.equal(map.colorSpace,THREE.NoColorSpace);
  assert.equal(shader.uniforms.irisReady!.value,0);
  assert.match(shader.fragmentShader,/irisReady > \.5/);
  assert.ok(!shader.vertexShader.includes('irisSheet'));
  map.dispose();
});
