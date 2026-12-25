import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { NearbyFoliage, HA_BUDGET } from '../src/game/three/real/nature-ha';
import { shoots, haEye, SITE } from '../src/game/three/real/ha-shoots';
import { casterKind } from '../src/game/three/real/light-casters';
import { buildStreetTree, natureMaterials, realFloraTrees, realForestTemplates } from '../src/game/three/real/nature-trees';

const all = ['maple','beech','keyaki','plane','cherry','ginkgo','oak','sugi','pine','sakura'] as const;
const at = (a: Float32Array, i: number) => new THREE.Vector3().fromArray(a, i);
const active = (near: NearbyFoliage) => near.group.children.filter(m=>m.visible) as THREE.InstancedMesh[];

function measure(near: NearbyFoliage) {
  let total = 0;
  for (const m of active(near)) {
    assert.ok(m.count && m.count<=m.instanceMatrix.count);
    assert.ok(m.customDepthMaterial && m.castShadow && m.receiveShadow);
    assert.equal(casterKind(m,new Set()),'moving');
    const g = m.geometry;
    total += m.count * g.index!.count / 3;
    assert.ok(g.getAttribute('normal').array.every(Number.isFinite));
    const matrix = new THREE.Matrix4();
    for (let i=0; i<m.count; i++) {
      m.getMatrixAt(i,matrix);
      assert.ok(matrix.determinant()>0, m.name);
    }
    for (const a of [m.instanceMatrix, m.instanceColor!, g.getAttribute('haMotion') as THREE.InstancedBufferAttribute]) {
      assert.deepEqual(a.updateRanges,[{start:0,count:a.itemSize*m.count}]);
      assert.ok(a.array.subarray(0,a.itemSize*m.count).every(Number.isFinite));
    }
  }
  assert.ok(total>0 && total<=HA_BUDGET);
  assert.equal(near.triangles,total);
}

test('all ten near crowns carry blade sockets, scaled and rotated with their parent, with no extra distant draws', t => {
  const near = new NearbyFoliage();
  const mat = new THREE.MeshBasicMaterial();
  t.after(()=>{near.dispose();mat.dispose();});
  for (const kind of all) {
    const {bark,leaves} = buildStreetTree(kind,112,0);
    const template = shoots.get(leaves)!;
    assert.equal(template.species,kind);
    const data = template.sites, attr = leaves.getAttribute('haSite');
    assert.equal(data.length % SITE,0);
    assert.ok(data.length>0 && data.every(Number.isFinite));
    for (let i=0; i<data.length; i+=SITE) {
      const v = data[i+6]!;
      assert.ok(attr.getW(v)<0);
      const anchor = new THREE.Vector3().fromBufferAttribute(attr,v).multiplyScalar(32);
      assert.ok(anchor.distanceTo(at(data,i+3))<.001);
    }
    const mesh = new THREE.InstancedMesh(leaves,mat,1);
    const matrix = new THREE.Matrix4().makeRotationY(.69).scale(new THREE.Vector3(.89,1.28,.91)).setPosition(2,1,-3);
    mesh.setMatrixAt(0,matrix);
    const chunk = new THREE.Group(), city = new THREE.Group();
    city.add(chunk); chunk.add(mesh);
    chunk.position.set(3201,-13,-1047); chunk.rotation.y=-.31;
    city.updateMatrixWorld(true);
    const world = matrix.clone().premultiply(mesh.matrixWorld);
    const eye = at(data,3).applyMatrix4(world);
    near.update(eye,undefined,undefined,city);
    measure(near);
    const names = active(near).map(m=>m.name);
    assert.ok(names.includes('Ha / '+(kind==='sakura'?'cherry':kind)));
    if (kind==='sakura') assert.ok(names.includes('Ha / bloom'));
    const stem = active(near).find(m=>m.name==='Ha / wood')!;
    stem.getMatrixAt(0,matrix);
    assert.ok(new THREE.Vector3().setFromMatrixPosition(matrix).distanceTo(at(data,0).applyMatrix4(world))<.0005,kind);
    const saved = stem.instanceMatrix.array.slice(0,stem.count*16);
    chunk.visible=false;
    near.update(eye,undefined,undefined,city);
    assert.equal(haEye.value.w,0);
    assert.equal(active(near).length,0);
    chunk.visible=true;
    near.update(eye,undefined,undefined,city);
    assert.deepEqual(stem.instanceMatrix.array.slice(0,stem.count*16),saved);
    near.update(eye.clone().addScalar(70),undefined,undefined,city);
    assert.equal(near.triangles,0);
    mesh.dispose(); bark.dispose(); leaves.dispose();
    for (const level of [1,2] as const) {
      const distant = buildStreetTree(kind,112,level);
      assert.ok(!shoots.has(distant.leaves) && !distant.leaves.hasAttribute('haSite'));
      distant.bark.dispose(); distant.leaves.dispose();
    }
  }
});

test('forest templates and avenue blossoms participate without duplicating shadow trees', t => {
  const near = new NearbyFoliage();
  const trees = realForestTemplates();
  t.after(()=>{near.dispose();for(const tree of trees){tree.bark.dispose();tree.leaves.dispose();}});
  for (let i=0;i<trees.length;++i) {
    const {leaves,materials}=trees[i]!;
    assert.equal(shoots.has(leaves),i%3===0);
    if(i%3) continue;
    const forest=new THREE.Group();
    const mesh=new THREE.InstancedMesh(leaves,materials.foliage,1);
    forest.add(mesh);
    const eye=at(shoots.get(leaves)!.sites,3);
    near.update(eye,undefined,forest);
    measure(near);
    mesh.name='Shadow instances: Crown';
    near.update(eye,forest);
    assert.equal(near.triangles,0);
    mesh.dispose();
  }
  const avenue = realFloraTrees([{species:'sakura',variant:42,colour:new THREE.Color(),matrix:new THREE.Matrix4()}],0,true);
  const crown=avenue.find(m=>shoots.has(m.geometry))!;
  const road=new THREE.Group();
  road.add(...avenue);
  near.update(at(shoots.get(crown.geometry)!.sites,3),road);
  assert.ok(active(near).some(m=>m.name==='Ha / bloom'));
  measure(near);
  for(const mesh of avenue)mesh.dispose();
});

test('recurring camera and breeze uniforms drive the same colour and shadow silhouettes', t => {
  const near = new NearbyFoliage();
  t.after(()=>near.dispose());
  const compile = (mat: THREE.Material, lib: 'standard' | 'depth') => {
    const shader = { ...THREE.ShaderLib[lib], uniforms: {}, defines: {} } as THREE.WebGLProgramParametersWithUniforms;
    mat.onBeforeCompile(shader, undefined as never);
    return shader;
  };
  const mat=natureMaterials('conifer');
  for (const shader of [compile(mat.foliage,'standard'),compile(mat.depth,'depth')]) {
    assert.equal(shader.uniforms.haEye,haEye);
    assert.match(shader.vertexShader,/transformed = mix\(transformed, site, haShare\)/);
  }
  const blade=near.group.children[0] as THREE.InstancedMesh;
  for (const shader of [compile(blade.material as THREE.Material,'standard'),compile(blade.customDepthMaterial!,'depth')]) {
    assert.match(shader.vertexShader,/transformed = haBreeze\(transformed, uv\)/);
    assert.ok(shader.vertexShader.includes('#include <project_vertex>'));
  }
});
