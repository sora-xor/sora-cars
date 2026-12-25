import assert from 'node:assert/strict';
import test from 'node:test';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { SKY_VIEW_PARS } from '../src/game/three/real/light-skyview';

// A synthetic cross section of a street checks the receiver and the
// opposing roof separately. Use the production equations in WebGL.
test('a rise in the opposite roof shades the returning wall, never the sky above it', async t => {
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const rows = await page.evaluate(source => {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 1;
    const gl = canvas.getContext('webgl2', { antialias: false })!;
    const program = gl.createProgram()!;
    for (const [kind, code] of [
      [gl.VERTEX_SHADER, 'void main() { gl_Position = vec4(4.*float(gl_VertexID&1)-1., 4.*float(gl_VertexID>>1)-1., 0., 1.); }'],
      [gl.FRAGMENT_SHADER, `precision highp float;
        const mat4 viewMatrix = mat4(1.);
        const vec3 cameraPosition = vec3(0.);
        #define SORA_DISPLAY_GLASS
        ${source}
        out vec4 result;
        void main() {
          vec3 receiver = gl_FragCoord.x < 1. ? vec3(-1,0,0) : gl_FragCoord.x < 2. ? vec3(1,0,0) : vec3(0,1,0);
          vec3 surface = vec3(0., gl_FragCoord.x > 3. ? 50. : 0., 0.);
          float amount;
          soraSkyView(surface, receiver, vec3(0,0,1), amount);
          vec3 front = soraPaneHit(vec3(-1.,0.,0.), 1.5);
          vec3 up = soraPaneHit(vec3(-.6,.8,0.), 1.5);
          vec3 down = soraPaneHit(vec3(-.8,-.6,0.), 1.5);
          result = vec4(amount, front.y, up.y, down.y);
        }`],
    ] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, '#version 300 es\n' + code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    gl.disable(gl.DITHER);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.uniform4f(gl.getUniformLocation(program, 'soraSkyShape'), .35, .35, .05, 0);
    const cases = [
      [10, .8, 1], [10, -.8, 1], [20, .8, 1],
      [30, .8, 1], [10, 0, 1], [10, .8, 0],
    ] as const;
    return cases.map(([height, sun, enabled]) => {
      gl.uniform4f(gl.getUniformLocation(program, 'soraSkyFrame'), -.5, -.5, 1, enabled);
      gl.uniform3f(gl.getUniformLocation(program, 'soraWallSun'), sun, sun === 0 ? 0 : .6, 0);
      const data = new Float32Array([10, 10, height, 10, 1, 0, 0, 1]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 2, 1, 0, gl.RGBA, gl.FLOAT, data);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const result = new Uint8Array(16);
      gl.readPixels(0, 0, 4, 1, gl.RGBA, gl.UNSIGNED_BYTE, result);
      if (gl.getError()) throw Error('Facade lighting draw failed');
      return { bounce: [result[0], result[4], result[8], result[12]], glass: Array.from(result.slice(1, 4)) };
    });
  }, SKY_VIEW_PARS);
  const [lit, reverse, partial, shade, lamps, off] = rows.map(row => row.bounce);
  assert.ok(lit && reverse && partial && lamps);
  assert.ok(lit[0]! > lit[2]! && lit[2]! > 0 && lit[1] === 0);
  assert.deepEqual(reverse, [0, lit[0], lit[2], 0]);
  assert.ok(partial[0]! > 0 && partial[0]! < lit[0]!);
  assert.deepEqual(shade, [0, 0, 0, 0]);
  assert.ok(lamps[0]! > 0 && lamps[1] === lamps[0] && lamps[3] === 0);
  assert.deepEqual(off, [0, 0, 0, 0]);
  assert.deepEqual(rows[0]!.glass, [255, 0, 0], 'the pane reflects the wall between pavement and roof');
  assert.deepEqual(rows[5]!.glass, [255, 255, 255], 'without a street section the original projection survives');
});
