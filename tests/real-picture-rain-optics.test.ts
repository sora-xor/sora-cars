import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';

type Probe = typeof import('three') & typeof import('../src/game/three/graphics') & typeof import('../src/game/three/driving-effects') &
  typeof import('../src/game/three/real/rain') & typeof import('../src/game/three/real/late') &
  typeof import('../src/game/three/real/light-fog') & typeof import('../src/game/three/real/light-sky') &
  typeof import('../src/game/three/real/road-glsl');

test('headlights and brake lights reach rain, contact spray, tyre mist and individual droplets in the HDR frame', async () => {
  // Keep the actual Three draws and blending. Only the cars and road are absent,
  // so every coloured pixel in this frame is light returned by water.
  const bundle = await build({
    stdin: { resolveDir: fileURLToPath(new URL('../src/game/three/', import.meta.url)), contents: `
      export { Color, DataTexture, HalfFloatType, PerspectiveCamera, Scene, Vector3, WebGLRenderer, WebGLRenderTarget } from 'three';
      export { setPicture } from './graphics';
      export { createDrivingEffects } from './driving-effects';
      export { RealRain } from './real/rain';
      export { REAL_LATE_LAYER, lateSurface } from './real/late';
      export { realGroundNoise } from './real/road-glsl';
      export { RealFog } from './real/light-fog';
      export { RealSky } from './real/light-sky';
    ` },
    define: { 'import.meta.env': '{}' }, bundle: true, write: false, minify: true, format: 'iife', globalName: 'optics',
  });
  const browser = await launchChromium({ headless: true });
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ content: bundle.outputFiles[0]!.text });
    const result = await page.evaluate(() => {
      const { Color, DataTexture, HalfFloatType, PerspectiveCamera, Scene, Vector3, WebGLRenderer, WebGLRenderTarget, lateSurface, realGroundNoise,
        setPicture, createDrivingEffects, RealRain, REAL_LATE_LAYER, RealFog, RealSky } = (window as unknown as { optics: Probe }).optics;
      setPicture('real');
      const width = 256, height = 128;
      const renderer = new WebGLRenderer(), gl = renderer.getContext();
      const target = new WebGLRenderTarget(width, height, { type: HalfFloatType });
      renderer.setRenderTarget(target);
      const scene = new Scene(), camera = new PerspectiveCamera(32, width / height, .1, 50);
      camera.layers.set(REAL_LATE_LAYER);
      const sky = new RealSky(renderer), fog = new RealFog();
      scene.fog = fog;
      fog.lattice = sky.uniforms.skyVolume.value;
      const rain = new RealRain(), lights = rain.wetLights.uniforms;
      scene.add(rain.mesh);
      const effects = createDrivingEffects(scene, lights);
      const ambient = new Color(.02, .02, .02), wind = new Vector3();
      effects.setRealSpray(true, ambient, .04);
      // Follow a 33 m/s car. At the last tick its rear axle reaches z = 0,
      // with a trailing car's headlamps seven metres behind its rear bumper.
      const rearTyres = [new Vector3(-.7, 0, 0), new Vector3(.7, 0, 0)];
      const frontTyres = [new Vector3(-.72, 0, 0), new Vector3(.72, 0, 0)];
      const car = { frontTyres, rearTyres, heading: 0, speed: 33, slip: 0, braking: false, visible: true };
      for (let i = 0; i <= 12; i++) {
        const z = (i - 12) * car.speed / 30;
        for (const tyre of rearTyres) tyre.z = z;
        for (const tyre of frontTyres) tyre.z = z + 2.42;
        camera.position.set(0, .65, z - 8);
        camera.lookAt(0, .32, z - 2);
        rain.update(camera, width, height, i / 30, 1 / 30, 1, wind, [], ambient, .003, 1, false, i === 0);
        effects.update([car], i / 30, true, false);
      }
      lights.wetAxis.value[0]!.set(0, 0, 1, 32);
      lights.wetSide.value[0]!.set(1, 0, 0, 7);
      lights.wetBulb.value[0]!.set(1, .86, .6, 1);
      lights.wetBeamVelocity.value[0]!.set(0, 0, car.speed);
      lights.wetTailCentre.value[0]!.set(0, .6, -.9, .62);
      lights.wetTailSide.value[0]!.set(1, 0, 0, .19);
      lights.wetTailVelocity.value[0]!.set(0, 0, car.speed);
      const pixels = new Float32Array(width * height * 4);
      const { sample } = { sample(beam: boolean, brake: number, offset = 0) {
        lights.wetPairCount.value = beam ? 1 : 0;
        lights.wetCentre.value[0]!.set(offset, .56, -7.9, .64);
        lights.wetTailCount.value = brake > 0 ? 1 : 0;
        lights.wetTailAxis.value[0]!.set(0, 0, -1, brake);
        renderer.render(scene, camera);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, pixels);
        let red = 0, green = 0, blue = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          red += pixels[i]!; green += pixels[i + 1]!; blue += pixels[i + 2]!;
        }
        if (!Number.isFinite(red + green + blue)) throw Error('Non-finite water radiance');
        return { red, green, blue };
      } };
      // Isolate each population without hiding the droplets' parent.
      const layers = [rain.mesh, scene.getObjectByName('Tyre smoke in world space')!,
        scene.getObjectByName('Rear tyre droplets')!, scene.getObjectByName('Tyre contact sheets')!];
      const frames = layers.map(layer => {
        for (const mesh of layers) mesh.layers.set(mesh === layer ? REAL_LATE_LAYER : 0);
        return { name: layer.name, ambient: sample(false, 0), outside: sample(true, 0, 12),
          tail: sample(false, 6), brake: sample(false, 25), beam: sample(true, 0), both: sample(true, 25) };
      });
      // Only the contact spray is visible. Give one half of the frame
      // a flat pool and the other half a completely matte receiver.
      // Subtract the airborne light to measure the virtual image alone.
      const ground = realGroundNoise();
      const mask = new Uint8Array(width * height * 4);
      for (let y = 0; y < height; y++) mask.fill(255, y * width * 4, (y + .5) * width * 4);
      const receiver = new DataTexture(mask, width, height);
      receiver.needsUpdate = true;
      lateSurface.image.value = receiver;
      const { reflection } = { reflection(beam: boolean, brake: number) {
        lateSurface.active.value = false;
        sample(beam, brake);
        const air = pixels.slice();
        lateSurface.active.value = true;
        sample(beam, brake);
        let matte = 0, red = 0, blue = 0, airHeight = 0, waterHeight = 0, direct = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          const row = Math.floor(i / (4 * width)), delta = pixels[i]! - air[i]!;
          if (i / 4 % width < width / 2) matte += Math.abs(delta);
          else {
            red += delta; blue += pixels[i + 2]! - air[i + 2]!;
            waterHeight += delta * row;
            airHeight += air[i]! * row; direct += air[i]!;
          }
        }
        return { matte, red, blue, waterY: waterHeight / red, airY: airHeight / direct };
      } };
      const pool = { tail: reflection(false, 6), brake: reflection(false, 25), both: reflection(true, 25) };
      lateSurface.active.value = false;
      lateSurface.image.value = null;
      receiver.dispose(); ground.dispose();
      // The open shutter spans two positions of each moving bulb. Only
      // change the lamp velocity, holding the camera and every drop fixed.
      rain.mesh.layers.set(REAL_LATE_LAYER);
      for (const layer of layers.slice(1)) layer.layers.set(0);
      lights.wetBeamVelocity.value[0]!.set(0, 0, 0);
      lights.wetTailVelocity.value[0]!.set(0, 0, 0);
      const fixed = { beam: sample(true, 0), brake: sample(false, 25) };
      lights.wetBeamVelocity.value[0]!.z = lights.wetTailVelocity.value[0]!.z = car.speed;
      // When a shower ends, a wet road keeps throwing lighter spray. Seeking
      // to dry asphalt must clear even that residual water with both lamps on.
      for (const mesh of layers) mesh.layers.set(REAL_LATE_LAYER);
      const wet = sample(true, 25);
      effects.setRealSpray(true, ambient, .04, 0, 0, 0);
      rain.update(camera, width, height, .4, 0, 0, wind, [], ambient, .003, 1, false, false);
      const damp = sample(true, 25);
      effects.update([car], 0, false, false);
      const dry = sample(true, 25);
      effects.dispose(); rain.dispose(); sky.dispose(); target.dispose(); renderer.dispose();
      return { frames, wet, damp, dry, fixed, pool, error: gl.getError() };
    });
    assert.equal(result.error, 0);
    const { pool } = result;
    for (const image of Object.values(pool)) {
      assert.equal(image.matte, 0);
      assert.ok(image.waterY < image.airY, 'the reflected spray is below the airborne spray');
    }
    assert.ok(pool.brake.red > pool.tail.red && pool.tail.red > 0, 'the wet surface follows the brake lights');
    assert.ok(pool.both.blue > pool.brake.blue, 'the headlamps also light the virtual spray');
    assert.notEqual(result.frames[0]!.beam.blue, result.fixed.beam.blue);
    assert.notEqual(result.frames[0]!.brake.red, result.fixed.brake.red);
    assert.ok(result.wet.red > result.damp.red && result.damp.red > 0);
    assert.deepEqual(result.dry, { red: 0, green: 0, blue: 0 });
    for (const { name, ambient, outside, tail, brake, beam, both } of result.frames) {
      assert.ok(beam.blue > ambient.blue && outside.blue - ambient.blue < .1 * (beam.blue - ambient.blue),
        `${name} catches light inside the low beams`);
      assert.ok(brake.red > tail.red && tail.red > ambient.red, `${name} follows the brake while suspended`);
      assert.ok(brake.red - ambient.red > 4 * Math.max(brake.blue - ambient.blue, brake.green - ambient.green), `${name} returns red light`);
      assert.ok(both.red > beam.red && both.blue > brake.blue, `${name} catches both sources simultaneously`);
    }
  } finally { await browser.close(); }
});
