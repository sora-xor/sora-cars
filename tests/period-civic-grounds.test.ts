import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { compileStreetTrack } from '../scripts/lib/street-track-compiler';
import { periodStreetTrack } from '../src/game/street/period-road';
import { woodlandDensity } from '../src/game/three/period-planting';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { buildLandmark } from '../src/game/three/period-city/landmarks';
import { createPeriodCityLayout, landmarkFootprint, periodCityPlantingClear, periodCityRouteFrame,
  poseAt, seeded, tokyoDistrictAt, type PeriodSide } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { streetScene } from '../src/game/three/period-city/street-scenes';
import { STREET_LAMP } from '../src/game/three/world-gi';

function route(id: 'nara-1986' | 'tokyo-1986', archived = false) {
  const file = new URL(`../world/authoring/${id}.json`, import.meta.url);
  const original = compileStreetTrack(JSON.parse(readFileSync(file, 'utf8')));
  const track = archived ? original : periodStreetTrack(original);
  const scene = streetScene(id)!;
  const poses = track.samples.map(s => ({ p: s.progressMm / 1000, x: -s.eastMm / 1000, z: s.northMm / 1000,
    y: s.elevationMm / 1000, width: s.halfWidthMm / 1000, heading: -s.headingMicroturn * 2 * Math.PI / 1e6 }));
  const course = { length: track.lengthMm / 1000, circuit: track.topology === 'circuit', poses };
  const districtAt = (p: number, side: PeriodSide) => {
    let lo = 0, hi = poses.length;
    while (hi - lo > 1) {
      const mid = (lo + hi) >>> 1;
      if (poses[mid]!.p <= p) lo = mid;
      else hi = mid;
    }
    const sector = track.samples[lo]!.sector;
    if (id === 'tokyo-1986') return tokyoDistrictAt(sector, p, side);
    return side === 1 ? scene.districts[sector]!.left : scene.districts[sector]!.right;
  };
  return createPeriodCityLayout(course, { ...scene, districtAt, real: true, groundHeightAt: () => 0 });
}

test('Ichibanchō cherries flank the embassy gate at both road widths and keep their positions in summer', () => {
  for (const archived of [false, true]) {
    const layout = route('tokyo-1986', archived), site = layout.landmarks.find(l => l.kind === 'british-embassy')!;
    const frame = periodCityRouteFrame(layout.course, 20);
    const spacing = layout.course.length / Math.ceil(layout.course.length / STREET_LAMP.spacing);
    const nearestLamp = (p: number) => Math.abs(p - Math.round(p / spacing) * spacing);
    const poles: number[] = [];
    for (const a of layout.course.poses) if (a.p - (poles.at(-1) ?? -Infinity) >= 46) poles.push(a.p);
    assert.ok(nearestLamp(site.p) > 7 && poles.every(p => Math.abs(site.p - p) > 7));
    assert.ok(Math.abs(site.p - (Math.round((site.p - 16) / 32) * 32 + 16)) > 7);
    const trees = (storySummer: boolean) => {
      const b = new CityMeshBuilder(0, 0), row: number[] = [], garden: number[] = [];
      buildOpenGround(b, { ...layout, course: { ...layout.course, storySummer } }, site.p, site.p + 1);
      for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
        const x = b.flora[i + 1]!, z = b.flora[i + 3]!, a = frame(x, z);
        if (a?.side !== -1) continue;
        assert.equal(b.flora[i], storySummer ? FLORA_KIND.maple : FLORA_KIND.sakura);
        if (storySummer) assert.ok(b.flora[i + 7]! > b.flora[i + 6]!, 'green foliage');
        assert.ok(Math.abs(a.p - site.p) > 11 && Math.abs(a.p - site.p) < 89);
        assert.ok(roadPlantingClear(layout.course, x, z, 2));
        assert.equal(periodCityPlantingClear(layout, x, z, .1), false, 'no second tree pool in the avenue');
        if (a.beyond < site.clearance) {
          assert.ok(Math.abs(a.beyond - 2.62) < .1);
          assert.ok(nearestLamp(a.p) > 1.8 && poles.every(p => Math.abs(p - a.p) > 1.5));
          row.push(a.p);
        } else garden.push(a.p);
      }
      assert.equal(row.length, 20);
      assert.equal(garden.length, 6);
      return { row, garden };
    };
    assert.deepEqual(trees(true), trees(false));
  }
});

