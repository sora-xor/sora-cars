import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { addGuardrailRun, crossingRailSpan, guardrailGeometry } from '../src/game/three/infrastructure';
import { arcadePeriodScenery, poseAt } from '../src/game/three/period-city/layout';
import { ClubBanners, clubSite } from '../src/game/three/real/club-banners';

test('the club cloth shows the car strip upright to traffic, with a steel return over the rail', () => {
  const master = new THREE.Texture(), banners = new ClubBanners(master);
  assert.equal(banners.material.map, master);
  assert.equal(banners.material.emissiveMap, master);
  const mesh = banners.geometry;
  const pos = mesh.getAttribute('position'), uv = mesh.getAttribute('uv'), normal = mesh.getAttribute('normal');
  let corners = 0, returns = 0;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    if (pos.getX(i) < 0) returns++;
    if ((u === 0 || u === 1) && (v === 0 || v === 1)) {
      assert.ok(pos.getZ(i) * (.5 - u) > 0 && pos.getY(i) * (v - .5) > 0);
      assert.ok(normal.getX(i) > .8);
      corners++;
    }
  }
  assert.equal(corners, 4);
  assert.ok(returns > 0);
  banners.hang(new THREE.Matrix4().makeScale(1, 1, 3.5));
  assert.equal(banners.count, 0, 'no short bridge or driveway stubs');
  banners.hang(new THREE.Matrix4().makeScale(1, 1, 6.2));
  const transform = new THREE.Matrix4();
  banners.getMatrixAt(0, transform);
  assert.ok(transform.equals(new THREE.Matrix4()), 'no stretching the roundel on an outside bend');
  mesh.dispose(); banners.dispose(); banners.material.dispose(); master.dispose();
});

test('the two sides stagger their prints, within a single rail batch even across a circuit seam', () => {
  const strip = new THREE.Texture(), banners = new ClubBanners(strip);
  for (let i = 0; i < 800; i++) {
    assert.ok(!clubSite(i, -1, 'shrine') && !clubSite(i, 1, 'temple') && !clubSite(i, 1, 'nikko'));
    assert.ok(!clubSite(i, 1, 'rural') || !clubSite(i, -1, 'rural'));
    let count = 0;
    for (let run = i; run < i + 98; run++) for (const side of [-1, 1]) {
      if (clubSite(run % 800, side, 'forest')) count++;
    }
    assert.ok(count >= 8 && count <= banners.instanceMatrix.count);
  }
  banners.geometry.dispose(); banners.material.dispose(); banners.dispose(); strip.dispose();
});

test('the cloth stays above the kerb and out of traffic on Hakone, Yokohama and Nikkō curves', () => {
  const strip = new THREE.Texture(), banners = new ClubBanners(strip), scratch = new THREE.Object3D();
  const rails = new THREE.InstancedMesh(guardrailGeometry(true), banners.material, 1);
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, .85, .13), banners.material, 2);
  const point = new THREE.Vector3(), matrix = new THREE.Matrix4(), vertices = banners.geometry.getAttribute('position');
  for (const key of [0, 1, 2]) {
    const drive = localArcadeCourse(key);
    const course = { key, poses: courseDrawing(drive), circuit: false, length: drive.finish };
    const plan = arcadePeriodScenery(key, drive.roadRevision, drive.periodWidths);
    for (const side of [-1, 1] as const) {
      let seen = 0;
      for (let p = 0; p + 5 < course.length; p += 5) {
        if (!clubSite(p / 5, side, plan.districtAt(p, side))) continue;
        const run = crossingRailSpan(p, 5, [], true, 0, plan.crossings);
        if (!run || run.from !== p || run.to !== p + 5) continue;
        rails.count = posts.count = banners.count = 0;
        addGuardrailRun(rails, posts, scratch, poseAt(course, p), poseAt(course, p + 5), side, true, course);
        if (rails.count) banners.hang(scratch.matrix);
        if (!banners.count) continue;
        banners.getMatrixAt(0, matrix);
        seen++;
        for (let i = 0; i < vertices.count; i++) {
          point.fromBufferAttribute(vertices, i).applyMatrix4(matrix);
          let at = poseAt(course, p + 2.5);
          for (let j = 0; j < 3; j++) at = poseAt(course, at.p + (point.x - at.x) * Math.sin(at.heading) + (point.z - at.z) * Math.cos(at.heading));
          const beyond = side * ((point.x - at.x) * Math.cos(at.heading) - (point.z - at.z) * Math.sin(at.heading)) - at.width;
          assert.ok(beyond > .1, `arcade${key} ${p} m side ${side} clearance ${beyond}`);
          assert.ok(point.y - at.y > .18, `arcade${key} ${p} m side ${side} hem height ${point.y - at.y}`);
        }
      }
      assert.ok(seen > 12);
    }
  }
  for (const mesh of [rails, posts, banners]) { mesh.geometry.dispose(); mesh.dispose(); }
  banners.material.dispose(); strip.dispose();
});
