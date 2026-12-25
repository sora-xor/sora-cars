import assert from 'node:assert/strict';
import test from 'node:test';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { STREET_ASSET_MANIFEST } from '../src/game/street/asset-manifest';
import { periodStreetTrack } from '../src/game/street/period-road';
import { streetSampleIndexAtPosition } from '../src/game/street/track';
import { fixtureStation } from '../src/game/three/period-city/fixtures';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt, type PeriodSide } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedPort } from '../src/game/three/period-city/port-fronts';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { buildStreet, streetCrossings } from '../src/game/three/period-city/street';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { buildRealRoadFurniture } from '../src/game/three/real/road-furniture';
import { planRoadMarks } from '../src/game/three/real/road-marks';
import { courseGiLampHeads, STREET_LAMP } from '../src/game/three/world-gi';
import { publishedStreetBundle } from './helpers/published-street';

function street(id: string | number) {
  const options = { real: true, groundHeightAt: () => 0 };
  if (typeof id === 'number') {
    const drive = localArcadeCourse(id), base = arcadePeriodScenery(id, drive.roadRevision, drive.periodWidths);
    const scene = id === 1 ? illustratedPort(base) : illustratedApproach(base, id);
    return createPeriodCityLayout({ poses: courseDrawing(drive), length: drive.finish, circuit: false }, { ...scene, ...options });
  }
  const track = periodStreetTrack(publishedStreetBundle(id).track), scene = streetScene(id, false, true)!;
  const poses = track.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
    y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * 2 * Math.PI / 1e6 }));
  const course = { length: track.lengthMm / 1000, circuit: track.topology === 'circuit', poses };
  const districtAt = (p: number, side: PeriodSide) => {
    const d = scene.districts[track.samples[streetSampleIndexAtPosition(track, p * 1000)]!.sector]!;
    return scene.overrides?.find(o => o.side === side && o.from <= p && p < o.to)?.district ?? (side === 1 ? d.left : d.right);
  };
  return createPeriodCityLayout(course, { ...scene, ...options, districtAt });
}

test('road lamps, utilities and signs clear crossings, paved approaches and mountain decks on all eight routes', () => {
  for (const id of [...STREET_ASSET_MANIFEST.map(route => route.id), 0, 1, 2]) {
    const layout = street(id), { course, districtAt, crossings: bridges, landmarks } = layout;
    const zebras = streetCrossings(layout), lap = course.circuit ? course.length : 0;
    const station = (p: number, side: number) => fixtureStation(p, side, zebras, bridges, landmarks, lap);
    const check = (p: number, side: number, r: number, edge?: number) => {
      if (edge !== undefined) {
        const at = poseAt(course, p), lateral = side * (at.width + edge);
        const x = at.x + lateral * Math.cos(at.heading), z = at.z - lateral * Math.sin(at.heading);
        assert.ok(roadPlantingClear(course, x, z, r), `${id} road at ${p}`);
      }
      assert.ok(!zebras.some(c => p + r >= c && p - r <= c + 4), `${id} zebra at ${p}`);
      assert.ok(!landmarks.some(l => l.side === side && l.approach && Math.abs(p - l.p - (l.approachOffset ?? 0)) < l.approach / 2 + r));
      assert.ok(!bridges.some(b => b.mountainSpans && Math.abs(p - b.p) < b.half! + 1));
    };
    const step = lap ? lap / Math.ceil(lap / STREET_LAMP.spacing) : STREET_LAMP.spacing;
    const heads = courseGiLampHeads(course, p => poseAt(course, p), station);
    let count = 0;
    for (let i = Math.ceil(course.poses[0]!.p / step); i * step < (lap || course.poses.at(-1)!.p + .01); i++) {
      for (const side of [-1, 1]) {
        const p = station(i * step, side);
        if (p === null) continue;
        check(p, side, .21, STREET_LAMP.clearance);
        const at = poseAt(course, p), lateral = side * (at.width + STREET_LAMP.clearance - STREET_LAMP.arm);
        assert.ok(heads.some(h => Math.hypot(h.x - at.x - lateral * Math.cos(at.heading), h.z - at.z + lateral * Math.sin(at.heading)) < 1e-6));
        count++;
      }
    }
    assert.equal(heads.length, count);
    let last = -Infinity;
    for (const { p } of course.poses) {
      if (p - last < 46) continue;
      last = p;
      if (districtAt(p, -1) !== 'ravine' && station(p, -1) === p) check(p, -1, .19, 2.4);
    }
    const markers = layout.street.markers;
    const plan = planRoadMarks({ course, districtAt, bridges, markers, crossings: zebras, oneWay: id === 'irohazaka-1986' });
    for (const f of plan.furniture) {
      if (f.kind === 'chevron') assert.ok(!markers?.some(m => m.side === f.side && Math.abs(m.p - f.p) < .8));
      if (f.kind === 'km-post' && ['town', 'kanda', 'nikko', 'onsen'].includes(districtAt(f.p, f.side))) {
        assert.ok(Math.abs(f.p - Math.round(f.p / 16) * 16) > .5, `${id} kilometre post at shop lamp ${f.p}`);
      }
      check(f.p, f.side, { 'bus-stop': .26, 'km-post': .16, mirror: .48, delineator: .07, chevron: .29 }[f.kind]);
    }
    const mesh = buildRealRoadFurniture(plan, course)!;
    const points = mesh.geometry.getAttribute('position');
    for (let i = 0; i < points.count; i++) {
      const x = points.getX(i), z = points.getZ(i);
      if (!roadPlantingClear(course, x, z, 0)) assert.fail(`${id} road furniture on asphalt at ${x}, ${z}`);
    }
    mesh.geometry.dispose();
    if (id === 'aizu-wakamatsu-1986') {
      assert.equal(station(4598, -1), null);
      assert.equal(station(4598, 1), 4598);
    }
  }
});

test('blue guides keep both rows of shopping lamps, offsetting only the overlapping side', () => {
  for (const [id, p] of [['kyoto-1986', 4800], ['tokyo-1986', 6560]] as const) {
    const scene = streetScene(id, false, true)!;
    const poses = [p - 50, p + 50].map(z => ({ x: 0, y: 0, z, heading: 0, p: z, width: 5 }));
    const layout = createPeriodCityLayout({ length: p + 50, circuit: false, poses },
      { street: scene.street, districtAt: () => 'kanda', groundHeightAt: () => 0 });
    const builder = new CityMeshBuilder(0, 0);
    buildStreet(builder, layout, p, p + 8);
    const meshes = builder.finish(), lamps = meshes.get('lamp')!.getAttribute('position');
    let left = 0, right = 0;
    for (let i = 0; i < lamps.count; i++) {
      if (lamps.getX(i) < 0) { assert.ok(lamps.getZ(i) - p > .9); right++; }
      else { assert.ok(Math.abs(lamps.getZ(i) - p) < .3); left++; }
    }
    assert.ok(left > 0 && right > 0);
    for (const mesh of meshes.values()) mesh.dispose();
  }
});
