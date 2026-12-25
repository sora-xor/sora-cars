import assert from 'node:assert/strict';
import test from 'node:test';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { PAINT_MOTION_GLSL } from '../src/game/three/real/paint-motion';

test('wet paint preserves stop-bar coverage, resolves parallel lines and responds to both sides of the bow wave', async t => {
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const { pixels, error } = await page.evaluate(source => {
    const canvas = document.createElement('canvas');
    canvas.width = 401;
    canvas.height = 8;
    const gl = canvas.getContext('webgl2', { antialias: false })!;
    gl.disable(gl.DITHER);
    const program = gl.createProgram()!;
    for (const [kind, code] of [
      [gl.VERTEX_SHADER, `
        void main() {
          vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1);
          gl_Position = vec4(p * 4. - 1., 0., 1.);
        }`],
      [gl.FRAGMENT_SHADER, `
        ${source}
        out vec4 result;
        void main() {
          int row = int(gl_FragCoord.y);
          float x = (gl_FragCoord.x - 200.5) / 400.;
          if (row < 4) {
            // A foreshortened pixel covers 3 cm across the road and
            // 8 cm along it. Sample the same markings in four exposures.
            vec2 sweep = vec2(row == 3 ? .29 : 0., row == 1 ? .29 : row == 2 ? -.29 : 0.);
            vec2 footprint = soraPaintFootprint(vec2(.03, .08), sweep);
            result = vec4(soraShutterBand(x, -.225, .225, .08, sweep.y),
                          soraRealBand(x, -.075, .075, footprint.x),
                          soraRealDash(x / 10., footprint.y / 10.), 1.);
          } else {
            // Increase the waterline across the same marking. Compare
            // dry paint, standing water, the tread and the raised lip.
            vec2 wake = vec2(row == 6 ? 1. : 0., row == 7 ? 1. : 0.);
            vec2 film = soraPaintFilm(row == 4 ? 0. : 1., .008, .72, x, .5, 0., .36, wake);
            result = vec4(film, 0., 1.);
          }
        }`],
    ] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, '#version 300 es\nprecision highp float;\n' + code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const data = new Uint8Array(canvas.width * canvas.height * 4);
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, data);
    return { pixels: Array.from(data), error: gl.getError() };
  }, PAINT_MOTION_GLSL);
  assert.equal(error, 0);
  const line = (row: number, channel: number) =>
    Array.from({ length: 401 }, (_, i) => pixels[4 * (401 * row + i) + channel]! / 255);
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const stop = line(1, 0);
  assert.deepEqual(stop, line(2, 0), 'reversing a centred exposure preserves the footprint');
  assert.deepEqual(line(0, 0), line(3, 0), 'sliding along a stop bar preserves its edges');
  for (const row of [0, 1]) assert.ok(Math.abs(sum(line(row, 0)) / 400 - .45) < .001);
  // Independent numerical integration over the shutter, including the
  // narrow shoulders where a single widened box gives a different curve.
  for (const [i, actual] of stop.entries()) {
    let coverage = 0;
    for (let j = 0; j < 128; j++) {
      const x = (i - 200) / 400 + .29 * ((j + .5) / 128 - .5);
      coverage += Math.max(0, Math.min(.225, x + .04) - Math.max(-.225, x - .04)) / .08;
    }
    assert.ok(Math.abs(actual - coverage / 128) < 1.5 / 255, 'stop bar at sample ' + i);
  }
  assert.deepEqual(line(0, 1), line(1, 1), 'forward travel keeps the parallel divider sharp');
  assert.ok(Math.abs(line(3, 1)[200]! - .15 / Math.hypot(.03, .29)) < 1.5 / 255);
  assert.deepEqual(line(0, 2), line(3, 2), 'only longitudinal motion softens the dash ends');
  assert.ok(Math.abs(line(1, 2)[240]! - (.5 + .1 / Math.hypot(.08, .29))) < 1.5 / 255);
  assert.equal(sum(line(4, 0)) + sum(line(4, 1)), 0);
  assert.ok(line(5, 0)[120]! < line(5, 0)[280]!, 'water overtops the marking');
  assert.ok(sum(line(6, 1)) < sum(line(5, 1)), 'the tread strips water from the paint');
  assert.ok(sum(line(7, 1)) > sum(line(5, 1)), 'the ridge carries extra water');
});
