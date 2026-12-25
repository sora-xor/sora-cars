import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { NearbyFoliage, HA_BUDGET } from '../src/game/three/real/nature-ha';
import { shoots, SITE } from '../src/game/three/real/ha-shoots';
import { buildStreetTree } from '../src/game/three/real/nature-trees';
import data from '../src/game/three/real/mebae.json';

const layouts = {
  maple:'maple', oak:'alternate', plane:'alternate', cherry:'alternate', beech:'alternate',
  ginkgo:'alternate', keyaki:'zelkova', sakura:'cherry', pine:'pine', sugi:'cedar',
} as const;

test('the two twig meshes share their growing axis and every bud has measurable relief', () => {
  const a = new THREE.Vector3(), b=a.clone(), c=a.clone();
  for (const name of Object.values(layouts)) {
    const close=data[name], standard=data[`${name}Standard` as const];
    assert.deepEqual(close.axis,standard.axis);
    assert.ok(close.i.length>standard.i.length*4);
    for(const form of [close,standard]) {
      const n=form.p.length/3;
      assert.equal(form.u.length,2*n);
      assert.equal(form.c.length,3*n);
      assert.ok(form.u.every((x,i)=>i%2 ? Number.isFinite(x) : x>2.5 && x<3.5));
      assert.ok(form.u.some((x,i)=>i%2 && x<-.1));
      assert.ok(form.p.some((x,i)=>i%3===1 && x>1.02));
      for(let i=0;i<form.i.length;i+=3) {
        const [x,y,z]=form.i.slice(i,i+3);
        assert.ok(Math.min(x,y,z)>=0 && Math.max(x,y,z)<n);
        a.fromArray(form.p,x*3);
        b.fromArray(form.p,y*3).sub(a);
        c.fromArray(form.p,z*3).sub(a);
        assert.ok(b.cross(c).lengthSq()>1.e-22,name+' triangle '+i/3);
      }
    }
  }
});

test('opposite, alternate, spiral and flowering shoots stay attached through the bud transition', t => {
  const near=new NearbyFoliage(), group=new THREE.Group(), material=new THREE.MeshBasicMaterial();
  t.after(()=>{near.dispose();material.dispose();});
  for (const species of Object.keys(layouts) as (keyof typeof layouts)[]) {
    const {leaves,bark}=buildStreetTree(species,112,0);
    const template=shoots.get(leaves)!;
    // A single actual site isolates its sockets from neighbouring sprays.
    const sites=template.sites.slice(0,SITE);
    const axis=data[layouts[species]].axis;
    shoots.set(leaves,{species,sites});
    const tree=new THREE.InstancedMesh(leaves,material,1);
    const frame=new THREE.Matrix4().makeRotationY(.37).scale(new THREE.Vector3(1.21,1.04,.84)).setPosition(21,.15,7.2);
    tree.setMatrixAt(0,frame);
    group.add(tree);
    function inspect(distance:number) {
      const eye=new THREE.Vector3().fromArray(sites,3).applyMatrix4(frame);
      eye.z+=distance;
      near.update(eye,group);
      const positions: THREE.Vector3[]=[],nodes:THREE.Vector3[]=[];
      const matrix=new THREE.Matrix4();
      const meshes=near.group.children.filter(m=>m.visible) as THREE.InstancedMesh[];
      for (const m of meshes) {
        if (m.name==='Ha / wood'||m.name.startsWith('Ha / bloom')) continue;
        const terminal=m.name.startsWith('Ha / wood / ')&&!m.name.endsWith('pedicel');
        if(terminal)assert.equal(m.name.endsWith(' / close'),distance<.5,species);
        for(let i=0;i<m.count;i++){
          m.getMatrixAt(i,matrix);
          if (terminal) {
            for(let j=0;j<axis.length;j+=3)nodes.push(new THREE.Vector3().fromArray(axis,j).applyMatrix4(matrix));
          } else positions.push(new THREE.Vector3().setFromMatrixPosition(matrix));
        }
      }
      const pairs=species==='maple'||species==='pine'?2:1;
      assert.ok(nodes.length);
      assert.equal(positions.length,nodes.length*pairs);
      for(const n of nodes)assert.equal(positions.filter(v=>v.distanceTo(n)<.00001).length,pairs,species);
      assert.ok(near.triangles<=HA_BUDGET);
      return positions.map(v=>v.toArray().join('/')).sort();
    }
    assert.deepEqual(inspect(.01),inspect(1.55));
    group.clear();tree.dispose();leaves.dispose();bark.dispose();
  }
});

