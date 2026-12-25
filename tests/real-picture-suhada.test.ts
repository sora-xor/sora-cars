import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import * as THREE from 'three';
import { illustratedPart } from '../src/game/three/real/car-enamel';
import { driverStrands } from '../src/game/three/real/driver-strands';
import { finishWalkers } from '../src/game/three/real/walker-finish';

const asset = (file: string) => readFileSync(new URL('../public/assets/models/suhada/' + file, import.meta.url));

test('eight seated sculpts share the eye fit and leave a neutral gutter around each face', () => {
  // build.py writes one unfiltered RGBA block. Decode the shipped offsets
  // rather than repeating the facial proportions from the authoring script.
  const png = asset('sculpt.png');
  assert.equal(png.readUInt32BE(16),768);
  assert.equal(png.readUInt32BE(20),352);
  assert.equal(png.readUInt16BE(24),0x0806);
  assert.equal(png.toString('ascii',37,41),'IDAT');
  const data = inflateSync(png.subarray(41,41+png.readUInt32BE(33)));
  const stride = 768*4+1;
  assert.equal(data.length,stride*352);
  const neutral = [128,128,128,255];
  const profiles = new Set<string>();
  for (let id=0; id<8; id++) {
    const sample = (x:number,y:number) => {
      const start = (176*(id>>2)+y+32)*stride + 1+4*(192*(id%4)+x+96);
      return [...data.subarray(start,start+4)];
    };
    for (let x=-96; x<96; x++) {
      assert.deepEqual(sample(x,-32),neutral);
      assert.deepEqual(sample(x,143),neutral);
      if (Math.abs(x)>=16 && Math.abs(x)<=48) assert.deepEqual(sample(x,0).slice(0,3),neutral.slice(0,3));
    }
    for (let y=-32; y<144; y++) {
      assert.deepEqual(sample(-96,y),neutral);
      assert.deepEqual(sample(95,y),neutral);
    }
    const jaw = sample(51,77), cheek = sample(46,29), nose = sample(2,36);
    assert.ok(nose[2]! > 128);
    assert.ok(Math.min(...Array.from({length:9},(_,i)=>sample(0,69+i)[3]!))<235);
    profiles.add([...jaw,...cheek,...nose].join(','));
  }
  assert.equal(profiles.size,8);
});

test('the mouth has a dark return below both lips through the full seat-space arc', () => {
  const mesh = driverStrands(0).levels[0]!.object as THREE.Mesh;
  const g = mesh.geometry, kind = g.getAttribute('soraLay');
  const rays = new THREE.Raycaster();
  const surface = new THREE.Mesh(g,new THREE.MeshBasicMaterial({side: THREE.DoubleSide}));
  for (const x of [-.018,-.012,0,.012,.018]) {
    const u = x/.025;
    const z = -.099-.012*u*u;
    for (const yaw of [-.6,0,.6]) {
      const dir = new THREE.Vector3(Math.sin(yaw),0,-Math.cos(yaw));
      const probe = new THREE.Vector3(-.3528+x,1.013-.001*u*u,z);
      rays.set(probe.addScaledVector(dir,-.024),dir);
      const hit = rays.intersectObject(surface).find(h=>kind.getW(h.face!.a)<0);
      assert.ok(hit && Math.abs(hit.distance-.024)<.00022);
    }
  }
  surface.material.dispose();
});

test('unloaded detail leaves driver and crowd portraits usable with the same pose', () => {
  const programs = ['portrait','eyes','shirt','locks'].map((part,id) => {
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
    illustratedPart(part as 'portrait'|'eyes'|'shirt'|'locks',undefined,id+8).compile(shader);
    assert.equal(shader.uniforms.soraSculptSlot!.value,id);
    assert.equal(shader.uniforms.soraSculptSkin!.value,id===0);
    assert.equal(shader.uniforms.soraSculptReady!.value,0);
    return shader;
  });
  assert.equal(new Set(programs.map(p=>p.vertexShader)).size,1);
  const crowd = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms;
  finishWalkers(crowd);
  for (const shader of [programs[0]!,crowd]) {
    assert.equal(shader.uniforms.soraDermisReady!.value,0);
    assert.match(shader.fragmentShader,/soraDermisReady < .5/);
  }
  const sheet = asset('skin.webp');
  assert.equal(sheet.toString('ascii',8,16),'WEBPVP8 ');
  assert.deepEqual([sheet.readUInt16LE(26),sheet.readUInt16LE(28)],[1536,2048]);
});
