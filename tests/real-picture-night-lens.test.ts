import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { nightLens, NIGHT_LENS_GLSL } from '../src/game/three/real/night-lens';
import { REAL_GRADE_GLSL } from '../src/game/three/real/pipeline-glsl';

test('the night lens uses fixed focus marks and a resolution-independent aperture', () => {
  const sample = (view: 'chase' | 'bumper' | 'aerial', night = 1, gain = 1, rows = 720) =>
    nightLens(new THREE.Vector4(), { view, night, rain: .88 }, 1.7, rows, gain);
  const chase = sample('chase');
  assert.equal(chase.x, 1);
  assert.equal(chase.y, .88);
  assert.equal(chase.w * 2, sample('chase', 1, 1, 1440).w);
  assert.ok(chase.z > sample('bumper').z && sample('bumper').z > sample('aerial').z);
  assert.equal(sample('chase', 0).x, 0);
  assert.equal(sample('chase', 1, 0).x, 0);
  assert.ok(sample('chase', .6).x > 0 && sample('chase', .6).x < 1);
});

test('night optics preserve a flat field, spread highlights locally and keep hot red reflections in HDR', async t => {
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const result = await page.evaluate(fragment => {
    const canvas = document.createElement('canvas');
    canvas.width = 4; canvas.height = 1;
    const gl = canvas.getContext('webgl2')!, program = gl.createProgram()!;
    for (const [type, code] of [
      [gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(4.*float(gl_VertexID & 1)-1.,4.*float(gl_VertexID >> 1)-1.,0.,1.);}'],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, '#version 300 es\n' + code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    gl.uniform4f(gl.getUniformLocation(program, 'nightLens'), 1, 1, .125, 12);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const bytes = new Uint8Array(16);
    gl.readPixels(0, 0, 4, 1, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    return { values: Array.from(bytes), error: gl.getError() };
  }, `precision highp float;
    float maxOf(vec3 c){ return max(c.x,max(c.y,c.z)); }
    ${REAL_GRADE_GLSL}
    ${NIGHT_LENS_GLSL}
    out vec4 result;
    void main(){
      float focus = opticalFootprint(vec2(.5),8.).y;
      vec3 field = vec3(.25,.5,.75);
      vec3 red = vec3(4., .25, .125);
      int i = int(gl_FragCoord.x);
      if (i == 0) result = vec4(integrateLight(field,field,focus),1.);
      if (i == 1) result = vec4(focus, opticalFootprint(vec2(0.),8.).y, opticalFootprint(vec2(.5),2.).y, 1.);
      if (i == 2) result = vec4(integrateLight(vec3(0.),red,focus),1.);
      if (i == 3) result = vec4(nightExposure(red,vec3(.6),1.) / 4.,1.);
    }`);
  assert.equal(result.error, 0);
  const c = result.values;
  assert.deepEqual(c.slice(0, 3), [64, 128, 191]);
  assert.ok(c[4] > 0 && c[4] < c[5] && c[4] < c[6], 'subject at focus is sharpest');
  assert.ok(c[8] > 10 && c[8] < 175 && c[8] > c[9] * 12, 'a red filament contributes a bounded red fringe');
  assert.ok(c[12] > 170 && c[12] < 255 && c[12] > c[13] * 12, 'the meter retains red energy above white');
});
