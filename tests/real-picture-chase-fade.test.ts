import assert from 'node:assert/strict';
import test from 'node:test';
import { Group } from 'three';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { CAR_LAYER_GLSL } from '../src/game/three/real/car-layer';
import { chaseCoverage, CHASE_FADE_GLSL } from '../src/game/three/real/chase-fade';
import { REAL_GRADE_GLSL } from '../src/game/three/real/pipeline-glsl';
import { COURSE_GRADE_GLSL } from '../src/game/three/real/story-ink';

test('only partially covered vehicles need a chase resolve and recycled slots clear', () => {
  const slots = new Float32Array(8);
  const movers = Array.from(slots, () => new Group());
  for (const [i, opacity] of [0, .5 / 16, .1, .67, 15.5 / 16, 1, undefined, .3].entries())
    movers[i].userData.chaseOpacity = opacity;
  movers[7].visible = false;
  assert.equal(chaseCoverage(slots, movers), true);
  assert.deepEqual([...slots], [0, 0, 2/16, 11/16, 15/16, 0, 0, 0]);
  assert.equal(chaseCoverage(slots, movers.slice(0, 2)), false);
  assert.ok(slots.every(x => x === 0));
});

test('chase resolve integrates all screen-door phases, respecting depth and vehicle ID', async t => {
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const rows = await page.evaluate(fragment => {
    const canvas = document.createElement('canvas');
    const side = 48;
    canvas.width = canvas.height = side;
    const gl = canvas.getContext('webgl2')!, p = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(4.*float(gl_VertexID & 1)-1.,4.*float(gl_VertexID >> 1)-1.,0.,1.);}'],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, '#version 300 es\n' + source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(p, shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)!);
    gl.useProgram(p);
    gl.uniform2f(gl.getUniformLocation(p, 'resolution'), side, side);
    gl.uniform1i(gl.getUniformLocation(p, 'chasePartial'), 1);
    gl.uniform1i(gl.getUniformLocation(p, 'carLayerDepth'), 1);
    gl.uniform1i(gl.getUniformLocation(p, 'storyColours'), 2);
    gl.uniform3f(gl.getUniformLocation(p, 'paintings'), -1, -1, 0);
    gl.uniform1f(gl.getUniformLocation(p, 'storyNight'), 1);
    const colours = gl.createTexture(), depths = gl.createTexture();
    const results = [];
    for (const scale of [1,2,3]) for (const n of [1,5,8,15]) {
      const cells = side / scale;
      gl.uniform4f(gl.getUniformLocation(p, 'carLayerGrid'), scale, 0, cells, cells);
      gl.uniform1fv(gl.getUniformLocation(p, 'chaseFade[0]'), [0, n/16, 0, 0, 0, 0, 0, 0]);
      const rgb = new Uint8Array(side * side * 4), ids = new Float32Array(cells * cells * 4);
      // Red is a passing coupe, blue is a solid player immediately behind it.
      const bayer = [0,8,2,10, 12,4,14,6, 3,11,1,9, 15,7,13,5];
      for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
        const i = Math.floor(x / scale), j = Math.floor(y / scale);
        const pass = bayer[(j % 4)*4 + i%4] < n;
        rgb[(y*side+x)*4 + (pass ? 0 : 2)] = 255;
        ids.set(pass ? [3,2,0,0] : [7,1,0,0], (j*cells+i)*4);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, colours);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, side, side, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgb);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, depths);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, cells, cells, 0, gl.RGBA, gl.FLOAT, ids);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const values = new Uint8Array(4 * 16 * 16);
      gl.readPixels(16,16,16,16,gl.RGBA,gl.UNSIGNED_BYTE,values);
      if (gl.getError()) throw Error('WebGL probe failed');
      const channels = Array.from({length:4}, (_, i) => values.filter((_, k) => k % 4 === i));
      results.push({scale, n, rgba: channels.map(c => [Math.min(...c),Math.max(...c)])});
    }
    return results;
  }, `precision highp float;
    uniform sampler2D hdr, bloom2;
    uniform vec2 resolution;
    vec2 vUv = vec2(0.);
    uniform vec3 exposure;
    ${CAR_LAYER_GLSL}
    ${CHASE_FADE_GLSL}
    ${REAL_GRADE_GLSL}
    ${COURSE_GRADE_GLSL}
    out vec4 result;
    void main() {
      vec2 pixel = gl_FragCoord.xy;
      float covered = chaseCover(pixel, 9.);
      vec3 average = chaseLight(pixel/resolution);
      // Mid grey stays neutral and the darkest blue loses chroma without a luminance shift.
      vec3 dark = vec3(.02,.04,.12);
      vec3 blue = filmColour(dark);
      bool correct = distance(filmColour(vec3(.31)), vec3(.31)) < .0001
        && blue.b < dark.b && abs(realGradeLuma(blue - dark)) < .0001
        && distance(filmColour(vec3(1.,.02,.01)),vec3(1.,.02,.01)) < .0001;
      result = vec4(average.r, chaseCover(pixel,2.), average.b, correct ? covered : 0.);
    }`);
  for (const {scale, n, rgba} of rows) {
    const expected = [n/16, 0, 1-n/16, n/16];
    for (const [i, channel] of rgba.entries()) for (const value of channel)
      assert.ok(Math.abs(value - 255*expected[i]) <= 1.5, JSON.stringify({scale,n,rgba}));
  }
});
