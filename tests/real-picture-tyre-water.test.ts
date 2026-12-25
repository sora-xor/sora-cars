import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { launchChromium } from '../scripts/lib/browser-launch.mjs';
import { TyreWater, TYRE_REFLECTION_GLSL, TYRE_WATER_GLSL } from '../src/game/three/real/tyre-water';
import { createWetLights } from '../src/game/three/real/wet-lights';

function setup() {
  const car = { p: 0, lateral: 0, yaw: 0, slip: 0, steer: 0, speed: 32, braking: false, retired: false };
  const model = { group: new THREE.Group() };
  model.group.userData.rearTyreContacts = [[.74, 0, -1.21], [-.74, 0, -1.21]];
  const water = new TyreWater(), u = water.uniforms;
  const load = { brake: 0, turn: 0, hard: 0 };
  const effects = { waterLoad: () => load };
  const sample = (time: number, loop = 0, enabled = true) => water.update([car], [model], effects, 0, time, loop, enabled);
  return { water, u, model, car, load, effects, sample };
}

test('the curved wake stays on the road where the tyres passed, including after brake release', () => {
  function drive(fps: number) {
    const { u, car, load, sample } = setup();
    car.yaw = .12;
    for (let i = 0; i <= fps; i++) {
      const t = i / fps;
      car.p = 32 * t;
      car.lateral = -1.4 + 2.5 * t * t;
      load.turn = -t;
      load.brake = Math.min(1, (1 - t) * 7);
      sample(t);
    }
    assert.equal(u.tyreWaterCount.value, 1);
    const path = u.tyreWaterPath.value.slice(0, 8);
    assert.equal(u.tyreWaterBounds.value[0]!.y, 15);
    assert.ok(Math.abs(u.tyreWaterBounds.value[0]!.x - (32 - 1.21 * Math.cos(.12))) < .0001);
    assert.ok(path[2]!.z > path[0]!.z, 'the earlier contact still shows braking');
    for (const [j, station] of path.entries()) {
      const time = 1 - j * 15 / (7 * 32);
      assert.ok(Math.abs(station.x - (-1.4 + 2.5 * time * time - 1.21 * Math.sin(.12))) < .003);
      assert.ok(Math.abs(station.y - .74 * Math.cos(.12)) < .0001);
      assert.ok(Math.abs(station.w + time) < .0001);
    }
    return path;
  }
  const reference = drive(120);
  for (const fps of [20, 30, 60]) {
    for (const [i, station] of drive(fps).entries()) {
      assert.ok(station.clone().sub(reference[i]!).length() < .02);
    }
  }
});

test('an emergency stop retains the age and pressure of water displaced before release', () => {
  const { water, car, effects, model, u, load } = setup();
  const pose = (p: number) => ({ x: p * .6, y: 1 - .03 * p, z: p * .8, heading: Math.atan2(.6, .8) });
  for (let tick = 0; tick <= 60; tick++) {
    const t = tick / 60;
    car.p = 32 * t - 5 * t * t;
    car.speed = 32 - 10 * t;
    load.brake = 1;
    load.hard = t < .93 ? 1 : 0;
    water.update([car], [model], effects, 0, t, 0, true, pose);
  }
  const { tyreWaterDeck, tyreWaterPath, tyreWaterAge } = water.streakUniforms;
  assert.equal(tyreWaterPath, u.tyreWaterPath);
  assert.equal(tyreWaterAge, u.tyreWaterAge);
  assert.ok(tyreWaterPath.value[1]!.z > tyreWaterPath.value[0]!.z + .16);
  for (let j = 0; j < 8; j++) {
    const distance = j * 15 / 7;
    const age = tyreWaterAge.value[j >> 2]!.getComponent(j & 3);
    assert.ok(Math.abs(22 * age + 5 * age * age - distance) < .001);
    const { x, y, z, heading } = pose(car.p - 1.21 - distance);
    assert.deepEqual(tyreWaterDeck.value[j]!.toArray(), [x, y, z, heading]);
  }
  water.reset();
  assert.equal(water.streakUniforms.tyreWaterCount.value, 0);
});

