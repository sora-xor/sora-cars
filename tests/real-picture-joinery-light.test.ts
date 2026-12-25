import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { readFile } from 'node:fs/promises';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { fitJoineryLight, joineryFinish } from '../src/game/three/period-city/joinery-light';
import { galleryFittings } from '../src/game/three/period-city/kairo';
import { courtFittings } from '../src/game/three/period-city/kumiko';
import { tateguFittings } from '../src/game/three/period-city/tategu';
import { suzukazeFittings } from '../src/game/three/period-city/suzukaze';
import { CASK, CLOTH, PARASOLS } from '../src/game/three/period-city/suzukaze-light';
import { COPPER_EAVE, HEX_LAMP, HOPPER, REEDS } from '../src/game/three/period-city/amadare-light';
import { COOLER } from '../src/game/three/period-city/koharu-light';
import { INN_DOOR, ROUND_WINDOW } from '../src/game/three/period-city/ajiro-light';
import { LIGHTBOX, TRANSOM, WAVE } from '../src/game/three/period-city/yoimachi-light';

test('each bay of the cedar transom sees its own suspended lamp', () => {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position',new THREE.Float32BufferAttribute([
    -.79,-.269,-.072, 0,-.269,-.072, .79,-.269,-.072,
    -.69,-.449,-.072, .1,-.449,-.072, .89,-.449,-.072,
  ],3));
  fitJoineryLight(shape,'yumakado');
  const light = shape.getAttribute('joineryLight');
  for (let i=0; i<3; ++i) {
    assert.equal(light.getW(i), TRANSOM/127);
    assert.equal(light.getX(i), 0);
    assert.equal(light.getZ(i), 0);
    assert.ok(Math.abs(light.getY(i)+Math.sqrt(.034/(.034+.18**2))) < .005);
    assert.ok(light.getX(i+3) < -.87 && light.getY(i+3) === 0);
  }
  shape.dispose();
});

test('both opal faces see the same pair of tubes from opposite sides', () => {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position',new THREE.Float32BufferAttribute([
    -.136,.584,.091, .136,.584,-.091, .26,.584,.091,
  ],3));
  for (const name of ['sushikan','yukanban']) {
    fitJoineryLight(shape,name);
    const light = shape.getAttribute('joineryLight');
    assert.equal(light.getW(0),LIGHTBOX/127);
    assert.equal(light.getX(0),0);
    assert.equal(light.getX(1),0);
    assert.ok(light.getZ(1) > .9 && light.getZ(0) === -light.getZ(1));
    assert.ok(light.getX(2) < 0);
  }
  fitJoineryLight(shape,'aonami');
  const cloth = shape.getAttribute('joineryLight');
  assert.equal(cloth.getW(0),WAVE/127);
  assert.ok(cloth.getY(0) < 0 && cloth.getZ(0) > 0);
  shape.dispose();
});

test('the teapot and cups face the hanging opal bulb, each sliding door faces its own paper', t => {
  const shape = new THREE.BufferGeometry();
  t.after(() => shape.dispose());
  shape.setAttribute('position',new THREE.Float32BufferAttribute([
    .222,.161,-.231, .575,.176,-.245, .802,.176,-.204,
    .34,1.22,.014, .34,1.53,.014, .33,1.46,.014,
  ],3));
  fitJoineryLight(shape,'marumado');
  const tea = shape.getAttribute('joineryLight');
  assert.equal(tea.getW(0),ROUND_WINDOW/127);
  assert.ok(tea.getX(0)>0 && tea.getX(1)<0 && tea.getX(2)<tea.getX(1));
  assert.ok(tea.getZ(0)>0 && tea.getY(1)>0);
  assert.ok(tea.getY(3)>.9 && tea.getY(4)<-.9);
  assert.equal(tea.getW(4),-ROUND_WINDOW/127);
  shape.setAttribute('position',new THREE.Float32BufferAttribute([
    -.86,1.34,.036, .86,1.34,.036, .94,1.61,.036,
    -1.40,1.3,-.39, -1.30,1.3,-.39, -1.40,1.48,-.39,
  ],3));
  fitJoineryLight(shape,'hikido');
  const door = shape.getAttribute('joineryLight');
  assert.equal(door.getW(0),INN_DOOR/127);
  assert.ok(door.getX(0)<0 && door.getX(0)===-door.getX(1));
  assert.ok(door.getY(2)<0 && door.getZ(1)>0);
  assert.ok(door.getX(3)>0 && door.getX(4)<0 && door.getY(5)<0, 'lamp on the outer post');
});

