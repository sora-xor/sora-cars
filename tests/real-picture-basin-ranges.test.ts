import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import * as THREE from 'three';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { FarLand } from '../src/game/three/period-city/far-land';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { basinRanges } from '../src/game/three/real/basin-ranges';

test('the eastern range drops to a notch over the pond and has three distinct depths', () => {
  const mesh = basinRanges('kasuga', true), geometry = mesh.geometry;
  const positions = geometry.getAttribute('position'), ink = geometry.getAttribute('ink');
  const layers = new Set<number>();
  let peak = 0, saddle = 0;
  for (let i = 0; i < positions.count; i++) {
    const x = -1100 - positions.getX(i), z = positions.getZ(i);
    const radius = Math.hypot(x, z), altitude = (positions.getY(i) - 86) / radius;
    assert.ok(Number.isFinite(altitude) && radius > 4000);
    layers.add(ink.getX(i));
    if (ink.getY(i) < 1 || x <= 0) continue;
    if (Math.abs(z / x - .16) < .05) peak = Math.max(peak, altitude);
    if (Math.abs(z / x + .31) < .05) saddle = Math.max(saddle, altitude);
  }
  assert.deepEqual([...layers], [0, 1, 2]);
  assert.ok(peak > .21 && peak < .31 && saddle + .075 < peak);
  assert.ok(geometry.getIndex()!.array.every(i => i >= 0 && i < positions.count));
  assert.equal(mesh.frustumCulled, false);
  geometry.dispose(); mesh.material.dispose();
});

test('Real owns and disposes a single range per basin and respects the campaign season', () => {
  const saved = getPicture();
  try {
    for (const [id, basin] of [['nara-1986', 'kasuga'], ['irohazaka-1986', 'daiya'], ['aizu-wakamatsu-1986', 'aizu']] as const) {
      const plan = (summer: boolean) => streetScene(id, summer, true)!.distant.find(item => item.land)!.land!;
      assert.equal(plan(false).basin, basin);
      setPicture('clean');
      const plain = new FarLand(plan(false));
      assert.equal(plain.group.children.length, 2);
      plain.dispose();
      setPicture('real');
      const land = new FarLand(plan(true));
      const mesh = land.group.getObjectByName('Basin ranges ' + basin) as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
      assert.equal(land.group.children.length, 3);
      assert.equal(mesh.material.uniforms.autumn!.value, 0);
      let freed = 0;
      for (const resource of [mesh.material, mesh.geometry]) resource.addEventListener('dispose', () => freed++);
      land.update(.38);
      assert.equal(mesh.material.uniforms.daylight!.value, .38);
      land.dispose();
      assert.equal(freed, 2);
    }
  } finally { setPicture(saved); }
});

test('town banks support the last row of trees then return below the neighbouring street', async t => {
  const { module: terrain } = await runnerImport<typeof import('../src/game/three/terrain')>(
    fileURLToPath(new URL('../src/game/three/terrain.ts', import.meta.url)));
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  const poses = [0, 5, 10].map(p => ({ p, x: 0, z: p, y: 0, width: 5, heading: 0 }));
  const banks = terrain.createTerrain(poses, 2, (_, side) => side > 0, 'autumn', 'town');
  assert.equal(banks.children.length, 1);
  const mesh = banks.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  const p = mesh.geometry.getAttribute('position');
  let roots = 0, foot = 0;
  for (let i = 0; i < p.count; i++) {
    const d = Math.abs(p.getX(i)) - 5;
    assert.ok(d <= 72);
    if (d === 53) {
      roots++;
      assert.ok(Math.abs(p.getY(i) - terrain.terrainHeightAt(d, p.getZ(i), -1)) < .001);
    }
    if (d === 72) { foot++; assert.ok(p.getY(i) < 0); }
  }
  assert.ok(roots > 0 && foot === roots);
  mesh.material.dispose(); mesh.geometry.dispose();
});
