import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { displayGlass, windowPanes } from '../src/game/three/period-city/omote';
import { realGlassShader, realShopShader, realTubeLights, type CityUniformSet, type RealShader } from '../src/game/three/real/city';
import { RC_GLASS_GLSL } from '../src/game/three/real/city-glsl';
import { realInnShader } from '../src/game/three/real/city-inn';
import { realFrame } from '../src/game/three/real/frame';

const physical = (): RealShader => {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.physical;
  return { vertexShader, fragmentShader, uniforms: {} };
};
const city: CityUniformSet = {
  windows: { value: new THREE.Vector4(.5, 1, .1, .5) }, cityNight: { value: 1 }, windowLook: { value: new THREE.Vector3() },
  upperGain: { value: 1 }, lobbyShare: { value: 1 }, lampHeads: { value: [] }, lampWash: { value: 1 }, groundLights: { value: 1 },
  wallGi: { value: new THREE.Vector4() }, windowLitGlsl: '', shopLight: { value: new THREE.Vector4() },
  shopRoom: { value: new THREE.Vector4() }, shopRoomFit: { value: new THREE.Vector3() }, shopRoomDay: { value: 1 }, signs: { value: 1 },
};

test('the same sheet bends reflected rays in upper rooms, inns, shop paintings and instanced windows', t => {
  const rooms = { texture: new THREE.Texture(), ready: { value: 0 } };
  t.after(() => rooms.texture.dispose());
  const upper = physical(), inn = physical(), painted = physical(), fitted = physical();
  realGlassShader(upper, city, rooms);
  realInnShader(inn, city.cityNight, rooms);
  realShopShader(painted, city, null, rooms.ready);
  const glass = displayGlass(city.cityNight);
  t.after(() => glass.dispose());
  glass.onBeforeCompile(fitted as Parameters<typeof glass.onBeforeCompile>[0], {} as THREE.WebGLRenderer);
  for (const { fragmentShader } of [upper, inn, painted, fitted]) {
    assert.equal(fragmentShader.split(RC_GLASS_GLSL).length, 2);
    assert.equal(fragmentShader.split('rcDrawnSlope(').length, 3, 'one definition and one call');
  }
  assert.doesNotMatch(RC_GLASS_GLSL, /sampler|gl_FragCoord|cameraPosition/);
  assert.equal(upper.uniforms.rcGlassTubes, realTubeLights);
  assert.equal(fitted.uniforms.omTubes, realTubeLights);
  assert.match(upper.fragmentShader, /profile \* rcGlassPart > 0\./);
  assert.match(upper.fragmentShader, /clearEdge - sashW/);
  assert.match(fitted.fragmentShader, /rcRunoff\(local, omSize, aa, omSheet, exposed\)/);
  assert.doesNotMatch(fitted.fragmentShader, /fwidth\(across\)/, 'no nested derivatives of filtered wet glass');
});

test('an angled opening keeps its glass coordinates when an adjacent shop leaves the batch', t => {
  const glass = displayGlass(city.cityNight), group = new THREE.Group();
  const first = { active: true, matrix: new THREE.Matrix4() };
  const second = { active: true, matrix: new THREE.Matrix4().makeRotationY(.83).scale(new THREE.Vector3(.74,1.1,1)).setPosition(2,1,4) };
  const batch = windowPanes(group, new Map([['jun',[first]], ['denwa',[second]]]), glass)!;
  const mesh = group.children[0] as THREE.InstancedMesh;
  t.after(() => { mesh.dispose(); glass.dispose(); });
  const centres = mesh.geometry.getAttribute('omCentre');
  const panes = () => {
    batch.update();
    return Array.from({length: mesh.count}, (_, i) => {
      const m = new THREE.Matrix4();
      mesh.getMatrixAt(i, m);
      return [centres.getX(i), centres.getY(i), ...m.elements];
    });
  };
  const street = panes();
  first.active = false;
  const kiosk = panes();
  assert.equal(kiosk.length, 5);
  assert.deepEqual(kiosk, street.slice(2));
  first.active = true;
  assert.deepEqual(panes(), street);
  const saved = [realFrame.rain, realFrame.wetness];
  t.after(() => { [realFrame.rain, realFrame.wetness] = saved; });
  const shader = physical(), renderer = {} as THREE.WebGLRenderer;
  glass.onBeforeCompile(shader as Parameters<typeof glass.onBeforeCompile>[0], renderer);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  for (const frame of [[0,0], [.7,1], [0,.9]]) {
    [realFrame.rain, realFrame.wetness] = frame;
    glass.onBeforeRender(renderer, scene, camera, mesh.geometry, mesh, group);
    assert.deepEqual(shader.uniforms.omWet!.value.toArray(), frame);
  }
});
