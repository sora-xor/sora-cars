import assert from 'node:assert/strict';
import test from 'node:test';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { lineGear } from '../src/game/three/period-city/line-gear';
import { buildStreet } from '../src/game/three/period-city/street';
import { cityWires } from '../src/game/three/period-city/wires';

test('plain and transformer attachments stay on the kerb and within the existing metal and stone batches', () => {
  for (const x of [-5.55, 5.55]) for (const transformer of [true, false]) {
    const b = new CityMeshBuilder(0, 0);
    lineGear(b, x, 71, transformer, true);
    const geometry = b.finish();
    assert.deepEqual([...geometry.keys()].sort(), transformer ? ['metal'] : ['metal', 'stone']);
    let count = 0;
    const pins = new Set<number>();
    for (const geo of geometry.values()) {
      count += geo.index!.count / 3;
      const pos = geo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i), offset = pos.getX(i) - x;
        assert.ok(Math.abs(pos.getZ(i)) < .2);
        if (y < 7.7) assert.ok(Math.abs(offset) < .28, 'fittings below the crossarm stay on the pavement');
        if (Math.abs(y - 8.62) < .02 && Math.abs(Math.abs(offset) - .6) < .1) pins.add(Math.sign(offset));
      }
      geo.dispose();
    }
    if (!transformer) assert.equal(pins.size, 2, 'both porcelain stacks meet the conductors');
    assert.ok(count < (transformer ? 225 : 850), String(count));
  }
});

test('real cable gauges leave the original spans in place and keep unrelated wires at their own width', t => {
  const original = getPicture();
  t.after(() => setPicture(original));
  const poses = [0, 640].map(p => ({ x: 0, y: 0, z: p, p, heading: 0, width: 5 }));
  const layout = createPeriodCityLayout({ length: 640, poses, circuit: false },
    { real: true, street: { guides: [], footbridges: [], autumn: true }, groundHeightAt: () => 0, districtAt: () => 'town' });
  function wires() {
    const b = new CityMeshBuilder(0, 0);
    b.wires.push(-20, 5, 10, -20, 5, 11);
    buildStreet(b, layout, 0, 240);
    b.wires.push(20, 5, 10, 20, 5, 11);
    return b.wires;
  }
  setPicture('clean');
  const plain = wires();
  const legacy = cityWires(plain)!;
  assert.ok(!legacy.geometry.hasAttribute('utilityDiameter'));
  legacy.geometry.dispose();
  setPicture('real');
  const actual = wires();
  assert.deepEqual(actual, plain);
  const lines = cityWires(actual)!;
  const widths = lines.geometry.getAttribute('utilityDiameter');
  assert.equal(widths.getX(0), 0);
  assert.equal(widths.getX(widths.count - 1), 0);
  assert.match(lines.material.vertexShader, /offset \*= utilityDiameter/);
  const diameters = new Set<number>();
  for (let j = 1; j < widths.count - 1; j += 8) {
    const diameter = Math.round(widths.getX(j) * 1000);
    diameters.add(diameter);
    assert.equal(diameter, actual[j * 6 + 1] > 8 ? 17 : 31);
    for (let k = 1; k < 8; k++) assert.equal(widths.getX(j), widths.getX(j + k));
  }
  assert.equal(diameters.size, 2);
  lines.geometry.dispose();
});
