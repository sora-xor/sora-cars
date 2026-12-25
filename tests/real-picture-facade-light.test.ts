import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { facadeShadows } from '../src/game/three/real/facade-shadows';
import { SkyView, skyViewUniforms } from '../src/game/three/real/light-skyview';
import { streetExposure } from '../src/game/three/real/story-ink';

test('valley lighting returns to a shopping street on later laps without a hard switch at the streaming boundary', () => {
  const car = new THREE.Vector3();
  const fixtures = Array.from({ length: 8 }, (_, i) => ({ position: new THREE.Vector3(i % 2 ? 10 : -10, 2, i * 2) }));
  assert.equal(streetExposure(0, car, []), 0);
  assert.equal(streetExposure(1, car, fixtures.slice(0, 1)), 1);
  assert.equal(streetExposure(1, car, fixtures), 0);
  let previous = 0;
  for (let i = 1; i <= 700; i++) {
    car.z = -i / 10;
    const blend = streetExposure(1, car, fixtures);
    assert.ok(blend >= previous && blend - previous < .014);
    previous = blend;
  }
  assert.equal(previous, 1);
  assert.equal(streetExposure(.65, car, fixtures), .65);
});

test('a dark street has no return, a lit street follows shop colour or sunlight, and release clears the irradiance', () => {
  const field = new SkyView(), sun = new THREE.Vector3(.8, .6, 0);
  const colour = new THREE.Color(1, .9, .7);
  const wall = skyViewUniforms.soraWallLight.value;
  field.light(sun, colour, 2, [1,.5,.2], 0, true, 1);
  assert.equal(wall.length(), 0);
  field.light(sun, colour, 2, [1,.5,.2], 4, true, 1);
  assert.equal(wall.x, 2 * wall.y);
  assert.equal(skyViewUniforms.soraWallSun.value.length(), 0);
  field.light(sun, colour, 2, [1,.5,.2], 4, false, 1);
  assert.ok(wall.x > wall.y && wall.y > wall.z && wall.x < .5);
  assert.ok(skyViewUniforms.soraWallSun.value.equals(sun));
  const first = wall.clone();
  field.light(sun, colour, 4, [1,.5,.2], 0, false, 1);
  assert.ok(wall.equals(first.multiplyScalar(2)));
  field.light(sun, colour, 2, [1,.5,.2], 4, false, 0);
  assert.equal(wall.length(), 0);
  field.light(sun, colour, 2, [1,.5,.2], 4, true, 1);
  field.release();
  assert.equal(wall.length(), 0);
});

test('facade shadow taps stay in light space, leaving Three’s other shadow modes and unrelated receivers alone', () => {
  const material = new THREE.MeshStandardMaterial();
  let called = false;
  material.onBeforeCompile = () => { called = true; };
  const stock = THREE.ShaderChunk.shadowmap_pars_fragment;
  const shader = { uniforms: {}, fragmentShader: '#include <shadowmap_pars_fragment>' } as THREE.WebGLProgramParametersWithUniforms;
  const key = material.customProgramCacheKey();
  facadeShadows(material).onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  assert.ok(called);
  assert.ok(shader.uniforms.soraTransport, 'architectural receivers share the transport texture');
  assert.notEqual(material.customProgramCacheKey(), key);
  assert.equal(THREE.ShaderChunk.shadowmap_pars_fragment, stock);
  const pcf = shader.fragmentShader.split('float getShadow( sampler2DShadow')[1]!.split('#elif defined( SHADOWMAP_TYPE_VSM )')[0]!;
  assert.equal(pcf.match(/texture\(shadowMap,/g)?.length, 4);
  assert.doesNotMatch(pcf, /gl_FragCoord/);
  assert.match(pcf, /shadowCoord.z \+= shadowBias/);
  assert.match(pcf, /mix\( 1.0, shadow, shadowIntensity \)/);
  assert.equal(shader.fragmentShader.split('SHADOWMAP_TYPE_VSM )').at(-1), stock.split('SHADOWMAP_TYPE_VSM )').at(-1));
});
