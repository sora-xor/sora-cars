import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { NearbyFoliage, HA_BUDGET } from '../src/game/three/real/nature-ha';
import { shoots, SITE } from '../src/game/three/real/ha-shoots';
import { buildStreetTree } from '../src/game/three/real/nature-trees';
import { casterKind } from '../src/game/three/real/light-casters';
import standard from '../src/game/three/real/ha.json';
import fine from '../src/game/three/real/konoha.json';
import petals from '../src/game/three/real/hana.json';

const kinds = ['maple','beech','keyaki','plane','cherry','ginkgo','oak','sugi','pine','sakura'] as const;
const active = (near: NearbyFoliage) => near.group.children.filter(m=>m.visible) as THREE.InstancedMesh[];
const macro = (m: THREE.InstancedMesh) => m.name.endsWith(' / macro');

test('the finer geometry has complete, nondegenerate triangles, pigment and vein coordinates', () => {
  assert.deepEqual(Object.keys(fine).sort(),Object.keys(standard).sort());
  const v = () => new THREE.Vector3();
  const a=v(), b=v(), c=v();
  for (const [kind, form] of Object.entries({...fine,...petals})) {
    const n = form.p.length/3;
    assert.equal(form.c.length,n*3);
    assert.equal(form.u.length,n*2);
    assert.equal(form.i.length%3,0);
    assert.ok(form.p.every(Number.isFinite) && form.c.every(Number.isFinite) && form.u.every(Number.isFinite));
    if (kind!=='bloom') assert.ok(form.i.length>standard[kind as keyof typeof fine].i.length);
    for (let i=0;i<form.i.length;i+=3) {
      const p=form.i[i]!, q=form.i[i+1]!, r=form.i[i+2]!;
      assert.ok(p>=0 && q>=0 && r>=0 && p<n && q<n && r<n);
      a.fromArray(form.p,p*3);
      b.fromArray(form.p,q*3).sub(a);
      c.fromArray(form.p,r*3).sub(a);
      assert.ok(b.cross(c).lengthSq()>1.e-23,kind+' triangle '+i/3);
    }
  }
  const corolla = petals.bloom.u.filter((_,i)=>i%2===1 && petals.bloom.u[i]!>=0);
  assert.equal(corolla.length,5*13*13);
  assert.equal(corolla.filter(t=>t===1).length,5*13);
});

test('the macro layer replaces existing instances once, stays within the shared limit, and relinquishes its budget', t => {
  const near=new NearbyFoliage(), mat=new THREE.MeshBasicMaterial();
  t.after(()=>{mat.dispose();near.dispose();});
  const top=new THREE.Vector3(), model=new THREE.Matrix4();
  const camera=new THREE.PerspectiveCamera(38,1,.01,150);
  const view = (group:THREE.Group,d:number) => {
    camera.position.copy(top);
    camera.position.z+=d;
    camera.lookAt(top); camera.updateMatrixWorld(true);
    near.update(camera.position,group,undefined,undefined,camera);
  };
  for (const kind of kinds) {
    const {bark,leaves} = buildStreetTree(kind,112,0);
    const instanced=new THREE.InstancedMesh(leaves,mat,1);
    const group=new THREE.Group();
    group.add(instanced);
    const sites=shoots.get(leaves)!.sites;
    let outer=0;
    for(let i=SITE;i<sites.length;i+=SITE) if(sites[i+5]!>sites[outer+5]!)outer=i;
    top.fromArray(sites,outer+3);
    view(group,.22);
    const first=active(near).filter(macro);
    assert.ok(first.some(m=>m.name==='Ha / '+(kind==='sakura'?'bloom':kind)+' / macro'),kind);
    const allocated=near.triangles;
    assert.ok(allocated>0 && allocated<=HA_BUDGET);
    const seen=new Set<string>();
    let total=0;
    for (const m of active(near)) {
      assert.ok(m.customDepthMaterial && m.castShadow && m.receiveShadow);
      assert.equal(casterKind(m,new Set()),'moving');
      const count=m.geometry.index!.count/3;
      total+=count*m.count;
      assert.ok(m.count>0 && m.count<=m.instanceMatrix.count);
      for (let i=0;i<m.count;i++) {
        m.getMatrixAt(i,model);
        assert.ok(model.determinant()>0);
        if(m.name==='Ha / wood')continue;
        const key=model.elements.join('/');
        assert.ok(!seen.has(key),kind+' blade drawn twice');
        seen.add(key);
      }
    }
    assert.equal(total,allocated);
    const highest=first[0]!, packet=highest.instanceMatrix.array.slice(0,highest.count*16);
    view(group,1.93);
    assert.ok(active(near).every(m=>!macro(m)),kind);
    view(group,.22);
    assert.equal(near.triangles,allocated);
    assert.deepEqual(highest.instanceMatrix.array.slice(0,highest.count*16),packet);
    view(group,5);
    assert.equal(active(near).length,0);
    assert.equal(near.triangles,0);
    group.clear();instanced.dispose();bark.dispose();leaves.dispose();
  }
});

test('turning the camera reallocates fine leaves without changing the set of blade and needle transforms', t => {
  const near=new NearbyFoliage(), mat=new THREE.MeshBasicMaterial();
  const {bark,leaves}=buildStreetTree('maple',112,0);
  const mesh=new THREE.InstancedMesh(leaves,mat,1);
  t.after(()=>{mesh.dispose();leaves.dispose();bark.dispose();near.dispose();mat.dispose();});
  const group=new THREE.Group(); group.add(mesh);
  const camera=new THREE.PerspectiveCamera(48,1,.005,180);
  camera.position.fromArray(shoots.get(leaves)!.sites,3);
  const pose=(yaw:number)=>{
    camera.rotation.y=yaw;camera.updateMatrixWorld(true);
    near.update(camera.position,group,undefined,undefined,camera);
    const keys:string[]=[], picked:string[]=[];
    for(const m of active(near)) {
      if(m.name==='Ha / wood')continue;
      const motion=m.geometry.getAttribute('haMotion');
      for(let i=0;i<m.count;i++){
        const key=[...m.instanceMatrix.array.slice(i*16,i*16+16),...m.instanceColor!.array.slice(i*3,i*3+3),
          ...motion.array.slice(i*4,i*4+4)].join('/');
        keys.push(key);if(macro(m)) picked.push(key);
      }
    }
    return {keys:keys.sort(),picked:picked.sort()};
  };
  const a=pose(0),b=pose(Math.PI);
  assert.equal(a.keys.length,b.keys.length);
  assert.ok(a.keys.every((k,i)=>k===b.keys[i]),'variant, matrix, phase or pigment changed with camera direction');
  assert.ok(a.picked.some((k,i)=>k!==b.picked[i]),'macro selection ignored the camera');
});
