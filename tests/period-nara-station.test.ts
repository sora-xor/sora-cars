import assert from 'node:assert/strict';
import test from 'node:test';
import { Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { periodStreetTrack } from '../src/game/street/period-road';
import { approachRailSpan } from '../src/game/three/infrastructure';
import { approachAt, fixtureStation } from '../src/game/three/period-city/fixtures';
import { PeriodPeople } from '../src/game/three/period-city/people';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { createPeriodCityLayout, landmarkFootprint, periodCityPlantingClear, poseAt, seeded } from '../src/game/three/period-city/layout';
import { buildRoadStructures } from '../src/game/three/period-city/road-structures';
import { siteBoard } from '../src/game/three/period-city/signs';
import { SPRITE_LAYOUT } from '../src/game/three/period-city/street-sprites';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

const id = 'nara-1986', scene = streetScene(id)!, site = scene.landmarks.find(l => l.kind === 'nara-station')!;

test('Nara’s station roof, platform, rail corridor and crossing gates align in both street layouts', () => {
  const source = publishedStreetBundle(id).track;
  for (const road of [source, periodStreetTrack(source)]) {
    const poses = road.samples.filter(s => s.progressMm <= 250000).map(s => ({
      p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
      y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6,
    }));
    const course = { length: poses.at(-1)!.p, circuit: false, poses };
    const layout = createPeriodCityLayout(course, { street: scene.street, landmarks: [site], groundHeightAt: () => 66 });
    const crossing = scene.street!.arches!.find(a => a.kind === 'level-crossing')!;
    const at = poseAt(course, crossing.p), lot = landmarkFootprint(course, site), yaw = at.heading - crossing.skew!;
    const b = new CityMeshBuilder(0, 0);
    b.frame(lot.x - Math.sin(lot.yaw) * lot.halfZ, 0, lot.z - Math.cos(lot.yaw) * lot.halfZ, lot.yaw);
    buildLandmark(b, 'nara-station', seeded(1934));
    const hall = b.finish();
    const r = new CityMeshBuilder(0, 0);
    buildRoadStructures(r, layout, 0, 150);
    const railway = r.finish();
    try {
      const top = hall.get('metal')!.getAttribute('position'), expected = poseAt(course, 71);
      let finial = 0;
      for (let i = 0; i < top.count; i++) if (top.getY(i) > 20) {
        assert.ok(Math.abs(top.getX(i) - expected.x) < 2 && Math.abs(top.getZ(i) - expected.z + 48) < 2);
        finial++;
      }
      assert.ok(finial > 0);
      // Project the straight platform edge onto the track normal. Both ends
      // should be the same distance from the centre of the nearest line.
      const stone = hall.get('stone')!.getAttribute('position'), setbacks = [];
      for (let i = 0; i < stone.count; i++) if (Math.abs(stone.getY(i) - 1.02) < .01) {
        setbacks.push((stone.getX(i) - at.x) * Math.sin(yaw) + (stone.getZ(i) - at.z) * Math.cos(yaw) - 3.8);
      }
      assert.ok(setbacks.length && Math.min(...setbacks) > 1.4 && Math.min(...setbacks) < 3.2);
      for (let u = -92; u <= 50; u += 4) {
        assert.ok(!periodCityPlantingClear(layout, at.x + u * Math.cos(yaw), at.z - u * Math.sin(yaw), .1), 'open rail corridor at ' + u);
      }
      // The opposite kerbs cross the same oblique line at different chainages.
      for (const side of [-1, 1]) {
        const centre = at.p + side * (at.width + .6) * Math.tan(crossing.skew!);
        assert.equal(fixtureStation(centre, side, [], [], layout.railApproaches), null);
        for (let p = 40; p < 80; p += 5) {
          const gap = approachAt(layout.railApproaches, p + 2.5, side, 2.6);
          const span = gap ? approachRailSpan(p, p + 5, gap) : { from: p, to: p + 5 };
          if (span) assert.ok(span.to < centre - 7 || span.from > centre + 7);
        }
      }
      const people = new PeriodPeople(), matrix = new Matrix4();
      for (const time of [0, 4.25, 11, 17.8]) {
        people.update(layout, at.p, time);
        assert.ok(people.mesh.count > 0);
        for (let i = 0; i < people.mesh.count; i++) {
          people.mesh.getMatrixAt(i, matrix);
          const person = new Vector3().setFromMatrixPosition(matrix);
          const offset = (person.x - at.x) * Math.sin(yaw) + (person.z - at.z) * Math.cos(yaw);
          if (Math.abs(offset) > 7) continue;
          const cell = people.mesh.geometry.getAttribute('spriteA');
          assert.equal(cell.getY(i), SPRITE_LAYOUT.rider, 'spectator between the gates');
          assert.ok(Math.abs(person.y - at.y - .036) < .01, 'rider above crossing planks');
        }
      }
      const gates = railway.get('metal')!.getAttribute('position');
      let count = 0;
      for (let i = 0; i < gates.count; i++) {
        const y = gates.getY(i) - at.y;
        if (y < .1 || y > 5.3) continue;
        const lateral = (gates.getX(i) - at.x) * Math.cos(at.heading) - (gates.getZ(i) - at.z) * Math.sin(at.heading);
        assert.ok(Math.abs(lateral) > at.width + .25, 'gate or mast in a traffic lane');
        count++;
      }
      assert.ok(count);
    } finally {
      for (const g of [...hall.values(), ...railway.values()]) g.dispose();
    }
  }
});

test('Nara’s station name faces the east plaza and the north approach, and plants root in the raised beds', () => {
  const b = new CityMeshBuilder(0, 0);
  buildLandmark(b, 'nara-station', seeded(1934));
  const meshes = b.finish(), material = new MeshBasicMaterial();
  const objects = [...meshes.values()].map(g => new Mesh(g, material));
  try {
    for (const [key, g] of meshes) {
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      assert.ok(min.x >= -site.length / 2 && max.x <= site.length / 2 && min.z >= 0 && max.z <= site.depth, key);
    }
    const sign = meshes.get('sign')!, uv = sign.getAttribute('uv'), pos = sign.getAttribute('position');
    for (const [board, approach] of [['naraStation', 104], ['naraStationEnglish', 79]] as const) {
      const [u, v] = siteBoard(board).map(Math.fround);
      const i = [0, 4].find(i => uv.getX(i) === u && uv.getY(i) === v);
      assert.ok(i !== undefined);
      const centre = new Vector3().fromBufferAttribute(pos, i).lerp(new Vector3().fromBufferAttribute(pos, i + 2), .5);
      const eye = new Vector3(51, 3.35, approach);
      const hit = new Raycaster(eye, centre.clone().sub(eye).normalize()).intersectObjects<Mesh>(objects)[0]!;
      assert.ok(hit.object.geometry === sign && hit.point.distanceTo(centre) < .01, board + ' hidden at ' + hit.point.toArray());
    }
    let trees = 0;
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      const [kind, x, y, z] = b.flora.slice(i, i + 4);
      assert.ok(x < site.length / 2 - 4 && x > -site.length / 2 && z > 0 && z < site.depth);
      const hit = new Raycaster(new Vector3(x, y + .2, z), new Vector3(0, -1, 0)).intersectObjects<Mesh>(objects)[0]!;
      assert.ok(hit.object.geometry === meshes.get('ground') && Math.abs(hit.point.y - y) < .015);
      if (kind === FLORA_KIND.maple) trees++;
    }
    assert.ok(trees);
  } finally {
    for (const g of meshes.values()) g.dispose();
    material.dispose();
  }
});
