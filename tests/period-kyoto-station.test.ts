import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { periodStreetTrack } from '../src/game/street/period-road';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { landmarkFootprint, poseAt, seeded } from '../src/game/three/period-city/layout';
import { siteBoard } from '../src/game/three/period-city/signs';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

const id = 'kyoto-1986', site = streetScene(id)!.landmarks.find(l => l.kind === 'kyoto-station-1952')!;

test('Kyoto Station tower aligns with Karasuma beyond the bus terminal in both layouts', () => {
  const source = publishedStreetBundle(id).track;
  for (const road of [source, periodStreetTrack(source)]) {
    const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
      y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
    const course = { length: road.lengthMm / 1000, circuit: true, poses };
    const lot = landmarkFootprint(course, site), karasuma = poseAt(course, 160);
    const builder = new CityMeshBuilder(0, 0);
    builder.frame(lot.x - Math.sin(lot.yaw) * lot.halfZ, 0, lot.z - Math.cos(lot.yaw) * lot.halfZ, lot.yaw);
    buildLandmark(builder, 'kyoto-station-1952', seeded(1952));
    const meshes = builder.finish(), pos = meshes.get('floodlit')!.getAttribute('position');
    let tower = 0;
    for (let i = 0; i < pos.count; i++) if (pos.getY(i) > 25) {
      assert.ok(Math.abs(pos.getX(i) - karasuma.x) < 7);
      assert.ok(pos.getZ(i) < -95 && pos.getZ(i) > -125);
      tower++;
    }
    assert.ok(tower);
    for (const m of meshes.values()) m.dispose();
  }
});

test('Kyoto’s signed hall is visible over the bus terminal, and the whole forecourt fits the plot', () => {
  const b = new CityMeshBuilder(0, 0);
  buildLandmark(b, 'kyoto-station-1952', seeded(1952));
  const meshes = b.finish(), material = new MeshBasicMaterial();
  const objects = [...meshes.values()].map(g => new Mesh(g, material));
  try {
    for (const [key, g] of meshes) {
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      assert.ok(min.x >= -site.length / 2 && max.x <= site.length / 2 && min.z >= 0 && max.z <= site.depth, key);
    }
    const signs = meshes.get('sign')!, uv = signs.getAttribute('uv'), pos = signs.getAttribute('position');
    const printed = (name: Parameters<typeof siteBoard>[0]) => {
      const [u, v] = siteBoard(name).map(Math.fround);
      const points: Vector3[] = [];
      for (let i = 0; i < uv.count; i += 4) if (uv.getX(i) === u && uv.getY(i) === v) {
        const p = new Vector3().fromBufferAttribute(pos, i);
        points.push(p.lerp(new Vector3().fromBufferAttribute(pos, i + 2), .5));
      }
      return points;
    };
    const [station] = printed('kyotoStation');
    assert.ok(station && station.y > 9 && station.z > 85);
    for (const x of [-49, 19]) {
      // Elevated chase camera. At eye level the closest shelter can mask the sign.
      const eye = new Vector3(x, 3.35, -13);
      const ray = new Raycaster(eye, station.clone().sub(eye).normalize());
      const hit = ray.intersectObjects<Mesh>(objects)[0]!;
      assert.ok(hit.object.geometry === signs, 'occluded at ' + hit.point.toArray());
      assert.ok(hit.point.distanceTo(station) < .01);
    }
    const stops = printed('kyotoBus');
    const platforms = new Set(stops.filter(v => v.y > 3.2).map(v => v.z));
    assert.equal(platforms.size, 3);
    const fleet = stops.filter(v => v.y < 3.2);
    assert.equal(fleet.length, 10, 'a destination sign at each end of the five buses');
    for (const bus of fleet) {
      assert.ok([...platforms].some(z => bus.z - z > 5.4 && bus.z - z < 6));
    }
    const lights = meshes.get('pool')!.boundingBox!;
    assert.ok(lights.min.y > .33 && lights.max.y < .56 && lights.max.x < 0, 'light follows pavement and raised platforms');
    assert.ok(printed('kyotoPorta').length > 0);
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      assert.ok(Math.abs(b.flora[i + 1]!) < site.length / 2 && b.flora[i + 3]! > 0 && b.flora[i + 3]! < site.depth);
    }
  } finally {
    for (const g of meshes.values()) g.dispose();
    material.dispose();
  }
});

test('Kyoto’s roof service rooms step above the hall and sit on the roof slab', () => {
  const b = new CityMeshBuilder(0, 0);
  buildLandmark(b, 'kyoto-station-1952', seeded(1952));
  const mesh = b.finish(), material = new MeshBasicMaterial();
  const rooms = new Mesh(mesh.get('wall')!, material), roof = new Mesh(mesh.get('stone')!, material);
  try {
    const levels = new Set<number>();
    for (const x of [-79, -10, 15, 65]) {
      const ray = new Raycaster(new Vector3(x, 24, 111), new Vector3(0, -1, 0));
      const top = ray.intersectObject(rooms)[0]!.point.y;
      const slab = ray.intersectObject(roof)[0]!.point.y;
      assert.ok(top - slab > 1 && top - slab < 5);
      // Just above the slab the front wall should already be in place.
      const across = new Raycaster(new Vector3(x, slab + .01, 94), new Vector3(0, 0, 1), 0, 17);
      assert.ok(across.intersectObject(rooms).length > 0);
      levels.add(Math.round(top * 10));
    }
    assert.ok(levels.size >= 3);
  } finally {
    for (const g of mesh.values()) g.dispose();
    material.dispose();
  }
});
