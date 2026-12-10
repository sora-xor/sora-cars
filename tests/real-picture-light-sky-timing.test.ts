import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { RealLighting, type RealLightApply, type RealLightTargets } from '../src/game/three/real/light';
import { realLightFrame, type RealLightInput } from '../src/game/three/real/light-moods';
import { RealSky } from '../src/game/three/real/light-sky';
import { setPicture } from '../src/game/three/graphics';

/** A sky whose GPU steps are recorded instead of drawn (nothing here has a WebGL context). */
function recordingSky(sky: RealSky, calls: string[]): void {
  const s = sky as unknown as Record<string, unknown>;
  s.drawCube = (_index: number, sun: number) => { (s.beginCube as (sun: number) => void).call(sky, sun); calls.push('cube'); };
  s.drawEnvironmentSource = () => { calls.push('source'); };
  s.drawFace = (_index: number, face: number, from: number, to: number) => { calls.push(from === 0 && to === 1 ? 'face' : `strip ${face}`); };
  s.drawEnvironmentFace = () => { calls.push('envface'); };
  s.filterEnvironment = () => { calls.push('filter'); s.environmentTarget ??= { texture: new THREE.Texture(), dispose() {} }; };
}
const day: RealLightInput = { daylight: 1, sunElevation: .5, night: 'city', weather: 0, golden: 0, dawn: 0, lampsOn: 0 };
const light = new THREE.Vector3(.4, .8, .2).normalize();
/** A spread rebuild's GPU steps after its lookup, one a frame. */
const SPREAD = [...Array(6).fill('face'), ...Array(6).fill('envface'), 'filter'];

test('round 27 light (review 3 #16): a sky rebuild\'s GPU work is drawn by render(), never by update()', () => {
  const calls: string[] = [];
  const sky = new RealSky({ domElement: {} } as unknown as THREE.WebGLRenderer);
  recordingSky(sky, calls);
  try {
    // The first sky: update queues it whole, render draws it.
    sky.update(realLightFrame(day), light, 1, false, 0);
    assert.deepEqual(calls, [], 'the first update draws nothing');
    assert.equal(sky.render(), true, 'render draws the queued sky');
    assert.deepEqual(calls, ['cube', 'source', 'filter']);
    calls.length = 0;
    // The weather turns: a spread rebuild. Its lookup is the CPU's (update); every GPU step is render's, one a frame.
    const rain = realLightFrame({ ...day, weather: 1 });
    let finished = false, frames = 0;
    for (; frames < 60 && !finished; frames++) {
      const before: number = calls.length;
      sky.update(rain, light, 1, false, 10 + frames / 60);
      assert.equal(calls.length, before, `update drew nothing (frame ${frames})`);
      finished = sky.render();
      assert.ok(calls.length - before <= 1, 'a spread rebuild draws one step a frame');
    }
    assert.ok(finished, 'the rebuild finished');
    assert.deepEqual(calls, [...SPREAD], 'the hidden cube a face a frame, the environment source a face a frame, then the filter');
    assert.equal(frames >= SPREAD.length, true, 'spread over frames');
    calls.length = 0;
    assert.equal(sky.render(), false, 'nothing left to draw');
    sky.update(rain, light, 1, false, 20);
    assert.equal(sky.render(), false, 'an unchanged sky queues nothing');
    assert.deepEqual(calls, []);
  } finally { sky.dispose(); }
});

function targets(scene: THREE.Scene): RealLightTargets {
  const keyLight = new THREE.DirectionalLight();
  keyLight.position.set(10, 20, 5); keyLight.castShadow = true;
  scene.add(keyLight, keyLight.target);
  return {
    scene, camera: new THREE.PerspectiveCamera(), keyLight, fill: new THREE.HemisphereLight(), fog: new THREE.FogExp2(0, 0),
    lampPools: [], lampPoolsLit: () => false, lampDistance: () => Infinity, shopLights: [], lampHeads: [],
    paintedSky: { setEnabled() {} }, headLights: [], farLamps: new THREE.Object3D(), cars: [],
  };
}

test('round 27 light (review 3 #16): apply draws only the first sky; drawSky draws a rebuild and swaps the background', () => {
  setPicture('real');
  const calls: string[] = [];
  const scene = new THREE.Scene(), t = targets(scene);
  const lighting = new RealLighting({ domElement: {} } as unknown as THREE.WebGLRenderer, scene);
  recordingSky(lighting.sky, calls);
  const input = (weather: number, time: number): RealLightApply => ({ ...day, weather, keyDirection: light, wet: 0, time, height: 720 });
  try {
    lighting.apply(input(0, 0), t);
    assert.deepEqual(calls, ['cube', 'source', 'filter'], 'the first sky is drawn at once (before any program compiles)');
    const first = scene.background;
    assert.equal(first, lighting.sky.background.texture);
    calls.length = 0;
    let frames = 0;
    for (; frames < 60 && scene.background === first; frames++) {
      const before: number = calls.length;
      lighting.apply(input(1, 10 + frames / 60), t);
      assert.equal(calls.length, before, 'apply (before the frame timer) draws nothing');
      lighting.drawSky(scene);
    }
    assert.notEqual(scene.background, first, 'the finished rebuild swaps the visible sky');
    assert.equal(scene.background, lighting.sky.background.texture);
    assert.deepEqual(calls, [...SPREAD]);
  } finally {
    lighting.dispose();
    setPicture('pixel');
  }
});

test('round 27 light (review 3 #16): world.ts draws the sky after the real pass begins its frame, before the frame renders', () => {
  const world = readFileSync(new URL('../src/game/three/world.ts', import.meta.url), 'utf8');
  const begin = world.indexOf('this.real.beginFrame();'), sky = world.indexOf('this.realRig?.drawSky(this.scene)');
  const render = world.indexOf('.render(this.scene, this.camera, this.output.width, this.output.height, time)');
  assert.ok(begin > 0 && sky > begin && render > sky, 'beginFrame, then drawSky, then the frame');
});
