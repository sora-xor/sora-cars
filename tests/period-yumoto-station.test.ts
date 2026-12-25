import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { streetGardens } from '../src/game/three/period-city/gardens';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityPlantingClear, poseAt, yumotoPlatforms } from '../src/game/three/period-city/layout';
import { buildOpenGround } from '../src/game/three/period-city/open-ground';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { siteBoard } from '../src/game/three/period-city/signs';
import { overlooksYumoto, yumotoGallery } from '../src/game/three/period-city/yumoto-inn';
import type { CityFixture } from '../src/game/three/period-city/buildings';

const drive = localArcadeCourse(0), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = illustratedApproach(arcadePeriodScenery(0, drive.roadRevision, drive.periodWidths), 0);
const layout = createPeriodCityLayout(course, { ...plan, groundHeightAt: () => 0, real: true });
const site = layout.landmarks.find(l => l.kind === 'yumoto-station')!, rail = yumotoPlatforms(course);
const roadPoint = (p: number, d: number) => {
  const a = poseAt(course, p);
  return new Vector3(a.x - Math.cos(a.heading) * (a.width + d), a.y + 12, a.z + Math.sin(a.heading) * (a.width + d));
};

test('local Hakone reserves the inland hall, rank and railway while archived pictures keep the previous site', () => {
  const archive = illustratedApproach(arcadePeriodScenery(0), 0);
  assert.equal(archive.landmarks.find(l => l.kind === 'yumoto-station')?.side, 1);
  assert.ok(!archive.street?.hakone1986);
  assert.equal(site.side, -1);
  assert.equal(site.p, 40);
  for (const p of [11, 25, 40, 68]) for (const d of [4, 11, 32]) {
    const pt = roadPoint(p, d);
    assert.ok(!periodCityPlantingClear(layout, pt.x, pt.z, .1));
  }
  for (const x of [-58, -26, 8, 57]) for (const z of [-6, 2, 8]) {
    const wx = rail.x + x * Math.cos(rail.yaw) + z * Math.sin(rail.yaw);
    const wz = rail.z - x * Math.sin(rail.yaw) + z * Math.cos(rail.yaw);
    assert.equal(periodCityPlantingClear(layout, wx, wz, .1), false);
  }
});

test('the two inhabited end walls face the station and stay clear of the taxi approach', () => {
  const wings = layout.lots.filter(overlooksYumoto);
  assert.deepEqual(wings.map(lot => [lot.typology, lot.storeys]), [['shophouse', 3], ['hotel', 4]]);
  const fixtures: CityFixture[] = [];
  for (const lot of wings) {
    const b = new CityMeshBuilder(0, 0), { print, window } = b;
    b.frame(lot.x, lot.base + lot.rise + .1, lot.z, lot.yaw);
    yumotoGallery(b, lot, lot.storeys * 3, fixtures);
    assert.deepEqual([b.print, b.window], [print, window]);
    const parts = b.finish();
    try {
      assert.ok(parts.has('painted') && parts.has('lamp'));
      for (const geo of parts.values()) {
        const positions = geo.getAttribute('position');
        for (let i = 0; i < positions.count; i++) {
          const x = positions.getX(i), z = positions.getZ(i);
          assert.ok(roadPlantingClear(course, x, z, 2));
          assert.ok(Number.isFinite(positions.getY(i)));
        }
      }
    } finally { for (const part of parts.values()) part.dispose(); }
  }
  assert.equal(fixtures.length, 1);
  assert.ok(fixtures[0]!.position.y > fixtures[0]!.target.y);
});

test('Yumoto trims the planter oaks below the galleries without changing the planting plan', t => {
  const previous = getPicture();
  t.after(() => setPicture(previous));
  const row = (picture: 'clean' | 'real') => {
    setPicture(picture);
    const b = new CityMeshBuilder(0, 0);
    streetGardens(b, layout, 0, 355);
    return b.flora;
  };
  const original = row('clean'), trimmed = row('real');
  assert.equal(trimmed.length, original.length);
  let trees = 0;
  for (let i = 0; i < trimmed.length; i += FLORA_STRIDE) {
    if (original[i] !== FLORA_KIND.maple) continue;
    assert.ok(trimmed[i + 5]! < original[i + 5]!);
    original[i + 5] = trimmed[i + 5]!;
    trees++;
  }
  assert.ok(trees > 0);
  assert.deepEqual(trimmed, original);
});

test('Hakone-Yumoto keeps the taxi ramp open, signs the single-storey entrance and puts the Bernina set on the near track', t => {
  const previous = getPicture(), material = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => { setPicture(previous); material.dispose(); });
  setPicture('real');
  const b = new CityMeshBuilder(0, 0), { p } = site, at = poseAt(course, p);
  buildOpenGround(b, layout, p - 1, p);
  assert.equal(b.triangles, 0, 'the hall belongs to one chunk');
  const { print, window } = b;
  buildOpenGround(b, layout, p, p + 1);
  assert.deepEqual(b.print, print);
  assert.deepEqual(b.window, window);
  const meshes = b.finish();
  for (const [key, geometry] of meshes) {
    t.after(() => geometry.dispose());
    const pos = geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getY(i)));
      assert.ok(roadPlantingClear(course, pos.getX(i), pos.getZ(i), key === 'ground' ? .28 : 1.56), key + ' intrudes on the road');
    }
  }
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    const bush = b.flora[i] === FLORA_KIND.bush;
    assert.ok(roadPlantingClear(course, b.flora[i + 1]!, b.flora[i + 3]!, bush ? 1.5 : 4));
  }
  const road = new Mesh(meshes.get('ground')!, material);
  for (const offset of [-3.5, 0, 3.5]) for (const d of [.56, 1.3, 2.11, 3, 4.8]) {
    const ray = new Raycaster(roadPoint(p + offset, d), new Vector3(0, -1, 0));
    const height = ray.intersectObject(road)[0]?.point.y;
    assert.ok(height !== undefined && height >= at.y && height <= at.y + (d < 1 ? .06 : .21));
  }
  const signs = meshes.get('sign')!, uv = signs.getAttribute('uv'), pos = signs.getAttribute('position');
  const boards = (name: Parameters<typeof siteBoard>[0]) => {
    const [u, v] = siteBoard(name), hits = [];
    for (let i = 0; i < uv.count; i++) if (Math.abs(uv.getX(i) - u) < 1e-5 && Math.abs(uv.getY(i) - v) < 1e-5)
      hits.push(new Vector3().fromBufferAttribute(pos, i));
    return hits;
  };
  const front = boards('yumotoStation');
  assert.equal(front.length, 2, 'one sign faces the road, the other the taxi square');
  assert.ok(front.every(point => point.y > at.y + 3.5 && point.y < at.y + 7.2));
  const cabs = boards('yumotoTrain');
  assert.equal(cabs.length, 2);
  assert.ok(Math.abs(cabs[0]!.distanceTo(cabs[1]!) - 28.73) < .1);
  for (const cab of cabs) {
    const d = Math.sin(rail.yaw) * (cab.x - rail.x) + Math.cos(rail.yaw) * (cab.z - rail.z);
    assert.ok(Math.abs(d + 4) < .38);
  }
});
