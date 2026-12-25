import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DoubleSide, Matrix4, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { crossingRailSpan } from '../src/game/three/infrastructure';
import { avenueTrees } from '../src/game/three/period-city/cherry-walk';
import { daiya } from '../src/game/three/period-city/daiya';
import { daiyaBanks, daiyaGround, NIKKO_BASHI, SACRED } from '../src/game/three/period-city/daiya-plan';
import { approachAt, fixtureStation } from '../src/game/three/period-city/fixtures';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { kanayaGround } from '../src/game/three/period-city/kanaya-plan';
import { arcadePeriodScenery, createPeriodCityLayout, mountainDeckSection, periodCityChunksNear, periodCityRouteFrame, poseAt } from '../src/game/three/period-city/layout';
import { PeriodPeople } from '../src/game/three/period-city/people';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { SPRITE_LAYOUT } from '../src/game/three/period-city/street-sprites';
import { CherryWind } from '../src/game/three/real/cherry-wind';
import { RoadPetals } from '../src/game/three/real/road-petals';
import { setTerrainRelief } from '../src/game/three/terrain';

const drive = localArcadeCourse(2);
const course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = arcadePeriodScenery(2, drive.roadRevision, drive.periodWidths);
setTerrainRelief(plan.bankAt);
const field = daiyaGround(kanayaGround(createArcadeGroundField(course.poses,
  () => ({ flat: false, edge: Infinity })), course), course);
const layout = createPeriodCityLayout(course, { ...plan, groundHeightAt: field.heightAt, real: true });
setTerrainRelief(null);
const bridge = poseAt(course, NIKKO_BASHI), c = Math.cos(bridge.heading), s = Math.sin(bridge.heading);
const point = (x: number, y: number, z: number) =>
  new Vector3(bridge.x + x * c + z * s, bridge.y + y, bridge.z - x * s + z * c);

test('the 38 m steel span straddles the traced Daiya bed before the turn, with two 2.5 m footways', () => {
  const road = JSON.parse(readFileSync(new URL('../world/research/arcade/nikko-route-119-120.road.json', import.meta.url), 'utf8'));
  const rows: number[][] = road.stations.filter(([p]: number[]) => p >= 1835 && p <= 1885);
  // Match the midpoint of the channel. The two low samples are
  // 5 m apart with a 2 cm elevation difference, away from either lip.
  const bed = rows.filter(row => row[3]! < 591);
  assert.equal(NIKKO_BASHI, (bed[0]![0]! + bed.at(-1)![0]!) / 2 - 100);
  const middle = rows.find(r => r[0] === NIKKO_BASHI + 100)!;
  assert.ok(rows[0]![3]! - middle[3]! > 5 && rows.at(-1)![3]! - middle[3]! > 5);
  const decks = layout.crossings;
  assert.deepEqual(decks.find(d => d.kind === 'shinkyo'), { kind: 'shinkyo', p: NIKKO_BASHI, half: 19, span: 150, rail: 'giboshi' });
  for (let p = 1741; p <= 1779; p++) {
    const { width } = poseAt(course, p), section = mountainDeckSection(decks, p, width);
    assert.equal(width, 5);
    assert.equal(section.asphalt, 5.5);
    assert.equal(section.kerb + width - section.asphalt, 2.5);
    assert.equal(fixtureStation(p, -1, [], decks, []), null);
    if (p < 1779) assert.equal(crossingRailSpan(p, 1, [], true, 0, decks), null);
  }
  assert.equal(poseAt(course, 1900).width, 2.85);
  assert.deepEqual([...avenueTrees(layout, 1700, 1930)], []);
  assert.equal(mountainDeckSection(arcadePeriodScenery(2).crossings, 1760, 5).kerb, 1.67);
});

test('the walk stays on the pavement and only riders use the lowered entrances', () => {
  const people = new PeriodPeople(), matrix = new Matrix4(), frame = periodCityRouteFrame(course, 6);
  const openings = layout.street.approaches!;
  let onBridge = 0, riding = 0;
  for (const p of [1489, NIKKO_BASHI]) for (const time of [0, 4, 9, 13, 21, 25, 31, 35, 51]) {
    people.update(layout, p, time);
    const sprites = people.mesh.geometry.getAttribute('spriteA');
    for (let i = 0; i < people.mesh.count; i++) {
      people.mesh.getMatrixAt(i, matrix);
      const foot = new Vector3().setFromMatrixPosition(matrix);
      const at = frame(foot.x, foot.z);
      if (!at) continue;
      const height = foot.y - poseAt(course, at.p).y;
      if (approachAt(openings, at.p, at.side, 0)) {
        assert.equal(sprites.getY(i), SPRITE_LAYOUT.rider, 'walker above driveway at ' + at.p);
        assert.ok(Math.abs(height - .05) < .015);
        riding++;
      } else if (Math.abs(at.p - NIKKO_BASHI) < 19) {
        assert.ok(Math.abs(height - .18) < .015 && at.beyond > .8 && at.beyond < 2.35);
        onBridge++;
      }
    }
  }
  assert.ok(onBridge && riding);
});

