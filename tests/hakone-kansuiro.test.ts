import assert from 'node:assert/strict';
import test from 'node:test';
import { arcadeDriveCourse, courseDrawing } from '../src/game/drive/course';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { arcadePeriodScenery, createPeriodCityLayout, landmarkFootprint, poseAt, seeded,
  type PeriodFootprint } from '../src/game/three/period-city/layout';

const scene = arcadePeriodScenery(0);
const sites = ['kansuiro', 'kansuiro-annex'] as const;

function apart(a: PeriodFootprint, b: PeriodFootprint) {
  const extent = (f: PeriodFootprint, angle: number) =>
    Math.abs(Math.cos(f.yaw - angle)) * f.halfX + Math.abs(Math.sin(f.yaw - angle)) * f.halfZ;
  return [a.yaw, b.yaw, a.yaw + Math.PI / 2, b.yaw + Math.PI / 2].some(angle =>
    Math.abs((a.x - b.x) * Math.cos(angle) - (a.z - b.z) * Math.sin(angle)) > extent(a, angle) + extent(b, angle));
}

test('Kansuirō and its western annex face different stretches of Route 1 without crossing either road width', () => {
  for (const widths of [undefined, true] as const) {
    const drive = arcadeDriveCourse(0, undefined, widths);
    const course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
    const layout = createPeriodCityLayout(course, { ...scene, real: true, groundHeightAt: () => 31 });
    const [main, annex] = sites.map(kind => {
      const site = scene.landmarks.find(l => l.kind === kind)!;
      assert.equal(site.side, 1);
      const f = landmarkFootprint(course, site);
      assert.ok(scene.landmarks.every(other => other === site || apart(f, landmarkFootprint(course, other))));
      assert.ok(layout.lots.every(lot => apart(f, lot.footprint)));
      for (let p = 1000; p <= 1250; p += .5) {
        const road = poseAt(course, p), dx = road.x - f.x, dz = road.z - f.z;
        const x = dx * Math.cos(f.yaw) - dz * Math.sin(f.yaw), z = dz * Math.cos(f.yaw) + dx * Math.sin(f.yaw);
        const distance = Math.hypot(Math.max(0, Math.abs(x) - f.halfX), Math.max(0, Math.abs(z) - f.halfZ));
        assert.ok(distance > road.width + 1, kind + ' at ' + p);
      }
      return f;
    });
    assert.ok(Math.abs(main!.yaw - annex!.yaw) > Math.PI / 6);
  }
});

test('the road sees three floors of galleries, the lantern-lit entrance and the taller hall behind', () => {
  for (const kind of sites) {
    const site = scene.landmarks.find(l => l.kind === kind)!;
    const b = new CityMeshBuilder(0, 0);
    buildLandmark(b, kind, seeded(1919));
    const meshes = b.finish(), windows = meshes.get('glass')!.getAttribute('position');
    const storeys = new Set<number>();
    for (let i = 0; i < windows.count; i++) {
      if (windows.getZ(i) > 1.4) continue;
      storeys.add(Math.floor((windows.getY(i) - .47) / 3.14));
    }
    assert.deepEqual([...storeys].sort(), [0, 1, 2]);
    if (kind === 'kansuiro') {
      assert.ok(meshes.has('lamp'));
      const roof = meshes.get('roof')!.getAttribute('position');
      let entrance = 0, hall = 0;
      for (let i = 0; i < roof.count; i++) {
        if (roof.getZ(i) < 20) entrance = Math.max(entrance, roof.getY(i));
        else hall = Math.max(hall, roof.getY(i));
      }
      assert.ok(hall > entrance && entrance > 12);
    }
    for (const [material, geometry] of meshes) {
      geometry.computeBoundingBox();
      const { min, max } = geometry.boundingBox!;
      assert.ok(min.x >= -site.length / 2 && max.x <= site.length / 2 && min.z >= 0 && max.z <= site.depth, material);
      geometry.dispose();
    }
  }
});
