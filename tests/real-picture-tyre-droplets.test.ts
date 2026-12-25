import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { REAL_LATE_LAYER } from '../src/game/three/real/late';
import { tyreDroplets } from '../src/game/three/real/tyre-droplets';
import { createWetLights } from '../src/game/three/real/wet-lights';

function setup() {
  const puffs = new THREE.InstancedBufferGeometry();
  for (const [key, size] of Object.entries({ origin: 3, motion: 4, particleBirth: 1, sprayRoad: 4 }))
    puffs.setAttribute(key, new THREE.InstancedBufferAttribute(new Float32Array(7 * size), size));
  const light = { ...createWetLights().uniforms, time: { value: 0 }, sprayDensity: { value: 1 },
    sprayLamps: { value: [new THREE.Vector4()] }, sprayLampTint: { value: [new THREE.Color()] },
    sprayLight: { value: new THREE.Vector4() } };
  return { puffs, light, drops: tyreDroplets(puffs, light, -2000) };
}

test('the tyre spray shares plume births, slope and lighting while preserving wet-road alpha', () => {
  const { puffs, light, drops } = setup();
  assert.equal(drops.geometry.instanceCount, 7);
  for (const key in puffs.attributes) assert.equal(drops.geometry.getAttribute(key), puffs.getAttribute(key));
  for (const [key, uniform] of Object.entries(light)) assert.equal(drops.material.uniforms[key], uniform);
  assert.ok(drops.layers.isEnabled(REAL_LATE_LAYER));
  assert.ok(drops.material.depthTest && !drops.material.depthWrite);
  assert.equal(drops.material.blendSrcAlpha, THREE.ZeroFactor);
  assert.equal(drops.material.blendDstAlpha, THREE.OneFactor);
  drops.geometry.dispose();
  drops.material.dispose();
  puffs.dispose();
});

