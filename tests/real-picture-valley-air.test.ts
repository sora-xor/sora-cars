import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { REAL_GRADE_GLSL } from '../src/game/three/real/pipeline-glsl';
import { COURSE_GRADE_GLSL, selectPaintings } from '../src/game/three/real/story-ink';

// Exercise the actual colour pass with a uniform radiance field. The
// upper and lower samples are equally far from the sun on the lens.
test('valley air responds to a hidden sun, depth and the transition out of the inn street', async t => {
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const paints = [0, .5, 1].map(openRoad =>
    selectPaintings(new Vector3(), { courseStyle: 0, openRoad }).toArray());
  paints.push(paints[0]!, selectPaintings(new Vector3(), { courseStyle: 2, openRoad: 0 }).toArray());
  const rows = await page.evaluate(({ shader, paints }) => {
    const canvas = document.createElement('canvas');
    canvas.width = 28;
    canvas.height = 1;
    const gl = canvas.getContext('webgl2', { antialias: false })!;
    const program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(4.*float(gl_VertexID & 1)-1.,4.*float(gl_VertexID >> 1)-1.,0.,1.);}'],
      [gl.FRAGMENT_SHADER, shader],
    ] as const) {
      const stage = gl.createShader(type)!;
      gl.shaderSource(stage, '#version 300 es\n' + source);
      gl.compileShader(stage);
      if (!gl.getShaderParameter(stage, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(stage)!);
      gl.attachShader(program, stage);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    gl.disable(gl.DITHER);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    const paintings = gl.getUniformLocation(program, 'paintings');
    const night = gl.getUniformLocation(program, 'storyNight');
    gl.uniform4f(gl.getUniformLocation(program, 'morningSun'), .5, .5, 1, 0);
    return paints.map((paint, i) => {
      gl.uniform3fv(paintings, paint);
      gl.uniform1f(night, i >= 3 ? 0 : 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
        new Uint8Array([i === 1 ? 0 : 255, 0, 0, 255]));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const samples = new Uint8Array(4 * canvas.width);
      gl.readPixels(0, 0, canvas.width, 1, gl.RGBA, gl.UNSIGNED_BYTE, samples);
      if (gl.getError()) throw Error('Air probe draw failed');
      return Array.from(samples);
    });
  }, { paints, shader: `precision highp float;
    uniform sampler2D bloom2;
    const vec3 exposure = vec3(2.);
    const vec2 resolution = vec2(1440.,810.);
    vec2 vUv;
    ${REAL_GRADE_GLSL}
    ${COURSE_GRADE_GLSL}
    out vec4 result;
    void main(){
      float x = floor(gl_FragCoord.x);
      vUv = vec2(.5,x == 3. ? .63 : .37);
      if (x == 4.) vUv.x = .91;
      float z = x == 0. ? 6. : x == 1. ? 18. : 210.;
      result = vec4(sunriseAir(vec3(0.),z),innStreet());
      // Lantern, white sign, brake lamp, near and distant shadows,
      // extended highlight (encode at half scale), and black point.
      if (x == 5.) result.rgb = valleyPrint(vec3(.9,.7,.5), 20.);
      if (x == 6.) result.rgb = valleyPrint(vec3(.96), 20.);
      if (x == 7.) result.rgb = valleyPrint(vec3(1.,.1,.1), 20.);
      if (x == 8.) result.rgb = valleyPrint(vec3(.14), 20.);
      if (x == 9.) result.rgb = valleyPrint(vec3(.14), 480.);
      if (x == 10.) result.rgb = valleyPrint(vec3(1.4,.8,.5), 20.) * .5;
      if (x == 11.) result.rgb = valleyPrint(vec3(0.), 20.);
      // Resolve a paper lamp, the same lamp against a bank of other
      // lights, and sources that should not make amber halos.
      vec3 lamp = vec3(1.,.52,.19);
      if (x == 12.) result.rgb = lanternScatter(lamp, vec3(0.), 20., 1.);
      if (x == 13.) result.rgb = lanternScatter(lamp, lamp, 20., 1.);
      if (x == 14.) result.rgb = lanternScatter(lamp, vec3(0.), 410., 1.);
      if (x == 15.) result.rgb = lanternScatter(vec3(1.,.05,.03), vec3(0.), 20., 1.);
      if (x == 16.) result.rgb = lanternScatter(vec3(1.), vec3(0.), 20., 1.);
      if (x == 17.) result.rgb = lanternScatter(lamp, vec3(0.), .8, 1.);
      if (x == 18.) result.rgb = valleyPrint(vec3(.99,.82,.5), 20.);
      if (x == 19.) result.rgb = 6. * valleyBounce(vec3(.09),vec3(0.),25.);
      if (x == 20.) result.rgb = 6. * valleyBounce(vec3(.09),vec3(.04,.022,.007),25.);
      if (x == 21.) result.rgb = valleyBounce(vec3(.93,.87,.67),vec3(.2),25.);
      if (x == 22.) result.rgb = 10. * innMist(lamp, 6.);
      if (x == 23.) result.rgb = 10. * innMist(lamp, 21.);
      if (x == 24.) result.rgb = 10. * innMist(lamp, 80.);
      if (x == 25.) result.rgb = 10. * innMist(lamp, 290.);
      if (x == 26.) result.rgb = 10. * innMist(vec3(1.,.05,.03), 80.);
      if (x == 27.) result.rgb = 10. * innMist(vec3(.2,.3,1.), 80.);
    }` });
  const [open, blocked, forest, day, dawn] = rows;
  assert.ok(open && blocked && forest && day && dawn);
  assert.deepEqual(open.slice(0,3), [0,0,0], 'near surfaces stay clear');
  assert.ok(open[4]! > 0 && open[4]! < open[8]!, 'scatter increases through successive blocks');
  assert.ok(open[8]! > open[9]! && open[9]! > open[10]!, 'low sun is warm');
  assert.ok(open[8]! > 2 * open[12]!, 'valley is brighter than the air overhead');
  assert.equal(open[16], 0, 'no stray glow across the lens');
  assert.ok(blocked.slice(0,20).every((v,i) => i % 4 === 3 || v === 0), 'occluded sun contributes no scatter');
  assert.equal(open[3], 255);
  assert.ok(Math.abs(blocked[3]! - 128) <= 1);
  assert.equal(forest[3], 0);
  assert.equal(day[3], 0);
  assert.ok(open[22]! < blocked[22]! && blocked[22]! < forest[22]!, 'gold fades on leaving town');
  assert.ok(open[22]! < dawn[22]! && dawn[22]! < day[22]!, 'paler morning sun');
  assert.ok(open[32]! < day[32]! && open[34]! > day[34]!, 'cool shadows by the inns');
  assert.ok(dawn[34]! > day[34]! && dawn[34]! > dawn[32]!, 'blue skylight on shaded asphalt');
  assert.deepEqual(forest.slice(20), day.slice(20), 'day and forest retain the source colours');
  for (const offset of [24,28,36,40,44]) for (const row of rows)
    assert.deepEqual(row.slice(offset,offset+3),day.slice(offset,offset+3));
  const red = (row: number[], pixel: number) => row[4 * pixel]!;
  for (const row of [open,dawn]) {
    assert.ok(row[78]! > red(row,19), 'sky fills the shadow with blue');
    assert.ok(red(row,20) > red(row,19), 'a nearby lamp warms the shadow');
    assert.deepEqual(row.slice(84,87), day.slice(84,87), 'the bounce leaves bright surfaces alone');
    assert.ok(red(row,24)>red(row,23) && red(row,23)>0, 'lantern mist builds up along the street');
    for (const pixel of [22,25,26,27])
      assert.deepEqual(row.slice(4*pixel,4*pixel+3), [0,0,0], 'no mist on silhouettes, horizon, tail lamps or sky');
  }
  assert.ok(red(open,24)>red(dawn,24) && red(day,24)===0);
  assert.ok(red(open,12) > red(dawn,12) && red(dawn,12) > 0, 'dawn has a fainter halo');
  assert.ok(red(open,12) > red(open,13) && red(open,13) > 0, 'overlapping halos taper off');
  assert.ok(red(open,17) < red(open,12), 'a nearby lamp does not veil the lens');
  assert.ok(open[74]! > open[22]!, 'the hot core is paler than its paper shade');
  for (const row of rows) for (const pixel of [14,15,16])
    assert.deepEqual(row.slice(pixel*4, pixel*4+3), [0,0,0], 'no haze on distant lights, tail lamps or white signs');
});
