import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { CABIN_LIGHT_GLSL, createCabinLight } from '../src/game/three/real/cabin-light';
import { realFrame, type RealFrame } from '../src/game/three/real/frame';
import { createWetLights } from '../src/game/three/real/wet-lights';

function fixture() {
  const field = createCabinLight(), lights = createWetLights().uniforms;
  const car = new THREE.Group(), cars = [car];
  const frame: RealFrame = { ...realFrame, cars, view: 'cockpit', rain: 1, night: 1 };
  const mount: Parameters<typeof field.update>[1] = {
    hub: new THREE.Vector3(-.36,.78,.27), body: 'hachiroku', drop: 0, wipers: { value: 0 },
  };
  const tubes: THREE.Vector4[] = [], walls: THREE.Vector4[] = [];
  const draw = () => field.update(frame, mount, lights, tubes, walls);
  lights.wetPairCount.value = 1;
  lights.wetCentre.value[0]!.set(0,.62,-6,.61);
  lights.wetAxis.value[0]!.set(0,0,1,22);
  lights.wetSide.value[0]!.set(1,0,0,22);
  lights.wetBulb.value[0]!.set(1,.644,.195,1);
  return { car, cars, lights, frame, draw, mount, tubes, walls, owner: field.uniforms.cabinOwner.value,
    sources: field.uniforms.cabinSource.value, colours: field.uniforms.cabinFlux.value, uniforms: field.uniforms };
}

test('bulb positions follow the current sprung pose through a bank and a replay cut', () => {
  const { car, draw, mount, lights, owner, sources, colours } = fixture();
  car.position.set(-315,7,135);
  car.rotation.set(.14,2,.09);
  mount.drop = -.05;
  // The render graph has not yet updated matrixWorld.
  const world = (x: number, y: number, z: number) => new THREE.Vector3(x,y,z).applyQuaternion(car.quaternion);
  lights.wetCentre.value[0]!.set(...world(0,.62,-6).add(car.position).toArray(),.61);
  lights.wetAxis.value[0]!.set(...world(0,0,1).toArray(),22);
  lights.wetSide.value[0]!.set(...world(1,0,0).toArray(),22);
  draw();
  assert.ok(new THREE.Vector3().copy(owner).distanceTo(world(0,-.05,0).add(car.position)) < 1e-6);
  for (const i of [0,1]) {
    assert.ok(sources[i]!.clone().sub(new THREE.Vector4(i ? .61 : -.61,.67,-6,1)).length() < 1e-6);
    const c = colours[i]!;
    assert.ok(c.x > .4 && Math.abs(c.z/c.x - .195) < 1e-6);
  }
  car.position.z += 50;
  draw();
  assert.ok(colours.every(c => c.lengthSq() === 0));
});

test('an intervening racer masks the near bulb first, and hidden slots cannot cast shadows', () => {
  const { cars, draw, colours } = fixture();
  draw();
  const full = colours[0]!.x;
  const blocker = new THREE.Group();
  cars.push(blocker);
  blocker.position.z = -3;
  draw();
  assert.equal(colours[0]!.x + colours[1]!.x,0);
  blocker.position.x = .95;
  draw();
  assert.equal(colours[0]!.x,full);
  assert.ok(colours[1]!.x < .04*full);
  blocker.visible = false;
  draw();
  assert.equal(colours[1]!.x,full);
});

test('only inward-facing lamps contribute, with separate brake power and smoke tint', () => {
  const { lights, draw, colours, car } = fixture();
  lights.wetCentre.value[0]!.z = 1.7;
  lights.wetTailCount.value = 1;
  lights.wetTailCentre.value[0]!.set(0,.7,-1.7,.58);
  lights.wetTailAxis.value[0]!.set(0,0,-1,6);
  lights.wetTailSide.value[0]!.set(1,0,0,.17);
  draw();
  assert.ok(colours.every(c => c.lengthSq() === 0));
  lights.wetTailCentre.value[0]!.z = 4;
  draw();
  const idle = colours[2]!.x;
  assert.ok(idle > 0);
  lights.wetTailAxis.value[0]!.w = 25;
  draw();
  const stop = colours[2]!.clone();
  assert.ok(stop.x > 2.6*idle && stop.y < .05*stop.x);
  car.userData.build = { tint: 'dark' };
  draw();
  assert.ok(Math.abs(colours[2]!.x / stop.x - .14/.64) < 1e-6);
});

test('window lights blend across the centreline, follow the body and switch off outside Cockpit', () => {
  const { tubes, walls, frame, draw, mount, car, colours, uniforms, owner } = fixture();
  tubes.push(new THREE.Vector4(0,4,7,1), new THREE.Vector4(.1,1,.4,.8));
  draw();
  assert.ok(colours[4]!.y > 0 && colours[4]!.equals(colours[5]!));
  const coupe = uniforms.cabinRoof.value.y;
  tubes[0]!.x = -5;
  walls.push(new THREE.Vector4(4,3,6,-.9));
  mount.body = 'hibari';
  draw();
  assert.ok(colours[4]!.y > colours[4]!.z && colours[5]!.z > colours[5]!.y);
  assert.ok(uniforms.cabinRoof.value.y > coupe + .25);
  frame.night = 0;
  draw();
  assert.ok(colours[4]!.lengthSq() + colours[5]!.lengthSq() === 0);
  assert.equal(owner.w,1);
  frame.view = 'chase';
  draw();
  assert.equal(owner.w,0);
  frame.view = 'cockpit';
  car.visible = false;
  draw();
  assert.equal(owner.w,0);
});