test('droplets follow road pitch and gravity, stretch relative to the camera and brighten in a beam', async () => {
  const { drops, puffs } = setup();
  const browser = await launchChromium({ headless: true });
  try {
    const page = await browser.newPage();
    // Read the actual vertex shader's trajectory and radiance, before
    // rasterization. Zero-sized centred vertices give the path in metres.
    const result = await page.evaluate(({ vertex, fragment }) => {
      const gl = document.createElement('canvas').getContext('webgl2')!;
      const program = gl.createProgram()!;
      for (const [type, source] of [
        [gl.VERTEX_SHADER, `#define attribute in
          #define varying out
          #define LAMP_COUNT 1
          in vec3 position;
          uniform mat4 viewMatrix, projectionMatrix;
          uniform vec3 cameraPosition;
          ${vertex}`],
        [gl.FRAGMENT_SHADER, `#define varying in
          out vec4 glColour;
          #define gl_FragColor glColour
          ${fragment}`],
      ] as const) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, '#version 300 es\nprecision highp float;\n' + source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
        gl.attachShader(program, shader);
      }
      gl.transformFeedbackVaryings(program, ['gl_Position', 'glint', 'transmitted'], gl.INTERLEAVED_ATTRIBS);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
      gl.useProgram(program);
      const { u, a } = {
        u(key: string) { return gl.getUniformLocation(program, key); },
        a(key: string) { return gl.getAttribLocation(program, key); },
      };
      const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
      gl.uniformMatrix4fv(u('viewMatrix'), false, identity);
      gl.uniformMatrix4fv(u('projectionMatrix'), false, identity);
      gl.uniform2f(u('wetViewport'), 1280, 720);
      gl.uniform4f(u('sprayLight'), .05, .05, .05, 0);
      gl.uniform1f(u('sprayDensity'), 1);
      gl.vertexAttrib3f(a('origin'), 0, .1, -4);
      gl.vertexAttrib4f(a('motion'), -1.37, 1, -19.25, -2001);
      const buf = gl.createBuffer();
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, buf);
      const values = new Float32Array(10);
      gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER, values.byteLength, gl.STREAM_READ);
      gl.enable(gl.RASTERIZER_DISCARD);
      const { sample } = { sample(time: number, grade = 0, end = 0, bead = 0) {
        gl.vertexAttrib4f(a('sprayRoad'), grade, 35, 0, -1);
        gl.vertexAttrib3f(a('position'), 0, end, bead);
        gl.uniform1f(u('time'), time);
        gl.beginTransformFeedback(gl.POINTS);
        gl.drawArrays(gl.POINTS, 0, 1);
        gl.endTransformFeedback();
        gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER, 0, values);
        return { x: values[0]!, y: values[1]!, z: values[2]!, red: values[4]!, blue: values[6]!,
          coreRed: values[7]!, coreBlue: values[9]! };
      } };
      const early = sample(.04), mid = sample(.10), late = sample(.16), climb = sample(.1, .1);
      const delayed = sample(.02, 0, 0, 12), expired = sample(.57), replay = sample(.1);
      const release = sample(.045, 0, 0, 18);
      const fine = sample(.06, 0, 0, 19), fineGone = sample(.4, 0, 0, 19);
      // The first bead is near the outside edge of this packet. Mirror
      // its launch on the opposite shoulder without changing its seed.
      gl.vertexAttrib4f(a('motion'), -1.37, 1.65, -19.25, -2001);
      const loaded = sample(.10);
      gl.vertexAttrib4f(a('motion'), 1.37, -1.65, -19.25, -2001);
      const mirrored = sample(.10);
      gl.vertexAttrib4f(a('motion'), -1.37, 1, -19.25, -2001);
      const trajectories = [0, 19].map(bead => [
        sample(.098, .07, 0, bead), sample(.102, .07, 0, bead),
        sample(.1, .07, -1, bead), sample(.1, .07, 1, bead),
      ] as const);
      gl.uniform4f(u('wetCentre[0]'), 0, .4, 0, .66);
      gl.uniform4f(u('wetAxis[0]'), 0, 0, -1, 32);
      gl.uniform4f(u('wetSide[0]'), -1, 0, 0, 32);
      gl.uniform4f(u('wetBulb[0]'), 1, .65, .2, 1);
      gl.uniform1i(u('wetPairCount'), 1);
      const lit = sample(.1), end = sample(.1, 0, 1);
      const start = sample(.1, 0, -1);
      gl.uniform3f(u('wetCameraTurn'), 0, 1, 0);
      const turning = sample(.1, 0, 1);
      gl.uniform3f(u('wetCameraTurn'), 0, 0, 0);
      gl.uniform3f(u('wetCameraVelocity'), 30, 0, -35);
      const moving = sample(.1, 0, 1);
      gl.uniform3f(u('wetCameraVelocity'), 0, 0, 0);
      gl.uniform4f(u('wetSide[0]'), -1, 0, 0, 3);
      const blocked = sample(.1);
      gl.uniform4f(u('wetSide[0]'), -1, 0, 0, 32);
      gl.uniform4f(u('wetCentre[0]'), 5, .4, 0, .66);
      const outside = sample(.1);
      gl.uniform4f(u('wetCentre[0]'), 0, .4, -10, .66);
      const behind = sample(.1);
      // Hold this same bead in midair while the driver presses and releases
      // the brake. Its illumination should change even without a new birth.
      gl.uniform1i(u('wetPairCount'), 0);
      gl.uniform1i(u('wetTailCount'), 1);
      gl.uniform4f(u('sprayLight'), .05, .05, .05, .04);
      gl.uniform4f(u('wetTailCentre[0]'), mid.x + .52, mid.y, mid.z - 1, .52);
      gl.uniform4f(u('wetTailSide[0]'), 1, 0, 0, .19);
      gl.uniform4f(u('wetTailAxis[0]'), 0, 0, 1, 6);
      const tail = sample(.1);
      gl.uniform4f(u('wetTailAxis[0]'), 0, 0, 1, 25);
      const brake = sample(.1);
      gl.uniform4f(u('wetTailAxis[0]'), 0, 0, 1, 6);
      const released = sample(.1);
      gl.uniform4f(u('wetTailCentre[0]'), mid.x + .52, mid.y, mid.z + 1, .52);
      const ahead = sample(.1);
      return { error: gl.getError(), early, mid, late, climb, delayed, expired, replay, release, lit, end, moving, blocked, outside, behind,
        tail, brake, released, ahead, start, turning, fine, fineGone, loaded, mirrored, trajectories };
    }, { vertex: drops.material.vertexShader, fragment: drops.material.fragmentShader });
    const { early, mid, late, climb, delayed, expired, replay, lit, end, moving } = result;
    assert.equal(result.error, 0);
    assert.deepEqual(replay, mid);
    assert.equal(delayed.z, 2);
    assert.equal(expired.z, 2);
    assert.ok(result.fine.z < -4 && result.fine.red > 0, 'fine spray leaves the contact patch');
    assert.equal(result.fineGone.z, 2, 'the fine spray disperses before the heavy beads');
    // Even the last drop in the release sequence starts directly behind
    // the tyre. At 45 ms it has been flying for less than 2.4 ms.
    assert.ok(Math.abs(result.release.x) < .016 && result.release.z < -5.45);
    assert.ok(late.x < mid.x && mid.x < early.x);
    assert.ok(mid.y - early.y > late.y - mid.y, 'the upward velocity falls under gravity');
    assert.ok(mid.z - late.z < early.z - mid.z, 'drag slows forward motion');
    assert.ok(climb.y > mid.y && climb.z === mid.z);
    assert.ok(result.loaded.x < mid.x && result.loaded.y < mid.y, 'the loaded shoulder throws a lower, wider jet');
    assert.equal(result.mirrored.x, -result.loaded.x);
    assert.equal(result.mirrored.y, result.loaded.y);
    // Compare the projected shutter to the tangent of each flight path,
    // including the effect of drag on the vertical velocity.
    const direction = (a: typeof mid, b: typeof mid) =>
      new THREE.Vector2(a.x / a.z - b.x / b.z, a.y / a.z - b.y / b.z).normalize();
    for (const [before, after, head, tail] of result.trajectories)
      assert.ok(direction(before, after).dot(direction(head, tail)) > .9999, 'fine and coarse streaks follow their flight paths');
    assert.ok(lit.red > mid.red && lit.red > lit.blue);
    assert.equal(mid.coreRed, 0, 'ambient sky fill has no focused bulb highlight');
    assert.ok(lit.coreBlue > 0 && Math.abs(lit.coreRed / lit.coreBlue - 5) < .001, 'the highlight preserves the amber bulb colour');
    assert.ok(result.start.z > lit.z && lit.z > end.z, 'the streak spans the depths traversed during exposure');
    assert.notEqual(result.turning.x, end.x, 'a camera pan moves the glint along its exposure');
    assert.deepEqual(result.blocked, mid, 'a car between the beam and droplet blocks its glint');
    assert.deepEqual(result.outside, mid, 'a droplet beside the beam stays in ambient light');
    assert.deepEqual(result.behind, mid, 'headlights cannot light droplets behind them');
    assert.ok(Math.abs(moving.x - lit.x) > Math.abs(end.x - lit.x));
    assert.ok(moving.red < lit.red, 'streaking distributes the light over more pixels');
    assert.ok(result.tail.red > mid.red && result.brake.red > result.tail.red);
    assert.ok(result.brake.red > 4 * result.brake.blue);
    assert.ok(result.brake.coreRed > result.tail.coreRed && result.brake.coreBlue < .02 * result.brake.coreRed);
    assert.deepEqual(result.tail, result.released);
    assert.deepEqual(result.ahead, mid, 'the rear lens cannot light water in front of the car');
  } finally {
    await browser.close();
    drops.geometry.dispose();
    drops.material.dispose();
    puffs.dispose();
  }
});
