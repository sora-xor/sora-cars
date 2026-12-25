import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { SORA_BADGE_GLSL } from '../src/game/three/real/car-badge';
import { CABIN_ALPHA, cabinFinish, linkSteering, steeringColumn } from '../src/game/three/real/car-cabin';
import { enamelLight, illustratedPart, lensLighting } from '../src/game/three/real/car-enamel';

// Only the node transforms are needed here. Exercise the real two-part
// forearms, wrist axes and rig scale without decoding textures or geometry.
function hierarchy(path: string) {
  const b = readFileSync(new URL('../public/assets/models/' + path, import.meta.url));
  const gltf = JSON.parse(b.toString('utf8',20,20 + b.readUInt32LE(12)));
  const group = new THREE.Group();
  function build(index: number) {
    const node = gltf.nodes[index], object = new THREE.Bone();
    object.name = THREE.PropertyBinding.sanitizeNodeName(node.name || '');
    if (node.translation) object.position.fromArray(node.translation);
    if (node.scale) object.scale.fromArray(node.scale);
    if (node.rotation) object.quaternion.fromArray(node.rotation);
    for (const child of node.children ?? []) object.add(build(child));
    return object;
  }
  for (const index of gltf.scenes[gltf.scene ?? 0].nodes) group.add(build(index));
  group.updateMatrixWorld(true);
  return group;
}

test('raked steering axis stays fixed and both wrists follow the rim without accumulating error', () => {
  const driver = hierarchy('driver/driver.glb');
  driver.scale.y = .83;
  driver.position.y = .17 * .725;
  const hub = hierarchy('sora-ae86/ae86.glb').getObjectByName('SteeringWheel')!;
  const normalization = new THREE.Matrix4().makeScale(.00993539,.00993539,.00993539)
    .multiply(new THREE.Matrix4().makeTranslation(-.00558,-.56893,2.06552));
  const column = steeringColumn(hub.matrixWorld, normalization);
  const wheel = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial());
  const steer = linkSteering(wheel, driver, column);
  const wrists = ['L','R'].map(side => driver.getObjectByName('wrist' + side)!);
  const hands = () => wrists.map(wrist => wrist.getWorldPosition(new THREE.Vector3()));
  const rest = hands(), radius = (p: THREE.Vector3) => p.distanceTo(column.hub);
  assert.ok(column.hub.distanceTo(new THREE.Vector3(-.36449,.75162,.32339)) < .0001);
  for (const angle of [.05,.21,-.52,.52,.21,0]) {
    steer(angle);
    wheel.updateMatrix();
    assert.ok(column.hub.clone().applyMatrix4(wheel.matrix).distanceTo(column.hub) < 1e-6);
    assert.ok(Math.abs(wheel.quaternion.angleTo(new THREE.Quaternion())) > .01 || angle === 0);
    for (const [index, hand] of hands().entries()) {
      const initial = rest[index]!;
      const contact = index ? steer.grip!.right : steer.grip!.left;
      assert.ok(contact.distanceTo(hand) < .002, 'glove shadow follows the wrist at '+angle);
      assert.ok(Math.abs(radius(hand) - radius(initial)) < .002);
      assert.ok(Math.abs(column.axis.dot(hand.clone().sub(initial))) < .002);
      if (angle === 0) assert.ok(hand.distanceTo(initial) < .00001);
      else assert.ok((hand.y - initial.y) * (index ? -1 : 1) * angle < 0);
    }
  }
  wheel.geometry.dispose();
  wheel.material.dispose();
});

test('dash, trim and driver use one set of moving lamps and only the cluster gets the live speed', () => {
  const frame = new THREE.Matrix4();
  const speed = { value: 137 };
  function make(finish: NonNullable<ReturnType<typeof cabinFinish>>) {
    const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
    finish.compile(shader);
    assert.equal(shader.uniforms.layerStreetLights, lensLighting.layerStreetLights);
    assert.equal(shader.uniforms.soraCabinFrame!.value, frame);
    assert.equal(shader.uniforms.soraEnamel, enamelLight);
    return shader;
  }
  for (const part of ['portrait','eyes','shirt','locks'] as const) {
    const shader = make(illustratedPart(part, undefined, 0, frame));
    assert.ok(shader.fragmentShader.includes('gl_FragColor.a = ' + CABIN_ALPHA), part);
  }
  for (const name of ['Interior','InteriorPlastic','InteriorPlastic2','Seatbelt','SteeringWheel']) {
    const finish = cabinFinish(name, frame, speed, enamelLight, lensLighting)!;
    const shader = make(finish);
    assert.equal(shader.uniforms.soraKph, name === 'Interior' ? speed : undefined);
    assert.equal(shader.uniforms.cabinWebbing!.value, name === 'Seatbelt' ? 1 : 0);
    assert.ok(shader.fragmentShader.includes('vec4(finish / soraEnamel.x, ' + CABIN_ALPHA + ')'));
    assert.equal(shader.fragmentShader.includes('textureCubeUV(envMap'), name === 'Interior');
  }
  for (const name of ['Primary','Windows','RimMaterial','Mirror']) {
    assert.equal(cabinFinish(name, frame, speed, enamelLight, lensLighting), undefined);
  }
});

test('horn and both headrest faces use the master SORA mark in local space without stamping the dash or belts', () => {
  const frame = new THREE.Matrix4(), speed = { value: 0 };
  const finish = (name: string) => cabinFinish(name, frame, speed, enamelLight, lensLighting)!;
  const wheel = finish('SteeringWheel');
  assert.equal(wheel.key, finish('InteriorPlastic').key);
  for (const name of ['SteeringWheel','InteriorPlastic','Interior','Seatbelt','InteriorPlastic2']) {
    const part = finish(name);
    const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
    part.compile(shader);
    const badged = name === 'SteeringWheel' || name === 'InteriorPlastic';
    assert.equal(part.key === wheel.key, badged);
    assert.equal(shader.fragmentShader.includes(SORA_BADGE_GLSL), badged);
    assert.equal(shader.uniforms.cabinRim!.value, name === 'SteeringWheel' ? 1 : 0);
    if (badged) {
      assert.ok(shader.vertexShader.includes('cabinPanelPosition = position;'));
      assert.ok(shader.fragmentShader.includes('soraBadge(surround,badgeXY,'));
    }
  }
});
