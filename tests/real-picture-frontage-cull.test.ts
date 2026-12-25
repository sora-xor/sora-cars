import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import * as THREE from 'three';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { FrontageInstances } from '../src/game/three/period-city/frontage-mesh';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { distantFitting, gardenFinish } from '../src/game/three/period-city/kasumi';
import type { PeriodLot } from '../src/game/three/period-city/layout';
import { ShopChunk } from '../src/game/three/period-city/mise';
import { prepareStreetInstances, simplifierReady } from '../src/game/three/period-city/street-detail';

const r = { getRenderTarget: () => ({ width: 810, height: 810 }) } as THREE.WebGLRenderer;
const scene = new THREE.Scene(), group = new THREE.Group();
function view(camera: THREE.Camera) {
  camera.updateMatrixWorld(true);
  return new THREE.Frustum().setFromProjectionMatrix(camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse));
}

test('shop stock follows the viewing direction while retaining all shadow and reflection placements', async t => {
  const bytes = await readFile(new URL('../public/assets/models/kasumi/kago.glb',import.meta.url));
  const g = await decodeModel(new Uint8Array(bytes).buffer);
  const full = g.index!.count;
  await simplifierReady;
  prepareStreetInstances(g,true);
  const far = distantFitting('kago'), paint = gardenFinish({value:.8});
  const block = new THREE.Group(), builder = new CityMeshBuilder(134,73);
  block.position.set(134,0,73);
  builder.frame(134,0,73,0);
  const shop = new ShopChunk(builder, new Map([['kago',g]]), paint, paint, undefined, paint, undefined,
    paint, paint, new Map([['kago',far]]));
  const red = new THREE.Color('#a8090a'), blue = new THREE.Color('#0a0bc5');
  shop.cases(0,7,red,2);
  shop.cases(0,-7,blue,3);
  shop.cases(0,65,red,2);
  const place = shop.finish(block,paint)!;
  const boxes = block.getObjectByName('Shōtengai / kago') as FrontageInstances;
  const low = block.getObjectByName('Kasumi / distant kago') as FrontageInstances;
  t.after(()=>{ boxes.dispose();low.dispose();g.dispose();far.dispose();paint.dispose(); });
  block.updateMatrixWorld(true);
  const forward = new THREE.PerspectiveCamera(60,1,.1,200), back = forward.clone(), side = forward.clone();
  for (const camera of [forward,back,side]) camera.position.copy(block.position);
  back.rotation.y=Math.PI;
  side.rotation.y=Math.PI/2;
  const ahead = view(forward), reverse = view(back), away = view(side);
  place(forward.position,ahead);
  const lowVersion = low.instanceMatrix.version;
  for (const [lens,frustum,visible,tint] of [[forward,ahead,3,blue],[back,reverse,2,red]] as const) {
    place(lens.position,frustum);
    const version = boxes.instanceMatrix.version;
    place(lens.position,frustum);
    assert.equal(boxes.instanceMatrix.version,version,'a fixed camera does not re-upload the batch');
    assert.equal(boxes.count,5);
    assert.equal(low.count,2);
    assert.equal(low.instanceMatrix.version,lowVersion,'turning in place leaves the distant copies intact');
    assert.equal(boxes.intersectsFrustum(away),false,'the active copies all lie outside the side camera');
    assert.ok(boxes.intersectsFrustum(ahead)&&boxes.intersectsFrustum(reverse));
    boxes.onBeforeRender(r,scene,lens,g,paint,group);
    assert.equal(boxes.count,visible);
    const color = new THREE.Color();
    boxes.getColorAt(0,color);
    assert.ok(Math.abs(color.r-tint.r)<.00001&&Math.abs(color.b-tint.b)<.00001);
    boxes.onAfterRender(r,scene,lens,g,paint,group);
    assert.equal(boxes.count,5);
    assert.equal(g.drawRange.count,full);
    const opposite = lens===forward ? back : forward;
    boxes.onBeforeRender(r,scene,opposite,g,paint,group);
    assert.equal(boxes.count,5,'the other side remains in the tail for the probe');
    boxes.onAfterRender(r,scene,opposite,g,paint,group);
    const sun = new THREE.OrthographicCamera(-60,60,60,-60,.1,300);
    sun.position.copy(lens.position).add(new THREE.Vector3(0,0,80));
    sun.updateMatrixWorld(true);
    boxes.onBeforeShadow(r,scene,lens,sun,g,paint,group);
    assert.equal(boxes.count,5);
    assert.ok(g.drawRange.count < full);
    boxes.onAfterShadow(r,scene,lens,sun,g,paint,group);
    assert.equal(boxes.count,5);
    assert.equal(g.drawRange.count,full);
  }
});

test('room, counter and upper-storey swaps use live shadows while permanent fittings remain cached', t => {
  const g = new THREE.BoxGeometry(), paint = new THREE.MeshBasicMaterial();
  const builder = new CityMeshBuilder(0,0), block = new THREE.Group();
  const lot = { seed:64, row:1, depth:8, clearance:3 } as PeriodLot;
  const shop = new ShopChunk(builder,new Map([['inn',g],['koshi',g],['books',g],['denwa',g],['chaya',g],['tea',g]]),
    paint,paint,undefined,paint,undefined,paint,paint,undefined,undefined,paint,paint,key=>key==='books' ? g : undefined);
  builder.frame(0,0,0,0);
  assert.ok(shop.room(lot,'inn',-2,2,2.5,.12));
  assert.ok(shop.room(lot,'bookshop',2,6,2.5,.12));
  shop.upper(lot,'koshi',3,2.45,5.4);
  assert.ok(shop.phone(-4,0));
  assert.ok(shop.summit());
  const place = shop.finish(block,paint)!;
  t.after(()=>{
    for (const m of block.children) {
      if (m instanceof THREE.InstancedMesh) m.dispose();
      else if (m instanceof THREE.Mesh) m.geometry.dispose();
    }
    g.dispose(); paint.dispose();
  });
  place(new THREE.Vector3(0,0,-3));
  const fittings = block.children.filter((o): o is THREE.InstancedMesh => o instanceof THREE.InstancedMesh);
  assert.equal(fittings.filter(m=>m.name==='Shōtengai / books').length,2,'close and standard counters');
  assert.equal(fittings.length,7);
  for (const mesh of fittings) {
    const permanent = /denwa|chaya|tea$/.test(mesh.name);
    assert.ok(mesh.castShadow);
    assert.equal(!!mesh.userData.realMoving,!permanent,mesh.name);
  }
  place(new THREE.Vector3(0,0,-90));
  for (const mesh of fittings) assert.equal(mesh.count,mesh.userData.realMoving ? 0 : 1);
});
