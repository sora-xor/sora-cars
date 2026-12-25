import assert from 'node:assert/strict';
import test from 'node:test';
import { courseDrawing } from '../src/game/drive/course';
import { arcadeCourse, localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { buildLot } from '../src/game/three/period-city/buildings';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { illustratedPort } from '../src/game/three/period-city/port-fronts';
import { lateRoomDecode } from '../src/game/three/period-city/window-suites';

for (const drive of [localArcadeCourse(1), arcadeCourse(1)]) {
  test('Kannai office ends retain their original glazing and batches on ' + (drive.roadRevision ?? 'Harbor Run'), t => {
    const picture = getPicture();
    t.after(() => setPicture(picture));
    setPicture('real');
    const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
    const options = illustratedPort(arcadePeriodScenery(1, drive.roadRevision, drive.periodWidths));
    const city = createPeriodCityLayout(course, { ...options, real: true, groundHeightAt: () => 0 });
    const lots = city.lots.filter(l => l.character === 'kannai' && l.p >= 300 && l.p < 340);
    assert.equal(lots.length, 8);
    const build = (inland: boolean) => {
      const b = new CityMeshBuilder(0, 0);
      // Move only the course address, leaving the lot seeds, dimensions,
      // world frames and all eight existing window grids unchanged.
      for (const lot of lots) buildLot(b, inland ? { ...lot, p: lot.p + 80 } : lot, []);
      const geometry = b.finish();
      t.after(() => { for (const g of geometry.values()) g.dispose(); });
      return { b, geometry };
    };
    const bare = build(true), quay = build(false);
    assert.deepEqual(new Set(quay.geometry.keys()), new Set(bare.geometry.keys()));
    assert.ok(quay.b.triangles - bare.b.triangles < 4100);
    assert.ok(quay.b.beacons.length > bare.b.beacons.length);
    assert.ok(quay.b.wallLamps.length > bare.b.wallLamps.length);
    const glass = quay.geometry.get('glass')!.attributes;
    assert.deepEqual(glass.position.array, bare.geometry.get('glass')!.attributes.position.array);
    let lit = 0, dark = 0;
    for (let i = 0; i < glass.cityWindow.count; i += 4) {
      const { rank } = lateRoomDecode(glass.cityWindow.getX(i));
      if (rank === undefined) continue;
      if (rank < 1) lit++; else dark++;
    }
    assert.ok(lit > dark && dark > lit * .2, 'lit floors interspersed with closed offices');
  });
}
