import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { stockBuild } from '../src/game/car-builds';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { createPeriodCar } from '../src/game/three/period-cars/model';
import { illustratedPart, PROBE_SWEEP } from '../src/game/three/real/car-enamel';
import { garageRimFinish } from '../src/game/three/real/car-wheels';

type Finish = { key: string } | undefined;
const drawn = (finishes?: Map<THREE.Material, Finish>) => ({
  dissolve: (material: THREE.Material, _opacity: unknown, finish?: { key: string }) => { finishes?.set(material, finish); },
  night: () => () => {},
});

test('the dark slots of a wheel turn with its shutter in the real picture, and stay the body trim in the others', () => {
  const before = getPicture();
  try {
    for (const picture of ['real', 'clean'] as const) {
      setPicture(picture);
      const finishes = new Map<THREE.Material, Finish>();
      const car = createPeriodCar('hokuto', stockBuild(0, 'hokuto'), {}, drawn(finishes) as never);
      const slots: THREE.Mesh[] = [], trims: THREE.Mesh[] = [];
      car.group.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        if (object.name === 'Wheel trim') slots.push(object);
        else if (object.name === 'hokuto trim') trims.push(object);
      });
      assert.ok(slots.length >= 4 && trims.length, 'the disc wheel has slots on every corner');
      const material = slots[0]!.material as THREE.MeshStandardMaterial;
      assert.ok(slots.every(mesh => mesh.material === material), 'one material for the four wheels');
      if (picture === 'real') {
        assert.notEqual(material, trims[0]!.material);
        assert.equal(finishes.get(material)?.key, garageRimFinish.key, 'the finish that carries the wheel tag and its blur');
        let freed = 0; material.addEventListener('dispose', () => { freed++; });
        car.dispose!();
        assert.equal(freed, 1, 'released with the car');
      } else {
        assert.equal(material, trims[0]!.material);
        car.dispose!();
      }
    }
  } finally { setPicture(before); }
});

test('a car carries one registration at both ends in the real picture, and its front plate takes the street light', async () => {
  // The rear plate's print (real/car-layer.ts) and the front plate the fleet hands each car are drawn apart. The fleet
  // imports the bundler's asset paths, so read its source.
  const source = (path: string) => readFile(new URL('../src/game/three/' + path, import.meta.url), 'utf8');
  const office = /群馬? \d\d/, front = await source('period-cars/fleet.ts'), rear = await source('real/car-layer.ts');
  // Offices had one-character names until 1988: Gunma's plates read 群 (world/research/streetscape-1986.md).
  assert.equal(office.exec(front)?.[0], '群 55');
  assert.equal(office.exec(front)?.[0], office.exec(rear)?.[0]);
  assert.match(front, /isRealPicture\(\) \? plateTexture\(slot, '群 55', 'ね'\) : plateTexture\(slot\)/, 'the other pictures keep theirs');
  const before = getPicture();
  try {
    setPicture('real');
    const finishes = new Map<THREE.Material, Finish>();
    const car = createPeriodCar('hokuto', stockBuild(0, 'hokuto'), {}, drawn(finishes) as never);
    let plate: THREE.Material | undefined;
    car.group.traverse(object => { if (object instanceof THREE.Mesh && object.name === 'hokuto plate') plate = object.material as THREE.Material; });
    assert.ok(plate);
    assert.equal(finishes.get(plate)?.key, illustratedPart('transfer').key);
    car.dispose!();
  } finally { setPicture(before); }
});

test('Paint reads the street at the width its pixel sweeps after the lookup is moved to the car', () => {
  // three's own rule for the level of a filtered cube, from its shader.
  const chunk = THREE.ShaderChunk.cube_uv_reflection_fragment;
  assert.match(chunk, /mip = - 2\.0 \* log2\( 1\.16 \* roughness \)/);
  const level = (r: number) => r >= .8 ? (1 - r) / .2 - 2 : r >= .4 ? (.8 - r) * 3 / .4 - 1 : r >= .305 ? (.4 - r) / .095 + 2
    : r >= .21 ? (.305 - r) / .095 + 3 : -2 * Math.log2(1.16 * r);
  for (const sweep of [.006, .01, .03, .09, .2]) {
    const texel = Math.PI / 2 / 2 ** level(PROBE_SWEEP * Math.sqrt(sweep));
    assert.ok(texel > .9 * sweep && texel < 1.6 * sweep, `${sweep} rad a pixel reads texels of ${texel}`);
  }
  assert.ok(PROBE_SWEEP * Math.sqrt(.003) < .049, 'a flat panel close by keeps the sharpness it had');
  const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  illustratedPart('glass').compile(shader);
  const mirror = shader.fragmentShader.slice(shader.fragmentShader.indexOf('vec3 streetMirror('));
  assert.ok(mirror.indexOf('streetDirection(world, ray)') < mirror.indexOf('dFdx(ray)') && mirror.indexOf('dFdx(ray)') < mirror.indexOf('textureCubeUV'),
    'the sweep is measured after the move and before the read');
});