test('the front wheels follow their own staggered contacts and leave the loaded water in place', () => {
  const { car, water, model, u, effects, load } = setup();
  const pose = (p: number) => ({ x: .6 * p, y: -.04 * p, z: .8 * p, heading: Math.atan2(.6, .8) });
  model.group.userData.tyreContacts = [[.76, 0, 1.28], [-.76, 0, 1.28], ...model.group.userData.rearTyreContacts];
  car.yaw = .19; car.steer = -.28;
  for (let i = 0; i <= 12; i++) {
    car.p = (90 + i) % 100;
    car.lateral = .08 * i;
    load.brake = load.hard = i < 11 ? 1 : 0;
    car.slip = i < 11 ? .17 : 0;
    load.turn = .82;
    water.update([car], [model], effects, 0, i / 32, 100, true, pose);
  }
  const { tyreFrontContact, tyreFrontTrail, tyreFrontBounds, tyreFrontDeck } = water.streakUniforms;
  assert.equal(tyreFrontContact, u.tyreFrontContact);
  assert.equal(tyreFrontTrail, u.tyreFrontTrail);
  assert.equal(tyreFrontBounds, u.tyreFrontBounds);
  const contact = tyreFrontContact.value[0]!, trail = tyreFrontTrail.value[0]!;
  const { x: lead, y: stagger, z: steer, w: age } = tyreFrontBounds.value[0]!;
  const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw);
  assert.ok(Math.abs(lead - 2.49 * cos) < 1e-6 && Math.abs(stagger + .76 * sin) < 1e-6);
  assert.ok(Math.abs(contact.x - car.lateral - 1.28 * sin) < 1e-6);
  assert.ok(Math.abs(contact.y - .76 * cos) < 1e-6);
  assert.ok(Math.abs(steer - Math.tan(car.yaw + car.steer)) < 1e-6);
  assert.ok(Math.abs(age * car.speed - lead) < 1e-6, 'time of passage wraps through the lap seam');
  assert.ok(Math.abs(trail.x - (contact.x - .08 * lead)) < 1e-6);
  assert.ok(trail.z > contact.z * 1.6 && trail.w === load.turn, 'the old strip retains braking and slide load');
  const { x, y, z, heading } = pose(car.p + 1.28 * cos);
  assert.ok(tyreFrontDeck.value[0]!.clone().sub(new THREE.Vector4(x, y, z, heading)).length() < 1e-6);
});

test('reusing a retired front wheel slot leaves a rear-only car free of the previous bow', () => {
  const { water, car, model, effects, u } = setup();
  model.group.userData.tyreContacts = [[-.75, 0, 1.27], [.75, 0, 1.27], ...model.group.userData.rearTyreContacts];
  const cars = [car, { ...car, p: 5 }];
  for (let i = 0; i <= 2; i++) {
    for (const c of cars) c.p += 2;
    water.update(cars, [model], effects, 0, i / 16, 0, true);
    if (i === 1) {
      assert.ok(u.tyreFrontBounds.value[0]!.x > 2);
      car.retired = true;
    }
  }
  assert.equal(u.tyreWaterCount.value, 1);
  assert.equal(u.tyreFrontBounds.value[0]!.x, 0);
});

test('the road carries wakes through a lap seam, clears on cuts and dries after a stop', () => {
  const { water, car, sample, u } = setup();
  car.p = 99;
  sample(0, 100);
  car.p = 2;
  sample(.1, 100);
  assert.equal(u.tyreWaterBounds.value[0]!.y, 3);
  const held = JSON.stringify(u);
  sample(.1, 100);
  assert.equal(JSON.stringify(u), held);
  car.lateral = 1.5;
  sample(.1, 100);
  assert.equal(u.tyreWaterCount.value, 0);
  car.p = 4;
  sample(.16);
  assert.equal(u.tyreWaterCount.value, 1);
  car.p += 70;
  sample(.2);
  assert.equal(u.tyreWaterCount.value, 0);
  car.p += 2;
  sample(.26);
  sample(.25);
  assert.equal(u.tyreWaterCount.value, 0);
  car.p += 2;
  sample(.32);
  assert.equal(u.tyreWaterCount.value, 1);
  car.speed = 0;
  for (let i = 1; i <= 10; i++) sample(.32 + .1 * i);
  assert.equal(u.tyreWaterCount.value, 0);
  car.speed = 32; car.p += 3;
  sample(1.42);
  assert.equal(u.tyreWaterCount.value, 1);
  sample(1.5, 0, false);
  sample(1.6);
  assert.equal(u.tyreWaterCount.value, 0);
  water.reset();
  assert.equal(u.tyreWaterCount.value, 0);
});

