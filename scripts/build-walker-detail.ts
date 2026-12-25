/**
 * Rebuild after changing a street outfit, portrait, or base walker.
 * Run with node_modules/.bin/tsx scripts/build-walker-detail.ts
 *
 * File order is part, then cut, then smallest geometric error first.
 * Each record holds the original index interval, topology checksum,
 * vertex interval, error (micrometres), index count and byte count
 * followed by a meshopt triangle stream local to the original cut.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import type * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { StreetWalkers } from '../src/game/three/period-city/walkers';
import { WALKER_INDEX_VERSION, WALKER_INDEX_FILE, walkerParts, walkerSource, topologyId } from '../src/game/three/period-city/walker-detail';

const read = async (key:string) => {
  const data = await readFile(new URL('../public/assets/models/' + key + '.glb',import.meta.url));
  return decodeModel(new Uint8Array(data).buffer);
};
const street = new StreetWalkers(1,undefined,()=>read('kaname/supporter'),
  ()=>read('hitomi/face'),name=>read('komichi/'+name),()=>read('nagisa/groom'),
  ()=>read('kinu/filaments'),()=>read('shizuku/orbits'));
const basic = new StreetWalkers(1);
await Promise.all([street.ready,basic.ready,MeshoptSimplifier.ready,MeshoptEncoder.ready]);

function header(...values: number[]) {
  const bytes = Buffer.alloc(values.length*4);
  values.forEach((v,i)=>bytes.writeUInt32LE(v,i*4));
  return bytes;
}

// The far body is already less detailed than the other layers. Its
// coarsest level also doubles as the shadow caster for all outfits.
const tolerances = { body: [.012,.026], coat: [.00325], face: [.0023], hair: [.0027], strands: [.0016] };

// Kinu's open ribbons have a root, paired cross sections, and a tip.
// Removing one side changes the shaft width and causes sparkle. Keep
// both edges of every retained section, including the first and last.
function ribbons(g: THREE.BufferGeometry, base: number, count: number, tolerance: number) {
  const uv = g.getAttribute('pattern'), p = g.getAttribute('position'), garment = g.getAttribute('garment');
  const triangles: number[] = [];
  for (let root=base; root<base+count;) {
    const width = uv.getZ(root)>4 ? 2 : 5;
    const first = root+1;
    let tip = first;
    while (tip < base+count && uv.getY(tip)!==1) tip+=width;
    if (uv.getY(root)!==0 || tip>=base+count || first===tip) throw Error('Unexpected Kinu strip');
    const last = tip-width;
    for (let j=0; j<width-1; j++) triangles.push(root,first+j,first+j+1);
    function span(a:number,b:number) {
      if (a===b) return;
      let worst = tolerance*tolerance, split = -1;
      for (let i=a+width; i<b; i+=width) {
        const t = (uv.getY(i)-uv.getY(a))/(uv.getY(b)-uv.getY(a));
        for (let j=0; j<width; j++) {
          let error = 0;
          for (let c=0; c<3; c++) {
            const line = p.getComponent(a+j,c)*(1-t)+p.getComponent(b+j,c)*t;
            error += (line - p.getComponent(i+j,c))**2;
          }
          // Include the bias applied to curved flyaways in KINU_SWEEP.
          const bow = garment.getY(a+j)*(1-t)+garment.getY(b+j)*t-garment.getY(i+j);
          error += (.04*bow)**2;
          if (error>worst) { worst = error; split = i; }
        }
      }
      if (split>=0) { span(a,split); span(split,b); return; }
      for (let j=0; j<width-1; j++) triangles.push(a+j+1,a+j,b+j, a+j+1,b+j,b+j+1);
    }
    span(first,last);
    for (let j=0; j<width-1; j++) triangles.push(last+j+1,last+j,tip);
    root = tip+1;
  }
  return Uint32Array.from(triangles,i=>i-base);
}

function pack(mesh: THREE.BatchedMesh) {
  const { part, start } = walkerSource(mesh)!;
  const g = mesh.geometry, index = g.index!;
  const p = g.getAttribute('position'), normals = g.getAttribute('normal');
  const levels = tolerances[part];
  const counts = levels.map(()=>0);
  const records: Buffer[] = [];
  let total = 0, last = start;
  for (let id=0,end=0; end<p.count; id++) {
    const range = mesh.getGeometryRangeAt(id)!;
    const { vertexStart, vertexCount, indexStart, indexCount } = range;
    end = vertexStart + range.reservedVertexCount;
    if (vertexCount>65535) throw Error('Too many vertices for local pedestrian indices');
    const positions = p.array.subarray(3*vertexStart,3*(vertexStart+vertexCount)) as Float32Array;
    const shading = normals.array.subarray(3*vertexStart,3*(vertexStart+vertexCount)) as Float32Array;
    const source = Uint32Array.from(index.array.subarray(indexStart,indexStart+indexCount), v=>v-vertexStart);
    const signature = topologyId(index,indexStart,indexCount);
    total += indexCount;
    levels.forEach((tolerance,k)=>{
      // Leave the curved lashes, orbital surface and brows unmodified.
      if (part==='strands' && id>=5) { counts[k] += indexCount; return; }
      // Preserve every open seam. Weight normals so the first edges
      // lost are inside the fabric panels, away from the folded rims.
      const [short, error] = part==='strands' ? [ribbons(g,vertexStart,vertexCount,tolerance),tolerance] as const :
        MeshoptSimplifier.simplifyWithAttributes(source,positions,3,shading,3,
        [.002,.002,.002],null,Math.floor(indexCount*.105/3)*3,tolerance,['ErrorAbsolute','LockBorder']);
      if (!short.length || short.length > indexCount || error > tolerance+.00001) throw Error('Invalid reduction: ' + part + '/' + id);
      const block = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(short.buffer,short.byteOffset,short.byteLength),short.length,4);
      records.push(header(indexStart,indexCount,signature,vertexStart,vertexCount,Math.ceil(error*1e6),short.length,block.length),
        Buffer.from(block));
      counts[k] += short.length;
      last += short.length;
    });
  }
  if (last>index.count) throw Error(part+' index budget exceeded by '+(last-index.count)+' of '+start);
  console.log(part, total/3, 'triangles ->', counts.map(n=>n/3));
  return Buffer.concat([header(walkerParts.indexOf(part),p.count,start,records.length/2),...records]);
}

const batches = [street.mesh,...street.mesh.children as THREE.BatchedMesh[]];
batches.sort((a,b)=>walkerParts.indexOf(walkerSource(a)!.part)-walkerParts.indexOf(walkerSource(b)!.part));
if (batches.length !== walkerParts.length) throw Error('Missing pedestrian layer');
batches.push(basic.mesh);
const data = Buffer.concat([header(WALKER_INDEX_VERSION,batches.length),...batches.map(pack)]);
await writeFile(new URL('../public/'+WALKER_INDEX_FILE,import.meta.url),data);
console.log(WALKER_INDEX_FILE, data.length, 'bytes');
street.mesh.dispose();
basic.mesh.dispose();
