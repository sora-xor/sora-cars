import assert from 'node:assert/strict';
import { test } from 'node:test';
import { periodStreetTrack } from '../src/game/street/period-road';
import { roadSection } from '../src/game/road-sections';
import { crossingRailSpan } from '../src/game/three/infrastructure';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { createPeriodCityLayout, deckOrTaper, mountainDeckSection, periodCityRouteFrame, poseAt } from '../src/game/three/period-city/layout';
import { mountainChannels } from '../src/game/three/period-city/mountain-bridge';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { buildStreet } from '../src/game/three/period-city/street';
import { planRoadMarks } from '../src/game/three/real/road-marks';
import { LEAF_PER_CHUNK, LEAF_STRIDE, planLeafChunk } from '../src/game/three/real/nature-leaves';
import { publishedStreetBundle } from './helpers/published-street';

const id = 'irohazaka-1986';
const track = periodStreetTrack(publishedStreetBundle(id).track);
const course = {
  length: track.lengthMm / 1000, circuit: false,
  poses: track.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
    y: s.elevationMm / 1000, heading: -s.headingMicroturn * 2 * Math.PI / 1e6, width: s.halfWidthMm / 1000 })),
};

for (const [station, length, spans, asphalt] of [[168, 57, 1, 8], [654, 82.8, 3, 7.3]] as const) {
  test('the asphalt, drains, joints and approach barriers meet the deck at ' + station + ' m', () => {
    const bridges = streetScene(id)!.crossings;
    const start = station - length / 2, end = station + length / 2;
    const plan = planRoadMarks({ course, districtAt: () => 'forest', crossings: [], bridges, oneWay: true });
    assert.ok(plan.bridges.some(([a, b]) => a === start && b === end));
    for (const at of course.poses.filter(p => Math.abs(p.p - station) <= length / 2 + 20)) {
      assert.equal(at.width, 4);
      const d = Math.abs(at.p - station) - length / 2;
      const section = mountainDeckSection(bridges, at.p, at.width);
      const lines = roadSection(id, at.p, at.width);
      assert.equal(lines.pitch, 3.5);
      assert.ok(lines.edge + .075 < section.asphalt);
      if (d <= 0) assert.deepEqual(section, { asphalt: asphalt / 2, kerb: .67 });
      if (d >= 15) assert.deepEqual(section, { asphalt: 4, kerb: 1.67 });
    }
    const runs = [];
    for (let p = Math.floor(start / 5) * 5 - 5; p < end + 5; p += 5) {
      const run = crossingRailSpan(p, 5, [], true, 0, bridges);
      if (!run) continue;
      assert.ok(run.to <= start || run.from >= end, 'ordinary rail overlapped the bridge');
      runs.push(run);
    }
    assert.ok(runs.some(r => r.to === start) && runs.some(r => r.from === end));
  });

  test('fallen leaves stay over the pavement at ' + station + ' m in both leaf renderers', () => {
    const scene = streetScene(id)!;
    const layout = createPeriodCityLayout(course, { ...scene, districtAt: () => 'forest', groundHeightAt: () => null });
    const at = poseAt(course, station), b = new CityMeshBuilder(at.x, at.z);
    const frame = periodCityRouteFrame(course, 10);
    buildStreet(b, layout, station, station + 6);
    const pieces = b.finish(), leaves = pieces.get('leaf')!.getAttribute('position');
    for (let i = 0; i < leaves.count; i++) {
      assert.ok(frame(at.x + leaves.getX(i), at.z + leaves.getZ(i))!.beyond < .67);
    }
    for (const g of pieces.values()) g.dispose();
    const buffer = new Float32Array(LEAF_PER_CHUNK * LEAF_STRIDE);
    const n = planLeafChunk({ ...course, from: 0, to: course.length, ranges: scene.street!.litter!, pose: p => poseAt(course, p),
      walkwayAt: p => !deckOrTaper(scene.crossings, p) }, station / 6, buffer);
    assert.ok(n > 0);
    for (let i = 0; i < n * LEAF_STRIDE; i += LEAF_STRIDE) {
      assert.ok(frame(buffer[i]!, buffer[i + 2]!)!.beyond < .25);
    }
  });

  test('Irohazaka bridge at ' + station + ' m follows both shoulders and carries the road over a continuous stream', () => {
    for (const summer of [false, true]) {
      const scene = streetScene(id, summer, true)!;
      const site = scene.crossings.find(c => c.p === station)!;
      assert.equal(site.half! * 2, length);
      assert.equal(site.mountainSpans, spans);
      const a = poseAt(course, station), b = new CityMeshBuilder(a.x, a.z);
      const channel = mountainChannels(course, [site])[0]!;
      const layout = createPeriodCityLayout({ ...course, storySummer: summer }, {
        ...scene, districtAt: () => 'forest', groundHeightAt: () => null,
        vegetationGroundHeightAt: (x, z) => channel(x, z, a.y),
      });
      buildOpenGround(b, layout, station - 1, station);
      assert.equal(b.triangles, 0);
      buildOpenGround(b, layout, station, station + 1);
      assert.ok(b.flora.length > 40 * FLORA_STRIDE);
      for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
        assert.ok(roadPlantingClear(course, a.x + b.flora[i + 1]!, a.z + b.flora[i + 3]!, 5));
      }
      const frame = periodCityRouteFrame(course, 10);
      const pieces = b.finish(), rails = pieces.get('metal')!.getAttribute('position');
      const tops: number[][] = [];
      for (let i = 0; i < rails.count; i++) {
        const x = rails.getX(i) + a.x, z = rails.getZ(i) + a.z;
        // The flange is under the road. The sole upper rail must stand on
        // the narrow concrete plinth, clear of the full driving surface.
        if (rails.getY(i) < a.y - 6) continue;
        const local = frame(x, z)!;
        const height = rails.getY(i) - poseAt(course, local.p).y;
        if (height < -.25) {
          assert.ok(height <= -.47 && local.beyond < .05);
          continue;
        }
        assert.ok(roadPlantingClear(course, x, z, .4) && local.beyond <= .67, 'parapet offset ' + local.beyond);
        tops.push([x, rails.getY(i), z]);
      }
      for (const side of [-1, 1]) for (const t of [0, .25, .5, .75, 1]) {
        const at = poseAt(course, station + length * (t - .5)), offset = side * (at.width + .55);
        const x = at.x + offset * Math.cos(at.heading), z = at.z - offset * Math.sin(at.heading);
        assert.ok(tops.some(v => Math.hypot(v[0]! - x, v[2]! - z) < 1.55 &&
          Math.abs(v[1]! - at.y - 1.12) < .09), 'missing raised rail at ' + t);
      }
      const water = pieces.get('water')!.getAttribute('position');
      const sections = new Map<number, number[]>();
      for (let i = 0; i < water.count; i++) {
        const x = water.getX(i), z = water.getZ(i);
        const across = Math.round(x * Math.cos(a.heading) - z * Math.sin(a.heading));
        const along = x * Math.sin(a.heading) + z * Math.cos(a.heading);
        assert.ok(water.getY(i) < a.y - 7);
        assert.ok(channel(x + a.x, z + a.z, a.y) > water.getY(i), 'water edge exposed above the bank');
        if (!sections.has(across)) sections.set(across, []);
        sections.get(across)!.push(along);
      }
      for (let offset = -site.span; offset <= site.span; offset += 4) {
        const row = sections.get(offset)!;
        assert.ok(Math.min(...row) < 0 && Math.max(...row) > 0, 'missing river at offset ' + offset);
      }
      for (const g of pieces.values()) g.dispose();
    }
  });
}
