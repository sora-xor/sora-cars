import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { createGarageStudio, fitStudioWater, lightStudioDriver } from '../src/ui/garage-studio';
import { studioLens } from '../src/ui/garage-contact';
import { lacquerGrain } from '../src/ui/garage-reflections';
import { enamelLight, illustratedPart, lensLighting, paintEnamel } from '../src/game/three/real/car-enamel';

test('studio shadows stay fixed through an orbit, refit when the part changes and clear on return', () => {
  const scene = new THREE.Scene();
  const renderer = { shadowMap: { enabled: false } } as THREE.WebGLRenderer;
  const { focus } = createGarageStudio(renderer,scene);
  const hub = { target: new THREE.Vector3(-.81,.31,1.26), height: .157 };
  const wing = { target: new THREE.Vector3(-.75,.66,.02), height: .84 };
  focus(hub,1.6);
  scene.updateMatrixWorld();
  const key = scene.children.find(obj => obj.castShadow && obj instanceof THREE.DirectionalLight) as THREE.DirectionalLight;
  const shadow = key.shadow;
  assert.ok(renderer.shadowMap.enabled && shadow.needsUpdate);
  assert.equal(renderer.shadowMap.type,THREE.PCFShadowMap);
  const direction = key.position.clone().sub(key.target.position);
  const width = shadow.camera.right - shadow.camera.left;
  assert.ok(width > hub.height*1.6 && width / shadow.mapSize.width < .0004);
  shadow.updateMatrices(key);
  const aim = hub.target.clone().project(shadow.camera);
  assert.ok(Math.hypot(aim.x,aim.y) < 1.e-6 && Math.abs(aim.z) < 1);
  shadow.needsUpdate = false;
  focus(hub,1.6);
  assert.equal(shadow.needsUpdate,false);
  focus(hub,1.6,true);
  assert.ok(shadow.needsUpdate);
  shadow.needsUpdate = false;
  focus(wing,1.6);
  assert.ok(shadow.needsUpdate);
  assert.ok(shadow.camera.right > width);
  assert.ok(key.position.clone().sub(key.target.position).distanceTo(direction) < 1.e-6);
  focus();
  assert.ok(!renderer.shadowMap.enabled && !key.castShadow);
  assert.equal(key.target.position.lengthSq(),0);
  assert.ok(key.position.distanceTo(direction) < 1.e-12);
});

test('contact scale and depth match the inspection camera at both sampling rates', () => {
  const lens = new THREE.Vector3();
  for (const fov of [24,50]) for (const h of [835,1670]) {
    const camera = new THREE.PerspectiveCamera(fov,1.6,.1,60);
    studioLens(lens,camera,h);
    for (const z of [.25,.43,1.9,5]) {
      const p = new THREE.Vector3(0,.01,-z).project(camera);
      const metres = 1/(lens.y + lens.z*(p.z*.5+.5));
      assert.ok(Math.abs(z-metres) < 1.e-8);
      assert.ok(Math.abs(.5*h*p.y*metres/lens.x - .01) < 1.e-8);
    }
    studioLens(lens,camera,0);
    assert.equal(lens.x,0);
  }
});

test('the studio projects the diffuser reflection on the stamped clearcoat without changing the shared environment', () => {
  const room = THREE.ShaderChunk.envmap_physical_pars_fragment;
  const paint = new THREE.MeshPhysicalMaterial({ name: 'Primary', clearcoat: 1 });
  paint.onBeforeCompile = shader => paintEnamel(shader);
  const car = new THREE.Group();
  const geometry = new THREE.BoxGeometry();
  car.add(new THREE.Mesh(geometry,paint));
  fitStudioWater(car,{ value: 1 },{ value: new THREE.Color() });
  const shader = { ...THREE.ShaderLib.physical, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  paint.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
  const fragment = shader.fragmentShader;
  assert.equal(room,THREE.ShaderChunk.envmap_physical_pars_fragment);
  assert.equal(fragment.split('studioRay(reflectVec,roughness)').length,2);
  assert.ok(fragment.includes('envMapRotation * worldNormal'));
  assert.ok(fragment.includes('mat3(viewMatrix) * soraPanelAxis.xyz'));
  const texture = lacquerGrain();
  assert.equal(shader.uniforms.studioGrain!.value,texture);
  assert.equal(texture.minFilter,THREE.LinearMipmapLinearFilter);
  assert.ok(texture.generateMipmaps);
  assert.equal(texture.wrapS,THREE.RepeatWrapping);
  assert.equal(texture.wrapT,THREE.RepeatWrapping);
  const bytes = texture.image.data as Uint8Array;
  for (const channel of [0,1,2]) {
    let sum = 0;
    for (let i = channel; i < bytes.length; i += 4) sum += bytes[i]!;
    assert.ok(Math.abs(4*sum/bytes.length - 127.5) < 1.6);
  }
  assert.ok(fragment.includes('clearcoatNormal + dome'));
  assert.ok(fragment.indexOf('clearcoatNormal + dome') < fragment.indexOf('#include <lights_physical_fragment>'));
  geometry.dispose();
  paint.dispose();
});

test('garage eye lighting has its own lamps, keeps the iris and releases the race coverage tag', () => {
  const material = new THREE.MeshStandardMaterial();
  const figure = new THREE.Group(), mesh = new THREE.Mesh(new THREE.BoxGeometry(),material);
  figure.add(mesh);
  material.onBeforeCompile = shader => illustratedPart('eyes').compile(shader);
  const exposure = { value: new THREE.Vector2(2,0) };
  lightStudioDriver(figure,exposure);
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
  assert.equal(shader.uniforms.soraEnamel,exposure);
  assert.notEqual(shader.uniforms.soraEnamel,enamelLight);
  assert.notEqual(shader.uniforms.layerStreetLights,lensLighting.layerStreetLights);
  assert.equal(shader.uniforms.cabinOwner!.value.w,0);
  const iris = shader.fragmentShader.indexOf('float iris');
  assert.ok(iris > 0 && shader.fragmentShader.indexOf('gl_FragColor.a = 1.;') > iris);
  material.dispose();
  mesh.geometry.dispose();
});
