import assert from 'node:assert/strict';
import test from 'node:test';
import { arcadeCourse, localArcadeCourse } from '../src/game/drive/setup';
import { courseDrawing } from '../src/game/drive/course';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { portFronts, illustratedPort } from '../src/game/three/period-city/port-fronts';
import { warehouseEnd } from '../src/game/three/period-city/warehouse-ends';
import { portSkyline } from '../src/game/three/real/port-skyline';

test('warehouse fittings face approaching traffic and fit inside the measured alley', () => {
  for (const side of [-1, 1] as const) for (const brick of [false, true]) {
    const yaw = side * .82, x = 109, z = 701;
    const lot = {
      side, x, z, yaw, width: 21, depth: 19, base: 2.5, rise: .1,
      id: 'test', seed: 377, typology: 'warehouse', district: 'freight-yard', row: 1, p: 300, storeys: 2, clearance: 6,
      footprint: { x, z, yaw, halfX: 10.5, halfZ: 9.5 },
    } as const;
    const builder = new CityMeshBuilder(80, 615);
    warehouseEnd(builder, { ...lot, realFlankGap: side < 0 ? [.2, 1.45] : [1.45, .2] }, 11, brick);
    assert.equal(builder.triangles, 0);
    const print = builder.print;
    warehouseEnd(builder, { ...lot, realFlankGap: [.5, .5] }, brick ? 11 : 7, brick);
    assert.equal(builder.print, print);
    assert.equal(builder.pattern, 0);
    const parts = builder.finish();
    assert.equal(parts.has('sign'), brick);
    assert.ok(parts.has('metal') && parts.has('lamp'));
    for (const geometry of parts.values()) {
      const points = geometry.getAttribute('position');
      for (let i = 0; i < points.count; i++) {
        const dx = points.getX(i) + builder.originX - x, dz = points.getZ(i) + builder.originZ - z;
        const out = side * (dx * Math.cos(yaw) - dz * Math.sin(yaw)) - lot.width / 2;
        const along = dx * Math.sin(yaw) + dz * Math.cos(yaw);
        assert.ok(out >= -.02 && out < .5, 'within the approach-side gap');
        assert.ok(along > -.001 && along < lot.depth + .001, 'within the gable');
      }
      geometry.dispose();
    }
  }
});

for (const drive of [localArcadeCourse(1),arcadeCourse(1)]) {
  const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
  const label = drive.roadRevision ?? 'original';
  test('Yokohama berths clear the whole ' + label + ' road, including the return at Honmoku', () => {
    const { mesh } = portSkyline(course.poses,drive.roadRevision);
    const points = mesh.geometry.getAttribute('position'), bay = mesh.geometry.getAttribute('bay');
    let local = 0;
    for (let i = 0; i < points.count; i++) if (bay.getZ(i) < 0) {
      assert.ok(roadPlantingClear(course,points.getX(i),points.getZ(i),10),'clearance at vertex ' + i);
      local++;
    }
    assert.ok(local > 0 && local < 50000);
    assert.equal(mesh.geometry.getAttribute('light').count, points.count);
    mesh.geometry.dispose();
    mesh.material.dispose();
  });

  test('Shin-Yamashita dock spans and signal galleries clear the ' + label + ' carriageway', () => {
    const opts = illustratedPort(arcadePeriodScenery(1,drive.roadRevision));
    const layout = createPeriodCityLayout(course,{ ...opts,real:true,groundHeightAt:()=>0 });
    const b = new CityMeshBuilder(123,431);
    const basin = layout.street.seaPark!.to;
    for (let key=Math.floor((basin+440)/80);key<Math.ceil((basin+923)/80);key++) portFronts(b,layout,key);
    let stack = 0;
    for (const [key, geometry] of b.finish()) {
      const v = geometry.getAttribute('position');
      for (let i=0;i<v.count;i++) {
        assert.ok(Number.isFinite(v.getY(i)));
        if (key==='lamp' && v.getY(i)>44) stack++;
        if (v.getY(i)<5) assert.ok(roadPlantingClear(course,v.getX(i)+123,v.getZ(i)+431,0));
      }
      geometry.dispose();
    }
    assert.ok(stack>0);
    assert.ok(b.wires.length>0 && b.wires.every(Number.isFinite));
  });

  test('Yokohama signs and quay lights stay on the pavement of the ' + label + ' road', () => {
    const layout = createPeriodCityLayout(course, {
      ...arcadePeriodScenery(1,drive.roadRevision), real: true, groundHeightAt: () => 0,
    });
    const b = new CityMeshBuilder(0,0);
    for (let key = -2; key <= Math.ceil(course.poses.at(-1)!.p/layout.chunkLength); key++) portFronts(b,layout,key);
    const geometry = b.finish();
    assert.ok(geometry.has('sign') && geometry.has('lamp') && b.wires.length > 0);
    for (const surface of geometry.values()) {
      const points = surface.getAttribute('position');
      for (let i = 0; i < points.count; i++)
        assert.ok(roadPlantingClear(course,points.getX(i),points.getZ(i),0),'road at ' + [points.getX(i),points.getZ(i)]);
      surface.dispose();
    }
  });
}
