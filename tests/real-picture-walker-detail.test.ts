import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { StreetWalkers } from '../src/game/three/period-city/walkers';
import { WALKER_INDEX_FILE, installWalkerDetail, walkerSource } from '../src/game/three/period-city/walker-detail';

async function bytes(path: string) {
  return new Uint8Array(await readFile(new URL('../public/'+path, import.meta.url))).buffer;
}
const model = async (key: string) => decodeModel(await bytes('assets/models/'+key+'.glb'));

test('all wardrobe cuts retain their source vertices, eyelids and strand ends at screen distance', async t => {
  const walkers = new StreetWalkers(1,undefined,()=>model('kaname/supporter'),()=>model('hitomi/face'),
    name=>model('komichi/'+name),()=>model('nagisa/groom'),()=>model('kinu/filaments'),()=>model('shizuku/orbits'));
  t.after(()=>walkers.mesh.dispose());
  await walkers.ready;
  const root = walkers.mesh;
  assert.equal(root.children.length,4);
  const data = await bytes(WALKER_INDEX_FILE);
  await installWalkerDetail(root,data);
  const camera = new THREE.PerspectiveCamera(58,1,.1,105);
  const budget = { body:.15, coat:.22, face:.17, hair:.41, strands:.49 };
  for (const mesh of [root,...root.children as THREE.BatchedMesh[]]) {
    const { part, start } = walkerSource(mesh)!;
    assert.ok(mesh.sortObjects && mesh.customSort);
    const geometry = mesh.geometry, index = geometry.index!.array;
    // The first culling pass must not scan the garment's triangle index.
    // Three asks for the indexed box first when a sphere is missing.
    const sphere = new THREE.Sphere();
    const box = t.mock.method(mesh, 'getBoundingBoxAt');
    const cloth = geometry.getAttribute('garment'), panel = geometry.getAttribute('pattern');
    let input=0, output=0;
    // All corners of a triangle must agree on whether a higher detail
    // layer replaces it. Otherwise early clipping could stretch an edge.
    const layer = new Uint8Array(cloth.count);
    for (let v=0; v<cloth.count; v++) {
      const tag = cloth.getW(v), hair = tag>=12 && tag<16;
      layer[v] = tag>=48 ? cloth.getY(v)===0 ? 1 : 2 : hair || tag===20 ? hair && panel.getZ(v)>=2 ? 3 : 4 : 0;
    }
    for (let id=0,end=0; end<cloth.count; id++) {
      const {vertexStart,vertexCount,reservedVertexCount,indexStart,indexCount} = mesh.getGeometryRangeAt(id)!;
      assert.ok(mesh.getBoundingSphereAt(id, sphere) && sphere.radius > 0 && Number.isFinite(sphere.radius));
      assert.equal(box.mock.callCount(), 0, part+'/'+id+' should arrive with its culling bounds');
      end = vertexStart+reservedVertexCount;
      const list = [1.6,part==='body' ? 67 : 12].map(z=>({z,start:indexStart,count:indexCount}));
      mesh.customSort(list,camera);
      const [close,distant] = list;
      assert.equal(close!.start,indexStart);
      assert.equal(close!.count,indexCount);
      input+=indexCount;
      output+=distant!.count;
      if (part==='strands' && id>=5) assert.equal(distant!.count,indexCount,'keep full lashes, brows and tear film');
      else assert.ok(distant!.start>=start && distant!.count<indexCount,part+'/'+id);
      for (const item of list) {
        let outside = false, mixed = false;
        for (let k=item.start; k<item.start+item.count; k+=3) {
          const a=index[k]!, b=index[k+1]!, c=index[k+2]!;
          if (Math.min(a,b,c)<vertexStart || Math.max(a,b,c)>=vertexStart+vertexCount) outside=true;
          if (layer[a]!==layer[b] || layer[a]!==layer[c]) mixed=true;
        }
        assert.ok(!outside && !mixed,part+'/'+id);
      }
      if (part==='strands' && id<5) {
        const keep = new Set(index.subarray(distant!.start,distant!.start+distant!.count));
        for (let v=vertexStart; v<vertexStart+vertexCount; v++) {
          if (panel.getY(v)===0 || panel.getY(v)===1) assert.ok(keep.has(v),'each strand keeps both ends');
        }
      }
    }
    assert.ok(output < budget[part]*input,part+' triangle budget '+output/input);
  }
});

test('an aborted load never edits the batch and stale topology keeps its full cut', async t => {
  const walkers = new StreetWalkers(1), batch = walkers.mesh;
  t.after(()=>batch.dispose());
  await walkers.ready;
  const packed = await bytes(WALKER_INDEX_FILE);
  const controller = new AbortController();
  controller.abort();
  await installWalkerDetail(batch,packed,controller.signal);
  assert.equal(batch.customSort,null);
  const full=batch.getGeometryRangeAt(0)!;
  const indices=batch.geometry.index!;
  indices.setX(0,indices.getX(1));
  await installWalkerDetail(batch,packed);
  const stale = {start:full.indexStart,count:full.indexCount,z:64};
  batch.customSort!([stale],new THREE.PerspectiveCamera());
  assert.equal(stale.count,full.indexCount);
});
