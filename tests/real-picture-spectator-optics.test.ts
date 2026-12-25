import assert from 'node:assert/strict';
import test from 'node:test';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { CORNEA_REFLECTION, SPECTATOR_EYES } from '../src/game/three/real/spectator-eyes';

// Isolate the light from the eye in the resting head frame. Red is the
// corneal highlight, green the meniscus and blue the lower iris return.
// The atlas and shop light are optional and intentionally absent here.
const opticalPass = /* glsl */ `#version 300 es
precision highp float;
uniform vec3 pose;
uniform sampler2D irisSheet, streetSheet;
out vec4 colourOut;
void main() {
  vec2 eye = gl_FragCoord.xy*.125-vec2(16.,8.);
  vec2 local = vec2(1.1*(32.+eye.x),eye.y), tile = vec2(0.);
  int index = 0;
  vec3 complexionFit[1] = vec3[1](vec3(1.));
  vec3 mark = vec3(0.), vWalk = vec3(-1.), vCut = vec3(0.,pose.x,0.), vLook = vec3(0.);
  vec4 skin = vec4(.3), vEyeRight = vec4(1.,0.,0.,eye.y), vEyeUp = vec4(0.,1.,0.,1.4);
  mat4 viewMatrix = mat4(1.);
  vec3 vViewPosition = vec3(pose.y,0.,1.), vWindowLight = vec3(0.);
  float resolve = 1., walkNight = pose.z, hairCover = 0., cavity = 0., irisReady = 0.;
  float skinGloss = 0., warp = 0., ocularMask = 0., eyeFilm = 0., irisFill = 0.;
  float corneaWeight = 0., tear = 0., glint = 0., amberGlint = 0.;
  vec3 normal = vec3(0.,0.,1.), corneaNormal = normal, streetReflection = vec3(0.);
  vec2 footprint = vec2(.125), irisPoint = vec2(0.);
  ${SPECTATOR_EYES}
  ${CORNEA_REFLECTION}
  colourOut = vec4(glint,tear,irisFill,streetReflection.r);
}`;

test('the catchlight tracks the view, the meniscus stays on the lid and a blink hides both', async t => {
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const [front, side, night, closed, nightSide, nightClosed] = await page.evaluate(fragment => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const gl = canvas.getContext('webgl2', { antialias: false })!;
    const program = gl.createProgram()!;
    const vertex = `#version 300 es
      void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1)*4.-1.,0.,1.); }`;
    for (const [type, source] of [[gl.VERTEX_SHADER,vertex], [gl.FRAGMENT_SHADER,fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    gl.disable(gl.DITHER);
    const pixels = new Uint8Array(canvas.width*canvas.height*4);
    const samples = [];
    for (const pose of [[0,0,0],[0,.33,0],[0,0,1],[1,0,0],[0,.33,1],[1,0,1]]) {
      gl.uniform3fv(gl.getUniformLocation(program,'pose'),pose);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      if (gl.getError() !== gl.NO_ERROR) throw Error('Invalid optical pass');
      let peak = 0, x = 0, film = 0, iris = 0, pupil = 0;
      let lamp = 0, lampX = 0;
      for (let i=0;i<pixels.length;i+=4) {
        const col = i/4 % canvas.width, row = Math.floor(i/4 / canvas.width);
        if (pixels[i]>peak) { peak=pixels[i]; x=col; }
        if (pixels[i+3]>lamp) { lamp=pixels[i+3]; lampX=col; }
        if (row>78) film += pixels[i+1];
        iris += pixels[i+2];
        if (Math.abs(col-128)<6 && Math.abs(row-64)<6) pupil += pixels[i+2];
      }
      samples.push({peak,x,film,iris,pupil,lamp,lampX});
    }
    return samples;
  }, opticalPass);
  assert.ok(front.peak>64 && side.x>front.x+5);
  assert.ok(night.peak>0 && night.peak<front.peak*.5);
  assert.ok(front.film>0 && front.iris>0);
  assert.equal(front.pupil,0,'light through the iris must stop at the pupil');
  assert.equal(closed.peak + closed.film + closed.iris,0);
  assert.ok(night.lamp > front.lamp + 30, 'the opposite windows take over from the bright sky');
  assert.ok(nightSide.lampX > night.lampX + 5, 'the night reflection crosses the eye with the view');
  assert.equal(nightClosed.lamp,0,'the opposite windows disappear during a blink');
});
