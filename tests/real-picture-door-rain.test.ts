import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { BODY_IDS } from '../src/game/car-builds';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { handwheelColumn } from '../src/game/three/period-cars/handwheel';
import { bodyFrame } from '../src/game/three/period-cars/shell';
import { CockpitCamera } from '../src/game/three/real/cockpit';
import { DOOR_RAIN_GLSL, doorRainUniforms } from '../src/game/three/real/door-rain';

test('side glass cuts out the seals, keeps closer trim dry and carries water aft at speed', async t => {
  const pane = doorRainUniforms(), seat = new CockpitCamera();
  const probes = BODY_IDS.flatMap(body => {
    const frame = body === 'hachiroku' ? null : bodyFrame(BODY_SPECS[body]);
    const hub = frame ? handwheelColumn(frame).hub : new THREE.Vector3(-.36449,.75162,.32339);
    seat.place(new THREE.PerspectiveCamera(),new THREE.Group(),{ hub, body, drop: 0, wipers: { value: 0 } },
      { speed: 38, steer: .28, slip: .01, braking: false, boosting: false },3,true,false);
    pane.update(seat);
    const { doorSill, doorRoof, doorEdge } = pane.uniforms;
    const eye = seat.eye.toArray();
    return [-1,1].flatMap(sign => [.28,.52,.66].map(f => {
      // Shoot through both doors, halfway between the roof and belt.
      const z = frame ? THREE.MathUtils.lerp(frame.roofFront,frame.cowl,f) : .32*f;
      const cab = frame?.cabin(z);
      const x = sign*(cab ? .5*(cab.topHalf+cab.baseHalf) : .672);
      const y = cab ? .5*(cab.top+cab.base) : 1.;
      const ray = (height: number) => new THREE.Vector3(x,height,z).sub(seat.eye).toArray();
      return { body, eye, glass: ray(y), steel: ray((cab?.base ?? .84)-.05), sill: doorSill.value.toArray(),
        roof: doorRoof.value.toArray(), edge: doorEdge.value.toArray() };
    }));
  });
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const { points, drops } = await page.evaluate(({ probes, source }) => {
    const canvas = document.createElement('canvas');
    canvas.width = 96; canvas.height = 32;
    const gl = canvas.getContext('webgl2')!, program = gl.createProgram()!;
    for (const [type, text] of [
      [gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(4.*float(gl_VertexID & 1)-1.,4.*float(gl_VertexID >> 1)-1.,0.,1.);}'],
      [gl.FRAGMENT_SHADER, source],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader,'#version 300 es\n'+text);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    const loc = gl.getUniformLocation.bind(gl,program);
    const points = probes.map(({ eye, glass, steel, sill, edge, roof }) => {
      gl.uniform3fv(loc('windscreenEye'),eye);
      gl.uniform4fv(loc('doorSill'),sill);
      gl.uniform4fv(loc('doorRoof'),roof);
      gl.uniform2fv(loc('doorEdge'),edge);
      gl.uniform3fv(loc('glass'),glass);
      gl.uniform3fv(loc('steel'),steel);
      gl.drawArrays(gl.TRIANGLES,0,3);
      const pixel = new Uint8Array(4);
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
      return [...pixel];
    });
    const drops = [.19,.72,.19].map(seconds => {
      gl.uniform4f(loc('windscreenState'),1,1,seconds,0);
      gl.drawArrays(gl.TRIANGLES,0,3);
      const data = new Uint8Array(96*32*4);
      gl.readPixels(0,0,96,32,gl.RGBA,gl.UNSIGNED_BYTE,data);
      let x = 0, total = 0;
      for (let i = 0; i < data.length; i += 4) {
        x += data[i]!*((i/4)%96); total += data[i]!;
      }
      return x/total;
    });
    return { points, drops };
  }, { probes, source: `precision highp float;
    uniform vec3 windscreenEye, glass, steel;
    uniform vec4 windscreenState;
    uniform sampler2D hdr;
    uniform vec2 vUv, resolution;
    // Pin the seed so both samples observe one bead before it detaches.
    vec3 glassNoise(vec3 p) { return vec3(.5,.5,0.); }
    ${DOOR_RAIN_GLSL}
    out vec4 result;
    void main() {
      if (windscreenState.x > .0) {
        result = vec4(doorRun(gl_FragCoord.xy * .117/96.,.002,1.).z);
        return;
      }
      vec2 p; float z;
      float gap = doorOpening(glass,2.,p,z);
      float error = abs(z - 1.)*length(glass);
      float panel = doorOpening(steel,2.,p,z);
      float hand = doorOpening(glass,.65,p,z);
      result = vec4(step(.012,gap),step(.0,panel),step(.0,hand),step(error,.014));
    }` });
  points.forEach((point,i) => assert.deepEqual(point,[255,0,0,255],probes[i]!.body+' ray '+i));
  assert.ok(drops[0]! - drops[1]! > 19);
  assert.equal(drops[0],drops[2]);
});
