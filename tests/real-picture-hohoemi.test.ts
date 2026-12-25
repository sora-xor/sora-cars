import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import pngjs from 'pngjs';
import * as THREE from 'three';
import { illustratedPart } from '../src/game/three/real/car-enamel';
import { driverReactions, reactDriver } from '../src/game/three/real/driver-expression';

test('the driver can start and release a smile without snapping the lower lid', () => {
  const trial = (hz: number) => {
    const s = driverReactions();
    reactDriver(s,0,0,22,false,false,0);
    for (let i=1;i<=hz;i++) {
      reactDriver(s,0,0,22,false,true,i/hz);
      if (i===1) assert.ok(s.accents.x>0 && s.accents.x<s.face.y);
    }
    assert.ok(s.accents.x>.78);
    for (let i=1;i<=hz/4;i++) reactDriver(s,0,0,22,true,false,1+i/hz);
    assert.ok(s.accents.x>.18 && s.accents.y>.79 && s.face.y<.22);
    return s;
  };
  const a=trial(24), b=trial(120);
  assert.ok(a.accents.clone().sub(b.accents).lengthSq()<1.e-12);
  const held=a.accents.clone();
  reactDriver(a,0,0,22,true,false,1.25);
  assert.ok(held.equals(a.accents));
  reactDriver(a,0,0,22,false,false,.31);
  const fresh=driverReactions();
  reactDriver(fresh,0,0,22,false,false,.31);
  assert.ok(fresh.accents.equals(a.accents));
});

test('the Blender take uses the in-game controls and mirrored balance at all 145 frames', () => {
  const rows:number[][]=JSON.parse(readFileSync(new URL('../art/hohoemi/motion.json',import.meta.url),'utf8'));
  assert.equal(rows.length,145);
  const s=driverReactions();
  for (let i=0;i<rows.length;i++) {
    const t=i/24;
    const bend=Math.sin(Math.PI*Math.max(0,Math.min(1,(t-1.1)/1.2)));
    reactDriver(s,0,.27*bend,22,t>=1.32&&t<2.12,t>2.72&&t<4.32,t);
    const values=[...s.face.toArray(),...s.accents.toArray(),s.bearing.x];
    assert.deepEqual(rows[i],values.map(v=>Number(v.toFixed(6))));
    assert.ok(s.accents.toArray().every(x=>x>=0 && x<=1));
  }
});

test('action fields pull the cheeks, inner brow, nose and lip in distinct directions with the tear ducts pinned', () => {
  const sheet=pngjs.PNG.sync.read(readFileSync(new URL('../public/assets/models/hohoemi/actions.png',import.meta.url)));
  assert.deepEqual([sheet.width,sheet.height],[640,768]);
  function read(id:number,x:number,y:number) {
    const i=4*((id%2)*320+160+x*2+640*(Math.floor(id/2)*384+104+y*2));
    return new THREE.Vector3().fromArray(sheet.data,i).subScalar(128).multiplyScalar(1/32);
  }
  for (const side of [-1,1]) {
    for (let id=0;id<4;id++) {
      for (const x of [16,29,46]) assert.equal(read(id,x*side,0).length(),0);
    }
    const malar=read(0,side*38,28), brow=read(1,side*14,-16);
    assert.ok(malar.y>1.9 && malar.z>2 && malar.x*side>.7);
    assert.ok(brow.y< -1.9 && brow.x*side< -1.5);
    assert.ok(read(2,14*side,41).x*side>1.5);
    assert.ok(read(3,20*side,73).x*side< -2.6);
  }
  assert.ok(read(3,0,73).z>2.45);
});

test('skin and brow share the same controls while the enamel stays off all muscle targets', () => {
  const s=driverReactions();
  for (const name of ['portrait','locks','eyes','lids'] as const) {
    const shader={...THREE.ShaderLib.standard,uniforms:{}} as THREE.WebGLProgramParametersWithUniforms;
    illustratedPart(name,undefined,1,undefined,undefined,undefined,undefined,s).compile(shader);
    assert.equal(shader.uniforms.soraAccents!.value,s.accents);
    assert.equal(shader.uniforms.soraActionReady!.value,0);
    assert.equal(shader.uniforms.soraActionSheet!.value.colorSpace,THREE.NoColorSpace);
    assert.ok(shader.vertexShader.includes('(soraSculptSkin || follicle)'));
    assert.match(shader.vertexShader,/if \(soraActionReady > .5\)/);
    assert.ok(!shader.vertexShader.includes('|| lining'));
  }
});
