import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { PeriodCityLayout } from '../src/game/three/period-city/layout';
import { SkyView } from '../src/game/three/real/light-skyview';
import { StreetPlanes } from '../src/game/three/real/car-probe';
import { illustratedPart, paintEnamel, updateEnamelLights } from '../src/game/three/real/car-enamel';
import { realFrame, releaseRealLocalProbe, useRealLocalProbe } from '../src/game/three/real/frame';

// Two different heights and setbacks on a raised stretch of street.
function town(grade = 0) {
  const poses = Array.from({ length: 81 }, (_, i) =>
    ({ p: i * 5, x: 0, y: 21 + (i * 5 - 120) * grade, z: i * 5, heading: 0, width: 4 }));
  const lots = [{ x: 13, storeys: 2 }, { x: -9, storeys: 3 }].map(lot =>
    ({ ...lot, p: 120, z: 120, width: 40, base: 21, row: 1 }));
  return { course: { circuit: false, length: 400, poses }, lots } as unknown as PeriodCityLayout;
}

test('car probe projects each facade from the actual capture position, including subcell motion and open road', t => {
  const sky = new SkyView(), section = new StreetPlanes();
  t.after(() => sky.release());
  sky.update(town(), 70, 1, .35, .35);
  for (const x of [-2.125, -.01, 0, .01, .54, 1, 1.38, 2.251]) {
    section.update(new THREE.Vector3(x, 22.1, 121));
    assert.ok(section.walls.clone().sub(new THREE.Vector4(1, 0, 13 - x, 9 + x)).length() < .001);
    assert.ok(section.roofs.clone().sub(new THREE.Vector4(6.3, 9.5, 1, 1)).length() < .04);
  }
  section.update(new THREE.Vector3(1, 22.1, 70));
  assert.deepEqual(section.roofs.toArray(), [0, 0, 0, 0]);
  section.update(new THREE.Vector3(1000, 22.1, 120));
  assert.deepEqual(section.walls.toArray(), [0, 0, 0, 0]);
});

test('road reflection follows the signed grade and resets on leaving the pass', t => {
  const sky = new SkyView(), section = new StreetPlanes();
  t.after(() => sky.release());
  for (const grade of [.125, -.125]) {
    sky.update(town(grade), 70, 1, .35, .35);
    section.update(new THREE.Vector3(1, 22.1, 120));
    assert.ok(section.road.clone().sub(new THREE.Vector4(0, 1, -grade, 1.1)).length() < .005);
  }
  section.update();
  assert.deepEqual(section.road.toArray(), [0, 1, 0, 1.1]);
});

test('glass and clear coat share the same street even as the car moves ahead of the probe', t => {
  const sky = new SkyView();
  const make = () => ({ ...THREE.ShaderLib.physical, uniforms: {} }) as THREE.WebGLProgramParametersWithUniforms;
  const glass = make(), body = make(), car = new THREE.Group();
  illustratedPart('glass').compile(glass);
  paintEnamel(body);
  const capture = { position: new THREE.Vector3(2, 22.1, 117), radius: 24, texture: new THREE.Texture() };
  const source = () => capture;
  t.after(() => {
    sky.release();
    releaseRealLocalProbe(source);
    updateEnamelLights(realFrame);
    capture.texture.dispose();
  });
  const frame = { ...realFrame, cars: [car], playerSlot: 0 };
  sky.update(town(), 70, 1, .35, .35);
  useRealLocalProbe(source);
  for (const z of [117, 120, 124]) {
    car.matrixWorld.makeTranslation(-1, 21, z);
    updateEnamelLights(frame);
    assert.deepEqual(body.uniforms.soraStreetWalls!.value.toArray(), [1, 0, 11, 11]);
  }
  for (const field of ['soraStreetProbe', 'soraStreetWalls', 'soraStreetRoofs', 'soraStreetRoad'])
    assert.equal(glass.uniforms[field], body.uniforms[field]);
  releaseRealLocalProbe(source);
  updateEnamelLights(frame);
  assert.deepEqual(glass.uniforms.soraStreetWalls!.value.toArray(), [0, 0, 0, 0]);
  assert.deepEqual(glass.uniforms.soraStreetRoofs!.value.toArray(), [0, 0, 0, 0]);
});
