import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { RealLighting, type RealLightApply, type RealLightTargets } from '../src/game/three/real/light';
import { configureReal } from '../src/game/three/real/options';
import { setPicture } from '../src/game/three/graphics';

/** A frame's targets with world.ts's own objects (nothing draws: the sky's GPU update is stubbed). */
function targets(scene: THREE.Scene, painted: { enabled: boolean }): RealLightTargets {
  const keyLight = new THREE.DirectionalLight();
  keyLight.position.set(10, 20, 5); keyLight.castShadow = true;
  scene.add(keyLight, keyLight.target);
  return {
    scene, camera: new THREE.PerspectiveCamera(), keyLight, fill: new THREE.HemisphereLight(), fog: new THREE.FogExp2(0, 0),
    lampPools: [], lampPoolsLit: () => false, lampDistance: () => Infinity, shopLights: [], lampHeads: [],
    paintedSky: { setEnabled(enabled: boolean) { painted.enabled = enabled; } }, headLights: [], farLamps: new THREE.Object3D(), cars: [],
  };
}
const input: RealLightApply = { daylight: 1, sunElevation: .5, night: 'city', weather: 0, golden: 0, dawn: 0, lampsOn: 0,
  keyDirection: new THREE.Vector3(.4, .8, .2).normalize(), wet: 0, time: 0, height: 720 };

test('round 26 review3 #21: turning the live sky option off puts back the painted sky and world.ts\'s sky; on takes them again', () => {
  setPicture('real');
  const renderer = { domElement: {} } as unknown as THREE.WebGLRenderer;
  const scene = new THREE.Scene(), painted = { enabled: true }, t = targets(scene, painted);
  const lighting = new RealLighting(renderer, scene);
  lighting.sky.update = () => false;
  try {
    // world.ts's colour until its dusk HDRI loads, which lands after the real sky took over.
    const colour = new THREE.Color('#202449');
    scene.background = colour; scene.environment = null;
    lighting.apply(input, t);
    const real = lighting.sky.background.texture;
    assert.equal(painted.enabled, false, 'the real sky replaces the painted one');
    assert.equal(scene.background, real);
    const hdr = new THREE.Texture();
    scene.background = hdr; scene.environment = hdr;
    lighting.apply(input, t);
    assert.equal(scene.background, real, 'the real sky stays in front of the late HDRI');

    configureReal('light', { sky: 0 });
    lighting.apply(input, t);
    assert.equal(painted.enabled, true, 'off: the painted sky draws again');
    assert.equal(scene.background, hdr, 'off: world.ts\'s background again');
    assert.equal(scene.environment, hdr, 'off: world.ts\'s environment again');
    lighting.apply(input, t);
    assert.equal(painted.enabled, true); assert.equal(scene.background, hdr);

    configureReal('light', { sky: 1 });
    lighting.apply(input, t);
    assert.equal(painted.enabled, false, 'on again: the real sky takes over again');
    assert.equal(scene.background, lighting.sky.background.texture);
    configureReal('light', { sky: 0 });
    lighting.apply(input, t);
    assert.equal(painted.enabled, true); assert.equal(scene.background, hdr); assert.equal(scene.environment, hdr);
  } finally {
    configureReal('light', { sky: 1 });
    lighting.dispose();
    setPicture('pixel');
  }
});
