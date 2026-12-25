import assert from 'node:assert/strict';
import test from 'node:test';
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { courseDrawing } from '../src/game/drive/course';
import { localArcadeCourse } from '../src/game/drive/setup';
import { createArcadeGround, createArcadeGroundField } from '../src/game/three/arcade-ground';
import { daiyaGround } from '../src/game/three/period-city/daiya-plan';
import { FLORA_KIND, FLORA_STRIDE } from '../src/game/three/period-city/flora';
import { CityMeshBuilder } from '../src/game/three/period-city/geometry';
import { kanaya } from '../src/game/three/period-city/kanaya';
import { inKanaya, KANAYA, KANAYA_COURT, kanayaDrive, kanayaGround } from '../src/game/three/period-city/kanaya-plan';
import { arcadePeriodScenery, createPeriodCityLayout, poseAt } from '../src/game/three/period-city/layout';
import { roadPlantingClear } from '../src/game/three/period-city/planting';
import { illustratedApproach } from '../src/game/three/period-city/riverside';
import { setTerrainRelief } from '../src/game/three/terrain';

const drive = localArcadeCourse(2), course = { poses: courseDrawing(drive), length: drive.finish, circuit: false };
const plan = illustratedApproach(arcadePeriodScenery(2, drive.roadRevision, drive.periodWidths), 2);
setTerrainRelief(plan.bankAt);
const raw = createArcadeGroundField(course.poses, () => ({ flat: false, edge: Infinity }));
const field = daiyaGround(kanayaGround(raw, course), course);
const layout = createPeriodCityLayout(course, { ...plan, real: true, groundHeightAt: field.heightAt });
setTerrainRelief(null);
const at = poseAt(course, KANAYA), c = Math.cos(at.heading), s = Math.sin(at.heading);
const point = (x: number, y: number, z: number) => new Vector3(at.x - x * s + z * c, at.y + y, at.z - x * c - z * s);

test('Kanaya occupies the bluff before the bridge only on reconstructed Nikkō', () => {
  assert.equal(at.width, 5);
  assert.ok(plan.street?.approaches?.some(a => a.side === 1 && a.p === KANAYA && a.approach === 8));
  const bridge = plan.crossings.find(v => v.kind === 'shinkyo')!;
  assert.ok(KANAYA + 15 < bridge.p - bridge.half!);
  assert.ok(!layout.lots.some(l => l.side === 1 && l.p >= KANAYA - 29 && l.p <= KANAYA + 15));
  const b = new CityMeshBuilder(0, 0);
  kanaya(b, { ...layout, street: { ...layout.street, nikkoStations: undefined } }, 1620, 1780);
  kanaya(b, layout, 1620, KANAYA);
  kanaya(b, layout, KANAYA + .5, 1780);
  assert.equal(b.triangles, 0);
  const street = point(0, 0, 0);
  assert.equal(inKanaya(course, street.x, street.z), false);
  const kinds = (storySummer: boolean) => {
    const garden = new CityMeshBuilder(0, 0);
    kanaya(garden, { ...layout, course: { ...course, storySummer } }, 1620, 1780);
    return garden.flora.filter((_, i) => i % FLORA_STRIDE === 0);
  };
  const spring = kinds(false), summer = kinds(true);
  assert.ok(spring.includes(FLORA_KIND.sakura));
  assert.deepEqual(summer, spring.map(kind => kind === FLORA_KIND.sakura ? FLORA_KIND.beech : kind));
});

test('Kanaya has a continuous clear climb to the porch, with the gardens off the drive and Route 119', t => {
  const b = new CityMeshBuilder(0, 0);
  kanaya(b, layout, KANAYA, KANAYA + .5);
  const shapes = b.finish(), material = new MeshBasicMaterial({ side: DoubleSide });
  t.after(() => { material.dispose(); for (const geometry of shapes.values()) geometry.dispose(); });
  assert.ok(shapes.has('sign') && shapes.has('roof') && shapes.has('glass'));
  for (const [key, geometry] of shapes) {
    const v = geometry.getAttribute('position');
    for (let i = 0; i < v.count; i++)
      assert.ok(roadPlantingClear(course, v.getX(i), v.getZ(i), .1), key + ' intrudes onto the road');
  }
  assert.ok(b.flora.length > 100 * FLORA_STRIDE);
  const terrain = createArcadeGround(course.poses.filter(p => p.p > 1550 && p.p < 2040), field, { strip: material, bank: material });
  t.after(() => { terrain.traverse(o => { if (o instanceof Mesh) o.geometry.dispose(); }); });
  const down = new Vector3(0, -1, 0);
  for (let i = 0; i < b.flora.length; i += FLORA_STRIDE) {
    const wx = b.flora[i + 1], wz = b.flora[i + 3], bush = b.flora[i] === FLORA_KIND.bush;
    assert.ok(roadPlantingClear(course, wx, wz, bush ? 1.5 : 4));
    const x = -(wx - at.x) * s - (wz - at.z) * c, z = (wx - at.x) * c - (wz - at.z) * s;
    const lane = kanayaDrive(z);
    if (z < 127) assert.ok(Math.abs(x - lane.x) > lane.half + (bush ? .69 : 3.5), 'plant on drive at ' + x + ', ' + z);
    else assert.ok(z > 142, 'behind the back wall of the house');
    // Shrubs along the drive stand on stone planters. The tall trees
    // above the entrance must take root on the triangulated hillside.
    if (!bush && z > 18) {
      const ray = new Raycaster(new Vector3(wx, b.flora[i + 2] + 2, wz), down);
      const soil = ray.intersectObject(terrain)[0];
      assert.ok(soil && soil.distance > 1 && soil.distance <= 2, 'floating or buried trunk at ' + x + ', ' + z);
    }
  }
  const slab = new Mesh(shapes.get('ground')!, material);
  const solids = [...shapes].filter(([name]) => name !== 'ground').map(([, g]) => new Mesh(g, material));
  for (const d of [-1.6, 0, 1.6]) {
    let previous = .06;
    for (let z = 5.5; z <= 124; z += .5) {
      const lane = kanayaDrive(z), v = point(lane.x + d, lane.y + 3.06, z);
      assert.ok(inKanaya(course, v.x, v.z));
      const ray = new Raycaster(v, down, 0, 3.3);
      const hit = ray.intersectObject(slab)[0], soil = field.heightAt(v.x, v.z);
      assert.ok(hit && soil !== null && hit.point.y > soil, 'soil or gap at ' + d + ', ' + z);
      assert.equal(ray.intersectObject(terrain).some(p => p.distance < hit.distance), false, 'bank through drive at ' + z);
      const y = hit.point.y - at.y;
      assert.ok(y > previous - .01 && y < previous + .13, 'step at ' + d + ', ' + z);
      previous = y;
      ray.far = hit.distance - .065;
      assert.equal(ray.intersectObjects(solids).length, 0, 'obstruction at ' + d + ', ' + z);
    }
    assert.ok(Math.abs(previous - KANAYA_COURT) < .05);
  }
});
