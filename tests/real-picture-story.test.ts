import assert from 'node:assert/strict';
import test from 'node:test';
import { setPicture, type Picture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { streetGardens } from '../src/game/three/period-city/gardens';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityPlantingClear, seeded } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { paintedRidges } from '../src/game/three/real/painted-ridges';
import { portSkyline } from '../src/game/three/real/port-skyline';
import { chaseOpacity, chaseShoulder, gridOpacity } from '../src/game/three/real/chase';
import { outputFragment } from '../src/game/three/real/pipeline-glsl';

test('the grid lens clears an intervening bumper and keeps the rest of the field visible', () => {
  assert.equal(gridOpacity(5, 0), 0);
  for (const gap of [-5, 0, 1, 10]) assert.equal(gridOpacity(gap, 0), 1);
  for (const offset of [-3, 3]) assert.equal(gridOpacity(5, offset), 1);
});

test('Hakone gardens stay clear of traffic and do not shift or double up where chunks meet', () => {
  const layout = createPeriodCityLayout({
    length: 420, circuit: false, poses: [-90, 420].map(p => ({ x: 0, z: p, y: 0, heading: 0, width: 6, p })),
  }, { ...arcadePeriodScenery(0), real: true, groundHeightAt: () => 0 });
  const draw = (from: number, to: number) => {
    const b = new CityMeshBuilder(0, 0);
    streetGardens(b, layout, from, to);
    return b.flora;
  };
  const rows = draw(-90, 420);
  assert.ok(rows.length > 0);
  assert.deepEqual([...draw(-90, 56), ...draw(56, 420)], rows);
  for (let i = 0; i < rows.length; i += FLORA_STRIDE) {
    const x = rows[i + 1]!, z = rows[i + 3]!;
    assert.ok(periodCityPlantingClear(layout, x, z, .5));
    assert.ok(roadPlantingClear(layout.course, x, z, .5));
  }
});

test('the chase camera centres near the rail and on phones, and keeps adjacent racers solid', () => {
  assert.equal(chaseShoulder(.65, 5, 0, 0), 0);
  assert.equal(chaseShoulder(1.8, .5, 0, 0), 0);
  assert.equal(chaseShoulder(1.8, 5, 0, 2 * Math.PI), 1);
  assert.ok(chaseShoulder(1.8, 5, 1, .6) < .1);
  for (const shoulder of [0, .5, 1]) {
    assert.equal(chaseOpacity(-2.6, -2, shoulder), 1);
    assert.equal(chaseOpacity(-6, 2.25 * shoulder, shoulder), 0);
    assert.equal(chaseOpacity(0, 0, shoulder), 1);
    assert.ok(Math.abs(chaseOpacity(-1.8, 0, shoulder) - .5) < .001);
  }
});

test('the Kyoto approach keeps its route and seasonal choices as the picture changes', () => {
  for (const summer of [false, true]) {
    const original = streetScene('kyoto-1986', summer)!;
    const illustrated = streetScene('kyoto-1986', summer, true)!;
    assert.equal(illustrated.crossings, original.crossings);
    assert.equal(illustrated.districts, original.districts);
    assert.equal(illustrated.street?.arches, original.street?.arches);
    // The original landmarks stay on the route. Real gives the generic
    // gate its local design and adds the adjoining hall and riverfront.
    const expected = original.landmarks.map(l => l.kind === 'nandaimon' ? 'nishi-goei-gate' : l.kind);
    assert.deepEqual(illustrated.landmarks.map(l => l.kind).sort(), [
      ...expected, 'nishi-amida-gate', 'honganji-amidado', summer ? 'kikusui-summer' : 'kikusui',
      'kamo-cafe', summer ? 'kamo-inn-summer' : 'kamo-inn', 'ichiriki',
    ].sort());
    const gate = illustrated.landmarks.find(l => l.kind === 'yasaka-gate')!;
    assert.ok(gate.clearance > 0 && gate.clearance < original.landmarks.find(l => l.kind === 'yasaka-gate')!.clearance);
    assert.equal(!!illustrated.street?.litter?.some(([a, b]) => a <= 3450 && b >= 3450), !summer);
    assert.equal(original.street?.litter?.some(([a, b]) => a <= 3450 && b >= 3450) ?? false, false);
    const mountain = paintedRidges(!!illustrated.street?.autumn);
    assert.equal(mountain.material.uniforms.autumn!.value, summer ? 0 : 1);
    const p = mountain.geometry.getAttribute('position'), band = mountain.geometry.getAttribute('band');
    assert.equal(band.count, p.count);
    assert.ok(p.array.every(Number.isFinite));
    assert.ok(mountain.geometry.index!.array.every(i => i < p.count));
    mountain.geometry.dispose();
    mountain.material.dispose();
  }
});

