import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { decorateRealAsphalt } from '../src/game/three/real/road';
import { PASS_SUN } from '../src/game/three/real/sunrise';

test('the road bank moves the solar highlight and lowering the camera moves the reflected lamp', async t => {
  // Run the two actual BRDFs on a controlled strip. The sun and lamp
  // are fixed. Only the surface inclination and camera pose change.
  const material = new THREE.MeshStandardMaterial();
  t.after(() => material.dispose());
  decorateRealAsphalt(material);
  const program = { ...THREE.ShaderLib.standard, uniforms: {} } as unknown as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(program, {} as THREE.WebGLRenderer);
  const shader = program.fragmentShader;
  const fragment = `#version 300 es
    precision highp float;
    const float soraNightGlints = 1., soraOnsen = 1.;
    ${shader.slice(shader.indexOf('vec2 soraMorningLight ='), shader.indexOf('float soraMapleLight ='))}
    ${shader.slice(shader.indexOf('vec3 soraRoadReflection('), shader.indexOf('uniform float soraRealFilmLobeGain;'))}
    out vec4 colour;
    void main() {
      int i = int(gl_FragCoord.x);
      vec3 sun = vec3(${PASS_SUN.toArray().join(',')});
      vec3 up = vec3(0.,1.,0.);
      vec3 bank = normalize(vec3(.32,1.,0.));
      soraMorningNormal = i == 1 || i == 2 ? bank : up;
      soraMorningLight.x = i == 3 ? 0. : 1.;
      vec3 toward = reflect(sun, i == 2 ? bank : up);
      float day = soraMorningStone(toward,.59,i == 4 ? 0. : 1.).r;
      // A five-metre streetlight, ten metres away. A horizontal mirror
      // places its reflection at 10 * eye / (5 + eye) from the camera.
      float eye = i < 2 ? 2. : 1.;
      float range = i == 0 || i == 2 ? 20./7. : 10./6.;
      if (i == 4) range += .18;
      vec4 source = vec4(0.,1.,5.-eye,.1);
      vec2 dir = vec2(0.,1.);
      vec3 clearWater = soraRoadReflection(source,dir,eye/range,eye,range,vec2(.01,.04),.013);
      vec3 film = soraRoadReflection(source,dir,eye/range,eye,range,vec2(.01,.04),.175);
      colour = vec4(day / (1. + day), clearWater.x, film.x, 1.);
    }`;
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const values = await page.evaluate(fragment => {
    const canvas = document.createElement('canvas');
    canvas.width = 5; canvas.height = 1;
    const gl = canvas.getContext('webgl2', { antialias: false })!;
    const p = gl.createProgram()!;
    const vertex = '#version 300 es\nvoid main(){ gl_Position = vec4(4.*float(gl_VertexID&1)-1.,4.*float(gl_VertexID>>1)-1.,0.,1.); }';
    for (const [kind, body] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const stage = gl.createShader(kind)!;
      gl.shaderSource(stage, body);
      gl.compileShader(stage);
      if (!gl.getShaderParameter(stage, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(stage)!);
      gl.attachShader(p, stage);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)!);
    gl.useProgram(p);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const rgba = new Uint8Array(5 * 4);
    gl.readPixels(0, 0, 5, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
    return Array.from(rgba);
  }, fragment);
  const [level, off, aligned, shade, rough] = values.filter((_, i) => i % 4 === 0);
  assert.ok(level > 2 * off && aligned > 2 * off, 'the reflection tracks the tilted surface');
  assert.ok(level > rough, 'the polished path has a narrower, brighter highlight');
  assert.equal(shade, 0, 'the eave cuts off the direct reflection');
  const [high, highNear, lowFar, low, displaced] = values.filter((_, i) => i % 4 === 1);
  assert.ok(high >= 254 && low >= 254 && highNear < 2 && lowFar < 2);
  assert.ok(displaced < 2 && values[18] > 160, 'the same lamp spreads further over rough binder');
});
