import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { stockBuild } from '../src/game/car-builds';
import { addDetailLevels, detailIndex, detailLevels, levelForView, selectDetailByScreen } from '../src/game/three/detail-levels';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { createPeriodCar } from '../src/game/three/period-cars/model';
import { decodeModel } from '../src/game/three/period-city/baked-model';
import { CarBatches, fixedCarFinish, registerCoupe } from '../src/game/three/real/car-batches';
import { coarseTyreShadow } from '../src/game/three/real/car-layer';
import { CarVisibility } from '../src/game/three/real/car-visibility';
import { runningGear } from '../src/game/three/real/car-running-gear';
import { CoupeWheels } from '../src/game/three/real/car-wheels';

function stock() {
  const car = new THREE.Group();
  const opacity = {value:1}, wipers = {value:0}, highStop = {value:0};
  registerCoupe(car,{opacity,wipers,highStop});
  return {car,opacity,wipers,highStop};
}

function stage() {
  const camera = new THREE.PerspectiveCamera(50,1.77,.1,300);
  camera.position.set(0,0,5);
  camera.updateMatrixWorld();
  return {camera,scene:new THREE.Scene()};
}

test('a mixed grid keeps every front face through damage, repairs and camera cuts', () => {
  const prior = getPicture();
  setPicture('real');
  const print = new THREE.Texture();
  const transfers = {flag:print,wordmark:print,emblem:print,strip:print};
  const models = Object.values(BODY_SPECS).map(({id},i) =>
    createPeriodCar(id, stockBuild(i,id), transfers, {dissolve:()=>{},night:()=>()=>{}},undefined,undefined,i));
  const cars = models.map(model=>model.group);
  const {camera,scene} = stage();
  for (const [i,car] of cars.entries()) { car.position.z = 3*i; scene.add(car); }
  scene.updateMatrixWorld(true);
  const batches = new CarBatches(cars);
  const multiDraw = new CarBatches(cars,true);
  const fixed = /^(Shadow|Mirror|Reflector|TailightFrame|Rear fittings|Trim2|SORA wheel trim|SORA enamel pins|Brake_Disc|BrakeCaliper)$/;
  // Independently count the actual front-facing triangles, including every
  // animated wiper triangle irrespective of its resting orientation.
  function frontCount(part: THREE.Mesh, count: number) {
    const eye = camera.position.clone().applyMatrix4(part.matrixWorld.clone().invert());
    const g = part.geometry, p = g.getAttribute('position'), uv = g.getAttribute('uv');
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    let kept = 0;
    for (let i=g.drawRange.start;i<g.drawRange.start + count;i+=3) {
      const x = g.index!.getX(i), y = g.index!.getX(i+1), z = g.index!.getX(i+2);
      a.fromBufferAttribute(p,x).sub(eye);
      b.fromBufferAttribute(p,y).sub(eye);
      c.fromBufferAttribute(p,z).sub(eye);
      if (a.dot(b.cross(c)) < 0 || (uv && Math.min(uv.getX(x),uv.getX(y),uv.getX(z)) < -2.5)) kept+=3;
    }
    return kept;
  }
  function measure() {
    let calls = 0, submitted = 0;
    const totals = new Map<string,number>();
    const finishes = new Set<string>();
    scene.traverseVisible(part=>{
      if (!(part instanceof THREE.Mesh)) return;
      ++calls;
      const geometry = part.geometry;
      let count = Math.min(geometry.index?.count ?? geometry.attributes.position.count,geometry.drawRange.count);
      if (part instanceof THREE.BatchedMesh) {
        count = 0;
        for (let i = 0; i < part.instanceCount; ++i) {
          if (part.getVisibleAt(i)) count += part.getGeometryRangeAt(part.getGeometryIdAt(i))!.count;
        }
      }
      const m = part.material;
      submitted += count * (part instanceof THREE.InstancedMesh ? part.count : 1);
      if (m.side === THREE.FrontSide && geometry.index && /^(Primary|Secondary|Trim1|Interior)$/.test(m.name)) {
        count = frontCount(part,count);
      }
      finishes.add(m.uuid);
      // Paint, moving controls and transparent surfaces keep their actual
      // material identities. Only fixed fittings can exchange equal copies.
      const key = fixed.test(m.name)
        ? [m.name,m.color.getHex(),m.map?.uuid,m.normalMap?.uuid,m.roughness,m.metalness,m.side,m.vertexColors,m.customProgramCacheKey()].join('|')
        : m.uuid;
      totals.set(key,(totals.get(key)??0) + count * (part instanceof THREE.InstancedMesh ? part.count : 1));
    });
    return {calls,totals,finishes,submitted};
  }
  try {
    for (const damage of [0,48,1024,64,0]) {
      camera.position.set(damage===64 ? 4 : 0,2,-7);
      camera.lookAt(0,.7,0);
      camera.updateMatrixWorld();
      const hidden: THREE.Object3D[] = [];
      for (const model of models) {
        model.setDamage!(damage);
        new CarVisibility(model.group).hide(camera,760,1.25,hidden);
      }
      const before = measure();
      batches.fill(scene,camera,810);
      const after = measure();
      assert.deepEqual(after.totals,before.totals);
      assert.ok(after.finishes.size <= before.finishes.size - 10);
      assert.ok(after.calls < before.calls * .7);
      batches.restore();
      scene.children.length = cars.length;
      assert.deepEqual(measure(),before);
      multiDraw.fill(scene,camera,810);
      const packed = measure();
      assert.deepEqual(packed.totals,before.totals);
      if (!damage) {
        assert.ok(packed.calls <= after.calls-15);
        assert.ok(packed.submitted <= before.submitted-75000, 'the rear view avoids at least 25,000 back-facing triangles');
      }
      multiDraw.restore();
      scene.children.length = cars.length;
      assert.deepEqual(measure(),before);
      for (const part of hidden) part.visible = true;
    }
    // Exercise the centre and both adjacent lanes, including the exact
    // side, height and distance boundaries, then cut to a side camera.
    const buffers = new Map<THREE.Mesh,THREE.BufferAttribute>();
    for (const [x,y,z] of [
      [1.35,1.92,-3],[-1.35,.6,-3],[.36,1.12,-4],[-.36,2.46,-4],
      [0,2,-7],[2.8,2,-7],[-2.8,2,-7],[45,15.9,-100],[-45,1.12,-100],[20,2,-7],
    ] as const) {
      camera.position.set(x,y,z);
      camera.lookAt(0,.7,0);
      camera.updateMatrixWorld();
      const before = measure();
      multiDraw.fill(scene,camera,810);
      for (const mesh of scene.children) {
        if (!(mesh instanceof THREE.Mesh) || !mesh.name.startsWith('Assembled ')) continue;
        if (!buffers.has(mesh)) buffers.set(mesh,mesh.geometry.index);
        assert.ok(mesh.geometry.index === buffers.get(mesh));
      }
      const after = measure();
      assert.deepEqual(after.totals,before.totals);
      if (x === 20) assert.equal(after.submitted,before.submitted);
      else assert.ok(after.submitted < before.submitted);
      multiDraw.restore();
      scene.children.length = cars.length;
    }
    camera.position.set(0,2,-7);
    camera.lookAt(0,.7,0);
    camera.updateMatrixWorld();
    // The far view swaps the suspension for an occupied cabin. The
    // hardware pass follows the change while a second car fades through.
    const gear = runningGear(cars[0]!)!;
    const other = runningGear(cars[1]!)!;
    for (const far of [true,false]) {
      gear.mesh.geometry = far ? gear.far : gear.near;
      models[1]!.setOpacity(far ? .6 : 1);
      const source = measure();
      multiDraw.fill(scene,camera,810);
      assert.equal(gear.mesh.visible,false);
      assert.equal(other.mesh.visible,far);
      assert.deepEqual(measure().totals,source.totals);
      multiDraw.restore();
      scene.children.length = cars.length;
      assert.deepEqual(measure(),source);
    }
  } finally {
    multiDraw.dispose();
    batches.dispose();
    print.dispose();
    for (const model of models) model.dispose?.();
    setPicture(prior);
  }
});