test('the passage is lit from its two sides and the narrower paper leaves at the landing', () => {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position',new THREE.Float32BufferAttribute([
    -.70,1.375,1.098, .70,1.375,1.098, .61,1.375,.67, .61,1.375,1.42,
    -.614,1.384,1.67, .614,1.384,1.67,
  ],3));
  fitJoineryLight(shape,'hikido');
  const light = shape.getAttribute('joineryLight');
  assert.ok(light.getX(0) < -.92 && light.getX(0) === -light.getX(1));
  assert.ok(light.getZ(2) > .65 && light.getZ(3) < -.6);
  for (const i of [4,5]) assert.ok(light.getX(i) === 0 && light.getZ(i) > .92);
  shape.dispose();
});

test('the cooler lights each bottle tier from the nearest length of tube', () => {
  for (const tube of [.772,1.103,1.434]) {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position',new THREE.Float32BufferAttribute([
      -.28,tube-.12,-.148, .28,tube-.12,-.148, .33,tube-.05,-.23,
    ],3));
    fitJoineryLight(shape,'ramunebako');
    const light = shape.getAttribute('joineryLight');
    assert.equal(light.getW(0),COOLER/127);
    assert.equal(light.getX(0),0);
    assert.equal(light.getX(1),0);
    assert.ok(light.getY(0) > .8 && light.getY(0) === light.getY(1));
    assert.ok(light.getX(2) < 0 && light.getZ(2) > 0, 'end cap is behind and to the left');
    shape.dispose();
  }
});

test('recessed light points at the room, while the gate is lit from each post', () => {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position',new THREE.Float32BufferAttribute([
    -.8,1.6,-.16,  -.8,1.7,-.16, -.75,1.6,-.16,
     .8,1.6,-.16,  .8,1.7,-.16, .96,1.6,-.16,
  ],3));
  fitJoineryLight(shape, 'yakuimon');
  const gate = shape.getAttribute('joineryLight');
  assert.ok(gate.getX(0)<0 && gate.getX(3)>0);
  assert.equal(gate.getX(0),-gate.getX(3));
  assert.ok(gate.getZ(0)<0);
  assert.equal(gate.getW(0),-1);
  assert.equal(gate.getW(3),1);
  fitJoineryLight(shape, 'shoin');
  const screens = shape.getAttribute('joineryLight');
  assert.deepEqual([screens.getW(0), screens.getW(3)],[-64/127,64/127]);
  assert.ok(screens.getZ(0)>0);
  assert.ok(screens.getX(0)>0 && screens.getX(3)<0);
  shape.dispose();
});

test('the finish stays constant across folds, printed crests and joinery cut in both directions', async t => {
  const codes = { komodaru: CASK, umemaku: CLOTH, wagasa: PARASOLS };
  assert.equal(new Set([...Object.values(codes),64,127]).size,5);
  for (const name of suzukazeFittings) {
    const bytes = await readFile(new URL('../public/assets/models/suzukaze/'+name+'.glb',import.meta.url));
    const shape = await decodeModel(new Uint8Array(bytes).buffer);
    t.after(()=>shape.dispose());
    fitJoineryLight(shape,name);
    const light = shape.getAttribute('joineryLight');
    const cuts = new Set<number>();
    for (let i=0; i<light.count; ++i) cuts.add(Math.round(127*light.getW(i)));
    assert.deepEqual(cuts,new Set([codes[name], -codes[name]]),name);
  }
});

test('the milk glass globe, pendant, paper screens and foyer receive light from their own lamps', () => {
  for (const [name,x,y,z] of [
    ['tsuridoro',0,-.52,0], ['genkan',-.418,1.006,.313], ['yukimi',.124,1.197,.56],
    ['demado',-.40,.49,-.16], ['tsuribi',-.60,-.39,-.36], ['tsuribi',0,-.39,-.36], ['tsuribi',.60,-.39,-.36],
    ['kissamado',.42,1.43,-.365],
  ] as const) {
    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position',new THREE.Float32BufferAttribute([
      x-.12,y,z, x+.12,y,z, x,y+.8,z,
    ],3));
    fitJoineryLight(shape,name);
    const light = shape.getAttribute('joineryLight');
    assert.ok(light.getX(0) > 0 && light.getX(0) === -light.getX(1),name);
    assert.equal(light.getY(0),0);
    assert.equal(light.getZ(1),0);
    assert.ok(light.getY(2) < 0 && -light.getY(2) < light.getX(0),name);
    shape.dispose();
  }
});

