import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { REAL_AO_ESTIMATE_GLSL, REAL_AO_LOOKUP_GLSL } from '../src/game/three/real/ao';

// A small patch of pavement at 4 m. A shop projects into its hemisphere,
// outside the four taps used for the pavement normal. Render the estimator
// and its reprojection directly, with world depth supplied in metres.
test('diffuse bounce follows nearby emitter colour and rejects sky and disoccluded history', async t => {
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const fragment = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D worldDepth;
const vec4 worldRect = vec4(1.,1.,1./32.,1./32.);
const vec2 depthJitter = vec2(0.), projection = vec2(1.), traceSize = vec2(32.);
vec2 depthUv(vec2 uv, vec4 rect, vec2 jitter) { return uv; }
float viewDistance(float z, vec2 p) { return z; }
${REAL_AO_ESTIMATE_GLSL}
${REAL_AO_LOOKUP_GLSL}
out vec4 result;
void main() {
  vec3 light = soraAoEstimate(vec2(.5), 4., vec2(.5));
  if (gl_FragCoord.x > 1.) {
    float depth = gl_FragCoord.x < 2. ? 4. : 5.;
    light = soraAoLookup(aoSource, vec4(0.,0.,0.,depth), worldRect.zw, 1.);
  }
  result = vec4(light, 1.);
}`;
  const [warm, cool, sky, valid, stale] = await page.evaluate(source => {
    const canvas = document.createElement('canvas');
    canvas.width = 3; canvas.height = 1;
    const gl = canvas.getContext('webgl2')!;
    const program = gl.createProgram()!;
    for (const [type, text] of [[gl.VERTEX_SHADER, `#version 300 es
      void main() {
        vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
        gl_Position = vec4(p, 0., 1.);
      }`], [gl.FRAGMENT_SHADER, source]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, text); gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    gl.uniform4f(gl.getUniformLocation(program, 'aoProjection'), 1, 1, 0, 0);
    gl.uniform4f(gl.getUniformLocation(program, 'aoParams'), 2, .5, .002, .1);
    gl.uniform1f(gl.getUniformLocation(program, 'aoMaxPixels'), 16);
    for (const [unit, name] of ['worldDepth', 'aoSource'].entries()) {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.uniform1i(gl.getUniformLocation(program, name), unit);
    }
    const inputs: [number, number[]][] = [[3.5, [1, .2, .05]], [3.5, [.05, .2, 1]], [600, [1, 1, 1]], [4, [.7, 4, .4, .2]]];
    const rows = inputs.map(([distance, colour]) => {
      const depth = new Float32Array(32 * 32 * 4), radiance = new Float32Array(depth.length);
      for (let i = 0; i < 1024; i++) {
        depth[4*i] = Math.hypot(i%32 - 15, Math.floor(i/32) - 15) < 1.5 ? 4 : distance;
        radiance.set(colour, 4*i);
      }
      for (const [unit, data] of [depth, radiance].entries()) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 32, 32, 0, gl.RGBA, gl.FLOAT, data);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const result = new Uint8Array(12);
      gl.readPixels(0, 0, 3, 1, gl.RGBA, gl.UNSIGNED_BYTE, result);
      return [0, 4, 8].map(i => Array.from(result.subarray(i, i+3)));
    });
    return [rows[0]![0], rows[1]![0], rows[2]![0], rows[3]![1], rows[3]![2]];
  }, fragment);
  assert.ok(warm![1]! > 3 * warm![2]! && warm![1]! > 5);
  assert.ok(cool![2]! > 3 * cool![1]! && cool![2]! > 5);
  assert.ok(warm![0]! < 255 && warm![0] === cool![0]);
  assert.deepEqual(sky, [255, 0, 0]);
  assert.ok(Math.abs(valid![0]! - 179) <= 1 && valid![1] === 102 && valid![2] === 51);
  assert.deepEqual(stale, [255, 0, 0]);
});