test('fixed finishes leave fading cars and damage groups independent, including when the first car fades', () => {
  const cars = Array.from({length:4},stock);
  const originals = cars.map(() => new THREE.MeshStandardMaterial({name:'Rear fittings'}));
  const parts = cars.map(({car},i) => {
    const m = originals[i]!;
    fixedCarFinish(m);
    const part = new THREE.Mesh(new THREE.BoxGeometry(),m) as THREE.Mesh;
    car.add(part);
    return part;
  });
  const batches = new CarBatches(cars.map(({car})=>car));
  const {scene,camera} = stage();
  cars[0]!.opacity.value = .6;
  const damaged = [originals[3]!];
  parts[3]!.material = damaged;
  batches.fill(scene,camera,810);
  assert.ok(parts[0]!.material === originals[0]);
  assert.ok(parts[2]!.material === originals[1]);
  assert.ok(parts[3]!.material === damaged);
  batches.restore();
  assert.ok(parts[3]!.material === damaged);
  parts[3]!.material = originals[3]!;
  cars[0]!.opacity.value = 1;
  batches.fill(scene,camera,810);
  assert.ok(parts.every(part => part.material === originals[0]));
  batches.dispose();
  for (const [i,part] of parts.entries()) {
    assert.ok(part.material === originals[i]);
    part.geometry.dispose();
    originals[i]!.dispose();
  }
});

