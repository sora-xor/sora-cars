import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGroundField } from '../src/game/three/arcade-ground';
import { getPicture, setPicture } from '../src/game/three/graphics';
import { fixtureStation } from '../src/game/three/period-city/fixtures';
import { FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { NISHI_SANDO, nishiSando } from '../src/game/three/period-city/nishi-sando';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { siteBoard } from '../src/game/three/period-city/signs';
import { setTerrainRelief } from '../src/game/three/terrain';

const drive = localArcadeCourse(2), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = arcadePeriodScenery(2, drive.roadRevision, drive.periodWidths);
setTerrainRelief(plan.bankAt);
const ground = createArcadeGroundField(course.poses, () => ({ edge: Infinity, flat: false }));
const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: ground.heightAt });
setTerrainRelief(null);
const a = poseAt(course, NISHI_SANDO), c = Math.cos(a.heading), s = Math.sin(a.heading);

test('the western approach lies on the north side at the traced intersection, only in the revised race', () => {
  // Read the centre of the oblique junction from GSI 18/232723/102258.
  const { stations } = JSON.parse(readFileSync(new URL('../world/research/arcade/nikko-route-119-120.road.json', import.meta.url), 'utf8'));
  const [, lat, lon] = stations.find(([d]: number[]) => d === NISHI_SANDO + 100);
  const x = ((lon + 180) * 2 ** 18 / 360 - 232723) * 256;
  const y = ((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) * 2 ** 17 - 102258) * 256;
  assert.ok(Math.hypot(x - 119, y - 30) < 3);
  assert.ok(!layout.lots.some(l => l.row === 1 && l.side === -1 && Math.abs(l.p - NISHI_SANDO) < 37));
  for (let p = 2467; p <= 2479; p++) {
    assert.equal(fixtureStation(p, -1, [], [], layout.street.approaches!), null);
  }
  const b = new CityMeshBuilder(0, 0);
  nishiSando(b, { ...layout, street: arcadePeriodScenery(2).street! }, 0, 5400);
  assert.equal(b.triangles, 0);
});

test('the shop terraces and their trees stay clear of both roads and stream exactly once', t => {
  const b = new CityMeshBuilder(0, 0), split = new CityMeshBuilder(0, 0);
  nishiSando(b, layout, 2300, 2600);
  nishiSando(split, layout, 2300, NISHI_SANDO);
  assert.equal(split.triangles, 0);
  nishiSando(split, layout, NISHI_SANDO, 2600);
  assert.ok(b.flora.length > 0);
  assert.deepEqual(b.flora, split.flora);
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    const x = b.flora[i + 1]!, z = b.flora[i + 3]!;
    assert.ok(roadPlantingClear(course, x, z, 1.4));
    const along = (x - a.x) * s + (z - a.z) * c;
    const back = (z - a.z) * s - (x - a.x) * c - a.width;
    assert.ok(Math.abs(along - (1.95 + .53 * back)) > 10, 'tree on the side street');
  }
  const meshes = b.finish(), other = split.finish(), mat = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => { for (const m of [...meshes.values(), ...other.values()]) m.dispose(); mat.dispose(); });
  for (const [key, g] of meshes) {
    const pos = g.getAttribute('position');
    assert.deepEqual(pos.array, other.get(key)!.getAttribute('position').array);
    assert.ok(pos.array.every(Number.isFinite));
    for (let i = 0; i < pos.count; i++)
      assert.ok(roadPlantingClear(course, pos.getX(i), pos.getZ(i), .16), key + ' intersects Route 120');
  }
  const uv = meshes.get('sign')!.getAttribute('uv');
  for (const name of ['fujiyaKanko', 'tobuKanko', 'nishiSando', 'nikkoYuba'] as const) {
    const [l, b, r, t] = siteBoard(name);
    let count = 0;
    for (let i = 0; i < uv.count; i++) {
      if (uv.getX(i) >= l - 1e-6 && uv.getX(i) <= r + 1e-6 && uv.getY(i) >= b - 1e-6 && uv.getY(i) <= t + 1e-6) count++;
    }
    assert.ok(count >= 4, name);
  }
  const surfaces = [...meshes.values()].map(g => new Mesh(g, mat));
  for (const offset of [-3.6, 0, 3.6]) {
    let prev = -Infinity;
    for (let z = .5; z < 45; z += .5) {
      const x = 1.95 + .53 * z + offset;
      const at = new Vector3(a.x + s * x - c * (z + a.width), a.y + 18, a.z + c * x + s * (z + a.width));
      const hit = new Raycaster(at, new Vector3(0, -1, 0)).intersectObjects<Mesh>(surfaces)[0];
      assert.ok(hit && hit.object.geometry === meshes.get('ground'), 'blocked approach at ' + [offset, z]);
      assert.ok(hit.point.y > prev && hit.point.y - a.y < 6.1);
      const h = layout.groundHeightAt(at.x, at.z);
      assert.ok(h === null || hit.point.y >= h, 'ground above drive at ' + [offset, z, hit.point.y, h]);
      prev = hit.point.y;
    }
  }
});

