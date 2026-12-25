import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { periodStreetTrack } from '../src/game/street/period-road';
import { FAR_LAND_METRES_PER_DEGREE } from '../src/game/three/period-city/far-land';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { landmarkFootprint, poseAt, seeded } from '../src/game/three/period-city/layout';
import { siteBoard } from '../src/game/three/period-city/signs';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

const id = 'nara-1986', site = streetScene(id)!.landmarks.find(l => l.kind === 'zeitaku-mame')!;

test('the confectioner stands on the north side of Sanjō at the registered main house', () => {
  const source = publishedStreetBundle(id).track;
  for (const summer of [false, true]) for (const real of [false, true]) {
    assert.deepEqual(streetScene(id, summer, real)!.landmarks.filter(l => l.kind === site.kind), [site]);
  }
  const lat = source.originE7[1] / 1e7, lon = source.originE7[0] / 1e7;
  const x = (lon - 135.827423) * FAR_LAND_METRES_PER_DEGREE * Math.cos(lat * Math.PI / 180);
  const z = (34.682068 - lat) * FAR_LAND_METRES_PER_DEGREE;
  for (const road of [source, periodStreetTrack(source)]) {
    const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
      y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
    const course = { length: road.lengthMm / 1000, circuit: false, poses };
    const f = landmarkFootprint(course, site), at = poseAt(course, site.p);
    assert.ok(Math.hypot(f.x - x, f.z - z) < 3);
    assert.ok(f.z - f.halfZ > at.z + at.width + 1.65, 'shop clears the pavement');
  }
});

test('the tiled shop fits its plot, with the named plaque visible from the west above the open counters', () => {
  const builder = new CityMeshBuilder(0, 0);
  buildLandmark(builder, 'zeitaku-mame', seeded(1986));
  const material = new MeshBasicMaterial(), meshes = builder.finish();
  const objects = [...meshes.values()].map(g => new Mesh(g, material));
  try {
    for (const [key, g] of meshes) {
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      assert.ok(min.x >= -site.length / 2 && max.x <= site.length / 2 && min.z >= 0 && max.z <= site.depth, key);
      if (key === 'stone') assert.ok(Math.abs((max.x - min.x) * (max.z - 1.2) - 133) < 1);
      if (key === 'roof') assert.ok(max.y > 7 && max.y < 8);
    }
    const sign = meshes.get('sign')!, uv = sign.getAttribute('uv');
    const [u0, v0, u1, v1] = siteBoard('zeitakuMame');
    assert.deepEqual([...uv.array], [u0, v0, u1, v0, u1, v1, u0, v1].map(Math.fround));
    const target = sign.boundingBox!.getCenter(new Vector3());
    for (const approach of [10, 15]) {
      const eye = new Vector3(approach, 1.4, -4.7);
      const ray = new Raycaster(eye, target.clone().sub(eye).normalize());
      assert.equal(ray.intersectObjects<Mesh>(objects)[0]!.object.geometry, sign);
    }
  } finally {
    for (const g of meshes.values()) g.dispose();
    material.dispose();
  }
});
