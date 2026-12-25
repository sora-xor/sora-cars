import assert from 'node:assert/strict';
import test from 'node:test';
import { periodStreetTrack } from '../src/game/street/period-road';
import { approachRailSpan } from '../src/game/three/infrastructure';
import { approachAt } from '../src/game/three/period-city/fixtures';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout, periodCityRouteFrame, poseAt } from '../src/game/three/period-city/layout';
import { courseStops, planStops, stopFurniture, stopPlantingClear } from '../src/game/three/period-city/noriba';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { GROUND_STRIDE, planGroundCover, type GroundSite } from '../src/game/three/real/nature-ground';
import { STREET_LAMP } from '../src/game/three/world-gi';
import { publishedStreetBundle } from './helpers/published-street';

function climb() {
  const road = periodStreetTrack(publishedStreetBundle('irohazaka-1986').track);
  const scene = streetScene(road.id, false, true)!;
  const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
    y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
  const course = { poses, circuit: false, length: poses.at(-1)!.p };
  const frame = periodCityRouteFrame(course, 50);
  return createPeriodCityLayout(course, {
    street: scene.street, crossings: scene.crossings, districtAt: () => 'forest', real: true,
    groundHeightAt(x, z) {
      const at = frame(x, z);
      return at ? poseAt(course, at.p).y - .08 : null;
    },
  });
}

test('mountain stops tie into the uphill walk, face the street and leave every road leg and lamp clear', () => {
  const layout = climb(), stops = planStops(layout), { course, chunkLength } = layout;
  assert.equal(stops.length, 3);
  for (const stop of stops) {
    const { x, y, z, yaw, p } = stop, c = Math.cos(yaw), s = Math.sin(yaw);
    const at = poseAt(course, p), owner = Math.floor(p / chunkLength);
    assert.ok(Math.abs((x - at.x) * s + (z - at.z) * c - at.width - 3.65) < .001);
    assert.ok(Math.abs(p - Math.round(p / STREET_LAMP.spacing) * STREET_LAMP.spacing) > 3);
    const calls: number[][] = [];
    for (const key of [owner - 1, owner, owner + 1]) {
      const origin = poseAt(course, key * chunkLength), b = new CityMeshBuilder(origin.x, origin.z);
      b.frame(x, y, z, yaw);
      for (const u of [0, 6]) b.plant(FLORA_KIND.bush, u, 0, -.6, 0, 1, 1, 1, 1, 42);
      stopFurniture(b, stops, key, chunkLength, (...args) => calls.push(args));
      assert.equal(b.flora.length, FLORA_STRIDE);
      assert.ok(Math.abs(b.flora[1]! + origin.x - x - 6 * c + .6 * s) < .001);
      if (key !== owner) { assert.equal(b.triangles, 0); continue; }
      assert.ok(Math.abs(b.wallLamps[0]! - x - 1.225 * c + .158 * s) < .001);
      assert.ok(Math.abs(b.wallLamps[1]! - y - 1.785) < .001);
      assert.ok(Math.abs(b.wallLamps[2]! - z + 1.225 * s + .158 * c) < .001);
      const parts = b.finish();
      assert.ok(parts.has('pool') && parts.has('stone') && parts.has('metal'));
      for (const part of parts.values()) {
        const pos = part.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          assert.ok(roadPlantingClear(course, origin.x + pos.getX(i), origin.z + pos.getZ(i), 1.5));
          assert.ok(Math.abs(pos.getY(i) - y) < 1);
        }
        part.dispose();
      }
    }
    assert.deepEqual(calls, [[x, y, z, yaw]]);
  }
});

test('missing terrain, high banks, driveways and unrecognised streets leave no platform', () => {
  const layout = climb(), stops = planStops(layout);
  const absent = () => null;
  assert.deepEqual(planStops({ ...layout, groundHeightAt: absent, vegetationGroundHeightAt: absent }), []);
  assert.deepEqual(planStops({ ...layout, groundHeightAt: () => 2500 }), []);
  assert.deepEqual(planStops({ ...layout, street: { footbridges: [], guides: [] } }), []);
  const approaches = stops.flatMap(({ p }) => ([-1, 1] as const).map(side => ({ p, side, approach: 6 })));
  assert.deepEqual(planStops({ ...layout, street: { ...layout.street, approaches } }), []);
  assert.equal(courseStops(layout.course).length, 0);
});

test('the ground cover and guardrails share each accepted boarding point and leave the other bank intact', () => {
  const layout = climb(), { course } = layout;
  const stops = planStops(layout);
  assert.equal(courseStops(course), stops);
  for (const stop of stops) {
    const { p, side, x, z, yaw } = stop;
    const site: GroundSite = {
      ...course, from: p - 8, to: p + 8, season: 'autumn', pose: at => poseAt(course, at),
      groundAt: layout.groundHeightAt, cover: () => 'wood', clear: (wx, wz, r) => stopPlantingClear(stops, wx, wz, r),
    };
    const cover = planGroundCover(site);
    assert.ok(cover.length > 0 && cover.length < planGroundCover({ ...site, clear: () => true }).length);
    for (let i = 0; i < cover.length; i += GROUND_STRIDE) {
      const dx = cover[i]! - x, dz = cover[i + 2]! - z;
      const u = dx * Math.cos(yaw) - dz * Math.sin(yaw), v = dx * Math.sin(yaw) + dz * Math.cos(yaw);
      assert.ok(Math.abs(u) > 1.92 || v > .67 || v < -2.02);
    }
    assert.equal(approachAt(stops, p, -side, 0), undefined);
    assert.equal(approachAt(stops, p, side, 0), stop);
    for (let q = Math.floor((p - 7) / 5) * 5; q < p + 7; q += 5) {
      const rail = approachRailSpan(q, q + 5, stop);
      if (rail) assert.ok(rail.to < p - 3 || rail.from > p + 3);
    }
  }
});
