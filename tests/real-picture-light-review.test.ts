import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import v8 from 'node:v8';
import test from 'node:test';
import * as THREE from 'three';
import { RealLighting, type RealLightApply, type RealLightTargets } from '../src/game/three/real/light';
import { realLightFrame, type RealLightInput } from '../src/game/three/real/light-moods';
import { RealSky } from '../src/game/three/real/light-sky';
import { realLight } from '../src/game/three/real/light-state';
import { SceneCensus } from '../src/game/three/real/scene-census';
import { setPicture } from '../src/game/three/graphics';

// Round 27 LIGHT pass 4: the independent review's findings in LIGHT's files.

test('review #1: chunks streaming in faster than a census walk still get their static marks (the wait is not restarted)', async () => {
  const { StaticShadowCasters } = await import('../src/game/three/real/light-casters');
  const { periodCityAttachments } = await import('../src/game/three/period-city/attachments');
  const { isStaticCaster } = await import('../src/game/three/real/shadows');
  const scene = new THREE.Scene(), light = new THREE.DirectionalLight();
  light.castShadow = true; light.shadow.mapSize.set(1536, 1536);
  Object.assign(light.shadow.camera, { left: -48, right: 48, top: 60, bottom: -36, near: 1, far: 190 });
  scene.add(light, light.target);
  const box = (name: string) => { const m = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); m.name = name; m.castShadow = true; return m; };
  const city = new THREE.Group();
  city.add(box('Period city 1 wall'));
  for (let i = 0; i < 60; i++) city.add(new THREE.Object3D());
  scene.add(city);
  const casters = new StaticShadowCasters(), layers = new THREE.Camera().layers.mask;
  casters.update(scene, light, [], 8, .002, false, layers);
  // A walk takes four frames or so; a chunk streams in every second frame (city chunks at speed: about one a walk).
  const census = new SceneCensus(1 << 4, 4, 8);
  census.full(scene);
  const roofs: { roof: THREE.Mesh; frame: number }[] = [];
  let firstMarked = -1;
  try {
    for (let frame = 0; frame < 80; frame++) {
      if (frame % 2 === 0 && frame < 60) {
        const roof = box(`Period city ${frame} roof`);
        city.add(roof); periodCityAttachments.value++;
        roofs.push({ roof, frame });
      }
      casters.update(scene, light, [], 8, .002, false, layers);
      census.step(scene);
      if (firstMarked < 0 && isStaticCaster(roofs[0]!.roof)) firstMarked = frame;
    }
    assert.ok(firstMarked >= 1 && firstMarked <= 16, `the first chunk marked within a few walks while others keep coming (frame ${firstMarked})`);
    const unmarked = roofs.filter(({ roof }) => !isStaticCaster(roof)).map(({ frame }) => frame);
    assert.deepEqual(unmarked, [], 'every chunk marked once the stream calms');
  } finally {
    census.release(); casters.update(scene, light, [], 0, 0, false, layers);
  }
});

/** A frame's targets with world.ts's own objects (nothing draws: the sky's GPU update is stubbed). */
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

test('review #2: the golden hours publish the lamps\' glow at the lens (their halos) beside the 0 they throw', () => {
  const golden: RealLightApply = { daylight: 1, sunElevation: .1, night: 'mountain', weather: 0, golden: 1, dawn: 0, lampsOn: 1,
    keyDirection: new THREE.Vector3(.4, .2, .2).normalize(), wet: 0, time: 0, height: 720 };
  const frame = realLightFrame(golden);
  assert.ok(frame.lampIntensity === 0 && frame.lampLens > 0, `golden: thrown ${frame.lampIntensity}, lens ${frame.lampLens}`);
  setPicture('real');
  const scene = new THREE.Scene(), lighting = new RealLighting({ domElement: {} } as unknown as THREE.WebGLRenderer, scene);
  lighting.sky.update = () => false;
  const saved = { intensity: realLight.lamps.intensity, lens: realLight.lamps.lens };
  try {
    lighting.apply(golden, targets(scene));
    assert.equal(realLight.lamps.intensity, 0, 'no light thrown');
    assert.ok(Math.abs(realLight.lamps.lens - frame.lampLens) < 1e-9, `the lens glows as its halo: ${realLight.lamps.lens}`);
  } finally {
    lighting.dispose(); setPicture('pixel');
    realLight.lamps.intensity = saved.intensity; realLight.lamps.lens = saved.lens;
  }
});

