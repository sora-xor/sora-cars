import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGround, createArcadeGroundField } from '../src/game/three/arcade-ground';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { setTerrainRelief } from '../src/game/three/terrain';
import { cherryWalk } from '../src/game/three/period-city/cherry-walk';
import { upperDaiya } from '../src/game/three/period-city/daiya';
import { daiyaBanks, daiyaGround, NIKKO_BASHI } from '../src/game/three/period-city/daiya-plan';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, periodCityChunksNear, periodCityRouteFrame, poseAt } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { yasukawa } from '../src/game/three/period-city/yasukawa';
import { YASUKAWA_OPENINGS, yasukawaGround } from '../src/game/three/period-city/yasukawa-plan';
import { petalSite } from '../src/game/three/real/road-petals';

const drive = localArcadeCourse(2);
const course = { poses: courseDrawing(drive), length: drive.finish, circuit: false, periodWidths: true };
const plan = arcadePeriodScenery(2, drive.roadRevision, drive.periodWidths);
const field = daiyaGround(createArcadeGroundField(course.poses, () => ({ flat: true, edge: Infinity })), course);
const layout = createPeriodCityLayout(course, { ...plan, groundHeightAt: field.heightAt, real: true });

test('Yasukawa shop fittings leave the walk clear and the upper rooms span their window frames', t => {
  const old = getPicture(), mat = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => { setPicture(old); mat.dispose(); });
  const build = (p: number, mode: 'pixel' | 'real') => {
    setPicture(mode);
    const b = new CityMeshBuilder(0, 0);
    yasukawa(b, layout, p, p + .5);
    const parts = b.finish();
    t.after(() => { for (const g of parts.values()) g.dispose(); });
    return { parts, triangles: b.triangles };
  };
  // One- and two-floor shops, both directions and the tight uphill lots.
  for (const p of [2035, 2048, 2130, 2168, 2187, 2416]) {
    const real = build(p, 'real'), pixel = build(p, 'pixel');
    assert.ok(real.triangles < pixel.triangles + 520, 'shop detail at ' + p);
    assert.deepEqual(new Set(real.parts.keys()), new Set(pixel.parts.keys()));
    for (const key of ['metal', 'wall', 'glass', 'roof'] as const) {
      const pos = real.parts.get(key)!.getAttribute('position');
      assert.ok(pos.array.every(Number.isFinite));
      for (let i = 0; i < pos.count; i++)
        assert.ok(roadPlantingClear(course, pos.getX(i), pos.getZ(i), 1), key + ' blocks pavement at ' + p);
    }
    if (p !== 2035 && p !== 2048) continue;
    const at = poseAt(course, p), along = new Vector3(Math.sin(at.heading), 0, Math.cos(at.heading));
    const back = new Vector3(-along.z, 0, along.x);
    const floor = poseAt(course, p + (p === 2035 ? 6 : 5.5)).y + .11;
    const origin = new Vector3(at.x, floor, at.z).addScaledVector(back, p === 2035 ? 10 : 9);
    if (p === 2035) {
      // Cloth hangs clear of the handle and only across the door.
      const wall = new Mesh(real.parts.get('wall')!, mat);
      const door = (y: number) => {
        const eye = origin.clone().addScaledVector(along, .23).addScaledVector(back, -.5);
        eye.y += y;
        return new Raycaster(eye, back, 0, .36).intersectObject(wall).length > 0;
      };
      assert.equal(door(1.94), true);
      assert.equal(door(1.2), false);
    } else {
      const glass = real.parts.get('glass')!.getAttribute('position');
      assert.ok(new Vector3().fromBufferAttribute(glass, 0).distanceTo(new Vector3().fromBufferAttribute(glass, 1)) > 2.95);
      // Look along the first return towards the projecting meter case.
      const eye = origin.clone().addScaledVector(along, -6).addScaledVector(back, .89);
      eye.y += 1.94;
      const meter = new Mesh(real.parts.get('metal')!, mat);
      const hit = new Raycaster(eye, along, 0, .5).intersectObject(meter)[0];
      assert.ok(hit && hit.distance > .18 && hit.distance < .23);
    }
  }
});

test('the sloping lots clear the actual hillside mesh and the Omote-sandō trees grow off the gravel', t => {
  const frame = periodCityRouteFrame(course, 120);
  setTerrainRelief(plan.bankAt);
  const raw = createArcadeGroundField(course.poses, p => ({ flat: p >= 2225 && p <= 2428, edge: Infinity }));
  setTerrainRelief(null);
  const terrain = yasukawaGround(daiyaGround(raw, course), course, frame);
  const mat = new MeshBasicMaterial({ side: DoubleSide });
  const land = createArcadeGround(course.poses.filter(v => v.p > 2160 && v.p < 2460), terrain, { strip: mat, bank: mat });
  const b = new CityMeshBuilder(0, 0);
  yasukawa(b, { ...layout, groundHeightAt: terrain.heightAt }, 2200, 2400);
  const parts = b.finish(), apron = new Mesh(parts.get('ground')!, mat);
  t.after(() => {
    mat.dispose();
    for (const g of parts.values()) g.dispose();
    land.traverse(child => { if (child instanceof Mesh) child.geometry.dispose(); });
  });
  const down = new Vector3(0, -1, 0);
  for (const p of [2240, 2249, 2265, 2304, 2324, 2333, 2349, 2364, 2386]) {
    const v = poseAt(course, p);
    for (const d of [-31, -25, -9, 9, 21, 32, 37, 39.9]) {
      if (p > 2366 && d < 0) continue;
      const eye = new Vector3(v.x + Math.cos(v.heading) * d, v.y + 10, v.z - Math.sin(v.heading) * d);
      const ray = new Raycaster(eye, down);
      const pavement = ray.intersectObject(apron)[0], soil = ray.intersectObject(land, true)[0];
      assert.ok(pavement && soil && soil.point.y < pavement.point.y, 'soil above parking at ' + [p, d]);
    }
  }
  let trees = 0;
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    const x = b.flora[i + 1]!, z = b.flora[i + 3]!, at = frame(x, z);
    if (!at || at.side > 0 || at.p < 2218 || at.p > 2236 || at.beyond > 19 || b.flora[i] === FLORA_KIND.bush) continue;
    trees++;
    assert.equal(new Raycaster(new Vector3(x, b.flora[i + 2]! + 14, z), down).intersectObject(apron).length, 0);
  }
  assert.equal(trees, 4);
});

