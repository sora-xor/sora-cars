import assert from 'node:assert/strict';
import test from 'node:test';
import { periodStreetTrack } from '../src/game/street/period-road';
import { streetSampleIndexAtPosition } from '../src/game/street/track';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { createPeriodCityLayout, KEAGE_PASSAGE, keageApproach, keageFootprint, landmarkFootprint, periodCityPlantingClear, poseAt, type PeriodFootprint }
  from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { buildRoadStructures } from '../src/game/three/period-city/road-structures';
import { buildStreet } from '../src/game/three/period-city/street';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { publishedStreetBundle } from './helpers/published-street';

function apart(a: PeriodFootprint, b: PeriodFootprint) {
  const radius = (f: PeriodFootprint, yaw: number) =>
    Math.abs(Math.cos(yaw - f.yaw)) * f.halfX + Math.abs(Math.sin(yaw - f.yaw)) * f.halfZ;
  return [a.yaw, b.yaw, a.yaw + Math.PI / 2, b.yaw + Math.PI / 2].some(yaw =>
    Math.abs((b.x - a.x) * Math.cos(yaw) - (b.z - a.z) * Math.sin(yaw)) > radius(a, yaw) + radius(b, yaw));
}

test('Keage has a clear, continuous incline with bare November cherries and summer foliage at both road widths', () => {
  const track = publishedStreetBundle('kyoto-1986').track;
  for (const road of [track, periodStreetTrack(track)]) {
    const poses = road.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
      y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * Math.PI * 2 / 1e6 }));
    const course = { poses, length: road.lengthMm / 1000, circuit: true };
    const scene = streetScene('kyoto-1986', false, true)!;
    const g = scene.street!.galleries!.find(item => item.kind === 'keage-incline')!;
    const f = keageFootprint(course, g.from, g.to);
    const walk = keageApproach(course, f).footprint, at = poseAt(course, KEAGE_PASSAGE);
    const layout = createPeriodCityLayout(course, {
      street: scene.street, crossings: scene.crossings, landmarks: scene.landmarks, real: true, groundHeightAt: () => at.y,
      districtAt: (p, side) => {
        const sector = road.samples[streetSampleIndexAtPosition(road, p * 1000)]!.sector;
        return side < 0 ? scene.districts[sector]!.right : scene.districts[sector]!.left;
      },
    });
    assert.ok(layout.lots.every(l => apart(l.footprint, f)));
    assert.ok(scene.landmarks.every(site => apart(landmarkFootprint(course, site), f)));
    assert.ok(layout.lots.every(l => apart(l.footprint, walk)));
    // At ground level the tunnel extends nearly four metres into the incline.
    // Check a point well behind the portal independently of the reservation.
    const portal = keageApproach(course, f);
    const insideX = f.x + 1.6 * Math.cos(f.yaw) + portal.z * Math.sin(f.yaw);
    const insideZ = f.z - 1.6 * Math.sin(f.yaw) + portal.z * Math.cos(f.yaw);
    assert.equal(layout.vegetationGroundHeightAt(insideX, insideZ), null);
    for (const dx of [-walk.halfX, 0, walk.halfX]) {
      const x = walk.x + dx * Math.cos(walk.yaw), z = walk.z - dx * Math.sin(walk.yaw);
      assert.ok(roadPlantingClear(course, x, z, 1));
      assert.ok(!periodCityPlantingClear(layout, x, z, .3));
      assert.equal(layout.vegetationGroundHeightAt(x, z), null);
      assert.equal(layout.groundHeightAt(x, z), at.y);
    }
    // Exercise the autumn verge's own grass and susuki scatter as well as
    // the tree reservation. Preserve the planted bank either side.
    const verge = new CityMeshBuilder(at.x, at.z);
    buildStreet(verge, layout, KEAGE_PASSAGE - 8, KEAGE_PASSAGE + 8);
    assert.ok(verge.flora.length > 0);
    for (let i = 0; i < verge.flora.length; i += FLORA_STRIDE) {
      const dx = at.x + verge.flora[i + 1]! - walk.x, dz = at.z + verge.flora[i + 3]! - walk.z;
      assert.ok(Math.abs(dx * Math.cos(walk.yaw) - dz * Math.sin(walk.yaw)) > walk.halfX + .6 ||
        Math.abs(dx * Math.sin(walk.yaw) + dz * Math.cos(walk.yaw)) > walk.halfZ + .6);
    }
    for (let z = -f.halfZ; z <= f.halfZ; z++) {
      const xw = f.x + Math.sin(f.yaw) * z, zw = f.z + Math.cos(f.yaw) * z;
      assert.ok(roadPlantingClear(course, xw, zw, f.halfX + 1.7));
      assert.ok(!periodCityPlantingClear(layout, xw, zw, 1));
    }
    const bake = (summer: boolean, step: number) => {
      const builder = new CityMeshBuilder(0, 0);
      const plan = { ...layout, course: { ...course, storySummer: summer }, street: streetScene('kyoto-1986', summer)!.street! };
      for (let p = Math.floor(g.from / step) * step; p < g.to; p += step)
        buildRoadStructures(builder, plan, Math.max(g.from, p), Math.min(g.to, p + step));
      const meshes = builder.finish();
      assert.ok(meshes.has('wall') && meshes.has('metal') && meshes.has('ground') && meshes.has('stone'));
      for (const mesh of meshes.values()) {
        const v = mesh.getAttribute('position');
        for (let i = 0; i < v.count; i++) {
          assert.ok(Number.isFinite(v.getY(i)) && roadPlantingClear(course, v.getX(i), v.getZ(i), .5));
        }
        mesh.dispose();
      }
      const leaves: string[] = [];
      for (let i = 0; i < builder.flora.length; i += FLORA_STRIDE) {
        assert.ok(roadPlantingClear(course, builder.flora[i + 1]!, builder.flora[i + 3]!, 1.2));
        leaves.push(builder.flora.slice(i, i + FLORA_STRIDE).join(','));
      }
      return leaves.sort();
    };
    assert.equal(bake(false, 80).length, 0);
    const summer = bake(true, 80);
    assert.ok(summer.length > 40);
    assert.deepEqual(summer, bake(true, 1000));
  }
});
