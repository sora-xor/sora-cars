import assert from 'node:assert/strict';
import test from 'node:test';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { MAX_MOVERS } from '../src/game/three/pixel-art/surfaces';
import { CAR_LAYER_GLSL } from '../src/game/three/real/car-layer';
import { FRAGMENT_HEADER } from '../src/game/three/real/fullscreen';
import { composeFragment } from '../src/game/three/real/pipeline-glsl';

test('the street shutter carries both kinds of parked car, preserves the wet mask and leaves race cars sharp', async t => {
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const [still, sweep] = await page.evaluate(({ fragment, slots }) => {
    const canvas = document.createElement('canvas');
    const width = canvas.width = 32;
    canvas.height = 1;
    const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: false })!;
    const program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, `
        out vec2 vUv;
        void main() {
          vUv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.;
          gl_Position = vec4(vUv * 2. - 1., 0., 1.);
        }`],
      [gl.FRAGMENT_SHADER, fragment],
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

    // Red cells at 8 m. The first stands against a distant wall, the one
    // at x=25 hides entirely behind a railing. The last covers half a pixel.
    const colour = new Float32Array(width * 4), depth = new Float32Array(width * 4);
    for (const [x, id] of [[3, 0], [9, slots + 1], [15, 1], [20, slots], [25, 0], [29, 0]]) {
      const a = x === 29 ? .5 : 1.;
      colour.set([a, 0, 0, a], x * 4);
      depth.set([8, id, 0, 0], x * 4);
    }
    const world = new Float32Array(width * 4), z = new Float32Array(width * 4);
    for (let x = 0; x < width; x++) {
      world[x * 4 + 3] = .25;
      z[x * 4] = 1 - 1 / (x === 3 ? 200 : x === 25 ? 4 : 10);
    }
    const inputs = { resolved: world, worldDepth: z, carLayerColor: colour, carLayerDepth: depth };
    let unit = 0;
    for (const [name, data] of Object.entries(inputs)) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, width, 1, 0, gl.RGBA, gl.FLOAT, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.uniform1i(gl.getUniformLocation(program, name), unit++);
    }
    gl.uniform4f(gl.getUniformLocation(program, 'carLayerGrid'), 1, 0, width, 1);
    gl.uniform4f(gl.getUniformLocation(program, 'worldRect'), 1, 1, 1 / width, 1);
    gl.uniform2f(gl.getUniformLocation(program, 'outputPixels'), width, 1);
    gl.uniform2f(gl.getUniformLocation(program, 'projection'), -1, -2);
    // A sideways camera move. The projected sweep is proportional to 1/Z.
    gl.uniformMatrix4fv(gl.getUniformLocation(program, 'clipToPrevious'), false,
      [1, 0, 0, 0, 0, 1, 0, 0, -2, 0, 1, 0, 2, 0, 0, 1]);
    const frames: number[][] = [];
    for (const shutter of [0, .5]) {
      gl.uniform1f(gl.getUniformLocation(program, 'shutter'), shutter);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const pixels = new Uint8Array(width * 4);
      gl.readPixels(0, 0, width, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      if (gl.getError()) throw Error('street shutter draw failed');
      frames.push(Array.from(pixels));
    }
    return frames;
  }, { fragment: FRAGMENT_HEADER + composeFragment(CAR_LAYER_GLSL), slots: MAX_MOVERS });

  for (const x of [3, 9]) {
    assert.equal(still[x * 4], 255);
    assert.ok(sweep[x * 4] > 0 && sweep[x * 4] < 240, 'parked cell uses the body depth');
    for (const edge of [x - 1, x + 1]) assert.ok(sweep[edge * 4] > 0, 'sweep reaches the surrounding street');
  }
  assert.ok(sweep[30 * 4] > 0 && sweep[30 * 4] < sweep[10 * 4], 'partial coverage contributes less');
  for (const x of [15, 20, 25]) {
    assert.equal(sweep[x * 4], x === 25 ? 0 : 255);
    for (const edge of [x - 1, x + 1]) assert.equal(sweep[edge * 4], 0, 'no moving or hidden cells in adjacent taps');
  }
  for (let i = 3; i < sweep.length; i += 4) assert.equal(sweep[i], still[i], 'wet-film mask stays at the centre');
});
