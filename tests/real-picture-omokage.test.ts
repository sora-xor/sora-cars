import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import pngjs from 'pngjs';
import * as THREE from 'three';
import { illustratedPart } from '../src/game/three/real/car-enamel';
import { finishWalkers } from '../src/game/three/real/walker-finish';

test('the driver and walker share a linear lip field with a neutral unloaded fallback', () => {
  for (const part of ['portrait','eyes','lids','locks','walkers'] as const) {
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
    if (part === 'walkers') finishWalkers(shader);
    else illustratedPart(part).compile(shader);
    if (part === 'portrait' || part === 'walkers') {
      assert.equal(shader.uniforms.soraLipsReady!.value,0);
      assert.equal(shader.uniforms.soraLips!.value.colorSpace,THREE.NoColorSpace);
      assert.equal(shader.fragmentShader.match(/lipSurface\(/g)?.length,2);
      assert.match(shader.fragmentShader,/weight \*= soraLipsReady/);
      assert.match(shader.fragmentShader,/if \(weight <= .+return skin;/);
    } else assert.equal(shader.uniforms.soraLips,undefined);
  }
});

test('the two lip rolls have separate relief and a level, colourless surround', () => {
  const {width,height,data} = pngjs.PNG.sync.read(
    readFileSync(new URL('../public/assets/models/omokage/lips.png',import.meta.url)));
  assert.deepEqual([width,height],[1024,512]);
  const at = (x:number,y:number) => {
    const p = 4*(Math.floor((x+28)*width/56)+width*Math.floor((y+14)*height/28));
    return [data[p]!,data[p+1]!,data[p+2]!] as const;
  };
  // A top-left origin. The upper outline dips in the centre of the bow.
  assert.ok(at(0,-6.4)[2]<at(5,-6.4)[2]-60);
  assert.ok(at(0,6.4)[2]>at(6,6.4)[2]+45);
  for (const y of [-3.3,3.3]) {
    const line = Array.from({length:400},(_,i) => at(i*.05-10,y));
    assert.ok(line.every(c => c[2]>80));
    assert.ok(line.filter(c => c[0]>145).length>15);
    assert.ok(line.filter(c => c[0]<110).length>15);
    for (const x of [-25,25]) {
      const [dx,dy,dye] = at(x,y);
      assert.ok(Math.abs(dx-127.5)<=.5 && Math.abs(dy-127.5)<=.5 && dye===0);
    }
  }
});
