import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { driverFrame } from '../src/game/three/real/driver-look';
import * as THREE from 'three';
import { driverStrands } from '../src/game/three/real/driver-strands';
import { illustratedPart } from '../src/game/three/real/car-enamel';

test('close drivers have four shared smooth cuts with anchored brows, lashes and loose ends', () => {
  const heads = Array.from({length:8}, (_,i)=>driverStrands(i));
  const close = heads.map(h => (h.levels[0]!.object as THREE.Mesh).geometry);
  assert.equal(new Set(close).size,4);
  for (const geometry of new Set(close)) {
    const p = geometry.getAttribute('position'), lay = geometry.getAttribute('soraLay');
    const uv = geometry.getAttribute('uv');
    const counts = [0,0,0,0];
    assert.ok(geometry.getIndex()!.array instanceof Uint16Array);
    assert.ok(p.count < 24000);
    for (let i=0; i<p.count; i+=2) {
      const kind = lay.getW(i);
      if (kind<4) continue;
      assert.ok(Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i)));
      assert.ok(Math.abs(Math.hypot(lay.getX(i),lay.getY(i),lay.getZ(i))-1)<1e-4);
      assert.equal(lay.getW(i+1),kind);
      const fall = uv.getY(i);
      if (kind<=5) assert.equal(fall,0);
      if (kind===6) assert.ok(fall<0 && fall>-.008);
      if (kind===7) assert.ok(fall>0 && fall<.0013);
      if (uv.getX(i)!==0) continue;
      counts[kind-4]!++;
      if (kind>=6) {
        assert.ok(Math.abs(Math.abs(p.getX(i)+.35277)-.03152)<.0125);
        // At closure, the lash root remains on the portion of the
        // cornea exposed above the lower rim at the centre of the eye.
        if (Math.abs(Math.abs(p.getX(i)+.35277)-.03152)<.005) {
          const y = p.getY(i) + fall - 1.0858;
          assert.ok(y > -.0016 && y < -.00045);
        }
      }
    }
    assert.deepEqual(counts,[559,430,126,58]);
  }
});

test('the two levels use a common seat space and a single visible hair mesh', () => {
  const head = driverStrands(6);
  const camera = new THREE.PerspectiveCamera();
  head.updateMatrixWorld(true);
  const [near,far] = head.levels.map(l => l.object as THREE.Mesh);
  assert.equal(near!.material,far!.material);
  assert.ok(near!.matrixWorld.equals(new THREE.Matrix4()));
  assert.ok(far!.matrixWorld.equals(near!.matrixWorld));
  for (const distance of [.5,10,2,80]) {
    camera.position.copy(head.position).add(new THREE.Vector3(0,0,distance));
    camera.updateMatrixWorld();
    head.update(camera);
    assert.equal(near!.visible,distance<4.2);
    assert.equal(far!.visible,distance>4.2);
  }
});

test('iris, eyelids and individual lashes read the same pose in a blink', () => {
  const pose = new THREE.Vector4(1,0,0,.75);
  for(const name of ['eyes','locks'] as const) {
    const shader = {...THREE.ShaderLib.physical, uniforms:{}} as THREE.WebGLProgramParametersWithUniforms;
    illustratedPart(name,undefined,0,undefined,undefined,pose).compile(shader);
    assert.equal(shader.uniforms.soraLook.value,pose);
    if (name==='eyes') {
      assert.match(shader.fragmentShader,/mix\(low,top,\.14\)/);
      assert.match(shader.fragmentShader,/upper-q.y,q.y-lower/);
    } else {
      assert.match(shader.vertexShader,/driverClosure\(\) \* soraComb.y/);
      assert.match(shader.fragmentShader,/soraFibre.w > 3.5/);
    }
  }
});

test('the authored node scale and pivot apply to both skinned eyelids and separate lashes', () => {
  const buffer = readFileSync('public/assets/models/driver/driver.glb');
  const source = JSON.parse(buffer.toString('utf8',20,20+buffer.readUInt32LE(12)));
  const node = source.nodes.find((n:{name:string})=>n.name==='SeatedDriver');
  assert.ok(node && !node.rotation && !node.matrix);
  assert.equal(new Set(node.scale).size,1);
  const group = new THREE.Group(), rig = new THREE.Group();
  rig.name=node.name;
  rig.position.fromArray(node.translation);
  rig.scale.fromArray(node.scale);
  group.add(rig);
  const frame = driverFrame(group);
  assert.deepEqual(frame.toArray(),[...node.translation,node.scale[0]]);
  for (const part of ['locks','eyes','portrait'] as const) {
    const shader = {...THREE.ShaderLib.physical, uniforms:{}} as THREE.WebGLProgramParametersWithUniforms;
    illustratedPart(part,undefined,0,undefined,undefined,undefined,frame).compile(shader);
    assert.equal(shader.uniforms.soraSeatFrame.value,frame);
    const source = shader.vertexShader;
    const intoSeat = source.indexOf('transformed * soraSeatFrame.w + soraSeatFrame.xyz');
    const lean = source.indexOf('transformed.z += soraSeatFrame.w');
    const turn = source.indexOf('driverTurn(delta)');
    const intoRig = source.indexOf('(transformed - soraSeatFrame.xyz) / soraSeatFrame.w');
    assert.ok(intoSeat>0 && intoSeat<lean && lean<turn && turn<intoRig);
  }
});
