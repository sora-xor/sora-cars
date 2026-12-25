import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { driverHair, sweptHair } from '../src/game/three/real/car-driver';
import { driverStrands } from '../src/game/three/real/driver-strands';
import { illustratedPart } from '../src/game/three/real/car-enamel';

test('close locks fill the sides and nape without crossing the eye openings in any cut', () => {
  for (let style=0; style<4; style++) {
    const far = driverHair(style);
    assert.equal(far.geometry.index!.count,588*3);
    const geometry = sweptHair(!!(style & 1),!!(style & 2),true);
    const mesh = new THREE.Mesh(geometry,far.material);
    const lay = geometry.getAttribute('soraLay'), uv = geometry.getAttribute('uv');
    const locks = new Set<number>();
    for (let i=0; i<lay.count; ++i) {
      const key = lay.getW(i);
      assert.ok(key>=0 && key<3.5);
      assert.ok(Math.abs(Math.hypot(lay.getX(i),lay.getY(i),lay.getZ(i))-1)<1e-5);
      if (Number.isInteger(key)) continue;
      assert.ok(key-Math.round(key)>.1 && key-Math.round(key)<.4);
      if (key-Math.round(key)>.21 && !uv.getX(i) && !uv.getY(i)) locks.add(key);
    }
    assert.ok(locks.size>=140);
    for (const side of [-1,1]) {
      for (const dx of [-.012,0,.012]) {
        const eye = new THREE.Vector3(-.3528+side*.03152+dx,1.0858,0);
        const ray = new THREE.Raycaster(eye,new THREE.Vector3(0,0,-1),0,.123);
        assert.equal(ray.intersectObject(mesh).length,0);
      }
      // Probe the temple, sideburn and nape from outside each profile.
      for (const [y,z] of [[1.1,-.135],[1.075,-.151],[1.06,-.16],[1.015,-.263]]) {
        const origin = new THREE.Vector3(-.3528+side*.14,y,z);
        const ray = new THREE.Raycaster(origin,new THREE.Vector3(-side,0,0),0,.1);
        const hits = ray.intersectObject(mesh);
        assert.ok(hits.some(hit=>{
          const key = lay.getW(hit.face!.a);
          return key-Math.round(key)>.21;
        }),
          `Cut ${style}, side ${side} leaves a gap at ${y}, ${z}`);
      }
    }
    geometry.dispose();
  }
});

test('fine tips taper along curved guides on the fringe, both sideburns and the nape', () => {
  for (let slot=0; slot<4; slot++) {
    const lod = driverStrands(slot);
    const mesh = lod.levels[0]!.object as THREE.Mesh;
    const geometry = mesh.geometry;
    const p = geometry.getAttribute('position'), lay = geometry.getAttribute('soraLay');
    const uv = geometry.getAttribute('uv');
    const point = (i:number) => new THREE.Vector3().fromBufferAttribute(p,i);
    let total = 0, fringe = 0;
    const nape = [0,0], temple = [0,0];
    for (let i=0; i<p.count; i++) {
      if (lay.getW(i)!==3.75) continue;
      ++total;
      let width = .00027;
      for (let k=0; k<8; k+=2) {
        const j = i+k;
        assert.equal(lay.getW(j+1),3.75);
        assert.ok(Math.abs(uv.getX(j)-k/6)<1e-6);
        const diameter = point(j).distanceTo(point(j+1));
        assert.ok(diameter>.00004 && diameter<width);
        width = diameter;
        if (Math.abs(p.getX(j)+.3528)<.048 && p.getZ(j)>-.127)
          assert.ok(p.getY(j)>1.093);
      }
      assert.ok(width<.00007);
      const tip = point(i+6), x = tip.x+.3528, side = x<0 ? 0 : 1;
      if (Math.abs(x)<.055 && tip.z>-.14) fringe++;
      if (tip.y<1.035 && Math.abs(x)>.046 && tip.z<-.235) nape[side]++;
      if (tip.y<1.08 && Math.abs(x)>.072 && tip.z>-.19 && tip.z<-.14) temple[side]++;
      i += 7;
    }
    assert.equal(total,300);
    assert.ok(fringe>=45 && Math.min(...nape)>=10 && Math.min(...temple)>=25);
    assert.ok(p.count<24000 && geometry.index!.count<70000);
    assert.equal(mesh.children.length,0);
  }
});

test('loose scalp hairs end in short, fine spans clear of both eye openings', () => {
  for (let slot=0; slot<4; slot++) {
    const mesh = driverStrands(slot).levels[0]!.object as THREE.Mesh;
    const g = mesh.geometry, p = g.getAttribute('position');
    const lay = g.getAttribute('soraLay'), uv = g.getAttribute('uv');
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    const spans: number[] = [];
    for (let i=0; i<p.count; ++i) {
      if (lay.getW(i)<=3.5 || lay.getW(i)>4) continue;
      if (Math.abs(p.getX(i)+.3528)<.051 && p.getZ(i)>-.13)
        assert.ok(p.getY(i)>1.094);
      if (uv.getX(i)!==1 || g.getAttribute('soraRadius').getX(i)>=0) continue;
      // Long straight final segments were visible as dark bars across
      // the brow. Check both the authored hairs and the shorter wisps.
      a.fromBufferAttribute(p,i);
      const diameter = a.distanceTo(b.fromBufferAttribute(p,i+1));
      assert.ok(diameter>.00002 && diameter<.00008);
      spans.push(a.distanceTo(b.fromBufferAttribute(p,i-2)));
    }
    assert.equal(spans.length,559+300);
    spans.sort((a,b)=>a-b);
    assert.ok(spans[Math.floor(spans.length/2)]!<.01);
    assert.ok(spans.at(-1)!<.019);
  }
});

test('the close comb filters the width of projected hairs separately from lock length', () => {
  const shader = {...THREE.ShaderLib.physical, uniforms:{}} as THREE.WebGLProgramParametersWithUniforms;
  illustratedPart('locks').compile(shader);
  assert.match(shader.vertexShader,/soraFibre\.w < 4\.5\) soraComb\.y = sign\(soraRadius\)/);
  assert.match(shader.fragmentShader,/fwidth\(soraComb\.y\)/);
  assert.match(shader.fragmentShader,/fwidth\(vec2\(u,t\)\)/);
});