test('the National Theatre garden has black pines and both buildings have paved entrances', () => {
  const layout = route('tokyo-1986'), frame = periodCityRouteFrame(layout.course, 60);
  const b = new CityMeshBuilder(0, 0);
  buildOpenGround(b, layout, 1990, 2215);
  const courts = layout.landmarks.filter(site => site.approach && site.p >= 1990 && site.p < 2215);
  const split = new CityMeshBuilder(0, 0);
  buildOpenGround(split, layout, 1990, 2033);
  buildOpenGround(split, layout, 2033, 2151);
  buildOpenGround(split, layout, 2151, 2215);
  const garden = (builder: CityMeshBuilder) => {
    const plants = [];
    for (let i = 0; i < builder.flora.length; i += FLORA_STRIDE) {
      if (frame(builder.flora[i + 1]!, builder.flora[i + 3]!)?.side === -1) plants.push(builder.flora.slice(i, i + FLORA_STRIDE));
    }
    return plants;
  };
  assert.deepEqual(garden(split), garden(b), 'the same plants across irregular chunk boundaries');
  for (const g of split.finish().values()) g.dispose();
  assert.equal(courts.length, 2);
  let pines = 0;
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    const x = b.flora[i + 1]!, z = b.flora[i + 3]!, a = frame(x, z);
    if (!a || a.side === 1) continue;
    assert.ok(roadPlantingClear(layout.course, x, z, 2));
    assert.ok(courts.every(l => Math.abs(l.p - a.p) > l.approach! / 2));
    if (b.flora[i] === FLORA_KIND.pine) {
      assert.ok(a.p >= 1990 && a.p < 2100 && a.beyond < 40);
      pines++;
    }
  }
  assert.ok(pines >= 20, `${pines} pines on the theatre lawn`);
  const meshes = b.finish(), stone = meshes.get('stone')!.getAttribute('position');
  for (const site of courts) {
    assert.equal(woodlandDensity('tokyo-1986', site.p, 'park', false, -1), 0);
    assert.ok(Array.from({ length: stone.count }, (_, i) => frame(stone.getX(i), stone.getZ(i))).some(a =>
      a && a.side === -1 && a.beyond < 2 && Math.abs(a.p - site.p) < site.approach! / 2), 'paving meets the sidewalk');
  }
  for (const g of meshes.values()) g.dispose();
});

test('only two hillside inns stand off the Mikasa loop, with open forest on the hairpins beyond', () => {
  const layout = route('nara-1986');
  const inns = layout.landmarks.filter((l): l is typeof l & { kind: 'heijo-inn' | 'mikasa-inn' } =>
    l.kind === 'heijo-inn' || l.kind === 'mikasa-inn');
  assert.deepEqual(inns.map(l => [l.kind, l.p, l.side, l.clearance]), [['heijo-inn', 4135, 1, 69], ['mikasa-inn', 4220, 1, 45]]);
  assert.ok(!layout.lots.some(l => l.p > 4100 && l.p < 4900));
  for (const side of [-1, 1] as const) {
    for (let p = 4240; p <= 4800; p += 10) assert.equal(layout.districtAt(p, side), 'forest');
    assert.ok(woodlandDensity('nara-1986', 4500, 'forest', false, side) > .8);
  }
  for (const inn of inns) {
    assert.equal(woodlandDensity('nara-1986', inn.p, 'forest', false, 1), 0);
    assert.ok(woodlandDensity('nara-1986', inn.p, 'forest', false, -1) > .8);
    const f = landmarkFootprint(layout.course, inn);
    assert.ok(roadPlantingClear(layout.course, f.x, f.z, Math.hypot(f.halfX, f.halfZ)));
    assert.equal(periodCityPlantingClear(layout, f.x, f.z, 1), false);
    const b = new CityMeshBuilder(0, 0);
    buildLandmark(b, inn.kind, seeded(1986));
    const meshes = b.finish();
    assert.ok(meshes.has('roof') && meshes.has('glass') && meshes.has('stone'));
    for (const g of meshes.values()) {
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      assert.ok(min.x >= -f.halfX && max.x <= f.halfX && min.z >= 0 && max.z <= inn.depth);
      g.dispose();
    }
  }
});

test('stone walks connect both hillside inns to the pavement with no gaps, plants or road intrusion', () => {
  const layout = route('nara-1986');
  const material = new MeshBasicMaterial();
  for (const inn of layout.landmarks) {
    if (inn.kind !== 'heijo-inn' && inn.kind !== 'mikasa-inn') continue;
    const b = new CityMeshBuilder(0, 0);
    buildOpenGround(b, layout, inn.p, inn.p + 1);
    const meshes = b.finish(), stone = new Mesh(meshes.get('stone')!, material);
    const pose = poseAt(layout.course, inn.p);
    const x = inn.kind === 'heijo-inn' ? .72 : 0, c = Math.cos(pose.heading), s = Math.sin(pose.heading);
    const point = (distance: number, along = x) => new Vector3(pose.x + c * (pose.width + distance) - s * along,
      pose.y + 5, pose.z - s * (pose.width + distance) - c * along);
    const down = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
    for (const offset of [-1, 0, 1]) {
      let previous = pose.y + .18;
      for (let i = 0; i <= (inn.clearance - 1) * 5; i++) {
        const from = point(1.55 + i / 5, x + offset);
        assert.ok(roadPlantingClear(layout.course, from.x, from.z, 1));
        assert.equal(periodCityPlantingClear(layout, from.x, from.z, .1), false);
        down.ray.origin.copy(from);
        const h = down.intersectObject(stone)[0]?.point.y;
        assert.ok(h !== undefined && h >= previous - .002 && h - previous < .17, `${inn.kind}: ${i} ${previous} to ${h}`);
        previous = h;
      }
      assert.ok(Math.abs(previous - pose.y - 3.72) < .002);
    }
    const glass = new Mesh(meshes.get('glass')!, material);
    const origin = point(inn.clearance, x + .5);
    origin.y = pose.y + 3.72 + .17;
    assert.ok(new Raycaster(origin, new Vector3(c, 0, -s), 0, 2).intersectObject(glass).length > 0, 'door glazing reaches the threshold');
    for (const mesh of meshes.values()) mesh.dispose();
  }
  material.dispose();
});
