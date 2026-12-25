import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { STREET_ASSET_MANIFEST } from '../src/game/street/asset-manifest';
import { periodStreetTrack } from '../src/game/street/period-road';
import { PeriodCity } from '../src/game/three/period-city';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout, periodCityRouteFrame, poseAt, type PeriodCityCourse } from '../src/game/three/period-city/layout';
import { arcadeTreeClear, clearRoadFlora, roadPlantingClear } from '../src/game/three/period-city/planting';
import { planPondEdges, POND_STRIDE } from '../src/game/three/real/nature-pond';
import { createUnderstoryField } from '../src/game/three/undergrowth';
import { publishedStreetBundle } from './helpers/published-street';

function road(...points: [number, number, number, number][]): PeriodCityCourse {
  const poses = points.map(([p, x, z, width]) => ({ p, x, z, width, y: 0, heading: 0 }));
  return { length: poses.at(-1)!.p, circuit: false, poses };
}

test('a wider return leg can cover a tree even when the nearest centreline is clear', () => {
  const course = road([0, 0, -20, 2], [40, 0, 20, 2], [50, 10, 20, 6], [90, 10, -20, 6]);
  const layout = createPeriodCityLayout(course, { districtAt: () => 'forest', groundHeightAt: () => 0 });
  const city: PeriodCity = Object.assign(Object.create(PeriodCity.prototype), { layout });
  assert.equal(city.plantingClear(4.5, 0, .3), false);
  assert.equal(city.plantingClear(3, 0, .75), true);
  assert.equal(city.plantingClear(3, 0, 1.2), false);
  assert.equal(city.plantingClear(5, 20, .3), false);
});

test('clearance spans the full taper and both sides of an index cell boundary', () => {
  const taper = road([0, 0, 0, 2], [20, 0, 20, 8]);
  // At z=10 the swept edge with a .25 m footprint reaches 5.25 / sqrt(1 - .3²) = 5.50 m.
  assert.equal(roadPlantingClear(taper, 5.45, 10, .25), false);
  assert.equal(roadPlantingClear(taper, 5.6, 10, .25), true);
  const straight = road([0, -3.2, -20, 3], [40, -3.2, 20, 3]);
  assert.equal(roadPlantingClear(straight, .2, 0, .5), false);
  assert.equal(roadPlantingClear(straight, .2, 0, .3), true);
});

test('chunk flora uses world coordinates and scale, preserving surviving plants and their seeds', () => {
  const course = road([0, 110, -230, 3], [40, 110, -190, 3]);
  const b = new CityMeshBuilder(100, -200);
  b.frame(110, 0, -210, Math.PI / 2);
  const plant = (kind: number, offset: number, scale: number, seed: number) =>
    b.plant(kind, 0, 0, offset, .8, scale, .1, .2, .3, seed);
  plant(FLORA_KIND.maple, 3.5, 1, 1);
  plant(FLORA_KIND.pine, -5.5, 1, 2);
  plant(FLORA_KIND.grass, -2.5, 1, 3);
  plant(FLORA_KIND.maple, 3.5, .4, 4);
  const kept = [...b.flora.slice(FLORA_STRIDE, 2 * FLORA_STRIDE), ...b.flora.slice(3 * FLORA_STRIDE)];
  clearRoadFlora(course, b);
  assert.deepEqual(b.flora, kept);
});

function street(id: string): PeriodCityCourse & { id: string } {
  const track = periodStreetTrack(publishedStreetBundle(id).track);
  return { id, length: track.lengthMm / 1000, circuit: track.topology === 'circuit',
    poses: track.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, y: s.elevationMm / 1000,
      z: s.northMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6, width: s.halfWidthMm / 1000 })) };
}

test('every Street and Arcade road protects both drawn edges between stations and leaves room for kerb trees', () => {
  const courses = STREET_ASSET_MANIFEST.map(({ id }) => street(id));
  for (const id of [0, 1, 2]) {
    const drive = localArcadeCourse(id);
    courses.push({ id: drive.id, length: drive.finish, circuit: false, poses: courseDrawing(drive) });
  }
  for (const course of courses) {
    let clear = 0;
    for (let i = 1; i < course.poses.length; i++) {
      const a = course.poses[i - 1]!, b = course.poses[i]!;
      for (const side of [-1, 1]) {
        const x = (a.x + b.x + side * (a.width * Math.cos(a.heading) + b.width * Math.cos(b.heading))) / 2;
        const z = (a.z + b.z - side * (a.width * Math.sin(a.heading) + b.width * Math.sin(b.heading))) / 2;
        assert.equal(roadPlantingClear(course, x, z, .05), false, `${course.id} at ${a.p} m`);
        const d = side * (a.width + 1.15);
        if (roadPlantingClear(course, a.x + d * Math.cos(a.heading), a.z - d * Math.sin(a.heading), .9)) clear++;
      }
    }
    assert.ok(clear > (course.poses.length - 1) * 2 * .8, course.id);
  }
});

