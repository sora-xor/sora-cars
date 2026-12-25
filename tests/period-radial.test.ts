import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BODY_SPECS } from '../src/game/three/period-cars/bodies';
import { wheelGeometry } from '../src/game/three/period-cars/kit';
import { radialGeometry, radialMaterial, TYRE_RADIUS, TYRE_WIDTH } from '../src/game/three/period-cars/radial';

test('the period fleet shares one mould, with matching rolling radius and section on each axle', () => {
  const tyre = radialGeometry();
  const p = tyre.getAttribute('position'), uv = tyre.getAttribute('uv'), coat = tyre.getAttribute('_finish');
  assert.equal(uv.count, p.count);
  assert.equal(coat.count, p.count);
  assert.ok(tyre.index!.count / 3 < 2000);
  assert.ok([p,uv,coat,tyre.getAttribute('normal')].every(a => a.array.every(Number.isFinite)));
  for (const { wheels } of Object.values(BODY_SPECS)) {
    const { radius, width } = wheels;
    const style = wheelGeometry('hachi', radius, width);
    const pieces = style.spin.filter(piece => piece.material === 'tyre');
    assert.equal(pieces.length, 1);
    assert.equal(pieces[0]!.geometry, tyre);
    const scale = new THREE.Vector3(width / TYRE_WIDTH, radius / TYRE_RADIUS, radius / TYRE_RADIUS);
    const size = tyre.boundingBox!.getSize(new THREE.Vector3()).multiply(scale);
    assert.ok(Math.abs(size.x-width) < 1e-6 && Math.abs(size.y-2*radius) < 1e-6 && Math.abs(size.z-2*radius) < 1e-6);
    const parked = wheelGeometry('hachi', radius, width, false, false);
    const plain = parked.spin.find(piece => piece.material === 'tyre')!.geometry;
    assert.equal(parked.spin.length, style.spin.length);
    assert.ok(!plain.hasAttribute('_finish'));
    assert.ok(plain.index!.count < tyre.index!.count);
  }
  assert.equal(wheelGeometry('mesh', .29, .19).spin.find(p => p.material === 'tyre')!.geometry, tyre);
  assert.ok(wheelGeometry('mesh', .29, .19, true).spin.every(p => p.material !== 'tyre'));
});

test('the moulded relief follows the outboard face on either side and wraps over the tread', () => {
  const a = radialMaterial(), b = radialMaterial(), parked = radialMaterial(false);
  const map = a.map;
  assert.ok(map instanceof THREE.DataTexture);
  assert.equal(map, a.bumpMap);
  assert.equal(map, b.map);
  assert.equal(parked.map, null);
  assert.equal(parked.bumpMap, null);
  assert.equal(map.wrapS, THREE.RepeatWrapping);
  assert.ok(map.generateMipmaps && a.bumpScale > 0);
  const { width, height, data } = map.image;
  assert.ok(data instanceof Uint8Array);
  const sample = (u: number, v: number) => {
    const x = Math.floor((u-Math.floor(u))*width), y = Math.floor(v*height);
    return data[(y*width+x)*4]!;
  };
  const wheel = new THREE.Mesh(radialGeometry(), a);
  for (const side of [-1,1]) {
    wheel.rotation.y = side < 0 ? Math.PI : 0;
    wheel.updateMatrixWorld();
    const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(-side,0,0));
    const stamp = (x: number, y: number) => {
      const r = .249+y/1000, angle = x/249;
      ray.ray.origin.set(.2*side, r*Math.cos(angle), -side*r*Math.sin(angle));
      const hit = ray.intersectObject(wheel)[0]!;
      assert.ok(hit.uv);
      return sample(hit.uv.x,hit.uv.y);
    };
    // Raised central bar in the symbol and a clear gap below the fork.
    assert.ok(stamp(-65, 1) > stamp(-65,-6) + 40);
    // Four letter tops with clear rubber on either side.
    for (const x of [-31, 7, 34, 70]) assert.ok(stamp(x, 10) > 120, `letter at ${x}`);
    for (const x of [-49, 24, 55]) assert.ok(stamp(x, 10) < 110, `gap at ${x}`);
  }
  // Three longitudinal channels sit below the contact blocks.
  for (const offset of [-23,0,23]) assert.ok(sample(.5,.5+offset/height) < 40);
  assert.ok(sample(.5,.5+10/height) > 70);
  a.dispose(); b.dispose(); parked.dispose();
});
