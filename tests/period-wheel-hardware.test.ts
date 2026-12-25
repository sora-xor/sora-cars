import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { wheelGeometry } from '../src/game/three/period-cars/kit';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { wheelHardware } from '../src/game/three/period-cars/wheel-hardware';
import { brakeFinish, discFinish } from '../src/game/three/real/car-wheels';
import { SORA_BADGE_GLSL } from '../src/game/three/real/car-badge';

test('each turned disc carries its actual outer radius and the fixed pad has a complete SORA transfer', () => {
  const material = new THREE.MeshBasicMaterial(), angle = -1.05;
  const c = Math.cos(angle), s = Math.sin(angle);
  for (const { id, wheels } of Object.values(BODY_SPECS)) for (const deep of [false, true]) {
    const rim = .62 * wheels.radius;
    const { disc, caliper } = wheelHardware(rim, wheels.width / 2 - .01, deep);
    const uv = disc.getAttribute('uv'), p = disc.getAttribute('position');
    let outer = 0;
    for (let i = 0; i < p.count; ++i) outer = Math.max(outer, Math.hypot(p.getY(i),p.getZ(i)));
    for (let i = 0; i < p.count; ++i) assert.ok(Math.abs(outer-uv.getX(i)) < .000001, id);
    const fixed = new THREE.Mesh(caliper,material);
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12, u = .0118*Math.cos(a), v = .0118*Math.sin(a);
      const origin = new THREE.Vector3(.25, c*(.754*rim+v)+s*u, s*(.754*rim+v)-c*u);
      const hit = new THREE.Raycaster(origin, new THREE.Vector3(-1,0,0)).intersectObject(fixed)[0]!;
      assert.ok(hit && hit.normal!.x > .99, id);
      assert.ok(Math.abs(hit.uv!.x - 3 - u) < .00001 && Math.abs(hit.uv!.y - v) < .00001, id);
    }
  }
  material.dispose();
});

test('brake finishes retain the original coupe maps and the fixed casting shares the cabin artwork', () => {
  const shader = () => ({ ...THREE.ShaderLib.standard, uniforms: {} }) as THREE.WebGLProgramParametersWithUniforms;
  const fixed = shader(), rotor = shader();
  brakeFinish.compile(fixed);
  discFinish.compile(rotor);
  assert.ok(fixed.fragmentShader.includes(SORA_BADGE_GLSL));
  assert.ok(fixed.fragmentShader.includes('soraBadge(diffuseColor.rgb'));
  for (const program of [fixed, rotor]) {
    for (const chunk of ['map_fragment','roughnessmap_fragment','metalnessmap_fragment','opaque_fragment']) {
      assert.equal(program.fragmentShader.split('#include <' + chunk + '>').length,2);
    }
    assert.deepEqual(Object.keys(program.uniforms),['wheelLight']);
  }
});

test('the brake jaws straddle the rotor, with the outer gap backed by a dark shield', () => {
  for (const style of ['mesh','dish'] as const) {
    const radius = .29, rim = .62*radius;
    const wheel = wheelGeometry(style, radius, .19);
    const material = new THREE.MeshBasicMaterial();
    const rotor = new THREE.Mesh(wheel.spin.find(piece => piece.material === 'disc')!.geometry, material);
    assert.equal(wheel.fixed.length, 1);
    assert.equal(wheel.fixed[0]!.material, 'caliper');
    const fixed = new THREE.Mesh(wheel.fixed[0]!.geometry, material);
    for (const mesh of [fixed,rotor]) {
      const g = mesh.geometry;
      assert.equal(g.getAttribute('position').count,g.getAttribute('color').count);
      assert.ok(g.index && g.index.count/3 < 1600);
      assert.ok(Object.values(g.attributes).every(a => a.array.every(Number.isFinite)));
    }
    const at = (a: number, r: number) => new THREE.Raycaster(
      new THREE.Vector3(.25,rim*r*Math.cos(a),rim*r*Math.sin(a)), new THREE.Vector3(-1,0,0),
    ).intersectObjects([rotor,fixed]);
    const sector = at(-1.05,.77), disc = sector.find(h => h.object === rotor)!;
    assert.ok(sector[0]!.object === fixed && sector[0]!.point.x > disc.point.x + .02);
    assert.ok(sector.some(h => h.object === fixed && h.point.x < disc.point.x-.019 && h.point.x > disc.point.x-.05));
    assert.equal(at(.7,.67)[0]?.object, rotor);
    // Outside the caliper sector no sky or car paint should be visible
    // between the rotor and the rim, even on the deep-dish wheel.
    for (let i = 0; i < 22; i++) {
      const backing = at(i*.21,.89)[0]!;
      assert.equal(backing.object,fixed);
      assert.ok(backing.point.x < -.07);
      const colour = fixed.geometry.getAttribute('color');
      assert.ok(colour.getX(backing.face!.a) < .05);
    }
    material.dispose();
  }
});

test('changing the rim preserves brake geometry and the parked fleet retains the simpler parts', () => {
  const a = wheelGeometry('hachi', .3, .205), b = wheelGeometry('mesh', .3, .205);
  const parked = wheelGeometry('hachi', .3, .205, false, false);
  assert.equal(a.fixed[0]!.geometry, b.fixed[0]!.geometry);
  assert.equal(a.spin.find(p => p.material === 'disc')!.geometry, b.spin.find(p => p.material === 'disc')!.geometry);
  assert.equal(parked.spin.length, a.spin.length);
  assert.equal(parked.fixed.length, a.fixed.length);
  assert.ok(!parked.fixed[0]!.geometry.hasAttribute('color'));
  const replacement = wheelGeometry('mesh', .309, .185, true);
  assert.equal(replacement.fixed.length, 0);
  assert.ok(!replacement.spin.some(p => p.material === 'disc'));
  const trim = replacement.spin.filter(p => p.material === 'wheelTrim');
  assert.equal(trim.length, 1);
  assert.ok(trim[0]!.geometry.boundingBox!.min.x < -.12);
});
