import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { JoineryLibrary } from '../src/game/three/period-city/joinery-batch';
import { fitJoineryLight, joineryFinish } from '../src/game/three/period-city/joinery-light';
import { fitJoineryWeather } from '../src/game/three/period-city/joinery-weather';
import { buildingFinish } from '../src/game/three/period-city/omote';

test('a projecting copper cap protects only the cedar below it, even on a split mesh', t => {
  const g = new THREE.BufferGeometry();
  t.after(() => g.dispose());
  const p: number[] = [], f: number[] = [];
  for (const x of [-.7, .4]) {
    p.push(x,0,0, x,.5,0, x+.2,.5,0, x+.2,.5,0, x+.2,0,0, x,0,0);
    for (let i=0; i<6; i++) f.push(.035,-.51,0);
  }
  p.push(-1,1,-.8, -1,1,.2, 0,1,.2, 0,1,.2, 0,1,-.8, -1,1,-.8);
  for (let i=0; i<6; i++) f.push(.54,.5,0);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p,3));
  g.setAttribute('_finish', new THREE.Float32BufferAttribute(f,3));
  g.computeVertexNormals();
  fitJoineryWeather(g);
  const field = g.attributes.joineryWeather!;
  assert.notEqual(field.getX(0),field.getX(6));
  for (let i=0; i<6; i++) {
    assert.equal(field.getX(i),field.getX(0), 'split face keeps the same board');
    assert.equal(field.getX(i+6),field.getX(6));
    assert.ok(field.getY(i) < .12 && field.getY(i+6) > .6, 'slanting rain misses the covered panel');
    assert.equal(field.getY(i+12),0, 'the copper occludes without receiving the wood treatment');
  }
});

test('gallery rails and fired roof tiles carry the same baked variation through batching', async t => {
  const models = new Map<'kouran'|'nokigawara',THREE.BufferGeometry>();
  const names = ['kouran','nokigawara'] as const;
  const files = await Promise.all(names.map(name =>
    readFile(new URL('../public/assets/models/kairo/'+name+'.glb',import.meta.url))));
  for (const [i,name] of names.entries()) {
    const g = await decodeModel(new Uint8Array(files[i]!).buffer);
    t.after(() => g.dispose());
    models.set(name,g);
    const paint = g.attributes.color!.array.slice(), before = g.index!.array.slice();
    fitJoineryLight(g,name);
    const field = g.attributes.joineryWeather!;
    assert.ok(field.array instanceof Uint8Array && field.normalized);
    assert.equal(field.array.byteLength,2*g.attributes.position!.count);
    const distinct = new Set<number>();
    let exposed = 0, shaded = 0;
    for (let j=0; j<field.count; j++) {
      if (!field.getX(j)) continue;
      distinct.add(field.getX(j));
      if (field.getY(j) > .55) exposed++;
      if (field.getY(j) < .15) shaded++;
    }
    assert.ok(distinct.size >= 14 && exposed > 10 && shaded > 10, name);
    fitJoineryWeather(g);
    assert.deepEqual(g.attributes.joineryWeather!.array,field.array);
    assert.deepEqual(g.attributes.color!.array,paint);
    assert.deepEqual(g.index!.array,before);
  }
  const material = joineryFinish({ value: .55 }), library = new JoineryLibrary(models,material);
  const batch = library.build(names.map(name => ({name, placements: [{matrix: new THREE.Matrix4()}]})));
  t.after(() => { batch.dispose(); library.dispose(); material.dispose(); });
  const packed = batch.geometry.attributes.joineryWeather!;
  let cursor = 0;
  for (const g of models.values()) {
    const data = g.attributes.joineryWeather!.array;
    assert.deepEqual(packed.array.subarray(cursor,cursor+data.length), data);
    cursor += data.length;
  }
});

test('gallery and shop finishes retain the relief lookup and use the cut for the grain', () => {
  for (const make of [joineryFinish, buildingFinish]) {
    const mat = make({value:.5});
    const shader = {...THREE.ShaderLib.standard, uniforms:{}} as THREE.WebGLProgramParametersWithUniforms;
    mat.onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    assert.equal(shader.fragmentShader.match(/textureGrad\(ksRelief/g)?.length,1);
    if (make === joineryFinish) {
      assert.match(shader.vertexShader,/attribute vec2 joineryWeather/);
      assert.match(shader.fragmentShader,/rainReach = vOpening\.w/);
      assert.match(shader.fragmentShader,/ksNormal\(normal,-vViewPosition,cedarUv/);
    } else {
      assert.match(shader.fragmentShader,/vec2 saw = ksPost \? metres\.yx : metres/);
      assert.match(shader.fragmentShader,/omVarnish = -\.17\*rubbed/);
    }
    mat.dispose();
  }
});