test('the light field follows the grips in column space and clears them on a cut', () => {
  const { draw, mount, uniforms, frame } = fixture();
  const axis = new THREE.Vector3(0,.32,-.947).normalize();
  const left = mount.hub.clone().add(new THREE.Vector3(.15,.048,-.082));
  const right = mount.hub.clone().add(new THREE.Vector3(-.15,.048,-.082));
  mount.grip = { axis, left, right };
  draw();
  const hands = uniforms.cabinHands.value;
  for (const hand of [hands[1]!, hands[3]!]) {
    const fromHub = hand.clone().sub(mount.hub);
    assert.ok(Math.abs(fromHub.dot(axis)-.015) < .0001);
    assert.ok(Math.abs(fromHub.projectOnPlane(axis).length()-.155) < .0001);
  }
  const before = hands[1]!.clone();
  left.sub(mount.hub).applyAxisAngle(axis,.71).add(mount.hub);
  draw();
  assert.ok(hands[1]!.distanceTo(before) > .09);
  frame.view = 'chase';
  draw();
  assert.equal(uniforms.cabinHub.value.w,0);
  frame.view = 'cockpit';
  mount.grip = undefined;
  draw();
  assert.equal(uniforms.cabinHub.value.w,0);
});

test('the window shader distinguishes clear glass, pillars, roof and headrests', async t => {
  const { draw, uniforms } = fixture();
  draw();
  // Two rays per obstruction. Hold direction constant and move just
  // the receiver, as the hands do when crossing a passing beam.
  const probes = [
    [0,1,0, 1,0,0], [0,1,-.37, 1,0,0],          // side pane, B pillar
    [0,1,0, 0,0,-1], [-.36,1,0, 0,0,-1],        // hatch, driver's headrest
    [0,.64,0, 0,0,1], [0,1,0, 0,0,1],           // beneath the cowl, windscreen
    [0,.92,0, 0,1,0], [0,1,-1.25, 1,0,0],       // roof, rear quarter
    [.82,1,0, -1,0,0],                           // from the surround through the opposite window
  ];
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const { light, shadow } = await page.evaluate(({ fragment, probes, fit }) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const gl = canvas.getContext('webgl2')!, program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, 'void main(){gl_Position=vec4(4.*float(gl_VertexID & 1)-1.,4.*float(gl_VertexID >> 1)-1.,0.,1.);}'],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, '#version 300 es\n' + source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
    gl.useProgram(program);
    for (const [name, vector] of Object.entries(fit)) gl.uniform4fv(gl.getUniformLocation(program,name),vector);
    const bytes = new Uint8Array(4);
    const light = probes.map(probe => {
      gl.uniform3fv(gl.getUniformLocation(program,'point'),probe.slice(0,3));
      gl.uniform3fv(gl.getUniformLocation(program,'ray'),probe.slice(3));
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      return [...bytes];
    });
    // A vertical wheel with a hand on the right. Probe the same patch
    // facing into and out of the palm's shadow, then move the hand.
    gl.uniform4f(gl.getUniformLocation(program,'cabinHub'),0,0,0,.155);
    gl.uniform3f(gl.getUniformLocation(program,'cabinAxis'),0,0,-1);
    gl.uniform3f(gl.getUniformLocation(program,'point'),.15,.045,-.014);
    const shadow = [-1,1,-1].map((y,i) => {
      const x = i < 2 ? .155 : -.155;
      gl.uniform3fv(gl.getUniformLocation(program,'cabinHands[0]'),
        [x,0,-.08, x,0,-.015, -.155,0,-.08, -.155,0,-.015]);
      gl.uniform3f(gl.getUniformLocation(program,'ray'),0,y,0);
      gl.drawArrays(gl.TRIANGLES,0,3);
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      return [...bytes];
    });
    return { light, shadow };
  }, { probes, fit: {
    cabinSill: uniforms.cabinSill.value.toArray(), cabinRoof: uniforms.cabinRoof.value.toArray(),
    cabinSeat: uniforms.cabinSeat.value.toArray(), cabinDeck: uniforms.cabinDeck.value.toArray(),
  }, fragment: `precision highp float;
    ${CABIN_LIGHT_GLSL}
    uniform vec3 point, ray;
    out vec4 result;
    void main() {
      if (cabinHub.w > .0) {
        cabinContact(point,ray);
        result = vec4(cabinVisibility,cabinAperture(ray),cabinAperture(-ray),1.);
        return;
      }
      float indirect;
      float direct = paneTransmission(point,ray,indirect);
      result = vec4(direct,indirect,0.,1.);
    }` });
  assert.deepEqual(light.map(([direct]) => direct), [255,0,255,0,0,255,0,0,255]);
  assert.ok(light[3][1] > 0 && light[3][1] < .4*light[2][1], 'dimmer indirect light in the shadow');
  assert.ok(shadow[0][0] < 150 && shadow[0][1] < 55 && shadow[0][2] > 238);
  assert.ok(shadow[1][0] > 222 && shadow[2][0] > 222, 'the back face and released rim both stay lit '+JSON.stringify(shadow));
});
