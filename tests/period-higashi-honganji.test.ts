import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { periodStreetTrack } from '../src/game/street/period-road';
import { streetSampleIndexAtPosition } from '../src/game/street/track';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { createPeriodCityLayout, HIGASHI, landmarkFootprint, periodCityPlantingClear, poseAt, seeded } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { realBearing, streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

const route = 'kyoto-1986', kind = 'higashi-goeido-gate';
const site = streetScene(route)!.landmarks.find(l => l.kind === kind)!;

test('The 27 m Goei-dō-mon has three open passages beneath its gallery', () => {
  const b = new CityMeshBuilder(0, 0);
  buildLandmark(b, kind, seeded(1911));
  const material = new MeshBasicMaterial({ side: DoubleSide }), pieces = [...b.finish().values()].map(g => new Mesh(g, material));
  try {
    let height = 0;
    for (const { geometry } of pieces) {
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      assert.ok(min.z >= 0 && max.z <= site.depth && min.x >= -site.length / 2 && max.x <= site.length / 2);
      height = Math.max(height, max.y);
    }
    assert.equal(height, 27);
    const blocked = (x: number, y: number) =>
      new Raycaster(new Vector3(x, y, -1), new Vector3(0, 0, 1)).intersectObjects(pieces).length > 0;
    for (const x of [-6.7, 0, 6.7]) {
      for (const offset of [-1.7, 0, 1.7]) assert.equal(blocked(x + offset, 3), false);
      assert.ok(blocked(x, 16));
    }
    for (const x of [-9.85, -3.61, 3.61, 9.85]) assert.ok(blocked(x, 3));
  } finally {
    for (const piece of pieces) piece.geometry.dispose();
    material.dispose();
  }
});

test('Both 1895 halls have continuous roof silhouettes from Karasuma at street level', () => {
  for (const [hall, height] of [['honganji-amidado', 29], ['honganji-goeido', 38]] as const) {
    const b = new CityMeshBuilder(0, 0), s = height / 38;
    buildLandmark(b, hall, seeded(1895));
    const material = new MeshBasicMaterial(), pieces = [...b.finish().values()].map(g => new Mesh(g, material));
    try {
      const lot = streetScene(route)!.landmarks.find(l => l.kind === hall)!;
      let ridge = 0;
      for (const { geometry } of pieces) {
        geometry.computeBoundingBox();
        const { min, max } = geometry.boundingBox!;
        assert.ok(min.z >= 0 && max.z <= lot.depth && min.x >= -lot.length / 2 && max.x <= lot.length / 2);
        ridge = Math.max(ridge, max.y);
      }
      assert.equal(ridge, height);
      for (let y = 10; y < 27; y += .25) {
        const direction = new Vector3(0, y * s - 2, lot.clearance).normalize();
        const hits = new Raycaster(new Vector3(0, 2, -lot.clearance), direction).intersectObjects(pieces);
        assert.ok(hits.length, hall + ' shows sky under the roof at ' + y * s);
      }
    } finally {
      for (const piece of pieces) piece.geometry.dispose();
      material.dispose();
    }
  }
});

test('Karasuma’s groves, side street and moat leave both routes into Higashi Honganji open', () => {
  const source = publishedStreetBundle(route).track;
  for (const road of [source, periodStreetTrack(source)]) {
    const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, y: s.elevationMm / 1000,
      z: s.northMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
    const course = { length: road.lengthMm / 1000, circuit: true, poses };
    const scene = streetScene(route, false, true)!;
    const layout = createPeriodCityLayout(course, { ...scene, real: true, groundHeightAt: () => 0,
      districtAt: (p, side) => {
        const district = scene.districts[road.samples[streetSampleIndexAtPosition(road, p * 1000)]!.sector]!;
        return side < 0 ? district.right : district.left;
      } });
    const f = landmarkFootprint(course, site), pose = poseAt(course, site.p);
    const pin = realBearing({ lon: road.originE7[0] / 1e7, lat: road.originE7[1] / 1e7 }, 34.991, 135.75943);
    assert.ok(Math.hypot(f.x - pin.x, f.z - pin.z) < 6);
    const b = new CityMeshBuilder(f.x, f.z);
    for (let p = 320; p < HIGASHI.end; p += 80) buildOpenGround(b, layout, p, p + 80);
    const material = new MeshBasicMaterial({ side: DoubleSide }), meshes = b.finish();
    const objects = [...meshes.values()].map(g => new Mesh(g, material));
    try {
      // Look just above the fountain jets, below the coping of the wall.
      const blocked = (z: number) => new Raycaster(new Vector3(-54, pose.y + 3.2, z), new Vector3(1, 0, 0), 0, 66)
        .intersectObjects(objects).length > 0;
      for (const z of [-78, -6.7, 0, 6.7]) {
        assert.equal(blocked(z), false, 'a wall or island object blocks a gate at ' + z);
        for (let x = -46; x < 25; x += 8) assert.equal(periodCityPlantingClear(layout, f.x + x, f.z + z, 1), false);
      }
      assert.ok(blocked(-30) && blocked(30));
      const water = new Mesh(meshes.get('water')!, material);
      const wet = (z: number) => new Raycaster(new Vector3(-11, pose.y + 4, z), new Vector3(0, -1, 0)).intersectObject(water).length > 0;
      assert.ok(wet(-24) && wet(24) && !wet(0) && !wet(-78));
      for (const [key, g] of meshes) {
        const pos = g.getAttribute('position');
        for (let i = 0; i < pos.count; i++)
          assert.ok(roadPlantingClear(course, f.x + pos.getX(i), f.z + pos.getZ(i), 0), 'in road ' + key);
      }
    } finally {
      for (const g of meshes.values()) g.dispose();
      material.dispose();
    }
    const summer = new CityMeshBuilder(f.x, f.z);
    buildOpenGround(summer, { ...layout, course: { ...course, storySummer: true } }, 320, 800);
    assert.equal(summer.flora.length, b.flora.length);
    let trees = 0;
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      assert.deepEqual(summer.flora.slice(i, i + 6), b.flora.slice(i, i + 6));
      const x = b.flora[i + 1]!, z = b.flora[i + 3]!;
      assert.ok(roadPlantingClear(course, f.x + x, f.z + z, 1.6));
      assert.ok(Math.abs(z) > 14 && Math.abs(z + 78) > 6);
      assert.ok(x < -33 || x > -7, 'tree in side street or moat');
      if (b.flora[i] === FLORA_KIND.maple && x < -33) {
        assert.ok(b.flora[i + 6]! > b.flora[i + 7]! && summer.flora[i + 6]! < summer.flora[i + 7]!);
        trees++;
      }
    }
    assert.ok(trees >= 4);
  }
});
