import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { radialGeometry, radialMaterial, TYRE_RADIUS } from '../src/game/three/period-cars/radial';

test('the rolling edge stays within a quarter millimetre of round at the old triangle budget', () => {
  const casing = radialGeometry();
  const pos = casing.getAttribute('position'), normal = casing.getAttribute('normal');
  const index = casing.index!;
  assert.ok(index.count / 3 <= 1920);
  for (let i = 0; i < pos.count; i++) {
    const n = new THREE.Vector3().fromBufferAttribute(normal, i);
    assert.ok(Math.abs(n.length() - 1) < 1e-6);
    // The tangent turns continuously from the inboard bead to the crown
    // then back out. Both side faces must point away from the axle centre.
    assert.ok(n.x * pos.getX(i) >= -1e-6);
    assert.ok(Math.abs(n.y * pos.getZ(i) - n.z * pos.getY(i)) < 1e-6);
  }
  let edges = 0;
  for (let i = 0; i < index.count; i++) {
    const a = index.getX(i), b = index.getX(i%3 === 2 ? i-2 : i+1);
    if (Math.abs(pos.getX(a)) > 1e-6 || Math.abs(pos.getX(b)) > 1e-6) continue;
    const midpoint = .5*Math.hypot(pos.getY(a)+pos.getY(b), pos.getZ(a)+pos.getZ(b));
    assert.ok(Math.abs(midpoint - TYRE_RADIUS) < .00025);
    edges++;
  }
  assert.ok(edges > 0);
});

test('the smaller side legends and shoulder cuts wrap with the rubber under the moving highlights', () => {
  const material = radialMaterial(), map = material.map!;
  assert.ok(map instanceof THREE.DataTexture);
  const { width, height, data } = map.image;
  assert.ok(data instanceof Uint8Array && data.byteLength <= 2*1024*1024);
  const sample = (u: number, v: number) => data[4*(Math.floor(v*height)*width + Math.floor((u-Math.floor(u))*width))]!;
  const geometry = radialGeometry(), pos = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
  // Sample the lettering along the outermost part of the section.
  const wall = geometry.boundingBox!.max.x;
  const row = (x: number) => {
    for (let i = 0; i < pos.count; ++i) if (Math.abs(pos.getX(i)-x) < 1e-6) return uv.getY(i);
    throw new Error('Missing tyre section');
  };
  for (const side of [-1,1]) {
    const wallV = row(side*wall), shoulderV = row(side*.064);
    for (const centre of [.25, .75]) {
      // Dot the first and last glyphs, the open counter in D and
      // the space between RADIAL and TUBELESS at each quarter turn.
      const stamp = (x: number, y: number) => sample(centre + x/(2*Math.PI*249), wallV - side*y/height);
      assert.ok(stamp(-94,7) > 120 && stamp(93,7) > 120);
      assert.ok(stamp(-66,0) < 90 && stamp(-16,7) < 90);
    }
    // wheelFinish darkens the shoulder at this phase in the rain.
    // A second set of cuts would make the tread appear to double up.
    for (let block = 0; block < 64; ++block) {
      const u = (block + .5 + .064*12)/64;
      assert.ok(sample(u,shoulderV) < 40);
      assert.ok(sample(u+.25/64,shoulderV) > 75);
    }
  }
  material.dispose();
});
