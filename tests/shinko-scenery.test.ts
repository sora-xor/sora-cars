import assert from 'node:assert/strict';
import test from 'node:test';
import { SHINKO_1986, shinkoStation } from '../src/game/arcade-geography';
import { arcadeDriveCourse, courseDrawing } from '../src/game/drive/course';
import { ARCADE_1986_CROSSINGS, ARCADE_1986_LANDMARKS, ARCADE_1986_STREET, arcadePeriodScenery, createPeriodCityLayout, landmarkFootprint, periodCityPlantingClear, poseAt, SHINKO_FREIGHT_YARD, shinkoYardSky }
  from '../src/game/three/period-city/layout';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildRoadStructures } from '../src/game/three/period-city/road-structures';
import { periodFarLandmarks } from '../src/game/three/period-city/open-ground';

test('harbor bridges, sidings, signs and park follow the revised pier stations', () => {
  const original = arcadePeriodScenery(1), revised = arcadePeriodScenery(1, SHINKO_1986);
  assert.deepEqual(revised.crossings.map(c => c.p), original.crossings.map(c => shinkoStation(c.p)));
  const street = revised.street!;
  assert.deepEqual(street.footbridges, [630, 3050].map(shinkoStation));
  assert.deepEqual(street.guides.map(g => g.p), [2050, 4560].map(shinkoStation));
  assert.ok(original.street!.arches!.some(a => a.kind === 'level-crossing'));
  assert.ok(street.arches!.every(a => a.kind !== 'level-crossing'));
  assert.deepEqual(street.galleries!.find(g => g.kind === 'viaduct'),
    { ...original.street!.galleries![0], from: shinkoStation(2200), to: shinkoStation(3020) });
  assert.deepEqual(street.seaPark, { ...original.street!.seaPark, from: shinkoStation(2190), to: shinkoStation(3030) });
  for (const old of [939, 942, 1559, 1562, 1639, 1642, 2189, 2192, 3141, 3260, 3289, 3292])
    for (const side of [-1, 1] as const) {
      const p = shinkoStation(old);
      assert.equal(revised.districtAt(p, side), p >= SHINKO_FREIGHT_YARD.from && p < SHINKO_FREIGHT_YARD.to
        ? 'freight-yard' : original.districtAt(old, side));
      assert.ok(Math.abs(revised.bankAt(shinkoStation(old), side) - original.bankAt(old, side)) < 1e-10);
    }
  assert.notEqual(street.seaPark!.from, original.street!.seaPark!.from);
});

test('each revised harbor landmark and its distant silhouette share the same stretch of road', () => {
  const drive = arcadeDriveCourse(1, SHINKO_1986);
  const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
  const revised = arcadePeriodScenery(1, SHINKO_1986);
  for (const authored of ARCADE_1986_LANDMARKS[1]!)
    assert.equal(revised.landmarks.find(l => l.kind === authored.kind)!.p, shinkoStation(authored.p), authored.kind);
  const warehouse = revised.landmarks.find(l => l.kind === 'red-brick')!, at = poseAt(course, warehouse.p);
  const footprint = landmarkFootprint(course, warehouse), near = ARCADE_1986_LANDMARKS[1]!.find(l => l.kind === 'red-brick')!;
  assert.equal(near.gableToRoad, undefined);
  assert.equal(warehouse.gableToRoad, true);
  assert.equal(warehouse.clearance, 17);
  // Its 24 m gable is by the road. The 150 m axis runs away into the pier, about 075° true.
  const lateral = (footprint.x - at.x) * Math.cos(at.heading) - (footprint.z - at.z) * Math.sin(at.heading);
  assert.ok(Math.abs(lateral - footprint.halfX - at.width - 17) < 1e-7);
  assert.ok(Math.abs(Math.sin(footprint.yaw - at.heading)) < 1e-7);
  const roadBearing = 147.04 - at.heading * 180 / Math.PI;
  assert.ok(Math.abs(roadBearing - 90 - 75) < 5);
  const towers = revised.landmarks.filter(l => l.kind === 'marine-tower' || l.kind === 'symbol-tower');
  const distant = periodFarLandmarks(course, revised.landmarks);
  assert.equal(distant.length, towers.length);
  towers.forEach((tower, i) => {
    const near = landmarkFootprint(course, tower);
    assert.ok(Math.hypot(near.x - distant[i]!.x!, near.z - distant[i]!.z!) < 1e-8, tower.kind);
  });
});

