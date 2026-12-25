import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { driverStrands } from '../src/game/three/real/driver-strands';
import { illustratedPart } from '../src/game/three/real/car-enamel';

test('the raised fringe curves down and thins before the last visible span', () => {
  for (let slot=0; slot<4; ++slot) {
    const g = (driverStrands(slot).levels[0]!.object as THREE.Mesh).geometry;
    const p = g.getAttribute('position'), lay = g.getAttribute('soraLay'), uv = g.getAttribute('uv');
    const at = (i: number) => new THREE.Vector3().fromBufferAttribute(p,i);
    const widths: number[] = [];
    for (let i=0; i<p.count; i++) {
      const key = lay.getW(i), layer = key-Math.round(key);
      if (key<0 || key>3.5 || layer<.21 || layer>=.32 || uv.getX(i)!==0 || uv.getY(i)!==1) continue;
      const end = at(i+1);
      if (end.z<-.138 || Math.abs(end.x+.3528)>.065) continue;
      // A lock can have a pin-point end and still look like a blade.
      // Sample across the two outer facets a tenth of the way back.
      let j = i;
      while (uv.getY(j)>.9) j-=3;
      const t = (.9-uv.getY(j))/(uv.getY(j+3)-uv.getY(j));
      const left = at(j).lerp(at(j+3),t), right = at(j+2).lerp(at(j+5),t);
      widths.push(left.distanceTo(right));
      while (uv.getY(j)>.75) j-=3;
      assert.equal(lay.getW(j),key);
      assert.ok(at(j+1).y-end.y>.003,'a lifted lock should fall back towards the brow');
    }
    assert.ok(widths.length>=40);
    widths.sort((a,b)=>a-b);
    assert.ok(widths[Math.floor(widths.length/2)]!<.0013);
    assert.ok(widths.at(-1)!<.003);
  }
});

test('the root of a short wisp moves with its parent lock through a turn', () => {
  const shader = { ...THREE.ShaderLib.physical, uniforms:{} } as THREE.WebGLProgramParametersWithUniforms;
  illustratedPart('locks',undefined,1).compile(shader);
  assert.match(shader.vertexShader,/along = soraTravel/);
  for (let slot=0; slot<4; ++slot) {
    const g = (driverStrands(slot).levels[0]!.object as THREE.Mesh).geometry;
    const lay = g.getAttribute('soraLay'), uv = g.getAttribute('uv'), travel = g.getAttribute('soraTravel');
    assert.ok(travel.normalized && travel.array instanceof Uint8Array);
    let attached = 0, full = 0, last = 0;
    for (let i=0; i<lay.count; i+=2) {
      const key = lay.getW(i);
      if (key<3.5 || key>4) continue;
      const t = travel.getX(i);
      assert.equal(t,travel.getX(i+1));
      if (uv.getX(i)===0) {
        if (key===3.75) {
          // The final tufts are anchored in the last third of their
          // support. Resetting travel to zero pulls them off in motion.
          assert.ok(t>2/3 && t<.85);
          attached++;
        } else if (t===0) full++;
      } else assert.ok(t>last);
      if (uv.getX(i)===1) assert.ok(t>.85 && t<=1);
      last=t;
    }
    assert.equal(attached,300);
    assert.ok(full>100);
  }
});
