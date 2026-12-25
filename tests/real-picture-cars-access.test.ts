import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { coupeOcclusion, loadCoupeOcclusion, shadeCoupe } from '../src/game/three/real/car-access';
import { paintEnamel, illustratedPart } from '../src/game/three/real/car-enamel';

const directory = new URL('../public/assets/models/sora-ae86/', import.meta.url);
const pack = () => Uint8Array.from(readFileSync(new URL('occlusion.bin', directory))).buffer;

test('every shell, moulding and upholstery batch has one linear byte per original vertex', () => {
  const bytes = pack();
  const bind = coupeOcclusion(bytes)!;
  const { records } = JSON.parse(readFileSync(new URL('shadow-indices.json', directory), 'utf8'));
  let parts = 0;
  for (const { key, vertexCount, sourceIndexCount } of records) {
    const surface = new THREE.BufferGeometry();
    surface.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vertexCount * 3), 3));
    surface.setIndex(new THREE.BufferAttribute(new Uint32Array(sourceIndexCount), 1));
    bind(key, surface);
    const shade = surface.getAttribute('soraOcclusion');
    if (/:(Primary|Secondary|Trim[12]|Seatbelt|Interior(Plastic2?)?|SteeringWheel)$/.test(key)) {
      parts++;
      assert.ok(shade, key);
      assert.equal(shade.count, vertexCount);
      assert.equal(shade.itemSize, 1);
      assert.equal(shade.array.buffer, bytes, 'do not allocate a second copy per car');
      assert.ok(shade.normalized && shade.array instanceof Uint8Array);
      assert.ok(shade.array.some(x => x < 65) && shade.array.some(x => x > 130), key);
    } else assert.equal(shade, undefined);
    surface.dispose();
  }
  assert.equal(parts, 11);
});

test('old, truncated and mismatched vehicle packs leave the original mesh usable', async t => {
  const bytes = pack();
  const bind = coupeOcclusion(bytes)!;
  const mesh = new THREE.BoxGeometry();
  bind('-1:false:false:Primary', mesh);
  assert.equal(mesh.hasAttribute('soraOcclusion'), false);
  mesh.dispose();
  assert.equal(coupeOcclusion(bytes.slice(0,-1)), undefined);
  const data = new Uint8Array(bytes);
  data[20] = 90;
  assert.equal(coupeOcclusion(bytes), undefined);
  data[4] = 0;
  assert.equal(coupeOcclusion(bytes), undefined);
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('offline'); });
  assert.equal(await loadCoupeOcclusion('/'), undefined);
});

test('the packed shell retains its paint and trim hooks, with a separate program from a replacement part', () => {
  for (const compile of [paintEnamel, illustratedPart('moulding').compile]) {
    const material = new THREE.MeshStandardMaterial();
    material.onBeforeCompile = compile;
    const previous = material.customProgramCacheKey();
    shadeCoupe(material);
    const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as Parameters<typeof compile>[0];
    material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    assert.notEqual(material.customProgramCacheKey(), previous);
    assert.ok(shader.uniforms.soraEnamel && shader.uniforms.soraLamps);
    assert.ok(shader.vertexShader.includes('vCarAccess = 1. - soraOcclusion;'));
    assert.ok(shader.fragmentShader.includes('#define SORA_CAR_ACCESS'));
    assert.ok(shader.fragmentShader.includes('access = vCarAccess;'));
    material.dispose();
  }
});