test('wakes favour nearby cars and omit retired cars', () => {
  const { water, car, effects, u } = setup();
  const cars = [39, -11, -7, 9, 16, 3, 0].map((p, i) => ({...car, p, lateral: i, retired: i === 5}));
  water.update(cars, [], effects, 6, 1, 0, true);
  for (const c of cars) c.p += 3;
  water.update(cars, [], effects, 6, 1.1, 0, true);
  assert.equal(u.tyreWaterCount.value, 4);
  assert.deepEqual([0, 8, 16, 24].map(j => u.tyreWaterPath.value[j]!.x), [6, 2, 3, 1]);
});

test('lamp changes reach previously shed water immediately, independent of vehicle or light order', () => {
  const { water, car, effects, model, u } = setup();
  const cars = [car, { ...car, p: 10 }];
  const models = [model, { group: new THREE.Group() }];
  water.update(cars, models, effects, 1, 1, 0, true);
  for (const c of cars) c.p += 3;
  water.update(cars, models, effects, 1, 1.1, 0, true);
  const lamp = { x: .64, y: .75, z: -1.85, halfWidth: .15 };
  const lights = createWetLights();
  const shape = JSON.stringify(u.tyreWaterPath);
  lights.addTail(model.group, lamp, 25);
  lights.addTail(models[1]!.group, lamp, 6);
  water.light(lights, .04);
  assert.equal(u.tyreWaterAxis.value[1]!.w, 1);
  assert.equal(u.tyreWaterAxis.value[0]!.w, .24);
  lights.clearTails();
  lights.addTail(model.group, lamp, 6);
  water.light(lights, .04);
  assert.equal(u.tyreWaterAxis.value[1]!.w, .24);
  assert.equal(u.tyreWaterAxis.value[0]!.w, 0);
  water.light(lights, 0);
  assert.equal(u.tyreWaterAxis.value[1]!.w, 0);
  assert.equal(JSON.stringify(u.tyreWaterPath), shape);
});