test('the old gate and cherry avenue stay with the earlier replay, local spring stands are isolated', () => {
  const b = new CityMeshBuilder(0, 0);
  cherryWalk(b, layout, 1930, 2460);
  assert.equal(b.finish().size, 0);
  assert.equal(b.flora.length, 0);
  const old = createPeriodCityLayout(course, { ...arcadePeriodScenery(2), groundHeightAt: field.heightAt });
  yasukawa(b, old, 1900, 2510);
  assert.equal(b.finish().size, 0);
  for (const p of [1940, 2032, 2150, 2305, 2460, 2650, 2880, 3120, 3360, 3620, 4200, 4550])
    assert.equal(petalSite(course, p), false);
  for (const p of [2100, 2269, 3009, 4700]) assert.ok(petalSite(course, p));
  for (const [p, owner] of [[2240, 2040], [2392, 2305], [3148, 3035], [3255, 3035]] as const) {
    const keys = periodCityChunksNear(layout, p);
    assert.equal(keys.filter(k => k === Math.floor(owner / layout.chunkLength)).length, 1);
  }
  assert.ok(!periodCityChunksNear(layout, 3258).includes(Math.floor(3035 / layout.chunkLength)));
});

test('the upstream channel is continuous under the bend with no cut through Route 120', t => {
  const a = poseAt(course, NIKKO_BASHI), c = Math.cos(a.heading), s = Math.sin(a.heading);
  const b = new CityMeshBuilder(0, 0), mat = new MeshBasicMaterial({ side: DoubleSide });
  upperDaiya(b, layout, 2000, 2080);
  const parts = b.finish(), water = new Mesh(parts.get('water')!, mat);
  t.after(() => { mat.dispose(); for (const g of parts.values()) g.dispose(); });
  for (let x = 224; x <= 354; x += 2) {
    const { south, north } = daiyaBanks(x);
    for (const t of [.15, .5, .85]) {
      const z = south + t * (north - south);
      const eye = new Vector3(a.x + x * c + z * s, a.y + 14, a.z - x * s + z * c);
      assert.equal(field.heightAt(eye.x, eye.z), null);
      assert.ok(new Raycaster(eye, new Vector3(0, -1, 0)).intersectObject(water).length);
    }
  }
  for (let p = 1930; p < 2400; p++) {
    const v = poseAt(course, p);
    for (const d of [0, v.width, v.width + 1.67])
      assert.notEqual(field.heightAt(v.x + d * Math.cos(v.heading), v.z - d * Math.sin(v.heading)), null);
  }
});

test('the shop fronts, bus court, parking bays and every root leave the road and driveways clear', t => {
  const b = new CityMeshBuilder(0, 0), mat = new MeshBasicMaterial({ side: DoubleSide });
  for (let from = 1920; from < 2480; from += 80) yasukawa(b, layout, from, from + 80);
  const parts = b.finish(), meshes = [...parts.values()].map(g => new Mesh(g, mat));
  t.after(() => { mat.dispose(); for (const g of parts.values()) g.dispose(); });
  for (const [key, g] of parts) {
    const pos = g.getAttribute('position');
    assert.ok(pos.array.every(Number.isFinite));
    for (let i = 0; i < pos.count; i++)
      assert.ok(roadPlantingClear(course, pos.getX(i), pos.getZ(i), .1), key + ' in road');
  }
  let spring = 0;
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    if (b.flora[i] === FLORA_KIND.sakura) spring++;
    assert.ok(roadPlantingClear(course, b.flora[i + 1]!, b.flora[i + 3]!, b.flora[i] === FLORA_KIND.bush ? 1.9 : 4));
  }
  assert.equal(spring, 2);
  for (const drive of YASUKAWA_OPENINGS.filter(v => v.p === 2305)) {
    for (const p of [drive.p - 3.5, drive.p, drive.p + 3.5]) {
      const v = poseAt(course, p);
      for (let d = 6; d < (drive.side > 0 ? 40 : 32); d++) {
        const eye = new Vector3(v.x + d * drive.side * Math.cos(v.heading), v.y + 12, v.z - d * drive.side * Math.sin(v.heading));
        const hit = new Raycaster(eye, new Vector3(0, -1, 0)).intersectObjects(meshes)[0];
        assert.ok(hit && Math.abs(hit.point.y - v.y) < .1, 'obstructed drive ' + [p, d, drive.side]);
      }
    }
  }
});
