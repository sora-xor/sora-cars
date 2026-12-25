import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { STREET_ASSET_MANIFEST } from '../src/game/street/asset-manifest';
import { DELIVERY_ROUTE, harborDeliveryTrack } from '../src/game/street/harbor-delivery';
import { periodStreetTrack } from '../src/game/street/period-road';
import { streetSampleIndexAtPosition } from '../src/game/street/track';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { crossingRailSpan } from '../src/game/three/infrastructure';
import { ClubBanners, pipeClubSite } from '../src/game/three/real/club-banners';
import { railStationCount } from '../src/game/three/real/road-furniture';
import { inOhiradaiCurve } from '../src/game/three/period-city/hakone-roadside';
import { courseStops } from '../src/game/three/period-city/noriba';
import { approachAt, fixtureStation } from '../src/game/three/period-city/fixtures';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt, type PeriodCityLayout, type PeriodCityPose, type PeriodSide } from '../src/game/three/period-city/layout';
import { paSites } from '../src/game/three/period-city/pa-sites';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedPort } from '../src/game/three/period-city/port-fronts';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { buildStreet, streetCrossings } from '../src/game/three/period-city/street';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { WIRE_STRIDE } from '../src/game/three/period-city/wires';
import { STREET_LAMP } from '../src/game/three/world-gi';
import { publishedStreetBundle } from './helpers/published-street';

function route(id: string | number) {
  const options = { real: true, groundHeightAt: () => 0 };
  if (typeof id === 'number') {
    const drive = localArcadeCourse(id), base = arcadePeriodScenery(id, drive.roadRevision, drive.periodWidths);
    const scene = id === 1 ? illustratedPort(base) : illustratedApproach(base, id);
    return createPeriodCityLayout({ poses: courseDrawing(drive), length: drive.finish, circuit: false }, { ...scene, ...options });
  }
  const track = id === DELIVERY_ROUTE ? harborDeliveryTrack() : periodStreetTrack(publishedStreetBundle(id).track);
  const scene = streetScene(id, false, true)!;
  const poses = track.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
    y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * 2 * Math.PI / 1e6 }));
  const course = { length: track.lengthMm / 1000, circuit: track.topology === 'circuit', poses };
  const districtAt = (p: number, side: PeriodSide) => {
    const d = scene.districts[track.samples[streetSampleIndexAtPosition(track, p * 1000)]!.sector]!;
    return scene.overrides?.find(o => o.side === side && o.from <= p && p < o.to)?.district ?? (side === 1 ? d.left : d.right);
  };
  return createPeriodCityLayout(course, { ...scene, ...options, districtAt });
}

// The whole fitting with an extra 10 cm of clearance, in the lamp's local frame.
const fitting = new THREE.Box3(new THREE.Vector3(-.68, 4.32, -1.10), new THREE.Vector3(.68, 5.65, .14)).expandByScalar(.1);
function checkFitting(layout: PeriodCityLayout, p: number, side: PeriodSide, label: string) {
  const { course } = layout;
  const at = poseAt(course, p), lateral = side * (at.width + STREET_LAMP.clearance);
  const lamp = new THREE.Matrix4().makeRotationY(at.heading + side * Math.PI / 2);
  lamp.setPosition(at.x + lateral * Math.cos(at.heading), at.y, at.z - lateral * Math.sin(at.heading));
  for (const x of [fitting.min.x, fitting.max.x]) {
    const corner = new THREE.Vector3(x, 0, fitting.min.z).applyMatrix4(lamp);
    assert.ok(roadPlantingClear(course, corner.x, corner.z, .3), label + ' road');
  }
  // Include the previous 32 m pole span. Test the rendered segments, since
  // checking just their endpoints can miss a cable through the lightbox.
  const b = new CityMeshBuilder(0, 0, false);
  buildStreet(b, layout, p - 36, p + 4);
  const local = lamp.invert(), ray = new THREE.Ray(), hit = new THREE.Vector3();
  for (let j = 0; j < b.wires.length; j += WIRE_STRIDE) {
    ray.origin.fromArray(b.wires, j).applyMatrix4(local);
    ray.direction.fromArray(b.wires, j + 3).applyMatrix4(local).sub(ray.origin);
    const length = ray.direction.length();
    ray.direction.normalize();
    assert.ok(!fitting.containsPoint(ray.origin), label + ' terminal');
    if (ray.intersectBox(fitting, hit)) assert.ok(ray.origin.distanceTo(hit) > length, label + ' cable');
  }
  const triangle = new THREE.Triangle();
  for (const [key, geometry] of b.finishEach()) {
    if (key === 'lamp' || key === 'metal') {
      const positions = geometry.getAttribute('position').applyMatrix4(local), index = geometry.index!;
      for (let j = 0; j < index.count; j += 3) {
        triangle.setFromAttributeAndIndices(positions, index.getX(j), index.getX(j + 1), index.getX(j + 2));
        if (fitting.intersectsTriangle(triangle)) assert.fail(label + ' intersects street ' + key);
      }
    }
    geometry.dispose();
  }
}

