import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { handwheelColumn } from '../src/game/three/period-cars/handwheel';
import { instrumentPanel } from '../src/game/three/period-cars/instrument-panel';
import { bodyFrame } from '../src/game/three/period-cars/shell';
import { enamelLight } from '../src/game/three/real/car-enamel';

test('the instrument hood stays inside the glass and all four gauge centres are visible to the seated driver', () => {
  for (const spec of Object.values(BODY_SPECS)) {
    const frame = bodyFrame(spec), { hub } = handwheelColumn(frame);
    const { mesh } = instrumentPanel(frame, new THREE.Matrix4(), spec.id);
    const { geometry } = mesh, p = geometry.attributes.position;
    assert.equal(geometry.groups.length, 0);
    assert.ok(geometry.index && geometry.index.count < 4000 * 3);
    for (const attr of Object.values(geometry.attributes)) {
      assert.equal(attr.count, p.count);
      assert.ok(attr.array.every(Number.isFinite));
    }
    for (let i = 0; i < p.count; i++) {
      const section = frame.cabin(p.getZ(i))!;
      // The front seal follows the crown of the glass up between the
      // pillars. The rest of the dash stays below the roof's side line.
      const atSeal = frame.cowl - p.getZ(i) < .031;
      const limit = atSeal ? frame.top(p.getZ(i),p.getX(i)) : section.top;
      assert.ok(p.getY(i) < limit - .005, spec.id);
      assert.ok(Math.abs(p.getX(i)) < section.topHalf - .005, spec.id);
    }
    const eye = hub.clone().add(new THREE.Vector3(0,.17,-.4));
    const dials = geometry.attributes._dial;
    for (const [index,x] of [.063,-.063,.155,-.155].entries()) {
      for (const dy of [-.019,0,.019]) {
        const aim = hub.clone().add(new THREE.Vector3(x,.056+dy,.143));
        const hit = new THREE.Raycaster(eye,aim.clone().sub(eye).normalize()).intersectObject(mesh)[0];
        assert.equal(dials.getX(hit.face!.a),index+1,spec.id);
        assert.ok(hit.point.distanceTo(aim) < .0001);
      }
    }
    mesh.material.dispose();
  }
});

test('heater markings, slider indices, tuner and all six presets sit clear of their bezels', () => {
  for (const spec of Object.values(BODY_SPECS)) {
    const frame = bodyFrame(spec), { hub } = handwheelColumn(frame);
    const { mesh } = instrumentPanel(frame,new THREE.Matrix4(),spec.id);
    const eye = hub.clone().add(new THREE.Vector3(0,.28,-.43));
    const top = Math.min(hub.y+.103, frame.cabin(frame.cowl)!.base+.053);
    function check(x: number, dy: number, z: number, surface: number) {
      const aim = new THREE.Vector3(x,top+dy,hub.z+z);
      const hit = new THREE.Raycaster(eye,aim.clone().sub(eye).normalize()).intersectObject(mesh)[0];
      assert.equal(mesh.geometry.attributes._dial.getX(hit.face!.a),surface,spec.id);
      assert.ok(hit.point.distanceTo(aim) < .0001,spec.id);
    }
    check(0,-.088,.1177,7);
    for (const x of [.068,-.065]) check(x,-.097,.1088,-3);
    check(0,-.1445,.1127,5);
    for (let i = 0; i < 6; i++) check((2.5-i)*.031,-.18,.1048,6);
    mesh.material.dispose();
  }
});

test('each driver has independent speed and rev needles on the same instrument casting and print', () => {
  const frame = bodyFrame(BODY_SPECS.raimei);
  const build = () => {
    const matrix = new THREE.Matrix4();
    const panel = instrumentPanel(frame,matrix,'raimei');
    const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
    panel.finish.compile(shader);
    assert.equal(shader.uniforms.dashExposure,enamelLight);
    assert.equal(shader.uniforms.soraCabinFrame.value,matrix);
    return { ...panel, angles: shader.uniforms.dashAngles.value as THREE.Vector2, print: shader.uniforms.dashPrint.value };
  };
  const a = build(), b = build(), idle = a.angles.clone();
  assert.equal(a.mesh.geometry,b.mesh.geometry);
  assert.notEqual(a.mesh.material,b.mesh.material);
  assert.equal(a.print,b.print);
  assert.ok(idle.x > idle.y && idle.x < 0);
  a.setSpeed(120 / 3.6);
  assert.ok(Math.abs(a.angles.y) < 1e-6 && a.angles.x > 0);
  assert.ok(b.angles.equals(idle));
  a.setSpeed(200);
  assert.equal(a.angles.y,-idle.y);
  a.setSpeed(-120 / 3.6);
  assert.ok(Math.abs(a.angles.y) < 1e-6);
  a.setSpeed(NaN);
  assert.ok(a.angles.equals(idle));
  a.mesh.material.dispose();
  b.mesh.material.dispose();
});

test('all five dashboard trims tint a single shared set of speedometer markings', () => {
  const lamps = new Set<number>(), maps = new Set<THREE.Texture>();
  for (const body of Object.values(BODY_SPECS)) {
    const panel = instrumentPanel(bodyFrame(body),new THREE.Matrix4(),body.id);
    const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
    panel.finish.compile(shader);
    lamps.add(shader.uniforms.dashLamp.value.getHex());
    maps.add(shader.uniforms.dashPrint.value);
    panel.mesh.material.dispose();
  }
  assert.equal(lamps.size,Object.keys(BODY_SPECS).length);
  assert.equal(maps.size,1);
});
