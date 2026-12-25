import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { haltonJitter } from '../src/game/three/real/scale';
import { WET_RESOLVE_GLSL } from '../src/game/three/real/wet-resolve';
import { createRealNoiseTexture } from '../src/game/three/real/road-glsl';

// Render one row through the actual resolve shader. A flat road has constant
// depth along the row, but the depth *sampled by the camera* moves each frame.
test('wet reflections stay on the same stones through jitter and viewport changes', async () => {
  const width = 1440, height = 810, row = 147.5;
  const camera = new THREE.PerspectiveCamera(55, width / height, .1, 500);
  camera.position.set(-54, 2, 86);
  camera.lookAt(-49, 0, 71);
  camera.updateMatrixWorld();
  const planes = Array.from({ length: 8 }, (_, frame) => {
    const [jx, jy] = haltonJitter(frame);
    const scale = [1, .83, .66, .57][frame % 4];
    const h = Math.round(height * scale);
    const y = (Math.floor(row * h / height + jy) + .5 - jy) / h;
    const hit = new THREE.Raycaster();
    hit.setFromCamera(new THREE.Vector2(0, 2 * y - 1), camera);
    const road = hit.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0)), new THREE.Vector3())!;
    const depth = -road.applyMatrix4(camera.matrixWorldInverse).z;
    return { depth, jitter: [jx / width, jy / height], rect: [Math.round(width * scale) / width, h / height, 1 / width, 1 / height] };
  });
  const source = `#version 300 es
    precision highp float;
    precision highp sampler2D;
    uniform vec4 worldRect;
    uniform vec2 depthJitter;
    uniform float depth, row;
    uniform bool puddle, ridge;
    vec2 vUv;
    out vec4 colour;
    ${WET_RESOLVE_GLSL}
    void main() {
      if (ridge) {
        vec2 p = vec2(gl_FragCoord.x * .024, 3.8);
        vec2 still = soraRGNoiseTex(mat2(.8,.6,-.6,.8) * p / .133 + 7.1, .006 / .16).xw;
        colour = vec4(soraWetRidge(p, .006), still);
        return;
      }
      vUv = vec2(520. + gl_FragCoord.x, row) / displaySize;
      vec3 beam = vec3(.25);
      colour = vec4(resolveWetLight(beam, .96, depth).r,
                    resolveWetLight(beam, .42, depth).r,
                    resolveWetLight(beam, .96, 45.).r,
                    resolveWetLight(beam, .99, depth).r);
      if (soraOnsen > 0.) {
        vec3 lamp = resolveWetLight(vec3(.25,.14,.025), puddle ? .99 : .96, depth);
        vec3 tail = resolveWetLight(vec3(.25,.001,.002), .96, depth);
        vec3 blue = resolveWetLight(vec3(.004,.19,.25), .96, depth);
        colour = vec4(lamp.r, tail.r, blue.b, resolveWetLight(beam, .42, depth).g);
      }
    }`;
  const relief = createRealNoiseTexture().image;
  const browser = await launchChromium({ headless: true });
  try {
    const page = await browser.newPage();
    const rows = await page.evaluate(({ source, planes, projection, world, width, height, row, noise }) => {
      const canvas = document.createElement('canvas');
      canvas.width = 400;
      canvas.height = 1;
      const gl = canvas.getContext('webgl2', { antialias: false })!;
      const program = gl.createProgram()!;
      const vertex = `#version 300 es
        void main() {
          gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.);
        }`;
      for (const type of [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER]) {
        const shader = gl.createShader(type)!;
        gl.shaderSource(shader, type === gl.VERTEX_SHADER ? vertex : source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
      gl.useProgram(program);
      gl.disable(gl.DITHER);
      // A repeatable quarter-coverage stone map. No course assets required.
      const data = new Uint8Array(256 * 256);
      let state = 17;
      for (let i = 0; i < data.length; i++) {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        data[i] = state >>> 30 ? 0 : 255;
      }
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, data);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      // Use the actual water surface slopes. A single-channel aggregate
      // texture bound to both slots cannot represent the slope field.
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      const slopes = Uint8Array.from(atob(noise.data), c => c.charCodeAt(0));
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, noise.width, noise.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, slopes);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.uniform1i(gl.getUniformLocation(program, 'soraRealNoise'), 1);
      gl.uniformMatrix4fv(gl.getUniformLocation(program, 'rayInverseProjection'), false, projection);
      gl.uniformMatrix4fv(gl.getUniformLocation(program, 'rayCameraWorld'), false, world);
      gl.uniform2f(gl.getUniformLocation(program, 'displaySize'), width, height);
      gl.uniform1f(gl.getUniformLocation(program, 'row'), row);
      gl.uniform1f(gl.getUniformLocation(program, 'soraRealWet'), 1);
      gl.uniform1f(gl.getUniformLocation(program, 'wetDetail'), 1);
      gl.uniform1f(gl.getUniformLocation(program, 'soraRealMotion'), 1);
      // Same patch and shutter speed, with the camera travelling down
      // the road, back along the very same path, then across the lane.
      const sweeps = [[0, 2.3], [.34, -1.02], [-.34, 1.02], [1.02, .34], [0, 0]];
      // The second set uses the same camera sequence on a deep pool
      // with a broad amber window. End with a long shutter exposure.
      const frames = [...planes, ...sweeps.map(() => planes[0]), ...planes, planes[0], ...sweeps.map(() => planes[0])];
      const ridgeStart = frames.length - sweeps.length;
      return frames.map(({ depth, jitter, rect }, frame) => {
        const sweep = frame - planes.length;
        if (sweep >= 0 && sweep < sweeps.length)
          gl.uniform2fv(gl.getUniformLocation(program, 'soraRealTravel'), sweeps[sweep]);
        if (sweep === sweeps.length) gl.uniform1i(gl.getUniformLocation(program, 'puddle'), 1);
        if (frame === ridgeStart - 1) gl.uniform2fv(gl.getUniformLocation(program, 'soraRealTravel'), sweeps[0]);
        if (frame >= ridgeStart) {
          gl.uniform1i(gl.getUniformLocation(program, 'ridge'), 1);
          gl.uniform2fv(gl.getUniformLocation(program, 'soraRealTravel'), sweeps[frame - ridgeStart]);
        }
        if (sweep === sweeps.length - 1) gl.uniform1f(gl.getUniformLocation(program, 'soraOnsen'), 1);
        gl.uniform1f(gl.getUniformLocation(program, 'depth'), depth);
        gl.uniform2fv(gl.getUniformLocation(program, 'depthJitter'), jitter);
        gl.uniform4fv(gl.getUniformLocation(program, 'worldRect'), rect);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const pixels = new Uint8Array(canvas.width * 4);
        gl.readPixels(0, 0, canvas.width, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return Array.from(pixels);
      });
    }, { source, planes, projection: camera.projectionMatrixInverse.toArray(), world: camera.matrixWorld.toArray(), width, height, row,
      noise: { width: relief.width, height: relief.height, data: Buffer.from(relief.data as Uint8Array).toString('base64') } });
    const wet = rows[0].filter((_, i) => i % 4 === 0);
    const ridgeFrames = rows.splice(-5);
    assert.ok(Math.max(...wet) - Math.min(...wet) > 60, 'the wet surface should catch light on individual stones');
    const pool = rows[0].filter((_, i) => i % 4 === 3);
    const pools = rows.splice(-planes.length - 1).map(pixels => pixels.filter((_, i) => i % 4 === 0));
    const fastPool = pools.pop()!;
    const onsen = rows.pop()!;
    const [moving, forward, reverse, across] = rows.splice(planes.length).map(pixels => pixels.filter((_, i) => i % 4 === 0));
    const variation = (samples: number[]) => {
      const mean = samples.reduce((sum, x) => sum + x, 0) / samples.length;
      return samples.reduce((sum, x) => sum + (x - mean) ** 2, 0) / samples.length;
    };
    assert.ok(variation(pool) < .5 * variation(wet), 'standing water smooths over the exposed stones');
    assert.ok(variation(moving) < .5 * variation(wet), 'the shutter averages small highlights at speed');
    const difference = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + Math.abs(x - b[i]), 0) / a.length;
    // The low spray and car lamps sample these same small patches.
    const [fast, along, back, sideways, rest] = ridgeFrames.map(pixels => pixels.filter((_, i) => i % 4 < 2));
    assert.deepEqual(rest, ridgeFrames[4].filter((_, i) => i % 4 >= 2));
    assert.ok(variation(fast) < variation(along) && variation(along) < variation(rest));
    assert.ok(difference(along, back) < 1 && difference(along, sideways) > 2);
    assert.ok(difference(forward, reverse) < 1, 'a centred shutter keeps the reflection in place when motion reverses');
    assert.ok(difference(forward, across) > 2, 'the same speed across the lane exposes different slopes');
    assert.ok(variation(forward) > variation(moving), 'larger wet patches still break up the light at 116 km/h');
    const amber = pools[0]!;
    for (const frame of pools) assert.ok(difference(amber, frame) < 1, 'puddle glints hold across viewport changes');
    assert.ok(variation(fastPool) < .25 * variation(amber), 'window detail softens at speed');
    assert.ok(amber.filter(v => v < 22).length > 12 && amber.filter(v => v > 140).length > 20,
      'amber trails have both dark gaps and bright returns even across a puddle');
    const mean = amber.reduce((sum,v) => sum + v, 0) / amber.length;
    assert.ok(mean > 45 && mean < 100, 'pooled lamp retains its broad light level');
    const lamp = onsen.filter((_, i) => i % 4 === 0);
    assert.ok(lamp.some((value,i) => value > wet[i]! + 16), 'exposed stones catch the window light');
    assert.ok(lamp.some((value,i) => value < wet[i]! - 8), 'there are gaps between those highlights');
    const blue = onsen.filter((_, i) => i % 4 === 2);
    assert.ok(blue.every((value,i) => value <= 1.05 * wet[i]! + 1), 'cool signs have no bright lamp core');
    assert.ok(lamp.some((value,i) => value > onsen[4 * i + 1]! + 24), 'red tail lights do not share the lamp response');
    assert.ok(onsen.every((value,i) => i % 4 !== 3 || value === 64), 'the street lighting leaves matte paint alone');
    for (const pixels of rows) {
      let difference = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        difference += Math.abs(pixels[i] - rows[0][i]);
        assert.equal(pixels[i + 1], 64, 'matte surfaces stay unchanged');
        assert.equal(pixels[i + 2], 64, 'distant reflections stay unchanged');
      }
      assert.ok(difference / wet.length < 1, `mean drift of ${difference / wet.length} levels`);
    }
  } finally {
    await browser.close();
  }
});
