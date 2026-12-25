import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { arcadeDriveCourse, courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { fixtureStation } from '../src/game/three/period-city/fixtures';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityPlantingClear, poseAt } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { streetCrossings } from '../src/game/three/period-city/street';

const drive = localArcadeCourse(2), poses = courseDrawing(drive);
const course = { poses, length: drive.finish, circuit: false };
const plan = illustratedApproach(arcadePeriodScenery(2, drive.roadRevision, drive.periodWidths), 2);
const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: (_x, z) => poseAt(course, z).y - .08 });
const stations = layout.landmarks.filter(l => l.kind === 'nikko-station' || l.kind === 'tobu-nikko-station');

test('Route 119 keeps the two railway squares uphill on the right and leaves the Daiya at Shinkyō', () => {
  assert.equal(stations.length, 2);
  // The road crosses the Daiya before turning west, at trace metre 1860.
  assert.equal(plan.crossings.find(c => c.kind === 'shinkyo')?.p, 1860 - 100);
  assert.equal(arcadePeriodScenery(2).crossings.find(c => c.kind === 'shinkyo')?.p, 1830);
  assert.ok(plan.street?.nikkoStations && !plan.street.riverside);
  const archive = arcadeDriveCourse(2);
  assert.equal(illustratedApproach(arcadePeriodScenery(2, archive.roadRevision, archive.periodWidths), 2).districtAt(37, -1), 'ravine');
  for (const site of stations) {
    const p = site.p + site.approachOffset!, half = site.approach! / 2;
    assert.equal(site.side, -1);
    assert.equal(layout.districtAt(p, -1), 'nikko');
    assert.ok(streetCrossings(layout).every(z => z + 4 < p - half || z > p + half));
    for (let along = p - half + 1; along < p + half; along += 2) {
      assert.equal(fixtureStation(along, -1, [], [], stations), null);
      const at = poseAt(course, along);
      for (let d = 1; d < site.clearance; d += 3) {
        assert.ok(!periodCityPlantingClear(layout, at.x - Math.cos(at.heading) * (at.width + d),
          at.z + Math.sin(at.heading) * (at.width + d), 1), site.kind + ' drive at ' + along + ' / ' + d);
      }
    }
  }
});

test('station drives meet the sloping kerb, with the clock and lodge behind the turning circles', t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  setPicture('real');
  const material = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => material.dispose());
  for (const site of stations) {
    const b = new CityMeshBuilder(0, 0), summer = new CityMeshBuilder(0, 0);
    buildOpenGround(b, layout, site.p - 1, site.p);
    assert.equal(b.triangles, 0, 'one copy at the chunk seam');
    buildOpenGround(b, layout, site.p, site.p + 1);
    buildOpenGround(summer, { ...layout, course: { ...course, storySummer: true } }, site.p, site.p + 1);
    const meshes = b.finish();
    for (const mesh of [...meshes.values(), ...summer.finish().values()]) t.after(() => mesh.dispose());
    for (const key of ['ground', 'stone', 'shop', 'lamp', 'roof', 'glass', 'sign'] as const) assert.ok(meshes.has(key));
    const road = new Mesh(meshes.get('ground')!, material);
    for (const offset of [-5, 0, 5]) {
      const a = poseAt(course, site.p + site.approachOffset! + offset);
      for (let d = .6; d < site.clearance; d += .75) {
        const ray = new Raycaster(new Vector3(a.x - (a.width + d) * Math.cos(a.heading), 20,
          a.z + (a.width + d) * Math.sin(a.heading)), new Vector3(0, -1, 0));
        const h = ray.intersectObject(road)[0]?.point.y;
        assert.ok(h !== undefined && h >= a.y - .03 && (d > 1 || h < a.y + .07), site.kind + ' ramp at ' + d);
      }
    }
    const a = poseAt(course, site.p), roof = meshes.get('roof')!.getAttribute('position');
    let peak = -Infinity, setback = 0;
    for (let i = 0; i < roof.count; i++) if (roof.getY(i) > peak) {
      peak = roof.getY(i);
      setback = (a.x - roof.getX(i)) * Math.cos(a.heading) + (roof.getZ(i) - a.z) * Math.sin(a.heading) - a.width;
    }
    assert.ok(setback >= (site.kind === 'nikko-station' ? 80 : 55) && setback < site.clearance + site.depth);
    let spring = 0;
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      const x = b.flora[i + 1]!, z = b.flora[i + 3]!;
      assert.ok(roadPlantingClear(course, x, z, 3));
      if (b.flora[i] === FLORA_KIND.sakura) spring++;
      assert.notEqual(summer.flora[i], FLORA_KIND.sakura);
    }
    assert.equal(spring, 2);
  }
});