test('the river stays loaded beside Route 120 until the last reach is behind the camera', () => {
  const river = Math.floor(NIKKO_BASHI / layout.chunkLength);
  for (const p of [1949, 1950, 2030, 2140]) {
    const keys = periodCityChunksNear(layout, p);
    assert.equal(keys.filter(key => key === river).length, 1);
    assert.equal(periodCityChunksNear({ ...layout, street: { ...layout.street, nikkoStations: undefined } }, p)
      .includes(river), p === 1949);
  }
  assert.ok(!periodCityChunksNear(layout, 2141).includes(river));
});

test('fallen and windblown petals return with the cherry trees beyond the crossing', t => {
  const actual = { ...course, key: 2, periodWidths: true };
  const petals = new RoadPetals(actual), wind = new CherryWind(actual);
  t.after(() => {
    for (const { mesh } of [petals, wind]) {
      mesh.geometry.dispose();
      for (const material of [mesh.material].flat()) material.dispose();
    }
  });
  // Drive back to the bridge, checking that cached batches clear too.
  for (const p of [NIKKO_BASHI, 2100, NIKKO_BASHI]) {
    const a = poseAt(course, p), eye = new Vector3(a.x, a.y + 2, a.z);
    petals.update(eye);
    wind.update(p, eye, 1, [], false);
    assert.equal(petals.mesh.count > 0, p === 2100);
    assert.equal(wind.mesh.count > 0, p === 2100);
  }
});

test('the banks, railings, parapets and all roots stay out of both lanes including the curved exit', t => {
  const b = new CityMeshBuilder(0, 0);
  daiya(b, layout);
  const parts = b.finish();
  t.after(() => { for (const shape of parts.values()) shape.dispose(); });
  assert.ok(b.flora.length / FLORA_STRIDE > 55);
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    const x = b.flora[i + 1]!, z = b.flora[i + 3]!;
    assert.ok(roadPlantingClear(course, x, z, b.flora[i] === FLORA_KIND.bush ? 2.2 : 6.3));
    assert.ok(Math.abs(field.heightAt(x, z)! - b.flora[i + 2]! - .1) < .01);
  }
  const frame = periodCityRouteFrame(course, 10);
  for (const [key, g] of parts) {
    const pos = g.getAttribute('position');
    assert.ok(pos.array.every(Number.isFinite));
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      if (roadPlantingClear(course, x, z, .14)) continue;
      // The slab sits below the road's local grade. Use the height of
      // that station, since the south end is 30 cm above midspan.
      const at = poseAt(course, frame(x, z)!.p);
      assert.ok(pos.getY(i) < at.y - .025, key + ' encroaches at ' + [x, z, at.p, pos.getY(i) - at.y]);
    }
  }
});

test('the river continues under both spans and the two landings reach dry stone', t => {
  const b = new CityMeshBuilder(0, 0);
  daiya(b, layout);
  const parts = b.finish(), mat = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => { mat.dispose(); for (const g of parts.values()) g.dispose(); });
  const channel = new Mesh(parts.get('water')!, mat), platform = new Mesh(parts.get('granite')!, mat);
  const down = new Vector3(0, -1, 0);
  for (let x = -150; x <= 214; x += 2) {
    const { south, north } = daiyaBanks(x);
    for (const t of [.15, .5, .85]) {
      const at = point(x, 0, south * t + north * (1 - t));
      assert.equal(field.heightAt(at.x, at.z), null, 'soil through stream at ' + x);
      const hit = new Raycaster(at, down).intersectObject(channel)[0];
      assert.ok(hit && Math.abs(hit.distance - 7) < .01);
    }
  }
  const ct = Math.cos(SACRED.turn), st = Math.sin(SACRED.turn);
  for (const s of [-1, 1]) for (const x of [-2.7, 0, 2.7]) for (const z of [13.9, 14.5, 15.8]) {
    const at = point(SACRED.x + x * ct + s * z * st, 1, SACRED.z - x * st + s * z * ct);
    const hit = new Raycaster(at, down).intersectObject(platform)[0];
    assert.ok(hit && Math.abs(hit.distance - .82) < .025);
  }
});