test('the Irohazaka patch at 5928 m clips individual ferns and grasses on the previous hairpin', () => {
  const course = street('irohazaka-1986'), at = poseAt(course, 5928), nearest = periodCityRouteFrame(course, 50);
  const patch = { x: at.x - Math.cos(at.heading) * (at.width + 31), z: at.z + Math.sin(at.heading) * (at.width + 31),
    y: 0, heading: at.heading, width: 16, depth: 24, seed: 5928 / 24 * 31 - 197, density: .85 };
  const clear = (x: number, z: number, r: number) => roadPlantingClear(course, x, z, r);
  assert.ok(clear(patch.x, patch.z, Math.hypot(2.5, 12)), 'the old centre check missed this corner');
  // Same placement and instance transforms as the loaded assets, using boxes to check frond reach without textures.
  const geometry = new THREE.BoxGeometry(.4, .2, .4).translate(0, .1, 0);
  const material = new THREE.MeshStandardMaterial(), depth = new THREE.MeshDepthMaterial();
  const field = createUnderstoryField(Array(7).fill({ geometry, material, depth }), 1000);
  function instances() {
    return field.group.children.flatMap(child => {
      const mesh = child as THREE.InstancedMesh;
      return Array.from({ length: mesh.count }, (_, i) => {
        const matrix = new THREE.Matrix4();
        mesh.getMatrixAt(i, matrix);
        return matrix;
      });
    });
  }
  try {
    field.setPatches([patch]);
    const all = instances();
    const intrusions = all.map(m => nearest(m.elements[12], m.elements[14])!)
      .filter(frame => frame.beyond < 0).map(frame => frame.p.toFixed(1)).sort();
    assert.deepEqual(intrusions, ['5870.5', '5871.7']);
    field.setPatches([{ ...patch, clear }]);
    const kept = instances(), v = new THREE.Vector3(), vertices = geometry.getAttribute('position');
    assert.ok(kept.length > all.length * .95 && kept.length < all.length);
    for (const matrix of kept) {
      assert.ok(all.some(original => original.equals(matrix)), 'survivors keep their original transforms');
      for (let i = 0; i < vertices.count; i++) {
        v.fromBufferAttribute(vertices, i).applyMatrix4(matrix);
        assert.ok(clear(v.x, v.z, 0), 'transformed foliage clears the road');
      }
    }
  } finally {
    field.dispose(); geometry.dispose(); material.dispose(); depth.dispose();
  }
});

test('a road crossing a canal only clips the reeds and pads in its footprint', () => {
  const water = new Float32Array([-60, 0, 0, 60, 0, 0, 60, 0, 16, -60, 0, 0, 60, 0, 16, -60, 0, 16]);
  const course = road([0, 0, -20, 6], [60, 0, 40, 6]);
  const all = planPondEdges(water, true);
  const kept = planPondEdges(water, true, undefined, (x, z, radius) => roadPlantingClear(course, x, z, radius));
  for (const kind of ['reeds', 'pads'] as const) {
    const expected: number[] = [];
    for (let i = 0; i < all[kind].length; i += POND_STRIDE) {
      const radius = kind === 'reeds' ? .45 : all[kind][i + 4]!;
      if (Math.abs(all[kind][i]!) > 6 + radius) expected.push(...all[kind].subarray(i, i + POND_STRIDE));
    }
    assert.ok(expected.length > 0 && expected.length < all[kind].length, kind);
    assert.deepEqual([...kept[kind]], expected);
  }
});

test('Arcade Canvas trees use the correct side of the unrolled Hakone return bend', () => {
  const drive = localArcadeCourse(0);
  assert.equal(arcadeTreeClear(drive, 4045, -26.5, .8), false);
  assert.equal(arcadeTreeClear(drive, 4045, 26.5, .8), true);
  assert.equal(arcadeTreeClear(drive, 4045, -4.5, .8), true);
  assert.equal(arcadeTreeClear(drive, 4045, 4, .8), false);
});