test('the outer flowering branches meet both measured sockets as a rotated crown approaches', t => {
  const near=new NearbyFoliage();
  const {leaves,bark}=buildStreetTree('sakura',112,0);
  const mat=new THREE.MeshBasicMaterial();
  const tree=new THREE.InstancedMesh(leaves,mat,1);
  const group=new THREE.Group().add(tree);
  t.after(()=>{near.dispose();tree.dispose();mat.dispose();leaves.dispose();bark.dispose();});
  const frame=new THREE.Matrix4().makeRotationY(.75).scale(new THREE.Vector3(1.02,.84,.96)).setPosition(584,.88,-841);
  tree.setMatrixAt(0,frame);
  const {sites}=shoots.get(leaves)!;
  const span=new THREE.Matrix4();
  const wood=near.group.getObjectByName('Ha / wood / carrier') as THREE.InstancedMesh;
  const base=new THREE.Vector3(), end=new THREE.Vector3();
  const pairs: [THREE.Vector3,THREE.Vector3][]=[];
  for(let i=0;i<sites.length;i+=SITE) {
    pairs.push([base.clone().fromArray(sites,i).applyMatrix4(frame),
                end.clone().fromArray(sites,i+3).applyMatrix4(frame)]);
  }
  const front=pairs.reduce((a,b)=>a[1].z>b[1].z?a:b)[1];
  let checked=0;
  for(const d of [0,.7,1.3,2.7,3.8,4.5]) {
    near.update(front.clone().add(new THREE.Vector3(0,0,d)),group);
    assert.ok(near.triangles<=HA_BUDGET);
    assert.equal(wood.visible,wood.count>0);
    if(d===4.5)assert.equal(wood.count,0);
    for(let i=0;i<wood.count;i++) {
      wood.getMatrixAt(i,span);
      base.setFromMatrixPosition(span);
      end.set(0,1,0).applyMatrix4(span);
      assert.ok(pairs.some(([a,b])=>a.distanceTo(base)<.0003 && b.distanceTo(end)<.0003));
      checked++;
    }
  }
  assert.ok(checked>20);
});

test('the growing tips use measured normals and all side-bud basal cuts lie inside their stems', t => {
  const near=new NearbyFoliage();
  t.after(()=>near.dispose());
  const mesh=near.group.getObjectByName('Ha / wood') as THREE.InstancedMesh;
  const normal=mesh.geometry.getAttribute('normal');
  assert.equal(normal.normalized,true);
  assert.ok(normal.array instanceof Int16Array);
  assert.deepEqual([...normal.array],data.spur.n);
  for (const form of Object.values(data)) {
    if (!('n' in form)) continue;
    assert.equal(form.n.length,form.p.length);
    for(let i=0;i<form.n.length;i+=3) {
      assert.ok(Math.abs(Math.hypot(form.n[i],form.n[i+1],form.n[i+2])/32767-1)<.00003);
    }
  }
  for(const name of ['maple','alternate','zelkova','cherry'] as const) {
    const {p,u,axis}=data[name];
    let lateral=0;
    for(let j=0;j<p.length/3;j++) {
      if (u[2*j+1]!==-.1 || p[3*j+1]>.98) continue;
      let distance=Infinity;
      for(let i=0;i<axis.length;i+=3) {
        if (Math.abs(p[3*j+1]+.012-axis[i+1])<.00001)
          distance=Math.min(distance,Math.hypot(p[3*j]-axis[i],p[3*j+2]-axis[i+2]));
      }
      assert.ok(distance<.55,name+' exposed basal cut');
      lateral++;
    }
    assert.ok(lateral>=(name==='maple'?4:2)*15,name+' side buds');
  }
});

test('closed bud scales have one forward and one return edge at every seam', () => {
  for (const [name,form] of Object.entries(data)) {
    const edges=new Map<number,number>();
    const n=form.p.length/3;
    for (let j=0;j<form.i.length;j+=3) {
      for (let k=0;k<3;k++) {
        const a=form.i[j+k]!, b=form.i[j+(k+1)%3]!;
        const key=Math.min(a,b)*n+Math.max(a,b), side=a<b ? 1 : 2;
        const seen=edges.get(key)??0;
        assert.equal(seen&side,0,name+' duplicated edge '+a+' to '+b);
        edges.set(key,seen|side);
      }
    }
    assert.ok([...edges.values()].every(edge=>edge===3),name);
  }
});
