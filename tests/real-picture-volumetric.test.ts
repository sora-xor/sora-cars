import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { placeHeadlights } from '../src/game/three/headlight-pose';
import { createWetLights } from '../src/game/three/real/wet-lights';
import { RealLampCones } from '../src/game/three/real/light-cones';
import { RealFog } from '../src/game/three/real/light-fog';
import { createVolumetricLight, VOLUME_TRACE_GLSL, volumeFade } from '../src/game/three/real/volumetric';

test('changes in automatic quality fade the mist over a quarter second and cuts snap', () => {
  for (const fps of [30, 60, 120]) {
    let strength = 1;
    for (let i = 0; i < fps / 10; i++) strength = volumeFade(strength, .6, 1 / fps, false);
    assert.ok(Math.abs(strength - .6) < 1e-6);
    for (let i = 0; i < fps / 5; i++) strength = volumeFade(strength, .5, 1 / fps, false);
    assert.equal(strength, 0);
    assert.equal(volumeFade(strength, .7, 0, false), 0);
    assert.equal(volumeFade(strength, .7, 1 / fps, true), 1);
  }
  assert.equal(volumeFade(1, .6, -2, false), 0);
});

test('the air follows the current view, shadow map, mist height and headlight colour', () => {
  const volume = createVolumetricLight(), { trace, compose } = volume;
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(15, 3, -40);
  camera.lookAt(18, 1, -10);
  camera.updateMatrixWorld();
  const keyLight = new THREE.DirectionalLight(0xffdfb0, 1.7);
  keyLight.castShadow = true;
  const headlights = [-.66, .66].map(x => {
    const lamp = new THREE.SpotLight(0xffd27a, 1500, 32, .35, .7);
    lamp.position.set(15 + x, .68, -32);
    lamp.target.position.set(15 + x, .03, -14);
    return lamp;
  });
  const fog = new RealFog(), rig = { keyLight, headlights };
  fog.mist = .003;
  fog.haze = .002;
  const update = () => volume.update(rig, camera, fog, 1);
  update();
  assert.equal(trace.volumeShadow.value.compareFunction, THREE.LessEqualCompare);
  assert.ok(trace.volumeShadow.value.version > 0, 'a comparison texture is bound even before the first shadow map');
  assert.equal(trace.volumeAir.value.z, 0);
  assert.equal(trace.volumeAir.value.w, 1);
  assert.ok(trace.beamColour.value.r > trace.beamColour.value.b);
  assert.ok(trace.beamLeft.value.clone().applyMatrix4(camera.matrixWorld).distanceTo(headlights[0]!.position) < 1e-6);
  assert.ok(Math.abs(trace.beamUp.value.dot(trace.beamAxis.value)) < 1e-6);
  assert.ok(trace.beamUp.value.dot(trace.volumeUp.value) > .99);
  fog.lattice = new THREE.Data3DTexture();
  fog.wind = .7;
  volume.update(rig, camera, fog, 1, 5);
  assert.equal(trace.mistLattice.value, fog.lattice);
  const fixed = new THREE.Vector3(12, 2, -30);
  const sample = () => fixed.clone().applyMatrix4(camera.matrixWorldInverse).applyMatrix4(trace.viewToMist.value);
  const before = sample();
  const cones = new RealLampCones();
  cones.placeMist(fog, 5, 1);
  assert.equal(cones.uniforms.mistLattice.value, fog.lattice);
  assert.ok(fixed.clone().applyMatrix4(cones.uniforms.mistSpace.value).distanceTo(before) < 1e-6,
    'street lamps and headlights shine through the same mist');
  cones.placeMist(fog, 6, 0);
  assert.equal(cones.uniforms.mistLevel.value, 0);
  cones.dispose();
  camera.position.x += 5;
  camera.lookAt(fixed);
  camera.updateMatrixWorld();
  volume.update(rig, camera, fog, 1, 5);
  assert.ok(sample().distanceTo(before) < 1e-6, 'camera movement leaves the mist in place');
  volume.update(rig, camera, fog, 1, 6);
  assert.ok(sample().x < before.x, 'mist moves with the wind');
  volume.update(rig, camera, fog, 1, 5, true);
  assert.equal(trace.mistDetail.value, false);
  assert.equal(compose.volumeBudget.value, true);
  assert.equal(compose.volumeOn.value, true);
  fog.lattice.dispose();
  fog.lattice = null;

  const depth = new THREE.DepthTexture(4, 4);
  depth.compareFunction = THREE.LessEqualCompare;
  keyLight.shadow.map = new THREE.WebGLRenderTarget(4, 4, { depthTexture: depth });
  keyLight.shadow.matrix.makeScale(.1, .1, .1);
  fog.cameraHeight = 9;
  const previousMist = trace.volumeAir.value.y;
  update();
  assert.equal(trace.volumeShadow.value, depth);
  assert.ok(trace.volumeAir.value.y < previousMist);
  const point = new THREE.Vector3(2, 3, 4);
  const shadowPoint = point.clone().applyMatrix4(camera.matrixWorldInverse).applyMatrix4(trace.viewToShadow.value);
  assert.ok(shadowPoint.distanceTo(point.applyMatrix4(keyLight.shadow.matrix)) < 1e-6);
  assert.equal(trace.volumeAir.value.z, 1);
  keyLight.intensity = 0;
  update();
  assert.equal(trace.volumeAir.value.z, 0);
  assert.equal(trace.volumeShadow.value, depth, 'a dark frame still has a valid sampler');
  assert.equal(compose.volumeOn.value, true);
  volume.update(rig, camera, fog, 0);
  assert.equal(compose.volumeOn.value, false);
  assert.deepEqual(trace.volumeAir.value.toArray(), [0, 0, 0, 0]);
  fog.mist = fog.haze = 0;
  update();
  assert.equal(compose.volumeOn.value, false);
  volume.dispose();
  keyLight.shadow.dispose();
});

