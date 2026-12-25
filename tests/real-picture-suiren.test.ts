import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { driverLids } from '../src/game/three/real/driver-lids';
import { driverReactions } from '../src/game/three/real/driver-expression';
import { DriverLikeness, eyelids, EYE_FIT } from '../src/game/three/real/driver-likeness';
import { ACTORS } from '../src/game/three/driver-actors';
import { illustratedPart } from '../src/game/three/real/car-enamel';

test('the grid shares a single fitted mesh and drops it outside the close camera', () => {
  const heads = Array.from({length:8}, driverLids);
  const geometry = (heads[0]!.levels[0]!.object as THREE.Mesh).geometry;
  assert.equal(geometry.getAttribute('position').count,2340);
  assert.equal(geometry.index!.count,4096*3);
  const camera = new THREE.PerspectiveCamera();
  for (const lod of heads) {
    const near = lod.levels[0]!.object as THREE.Mesh;
    assert.equal(near.geometry,geometry);
    lod.updateMatrixWorld();
    assert.ok(near.getWorldPosition(new THREE.Vector3()).length()<1e-7);
    assert.equal(lod.levels[1]!.object.children.length,0);
    // Approach from far away, back off a little, then pass the far threshold.
    for (const d of [3,2.31,2,2.31,3]) {
      camera.position.copy(lod.position);
      camera.position.z+=d;
      camera.updateMatrixWorld();
      const wasNear = near.visible;
      lod.update(camera);
      assert.equal(near.visible,d===2 || (d===2.31 && wasNear));
    }
  }
});

test('both margins wrap each globe, close across the whole opening and stay anchored in the face', () => {
  const shape=(driverLids().levels[0]!.object as THREE.Mesh).geometry;
  const rest=shape.getAttribute('position'), keys=shape.getAttribute('soraLay');
  const step=9, size=65*step;
  for (const side of [0,1]) for (let col=0;col<65;col++) {
    const a=side*2*size+step*col, b=a+size;
    assert.equal(keys.getW(a),8);
    assert.equal(keys.getW(b),9);
    assert.equal(rest.getX(a),rest.getX(b));
    for (const margin of [a,b]) {
      const anchor=margin+step-1;
      assert.deepEqual([keys.getX(anchor),keys.getY(anchor),keys.getZ(anchor)],[0,0,0]);
    }
    const open=rest.getY(a)-rest.getY(b);
    assert.ok(open>.0005);
    // Allow for two independently quantised offsets per margin.
    const shut=open+keys.getX(a)-keys.getX(b);
    assert.ok(Math.abs(shut+.00007)<.000021);
    if (col===32) {
      assert.ok(open>.0075 && open<.008);
      assert.ok(keys.getZ(a)>.00065);
    }
    for (const t of [0,.25,.5,.75,1]) for (let i=1;i<step;i++) {
      const y=(v:number)=>rest.getY(v)+t*keys.getX(v);
      assert.ok(y(a+i)>y(a+i-1) && y(b+i)<y(b+i-1));
    }
  }
});

test('the wet rim follows each column of the baked upper and lower lid throughout a blink', () => {
  const shape = (driverLids().levels[0]!.object as THREE.Mesh).geometry;
  const pos = shape.getAttribute('position'), stroke = shape.getAttribute('soraLay'), uv = shape.getAttribute('uv');
  for (let i=0;i<pos.count;i+=9) {
    const upper = stroke.getW(i)===8;
    const u = (uv.getX(i)-1)/11;
    const top = 6.196+.648*u-3.108*u**2-1.753*u**3-1.721*u**4+2.103*u**5;
    const bottom = -2.125-.324*u-.47*u**2+1.526*u**3+2.154*u**4;
    const gap = top-bottom;
    for (const blink of [0,.25,.5,.75,1]) {
      const extent = upper ? 2.20+blink*(.86*gap-.425) : 1.65+blink*(.14*gap-.155);
      const moving = pos.getY(i)+blink*stroke.getX(i);
      for (let j=i;j<i+9;j++) {
        const measured = Math.abs(pos.getY(j)+blink*stroke.getX(j)-moving)*1000;
        assert.ok(Math.abs(measured-extent*uv.getY(j))<.021,'rim within two quantisation steps');
      }
    }
  }
});

test('replays keep the same lid uniform when an actor changes and reset it for unnamed drivers', () => {
  const seat = new DriverLikeness(3);
  const shader = {uniforms:{}} as THREE.WebGLProgramParametersWithUniforms;
  seat.bind(shader,true);
  const arc = shader.uniforms.soraLidArc!.value as THREE.Vector4;
  const fits = new Set<string>();
  for (const id of Object.values(ACTORS)) {
    seat.select(id);
    assert.equal(arc,seat.lids.value);
    assert.deepEqual(arc.toArray(),eyelids[id]);
    fits.add(arc.toArray().join(','));
  }
  assert.equal(fits.size,Object.keys(ACTORS).length);
  seat.select(-1);
  assert.deepEqual(arc.toArray(),[0,0,1.4,1]);
});

test('the globe, lids and lashes follow one seated pose even before the iris texture arrives', () => {
  const reaction=driverReactions(), seat=new THREE.Vector4(1,0,0,.75);
  for (const part of ['lids','eyes','locks'] as const) {
    const shader={...THREE.ShaderLib.physical,uniforms:{}} as THREE.WebGLProgramParametersWithUniforms;
    illustratedPart(part,undefined,3,undefined,undefined,seat,undefined,reaction).compile(shader);
    assert.equal(shader.uniforms.soraLook!.value,seat);
    assert.equal(shader.uniforms.soraFaceKeys!.value,reaction.face);
    const vertex=shader.vertexShader;
    assert.ok(vertex.includes(EYE_FIT));
    assert.ok(shader.uniforms.soraLidArc!.value instanceof THREE.Vector4);
    const travel=vertex.indexOf('transformed.yz += close * soraFibre.xy');
    const fit=vertex.indexOf('seatStretch * (transformed.y - restHeight)');
    assert.ok(travel>0 && travel<fit && fit<vertex.indexOf('tiltHead(transformed-neck)'));
    if (part==='eyes') {
      assert.equal(shader.uniforms.soraIrisReady!.value,0);
      assert.ok(shader.fragmentShader.includes('if (soraIrisReady>.5'));
    }
  }
});