test('Real tourist centres have individual stairs and framed windows outside the two roads', t => {
  const old = getPicture();
  t.after(() => setPicture(old));
  const build = (mode: 'real' | 'clean' | 'pixel') => {
    setPicture(mode);
    const b = new CityMeshBuilder(0, 0);
    nishiSando(b, layout, NISHI_SANDO, NISHI_SANDO + 1);
    const parts = b.finish();
    t.after(() => { for (const g of parts.values()) g.dispose(); });
    return { parts, triangles: b.triangles };
  };
  const real = build('real'), clean = build('clean'), pixel = build('pixel');
  assert.equal(pixel.triangles, clean.triangles);
  assert.ok(real.triangles < pixel.triangles + 3500);
  const glass = real.parts.get('glass')!.getAttribute('position');
  assert.equal(glass.count, pixel.parts.get('glass')!.getAttribute('position').count, 'one continuous room per opening');
  // Across Fujiya's first upper window the three dividers should stand
  // proud of the glass, with an unobstructed view between each pair.
  const left = new Vector3().fromBufferAttribute(glass, 0);
  const right = new Vector3().fromBufferAttribute(glass, 1);
  assert.ok(left.distanceTo(right) > 4, 'full-width room behind the four lights');
  const frame = new Mesh(real.parts.get('metal')!, new MeshBasicMaterial({ side: DoubleSide }));
  t.after(() => frame.material.dispose());
  const inward = new Vector3(-c, 0, s);
  for (let k = 1; k < 8; k++) {
    const eye = left.clone().lerp(right, k / 8).addScaledVector(inward, -.5);
    eye.y += .35;
    const hit = new Raycaster(eye, inward, 0, .5).intersectObject(frame)[0];
    assert.equal(!!hit, k % 2 === 0, 'physical window frame at ' + k + '/8');
  }
  for (const [key, geometry] of real.parts) {
    const p = geometry.getAttribute('position');
    assert.ok(p.array.every(Number.isFinite));
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      assert.ok(roadPlantingClear(course, x, z, .16), key + ' in Route 120');
      if (key !== 'metal') continue;
      const along = (x - a.x) * s + (z - a.z) * c;
      const back = (z - a.z) * s - (x - a.x) * c - a.width;
      assert.ok(back > 2, 'stairs leave the walk clear');
      assert.ok(Math.abs(along - (1.95 + .53 * back)) > 4.65, 'fitting on approach');
    }
  }
  // At the steep end, each step is no more than 18 cm high and the
  // last one meets the verge. Sample the flight away from the planter.
  const wall = new Mesh(real.parts.get('wall')!, new MeshBasicMaterial({ side: DoubleSide }));
  t.after(() => wall.material.dispose());
  const x = -33.75;
  let y = poseAt(course, NISHI_SANDO + x).y + .12, climbs = 0;
  for (let d = 2; d < 5.18; d += .05) {
    const eye = new Vector3(a.x + s * x - c * (a.width + d), a.y + 1, a.z + c * x + s * (a.width + d));
    const hit = new Raycaster(eye, new Vector3(0, -1, 0)).intersectObject(wall)[0];
    if (!hit) continue;
    const rise = hit.point.y - y;
    assert.ok(rise >= -.001 && rise < .181, `unexpected rise of ${rise} m at ${d} m`);
    if (rise > .1) climbs++;
    y = hit.point.y;
  }
  assert.ok(climbs >= 11 && Math.abs(y - a.y - .18) < .001);
});
