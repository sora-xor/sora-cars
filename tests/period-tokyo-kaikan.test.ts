import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { periodStreetTrack } from '../src/game/street/period-road';
import { streetSampleIndexAtPosition } from '../src/game/street/track';
import { approachRailSpan } from '../src/game/three/infrastructure';
import { approachAt } from '../src/game/three/period-city/fixtures';
import { railStationCount } from '../src/game/three/real/road-furniture';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { createPeriodCityLayout, landmarkFootprint, periodCityPlantingClear, seeded, tokyoDistrictAt, type PeriodFootprint }
  from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { siteBoard } from '../src/game/three/period-city/signs';
import { realBearing, streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

const id = 'tokyo-1986', scene = streetScene(id)!;
const site = scene.landmarks.find(l => l.kind === 'tokyo-kaikan')!;

test('the drop-off meets the street through a break on the hall side alone', () => {
  const step = publishedStreetBundle(id).track.lengthMm / 1000;
  const spacing = step / railStationCount(step);
  const centre = site.p + site.approachOffset!;
  assert.equal(centre, 4612.4);
  const left = centre - site.approach! / 2, right = centre + site.approach! / 2;
  let first = Infinity, last = -Infinity;
  for (let i = Math.floor(left / spacing) - 1; i <= Math.ceil(right / spacing); i++) {
    const from = i * spacing, to = from + spacing, mid = (from + to) / 2;
    assert.ok(!approachAt(scene.landmarks, mid, 1, spacing / 2 + .1));
    const drive = approachAt(scene.landmarks, mid, -1, spacing / 2 + .1);
    const run = drive ? approachRailSpan(from, to, drive) : { from, to };
    if (!run) continue;
    assert.ok(run.to <= left || run.from >= right);
    if (run.to <= left) last = Math.max(last, run.to);
    else first = Math.min(first, run.from);
  }
  assert.ok(Math.abs(last - left + .1) < .001 && Math.abs(first - right - .1) < .001);
});

test('Tokyo Kaikan has a 31 m cornice, twelve glazed levels and a name visible on each street', () => {
  const b = new CityMeshBuilder(0, 0);
  buildLandmark(b, 'tokyo-kaikan', seeded(1971));
  const material = new MeshBasicMaterial(), meshes = b.finish();
  try {
    const objects = [...meshes.values()].map(g => new Mesh(g, material));
    for (const [key, g] of meshes) {
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      assert.ok(min.x >= -site.length / 2 && max.x <= site.length / 2 && min.z >= 0 && max.z <= site.depth, key);
      if (key === 'metal') assert.equal(max.y, 31);
    }
    const windows = meshes.get('glass')!, pos = windows.getAttribute('position'), normal = windows.getAttribute('normal');
    const heights = new Set<number>();
    for (let i = 0; i < pos.count; i++) {
      if (normal.getZ(i) !== -1) continue;
      heights.add(pos.getY(i));
      assert.ok(pos.getY(i) > 31 ? pos.getZ(i) > 10 : pos.getZ(i) < 1);
    }
    assert.equal(heights.size, 2 * 12);
    // Both saloons sit beside the entrance with an open passing lane.
    const overhead = (x: number, z: number) =>
      new Raycaster(new Vector3(x, 3, z), new Vector3(0, -1, 0)).intersectObjects(objects)[0]!.point.y;
    assert.ok(overhead(-26.85, 6.64) > 1.5);
    assert.ok(overhead(-26.85, 17) > 1.3);
    for (let z = 1; z < 50; z++) assert.ok(overhead(-30.5, z) < .1);
    const signs = meshes.get('sign')!, [u0, v0, u1, v1] = siteBoard('tokyoKaikan');
    const uv = [u0, v0, u1, v0, u1, v1, u0, v1].map(Math.fround);
    assert.deepEqual([...signs.getAttribute('uv').array], [...uv, ...uv]);
    for (const [eye, target] of [[new Vector3(-34, 1.4, -14), new Vector3(-25.86, 4.7, 17.5)],
      [new Vector3(-24, 1.4, -14), new Vector3(-15.7, 4.7, .49)]] as const) {
      const ray = new Raycaster(eye, target.clone().sub(eye).normalize());
      const first = ray.intersectObjects(objects)[0]?.object;
      assert.ok(first instanceof Mesh && first.geometry === signs);
    }
  } finally {
    material.dispose();
    for (const g of meshes.values()) g.dispose();
  }
});

function separate(a: PeriodFootprint, b: PeriodFootprint) {
  const radius = (f: PeriodFootprint, yaw: number) =>
    f.halfX * Math.abs(Math.cos(f.yaw - yaw)) + f.halfZ * Math.abs(Math.sin(f.yaw - yaw));
  return [a.yaw, b.yaw, a.yaw + Math.PI / 2, b.yaw + Math.PI / 2].some(yaw =>
    Math.abs((a.x - b.x) * Math.cos(yaw) - (a.z - b.z) * Math.sin(yaw)) > radius(a, yaw) + radius(b, yaw));
}

test('The second hall takes its place after the Imperial Theatre and clears both road widths', () => {
  assert.equal(site.side, -1);
  assert.ok(site.p > scene.landmarks.find(l => l.kind === 'kokusai')!.p && site.p < scene.landmarks.find(l => l.kind === 'meiji-seimei')!.p);
  assert.deepEqual(streetScene(id, true, true)!.landmarks.filter(l => l.kind === site.kind), [site]);
  const track = publishedStreetBundle(id).track;
  const pin = realBearing({ lon: track.originE7[0] / 1e7, lat: track.originE7[1] / 1e7 }, 35.677558, 139.761181);
  for (const road of [track, periodStreetTrack(track)]) {
    const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, y: s.elevationMm / 1000,
      z: s.northMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
    const course = { poses, length: road.lengthMm / 1000, circuit: true };
    const layout = createPeriodCityLayout(course, { ...scene, real: true, groundHeightAt: () => 0,
      districtAt: (p, side) => tokyoDistrictAt(road.samples[streetSampleIndexAtPosition(road, p * 1000)]!.sector, p, side) });
    const f = landmarkFootprint(course, site), c = Math.cos(f.yaw), s = Math.sin(f.yaw);
    // Match the along-street projection of the old building pin on the simplified road.
    assert.ok(Math.abs((pin.x - f.x) * c - (pin.z - f.z) * s) < 3);
    assert.ok(layout.lots.every(l => separate(l.footprint, f)));
    assert.ok(scene.landmarks.every(l => l === site || separate(landmarkFootprint(course, l), f)));
    for (let x = -f.halfX; x <= f.halfX; x++) for (let z = -f.halfZ; z <= f.halfZ; z++) {
      const wx = f.x + x * c + z * s, wz = f.z + z * c - x * s;
      assert.ok(roadPlantingClear(course, wx, wz, 2.5));
      assert.equal(periodCityPlantingClear(layout, wx, wz, .5), false);
    }
  }
});
