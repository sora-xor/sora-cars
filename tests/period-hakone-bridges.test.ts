import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { arcadeDriveCourse, courseDrawing } from '../src/game/drive/course';
import { crossingRailSpan } from '../src/game/three/infrastructure';
import { approachAt, fixtureStation } from '../src/game/three/period-city/fixtures';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder, PAPER_LIGHT, ROUND_LAMP } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, mountainDeckSection, poseAt } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { buildRoadStructures } from '../src/game/three/period-city/road-structures';
import { siteBoard } from '../src/game/three/period-city/signs';
import { riverSection } from '../src/game/three/period-city/yumoto-river';

const drive = arcadeDriveCourse(0, undefined, true);
const course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const scene = arcadePeriodScenery(0, undefined, true);
const layout = createPeriodCityLayout(course, { ...scene, real: true, groundHeightAt: () => null });
const drives = layout.street.approaches!;

test('only the period Hakone road lowers the right kerb for Shin-Asahi and clears fixtures from the tied arches', () => {
  const previous = arcadePeriodScenery(0);
  assert.equal(previous.street?.approaches, undefined);
  assert.ok(previous.crossings.every(c => !c.rail));
  assert.deepEqual(drives, [
    { p: 457, side: -1, approach: 20 }, { p: 523, side: -1, approach: 20 },
    { p: 1010, side: 1, approach: 7 }, { p: 1883.5, side: -1, approach: 10 },
    { p: 4165, side: -1, approach: 5.5 }, { p: 4457, side: 1, approach: 7 },
    { p: 6000, side: 1, approach: 7 }, { p: 6240, side: -1, approach: 8 },
    { p: 6370, side: 1, approach: 7 }, { p: 6350, side: -1, approach: 14 },
  ]);
  for (const p of [448, 457, 466, 514, 523, 532]) {
    assert.ok(approachAt(drives, p, -1, 0));
    assert.ok(!approachAt(drives, p, 1, 0));
    assert.equal(fixtureStation(p, -1, [], layout.crossings, drives), null);
  }
  for (const c of layout.crossings) {
    assert.equal(c.rail, 'concrete');
    const lo = c.p - c.half!, hi = c.p + c.half!;
    for (let p = lo; p <= hi; p++) {
      const at = poseAt(course, p);
      assert.deepEqual(mountainDeckSection(layout.crossings, p, at.width), { asphalt: at.width, kerb: 1.67 });
      for (const side of [-1, 1]) assert.equal(fixtureStation(p, side, [], layout.crossings, drives), null);
    }
    for (let p = lo - 7; p < hi + 6; p += 5) {
      const span = crossingRailSpan(p, 5, [], true, 0, layout.crossings);
      assert.ok(!span || span.to <= lo || span.from >= hi);
    }
  }
});

for (const [p, name] of [[490, 'asahiBashi'], [970, 'chitoseBashi']] as const) {
  test(name + ' has supported piers, water beneath the deck and unobstructed approaches', () => {
    const at = poseAt(course, p), b = new CityMeshBuilder(at.x, at.z);
    buildRoadStructures(b, layout, p - 1, p);
    buildOpenGround(b, layout, p - 1, p);
    assert.equal(b.triangles, 0);
    buildRoadStructures(b, layout, p, p + 1);
    buildOpenGround(b, layout, p, p + 1);
    assert.equal(b.beacons.length, 4 * 7);
    assert.equal(b.wallLamps.length, 4 * 5);
    assert.ok(b.flora.length > 30 * FLORA_STRIDE);
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE)
      assert.ok(roadPlantingClear(course, at.x + b.flora[i + 1]!, at.z + b.flora[i + 3]!, 4.5));

    const pieces = b.finish(), uv = pieces.get('sign')!.getAttribute('uv'), [u, v, u1, v1] = siteBoard(name);
    assert.equal(uv.count, 4 * 4);
    for (let i = 0; i < uv.count; i++) {
      assert.ok(uv.getX(i) >= u && uv.getX(i) <= u1);
      assert.ok(uv.getY(i) >= v - 1e-6 && uv.getY(i) <= v1 + 1e-6);
    }

    // A flat lamp colour drew Chitose-bashi's lanterns as blank white boxes. Every pane carries the paper lamp's
    // coordinates, so it is shaded from its bulb; Shin-Asahi's opal globes stay round lamps.
    const lamp = pieces.get('lamp')!.getAttribute('uv');
    assert.ok(lamp.count > 0);
    for (let i = 0; i < lamp.count; i++) {
      if (p === 490) assert.equal(lamp.getX(i), ROUND_LAMP);
      else assert.ok(lamp.getY(i) <= -2 * PAPER_LIGHT.andon && lamp.getY(i) >= -2 * PAPER_LIGHT.andon - 1);
    }

    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const meshes = [...pieces.values()].map(g => new THREE.Mesh(g, material));
    const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
    function sample(station: number, across: number) {
      const a = poseAt(course, station);
      ray.set(new THREE.Vector3(a.x - at.x + Math.cos(a.heading) * across, a.y + 12,
        a.z - at.z - Math.sin(a.heading) * across), down);
      return ray.intersectObjects<THREE.Mesh>(meshes);
    }
    for (const x of [-9, -4, 0, 4, 9]) {
      const water = sample(p, x).find(hit => hit.object.geometry === pieces.get('water'));
      assert.ok(water && water.point.y < at.y - 6);
    }
    if (p === 490) {
      const mouth = riverSection(course, 435), water = pieces.get('water')!.getAttribute('position');
      for (const u of [0, 1]) {
        const [x, y, z] = mouth.water(u);
        let gap = Infinity;
        for (let i = 0; i < water.count; i++)
          gap = Math.min(gap, Math.hypot(water.getX(i) + at.x - x, water.getY(i) - y, water.getZ(i) + at.z - z));
        assert.ok(gap < .001, 'the crossing and Yumoto river meet at bank ' + u);
      }
    }
    // The terrain cut fans back over the Chitose approach. A triangle can
    // cross the whole road even when all three corners lie beyond the kerb.
    for (let s = p - 45; s <= p + 45; s += 2) {
      const h = poseAt(course, s);
      for (const x of [-h.width, 0, h.width]) {
        const top = sample(s, x)[0];
        assert.ok(!top || top.point.y < h.y - .02, 'intrusion at ' + s + ' m');
      }
      if (p === 490 && Math.abs(s - p) <= 41) {
        const merge = Math.max(0, (Math.abs(s - p) - 21) / 22);
        const centre = 7.7 * (1 - merge) + .48 * merge;
        const top = sample(s, -(h.width + centre))[0];
        assert.ok(top && Math.abs(top.point.y - h.y) < .14, 'gap in the adjacent carriageway at ' + s + ' m');
      }
    }
    const half = p === 490 ? 20 : 13;
    for (const end of [-1, 1]) {
      const base = sample(p + end * half, 0);
      assert.ok(base.some(hit => hit.object.geometry === pieces.get('granite') && hit.point.y < at.y - 3));
    }
    material.dispose();
    for (const g of pieces.values()) g.dispose();
  });
}
