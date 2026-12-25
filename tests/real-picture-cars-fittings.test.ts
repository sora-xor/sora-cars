import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as THREE from 'three';
import { stockBuild } from '../src/game/car-builds';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { createPeriodCar } from '../src/game/three/period-cars/model';
import { bodyTemplate, PART } from '../src/game/three/period-cars/shell';
import { carFittings, loadCarFittings, sizeCoupePlate } from '../src/game/three/real/car-fittings';

test('only the rear plaque expands to meet the registration frame', () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([
    -.144, .577, -1.995, .144, .719, -1.972, .144, .34, 2.09,
  ], 3));
  const p = geometry.getAttribute('position');
  const front = new THREE.Vector3().fromBufferAttribute(p, 2);
  sizeCoupePlate(geometry);
  assert.ok(Math.abs(p.getX(1) - p.getX(0) - .33) < .001);
  assert.ok(Math.abs(Math.hypot(p.getY(1) - p.getY(0), p.getZ(1) - p.getZ(0)) - .165) < .001);
  assert.deepEqual(new THREE.Vector3().fromBufferAttribute(p, 2), front);
});

test('Blender fittings share one load and stay clear of the combination lamp lenses and number field', async t => {
  const seen: string[] = [];
  t.mock.method(console, 'warn', () => {});
  t.mock.method(globalThis, 'fetch', async (path: string) => {
    if (path.startsWith('/stale/')) return new Response(null, { status: 404 });
    seen.push(path);
    return new Response(new Uint8Array(await readFile(new URL('../public' + path, import.meta.url))));
  });
  await loadCarFittings('/stale/');
  assert.equal(carFittings(), undefined, 'an incomplete install keeps the stock fittings');
  await Promise.all([loadCarFittings('/'), loadCarFittings('/')]);
  assert.deepEqual(seen.sort(), ['/assets/models/motor/plate.glb', '/assets/models/motor/tail.glb']);
  const fittings = carFittings()!;
  const material = new THREE.MeshBasicMaterial();
  for (const geometry of [fittings.tail, fittings.plate]) {
    assert.ok(geometry.index && geometry.index.count < 15000);
    for (const name of ['normal', 'color', '_finish']) {
      assert.equal(geometry.getAttribute(name).count, geometry.getAttribute('position').count);
      assert.ok(geometry.getAttribute(name).array.every(Number.isFinite));
    }
  }
  fittings.tail.computeBoundingBox();
  assert.ok(fittings.tail.boundingBox!.max.y < .78, 'the garnish clears the removable hatch');
  const hardware = [fittings.coupePlate, fittings.tail].map(geometry => new THREE.Mesh(geometry, material));
  const hit = (x: number, y: number) => new THREE.Raycaster(
    new THREE.Vector3(x, y, -3), new THREE.Vector3(0, 0, 1),
  ).intersectObjects(hardware).length > 0;
  for (const sign of [-1, 1]) {
    for (const x of [.35, .44, .57, .69]) for (const y of [.62, .67, .72]) {
      assert.ok(!hit(x * sign, y), 'stop, reversing and indicator lenses clear');
    }
    assert.ok(hit(.21 * sign, .65), 'plate lamp');
    assert.ok(hit(.105 * sign, .695), 'hardware over the bolt holes');
    for (const x of [0, .035, .076, .13]) assert.ok(!hit(x * sign, .622), 'serial visible');
  }
  material.dispose();

  const prior = getPicture();
  const hooks = { dissolve() {}, night: () => () => {} };
  try {
    setPicture('real');
    for (const { id } of Object.values(BODY_SPECS)) {
      const template = bodyTemplate(id, true);
      const plate = template.pieces.find(p => p.part === PART.rearPlate && p.material === 'plate')!;
      const model = createPeriodCar(id, stockBuild(0, id), {}, hooks);
      const mount = model.group.getObjectByName('Kit fittings') as THREE.Mesh;
      assert.equal(mount.geometry, fittings.onPlate(plate.geometry));
      const front = model.group.getObjectsByProperty('name','Kit fittings')
        .find(piece => piece.userData.part === PART.frontPlate) as THREE.Mesh;
      const face = template.pieces.find(p => p.part === PART.frontPlate && p.material === 'plate')!;
      assert.equal(front.geometry, fittings.onPlate(face.geometry));
      const centre = face.geometry.boundingBox!.getCenter(new THREE.Vector3());
      const probe = (x: number) => new THREE.Raycaster(new THREE.Vector3(x,centre.y+.048,3),new THREE.Vector3(0,0,-1))
        .intersectObject(front,false)[0]?.point.z;
      for (const sign of [-1,1]) {
        const height = probe(sign*.105)! - centre.z;
        assert.ok(height > .004 && height < .008, id+' front bolt');
        assert.equal(probe(sign*.116),undefined,'no registration seal on the front');
      }
      model.setDamage!(1 << PART.frontPlate);
      assert.ok(!front.visible && mount.visible);
      model.setDamage!(0);
      const piece = model.breakPart!(PART.rearPlate)!;
      assert.ok(piece.object.children.some(child => (child as THREE.Mesh).material === mount.material));
      model.setDamage!(1 << PART.rearPlate);
      assert.equal(mount.visible, false);
      model.setDamage!(0);
      assert.equal(mount.visible, true);
      model.dispose!();
    }
    setPicture('pixel');
    const pixel = createPeriodCar('hokuto', stockBuild(0, 'hokuto'), {}, hooks);
    assert.equal(pixel.group.getObjectByName('Kit fittings'), undefined);
    pixel.dispose!();
  } finally { setPicture(prior); }
});