test('Yasaka stays on its reserved lot and both stone lanterns carry their own roof', () => {
  const gate = streetScene('kyoto-1986', false, true)!.landmarks.find(l => l.kind === 'yasaka-gate')!;
  const draw = (picture: Picture) => {
    const builder = new CityMeshBuilder(0, 0);
    setPicture(picture);
    try { buildLandmark(builder, 'yasaka-gate', seeded(1)); }
    finally { setPicture('pixel'); }
    return builder.finish();
  };
  for (const picture of ['pixel', 'clean'] as const) assert.equal(draw(picture).has('lamp'), false);
  const meshes = draw('real'), sides = new Set<number>();
  assert.ok(meshes.has('lamp'));
  for (const [material, mesh] of meshes) {
    const p = mesh.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      assert.ok(Math.abs(x) <= gate.length / 2 && z >= 0 && z <= gate.depth);
      if (material !== 'roof' || p.getY(i) > 6) continue;
      assert.ok(Math.abs(x) > 8, 'the lantern roof must leave the central passage open');
      sides.add(Math.sign(x));
    }
  }
  assert.deepEqual(sides, new Set([-1, 1]));
});

test('atmospheric perspective precedes the curve, then the course tint preserves material detail', () => {
  const finish = outputFragment('');
  const air = finish.indexOf('streetAir(colour, sceneZ)');
  const curve = finish.indexOf('colour = tone ==');
  const tint = finish.indexOf('filmColour(colour)');
  assert.ok(air > finish.indexOf('float gradeShare = splitTone * (1.0 - onCar)'));
  const grain = finish.indexOf('grainClump > 0.0');
  assert.ok(air < curve && tint > curve && tint < grain);
  assert.ok(grain < finish.indexOf('texelFetch(grainTexture'));
  assert.match(finish, /if \(sceneZ < 460\. && gradeShare > 0\.\)/);
  assert.match(finish, /if \(glows && morningSun.z > 0\.\)/);
  assert.doesNotMatch(finish, /storyBrush|storyLines|inkTap/);
});

test('snow banks stay on the verges when a shop was built just before the road', () => {
  const poses = [0, 10, 20, 30, 40].map(p => ({ p, x: 0, y: 0, z: p, width: 6, heading: 0 }));
  const layout = createPeriodCityLayout({ length: 40, circuit: false, poses }, {
    districtAt: () => 'town', groundHeightAt: () => 0,
  });
  const b = new CityMeshBuilder(0, 0);
  b.frame(3, .5, 7, Math.PI / 2);
  buildOpenGround(b, layout, 0, 40, 1);
  const p = b.finish().get('ground')!.getAttribute('position');
  assert.ok(p.count > 0);
  for (let i = 0; i < p.count; i++) assert.ok(Math.abs(p.getX(i)) > 7.6 && p.getY(i) < .5);
});

test('the three mountain pass ridges close around the entire drive without a gap', () => {
  const mountain = paintedRidges(false, [{ x: 0, z: 0 }, { x: -3600, z: 4800 }]);
  try {
    const p = mountain.geometry.getAttribute('position');
    const band = mountain.geometry.getAttribute('band');
    const size = p.count / 3;
    for (let layer = 0; layer < 3; layer++) {
      const start = size * layer, end = start + size;
      for (let i = start; i < end; i++) {
        assert.equal(band.getX(i), layer);
        assert.ok(Math.hypot(p.getX(i), p.getZ(i)) > 6000);
        assert.ok(i % 2 === 1 ? p.getY(i) > 0 : p.getY(i) < 0);
      }
      assert.deepEqual(p.array.slice(start * 3, start * 3 + 6), p.array.slice(end * 3 - 6, end * 3));
    }
  } finally {
    mountain.geometry.dispose();
    mountain.material.dispose();
  }
});

test('Yokohama dock lights sit on the ring traced by the bay reflections', () => {
  const poses = [{ x: 0, z: 0 }, { x: 500, z: 1100 }, { x: -1200, z: 4700 }];
  const { x, z, radius, mesh } = portSkyline(poses);
  try {
    for (const p of poses) assert.ok(Math.hypot(p.x - x, p.z - z) < radius - 2000);
    const pos = mesh.geometry.getAttribute('position'), color = mesh.geometry.getAttribute('light');
    assert.ok(pos.array.every(Number.isFinite));
    const lights = new Set<number>();
    for (let i = 0; i < pos.count; i += 4) {
      if (pos.getY(i) !== 12 || pos.getY(i + 2) !== 19) continue;
      const dx = (pos.getX(i) + pos.getX(i + 1)) * .5 - x;
      const dz = (pos.getZ(i) + pos.getZ(i + 1)) * .5 - z;
      assert.ok(Math.abs(Math.hypot(dx, dz) - (radius - 1)) < .01);
      const bearing = (Math.round(Math.atan2(dx, dz) * 180 / Math.PI) + 360) % 360;
      assert.equal(color.getZ(i) > color.getX(i), bearing % 4 === 0);
      lights.add(bearing);
    }
    assert.equal(lights.size, 360);
  } finally { mesh.geometry.dispose(); mesh.material.dispose(); }
});
