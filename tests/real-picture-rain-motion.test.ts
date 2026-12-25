import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import * as THREE from 'three';
import { RAIN_CAMERA_SHARE, RAIN_DROPS, RAIN_SHUTTER, RealRain } from '../src/game/three/real/rain';
import { realGroundUniforms, setRealGroundTravel } from '../src/game/three/real/road-glsl';

function shower(t: TestContext) {
  const rain = new RealRain();
  t.after(() => rain.dispose());
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, .1, 1000);
  const wind = new THREE.Vector3(.8, 0, -.3), ambient = new THREE.Color(.2, .2, .25);
  const step = (time: number, dt: number, amount = 1, still = false, reset = false) =>
    rain.update(camera, 1280, 720, time, dt, amount, wind, [], ambient, .002, 1, still, reset);
  return { rain, camera, step, u: rain.uniforms };
}

test('fine drops and large beads retain the same mean cross-section across all four rain bands', t => {
  const { rain } = shower(t);
  const geometry = rain.mesh.geometry as THREE.InstancedBufferGeometry;
  const seeds = geometry.getAttribute('rainSeed');
  assert.equal(geometry.instanceCount, RAIN_DROPS);
  const bands = Array.from({ length: 4 }, () => ({ area: 0, count: 0, fine: 0, heavy: 0 }));
  for (let i = 0; i < RAIN_DROPS; i++) {
    const w = seeds.getW(i), diameter = 2 * (w - Math.floor(w));
    const band = bands[Math.floor(w)]!;
    band.count++;
    band.area += diameter ** 2;
    if (diameter < .8) band.fine++;
    if (diameter > 1.5) band.heavy++;
  }
  for (const band of bands) {
    assert.ok(Math.abs(band.area / band.count - 1) < .01);
    assert.ok(band.fine > .4 * band.count && band.heavy > .07 * band.count);
  }
});

test('rain responds to speed independently of frame rate and retains a limited radial sweep', t => {
  const { camera, step, u } = shower(t);
  const run = (speed: number, fps: number) => {
    for (let i = 0; i <= fps; i++) {
      camera.position.z = -speed * i / fps;
      step(i / fps, 1 / fps, 1, false, i === 0);
    }
    const velocity = u.rainCameraVelocity.value;
    assert.ok(Math.abs(velocity.z + speed) < .001);
    return { shutter: u.rainShutter.value, sweep: velocity.length() * u.rainCameraShare.value };
  };
  const idle = run(0, 60), city = run(18, 30), fast = run(60, 30), highFps = run(60, 120);
  assert.equal(idle.shutter, RAIN_SHUTTER);
  assert.ok(fast.shutter < city.shutter && city.shutter < idle.shutter);
  assert.ok(fast.sweep > city.sweep && fast.sweep < 60 * RAIN_CAMERA_SHARE);
  assert.ok(Math.abs(fast.sweep - highFps.sweep) < 1e-6);
  assert.equal(fast.shutter, highFps.shutter);
});

test('the rain shutter follows moving lamps in a tracking shot and records full travel at the roadside', t => {
  const { rain, camera, step, u } = shower(t);
  // Traffic is placed after the camera. Both shaders must see this frame's
  // lamp velocities and the same camera rotation without a frame of lag.
  const lights = rain.wetLights.uniforms;
  assert.equal(u.rainCameraTurn, lights.wetCameraTurn);
  assert.equal(u.wetBeamVelocity, lights.wetBeamVelocity);
  assert.equal(u.wetTailVelocity, lights.wetTailVelocity);
  const dt = 1 / 30;
  step(0, dt);
  assert.equal(u.rainLampShare.value, 1);
  camera.position.z -= 1;
  step(dt, dt);
  assert.ok(u.rainLampShare.value < 1 && u.rainLampShare.value > u.rainCameraShare.value);
  for (let i = 2; i <= 30; ++i) {
    camera.position.z -= 1;
    step(i * dt, dt);
  }
  assert.ok(Math.abs(u.rainLampShare.value - u.rainCameraShare.value) < 1e-6);
  step(1 + dt, dt, 1, true);
  assert.equal(u.rainLampShare.value, 0);
  step(1 + 2 * dt, dt, 1, false, true);
  assert.equal(u.rainLampShare.value, 1);
});

test('spray retains camera motion on wet roads after rain stops, and turns clear on cuts and reduced motion', t => {
  const { rain, camera, step, u } = shower(t);
  const dt = 1 / 60;
  step(0, dt, 0);
  camera.position.z = -.5;
  camera.rotation.y = .015;
  step(dt, dt, 0);
  assert.equal(rain.mesh.visible, false);
  assert.deepEqual(u.rainViewport.value.toArray(), [1280, 720]);
  assert.ok(u.rainCameraTurn.value.y > 0);
  assert.ok(u.rainCameraVelocity.value.z < 0);
  const stopped = () => {
    assert.equal(u.rainCameraTurn.value.lengthSq(), 0);
    assert.equal(u.rainCameraVelocity.value.lengthSq(), 0);
    assert.equal(u.rainShutter.value, RAIN_SHUTTER);
    assert.equal(u.rainCameraShare.value, RAIN_CAMERA_SHARE);
  };
  camera.position.z = -300;
  step(2 * dt, dt);
  stopped();
  camera.position.z -= .5;
  step(3 * dt, dt);
  camera.rotation.y += Math.PI;
  step(4 * dt, dt);
  stopped();
  camera.position.z += .5;
  step(5 * dt, dt, 1, true);
  stopped();
  assert.equal(u.rainTime.value, 0);
  step(6 * dt, dt, 1, false, true);
  stopped();
});

test('wet ground follows the camera across the street, including redraws between ticks', t => {
  const { rain, camera, step, u } = shower(t);
  const travel = realGroundUniforms.soraRealTravel.value, original = travel.clone();
  t.after(() => { travel.copy(original); });
  const draw = (time: number, dt: number, still = false, cut = false) => {
    step(time, dt, 0, still, cut);
    setRealGroundTravel(rain.wetLights.uniforms.wetCameraVelocity.value);
  };
  for (const fps of [30, 60, 120]) {
    camera.position.set(0, 2, 0);
    camera.rotation.y = 0;
    draw(0, 0, false, true);
    assert.equal(travel.lengthSq(), 0);
    for (let i = 1; i <= fps; i++) {
      // A rising road and a tracking shot that moves 6 m across the lane
      // in a second. Height must not stretch reflections down the road.
      camera.position.set(6 * i / fps, 2 + 3 * i / fps, -30 * i / fps);
      camera.rotation.y = -.3 * i / fps;
      draw(i / fps, 1 / fps);
      const recorded = travel.clone(), turn = u.rainCameraTurn.value.clone();
      draw(i / fps, 0);
      assert.ok(travel.equals(recorded) && u.rainCameraTurn.value.equals(turn));
    }
    assert.ok(travel.distanceTo(new THREE.Vector2(.2, -1)) < .00001);
  }
  draw(.5, 0);
  assert.equal(travel.lengthSq(), 0, 'a backwards seek can have the same pose');
  camera.position.x++;
  draw(.6, .1);
  assert.ok(travel.x > 0);
  camera.position.x++;
  draw(.6, 0);
  assert.equal(travel.lengthSq(), 0, 'instant repositioning has no shutter travel');
  camera.position.z++;
  draw(.7, .1);
  assert.ok(travel.y > 0);
  draw(.7, 0, true);
  assert.equal(travel.lengthSq(), 0, 'reduced motion wins on a repeated draw');
});
