import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { PedestrianWind, WALKER_SLOTS, WIND_BIT, type PassingCar } from '../src/game/three/period-city/pedestrian-wind';
import { StreetWalkers } from '../src/game/three/period-city/walkers';
import { SPRITE_LADDER_ROWS } from '../src/game/three/period-city/street-sprites';

const course = { circuit: false, length: 500,
  poses: [0,500].map(p => ({ x: 0, y: 0, z: p, p, width: 6, heading: 0 })) };
const car = { p: 100.2, speed: 45, lateral: 1.5, yaw: 0 };

test('air pressure arrives at the near kerb first, then pulls back and settles', () => {
  const wind = new PedestrianWind();
  const sample = (cars: PassingCar[], x = 4, yaw = 0, y = .18) => {
    wind.prepare(course, cars, 1.37, .12);
    wind.sample(0,x,y,100,yaw,1);
    return wind.displacement.value.slice(0,4);
  };
  const still = sample([]);
  assert.deepEqual(sample([{...car, speed: 0}]),still);
  assert.deepEqual(sample([{...car, retired: true}]),still);
  assert.deepEqual(sample([{...car, p: 96}]),still);
  assert.deepEqual(sample([{...car, p: 135}]),still);
  assert.deepEqual(sample([car],4,0,6),still);
  assert.deepEqual(sample([car],-5.5),sample([],-5.5));
  const arrival = sample([car]);
  assert.ok(arrival[0]! > .35 + still[0]! && arrival[2]! < arrival[0]!);
  const recede = sample([{...car,p:106}]);
  assert.ok(recede[0]! < still[0]! && recede[1]! > still[1]! + .21);
  const turn = sample([car],4,Math.PI/2);
  assert.equal(turn[0],-arrival[1]!);
  assert.equal(turn[1],arrival[0]);
  const pack = sample(Array(15).fill(car));
  assert.ok(Math.hypot(pack[0]!,pack[1]!) < 1.4);
  assert.deepEqual(sample([car]),arrival, 'rewinding skips all intermediate poses');
  assert.equal(wind.sample(0,4,0,100,0,32**2),0);
  wind.prepare(course,undefined,0,0);
  assert.equal(wind.sample(0,4,0,100,0,1),0, 'reduced motion never reads a stale displacement');
});

test('all 96 wind slots preserve the full wardrobe and face flags through a float32 upload', t => {
  const walkers = new StreetWalkers(WALKER_SLOTS);
  const cards = new THREE.InstancedMesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial(),WALKER_SLOTS);
  const channel = () => new THREE.InstancedBufferAttribute(new Float32Array(4 * WALKER_SLOTS),4);
  const a = channel(), b = channel(), pose = new THREE.Vector4();
  const mesh = walkers.mesh;
  t.after(() => { cards.dispose(); cards.material.dispose(); cards.geometry.dispose(); mesh.dispose(); });
  const row = SPRITE_LADDER_ROWS.findIndex(r => r.name === 'trench');
  for (let i=0;i<WALKER_SLOTS;i++) {
    a.setXYZW(i,row,0,1,.43);
    b.setXYZW(i,.03*i,1,1,8191-i);
    cards.setMatrixAt(i,new THREE.Matrix4().makeTranslation(4,.18,100));
  }
  walkers.wind.prepare(course,[car],1.4,.2);
  walkers.update(cards,a,b,{x:0,z:100},1.4,1);
  for (let i=0;i<WALKER_SLOTS;i++) {
    mesh.getColorAt(i,pose);
    const all = Math.fround(pose.w + 8192 + 16384 + 32768);
    assert.equal(Math.floor(all/WIND_BIT),i+1);
    assert.equal(all%8192,8191-i);
  }
  for (const m of [mesh.material as THREE.Material,mesh.customDepthMaterial!]) {
    const shader = {...THREE.ShaderLib.standard,uniforms:{}} as THREE.WebGLProgramParametersWithUniforms;
    m.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
    assert.equal(shader.uniforms.walkerWind,walkers.wind.displacement);
    assert.ok(shader.vertexShader.includes('posed.xz += motion;'));
    assert.ok(shader.vertexShader.includes('gait.w = mod(gait.w, ' + (m===mesh.material ? WIND_BIT : 8192) + '.);'));
  }
});