test('one-sided lamp covers only disappear when all their faces point away', () => {
  const car = new THREE.Group();
  const axle = new THREE.Group();
  axle.name = 'WheelFrontL';
  const front = new THREE.PlaneGeometry(.3,.1);
  const side = front.clone().rotateY(Math.PI/2);
  const material = new THREE.MeshStandardMaterial({name:'LampCovers'});
  const lens = new THREE.Mesh(mergeGeometries([front,side])!,material);
  lens.name = 'kakeru head';
  lens.userData.part = 1;
  car.add(lens,axle);
  car.rotation.set(.1,.26,.04);
  car.position.set(2,3,5);
  car.updateMatrixWorld(true);
  const visibility = new CarVisibility(car);
  const {camera} = stage();
  function seen(x:number,z:number) {
    camera.position.set(x,1,z).applyMatrix4(car.matrixWorld);
    camera.updateMatrixWorld();
    const hidden: THREE.Object3D[] = [];
    visibility.hide(camera,760,1.25,hidden);
    const shown = lens.visible;
    for (const part of hidden) part.visible = true;
    return shown;
  }
  assert.equal(seen(-2,-7),false);
  assert.equal(seen(2,-7),true);
  assert.equal(seen(-.01,-7),true);
  assert.equal(seen(-2,7),true);
  material.side = THREE.DoubleSide;
  assert.equal(seen(-2,-7),true);
  front.dispose(); side.dispose(); lens.geometry.dispose(); material.dispose();
});

