import assert from 'node:assert/strict';
import test from 'node:test';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { TokyoRoofs } from '../src/game/three/period-city/tokyo-roofs';
import { portSkyline } from '../src/game/three/real/port-skyline';
import { Color } from 'three';

test('the customs mast stays on its motor room on both mirrored roofs', t => {
  const drive = localArcadeCourse(1);
  const { mesh } = portSkyline(courseDrawing(drive), drive.roadRevision);
  t.after(() => { mesh.material.dispose(); mesh.geometry.dispose(); });
  const { bay, position, light } = mesh.geometry.attributes;
  const runs = new Set<number>(), codes = new Set<number>();
  let plants = 0;
  for (let i = 0; i < position.count; i += 4) {
    const roof = bay.getZ(i);
    if (roof > -8 || roof <= -9) continue;
    const run = position.getX(i+2) - position.getX(i);
    runs.add(Math.sign(run));
    codes.add(roof);
    assert.equal(bay.getX(i), 0);
    assert.equal(bay.getX(i+2), 1);
    const mast = i + 4, lens = i + 8;
    for (const edge of [mast, mast + 2]) {
      const along = (position.getX(edge) - position.getX(i)) / run;
      assert.ok(along > .63 && along < .883);
    }
    assert.equal(position.getY(mast), position.getY(i+1));
    assert.equal(position.getY(lens), position.getY(mast+1));
    assert.equal(position.getZ(mast), position.getZ(i));
    assert.equal(position.getZ(lens), position.getZ(mast));
    assert.ok(light.getX(lens) > 1);
    plants++;
  }
  assert.equal(plants,12);
  assert.equal(runs.size,2);
  assert.equal(codes.size,4);
});

test('Tokyo roof signs carry a full print above two uprights, independent of bay count', t => {
  const roofs = new TokyoRoofs();
  const builder = new CityMeshBuilder(0,0);
  for (const width of [18,30,52]) {
    roofs.add({ x: width*10, z: -100 }, builder, width,20,78,new Color('#aa9999'),'flat',new Color('#ee4444'));
  }
  const {mesh} = roofs.build({x:0,z:0}, null);
  t.after(() => { mesh.material.dispose(); mesh.geometry.dispose(); });
  const { bay, position } = mesh.geometry.attributes;
  let signs = 0;
  for (let i = 0; i < position.count; i += 4) {
    if (bay.getZ(i) !== -2) continue;
    assert.deepEqual([0,1,2,3].map(j => [bay.getX(i+j),bay.getY(i+j)]), [[0,0],[0,1],[1,0],[1,1]]);
    for (const leg of [i-8,i-4]) {
      assert.equal(bay.getZ(leg),0);
      assert.ok(position.getY(leg) < position.getY(i) && position.getY(leg+1) >= position.getY(i));
    }
    signs++;
  }
  assert.equal(signs,3);
});
