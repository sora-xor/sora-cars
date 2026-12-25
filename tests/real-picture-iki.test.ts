import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import * as THREE from 'three';
import { illustratedPart } from '../src/game/three/real/car-enamel';
import { driverStrands } from '../src/game/three/real/driver-strands';
import { driverReactions, reactDriver, glance } from '../src/game/three/real/driver-expression';

const rig = readFileSync('public/assets/models/iki/expressions.png');
const pixels = inflateSync(rig.subarray(41,41+rig.readUInt32BE(33)));
function offset(id: number, x: number, y: number) {
  const column = (id%2)*320 + 2*x + 160;
  const row = (id>>1)*384 + 2*y + 104;
  const start = row*(1+3*640)+1+3*column;
  return new THREE.Vector3().fromArray(pixels,start).subScalar(128).multiplyScalar(1/16);
}

test('the four Blender keys leave the eye openings and the back of the head untouched', () => {
  assert.deepEqual([rig.readUInt32BE(16),rig.readUInt32BE(20),rig.readUInt16BE(24)],[640,768,0x0802]);
  assert.equal(pixels.length,(1+640*3)*768);
  for (let i=0; i<4; i++) {
    for (let row=0;row<384;row++) {
      assert.equal(pixels[(row+384*(i>>1))*(1+640*3)],0);
      for (const x of [-80,79.5]) assert.equal(offset(i,x,row/2-52).lengthSq(),0);
    }
    for (let x=18;x<=45;x+=.5) for (const side of [-1,1]) {
      for (let y=-5;y<=4;y+=.5) assert.equal(offset(i,x*side,y).lengthSq(),0);
    }
  }
  for (const side of [1,-1]) {
    assert.ok(offset(0,19*side,-14).y < -2);
    assert.ok(offset(3,31*side,-18).y > 3.7);
    const smile = offset(1,22*side,72);
    assert.ok(smile.x*side > 3 && smile.y > 5 && smile.z < -2);
    assert.ok(offset(1,38*side,32).z > 2);
  }
  // The opening measured at x=0 on the seated head is 0.94 mm.
  // A pressed lip should almost touch, never reverse the two surfaces.
  const gap = (id: number) => .94+offset(id,0,72).y-offset(id,0,73.5).y;
  assert.ok(gap(0) > 0 && gap(0) < .3);
  assert.ok(gap(2) > 3.75 && gap(2) < 4.7);
});

test('braking sets the jaw and release is continuous at different frame rates', () => {
  function perform(hz: number) {
    const state = driverReactions();
    reactDriver(state,0,0,21,false,false,0);
    for (let i=1; i<=hz; i++) reactDriver(state,0,.39,21,true,false,i/hz);
    assert.ok(state.face.x > .85 && state.face.z < .2 && state.bearing.z > .02);
    const held = state.face.clone();
    reactDriver(state,0,.39,21,true,false,1);
    assert.ok(state.face.equals(held));
    reactDriver(state,0,.39,21,false,true,1+1/hz);
    assert.ok(state.brake>.8 && state.boost<.35);
    for (let i=2;i<=hz;i++) reactDriver(state,0,.02,21,false,true,1+i/hz);
    assert.ok(state.face.y > .8 && state.face.x < .25);
    return state;
  }
  const a=perform(24), b=perform(120);
  assert.ok(a.face.clone().sub(b.face).lengthSq()<1.e-12);
  assert.ok(a.bearing.clone().sub(b.bearing).lengthSq()<1.e-12);
  reactDriver(a,0,0,0,false,false,0);
  assert.ok(a.brake===0 && a.boost===0);
});

test('spontaneous reactions are distinct per seat, bounded and repeatable on a seek', () => {
  const poses = new Set<string>();
  for (let id=0;id<8;id++) {
    const state = driverReactions();
    for (let i=0;i<1200;i++) {
      const t = i/120;
      reactDriver(state,id,0,0,false,false,t);
      assert.ok(state.face.toArray().every(v => v>=0 && v<=1));
      assert.ok(Math.abs(glance(id,t)) <= .84);
      if (i===60) poses.add(state.face.toArray().join(','));
    }
    const fresh = driverReactions();
    reactDriver(state,id,.18,23,true,false,.7);
    reactDriver(fresh,id,.18,23,true,false,.7);
    assert.ok(state.face.equals(fresh.face));
    assert.ok(state.bearing.equals(fresh.bearing));
  }
  assert.equal(poses.size,8);
});

test('skin, brow, lower lids and hair share one reaction even if the expression map fails to load', () => {
  const state = driverReactions();
  for (const part of ['locks','shirt','eyes','portrait'] as const) {
    const shader = { ...THREE.ShaderLib.physical, uniforms:{} } as THREE.WebGLProgramParametersWithUniforms;
    illustratedPart(part,undefined,2,undefined,undefined,undefined,undefined,state).compile(shader);
    assert.equal(shader.uniforms.soraFaceKeys!.value,state.face);
    assert.equal(shader.uniforms.soraBearing!.value,state.bearing);
    assert.equal(shader.uniforms.soraMusclesReady!.value,0);
    assert.ok(shader.vertexShader.includes('if (soraMusclesReady > .5'));
    const lean=shader.vertexShader.indexOf('float headFit');
    assert.ok(shader.vertexShader.indexOf('transformed += soraShift;')<lean);
    assert.ok(lean<shader.vertexShader.indexOf('tiltHead(transformed-neck)'));
  }
});

test('widening is centred on each fine hair and never reaches the backing or the distant mesh', () => {
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  for (let id=0;id<4;id++) {
    const head = driverStrands(id);
    const [near,far] = head.levels.map(level => (level.object as THREE.Mesh).geometry);
    assert.equal(far!.getAttribute('soraRadius'),undefined);
    const p = near!.getAttribute('position'), width = near!.getAttribute('soraRadius');
    const lay = near!.getAttribute('soraLay');
    assert.equal(width.count,p.count);
    let pairs = 0;
    for (let i=0;i<p.count;i++) {
      const r = width.getX(i);
      if (lay.getW(i)<3.5) {
        assert.equal(r,0);
        continue;
      }
      assert.ok(r<0 && width.getX(i+1)===-r);
      a.fromBufferAttribute(p,i);
      b.fromBufferAttribute(p,i+1);
      assert.ok(Math.abs(a.distanceTo(b)+2*r)<.0000002);
      pairs++;
      ++i;
    }
    assert.ok(pairs>4000);
  }
});

test('the fringe lags a head turn, settles at steady input and resets on a cut', () => {
  const state=driverReactions();
  reactDriver(state,1,0,25,false,false,0);
  assert.equal(state.sway.lengthSq(),0);
  reactDriver(state,1,.52,25,true,false,.02);
  assert.ok(state.sway.x < -.001 && state.sway.x >= -.0032);
  for (let i=2;i<=50;i++) reactDriver(state,1,.52,25,true,false,i*.02);
  assert.ok(Math.abs(state.sway.x)<.00015 && Math.abs(state.sway.y)<.00025);
  reactDriver(state,1,-.47,12,false,false,.5);
  assert.equal(state.sway.lengthSq(),0);
  for (const part of ['locks','eyes','shirt','portrait'] as const) {
    const shader = { ...THREE.ShaderLib.physical, uniforms:{} } as THREE.WebGLProgramParametersWithUniforms;
    illustratedPart(part,undefined,1,undefined,undefined,undefined,undefined,state).compile(shader);
    assert.equal(shader.uniforms.soraSway!.value === state.sway,part==='locks');
  }
});
