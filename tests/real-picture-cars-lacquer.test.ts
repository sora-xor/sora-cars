import assert from 'node:assert/strict';
import test from 'node:test';
import type * as THREE from 'three';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { paintEnamel } from '../src/game/three/real/car-enamel';

// Read back the reflected directions, not display colours. A bright sky can
// make a hatch with the wrong crown look quite convincing in a single still.
test('the coupe reflects the street over the hatch and rounds from tarmac to sky at the bumper', { timeout: 120_000 }, async () => {
  const shader = {
    uniforms: {}, fragmentShader: '',
    vertexShader: `
      uniform vec3 normal, position;
      uniform mat4 modelMatrix;
      out vec3 reflection;
      void main() {
        mat3 basis = mat3(modelMatrix);
        vec3 eye = vec3(0.,2.14,-7.84);
        vec3 incident = basis * normalize(position - eye);
        vec3 panelNormal = normalize(basis * normal + soraPanelAxis.xyz);
        reflection = reflect(incident, panelNormal);
        gl_Position = vec4(0.,0.,0.,1.);
        gl_PointSize = 1.;
      }`,
  } as THREE.WebGLProgramParametersWithUniforms;
  paintEnamel(shader);
  const browser = await launchChromium({ headless: true });
  try {
    const page = await browser.newPage();
    const rays = await page.evaluate(source => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const gl = canvas.getContext('webgl2', { antialias: false })!;
      const program = gl.createProgram()!;
      const fragment = 'in vec3 reflection; out vec4 color; void main(){color = vec4(.5 + .5 * reflection,1.);}';
      for (const stage of [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER]) {
        const part = gl.createShader(stage)!;
        gl.shaderSource(part, '#version 300 es\nprecision highp float;\n' +
          (stage === gl.VERTEX_SHADER ? '#define SORA_PRESSED_COUPE\n#define varying out\n' + source : fragment));
        gl.compileShader(part);
        if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(part)!);
        gl.attachShader(program, part);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
      gl.useProgram(program);
      const result: Array<{x: number, y: number, z: number}> = [];
      // Cross sections through the stock coupe, including the last
      // stretch before the sheet curls around the outer tail lamps.
      for (const [x, y, z, nx, ny, turn] of [
        [0, .887, -1.937, 0, .563, 0], [0, .789, -1.985, 0, .365, 0], [0, .789, -1.985, 0, .365, Math.PI / 2],
        [.643, .786, -1.965, .138, .321, 0], [-.643, .786, -1.965, -.138, .321, 0],
        [.345, .488, -2.085, .02, .27, 0], [.345, .496, -2.083, .02, .45, 0], [.345, .508, -2.063, .01, .96, 0],
      ] as const) {
        const c = Math.cos(turn), s = Math.sin(turn);
        gl.uniformMatrix4fv(gl.getUniformLocation(program, 'modelMatrix'), false,
          [c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1]);
        gl.uniform3f(gl.getUniformLocation(program, 'position'), x, y, z);
        gl.uniform3f(gl.getUniformLocation(program, 'normal'), nx, ny, -Math.sqrt(1 - nx*nx - ny*ny));
        gl.drawArrays(gl.POINTS, 0, 1);
        const pixel = new Uint8Array(4);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        result.push({ x: pixel[0]! / 127.5 - 1, y: pixel[1]! / 127.5 - 1, z: pixel[2]! / 127.5 - 1 });
      }
      return { sill: result[0]!, lower: result[1]!, turned: result[2]!, left: result[3]!, right: result[4]!,
        lip: result[5]!, roll: result[6]!, ledge: result[7]! };
    }, shader.vertexShader);
    assert.ok(rays.lower.y > .11 && rays.lower.y < .39 && rays.lower.z < -.9);
    assert.ok(rays.sill.y > .56 && rays.sill.y < .9);
    assert.ok(Math.abs(rays.turned.y - rays.lower.y) < .01);
    assert.ok(Math.abs(rays.turned.x - rays.lower.z) < .01);
    assert.ok(rays.left.x > .55 && rays.left.x < .8 && rays.left.z < -.61);
    assert.ok(Math.abs(rays.left.x + rays.right.x) < .01);
    assert.ok(rays.lip.y < 0 && rays.roll.y > .15 && rays.roll.y < .50 && rays.ledge.y > .7);
  } finally { await browser.close(); }
});
