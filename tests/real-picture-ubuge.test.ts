import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { driverStrands } from '../src/game/three/real/driver-strands';
import { driverLids } from '../src/game/three/real/driver-lids';
import { illustratedPart } from '../src/game/three/real/car-enamel';
import { realThinWire } from '../src/game/three/real/thin-wires';
import fit from '../src/game/three/real/ubuge.generated.json';
import guides from '../src/game/three/real/manazashi.generated.json';

test('curved brows keep both Blender endpoints without hard corners in the shaft', () => {
  const hair = (driverStrands(0).levels[0]!.object as THREE.Mesh).geometry;
  const p = hair.getAttribute('position'), uv = hair.getAttribute('uv');
  const group = hair.getAttribute('soraLay'), brows = guides.filter(row => row[0]===5);
  const centre = (i:number) => new THREE.Vector3().fromBufferAttribute(p,i)
    .lerp(new THREE.Vector3().fromBufferAttribute(p,i+1),.5);
  let index = 0;
  for (let i=0;i<p.count;i+=2) {
    if (group.getW(i)!==5) continue;
    const t = uv.getX(i);
    if (t===0 || t===1) {
      const row = brows[index]!, k = t===0 ? 3 : row.length-3;
      const anchor = new THREE.Vector3().fromArray(row,k).multiplyScalar(.00001);
      anchor.add(new THREE.Vector3(-.3528,1.0858,0));
      assert.ok(centre(i).distanceTo(anchor)<.0000002);
      if (t===1) index++;
    } else {
      const prev = centre(i).sub(centre(i-2)), next = centre(i+2).sub(centre(i));
      assert.ok(prev.angleTo(next)<THREE.MathUtils.degToRad(21));
    }
  }
  assert.equal(index,430);
});

test('each lash pivots around one root and rides the Suiren margin through a blink', () => {
  const hair=(driverStrands(0).levels[0]!.object as THREE.Mesh).geometry;
  const lid=(driverLids().levels[0]!.object as THREE.Mesh).geometry;
  const surface=lid.getAttribute('position'), delta=lid.getAttribute('soraLay');
  const position=hair.getAttribute('position'), group=hair.getAttribute('soraLay');
  const uv=hair.getAttribute('uv'), motion=hair.getAttribute('soraLash');
  assert.equal(motion.count,position.count);
  assert.ok(motion.array instanceof Int16Array);
  const centre=(j:number)=>new THREE.Vector3().fromBufferAttribute(position,j)
    .lerp(new THREE.Vector3().fromBufferAttribute(position,j+1),.5);
  const counts=[0,0,0,0];
  let index=0;
  for (let i=0;i<position.count;i+=2) {
    const kind=group.getW(i);
    if (kind<6) {
      assert.equal(Math.abs(motion.getX(i))+Math.abs(motion.getY(i))+Math.abs(motion.getZ(i))+Math.abs(motion.getW(i)),0);
      continue;
    }
    const row=fit.lashes[index++]!;
    const root=centre(i);
    const side=root.x<-.35277 ? 0 : 1;
    const strip=side*2+kind-6;
    counts[strip]!++;
    const col=(Math.abs(root.x+.35277)*1000-31.52+10.12)*64/22.32;
    const start=(strip*65+Math.floor(col))*9;
    assert.equal(row[0],kind);
    assert.equal(uv.getX(i),0);
    for (const t of [0,.125,.25,.5,.75,.875,1]) {
      const y=(j:number)=>surface.getY(j)+t*delta.getX(j);
      const edge=THREE.MathUtils.lerp(y(start),y(start+9),col%1);
      const dy=uv.getY(i)*t;
      const offset=(kind===6 ? 1 : -1)*(root.y+dy-edge)*1000;
      assert.ok(offset>.23 && offset<.44, 'the ciliary margin keeps its thickness');
    }
    for (let point=0;point<5;point++) {
      const j=i+point*2;
      assert.equal(uv.getX(j),point/4);
      assert.equal(uv.getY(j),uv.getY(i));
      const v=centre(j).sub(root);
      assert.ok(Math.abs(motion.getX(j)-v.y*1e6)<.25);
      assert.ok(Math.abs(motion.getY(j)-v.z*1e6)<.25);
      assert.equal(motion.getZ(j),row[4]);
      assert.equal(motion.getW(j),row[5]);
      assert.ok(Math.abs(v.x*1e6-(row[6+3*point]!-row[6]!))<.15);
    }
    i+=8;
  }
  assert.deepEqual(counts,[63,29,63,29]);
  assert.equal(index,fit.lashes.length);
});

test('lash animation and per-pixel widths share the close hair draw without affecting the skin pass', () => {
  const compile=(part:'locks'|'portrait')=>{
    const shader={...THREE.ShaderLib.physical,uniforms:{}} as THREE.WebGLProgramParametersWithUniforms;
    illustratedPart(part).compile(shader);
    return shader;
  };
  const hair=compile('locks'), skin=compile('portrait');
  assert.equal(hair.uniforms.soraHairHeight,realThinWire.height);
  assert.equal(skin.uniforms.soraHairHeight,undefined);
  assert.equal(hair.vertexShader,skin.vertexShader);
  assert.equal(hair.defines?.SORA_GROOM,1);
  assert.equal(skin.defines?.SORA_GROOM,undefined);
  assert.match(hair.vertexShader,/#ifdef SORA_GROOM\s+uniform float soraHairHeight;\s+attribute vec4 soraLash;\s+#endif/);
  assert.ok(hair.vertexShader.indexOf('turn*lash.xy')<hair.vertexShader.indexOf('tiltHead(transformed-neck)'));
});
