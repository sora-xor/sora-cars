import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { haShell, shoots, SITE } from '../src/game/three/real/ha-shoots';
import { HA_BUDGET, NearbyFoliage } from '../src/game/three/real/nature-ha';
import { buildStreetTree, natureMaterials, type TreeKind } from '../src/game/three/real/nature-trees';
import { Wakaba, WAKABA_BUDGET, wakabaReserve } from '../src/game/three/real/nature-wakaba';
import forms from '../src/game/three/real/wakaba.json';

const species = Object.keys(forms) as TreeKind[];
const spray = (g: THREE.Group, kind: TreeKind) => g.getObjectByName('Ha / spray / '+kind) as THREE.InstancedMesh;
function compile(mat: THREE.Material, lib: 'standard' | 'depth') {
  const shader = { ...THREE.ShaderLib[lib], uniforms: {}, defines: {} } as THREE.WebGLProgramParametersWithUniforms;
  mat.onBeforeCompile(shader, undefined as never);
  return shader;
}

test('each Blender spray has consistently wound faces and a five-sided cut for attachment', () => {
  assert.equal(species.length,10);
  for(const kind of species) {
    const {i,p,c,u,blades,flowers}=forms[kind];
    assert.ok(blades>=10 || (kind==='sakura' && flowers===7));
    assert.equal(c.length,p.length);
    assert.equal(u.length*3,p.length*2);
    assert.ok(c.every(Number.isFinite) && u.every(Number.isFinite));
    assert.equal(p.filter((y,j)=>j%3===1 && y<-.15).length,5);
    const seen=new Set<number>();
    const [a,b,d]=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()];
    for(let t=0;t<i.length;t+=3) {
      a.fromArray(p,3*i[t]);
      b.fromArray(p,3*i[t+1]);
      d.fromArray(p,3*i[t+2]);
      assert.ok(b.sub(a).cross(d.sub(a)).lengthSq()>1e-15,kind);
      for(let j=0;j<3;j++) {
        const edge=i[t+j]*p.length+i[t+(j+1)%3];
        assert.ok(!seen.has(edge),kind);
        seen.add(edge);
      }
    }
  }
});

test('all branchlets stretch to the true parent even in a transformed city chunk, in both passes', t => {
  const group=new THREE.Group(), layer=new Wakaba(group);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('color',new THREE.Float32BufferAttribute([.34,.47,.15],3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute([.13,.48],2));
  t.after(()=>{geometry.dispose();layer.dispose();});
  const frame=new THREE.Matrix4().makeRotationY(.62).scale(new THREE.Vector3(1.18,.92,.84)).setPosition(3144,-12,2450);
  const sites=new Float32Array([1.2,5.3,-1.7,1.5,5.4,-2.1,0]);
  const parent=new THREE.Vector3().fromArray(sites).applyMatrix4(frame);
  const choices=species.map(species=>({tree:{species,geometry,sites,frame,tint:new THREE.Color(),shift:0},start:0,d2:4}));
  const used=layer.fill(choices,1.5,WAKABA_BUDGET);
  assert.equal(used,species.reduce((n,k)=>n+forms[k].i.length/3,0));
  assert.equal(haShell.value,4.5);
  for(const k of species) {
    const mesh=spray(group,k), matrix=new THREE.Matrix4();
    assert.equal(mesh.count,1);
    assert.ok(mesh.visible && mesh.castShadow && mesh.receiveShadow);
    mesh.getMatrixAt(0,matrix);
    const reach=mesh.geometry.getAttribute('wakabaRoot').getX(0);
    const root=new THREE.Vector3(0,-reach,0).applyMatrix4(matrix);
    assert.ok(root.distanceTo(parent)<.0005,k);
  }
  const mesh=spray(group,'maple');
  for(const shader of [compile(mesh.material as THREE.Material,'standard'),compile(mesh.customDepthMaterial!,'depth')]) {
    assert.match(shader.vertexShader,/transformed.y = -wakabaRoot.x;[\s\S]*transformed = haBreeze/);
    assert.match(shader.vertexShader,/if \(p.y > 0.\)/);
  }
  assert.equal(layer.fill(choices,1.5,0),0);
  assert.ok(group.children.every(m=>!m.visible));
  assert.equal(haShell.value,0);
  assert.equal(wakabaReserve(0),WAKABA_BUDGET);
  assert.equal(wakabaReserve(4.26**2),0);
  assert.equal(wakabaReserve(Infinity),0);
});

test('the extra sprays share the near budget and leave the cedar spindle intact', t => {
  const near=new NearbyFoliage(), material=new THREE.MeshBasicMaterial();
  t.after(()=>{near.dispose();material.dispose();});
  for(const kind of species) {
    const {bark,leaves}=buildStreetTree(kind,112,0);
    const {sites}=shoots.get(leaves)!;
    const mesh=new THREE.InstancedMesh(leaves,material,1);
    mesh.setMatrixAt(0,new THREE.Matrix4());
    if(kind==='sugi') {
      const site=leaves.getAttribute('haSite'), index=leaves.index!;
      assert.ok(Array.from({length:site.count},(_,i)=>site.getW(i)).some(w=>Math.abs(w+.38)<.001));
      assert.ok(leaves.userData.coreFrom>0 && leaves.userData.coreFrom<index.count);
      for(let i=leaves.userData.coreFrom;i<index.count;i++)assert.equal(site.getW(index.getX(i)),0);
    }
    let end=3;
    for(let i=3;i<sites.length;i+=SITE)if(sites[i+2]>sites[end+2])end=i;
    const tree=new THREE.Group().add(mesh);
    const tip=new THREE.Vector3().fromArray(sites,end);
    const eye=tip.clone();
    near.update(eye,tree);
    const batch=spray(near.group,kind);
    assert.ok(batch.count>0 && batch.visible,kind);
    assert.ok(batch.count*batch.geometry.index!.count/3<=WAKABA_BUDGET);
    assert.ok(near.triangles<=HA_BUDGET);
    eye.z+=4.32;
    near.update(eye,tree);
    assert.equal(batch.count,0);
    assert.equal(haShell.value,0);
    mesh.dispose();leaves.dispose();bark.dispose();
  }
  const m=natureMaterials('conifer');
  for (const shader of [compile(m.foliage,'standard'),compile(m.depth,'depth')]) {
    assert.equal(shader.uniforms.haShell,haShell);
    assert.match(shader.vertexShader,/haShell > .001/);
  }
});

test('the fading blossom cards use the same physical flower range for colour and shadow', () => {
  const flowers=natureMaterials('blossom');
  const street=natureMaterials('street');
  for(const [materials,blossom] of [[flowers,true],[street,false]] as const) {
    for(const pass of [compile(materials.foliage,'standard'),compile(materials.depth,'depth')]) {
      assert.equal('NATURE_PETALS' in pass.defines!,blossom);
      assert.equal(pass.uniforms.haShell,haShell);
      assert.match(pass.vertexShader,/#ifdef NATURE_PETALS[\s\S]*min\(haShell, 2\.95\)[\s\S]*\.72 \* twigBand, twigBand, d/);
    }
  }
});
