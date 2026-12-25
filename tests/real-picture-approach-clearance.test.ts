import assert from 'node:assert/strict';
import test from 'node:test';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { streetGardens } from '../src/game/three/period-city/gardens';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { illustratedApproach, riverside } from '../src/game/three/period-city/riverside';
import { riversideGardens } from '../src/game/three/period-city/river-gardens';
import { buildStreet } from '../src/game/three/period-city/street';
import { STREET_LAMP } from '../src/game/three/world-gi';

// Straighten the approaches so the lateral and longitudinal gaps are directly measurable.
const width = 5;
function approach(style: 0 | 2, from = -100, to = 420) {
  const poses = [from, to].map(p => ({ p, x: 0, z: p, y: 0, heading: 0, width }));
  return createPeriodCityLayout({ length: to, poses, circuit: false }, {
    ...illustratedApproach(arcadePeriodScenery(style), style), real: true, groundHeightAt: () => 0,
  });
}

function trees(b: CityMeshBuilder) {
  const result = [];
  for (let j = 0; j < b.flora.length; j += FLORA_STRIDE) {
    if (b.flora[j] !== FLORA_KIND.sakura && b.flora[j] !== FLORA_KIND.maple) continue;
    const x = b.flora[j + 1]!, z = b.flora[j + 3]!;
    const lamp = Math.round(z / STREET_LAMP.spacing) * STREET_LAMP.spacing;
    result.push({ x, z, seed: b.flora[j + 9]!, gap: Math.hypot(Math.abs(x) - width - STREET_LAMP.clearance, z - lamp) });
  }
  return result;
}

test('the Nikkō rear cherry keeps its crown and planter clear of the lamp at −22 m', () => {
  const b = new CityMeshBuilder(0, 0);
  riverside(b, approach(2), -23, -19);
  const row = trees(b).filter(t => t.seed === -22);
  assert.equal(row.length, 1);
  assert.ok(row[0]!.gap > .66 + .21);
});

test('riverside stone beds leave the lamp bases clear on both approaches', () => {
  for (const style of [0, 2] as const) {
    const b = new CityMeshBuilder(0, 0);
    riversideGardens(b, approach(style), -100, 210, style === 2);
    const stone = b.finish().get('granite')!;
    const p = stone.getAttribute('position'), index = stone.getIndex()!;
    // Each rectangular top lies square to this road. The lamps have a 21 cm base radius.
    for (let i = 0; i < index.count; i += 3) {
      const vertices = [index.getX(i), index.getX(i+1), index.getX(i+2)];
      const x = vertices.map(j => Math.abs(p.getX(j))), z = vertices.map(j => p.getZ(j));
      const lamp = Math.round(z[0]! / STREET_LAMP.spacing) * STREET_LAMP.spacing;
      const dx = Math.max(0, Math.min(...x) - width - STREET_LAMP.clearance, width + STREET_LAMP.clearance - Math.max(...x));
      const dz = Math.max(0, Math.min(...z) - lamp, lamp - Math.max(...z));
      assert.ok(Math.hypot(dx, dz) > .21, `approach ${style} at ${lamp} m`);
    }
    stone.dispose();
  }
});

test('the Hakone tubs and Nikkō roots leave space for lamp bases across chunk boundaries', () => {
  for (const [style, from, split, to] of [[0, -100, 265, 420], [2, 1748, 1783, 1920]] as const) {
    const layout = approach(style, from, to);
    const draw = (start: number, end: number) => {
      const b = new CityMeshBuilder(0, 0);
      streetGardens(b, layout, start, end);
      return trees(b).sort((a, c) => a.z - c.z);
    };
    const row = draw(from, to);
    assert.deepEqual([...draw(from, split), ...draw(split, to)], row);
    assert.ok(row.length > 5);
    assert.ok(row.every(t => t.gap > (style === 0 ? 1.3 : 1.55)));
    if (style === 0) assert.equal(row.filter(t => Math.abs(t.z - 264) <= 2).length, 2);
  }
});

test('utility poles on the Daiya walk clear the rail and baskets, and wires still meet each pole', () => {
  const b = new CityMeshBuilder(0, 0);
  buildStreet(b, approach(2), 80, 209);
  const shafts = b.finish().get('stone')!.getAttribute('position');
  for (const p of [80, 112, 144, 175, 208]) {
    const top = [];
    for (let i = 0; i < shafts.count; i++) {
      if (shafts.getX(i) < 0 && Math.abs(shafts.getY(i) - 9.4) < .001 && Math.abs(shafts.getZ(i) - p) < .16)
        top.push(shafts.getX(i));
    }
    assert.ok(top.length > 0 && Math.max(...top) < -width - .65 - .38 - .25, `pole at ${p}`);
    const x = (Math.max(...top) + Math.min(...top)) / 2;
    const lamp = Math.round(p / STREET_LAMP.spacing) * STREET_LAMP.spacing;
    assert.ok(Math.hypot(p - lamp, x + width + STREET_LAMP.clearance) > .15 + .21);
    // Both ends of the centre wire on the crossarm. The first and last have just one neighbour.
    let ends = 0;
    for (let i = 0; i < b.wires.length; i += 3)
      if (Math.abs(b.wires[i]! - x) < .001 && b.wires[i + 1] === 8.62 && b.wires[i + 2] === p) ends++;
    assert.ok(ends >= (p === 80 || p === 208 ? 1 : 2), `wire ends at ${p}`);
  }
});
