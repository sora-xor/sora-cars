import assert from 'node:assert/strict';
import test from 'node:test';
import { CEDAR_BIAS, CityMeshBuilder } from '../src/game/three/period-city/geometry';

function rail(real: boolean, chunk = 0) {
  const b = new CityMeshBuilder(chunk, -chunk, false);
  b.measureTimber = real;
  b.frame(123.52, 19.28, -545.73, .41);
  b.tint('#815335');
  b.front('metal', .12, .22, .7, 3.7, -.26);
  b.front('metal', 1.12, 1.22, .7, 3.7, -.26, 1);
  b.side('metal', .12, -2., .6, .3, .48, -1);
  b.flat('metal', 1., 4.4, .3, .44, 1.5);
  b.tint('#2e516a').front('metal', .12, .22, .7, 3.7, -.26);
  b.tint('#9c2119').front('metal', .12, .22, .7, 3.7, -.26);
  b.metalAnchor = [3.45, 1.56];
  b.tint('#815335').front('metal', .12, .22, .7, 3.7, -.26);
  const streams = b.finish();
  assert.equal(streams.size, 1);
  return streams.get('metal')!;
}

test('cut cedar dimensions survive the lot yaw, winding and chunk origin', () => {
  const uv = rail(true).getAttribute('uv');
  assert.deepEqual(uv.array, rail(true, 111).getAttribute('uv').array);
  assert.equal(uv.count, 28);
  const boards = [[.1,3], [.1,3], [.18,2.6], [.14,3.4]] as const;
  for (const [i, [width, length]] of boards.entries()) {
    const plank = Math.round(-uv.getX(4*i));
    assert.ok(plank >= CEDAR_BIAS && plank < CEDAR_BIAS+256);
    for (let k = 4*i; k < 4*i+4; k++) {
      assert.ok(Math.abs(Math.abs(uv.getX(k)+plank)*2-width) < .00015);
      assert.ok(Math.abs(Math.abs(uv.getY(k))*2-length) < .00001);
    }
  }
  assert.notEqual(Math.round(uv.getX(0)), Math.round(uv.getX(4)));
});

test('measuring the timber leaves the batch, enamel and mirror UVs intact', () => {
  const before = rail(false), after = rail(true);
  assert.deepEqual(Object.keys(before.attributes), Object.keys(after.attributes));
  assert.deepEqual(before.index!.array, after.index!.array);
  for (const key of ['position', 'normal', 'color']) {
    assert.deepEqual(before.getAttribute(key).array, after.getAttribute(key).array);
  }
  const a = before.getAttribute('uv'), b = after.getAttribute('uv');
  for (let i = 0; i < 16; i++) assert.ok(a.getX(i) > -CEDAR_BIAS);
  for (let i = 16; i < a.count; i++) {
    assert.equal(a.getX(i), b.getX(i));
    assert.equal(a.getY(i), b.getY(i));
  }
});
