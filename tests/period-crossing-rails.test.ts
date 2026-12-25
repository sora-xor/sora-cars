import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { periodStreetTrack } from '../src/game/street/period-road';
import { addGuardrailRun, crossingRailSpan, guardrailGeometry, PedestrianRails } from '../src/game/three/infrastructure';
import { landmarkFootprint, poseAt } from '../src/game/three/period-city/layout';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { railStationCount } from '../src/game/three/real/road-furniture';
import { publishedStreetBundle } from './helpers/published-street';

test('the full paved Fukushima Museum approach is open only on the museum side of both Aizu roads', () => {
  const track = publishedStreetBundle('aizu-wakamatsu-1986').track;
  const material = new THREE.MeshBasicMaterial(), scratch = new THREE.Object3D();
  const matrix = new THREE.Matrix4(), point = new THREE.Vector3();
  for (const road of [track, periodStreetTrack(track)]) for (const real of [false, true]) {
    const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
      y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * 2 * Math.PI / 1e6 }));
    const course = { key: road, length: road.lengthMm / 1000, circuit: false, poses };
    const site = streetScene(road.id, false, real)!.landmarks.find(site => site.kind === 'fukushima-museum')!;
    const lot = landmarkFootprint(course, site), half = site.approach! / 2;
    const rails = new THREE.InstancedMesh(guardrailGeometry(real), material, 16);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, .85, .13), material, 16);
    for (const side of [-1, 1]) {
      rails.count = posts.count = 0;
      for (let p = 4585; p < 4615; p += 5) {
        addGuardrailRun(rails, posts, scratch, poseAt(course, p), poseAt(course, p + 5), side, real, course, false, false, site);
      }
      if (side !== site.side) {
        assert.equal(rails.count, 6);
        assert.equal(posts.count, 6);
        continue;
      }
      for (const mesh of [rails, posts]) {
        let near = -Infinity, far = Infinity;
        const vertices = mesh.geometry.getAttribute('position');
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, matrix);
          let lo = Infinity, hi = -Infinity;
          for (let j = 0; j < vertices.count; j++) {
            point.fromBufferAttribute(vertices, j).applyMatrix4(matrix);
            const x = (point.x - lot.x) * Math.cos(lot.yaw) - (point.z - lot.z) * Math.sin(lot.yaw);
            lo = Math.min(lo, x); hi = Math.max(hi, x);
          }
          assert.ok(hi <= -half || lo >= half, `museum approach obstructed from ${lo} to ${hi}`);
          if (hi <= -half) near = Math.max(near, hi);
          if (lo >= half) far = Math.min(far, lo);
        }
        assert.ok(near > -half - .2 && far < half + .2, 'both rails and posts finish at the paved edges');
      }
    }
    for (const mesh of [rails, posts]) { mesh.geometry.dispose(); mesh.dispose(); }
  }
  material.dispose();
});

test('a crossing can land anywhere on the five-metre rail grid, including across a lap seam', () => {
  for (const real of [false, true]) for (const step of [5, 4.998]) {
    const lap = step * 300, edge = real ? .2 : 0;
    for (let i = 0; i < 100; ++i) {
      const p = i * step / 100, spans = [];
      for (let k = -2; k < 4; k++) {
        const shift = k < 0 ? lap : 0;
        const span = crossingRailSpan(k * step + shift, step, [p], real, lap);
        if (!span) continue;
        const from = span.from - shift, to = span.to - shift;
        assert.ok(to - from >= .749);
        assert.ok(to < p - edge || from > p + 4 + edge);
        spans.push({ from, to, first: span.first, last: span.last });
      }
      const start = spans.filter(s => s.first), end = spans.filter(s => s.last);
      assert.equal(start.length, 1);
      assert.equal(end.length, 1);
      assert.ok(start[0]!.from < p + 5 + edge && end[0]!.to > p - 1 - edge);
    }
  }
});

test('the Kyoto signal crossings leave both pipe and beam ends supported outside the paint', () => {
  const track = periodStreetTrack(publishedStreetBundle('kyoto-1986').track);
  const poses = track.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
    y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * 2 * Math.PI / 1e6 }));
  const course = { length: track.lengthMm / 1000, circuit: track.topology === 'circuit', poses };
  const step = course.circuit ? course.length / railStationCount(course.length) : 5;
  const pipes = new PedestrianRails(16, () => {});
  const scratch = new THREE.Object3D(), point = new THREE.Vector3(), matrix = new THREE.Matrix4();
  for (const real of [false, true]) {
    const beams = new THREE.InstancedMesh(guardrailGeometry(real), pipes.material, 16);
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.12, .85, .13), pipes.material, 16);
    for (const crossing of [1704, 11480]) for (const side of [-1, 1]) {
      const origin = poseAt(course, crossing);
      const c = Math.cos(origin.heading), s = Math.sin(origin.heading);
      const at = (p: typeof origin) => new THREE.Vector3(p.x + side * (p.width + .6) * Math.cos(p.heading),
        p.y + .7, p.z - side * (p.width + .6) * Math.sin(p.heading));
      pipes.begin();
      beams.count = posts.count = 0;
      for (let i = -2; i <= 3; i++) {
        const p = (Math.floor(crossing / step) + i) * step;
        const span = crossingRailSpan(p, step, [crossing], real, course.circuit ? course.length : 0);
        if (!span) continue;
        const a = poseAt(course, span.from), b = poseAt(course, span.to);
        pipes.add(at(a), at(b), a.heading, span.last);
        addGuardrailRun(beams, posts, scratch, a, b, side, real, null, span.first, span.last);
      }
      pipes.end();
      for (const mesh of real ? [beams, posts, pipes.rails, pipes.posts] : [beams, posts]) {
        const vertices = mesh.geometry.getAttribute('position');
        let near = -Infinity, far = Infinity;
        for (let k = 0; k < mesh.count; k++) {
          mesh.getMatrixAt(k, matrix);
          let lo = Infinity, hi = -Infinity;
          for (let j = 0; j < vertices.count; j++) {
            point.fromBufferAttribute(vertices, j).applyMatrix4(matrix);
            const along = (point.x - origin.x) * s + (point.z - origin.z) * c;
            lo = Math.min(lo, along); hi = Math.max(hi, along);
          }
          const edge = real ? .2 : 0;
          assert.ok(hi <= -edge || lo >= 4 + edge, `${crossing} m at ${side} obstructed by ${lo} to ${hi}`);
          if (hi <= -edge) near = Math.max(near, hi);
          if (lo >= 4 + edge) far = Math.min(far, lo);
        }
        assert.ok(near > -1.3 && far < 5.3, 'a post and a rail close to both edges');
      }
    }
    for (const mesh of [beams, posts]) { mesh.geometry.dispose(); mesh.dispose(); }
  }
  for (const mesh of [pipes.rails, pipes.posts]) { mesh.geometry.dispose(); mesh.dispose(); }
  pipes.material.dispose();
});
