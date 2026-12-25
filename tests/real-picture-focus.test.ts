import assert from 'node:assert/strict';
import test from 'node:test';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { CLOSE_FOCUS_GLSL } from '../src/game/three/real/focus';

test('only an out-of-focus background behind a nearby long-lens subject gathers light', async t => {
  const browser = await launchChromium({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  const samples = await page.evaluate(fragment => {
    const canvas = document.createElement('canvas');
    canvas.width = 8; canvas.height = 1;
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
    // White surroundings and a black centre make any spill measurable.
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
      new Uint8Array([255,255,255,255]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const bytes = new Uint8Array(4 * canvas.width);
    gl.readPixels(0, 0, canvas.width, 1, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    if (gl.getError()) throw Error('Failed to evaluate focus disc');
    return Array.from(bytes.filter((_, i) => i % 4 === 0));
  }, `precision highp float;
    uniform sampler2D hdr,worldDepth;
    const vec2 resolution = vec2(1440.,810.), vUv = vec2(.2,.7);
    const float worldRect = 0., depthJitter = 0., projection = 0.;
    vec4 nightLens, cockpitLens;
    int mode;
    float viewDistance(float d, float p) { return 30.; }
    vec2 depthUv(vec2 uv, float rect, float jitter) { return uv; }
    bool carLayerInFront(float car, float world) { return car < world; }
    float carLayerDistanceAt(vec2 pixel) {
      vec2 uv = pixel / resolution;
      // The subject spans the three focus points. Introduce a single
      // stray depth at the centre, or a nearby occluder over all taps.
      if (uv.x < .4) return mode == 4 ? 1. : 40.;
      if (mode == 5) return 9.;
      if (mode == 6 && abs(uv.x-.5)<.01) return 12.;
      return 1.4;
    }
    ${CLOSE_FOCUS_GLSL}
    out vec4 result;
    void main(){
      mode = int(gl_FragCoord.x);
      nightLens = vec4(0.,0.,0.,mode == 1 ? 13. : 65.);
      cockpitLens = vec4(mode == 2 ? 1. : 0.);
      float depth = mode == 3 ? 1.47 : mode == 7 ? .6 : 15.;
      result = vec4(focusField(vec3(0.),depth),1.);
    }`);
  assert.ok(samples[0]! > 200, 'bright disc behind the subject');
  assert.deepEqual(samples.slice(1,6), [0,0,0,0,0], 'wide, cockpit, in focus, occluded, distant');
  assert.equal(samples[6],samples[0], 'a single stray depth cannot change focus');
  assert.equal(samples[7],0, 'foreground stays clear');
});
