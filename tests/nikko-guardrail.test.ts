import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { arcadeDriveCourse, courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { addGuardrailRun, guardrailGeometry, pedestrianRail } from '../src/game/three/infrastructure';
import { arcadePeriodScenery, landmarkFootprint, poseAt } from '../src/game/three/period-city/layout';
import { planRoadMarks } from '../src/game/three/real/road-marks';

const plan = arcadePeriodScenery(2);

test('the station entrances open on the right even with the garden drive farther up Route 119', () => {
  const drive = localArcadeCourse(2);
  const course = { key: 2, poses: courseDrawing(drive), circuit: false, length: drive.finish };
  const sites = arcadePeriodScenery(2, drive.roadRevision, drive.periodWidths).landmarks.filter(l => l.approach);
  assert.equal(sites.length, 2);
  const material = new THREE.MeshBasicMaterial(), scratch = new THREE.Object3D();
  for (const rolled of [false, true]) {
    const rails = new THREE.InstancedMesh(guardrailGeometry(rolled), material, 8);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, .85, .13), material, 8);
    for (const site of sites) {
      const p = site.p + site.approachOffset!;
      const a = poseAt(course, p - 2.5), b = poseAt(course, p + 2.5);
      rails.count = posts.count = 0;
      addGuardrailRun(rails, posts, scratch, a, b, -1, rolled, course, false, false, site);
      assert.equal(rails.count + posts.count, 0);
      addGuardrailRun(rails, posts, scratch, a, b, 1, rolled, course, false, false, site);
      assert.equal(rails.count, 1);
      assert.ok(posts.count > 0);
    }
    rails.geometry.dispose(); posts.geometry.dispose();
    rails.dispose(); posts.dispose();
  }
  material.dispose();
});
const garden = plan.landmarks.find(site => site.kind === 'nikko-garden')!;

test('both Nikkō roads have a 6.8 m opening between supported beams on the garden side only', () => {
  for (const drive of [arcadeDriveCourse(2), localArcadeCourse(2)]) {
    const course = { key: 2, poses: courseDrawing(drive), circuit: false, length: drive.finish };
    const lot = landmarkFootprint(course, garden);
    const c = Math.cos(lot.yaw), s = Math.sin(lot.yaw);
    const marks = planRoadMarks({ course, districtAt: plan.districtAt, bridges: plan.crossings, crossings: [], oneWay: false });
    assert.ok(!marks.furniture.some(item => item.side === 1 && Math.abs(item.p - 3570) <= 3.4));
    for (const rolled of [true, false]) {
      const material = new THREE.MeshBasicMaterial(), scratch = new THREE.Object3D();
      const rails = new THREE.InstancedMesh(guardrailGeometry(rolled), material, 200);
      const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, .85, .13), material, 200);
      const matrix = new THREE.Matrix4(), point = new THREE.Vector3();
      const span = (mesh: THREE.InstancedMesh, instance: number) => {
        const vertices = mesh.geometry.getAttribute('position');
        mesh.getMatrixAt(instance, matrix);
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < vertices.count; i++) {
          point.fromBufferAttribute(vertices, i).applyMatrix4(matrix);
          const along = 6 - (point.x - lot.x) * c + (point.z - lot.z) * s;
          lo = Math.min(lo, along); hi = Math.max(hi, along);
        }
        return { lo, hi };
      };
      for (const side of [1, -1] as const) {
        // Across the road the real picture uses a continuous pedestrian rail.
        if (rolled && side === -1) continue;
        rails.count = posts.count = 0;
        for (let p = 3560; p < 3580; p += 5) {
          if (rolled) assert.equal(pedestrianRail(plan.districtAt(p, side)), false);
          addGuardrailRun(rails, posts, scratch, poseAt(course, p), poseAt(course, p + 5), side, rolled, course);
        }
        assert.equal(rails.count, 4);
        if (side === 1) {
          assert.equal(posts.count, 5);
          for (const mesh of [rails, posts]) for (let i = 0; i < mesh.count; i++) {
            const { lo, hi } = span(mesh, i);
            assert.ok(hi <= -3.4 || lo >= 3.4, `drive obstructed by ${lo} to ${hi}`);
          }
          for (const [end, post] of [[span(rails, 1).hi, span(posts, 2)], [span(rails, 2).lo, span(posts, 3)]] as const) {
            assert.ok(Math.abs(end) < 3.6 && end > post.lo && end < post.hi, 'end supported at the driveway');
          }
        } else {
          assert.equal(posts.count, 4);
          assert.ok(Math.abs(span(rails, 1).hi - span(rails, 2).lo) < .01, 'opposite beam continuous');
        }
      }
      for (const mesh of [rails, posts]) { mesh.geometry.dispose(); mesh.dispose(); }
      material.dispose();
    }
  }
});