test('the port yard draws two unobstructed narrow-gauge sidings on the left of the truck road', () => {
  const yard = arcadePeriodScenery(1, SHINKO_1986).street!.galleries!.find(g => g.kind === 'freight-sidings')!;
  assert.ok(yard.from >= 1044 && yard.to <= 1220 && yard.to - yard.from > 130);
  assert.equal(yard.side, 1);
  // Lay the measured siding offset beside a straight kerb to inspect its actual mesh, sleepers and lot reservation.
  const poses = [0, 100, 200].map(p => ({ x: 0, y: 0, z: p, heading: 0, width: 6, p }));
  const corridor = { ...yard, from: 35, to: 165 };
  const layout = createPeriodCityLayout({ circuit: false, length: 200, poses }, { groundHeightAt: () => 0,
    districtAt: () => 'harbour', street: { footbridges: [], guides: [], galleries: [corridor] } });
  const b = new CityMeshBuilder(0, 0);
  buildRoadStructures(b, layout, 50, 65);
  const mesh = b.finish(), positions = mesh.get('metal')!.getAttribute('position');
  const faces = new Set<number>();
  for (let i = 0; i < positions.count; i++) {
    assert.ok(positions.getZ(i) >= 50 && positions.getZ(i) <= 65);
    faces.add(Math.round(positions.getX(i) * 10000) / 10000);
  }
  const edges = [...faces].sort((a, b) => a - b);
  assert.equal(edges.length, 8);
  assert.ok(edges[0]! > 10, 'steel stays clear of the 6 m road half-width and its kerb');
  const rails = [0, 2, 4, 6].map(i => (edges[i]! + edges[i + 1]!) / 2);
  assert.ok(Math.abs(rails[1]! - rails[0]! - 1.067) < .0001 && Math.abs(rails[3]! - rails[2]! - 1.067) < .0001);
  assert.ok(mesh.has('ground') && mesh.has('wall') && !b.wires.length, 'ballast and timber sleepers on an unwired yard track');
  assert.equal(periodCityPlantingClear(layout, rails[0]!, 60, .5), false);
  for (const geometry of mesh.values()) geometry.dispose();
});

test('all rows between the bridge landings stay industrial and the city across the canal keeps its own skyline', () => {
  const drive = arcadeDriveCourse(1, SHINKO_1986);
  const revised = arcadePeriodScenery(1, SHINKO_1986), { from, to } = SHINKO_FREIGHT_YARD;
  const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
  const layout = createPeriodCityLayout(course, { ...revised, groundHeightAt: () => 0 });
  for (const side of [-1, 1] as const) {
    assert.equal(revised.districtAt(from - 1, side), 'harbour');
    assert.equal(revised.districtAt(to + 1, side), 'harbour');
    for (const row of [1, 2, 3]) {
      const sheds = layout.lots.filter(l => l.p > from && l.p < to && l.row === row && l.side === side);
      assert.ok(sheds.length > 0);
      assert.ok(sheds.every(l => ['warehouse', 'containers', 'parking', 'port-office'].includes(l.typology) && l.storeys <= 4));
      assert.ok(sheds.filter(l => l.typology === 'port-office').every(l => l.storeys <= 2));
    }
  }
  const namedWarehouse = layout.lots.filter(lot => lot.warehouseFlankName);
  assert.deepEqual(namedWarehouse.map(lot => [Math.round(lot.p), lot.side, lot.row, lot.typology]), [[1462, -1, 1, 'warehouse']]);
  assert.equal(arcadePeriodScenery(1).street?.namedWarehouse, undefined);
  assert.equal(shinkoYardSky(from - 10), 0);
  assert.ok(shinkoYardSky(from + 20) > 0 && shinkoYardSky(from + 20) < 1);
  for (const p of [1086, 1175, 1290]) assert.equal(shinkoYardSky(p), 1);
  assert.equal(shinkoYardSky(1411), 0);
});

test('the legacy harbor and the mountain arrangements retain their original coordinates', () => {
  for (const [style, revision] of [[1, undefined], [0, SHINKO_1986], [2, SHINKO_1986]] as const) {
    const scene = arcadePeriodScenery(style, revision);
    assert.equal(scene.street, ARCADE_1986_STREET[style]);
    assert.equal(scene.landmarks, ARCADE_1986_LANDMARKS[style]);
    assert.equal(scene.crossings, ARCADE_1986_CROSSINGS[style]);
  }
});