test('opaque copies keep the correct transforms, independent tyres, wipers, brake state and visibility', () => {
  const fleet = Array.from({length:8},stock);
  const kit = ['Rear fittings','Trim2','Shelf speakers and stop lamp','TireMaterial','Primary','Windows'];
  const geometries = kit.map(() => new THREE.SphereGeometry(.1,8,6));
  geometries[3]!.setAttribute('_finish',geometries[3]!.attributes.normal!);
  for (const [id,{car}] of fleet.entries()) {
    car.position.set(id%2,0,-id);
    car.rotation.y = .02*id;
    for (const [j,name] of kit.entries()) {
      const mat = new THREE.MeshStandardMaterial({ name, transparent:name==='Windows' });
      for (let k = 0; k < (name === 'TireMaterial' ? 4 : 1); k++) {
        const mesh = new THREE.Mesh(geometries[j],mat);
        mesh.name = name!;
        mesh.position.x = k*.16;
        car.add(mesh);
      }
    }
    car.updateMatrixWorld();
  }
  const draws = new CarBatches(fleet.map(f=>f.car));
  const {scene,camera} = stage();
  assert.equal(draws.warmup(scene),4);
  scene.children.length = 0;
  const capture = () => {
    draws.fill(scene,camera,810);
    const rendered = scene.children as THREE.InstancedMesh[];
    const replacements = rendered.reduce((total,draw) => total + draw.count,0);
    const matrices = new THREE.Matrix4();
    const mount = rendered.find(draw => draw.name.includes('Rear fittings'));
    assert.ok(mount);
    for (let i=0; i<mount.count; i++) {
      mount.getMatrixAt(i,matrices);
      assert.ok(matrices.elements.every((v,k) => Math.abs(v - fleet[i]!.car.matrixWorld.elements[k]!) < 1e-6));
    }
    const count = rendered.length;
    draws.restore();
    scene.children.length = 0;
    return {count,replacements};
  };
  // Eight sets of seven surfaces become three shared draws plus
  // one draw per car for the four wheels and their own load transfer.
  assert.deepEqual(capture(),{count:11,replacements:56});
  fleet[7]!.opacity.value = .6;
  fleet[6]!.car.userData.detached = 4;
  fleet[5]!.car.visible = false;
  fleet[4]!.wipers.value = .2;
  fleet[3]!.highStop.value = 1;
  fleet[2]!.car.children[1]!.visible = false;
  assert.deepEqual(capture(),{count:8,replacements:32});
  assert.equal(fleet[2]!.car.children[1]!.visible,false);
  for (const {car} of fleet) {
    for (const mesh of car.children as THREE.Mesh<THREE.BufferGeometry,THREE.Material>[]) {
      if (mesh !== fleet[2]!.car.children[1]) assert.ok(mesh.visible);
      mesh.material.dispose();
    }
  }
  for (const g of geometries) g.dispose();
  draws.dispose();
});

test('batching preserves the selected triangle index range for each view and restores it after a draw', async () => {
  const geometry = new THREE.TorusGeometry(.3,.1,24,64);
  geometry.computeBoundingSphere();
  assert.ok(await addDetailLevels(geometry,{keepSourceIndex:true}));
  const levels = detailLevels(geometry)!;
  const {scene,camera} = stage();
  const expected = new Map<number,number>();
  const cars = [4,4,-80,-80].map(z => {
    const {car} = stock();
    const material = new THREE.MeshStandardMaterial({name:'Trim1'});
    const mesh = new THREE.Mesh(geometry,material);
    selectDetailByScreen(mesh);
    car.position.z = z;
    car.add(mesh);
    car.updateMatrixWorld();
    const level = levelForView(levels,mesh,camera,810);
    expected.set(level.start,level.count);
    return car;
  });
  assert.equal(expected.size,2);
  const batches = new CarBatches(cars);
  batches.fill(scene,camera,810);
  assert.equal(scene.children.length,2);
  const renderer = { getRenderTarget: () => ({height:810}) } as unknown as THREE.WebGLRenderer;
  for (const draw of scene.children as THREE.InstancedMesh[]) {
    const args = [renderer,scene,camera,geometry,draw.material as THREE.Material,null as never] as const;
    draw.onBeforeRender(...args);
    assert.equal(geometry.drawRange.count, expected.get(geometry.drawRange.start));
    expected.delete(geometry.drawRange.start);
    draw.onAfterRender(...args);
    assert.equal(geometry.drawRange.count,levels[0]!.count);
  }
  assert.equal(expected.size,0);
  batches.dispose();
  geometry.dispose();
});

