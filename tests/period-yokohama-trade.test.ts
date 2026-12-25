import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { arcadeFramePoint, SHINKO_1986, shinkoStation } from '../src/game/arcade-geography';
import { arcadeDriveCourse, courseDrawing } from '../src/game/drive/course';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { arcadePeriodScenery, createPeriodCityLayout, landmarkFootprint, periodCityPlantingClear, seeded, type PeriodFootprint }
  from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { siteBoard } from '../src/game/three/period-city/signs';

test('The Trade Center rises behind the low exhibition wing and looks across a planted pedestrian plaza', () => {
  const b = new CityMeshBuilder(0, 0);
  buildLandmark(b, 'yokohama-trade', seeded(1975));
  const site = arcadePeriodScenery(1).landmarks.find(l => l.kind === 'yokohama-trade')!;
  const meshes = b.finish(), material = new MeshBasicMaterial();
  try {
    const objects = [...meshes.values()].map(g => new Mesh(g, material));
    for (const [key, g] of meshes) {
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      assert.ok(min.x >= -site.length / 2 && max.x <= site.length / 2 && min.z >= 0 && max.z <= site.depth, key);
      if (key === 'metal') assert.ok(max.y > 49 && max.y <= 50);
    }
    const pos = meshes.get('glass')!.getAttribute('position'), levels = new Set<number>();
    for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i) - 12) < .1) levels.add(pos.getY(i));
    assert.equal(levels.size, 2 * 11);
    const surface = (x: number, z: number) =>
      new Raycaster(new Vector3(x, 55, z), new Vector3(0, -1, 0)).intersectObjects<Mesh>(objects)[0]!;
    assert.ok(surface(-31, 11).point.y < 11);
    assert.ok(surface(-31, 30).point.y > 44);
    assert.ok(surface(-3, 6).point.y < .3 && surface(-3, 15).point.y > 1.4);
    assert.ok(surface(22, 9).point.y < .2);
    assert.ok(surface(47, 18).object.geometry === meshes.get('water'));
    assert.ok(b.flora.length > 0);
    for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
      const x = b.flora[i + 1]!, z = b.flora[i + 3]!;
      assert.ok(x < -13 || x > 5);
      assert.ok(Math.abs(surface(x, z).point.y - b.flora[i + 2]!) < .01);
    }
    const [u0, v0, u1, v1] = siteBoard('yokohamaTrade');
    const uv = [u0, v0, u1, v0, u1, v1, u0, v1].map(Math.fround);
    const signs = meshes.get('sign')!;
    assert.deepEqual([...signs.getAttribute('uv').array], [...uv, ...uv]);
    const eye = new Vector3(-24, 1.4, -12);
    for (const target of [new Vector3(-18, 44.5, 22.74), new Vector3(-4.65, 5.8, 17.48)]) {
      const ray = new Raycaster(eye, target.sub(eye).normalize());
      assert.ok(ray.intersectObjects<Mesh>(objects)[0]?.object.geometry === signs);
    }
  } finally {
    material.dispose();
    for (const g of meshes.values()) g.dispose();
  }
});

function separate(a: PeriodFootprint, b: PeriodFootprint) {
  const radius = (f: PeriodFootprint, yaw: number) =>
    f.halfX * Math.abs(Math.cos(f.yaw - yaw)) + f.halfZ * Math.abs(Math.sin(f.yaw - yaw));
  return [a.yaw, b.yaw, a.yaw + Math.PI / 2, b.yaw + Math.PI / 2].some(yaw =>
    Math.abs((a.x - b.x) * Math.cos(yaw) - (a.z - b.z) * Math.sin(yaw)) > radius(a, yaw) + radius(b, yaw));
}

test('The two Harbor Run alignments keep the trade block and its steps clear of lots, street trees and Kenmin Hall', () => {
  const pin = arcadeFramePoint(1, 35.446822, 139.645763);
  for (const revision of [undefined, SHINKO_1986] as const) {
    const drive = arcadeDriveCourse(1, revision), plan = arcadePeriodScenery(1, revision);
    const course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
    const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: () => 0 });
    const site = plan.landmarks.find(l => l.kind === 'yokohama-trade')!;
    assert.equal(site.side, -1);
    assert.equal(site.p, revision ? shinkoStation(2263) : 2263);
    assert.equal(plan.districtAt(site.p, 1), 'park');
    const f = landmarkFootprint(course, site), c = Math.cos(f.yaw), s = Math.sin(f.yaw);
    assert.ok(Math.abs((pin.left - f.x) * c - (pin.ahead - f.z) * s + 18) < 5);
    assert.ok(layout.lots.every(l => separate(l.footprint, f)));
    assert.ok(plan.landmarks.every(l => l === site || separate(landmarkFootprint(course, l), f)));
    for (let x = -f.halfX; x <= f.halfX; x += 2) for (let z = -f.halfZ; z <= f.halfZ; z += 2) {
      const wx = f.x + x * c + z * s, wz = f.z + z * c - x * s;
      assert.ok(roadPlantingClear(course, wx, wz, 2.6));
      assert.equal(periodCityPlantingClear(layout, wx, wz, .5), false);
    }
  }
});
