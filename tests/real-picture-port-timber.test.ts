import assert from 'node:assert/strict';
import test from 'node:test';
import { arcadeCourse, localArcadeCourse } from '../src/game/drive/setup';
import { courseDrawing } from '../src/game/drive/course';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { QUAY } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedPort } from '../src/game/three/period-city/port-fronts';
import { workboats } from '../src/game/three/period-city/port-timber';

for (const drive of [localArcadeCourse(1),arcadeCourse(1)]) {
  test('Yokohama workboats sit in the water and tie up to the quay on ' + (drive.roadRevision ?? 'original'), () => {
    const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };
    const opts = illustratedPort(arcadePeriodScenery(1,drive.roadRevision));
    const layout = createPeriodCityLayout(course,{ ...opts,real:true,groundHeightAt:()=>0 });
    const posts = layout.open.filter(run=>run.district==='quay' && run.side===1).flatMap(run=>{
      const result = [];
      for (let p=Math.ceil(run.start/8)*8;p<run.end;p+=8) {
        const a = poseAt(course,p);
        result.push([a.x+(a.width+3.7)*Math.cos(a.heading),a.y,a.z-(a.width+3.7)*Math.sin(a.heading)]);
      }
      return result;
    });
    let vessels = 0;
    for (let from=0;from<course.length;from+=layout.chunkLength) {
      const b = new CityMeshBuilder(203,317);
      workboats(b,layout,from,from+layout.chunkLength);
      if (!b.triangles) continue;
      vessels++;
      assert.ok(b.beacons.length && b.beacons.every(Number.isFinite));
      assert.ok(b.wires.every(Number.isFinite));
      // The final point of each half of the wire stream must meet a bollard.
      for (const end of [b.wires.length/2,b.wires.length]) {
        const [x,y,z] = b.wires.slice(end-3,end);
        assert.ok(posts.some(([px,py,pz])=>Math.hypot(x+b.originX-px,z+b.originZ-pz)<.01 && y>py && y<py+.55));
      }
      let bottom = Infinity;
      for (const geometry of b.finish().values()) {
        const v = geometry.getAttribute('position');
        for (let i=0;i<v.count;i++) {
          assert.ok(roadPlantingClear(course,v.getX(i)+b.originX,v.getZ(i)+b.originZ,QUAY.edge));
          bottom = Math.min(bottom,v.getY(i));
        }
        geometry.dispose();
      }
      const level = poseAt(course,from+layout.chunkLength/2).y+QUAY.level;
      assert.ok(bottom<level && bottom>level-1);
    }
    assert.equal(vessels,4);
  });
}
