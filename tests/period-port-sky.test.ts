import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, PerspectiveCamera, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { arcadePeriodScenery, createPeriodCityLayout, landmarkFootprint, poseAt, seeded } from '../src/game/three/period-city/layout';
import { illustratedPort } from '../src/game/three/period-city/port-fronts';
import { PeriodSky } from '../src/game/three/period-city/sky';

test('the ticket hall and platform lights stay behind the Sakuragichō canopy', t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  for (const style of ['real', 'clean'] as const) {
    setPicture(style);
    const b = new CityMeshBuilder(0, 0);
    const before = b.print;
    buildLandmark(b, 'sakuragicho-station', seeded(1986));
    assert.deepEqual(b.print, before);
    const parts = b.finish();
    t.after(() => { for (const part of parts.values()) part.dispose(); });
    assert.equal(parts.has('shop'), style === 'real');
    if (style !== 'real') continue;
    const hall = parts.get('shop')!, lamps = parts.get('lamp')!;
    hall.computeBoundingBox();
    lamps.computeBoundingBox();
    assert.ok(hall.boundingBox!.min.z > 1.7);
    assert.ok(lamps.boundingBox!.min.z > -3.2, 'nameboard leaves the street clear');
    assert.ok(lamps.boundingBox!.max.z > 23, 'viaduct bays carry lights');
  }
});

test('Harbor Run keeps the broadcast ship clear of the crossing beams on Sakuragichō station', t => {
  const previous = getPicture();
  setPicture('real');
  t.after(() => setPicture(previous));
  const drive = localArcadeCourse(1);
  const course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
  const plan = illustratedPort(arcadePeriodScenery(1, drive.roadRevision, drive.periodWidths));
  const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: () => 0 });
  const camera = new PerspectiveCamera(48, 16 / 9, .1, 600);
  camera.position.set(-4, 2.5, 25);
  camera.lookAt(-4, -.5, 125);
  camera.updateMatrixWorld();
  const sky = new PeriodSky(layout, null);
  t.after(() => sky.dispose());
  const station = layout.landmarks.find(l => l.kind === 'sakuragicho-station')!;
  const tower = landmarkFootprint(course, station);
  const orbit = layout.street.airship!;
  const ship = new Vector3(orbit.left + 8, orbit.height, orbit.forward).project(camera);
  assert.ok(ship.x < -.1 && ship.x > -.5 && ship.y > .35 && ship.y < .8);
  const beams = sky.group.children.filter((child): child is Mesh =>
    child instanceof Mesh && child.material.name === 'period-sky-searchlights').slice(0, 2);
  sky.update(camera.position, 30, 0, 1);
  assert.equal(beams.length, 2);
  for (const beam of beams) {
    const { x, y, z } = beam.position;
    assert.ok(Math.hypot(x - tower.x, z - tower.z) < station.depth / 2);
    assert.ok(Math.abs(y - poseAt(course, station.p).y - 15.3) < .3);
  }
  const direction = (m: Mesh) => new Vector3(0, 22, 0).applyQuaternion(m.quaternion).add(m.position).project(camera);
  const opening = beams.map(direction);
  assert.ok(opening[0]!.x < opening[1]!.x && opening[1]!.x < ship.x - .08);
  sky.update(camera.position, 30, 7, 1);
  assert.ok(direction(beams[0]!).x > direction(beams[1]!).x);
  sky.update(camera.position, 30, 7, 0);
  assert.ok(beams.every(m => !m.visible));
});