test('nearby pairs use each visible rival’s mounts, pitch and bulb and reset on cuts and quality changes', () => {
  const volume = createVolumetricLight(), { trace } = volume;
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(-2, 1, 3);
  camera.lookAt(2, 1, 12);
  camera.updateMatrixWorld();
  const cars = Array.from({ length: 4 }, () => new THREE.Group());
  const [rival, player, far, hidden] = cars as [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  rival.position.set(1, 1, 6);
  rival.rotation.set(.09, -.12, -.1);
  rival.userData.build = { headlights: 'yellow' };
  player.rotation.x = .07;
  far.position.z = 90;
  hidden.visible = false;
  for (const car of cars) car.updateMatrixWorld();
  const frame = { serial: 1, camera, view: 'chase' as const, time: 0, cars, playerSlot: 1,
    rain: 1, wetness: .9, night: 1, lamps: [], reset: false };
  const head = { x: .58, y: .75, z: 1.9, halfWidth: .11 };
  const fog = new RealFog();
  fog.mist = .004;
  const lights = { keyLight: new THREE.DirectionalLight(), headlights: [], mounts: {
    mountsOf(group: THREE.Object3D) { assert.equal(group, rival); return { head, tail: head }; },
  } };
  const update = (budget = false) => volume.update(lights, camera, fog, 1, 0, budget, frame);
  update();
  assert.equal(trace.pairCount.value, 1);
  assert.equal(trace.pairForward.value[0]!.w, head.x);
  assert.equal(trace.pairSide.value[0]!.w, 1);
  const centre = new THREE.Vector3().copy(trace.pairCentre.value[0]!).applyMatrix4(camera.matrixWorld);
  assert.ok(centre.distanceTo(new THREE.Vector3(0, head.y, head.z).applyMatrix4(rival.matrixWorld)) < 1e-6);
  const up = trace.roadUp.value.clone().transformDirection(camera.matrixWorld);
  assert.ok(up.distanceTo(new THREE.Vector3(0, 1, 0).applyQuaternion(player.quaternion)) < 1e-6);
  const wet = trace.nightAir.value.x;
  rival.userData.build.headlights = 'white';
  frame.rain = frame.wetness = 0;
  update();
  assert.equal(trace.pairSide.value[0]!.w, 0);
  assert.ok(trace.nightAir.value.x < wet);
  const gain = trace.pairCentre.value[0]!.w;
  frame.time = .125;
  update(true);
  assert.equal(trace.pairCentre.value[0]!.w, gain * .5, 'a cheaper rung eases out the other cars’ beams');
  frame.time = .25;
  update(true);
  assert.equal(trace.volumeBudget.value, true);
  assert.equal(trace.nightAir.value.x, 0);
  frame.reset = true;
  assert.equal(trace.pairCount.value, 0);
  frame.night = 0;
  update();
  assert.equal(trace.pairCount.value, 0);
  assert.equal(trace.nightAir.value.x, 0);
  frame.night = 1;
  update();
  volume.update(lights, camera, fog, 0, 0, false, frame);
  assert.equal(trace.pairCount.value, 0);
  assert.equal(trace.nightAir.value.x, 0);
  volume.dispose();
});

test('mist and spray share the beam frame and traffic cutoff on a pitched road, including a hidden player', t => {
  const player = new THREE.Group(), middle = new THREE.Group(), lead = new THREE.Group();
  const cars = [player, middle, lead], camera = new THREE.PerspectiveCamera();
  player.visible = false;
  const frame = { serial: 1, camera, view: 'bumper' as const, time: 0, cars, playerSlot: 0,
    rain: 1, wetness: .9, night: 1, lamps: [], reset: false };
  const lights = [0, 1].map(() => new THREE.SpotLight(0xffedc3, 1500, 32, .35, .7));
  const mount = { x: .66, y: .68, z: 2, halfWidth: .1 };
  const rig = { keyLight: new THREE.DirectionalLight(), headlights: lights,
    mounts: { mountsOf: () => ({ head: mount, tail: mount }) } };
  const fog = new RealFog(), volume = createVolumetricLight(), wet = createWetLights();
  fog.mist = .004;
  t.after(() => volume.dispose());
  camera.position.set(1, 2, 3);
  camera.lookAt(6, 2, 10);
  camera.updateMatrixWorld();
  for (const x of [0, 1.2, 3]) {
    cars.forEach((car, i) => {
      car.rotation.set(-.19, .64, 0, 'YXZ');
      car.position.set(i === 1 ? x : 0, 0, i * 11).applyQuaternion(car.quaternion);
      car.updateMatrixWorld();
    });
    placeHeadlights(lights, player.position, .64, -.19, 0xffedc3);
    volume.update(rig, camera, fog, 1, 0, false, frame);
    wet.update(lights, frame, rig.mounts);
    const air = volume.trace, water = wet.uniforms;
    const aim = air.beamAxis.value.clone().transformDirection(camera.matrixWorld);
    assert.ok(aim.distanceTo(new THREE.Vector3().copy(water.wetAxis.value[0]!)) < 1e-6);
    assert.equal(air.beamStop.value, water.wetSide.value[0]!.w);
    assert.ok(Math.abs(air.pairStop.value[0]! - water.wetSide.value[1]!.w) < 1e-5);
    if (x === 0) assert.ok(Math.abs(air.beamStop.value - 7.6) < 1e-5);
    if (x === 3) assert.equal(air.pairStop.value[0], 22);
  }
});

test('scattering stops at opaque depth and a blocked sun leaves only the headlight beams', async () => {
  const { launchChromium } = await import('../scripts/lib/browser-launch.mjs');
  const browser = await launchChromium({ headless: true });
  try {
    const page = await browser.newPage();
    const result = await page.evaluate(fragment => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const gl = canvas.getContext('webgl2')!;
      const program = gl.createProgram()!;
      for (const [type, source] of [
        [gl.VERTEX_SHADER, 'void main(){ gl_Position = vec4(0.,0.,0.,1.); gl_PointSize = 1.; }'],
        [gl.FRAGMENT_SHADER, 'precision highp float;\n' + fragment + `
          uniform vec3 endPoint;
          out vec4 result;
          void main(){
            result = vec4(litAir(endPoint) * vec2(1., 150.), scatteredLight(endPoint).rb * 7.);
          }
        `],
      ] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, '#version 300 es\n' + source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
      gl.useProgram(program);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, 1, 1);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
      // A depth of zero blocks the sun. Clear the same map to one for the sunlit cases.
      const shadow = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadow);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0);
      gl.clearDepth(0);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_3D, gl.createTexture());
      gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R8, 1, 1, 1);
      gl.uniform1i(gl.getUniformLocation(program, 'mistLattice'), 1);
      gl.uniformMatrix4fv(gl.getUniformLocation(program, 'viewToShadow'), false,
        [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, .5, .5, .5, 1]);
      gl.uniform3f(gl.getUniformLocation(program, 'volumeSun'), 0, 0, -1);
      gl.uniform3f(gl.getUniformLocation(program, 'volumeUp'), 0, 1, 0);
      gl.uniform4f(gl.getUniformLocation(program, 'volumeAir'), 0, .002, 1, 1);
      gl.uniform3f(gl.getUniformLocation(program, 'beamLeft'), -.66, 0, -6);
      gl.uniform3f(gl.getUniformLocation(program, 'beamRight'), .66, 0, -6);
      gl.uniform3f(gl.getUniformLocation(program, 'beamUp'), 0, 1, 0);
      gl.uniform3f(gl.getUniformLocation(program, 'beamShape'), Math.cos(.35), Math.cos(.105), 32);
      const values = [];
      for (const [x, z, axis, y = 0, budget = 0, detail = 0, stop = 32] of [
        [0, 30, -1], [0, 30, -1], [0, 4, -1], [24, 30, -1], [0, 30, 1],
        [0, 30, -1, 5], [0, 30, -1, -5], [0, 30, -1, 0, 1], [0, 30, -1, 0, 0, 1],
        [0, 30, -1, 0, 0, 0, 2],
      ]) {
        if (values.length === 1) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, shadow);
          gl.clearDepth(1);
          gl.clear(gl.DEPTH_BUFFER_BIT);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        }
        gl.uniform3f(gl.getUniformLocation(program, 'beamAxis'), 0, 0, axis);
        gl.uniform1f(gl.getUniformLocation(program, 'beamStop'), stop);
        gl.uniform3f(gl.getUniformLocation(program, 'endPoint'), x, y, -z);
        gl.uniform1i(gl.getUniformLocation(program, 'volumeBudget'), budget);
        gl.uniform1i(gl.getUniformLocation(program, 'mistDetail'), detail);
        gl.drawArrays(gl.POINTS, 0, 1);
        const rgba = new Uint8Array(4);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
        values.push([rgba[0], rgba[1]]);
      }
      gl.uniform1i(gl.getUniformLocation(program, 'mistDetail'), 0);
      gl.uniform4f(gl.getUniformLocation(program, 'volumeAir'), 0, .003, 0, 0);
      gl.uniform3f(gl.getUniformLocation(program, 'roadUp'), 0, 1, 0);
      gl.uniform1i(gl.getUniformLocation(program, 'pairCount'), 1);
      gl.uniform1f(gl.getUniformLocation(program, 'pairStop[0]'), 22);
      gl.uniform4f(gl.getUniformLocation(program, 'pairCentre[0]'), 0, 0, -6, .5);
      gl.uniform4f(gl.getUniformLocation(program, 'pairForward[0]'), 0, 0, -1, .6);
      const night = [];
      for (const [x, y, z, yellow, mist = 0] of [
        [0, 0, 30, 0], [0, 0, 30, 1], [0, 0, 4, 0], [26, 0, 30, 0], [0, 8, 30, 0],
        [0, 0, 40, 0, .004], [0, 0, 3, 0, .004], [0, 20, 40, 0, .004],
      ]) {
        if (mist) gl.uniform1i(gl.getUniformLocation(program, 'pairCount'), 0);
        gl.uniform3f(gl.getUniformLocation(program, 'nightAir'), mist, 1., 1.);
        gl.uniform4f(gl.getUniformLocation(program, 'pairSide[0]'), -1, 0, 0, yellow);
        gl.uniform3f(gl.getUniformLocation(program, 'endPoint'), x, y, -z);
        gl.drawArrays(gl.POINTS, 0, 1);
        const rgba = new Uint8Array(4);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
        night.push([rgba[2], rgba[3]]);
      }
      return { values, night, error: gl.getError() };
    }, VOLUME_TRACE_GLSL);
    assert.equal(result.error, 0);
    const [white, yellow, blocked, outside, high, road, bumper, sky] = result.night;
    assert.ok(white[0] > 0 && white[0] === yellow[0] && white[1] > yellow[1]);
    assert.deepEqual([blocked, outside, high], [[0, 0], [0, 0], [0, 0]]);
    assert.ok(road[1] > road[0] && road[0] > 0 && road[1] > sky[1]);
    assert.deepEqual(bumper, [0, 0]);
    const [shadow, sun, near, side, front, above, below, reduced, thin, queued] = result.values;
    assert.equal(shadow[0], 0);
    assert.ok(sun[0] > near[0] && near[0] > 0);
    assert.ok(shadow[1] > 0 && shadow[1] === sun[1]);
    assert.ok(queued[1] < sun[1] * .5, 'a car intercepts most of the light in the mist');
    assert.equal(near[1], 0, 'surface closer than the bulbs');
    assert.equal(side[1], 0, 'outside both cones');
    assert.ok(front[1] > sun[1], 'looking into the beams is brighter than following them');
    assert.equal(above[1], 0, 'above the low-beam cutoff');
    assert.ok(below[1] > 0, 'the equivalent downward angle lights the road');
    assert.ok(Math.abs(reduced[0] - sun[0]) <= 1, 'fewer steps preserve unoccluded light');
    assert.ok(Math.abs(reduced[1] - sun[1]) < sun[1] * .15, 'the beam keeps its brightness');
    assert.ok(thin[0] < sun[0] && thin[1] < sun[1], 'a low-density voxel thins both sources');
  } finally { await browser.close(); }
});

