import assert from 'node:assert/strict';
import test from 'node:test';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { WINDSCREEN_GLSL } from '../src/game/three/real/windscreen';
import { bladeReach, blades, STROKE, wiperAngle, wiperSpeed } from '../src/game/three/real/wipers';

test('windscreen water follows each blade and scatters brake light where passing spray hits', async t => {
  // Sample the actual blade position, independently of the inverse in the
  // fragment shader. Both the outward and return crossings must clear it.
  const cases = (['hachiroku', 'kakeru'] as const).flatMap(body => blades(body).flatMap(arm =>
    [.17, .36, .72, .94].map(seconds => {
      const a = arm.w + wiperAngle(seconds);
      const point = (along: number) => [arm.x + along*Math.cos(a) - arm.z*Math.sin(a),
        arm.y + along*Math.sin(a) + arm.z*Math.cos(a)];
      return { arm: arm.toArray(), span: bladeReach(body).toArray(), seconds, point: point(.38), beyond: point(.72),
        sweep: [Math.cos(a),Math.sin(a),wiperSpeed(seconds)] };
    })));
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const { pixels, haze } = await page.evaluate(({ fragment, cases }) => {
    const canvas = document.createElement('canvas');
    canvas.width = 192; canvas.height = 76;
    const gl = canvas.getContext('webgl2')!, program = gl.createProgram()!;
    for (const [type, src] of [
      [gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(4.*float(gl_VertexID & 1)-1.,4.*float(gl_VertexID >> 1)-1.,0.,1.);}'],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, '#version 300 es\n' + src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    gl.viewport(0,0,1,1);
    const pixels = cases.map(({arm, span, seconds, point, beyond, sweep}) => {
      gl.uniform4fv(gl.getUniformLocation(program, 'windscreenBlades[0]'), arm);
      gl.uniform2fv(gl.getUniformLocation(program, 'windscreenReach'), span);
      gl.uniform2fv(gl.getUniformLocation(program, 'samplePoint'), point);
      gl.uniform2fv(gl.getUniformLocation(program, 'outside'), beyond);
      gl.uniform3fv(gl.getUniformLocation(program, 'windscreenSweep[0]'),sweep);
      const [before, after, frozen] = [seconds - .02, seconds + .02, -1].map(clock => {
        gl.uniform4f(gl.getUniformLocation(program, 'windscreenState'), 1, 0, 0, clock);
        gl.drawArrays(gl.TRIANGLES,0,3);
        const bytes = new Uint8Array(4);
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
        return [...bytes];
      });
      return { before, after, frozen };
    });
    // Look straight through a flat 96 x 38 cm patch with the wipers
    // parked and no rain. Only water from the tyre fan can scatter light.
    const loc = gl.getUniformLocation.bind(gl,program);
    const { width, height } = canvas;
    gl.viewport(0,0,width,height);
    gl.uniform2f(loc('resolution'),width,height);
    gl.uniform4f(loc('windscreenState'),0,1,.6,-1);
    gl.uniform3f(loc('windscreenSweep[0]'),1,0,0);
    gl.uniform3f(loc('windscreenEye'),0,.23,-1);
    gl.uniform3f(loc('windscreenEdges'),.6,.6,.6);
    gl.uniform4f(loc('windscreenSheet'),0,0,1,0);
    gl.uniformMatrix3fv(loc('windscreenRays'),false,[.48,0,0,0,.19,0,0,0,1]);
    const haze = [-1,1,0,1].map((side,i) => {
      gl.uniform4f(loc('windscreenSpray[0]'),.245*side,.23,.11,Math.abs(side));
      gl.uniform1f(loc('sampleDepth'),i === 3 ? .6 : 2);
      gl.drawArrays(gl.TRIANGLES,0,3);
      const bytes = new Uint8Array(width*height*4);
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      let left = 0, right = 0, green = 0;
      for (let j = 0; j < bytes.length; j+=4) {
        if (j/4%width < width/2) left += bytes[j]!;
        else right += bytes[j]!;
        green += bytes[j+1]!;
      }
      return { left, right, green };
    });
    return { pixels, haze };
  }, { cases, fragment: `precision highp float;
    uniform vec2 samplePoint, outside, resolution;
    uniform float sampleDepth;
    uniform sampler2D hdr;
    vec2 vUv;
    ${WINDSCREEN_GLSL}
    out vec4 result;
    void main() {
      if (sampleDepth > .0) {
        vUv = gl_FragCoord.xy / resolution;
        result = vec4(throughWindscreen(vec3(0.),vec3(.52,.045,.018),sampleDepth),1.);
        return;
      }
      float lip;
      float age = sinceBlade(samplePoint, windscreenBlades[0], lip);
      float edge = sinceBlade(outside, windscreenBlades[0], lip);
      // Sample 8 mm to each side of the rubber, including the stationary
      // case. The wave must switch sides when the crank reverses.
      vec3 sweep = windscreenSweep[0];
      if (windscreenState.w < 0.) sweep.z = 0.;
      vec2 offset = .008 * vec2(-sweep.y,sweep.x);
      float outward = bladeWater(samplePoint+offset,windscreenBlades[0],sweep,.001).z;
      float inward = bladeWater(samplePoint-offset,windscreenBlades[0],sweep,.001).z;
      result = vec4(age, edge, outward, inward);
    }` });
  for (const [i, { before, after, frozen }] of pixels.entries()) {
    const label = 'blade at ' + cases[i]!.seconds + 's of ' + STROKE;
    assert.ok(before[0]! > 45 && after[0]! >= 4 && after[0]! <= 6, label);
    assert.equal(after[1], 255, label);
    assert.ok(Math.abs(frozen[0]! - 31) <= 1, label);
    const outbound = cases[i]!.seconds < STROKE/2;
    assert.ok(after[outbound ? 2 : 3] > 120, label);
    assert.equal(after[outbound ? 3 : 2],0,label);
    assert.deepEqual(frozen.slice(2),[0,0],label);
  }
  for (const [i, { left, right, green }] of haze.entries()) {
    if (i === 0) assert.ok(left > 10*right);
    if (i === 1) assert.ok(right > 10*left);
    if (i < 2) assert.ok(green > 0 && left + right > 8*green);
    else assert.equal(left + right + green,0,'dry or occluded glass');
  }
});
