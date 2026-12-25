import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { localArcadeCourse } from '../src/game/drive/setup';
import { courseDrawing } from '../src/game/drive/course';
import { cherryWalk } from '../src/game/three/period-city/cherry-walk';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityPlantingClear, periodCityRouteFrame, poseAt } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { SANNAI } from '../src/game/three/period-city/sannai';
import { CherryWind } from '../src/game/three/real/cherry-wind';

const drive = localArcadeCourse(2);
const course = { length: drive.finish, circuit: false, poses: courseDrawing(drive) };

test('the double row follows both clearings, clears the road and bridges and respects summer', () => {
  const frame = periodCityRouteFrame(course, 24);
  const layout = createPeriodCityLayout(course, {
    ...illustratedApproach(arcadePeriodScenery(2),2), real: true,
    groundHeightAt(x,z) {
      const site = frame(x,z);
      return site && poseAt(course,site.p).y - .08;
    },
  });
  const positions: number[] = [];
  let trees = 0, windows = 0;
  for (let from = 0; from < course.length + 15; from += 80) {
    const b = new CityMeshBuilder(0,0);
    cherryWalk(b,layout,from,from+80);
    for (let j = 0; j < b.flora.length; j += FLORA_STRIDE) {
      if (b.flora[j] !== FLORA_KIND.sakura) continue;
      const x = b.flora[j+1]!, z = b.flora[j+3]!, site = frame(x,z)!;
      assert.ok(roadPlantingClear(course,x,z,1.6) && periodCityPlantingClear(layout,x,z,1.6));
      assert.ok(layout.crossings.every(c => Math.abs(site.p-c.p) > (c.half ?? 12)+4));
      if (site.p > 2040 && site.p < 2380 || site.p > 4800 && site.p < 5180) {
        assert.ok(site.beyond > 4);
        windows++;
      }
      trees++;
    }
    for (const g of b.finish().values()) {
      const attr = g.getAttribute('position');
      for (let i = 0; i < attr.count; i++) {
        const x = attr.getX(i), y = attr.getY(i), z = attr.getZ(i);
        assert.ok(Number.isFinite(x+y+z));
        if (!roadPlantingClear(course,x,z,.32)) {
          const at = frame(x,z)!;
          assert.ok(y - poseAt(course,at.p).y > 3.7);
        }
      }
      g.dispose();
    }
    positions.push(...b.flora);
  }
  assert.ok(trees > 200 && windows > 100);
  const rebuilt = new CityMeshBuilder(0,0);
  for (let p = 0; p < course.length + 15; p += 107) cherryWalk(rebuilt,layout,p,p+107);
  // A split can put the two sides of a station in opposite chunks.
  const sorted = (data: number[]) => Array.from({ length: data.length / FLORA_STRIDE }, (_, i) =>
    data.slice(i*FLORA_STRIDE,(i+1)*FLORA_STRIDE)).sort((a,b) => a[1]! - b[1]! || a[3]! - b[3]!);
  assert.deepEqual(sorted(positions),sorted(rebuilt.flora));
  const summer = new CityMeshBuilder(0,0);
  cherryWalk(summer,{...layout,course:{...course,storySummer:true}},0,5450);
  assert.equal(summer.flora.length,0);
  assert.equal(summer.triangles,0);
});

test('the Sannai roof stays above the right bank and belongs to a single chunk at its station', () => {
  const frame = periodCityRouteFrame(course, 26);
  const layout = createPeriodCityLayout(course, {
    ...illustratedApproach(arcadePeriodScenery(2),2), real: true,
    groundHeightAt(x,z) {
      const site = frame(x,z);
      return site && poseAt(course,site.p).y - .08;
    },
  });
  const roof = (from: number, to: number) => {
    const b = new CityMeshBuilder(0,0);
    cherryWalk(b, layout, from, to);
    for (let j = 0; j < b.flora.length; j += FLORA_STRIDE) {
      if (b.flora[j] !== FLORA_KIND.sakura) continue;
      const site = frame(b.flora[j+1]!, b.flora[j+3]!)!;
      assert.ok(site.side === 1 || site.p < SANNAI - 30 || site.p > SANNAI + 8);
    }
    const surfaces = b.finish();
    const positions = surfaces.get('roof')?.getAttribute('position');
    for (const g of surfaces.values()) g.dispose();
    return positions;
  };
  assert.equal(roof(SANNAI - 40, SANNAI), undefined);
  const gateway = roof(SANNAI, SANNAI + 12);
  assert.ok(gateway);
  assert.deepEqual(gateway.array, roof(SANNAI - 40, SANNAI + 12)?.array);
  for (let i = 0; i < gateway.count; i++) {
    const site = frame(gateway.getX(i), gateway.getZ(i))!;
    assert.ok(site.side === -1 && site.beyond > 4);
    assert.ok(gateway.getY(i) - poseAt(course,site.p).y > 5);
  }
});

test('the wind repeats after a seek, reacts to passing traffic and stops for reduced motion', () => {
  const air = new CherryWind(course);
  const pose = poseAt(course,2183), eye = new THREE.Vector3(pose.x,pose.y+2,pose.z);
  const frame = (at: number, time: number, speed: number) => {
    air.update(at,eye,time,[{p:at,lateral:1.5,speed},{p:at+19,lateral:-1.5,speed}],false);
    return air.mesh.instanceMatrix.array.slice(0,air.mesh.count*16);
  };
  const first = frame(2183,36,51);
  assert.ok(first.length > 16*40 && first.every(Number.isFinite));
  assert.notDeepEqual(frame(2183,36,0),first);
  assert.notDeepEqual(frame(2183,36.1,51),first);
  frame(5194,120,42);
  assert.deepEqual(frame(2183,36,51),first);
  air.update(2183,eye,36,[],true);
  assert.equal(air.mesh.count,0);
  assert.equal(air.mesh.visible,false);
  air.mesh.geometry.dispose();
  assert.ok(!Array.isArray(air.mesh.material));
  air.mesh.material.dispose();
});