test('street mist tracks lit fixtures in the current camera and clears them on a cut', t => {
  const volume = createVolumetricLight();
  t.after(() => volume.dispose());
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(3, 2, 10);
  camera.updateMatrixWorld();
  const fog = new RealFog();
  fog.mist = .003;
  const rig = { keyLight: new THREE.DirectionalLight(), headlights: [] };
  const emitter = { position: new THREE.Vector3(2, 5, -2), color: new THREE.Color(1, .45, .16), intensity: 620 };
  const frame = { serial: 1, camera, view: 'chase' as const, time: 0, cars: [], playerSlot: 0,
    night: 1, rain: .9, wetness: 1, lamps: [{ ...emitter, intensity: 0 },
      { ...emitter, position: new THREE.Vector3(1, 2, 28) }, emitter], reset: true };
  const { poolCount, poolLamp, poolTint } = volume.trace;
  volume.update(rig, camera, fog, 1, 0, false, frame);
  assert.equal(poolCount.value, 1);
  assert.deepEqual(poolLamp.value[0]!.toArray(), [-1, 3, -12, 1]);
  assert.ok(poolTint.value[0]!.equals(emitter.color));
  camera.position.z = 100;
  camera.updateMatrixWorld();
  volume.update(rig, camera, fog, 1, 0, false, frame);
  assert.equal(poolCount.value, 0);
  camera.position.z = 8;
  camera.updateMatrixWorld();
  volume.update(rig, camera, fog, 1, 0, true, frame);
  assert.equal(poolCount.value, 0);
});
