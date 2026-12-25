import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { inflateSync } from 'node:zlib';
import * as THREE from 'three';
import { buildStreetTree, natureMaterials } from '../src/game/three/real/nature-trees';
import { bindBoughs, boughLayer } from '../src/game/three/real/nature-edaha';

test('all sixteen boughs have open borders and coverage-weighted pigment and light', () => {
  // The Blender writer uses one unfiltered RGB block, bottom row first in UV space.
  const png = readFileSync(new URL('../public/assets/r37/nature/edaha.png', import.meta.url));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20), png[24], png[25]], [1024,1024,8,2]);
  assert.equal(png.toString('ascii',37,41), 'IDAT');
  const data = inflateSync(png.subarray(41,41+png.readUInt32BE(33)));
  const stride = 3*1024+1, variants = new Set<number>();
  assert.equal(data.length, stride*1024);
  for (let tile=0;tile<16;tile++) {
    const x = tile%4*256, y = (3-Math.floor(tile/4))*256;
    let sum = 0, fractional = 0, woody = 0, leaf = 0;
    for (let j=0;j<256;j++) {
      const start = (j+y)*stride;
      assert.equal(data[start], 0);
      for (let i=0;i<256;i++) {
        const k = start+1+3*(i+x), cover = data[k]!, tissue = data[k+2]!;
        assert.ok(data[k+1]!<=cover && tissue<=cover);
        if (!cover) continue;
        assert.ok(i>=8 && i<248 && j>=8 && j<248,'bleed on tile '+tile);
        if (cover<255) fractional++;
        if (tissue<.2*cover) woody++;
        if (tissue>.4*cover) leaf++;
        sum+=cover;
      }
    }
    variants.add(sum);
    const ratio=sum/(255*256*256);
    assert.ok(ratio>.06 && ratio<.45 && fractional>500 && woody>0 && leaf>500,'tile '+tile);
  }
  assert.equal(variants.size,16);
});

test('bough colour and shadow use one linear atlas and fall back together until it loads', () => {
  const compile = (mat: THREE.Material, lib: 'standard' | 'depth') => {
    const shader = { ...THREE.ShaderLib[lib], uniforms: {}, defines: {} } as THREE.WebGLProgramParametersWithUniforms;
    mat.onBeforeCompile(shader, undefined as never);
    return shader;
  };
  const atlases = new Set<THREE.Texture>();
  for (const kind of ['street','mountain','conifer','blossom','ground'] as const) {
    const mats = natureMaterials(kind);
    for (const [shader,colour] of [[compile(mats.foliage,'standard'),true],[compile(mats.depth,'depth'),false]] as const) {
      if (kind==='ground') {
        assert.ok(!shader.uniforms.edahaAtlas && !shader.vertexShader.includes('vEdaha'));
        continue;
      }
      const atlas = shader.uniforms.edahaAtlas!.value as THREE.Texture;
      assert.equal(atlas.colorSpace, THREE.NoColorSpace);
      atlases.add(atlas);
      assert.ok(shader.vertexShader.includes('vEdaha = vec2'));
      assert.ok(shader.fragmentShader.includes(boughLayer(kind,colour)));
      assert.equal(shader.uniforms.edahaReady!.value,0);
    }
  }
  assert.equal(atlases.size,1);
  const image = new THREE.Texture();
  const shader = {vertexShader:'',fragmentShader:'',uniforms:{}} as THREE.WebGLProgramParametersWithUniforms;
  bindBoughs(shader,image);
  const ready = shader.uniforms.edahaReady!;
  assert.equal(ready.value,0);
  image.image={width:1024,height:512};
  assert.equal(ready.value,0);
  image.image={width:1024,height:1024};
  assert.equal(ready.value,1);
  image.dispose();
});

test('duplicate branch poles converge on a single end grain coordinate even in crowded whorls', t => {
  for (const kind of ['ginkgo','maple','keyaki','sugi'] as const) {
    const {bark,leaves}=buildStreetTree(kind,112,0);
    t.after(()=>{bark.dispose();leaves.dispose();});
    const chart=bark.getAttribute('natureCork'), r=bark.getAttribute('natureBarkRadius');
    assert.equal(chart.count,r.count);
    assert.equal(chart.normalized,true);
    let poles=0;
    for (let i=0;i<r.count;i++) {
      if (r.getX(i)!==0) continue;
      assert.deepEqual([chart.getX(i),chart.getY(i),chart.getZ(i)],[0,0,1]);
      assert.ok(Math.abs(chart.getW(i))>=.17);
      if (i>0 && !r.getX(i-1)) assert.equal(chart.getW(i),chart.getW(i-1));
      else poles++;
    }
    assert.ok(poles>0);
  }
});

test('a crowded ginkgo keeps both faces of each fork when a daughter shares the last ring', t => {
  const {bark,leaves}=buildStreetTree('ginkgo',0,0);
  t.after(()=>{bark.dispose();leaves.dispose();});
  const p=bark.getAttribute('position'), socket=bark.getAttribute('natureSocket');
  const at=new Map<string,number>(), ids:number[]=[], edges=new Map<number,number>();
  for(let i=0;i<p.count;i++) {
    const key=[p.getX(i),p.getY(i),p.getZ(i)].join('/');
    const source=at.get(key)??i;
    at.set(key,source);
    ids.push(source);
    if (socket.getZ(i)!==1) continue;
    assert.notEqual(source,i,'branch opened at '+i);
    if (i && socket.getZ(i-1)===1) {
      const last=ids[i-1]!;
      edges.set(Math.min(last,source)*p.count+Math.max(last,source),0);
    }
  }
  const index=bark.index!;
  for(let j=0;j<index.count;j+=3) for(let k=0;k<3;k++) {
    const a=ids[index.getX(j+k)]!, b=ids[index.getX(j+(k+1)%3)]!;
    const key=Math.min(a,b)*p.count+Math.max(a,b);
    if (!edges.has(key)) continue;
    const bit=a<b ? 1 : 2;
    assert.equal(edges.get(key)!&bit,0);
    edges.set(key,edges.get(key)!|bit);
  }
  assert.ok(edges.size>100);
  assert.ok([...edges.values()].every(value=>value===3));
});