/** A sky whose GPU steps are recorded instead of drawn (nothing here has a WebGL context). */
function recordingSky(sky: RealSky, calls: string[]): void {
  const s = sky as unknown as Record<string, unknown>;
  s.drawCube = (index: number, sun: number) => { (s.beginCube as (sun: number) => void).call(sky, sun); calls.push(`cube ${index}`); };
  s.drawEnvironmentSource = () => { calls.push('source'); };
  s.drawFace = (index: number) => { calls.push(`face ${index}`); };
  s.drawEnvironmentFace = () => { calls.push('envface'); };
  s.filterEnvironment = () => { calls.push('filter'); s.environmentTarget ??= { texture: new THREE.Texture(), dispose() {} }; };
  s.blendEnvironment = (share: number) => { calls.push(`blend ${share.toFixed(3)}`); };
}

test('review #3: when only the twilight\'s hold moves, the background is drawn again and the environment kept', () => {
  const calls: string[] = [];
  const sky = new RealSky({ domElement: {} } as unknown as THREE.WebGLRenderer);
  recordingSky(sky, calls);
  const dusk: RealLightInput = { daylight: .3, sunElevation: -.02, night: 'mountain', weather: 0, golden: 0, dawn: 0, lampsOn: 1 };
  const light = new THREE.Vector3(.9, -.02, .3).normalize();
  const run = (frame: ReturnType<typeof realLightFrame>, time: number) => {
    calls.length = 0;
    for (let i = 0; i < 60; i++) {
      sky.update(frame, light, 0, false, time + i / 60);
      if (sky.render()) { while (sky.fading) sky.render(); return [...calls]; }
    }
    throw new Error('no swap');
  };
  try {
    const frame = realLightFrame(dusk);
    sky.hold = 0;
    sky.update(frame, light, 0, false, 0); sky.render();
    sky.hold = 1.5;
    const held = run(frame, 10);
    assert.equal(held.filter(c => c.startsWith('face ')).length, 6, `the background's six faces: ${held}`);
    assert.deepEqual(held.filter(c => c === 'envface' || c === 'filter' || c.startsWith('blend')), [],
      'no environment face, filter or blend: the environment never reads the hold');
    // The weather turning still rebuilds the environment.
    const rain = run(realLightFrame({ ...dusk, weather: 1 }), 20);
    assert.equal(rain.filter(c => c === 'envface').length, 6, `${rain}`);
    assert.ok(rain.includes('filter') && rain.some(c => c.startsWith('blend')));
  } finally { sky.dispose(); }
});

/** The bytes V8 has allocated so far (node 22 and later report it; typed here). */
const allocated = () => (v8.getHeapStatistics() as unknown as { total_allocated_bytes: number }).total_allocated_bytes;

test('review #4: a light frame allocates little (its mixes reused) and stays pure (no frame shares a colour with another)', () => {
  const inputs: RealLightInput[] = [
    { daylight: 0, sunElevation: -.3, night: 'city', weather: 1, golden: 0, dawn: 0, lampsOn: 1 },
    { daylight: .3, sunElevation: -.02, night: 'mountain', weather: 0, golden: 0, dawn: 0, lampsOn: 1 },
    { daylight: 1, sunElevation: .1, night: 'mountain', weather: 0, golden: 1, dawn: 0, lampsOn: 0 },
  ];
  for (const input of inputs) {
    for (let i = 0; i < 3000; i++) realLightFrame(input);
    const before = allocated();
    for (let i = 0; i < 3000; i++) realLightFrame(input);
    const perFrame = (allocated() - before) / 3000;
    // (Before: some 10-13 kB a frame, two fresh 33-field mixes and their colours; now the frame record itself.)
    assert.ok(perFrame < 7000, `daylight ${input.daylight}: ${perFrame.toFixed(0)} bytes a frame`);
  }
  const night = realLightFrame(inputs[0]!), copy = JSON.stringify(night);
  const day = realLightFrame(inputs[2]!);
  assert.equal(JSON.stringify(night), copy, 'the night\'s frame unchanged by the next');
  for (const field of ['overcast', 'cityGlow', 'giFill', 'fillSky', 'fillGround', 'keyColour', 'white'] as const) {
    assert.notEqual(night[field], day[field], `${field} not shared`);
  }
});

test('review #5: the sky shader\'s notes give the cloud layers the heights it draws them at', () => {
  const glsl = readFileSync(new URL('../src/game/three/real/light-sky-glsl.ts', import.meta.url), 'utf8');
  const drawn = new Set([...glsl.matchAll(/skyLayer\(dir\.y, ([\d.]+)\)/g)].map(m => Number(m[1])));
  const noted = [...glsl.matchAll(/ - (?:cumulus|altocumulus|cirrus) ([\d.]+) km up/g)].map(m => Number(m[1]));
  assert.equal(noted.length, 3);
  for (const height of noted) assert.ok(drawn.has(height), `noted at ${height} km; drawn at ${[...drawn]}`);
  const lit = /lit side at ([\d.]+), ([\d.]+) and ([\d.]+) km/.exec(glsl);
  assert.ok(lit && lit.slice(1).every(h => drawn.has(Number(h))), `${lit?.[0]}`);
});