test('Blender fittings keep their original paint and use four bytes of lighting per vertex', async t => {
  for (const [folder,parts] of [['kairo',galleryFittings],['kumiko',courtFittings],['tategu',tateguFittings]] as const) {
    for (const name of parts) {
      const bytes = await readFile(new URL('../public/assets/models/'+folder+'/'+name+'.glb',import.meta.url));
      const shape = await decodeModel(new Uint8Array(bytes).buffer);
      t.after(()=>shape.dispose());
      const finish = shape.getAttribute('_finish');
      const paint = shape.getAttribute('color');
      fitJoineryLight(shape,name);
      assert.equal(shape.getAttribute('_finish'),finish);
      assert.equal(shape.getAttribute('color'),paint);
      const light = shape.getAttribute('joineryLight');
      assert.equal(light.normalized,true);
      assert.ok(light.array instanceof Int8Array);
      assert.equal(light.array.byteLength,shape.getAttribute('position').count*4);
      for (let i=0;i<light.count;i++) {
        const v = Math.hypot(light.getX(i),light.getY(i),light.getZ(i));
        assert.ok(v <= 1.008 && v > 0,name);
      }
    }
  }
});

test('the joinery finish composes with the paint, GI, night and occlusion stages', () => {
  const night = {value:.75};
  const material = joineryFinish(night);
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  assert.equal(shader.uniforms.roadNight,night);
  assert.ok(shader.uniforms.soraGiLevel);
  assert.match(shader.vertexShader,/attribute vec4 joineryLight/);
  assert.match(shader.fragmentShader,/roomReflection/);
  assert.match(shader.fragmentShader,/#include <aomap_fragment>/);
  // The standard and custom material blocks share one GLSL scope.
  assert.equal(shader.fragmentShader.match(/float stripe\s*=/g)?.length,1);
  material.dispose();
});

test('the six paper panels see one filament and the reed shade sees an extended sash', t => {
  const shape = new THREE.BufferGeometry();
  t.after(() => shape.dispose());
  shape.setAttribute('position', new THREE.Float32BufferAttribute([
    -.165,-.505,0, .165,-.505,0, 0,-.505,-.165,
    0,-.710,-.155, 0,-.298,-.177, 0,-.505,-.165,
  ],3));
  fitJoineryLight(shape,'hanaakari');
  const lamp = shape.getAttribute('joineryLight');
  assert.ok(lamp.getX(0) === -lamp.getX(1) && lamp.getX(0) > .75);
  assert.ok(lamp.getY(3) > 0 && lamp.getY(4) < 0);
  assert.ok(lamp.getZ(2) > lamp.getZ(4));
  assert.equal(lamp.getW(2), HEX_LAMP/127);
  assert.equal(lamp.getW(3), -HEX_LAMP/127);
  shape.setAttribute('position',new THREE.Float32BufferAttribute([
    -.98,-.45,-.1, -.77,-.45,-.1, .98,-.45,-.1,
  ],3));
  fitJoineryLight(shape,'misu');
  const sash = shape.getAttribute('joineryLight');
  assert.ok(sash.getX(0) > 0 && sash.getX(2) < 0);
  assert.equal(sash.getX(1),0);
  assert.ok(sash.getZ(1) > sash.getZ(0) && sash.getZ(0) > .7);
  assert.equal(sash.getW(0),REEDS/127);
});

test('weathered copper keeps its surface code in both directions of the grain', async t => {
  for (const [name,code] of [['amadoi',COPPER_EAVE],['shusui',HOPPER]] as const) {
    const bytes = await readFile(new URL('../public/assets/models/amadare/'+name+'.glb',import.meta.url));
    const shape = await decodeModel(new Uint8Array(bytes).buffer);
    t.after(() => shape.dispose());
    fitJoineryLight(shape,name);
    const attr = shape.getAttribute('joineryLight');
    const directions = new Set(Array.from({length:attr.count},(_,i)=>Math.round(127*attr.getW(i))));
    assert.deepEqual(directions,new Set([code,-code]));
  }
});