test('low cables and sign supports leave gaps without reassigning the other installations', () => {
  const poses = [0, 560].map(p => ({ p, z: p, x: 0, y: 0, heading: 0, width: 4 }));
  const street = { guides: [], footbridges: [] };
  const layout = createPeriodCityLayout({ poses, length: 560, circuit: false },
    { real: true, street, groundHeightAt: () => null, districtAt: () => 'town' });
  const ordinary = paSites(layout);
  assert.ok(ordinary.has(-5) && ordinary.has(9) && ordinary.has(-13));
  const autumn = { ...layout, street: { ...street, autumn: true } };
  assert.ok(!paSites(autumn).has(9), 'low cables between posts in town');
  assert.ok(paSites({ ...autumn, districtAt: () => 'office' }).has(9), 'underground utility lines');
  const guide = { ...street, guides: [{ p: 198, sign: 0 }] };
  ordinary.delete(9);
  assert.deepEqual(paSites({ ...layout, street: guide }), ordinary);
});

test('PA fittings stay on real lamp stations clear of traffic and sagging wires on Arcade and Street', () => {
  const picture = getPicture();
  try {
    setPicture('real');
    for (const id of [0, 1, 2, DELIVERY_ROUTE, ...STREET_ASSET_MANIFEST.map(track => track.id)]) {
      const layout = route(id), { course, crossings, landmarks, railApproaches, street } = layout;
      const sites = paSites(layout);
      assert.deepEqual(sites, paSites(layout));
      if (id === 'irohazaka-1986') { assert.equal(sites.size, 0, 'keep the forest climb quiet'); continue; }
      assert.ok(sites.size >= 3, String(id));
      const count = Math.ceil(course.length / STREET_LAMP.spacing);
      const step = course.circuit ? course.length / count : STREET_LAMP.spacing;
      const approaches = [...landmarks, ...railApproaches, ...(street.approaches ?? [])];
      const positions = [...sites].map(Math.abs).sort((a, b) => a - b);
      if (course.circuit) positions.push(positions[0]! + count);
      for (let j = 1; j < positions.length; j++) assert.ok(positions[j]! - positions[j - 1]! >= 4, String(id));
      for (const key of sites) {
        const p = Math.abs(key) * step, side = key > 0 ? 1 : -1;
        const label = String(id) + ' station ' + key;
        assert.ok(key !== 0 && !sites.has(-key), label);
        assert.equal(fixtureStation(p, side, streetCrossings(layout), crossings, approaches, course.circuit ? course.length : 0), p, label);
        checkFitting(layout, p, side, label);
      }
    }
  } finally { setPicture(picture); }
});

test('dyed pipe banners stay beyond the asphalt at maximum wind deflection on the published alignments', () => {
  const picture = getPicture(), kit = new ClubBanners(new THREE.Texture());
  const mount = new THREE.Matrix4(), v = new THREE.Vector3(), vertices = kit.geometry.getAttribute('position');
  const anchor = (a: PeriodCityPose, side: PeriodSide) => {
    const offset = side * (a.width + .6);
    return new THREE.Vector3(a.x + Math.cos(a.heading) * offset, a.y + .7, a.z - Math.sin(a.heading) * offset);
  };
  try {
    setPicture('real');
    for (const id of [0, 1, 2, DELIVERY_ROUTE, ...STREET_ASSET_MANIFEST.map(track => track.id)]) {
      const layout = route(id), { course, crossings, street, railApproaches, landmarks } = layout;
      const count = railStationCount(course.length), step = course.circuit ? course.length / count : 5;
      const zebras = streetCrossings(layout);
      const approaches = [...landmarks, ...railApproaches, ...(street.approaches ?? []), ...courseStops(course)];
      let installed = 0;
      for (let i = 0; i < count; i++) {
        const p = i * step;
        if (!course.circuit && p + step > course.poses.at(-1)!.p) continue;
        if (street.hakone1986 && inOhiradaiCurve(p)) continue;
        for (const side of [-1, 1] as const) {
          if (!pipeClubSite(i, side, layout.districtAt(p, side))) continue;
          const run = crossingRailSpan(p, step, zebras, true, course.circuit ? course.length : 0, crossings);
          if (!run || run.first || run.last || run.from !== p || run.to !== p + step
            || approachAt(approaches, p + step / 2, side, step / 2 + .1)) continue;
          kit.count = 0;
          kit.hangPipe(anchor(poseAt(course, p), side), anchor(poseAt(course, p + step), side), side, i);
          if (!kit.count) continue;
          kit.getMatrixAt(0, mount);
          installed++;
          const centre = poseAt(course, p + step / 2);
          for (let j = 0; j < vertices.count; j++) {
            // Bound the full flutter amplitude, including at the free hem.
            v.fromBufferAttribute(vertices, j);
            v.x += .029;
            v.applyMatrix4(mount);
            let a = centre;
            for (let k = 0; k < 3; k++) {
              a = poseAt(course, a.p + (v.x - a.x) * Math.sin(a.heading) + (v.z - a.z) * Math.cos(a.heading));
            }
            const outside = side * ((v.x - a.x) * Math.cos(a.heading) - (v.z - a.z) * Math.sin(a.heading)) - a.width;
            if (outside < .1 || v.y - a.y < .18) assert.fail(`${id} at ${p} m on side ${side}`);
          }
        }
      }
      if (id !== 'irohazaka-1986') assert.ok(installed > 0, String(id));
    }
  } finally {
    kit.material.map?.dispose(); kit.material.dispose(); kit.geometry.dispose(); kit.dispose();
    setPicture(picture);
  }
});
