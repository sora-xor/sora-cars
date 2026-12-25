import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { runnerImport } from 'vite';
import { periodStreetTrack } from '../src/game/street/period-road';
import { streetSampleIndexAtPosition } from '../src/game/street/track';
import { createGroundHeightSampler } from '../src/game/three/ground-sampler';
import { fixtureStation } from '../src/game/three/period-city/fixtures';
import { createPeriodCityLayout, periodCityGroundCut, periodCityOpenRuns, periodCityPlantingClear, poseAt, type PeriodSide } from '../src/game/three/period-city/layout';
import { PeriodPeople } from '../src/game/three/period-city/people';
import { streetCrossings } from '../src/game/three/period-city/street';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { plantingSite } from '../src/game/three/period-planting';
import { createRealStreetTree, kerbBedFootprint, setKerbTree } from '../src/game/three/real/nature-trees';
import { KIND_SIZE, parkedSpots, type ParkedSpot, type RoadsidePost } from '../src/game/three/real/parked-spots';
import { createUrbanGround } from '../src/game/three/urban-ground';
import { courseGiLampHeads } from '../src/game/three/world-gi';
import { publishedStreetBundle } from './helpers/published-street';

function tokyo() {
  const id = 'tokyo-1986';
  const track = periodStreetTrack(publishedStreetBundle(id).track), scene = streetScene(id, false, true)!;
  const poses = track.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
    y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * 2 * Math.PI / 1e6 }));
  const course = { length: track.lengthMm / 1000, circuit: track.topology === 'circuit', poses };
  const districtAt = (p: number, side: PeriodSide) => {
    const d = scene.districts[track.samples[streetSampleIndexAtPosition(track, p * 1000)]!.sector]!;
    return scene.overrides?.find(o => o.side === side && o.from <= p && p < o.to)?.district ?? (side === 1 ? d.left : d.right);
  };
  const open = periodCityOpenRuns(course, districtAt);
  const mesh = createUrbanGround(poses, new THREE.MeshBasicMaterial(),
    periodCityGroundCut(course, open, scene.crossings, scene.street?.forestBanks, scene.street?.canals ?? []));
  return createPeriodCityLayout(course, { ...scene, real: true, open, groundHeightAt: createGroundHeightSampler(mesh), districtAt });
}

const layout = tokyo(), course = layout.course;
const crossings = streetCrossings(layout);

test('Tokyo parking leaves the actual pole and lamp bases clear without losing neighbouring spaces', async t => {
  const { module: { createRoadsideInfrastructure } } = await runnerImport<typeof import('../src/game/three/infrastructure')>(
    fileURLToPath(new URL('../src/game/three/infrastructure.ts', import.meta.url)));
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  const posts: RoadsidePost[] = [];
  const station = (p: number, side: number) => fixtureStation(p, side, crossings, [], layout.landmarks, course.length);
  createRoadsideInfrastructure(course.poses.filter(at => at.p < 250), true, false, undefined,
    p => station(p, -1) !== p, [], [], posts);
  const poles = posts.length;
  courseGiLampHeads(course, p => poseAt(course, p), station, posts);
  const before = parkedSpots(layout), after = parkedSpots(layout, posts);
  // The original p192 lot puts a brown kei across the 200 m pole. The
  // neighbouring shop's scooter at the 38 m lot overlaps a lamp.
  const overlaps = (spot: ParkedSpot, post: RoadsidePost) => {
    const [w, l] = KIND_SIZE[spot.kind];
    const local = new THREE.Vector3(post.x - spot.x, 0, post.z - spot.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), -spot.yaw);
    return Math.hypot(Math.max(0, Math.abs(local.x) - w), Math.max(0, Math.abs(local.z) - l)) < .23;
  };
  assert.ok(before.some(car => car.kind === 'kei' && Math.abs(car.p - 192) < 1 && posts.slice(0, poles).some(base => overlaps(car, base))));
  assert.ok(before.some(car => car.kind === 'scooter' && Math.abs(car.p - 38) < 1 && posts.slice(poles).some(base => overlaps(car, base))));
  assert.deepEqual(after, before.filter(car => !posts.some(base => overlaps(car, base))));
  assert.ok(after.length > .9 * before.length);
});

test('Tokyo spectators, cyclists and their shadows pass behind the rendered azalea beds on either side', () => {
  const tree = createRealStreetTree(3, ['keyaki']);
  const step = course.length / Math.ceil(course.length / 15);
  const clear = (x: number, z: number, r: number) => periodCityPlantingClear(layout, x, z, r);
  const beds = ([[1, 1], [2, 1], [4, -1], [5, -1]] as const).map(([station, side]) => {
    const site = plantingSite(station, side, 'avenue'), p = station * step + (side > 0 ? 7.5 : 0) + site.shift * 1.2;
    const at = poseAt(course, p), lateral = side * (at.width + 1.15);
    tree.position.set(at.x + lateral * Math.cos(at.heading), at.y, at.z - lateral * Math.sin(at.heading));
    tree.rotation.y = at.heading + site.yaw;
    tree.scale.setScalar(.61 + .2 * site.growth);
    assert.ok(setKerbTree(tree, 'keyaki', site.yaw, p, crossings, clear, course.length));
    return kerbBedFootprint(tree, site.yaw);
  });
  const people = new PeriodPeople(), m = new THREE.Matrix4();
  const feet = (mesh: THREE.InstancedMesh) => Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, m);
    return new THREE.Vector3().setFromMatrixPosition(m);
  });
  function blocked(v: THREE.Vector3) {
    return beds.some(b => Math.abs((v.x - b.x) * b.dx + (v.z - b.z) * b.dz) < b.half
      && Math.abs((v.x - b.x) * b.dz - (v.z - b.z) * b.dx) < b.depth + .2);
  }
  people.update(layout, 0, 0);
  const before = feet(people.mesh);
  assert.ok(before.filter(blocked).length >= 4);
  people.setKerbBeds(beds);
  for (const time of [0, 1, 2, 6, 14, 19]) {
    people.update(layout, 0, time);
    const cast = feet(people.mesh), shadows = feet(people.shadows);
    assert.equal(cast.filter(blocked).length, 0);
    if (!time) assert.equal(cast.length, before.length);
    for (const [i, v] of cast.entries()) {
      assert.ok(v.distanceTo(shadows[i]!) < .016);
      if (!time && blocked(before[i]!)) assert.ok(Math.abs(layout.groundHeightAt(v.x, v.z)! - v.y) < .01);
    }
  }
  people.setKerbBeds([]);
  people.update(layout, 0, 0);
  assert.deepEqual(feet(people.mesh), before);
  // Crossing the start line must not displace a fan by the difference
  // between a whole number of six-metre crowd stations and the lap length.
  people.update(layout, course.length, 0);
  const finish = feet(people.mesh);
  for (const v of before.filter(blocked)) assert.ok(finish.some(point => point.distanceTo(v) < .001));
});