test('a wet contact clears the film between two raised shoulders, with more water outside a turn', async t => {
  const { model, water, car, load, sample } = setup();
  model.group.userData.tyreContacts = [[-.76, 0, 1.28], [.76, 0, 1.28], ...model.group.userData.rearTyreContacts];
  load.brake = 1; load.turn = 1;
  for (let i = 0; i <= 14; i++) {
    car.p = i;
    sample(i / 32);
  }
  const browser = await launchChromium({ headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const uniforms: Record<string, number[]> = {};
  for (const [name, { value }] of Object.entries(water.streakUniforms)) {
    if (typeof value !== 'number') uniforms[name] = value.flatMap(v => v.toArray());
  }
  const result = await page.evaluate(({ road, reflection, uniforms }) => {
    const canvas = document.createElement('canvas');
    canvas.width = 301; canvas.height = 1;
    const gl = canvas.getContext('webgl2', { antialias: false })!;
    const rows: Record<string, number[]> = {};
    for (const late of [false, true]) {
      const program = gl.createProgram()!;
      const source = late ? `
        vec2 soraWetSweep() { return sweep; }
        vec4 soraRGNoiseTex(vec2 uv, float foot) { return vec4(.5); }
        ${reflection}` : road;
      for (const [kind, code] of [
        [gl.VERTEX_SHADER, 'void main(){ gl_Position=vec4(float(gl_VertexID & 1)*4.-1., float(gl_VertexID >> 1)*4.-1.,0.,1.); }'],
        [gl.FRAGMENT_SHADER, `
          uniform vec2 sweep; uniform float behind; uniform bool slopeView; out vec4 result;
          ${source}
          void main() {
            vec2 road = vec2((gl_FragCoord.x - 150.5) * .01, tyreWaterBounds[0].x - behind);
            vec2 gradient;
            vec2 dx = vec2(.01,0.), dy = vec2(0.,.03);
            ${late ? 'gradient = tyreReflection(vec3(road.x, 0., road.y), dx, dy, .03).xy;'
              : `result = tyreWater(road, dx, dy, sweep, vec2(.5),
                vec3(road.x, 0., -1.9), normalize(vec3(0.,.19,1.)), gradient);`}
            if (slopeView) result = vec4(.5 + 8. * gradient, 0., 1.);
          }`],
      ] as const) {
        const shader = gl.createShader(kind)!;
        gl.shaderSource(shader, '#version 300 es\nprecision highp float;\n' + code);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader)!);
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program)!);
      gl.useProgram(program);
      for (const [name, values] of Object.entries(uniforms)) gl.uniform4fv(gl.getUniformLocation(program, name), values);
      gl.uniform4f(gl.getUniformLocation(program,'tyreWaterCentre[0]'),0,.72,0,.66);
      gl.uniform4f(gl.getUniformLocation(program,'tyreWaterSide[0]'),1,0,0,.17);
      const { draw } = { draw(name: string, behind = 1.5, gradient = false, x = 0, y = 0, gain = 0, count = 1) {
        gl.uniform1f(gl.getUniformLocation(program, 'behind'), behind);
        gl.uniform1i(gl.getUniformLocation(program, 'slopeView'), Number(gradient));
        gl.uniform4f(gl.getUniformLocation(program,'tyreWaterAxis[0]'),0,0,-1,gain);
        gl.uniform2f(gl.getUniformLocation(program,'sweep'),x,y);
        gl.uniform1i(gl.getUniformLocation(program,'tyreWaterCount'), count);
        gl.drawArrays(gl.TRIANGLES,0,3);
        const pixels = new Uint8Array(301 * 4);
        gl.readPixels(0, 0, 301, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        rows[late ? name + 'Lamp' : name] = Array.from(pixels);
      } };
      if (!late) {
        draw('still');
        draw('along', 1.5, false, 0, .26);
        draw('across', 1.5, false, .26);
        draw('dry', 1.5, false, 0, 0, 0, 0);
        draw('running', 1.5, false, 0, 0, .22);
        draw('braking', 1.5, false, 0, 0, 1);
        draw('slopes', 1.5, true);
        draw('between', -1.3, false, 0, 0, 1);
        draw('bow', -2.65);
        draw('blurredBow', -2.65, false, 0, .26);
        draw('ahead', -2.93);
      }
      draw('shoulders', -1.3, true);
      draw('nose', -2.68, true);
    }
    return { rows, error: gl.getError() };
  }, { road: TYRE_WATER_GLSL, reflection: TYRE_REFLECTION_GLSL, uniforms });
  assert.equal(result.error, 0);
  const { still, along, across, dry, running, braking, slopes, between, bow, blurredBow, ahead, nose } = result.rows;
  const pixel = (cm: number, channel = 0) => (cm + 150) * 4 + channel;
  assert.ok(still![pixel(-74)]! > still![pixel(74)]! && still![pixel(74)]! > 100);
  for (const side of [-1, 1]) {
    assert.ok(still![pixel(-74 + side * 18, 1)]! > 145);
    assert.ok(still![pixel(-74 + side * 18, 2)]! > 145);
  }
  assert.equal(still![pixel(0)], 0);
  assert.deepEqual(still, along, 'motion along a track keeps its edges');
  assert.ok(across![pixel(-74)]! < still![pixel(-74)]!);
  assert.ok(dry!.every(v => v === 0));
  const crest = pixel(-92, 3);
  assert.ok(running![crest]! > 0 && braking![crest]! > running![crest]! * 2);
  assert.equal(braking![pixel(0, 3)], 0);
  // The outer ridge on the loaded tyre faces opposite ways on its
  // inner and outer edges. With a flat film between the tyres it vanishes.
  assert.ok(slopes![pixel(-96)]! > 150 && slopes![pixel(-90)]! < 105);
  assert.ok(Math.abs(slopes![pixel(0)]! - 127.5) <= 1);
  // The measured front contacts are 2.49 m ahead of the rear. Their
  // shoulders close into a bow about 16 cm ahead of the rubber.
  assert.ok(between![pixel(-76)]! > between![pixel(76)]! && between![pixel(76)]! > 100);
  assert.equal(between![pixel(-96, 3)], 0, 'no rear light fan under the car');
  assert.ok(bow![pixel(-76, 1)]! > 200 && bow![pixel(-76, 1)]! > blurredBow![pixel(-76, 1)]!);
  assert.ok(nose![pixel(-76, 1)]! < 105, 'the bow bends reflections longitudinally');
  assert.ok(ahead!.every(v => v === 0));
  for (const row of ['nose', 'shoulders']) {
    const lamp = result.rows[row + 'Lamp']!;
    assert.ok(result.rows[row]!.every((v, i) => Math.abs(lamp[i]! - v) <= 1), row + ' slopes agree on both passes');
  }
});
