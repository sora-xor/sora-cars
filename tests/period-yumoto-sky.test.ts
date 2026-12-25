import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, PerspectiveCamera, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { PeriodSky } from '../src/game/three/period-city/sky';

test('the Yumoto broadcast station and both sweeping beams are in the sky above the starting grid', () => {
  const drive = localArcadeCourse(0);
  const course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
  const plan = illustratedApproach(arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths), 0);
  const layout = createPeriodCityLayout(course, { ...plan, groundHeightAt: () => 0, real: true });
  const camera = new PerspectiveCamera(48, 16 / 9, .1, 600);
  camera.position.set(2.24, 2.47, 26.69);
  camera.lookAt(5.24, -.53, 126.69);
  camera.updateMatrixWorld();
  const station = layout.street.airship!;
  const ship = new Vector3(station.left, station.height, station.forward).project(camera);
  assert.ok(Math.abs(ship.x) < .24 && ship.y > .35 && ship.y < .85);
  const previous = getPicture();
  setPicture('real');
  const sky = new PeriodSky(layout, null);
  try {
    sky.update(camera.position, 30, 0, 1);
    const pair = sky.group.children.filter((m): m is Mesh =>
      m instanceof Mesh && m.material.name === 'period-sky-searchlights').slice(0, 2);
    assert.equal(pair.length, 2);
    const aim = (m: Mesh) => new Vector3(0,72,0).applyQuaternion(m.quaternion).add(m.position).project(camera);
    const ends = pair.map(aim);
    assert.ok(ends.every(p => Math.abs(p.x) < .65 && p.y > .4 && p.y < 1));
    assert.ok(ends[1]!.x - ends[0]!.x > .15);
    sky.update(camera.position, 30, 6, 1);
    assert.ok(aim(pair[0]!).x > aim(pair[1]!).x);
    sky.update(camera.position, 30, 6, 0);
    assert.ok(pair.every(m => !m.visible));
  } finally {
    sky.dispose();
    setPicture(previous);
  }
});
