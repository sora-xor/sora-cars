import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { buildStreetTree, natureMaterials } from '../src/game/three/real/nature-trees';

test('maple 112 has a continuous leader and welded primary, secondary and terminal collars with matching bark frames', t => {
  const { bark, leaves } = buildStreetTree('maple',112,0);
  t.after(() => { bark.dispose(); leaves.dispose(); });
  const p = bark.getAttribute('position'), uv = bark.getAttribute('uv'), ix = bark.index!;
  const socket = bark.getAttribute('natureSocket'), radius = bark.getAttribute('natureBarkRadius');
  const byPoint = new Map<string,number>(), ids: number[] = [];
  let rim = 0, shoulder = 0, terminal = 0;
  const openings:number[] = [];
  const rimEdges = new Set<string>();
  const edge = (a:number, b:number) => [Math.min(a,b),Math.max(a,b)].join('/');
  for (let i=0; i<p.count; i++) {
    const key = [p.getX(i),p.getY(i),p.getZ(i)].join('/');
    const other = byPoint.get(key);
    if (other === undefined) byPoint.set(key,i);
    ids.push(other ?? i);
    const a = socket.getZ(i);
    assert.ok(Number.isFinite(socket.getX(i)) && Number.isFinite(socket.getY(i)) && a>=0 && a<=1);
    if (a>0 && a<1) ++shoulder;
    if (a!==1) continue;
    if (!i || socket.getZ(i-1)!==1) {
      let end=i+1;
      while (end<p.count && socket.getZ(end)===1) ++end;
      openings.push(end-i);
      // At a welded opening the child inherits the parent circumference.
      if (end-i===7 && Math.round(Math.PI/Math.acos(radius.getY(i)))===6) ++terminal;
    } else {
      rimEdges.add(edge(ids[i-1]!,ids[i]!));
    }
    ++rim;
    assert.notEqual(other,undefined, 'opened limb is detached from the trunk wall');
    const du = uv.getX(other!)-socket.getX(i);
    assert.ok(Math.abs(du-Math.round(du)) < 1e-5);
    assert.equal(uv.getY(other!),socket.getY(i));
    for (const name of ['normal','color','natureBarkNormal','natureBarkRadius','tangent']) {
      const attr = bark.getAttribute(name);
      for (let c=0; c<attr.itemSize; c++) assert.equal(attr.getComponent(i,c),attr.getComponent(other!,c),name);
    }
  }
  assert.equal(openings.filter(size=>size===9).length,4);
  assert.equal(openings.filter(size=>size===7).length,29);
  assert.equal(terminal,20);
  assert.equal(rim,4*(8+1)+29*(6+1));
  assert.ok(shoulder>0);
  // Close the UV seams before counting incident triangles. Include the
  // whole upper trunk and all the thin openings out towards the tips.
  assert.equal(rimEdges.size,4*8+29*6);
  const edges = new Map<string,{ count:number; winding:number }>();
  for (let i=0; i<ix.count; i+=3) {
    const a=ix.getX(i), b=ix.getX(i+1), c=ix.getX(i+2);
    if ([a,b,c].some(k => socket.getZ(k)===1)) {
      // No triangle next to the shaft may collapse to a single line of
      // bark pixels. This is especially visible on horizontal branches.
      const uv2 = (k:number) => new THREE.Vector2(socket.getX(k),socket.getY(k));
      assert.ok(Math.abs(uv2(b).sub(uv2(a)).cross(uv2(c).sub(uv2(a)))) > 1e-6);
    }
    for (let j=0; j<3; j++) {
      const u=ids[ix.getX(i+j)]!, v=ids[ix.getX(i+(j+1)%3)]!;
      const key = edge(u,v);
      const thick = Math.min(p.getY(u),p.getY(v))>1 && Math.min(radius.getX(u),radius.getX(v))>.09;
      if (!thick && !rimEdges.has(key)) continue;
      const pair = edges.get(key) ?? { count:0, winding:0 };
      ++pair.count;
      pair.winding += u<v ? 1 : -1;
      edges.set(key,pair);
    }
  }
  assert.ok(edges.size>100);
  for (const key of rimEdges) assert.ok(edges.has(key),key);
  for (const [key,pair] of edges) {
    assert.equal(pair.count,2,key);
    assert.equal(pair.winding,0,key);
  }
});

test('thin wood ends in a closed fan at the planted shoot, with one axial lighting normal', t => {
  const { bark, leaves } = buildStreetTree('maple',112,0);
  t.after(() => { bark.dispose(); leaves.dispose(); });
  const p=bark.getAttribute('position'), ix=bark.index!;
  const radius=bark.getAttribute('natureBarkRadius'), n=bark.getAttribute('natureBarkNormal');
  const at=(i:number)=>new THREE.Vector3().fromBufferAttribute(p,i);
  const fans=new Map<string,{axis:THREE.Vector3; sides:number; rim:Set<string>; count:number}>();
  for (let i=0;i<ix.count;i+=3) {
    const a=ix.getX(i), b=ix.getX(i+1), pole=ix.getX(i+2);
    if (radius.getX(pole)!==0) continue;
    const tip=at(pole), key=tip.toArray().join('/');
    const axis=new THREE.Vector3().fromBufferAttribute(n,pole);
    const sides=Math.round(Math.PI/Math.acos(radius.getY(pole)));
    assert.ok(sides===6 || sides===8);
    const fan=fans.get(key) ?? {axis,sides,rim:new Set<string>(),count:0};
    fans.set(key,fan);
    assert.deepEqual(axis,fan.axis);
    assert.ok(axis.lengthSq()>.97);
    assert.ok(at(a).sub(tip).cross(at(b).sub(tip)).dot(axis)>0);
    fan.rim.add(at(a).toArray().join('/'));
    fan.count++;
  }
  assert.ok(fans.size>35);
  for (const {sides,rim,count} of fans.values()) {
    assert.equal(count,sides);
    assert.equal(rim.size,sides);
  }
});

test('collars blend diffuse colour and relief at the closest level only', () => {
  const shader = { ...THREE.ShaderLib.standard, uniforms:{}, defines:{} } as THREE.WebGLProgramParametersWithUniforms;
  natureMaterials('mountain').bark.onBeforeCompile(shader, undefined as never);
  assert.match(shader.fragmentShader,/barkSample\(map,vMapUv,vNatureSocket.xy\)/);
  assert.match(shader.fragmentShader,/barkSample\(normalMap,vNormalMapUv,vNatureSocket.xy\)/);
  for (const species of ['maple','keyaki','oak','pine','sakura','beech','cherry','plane'] as const) {
    for (const level of [0,1,2] as const) {
      const { bark, leaves } = buildStreetTree(species,112,level);
      try {
        assert.equal(bark.hasAttribute('natureSocket'),level===0);
        if (!level) {
          const socket = bark.getAttribute('natureSocket');
          assert.ok(socket.array.some((a,i) => i%3===2 && a===1),species);
        }
      } finally { bark.dispose(); leaves.dispose(); }
    }
  }
});
