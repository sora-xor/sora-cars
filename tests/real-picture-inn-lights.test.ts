import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import type { PeriodLot } from '../src/game/three/period-city/layout';
import { innGallery } from '../src/game/three/period-city/town-eaves';
import { realMetalShader } from '../src/game/three/real/city';
import { worldGi } from '../src/game/three/world-gi';

test('the lamp spill on the window frames follows the same live sources as the wall and fades before the distant row', () => {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} as Record<string, THREE.IUniform> };
  realMetalShader(shader);
  assert.equal(shader.uniforms.soraGiLevel, worldGi.level);
  assert.equal(shader.uniforms.soraGiEmitters, worldGi.emitters);
  assert.match(shader.fragmentShader, /rcEmitters\(at, n, normalize\(cameraPosition - at\)/);
  assert.match(shader.fragmentShader, /1\. - smoothstep\(48\., 80\., length\(vViewPosition\)\)/);
});

test('Yumoto blinds leave real openings above the hand rail and never duplicate the Nikkō reed shades', () => {
  const gallery = (district: 'nikko' | 'onsen', seed: number) => {
    const lot: PeriodLot = {
      id: 'test', district, seed, typology: 'ryokan', width: 13, depth: 8, side: 1, storeys: 3,
      base: 0, rise: 0, p: 0, row: 1, x: 0, z: 0, yaw: 0, clearance: 4,
      footprint: { x: 0, z: 4, yaw: 0, halfX: 6.5, halfZ: 4 },
    };
    const b = new CityMeshBuilder(0, 0);
    innGallery(b, lot, 1, 3.2, 5);
    const meshes = b.finish();
    const frame = meshes.get('metal')!.getAttribute('position');
    const drops = new Map<number, number[]>();
    for (let i = 0; i < frame.count; i += 4) {
      if (frame.getZ(i) >= 0) continue;
      assert.ok(frame.getZ(i) > -1.15 && frame.getY(i) > 3.2 + .95 && frame.getY(i) <= 3.2 + 2.45);
      const x = frame.getX(i);
      if (Math.abs(frame.getY(i + 2) - frame.getY(i) - .066) > .00001) continue;
      const heights = drops.get(x) ?? [];
      heights.push(frame.getY(i));
      drops.set(x, heights);
    }
    for (const heights of drops.values()) {
      assert.ok(heights.length >= 5 && heights.length <= 12);
      for (let i = 1; i < heights.length; i++) assert.ok(heights[i - 1]! - heights[i]! > .09);
    }
    for (const mesh of meshes.values()) mesh.dispose();
    return drops;
  };
  let shades = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const first = gallery('onsen', seed);
    assert.deepEqual(gallery('onsen', seed), first);
    assert.equal(gallery('nikko', seed).size, 0);
    shades += first.size;
  }
  assert.ok(shades > 0 && shades < 30);
});