test('the rear cabin cut keeps exposed seat tops and door cards, restoring every part in cockpit and damage views', async () => {
  const {car,opacity} = stock();
  const {scene,camera} = stage();
  const pieces = [[0,.37,-.36],[0,.95,-.36],[.65,.39,-.36]].map(([x,y,z]) =>
    new THREE.SphereGeometry(.06,40,16).translate(x,y,z));
  const geometry = mergeGeometries(pieces)!;
  for (const part of pieces) part.dispose();
  geometry.computeBoundingSphere();
  assert.ok(await addDetailLevels(geometry,{keepSourceIndex:true}));
  const original = geometry.index, packed = detailIndex(geometry);
  assert.ok(original !== packed);
  const surface = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({name:'Interior'}));
  selectDetailByScreen(surface);
  surface.name = 'Detailed coupe Interior';
  car.add(surface);
  car.position.set(110,4,-82);
  car.rotation.set(.12,.71,.05);
  car.updateMatrixWorld(true);
  const batches = new CarBatches([car]);
  assert.ok(geometry.index === original, 'preparing the cabin leaves the source available for shadow baking');
  const renderer = { getRenderTarget: () => ({height:810}) } as unknown as THREE.WebGLRenderer;
  const args = [renderer,scene,camera,geometry,surface.material,null as never] as const;
  surface.onBeforeRender(...args);
  surface.onAfterRender(...args);
  assert.ok(geometry.index === packed, 'the ordinary first draw still installs the combined LOD index');
  function capture(x: number,y: number,z: number) {
    camera.position.set(x,y,z).applyMatrix4(car.matrixWorld);
    camera.lookAt(car.position);
    camera.updateMatrixWorld();
    batches.fill(scene,camera,810);
    const result = surface.geometry;
    batches.restore();
    assert.ok(surface.geometry === geometry);
    return result;
  }
  const selected = capture(0,1.45,-9);
  assert.ok(selected !== geometry);
  const level = levelForView(detailLevels(geometry)!,surface,camera,810);
  const source = geometry.index!.array.subarray(level.start,level.start+level.count);
  const p = geometry.getAttribute('position');
  const kept = source.filter(i=>p.getY(i)>.7 || p.getX(i)>.57);
  const range = selected.drawRange;
  assert.deepEqual(selected.index!.array.subarray(range.start,range.start+range.count),kept);
  const distant = capture(0,1.45,-70);
  assert.ok(distant !== geometry);
  assert.ok(distant.index === selected.index);
  assert.ok(selected === capture(0,1.45,-9));
  assert.ok(geometry === capture(-.36,1.05,-.1));
  assert.ok(geometry === capture(0,4,-7));
  assert.ok(geometry === capture(5,1,-4));
  assert.ok(geometry === capture(0,1,6));
  car.userData.detached = 4;
  assert.ok(geometry === capture(0,1.45,-9));
  car.userData.detached = 0;
  opacity.value = .6;
  assert.ok(geometry === capture(0,1.45,-9));
  batches.dispose();
  assert.ok(p === geometry.getAttribute('position'));
  surface.material.dispose();
  geometry.dispose();
});

test('the tyre shadow tracks the crown and shoulders with the original radial vertices', async () => {
  const prior = getPicture();
  const bytes = await readFile(new URL('../public/assets/models/komachi/radial.glb',import.meta.url));
  const tyre = await decodeModel(new Uint8Array(bytes).buffer);
  const mesh = new THREE.Mesh(tyre,new THREE.MeshStandardMaterial());
  try {
    setPicture('real');
    assert.ok(await addDetailLevels(tyre));
    const wheels = new CoupeWheels(tyre,tyre);
    assert.ok(wheels.shadow);
    const full = tyre.index!, levels = detailLevels(tyre)!;
    assert.ok(wheels.shadow.count < levels.at(-1)!.count/4);
    const {scene,camera} = stage();
    const args = [{} as THREE.WebGLRenderer,scene,camera,camera,tyre,mesh.material,null as never] as const;
    coarseTyreShadow(mesh,wheels.shadow);
    mesh.onBeforeShadow(...args);
    assert.equal(tyre.drawRange.count,wheels.shadow.count);
    assert.ok(tyre.index === wheels.shadow);
    const p = tyre.getAttribute('position');
    for (let j=0; j<48; j++) {
      const a = 2*Math.PI*j/48;
      let crown = 0, flank = 0;
      for (const i of wheels.shadow.array) {
        crown = Math.max(crown,p.getY(i)*Math.cos(a)+p.getZ(i)*Math.sin(a));
        flank = Math.max(flank,Math.abs(p.getX(i)));
      }
      assert.ok(Math.abs(crown-wheels.radius)<.003);
      assert.ok(Math.abs(flank-.0975)<.002);
    }
    mesh.onAfterShadow(...args);
    assert.ok(tyre.index === full);
    assert.equal(tyre.drawRange.count,levels[0]!.count);
  } finally {
    setPicture(prior);
    mesh.material.dispose();
    tyre.dispose();
  }
});
