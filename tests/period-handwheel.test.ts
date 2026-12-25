import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { bodyFrame } from '../src/game/three/period-cars/shell';
import { handwheel } from '../src/game/three/period-cars/handwheel';
import { SORA_INLAY_GLSL } from '../src/game/three/real/car-badge';
import { CABIN_ALPHA, linkSteering } from '../src/game/three/real/car-cabin';
import { enamelLight, lensLighting } from '../src/game/three/real/car-enamel';

test('the handwheel follows the authored steering column and clears every windscreen', () => {
  for (const spec of Object.values(BODY_SPECS)) {
    const frame = bodyFrame(spec);
    const { mesh, column } = handwheel(frame, new THREE.Matrix4());
    assert.ok(column.axis.z < -.9 && column.axis.y > .3, spec.id);
    const steer = linkSteering(mesh, new THREE.Group(), column);
    const p = mesh.geometry.getAttribute('position');
    const q = new THREE.Vector3();
    for (const angle of [0, -.52, .37, .52, 0]) {
      steer(angle);
      mesh.updateMatrix();
      assert.ok(q.copy(column.hub).applyMatrix4(mesh.matrix).distanceTo(column.hub) < 1e-6);
      for (let i = 0; i < p.count; i++) {
        q.fromBufferAttribute(p, i).applyMatrix4(mesh.matrix);
        const pane = frame.cabin(q.z)!;
        assert.ok(pane && q.y < pane.top - .035 && Math.abs(q.x) < pane.topHalf, spec.id);
      }
    }
    mesh.material.dispose();
  }
});

test('the six drilled apertures stay open and the raised horn carries the master inlay upright', () => {
  const { mesh, column } = handwheel(bodyFrame(BODY_SPECS.kakeru), new THREE.Matrix4());
  const { hub, axis } = column;
  const right = new THREE.Vector3(-1, 0, 0), up = new THREE.Vector3().crossVectors(axis, right);
  const ray = (x: number, y: number) => {
    const from = hub.clone().addScaledVector(right,x).addScaledVector(up,y).addScaledVector(axis,.3);
    return new THREE.Raycaster(from, axis.clone().negate()).intersectObject(mesh)[0];
  };
  for (const angle of [-.105, Math.PI + .105, -Math.PI / 2]) {
    const through = (r: number) => ray(r * Math.cos(angle), r * Math.sin(angle));
    for (const r of [.071,.106]) assert.equal(through(r), undefined);
    for (const r of [.05,.09,.123,.156]) assert.ok(through(r));
  }
  for (let i = 0; i < 12; i++) {
    const x = .021 * Math.cos(i * Math.PI / 6), y = .021 * Math.sin(i * Math.PI / 6);
    const hit = ray(x,y)!;
    assert.ok(hit.normal!.dot(axis) > .97);
    assert.ok(hit.uv!.distanceTo(new THREE.Vector2(.5 + x/.046, .5 - y/.046)) < .00001);
  }
  mesh.material.dispose();
});

test('rim normals follow the inner thumb shelves continuously across the UV join', () => {
  const { mesh, column } = handwheel(bodyFrame(BODY_SPECS.kakeru),new THREE.Matrix4());
  const { position, normal, uv, _grip } = mesh.geometry.attributes;
  const inner = [];
  for (let i = 0; i < position.count; ++i) {
    if (_grip.getX(i) !== 0 || uv.getY(i) !== .5) continue;
    inner.push({ u: uv.getX(i), point: new THREE.Vector3().fromBufferAttribute(position,i),
      facing: new THREE.Vector3().fromBufferAttribute(normal,i) });
  }
  inner.sort((a,b) => a.u-b.u);
  const end = inner.pop()!;
  assert.ok(inner.length > 60);
  assert.ok(end.point.distanceTo(inner[0]!.point) < 1e-6);
  assert.ok(end.facing.distanceTo(inner[0]!.facing) < 1e-6);
  const radii = inner.map(part => part.point.distanceTo(column.hub));
  assert.ok(Math.max(...radii) - Math.min(...radii) > .006);
  for (let i = 0; i < inner.length; ++i) {
    const before = inner[(i+inner.length-1)%inner.length]!, after = inner[(i+1)%inner.length]!;
    const tangent = new THREE.Vector3().subVectors(after.point,before.point).normalize();
    assert.ok(Math.abs(tangent.dot(inner[i]!.facing)) < .05);
  }
  mesh.material.dispose();
});

test('the trimmed rim, alloy and enamel use one shared draw and the moving cabin lights', () => {
  const frame = bodyFrame(BODY_SPECS.raimei), body = new THREE.Matrix4();
  const { mesh, finish } = handwheel(frame, body), copy = handwheel(frame, new THREE.Matrix4());
  assert.equal(mesh.geometry, copy.mesh.geometry);
  assert.notEqual(mesh.material, copy.mesh.material);
  assert.equal(mesh.geometry.groups.length, 0);
  assert.ok(mesh.geometry.index && mesh.geometry.index.count / 3 < 6200);
  for (const a of Object.values(mesh.geometry.attributes)) {
    assert.equal(a.count, mesh.geometry.getAttribute('position').count);
    assert.ok(a.array.every(Number.isFinite));
  }
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  finish.compile(shader);
  assert.equal(shader.uniforms.soraCabinFrame!.value, body);
  assert.equal(shader.uniforms.gripExposure, enamelLight);
  assert.equal(shader.uniforms.layerStreetLights, lensLighting.layerStreetLights);
  assert.ok(shader.fragmentShader.includes(SORA_INLAY_GLSL));
  assert.ok(shader.fragmentShader.includes('vec4(finish / gripExposure.x, ' + CABIN_ALPHA + ')'));
  mesh.material.dispose(); copy.mesh.material.dispose();
});
