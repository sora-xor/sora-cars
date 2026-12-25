import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { illustratedPart } from '../src/game/three/real/car-enamel';
import { gloveFit, GLOVE_GLSL, GLOVE_CUFF_GLSL, GLOVE_HAND_GLSL, GLOVE_SURFACE } from '../src/game/three/real/driver-gloves';

test('the folded glove frame contains all ten fingers and stops before the sleeves reach the elbows', () => {
  const url = new URL('../public/assets/models/driver/authoring/seated-fit.json', import.meta.url);
  const bones: Record<string, { head: number[]; tail: number[] }> = JSON.parse(readFileSync(url, 'utf8')).bones;
  const axis = new THREE.Vector3(...gloveFit.fore).normalize();
  const across = new THREE.Vector3(...gloveFit.across).normalize();
  const back = new THREE.Vector3().crossVectors(across, axis);
  const local = (p: number[]) => {
    const q = new THREE.Vector3().fromArray(p);
    q.x = Math.abs(q.x - gloveFit.hubX);
    q.sub(new THREE.Vector3(...gloveFit.wrist));
    return new THREE.Vector3(q.dot(across), q.dot(axis), q.dot(back));
  };
  for (const side of ['L','R']) {
    assert.ok(local(bones['wrist.' + side]!.head).length() < .0001);
    assert.ok(local(bones['lowerarm02.' + side]!.head).y < gloveFit.cuff);
    for (let finger = 1; finger <= 5; ++finger) for (let joint = 1; joint <= 3; ++joint) {
      const bone = bones['finger' + finger + '-' + joint + '.' + side]!;
      for (const point of [bone.head, bone.tail]) {
        const { x, y, z } = local(point);
        assert.ok(y > gloveFit.cuff && y < gloveFit.reach && Math.abs(x) < gloveFit.half);
        assert.ok(z > gloveFit.palm && z < gloveFit.back);
      }
    }
  }
});

test('the leather and cuff use the same pre-skin coordinate, with embroidery only on the sleeve', () => {
  for (const name of ['portrait','shirt','locks','eyes'] as const) {
    const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
    illustratedPart(name).compile(shader);
    assert.equal(shader.fragmentShader.includes(GLOVE_GLSL), name === 'portrait' || name === 'shirt');
    assert.equal(shader.fragmentShader.includes(GLOVE_HAND_GLSL), name === 'portrait');
    assert.equal(shader.fragmentShader.includes(GLOVE_CUFF_GLSL), name === 'shirt');
    assert.equal(shader.fragmentShader.includes(GLOVE_SURFACE), name === 'portrait' || name === 'shirt');
    assert.ok(shader.vertexShader.indexOf('soraPart = position;') < shader.vertexShader.indexOf('#include <skinning_vertex>'));
  }
});

test('cabin lights see the glove relief before contact shading is applied once', () => {
  for (const name of ['portrait','shirt'] as const) {
    const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as Parameters<THREE.Material['onBeforeCompile']>[0];
    illustratedPart(name).compile(shader);
    const main = shader.fragmentShader.slice(shader.fragmentShader.indexOf('void main()'));
    const bump = main.indexOf('normal = gloveBump(');
    const light = main.indexOf('cabinLight(vViewPosition, normal');
    assert.ok(bump > main.indexOf('#include <normal_fragment_maps>') && bump < light, name);
    assert.equal(main.match(/\bcabinVisibility\b/g)?.length, 1, name);
    assert.ok(main.indexOf('cabinVisibility') > light, name);
  }
});
